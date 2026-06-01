/**
 * Dashboard hero component for the AI mentor.
 *
 * Extracted from the TMI production codebase
 * (src/components/dashboard/home/MentorHero.tsx).
 * Demonstrates: client data fetching with cancellation, loading skeletons,
 * empty states, and fully internationalized copy via next-intl.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Brain, Sparkles, ArrowUpRight, Trophy, AlertTriangle, TrendingUp } from "lucide-react";

interface Insight {
  id: string;
  type: string;
  title: string;
  content: string;
  createdAt: string;
}

function insightIcon(type: string) {
  switch (type) {
    case "achievement":
      return <Trophy className="h-4 w-4 text-amber-400" />;
    case "warning":
      return <AlertTriangle className="h-4 w-4 text-orange-400" />;
    case "pattern":
      return <TrendingUp className="h-4 w-4 text-violet-400" />;
    default:
      return <Sparkles className="h-4 w-4 text-blue-400" />;
  }
}

export default function MentorHero() {
  const locale = useLocale();
  const t = useTranslations("dashboard");
  const [insight, setInsight] = useState<Insight | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/mentor/insights");
        if (!res.ok) {
          if (!cancelled) setLoading(false);
          return;
        }
        const data = await res.json();
        if (!cancelled) {
          const first: Insight | undefined = data?.insights?.[0];
          setInsight(first ?? null);
          setLoading(false);
        }
      } catch {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-violet-500/25 bg-gradient-to-br from-[#171124] via-[#181818] to-[#12161f] p-6 sm:p-8">
      {/* Ambient glow */}
      <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-violet-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-20 h-56 w-56 rounded-full bg-blue-600/10 blur-3xl" />

      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: identity + insight */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-11 h-11 rounded-xl bg-violet-600/25 border border-violet-500/40 flex items-center justify-center shadow-[0_0_24px_rgba(139,92,246,0.25)]">
              <Brain className="h-5 w-5 text-violet-300" />
            </div>
            <div className="min-w-0">
              <div className="text-base sm:text-lg font-bold text-white">{t("mentorHero_title")}</div>
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-xs text-white/50">{t("mentorHero_status")}</span>
              </div>
            </div>
          </div>

          {/* Insight panel */}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="h-3.5 w-3.5 text-violet-400" />
              <span className="text-[11px] font-semibold tracking-wider uppercase text-violet-300/80">
                {t("mentorHero_latestInsight")}
              </span>
            </div>

            {loading ? (
              <div className="space-y-2">
                <div className="h-4 w-2/3 rounded bg-white/[0.06] animate-pulse" />
                <div className="h-3 w-full rounded bg-white/[0.04] animate-pulse" />
                <div className="h-3 w-5/6 rounded bg-white/[0.04] animate-pulse" />
              </div>
            ) : insight ? (
              <>
                <div className="flex items-center gap-2 mb-1.5">
                  {insightIcon(insight.type)}
                  <span className="text-sm sm:text-base font-semibold text-white/90">{insight.title}</span>
                </div>
                {insight.content && (
                  <p className="text-sm text-white/60 leading-relaxed">{insight.content}</p>
                )}
              </>
            ) : (
              <>
                <div className="text-sm sm:text-base font-semibold text-white/90 mb-1">
                  {t("mentorHero_emptyTitle")}
                </div>
                <p className="text-sm text-white/55 leading-relaxed">{t("mentorHero_emptyBody")}</p>
              </>
            )}
          </div>
        </div>

        {/* Right: CTA */}
        <div className="shrink-0 lg:w-56">
          <Link
            href={`/${locale}/dashboard/mentor`}
            className="group flex items-center justify-center gap-2 w-full py-3.5 px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold shadow-[0_0_32px_rgba(139,92,246,0.35)] hover:shadow-[0_0_40px_rgba(139,92,246,0.5)] transition-all duration-200"
          >
            {t("mentorHero_cta")}
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
          <p className="mt-2 text-center text-[11px] text-white/35">{t("mentorHero_subtitle")}</p>
        </div>
      </div>
    </div>
  );
}
