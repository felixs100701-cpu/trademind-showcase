/**
 * Trading-psychology analysis API route.
 *
 * Extracted from the TMI production codebase (src/app/api/open-ear/analyze/route.ts).
 * Takes a transcript of what a trader said/thought during a live session and returns
 * structured JSON (emotions, behavioral patterns, risk level) localized to the user's
 * language. Recent trades are pulled in as additional context.
 *
 * Note: references internal modules that are not included in this showcase. Meant to be
 * read, not run. No secrets — the API key is loaded from the environment at runtime.
 */
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Anthropic from "@anthropic-ai/sdk";
import { MODEL } from "@/lib/ai";
import { getMentorRatelimit, applyRatelimit } from "@/lib/ratelimit";
import { logError } from "@/lib/error-logger";
import { getActiveTradeScope } from "@/lib/account-filter";

export const maxDuration = 60;

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const mentorLimiter = getMentorRatelimit();
  const { limited, response: rlResponse } = await applyRatelimit(mentorLimiter, session.user.id);
  if (limited) return rlResponse!;

  const { sessionId, locale } = await req.json();
  if (!sessionId) return NextResponse.json({ error: "sessionId required" }, { status: 400 });

  const LOCALE_LANG: Record<string, string> = {
    de: "German", es: "Spanish", fr: "French", it: "Italian", pt: "Portuguese", en: "English",
  };
  const responseLanguage = LOCALE_LANG[locale] ?? "English";

  const oeSess = await prisma.openEarSession.findFirst({
    where: { id: sessionId, userId: session.user.id },
  });
  if (!oeSess) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!oeSess.fullTranscript && !(oeSess.segments as Array<Record<string, unknown>>)?.length) {
    return NextResponse.json({ error: "No transcript to analyze" }, { status: 400 });
  }

  const segments = (oeSess.segments as Array<{ timestamp?: string; transcript?: string }>) || [];
  const transcript = oeSess.fullTranscript || segments.map((s) => s.transcript || "").join("\n\n");

  // Recent trades for context (filtered to the selected account).
  const recentTrades = await prisma.trade.findMany({
    where: await getActiveTradeScope(session.user.id),
    orderBy: { entryDate: "desc" },
    take: 10,
    select: { symbol: true, direction: true, pnl: true, entryDate: true, status: true },
  });

  const tradesContext =
    recentTrades.length > 0
      ? `\n\nRecent trades for context:\n${recentTrades
          .map((t) => `${t.entryDate}: ${t.symbol} ${t.direction} -> ${t.status} (${t.pnl != null ? `$${t.pnl.toFixed(2)}` : "open"})`)
          .join("\n")}`
      : "";

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "AI not configured" }, { status: 500 });

  const client = new Anthropic({ apiKey });

  const systemPrompt = `You are Open Ear, an AI trading psychology analyst. You receive transcripts of what a trader said/thought during a live trading session.

IMPORTANT: You MUST respond in ${responseLanguage}. All text values in the JSON must be written in ${responseLanguage}. Only the JSON keys and enum values (like "positive", "high", "low", "warning") remain in English.

Your job:
1. Identify emotions (fear, greed, FOMO, confidence, frustration, calm, excitement, doubt, revenge mindset)
2. Detect psychological patterns (revenge trading impulse, overconfidence after wins, fear after losses, analysis paralysis, impulse entries)
3. Score the overall emotional state (1-10, where 1 = extremely tilted, 10 = perfectly disciplined)
4. Provide actionable insights
5. Flag any rule violations or risky behavior mentioned

Respond ONLY with valid JSON (no markdown, no explanation outside JSON):
{
  "summary": "2-3 sentence summary of the session (in ${responseLanguage})",
  "overallSentiment": "positive|negative|neutral|mixed",
  "emotionalScore": 7,
  "emotions": [
    {"emotion": "name of emotion in ${responseLanguage}", "intensity": "high|medium|low", "context": "what triggered it in ${responseLanguage}"}
  ],
  "patterns": [
    {"pattern": "pattern name in ${responseLanguage}", "severity": "high|medium|low", "evidence": "quote or observation in ${responseLanguage}"}
  ],
  "actionItems": [
    "Actionable advice in ${responseLanguage}"
  ],
  "highlights": [
    {"type": "positive|negative|warning", "text": "Key observation in ${responseLanguage}"}
  ],
  "riskLevel": "low|medium|high|critical"
}`;

  try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 2000,
      system: systemPrompt,
      messages: [
        {
          role: "user",
          content: `Trading session transcript (${segments.length} segments, ${Math.round((oeSess.duration || 0) / 60)} minutes):

${transcript}${tradesContext}`,
        },
      ],
    });

    const text = response.content?.[0]?.type === "text" ? response.content[0].text : "";
    let analysis;
    try {
      analysis = JSON.parse(text);
    } catch {
      analysis = {
        summary: text,
        overallSentiment: "neutral",
        emotionalScore: 5,
        emotions: [],
        patterns: [],
        actionItems: [],
        highlights: [],
        riskLevel: "medium",
      };
    }

    const updated = await prisma.openEarSession.update({
      where: { id: sessionId },
      data: { status: "analyzed", analysis },
    });

    return NextResponse.json(updated);
  } catch (err) {
    logError("Open Ear analysis error:", err);
    return NextResponse.json({ error: "Analysis failed" }, { status: 500 });
  }
}
