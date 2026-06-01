# TMI Engineering Showcase

Curated code samples from **Trade Mind Intelligence (TMI)**, a live AI-powered trading platform I designed and built end to end.

**Live product:** https://tmi-ai.com

I am Felix Schmidt, 24, an active trader and full stack developer. TMI is my own product: a production SaaS that connects to real broker accounts, runs an AI trading mentor, and ships in 6 languages. This repository is a hand-picked selection of representative code from that codebase. The full application source stays private, so the samples here are chosen to show how I write code, not to expose the whole product.

## What TMI does

- Connects to live broker accounts (MetaApi, Tradovate, NinjaTrader) via OAuth and syncs trades in real time
- AI trading mentor built on the Anthropic API: chat, chart-screenshot analysis (vision), and trading-psychology analysis
- Full analytics dashboard, rule tracking, and pre-trade checks
- Admin panel for user management, metrics, and support
- Subscriptions and billing with Stripe
- Internationalized into 6 languages (English, German, Spanish, French, Italian, Portuguese)
- Background automations: cron jobs, automated reports, email flows

## Tech stack

- **Frontend:** Next.js 16 (App Router), React, TypeScript, Tailwind CSS, next-intl
- **Backend:** Next.js API routes, Prisma ORM, PostgreSQL (Supabase)
- **AI:** Anthropic SDK (streaming, vision, structured output)
- **Infra:** Vercel, Upstash Redis (rate limiting), Stripe, Resend
- **Built with:** Claude Code as a daily development tool

## What is in this repo

### AI
- `examples/ai/ai-client.ts` — Single source of truth for the Anthropic client. Singleton client, retry wrapper with exponential backoff for overload handling, and a safe text-generation helper with prompt-length guards.
- `examples/ai/vision-chart-analysis.ts` — API route that takes a chart screenshot, builds personalized trader context from the database, and returns a structured coaching analysis using Claude vision.
- `examples/ai/trading-psychology-analysis.ts` — API route that analyzes a trading-session transcript and returns structured JSON (emotions, behavioral patterns, risk level) localized into the user's language.

### Trading domain logic
- `examples/trading/pnl-engine.ts` — Instrument-accurate profit/loss calculation across forex, metals, indices, energy, crypto, stocks, and futures, with correct lot multipliers and tick values.
- `examples/trading/lot-size-validation.ts` — Guards against accidental oversized trades per instrument class, with helpful warnings and suggestions.

### Infrastructure
- `examples/infra/fetch-retry.ts` — Small, focused fetch wrapper that retries transient 5xx and network errors while skipping 4xx (which will not fix themselves).

### UI
- `examples/ui/MentorHero.tsx` — A client React component: data fetching with cancellation, loading skeletons, empty states, and fully internationalized copy.

## A note on these samples

These files are extracted from a running production codebase. They reference internal modules (auth, database, rate limiting) that are not included here, so they are meant to be read, not run. They contain no secrets; all credentials are loaded from environment variables at runtime.

Want to see the live app, the admin panel, or a deeper walk through the architecture? Happy to do a screenshare.
