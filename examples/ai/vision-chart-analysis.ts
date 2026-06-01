/**
 * Chart-screenshot analysis API route (Claude vision).
 *
 * Extracted from the TMI production codebase (src/app/api/analyze-screenshot/route.ts).
 * Flow: auth -> rate limit -> usage gating -> validate upload -> build personalized
 * trader context from the database -> Claude vision -> persist as a mentor message.
 *
 * Note: references internal modules (auth, prisma, rate limiting, usage limits) that
 * are not included in this showcase. Meant to be read, not run. No secrets — the API
 * key is loaded from the environment at runtime.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Anthropic from "@anthropic-ai/sdk";
import { MODEL } from "@/lib/ai";
import { checkUsageLimit, incrementUsage, getUserPlan } from "@/lib/usage-limits";
import { getMentorRatelimit, applyRatelimit } from "@/lib/ratelimit";
import { logError } from "@/lib/error-logger";
import { getActiveTradeScope } from "@/lib/account-filter";

export const maxDuration = 60;

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

const LOCALE_LANG: Record<string, string> = {
  de: "German", es: "Spanish", fr: "French", it: "Italian", pt: "Portuguese", en: "English",
};

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  const mentorLimiter = getMentorRatelimit();
  const { limited, response: rlResponse } = await applyRatelimit(mentorLimiter, userId);
  if (limited) return rlResponse!;

  const plan = await getUserPlan(userId);
  const { allowed, used, limit } = await checkUsageLimit(userId, "mentor_chat", plan);
  if (!allowed) {
    return NextResponse.json(
      {
        error: "limit_reached",
        message: `Monthly mentor chat limit reached (${used}/${limit}). Upgrade for more.`,
        upgradeUrl: "/pricing",
      },
      { status: 429 }
    );
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "Vision features not configured", message: "Please contact support." },
      { status: 503 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("image") as File | null;
    const locale = (formData.get("locale") as string | null) ?? "en";

    if (!file) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Invalid file type. Only JPG, PNG, and WebP are allowed." },
        { status: 400 }
      );
    }
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "File too large. Maximum size is 5MB." }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString("base64");
    const mediaType = (file.type === "image/jpg" ? "image/jpeg" : file.type) as
      | "image/jpeg"
      | "image/png"
      | "image/webp";

    const responseLanguage = LOCALE_LANG[locale] ?? "English";

    // Fetch lightweight, account-filtered trader context for a personalized analysis.
    const [traderProfile, recentTrades] = await Promise.all([
      prisma.traderProfile.findUnique({ where: { userId } }),
      prisma.trade.findMany({
        where: await getActiveTradeScope(userId),
        orderBy: { entryDate: "desc" },
        take: 5,
        select: { symbol: true, direction: true, pnl: true, status: true, setup: true },
      }),
    ]);

    const traderContext = buildTraderContext(traderProfile, recentTrades);

    const systemPrompt = `You are an elite trading coach analyzing a chart screenshot for a specific trader. Respond in ${responseLanguage} with perfect grammar.

${traderContext}

Analyze the chart and give specific, personalized feedback. Reference the trader's instruments, style, and known weaknesses where relevant. Be direct and concrete, not generic.

Structure (use prose, not headers):
1. What you see (instrument if visible, timeframe, price action structure)
2. Entry/exit assessment (timing, R:R quality)
3. Risk management (stop placement, sizing signals)
4. Setup identification (trend, breakout, reversal, SMC/ICT if applicable)
5. Psychological signals (any signs of chasing, FOMO, revenge trading)
6. One concrete improvement for next time

Keep it under 300 words. Be direct. No filler.`;

    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 900,
      system: systemPrompt,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
            { type: "text", text: "Please analyze this chart screenshot." },
          ],
        },
      ],
    });

    const analysis =
      response.content?.[0]?.type === "text"
        ? response.content[0].text.trim()
        : "Unable to extract analysis from the chart.";

    // Persist as a mentor message so it shows in chat history.
    const message = await prisma.mentorMessage.create({
      data: { userId, role: "assistant", content: `Chart Analysis\n\n${analysis}` },
    });

    await incrementUsage(userId, "mentor_chat");

    return NextResponse.json({ analysis, messageId: message.id });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    logError("[Analyze Screenshot Error]", errMsg);
    return NextResponse.json(
      { error: "Chart analysis encountered an error. Please try again." },
      { status: 500 }
    );
  }
}

function buildTraderContext(
  profile:
    | {
        strategy?: string | null;
        instruments?: string[];
        timeframes?: string[];
        sessions?: string[];
        biggestWeakness?: string | null;
        accountType?: string | null;
        propFirm?: string | null;
      }
    | null,
  recentTrades: { symbol: string; direction: string; pnl: number | null; status: string | null; setup: string | null }[]
): string {
  if (!profile && recentTrades.length === 0) return "";

  const lines: string[] = ["## TRADER CONTEXT"];

  if (profile) {
    if (profile.strategy) lines.push(`Strategy: ${profile.strategy}`);
    if (profile.instruments?.length) lines.push(`Instruments: ${profile.instruments.join(", ")}`);
    if (profile.timeframes?.length) lines.push(`Timeframes: ${profile.timeframes.join(", ")}`);
    if (profile.sessions?.length) lines.push(`Sessions: ${profile.sessions.join(", ")}`);
    if (profile.biggestWeakness) lines.push(`Known weakness: ${profile.biggestWeakness}`);
    if (profile.propFirm) lines.push(`Prop Firm: ${profile.propFirm}`);
    if (profile.accountType) lines.push(`Account: ${profile.accountType}`);
  }

  if (recentTrades.length > 0) {
    const tradeLines = recentTrades.map(
      (t) => `${t.symbol} ${t.direction} ${t.status ?? "?"} $${(t.pnl ?? 0).toFixed(2)}${t.setup ? ` [${t.setup}]` : ""}`
    );
    lines.push(`Recent trades: ${tradeLines.join(", ")}`);
  }

  return lines.join("\n");
}
