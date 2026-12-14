# Pantry Express

Our family's meal planner and shopping list. Pick the week's dinners and the shopping list
builds itself, split by store and sorted by aisle, live on everyone's phone. It also keeps a
rough idea of what's already in the house so we don't buy the same thing twice.

Built by Jake, with help from Claude Code and Codex. Both agents follow the house rules in
`AGENTS.md`. The pieces I wrote by hand are listed in `docs/PLAN.md`.

## Status

Planning is done and nothing is built yet. Progress, step by step, is in `docs/STATUS.md`.

## Stack

- React + TypeScript + Vite, Tailwind, installable as a PWA
- Supabase for sign-in, the database and the live shared list
- Hosted on Vercel; every push to `main` deploys

## Running it locally

Works once step 01 is in.

```powershell
npm install
copy .env.example .env.local   # then fill in the values
npm run dev
```

## Where things are

- `docs/PLAN.md`: what we're building and why
- `docs/STATUS.md`: what's done and what's next
- `prompts/`: one file per build step, plus `review.md` for code reviews
- `prompts/ai/`: the copy-paste prompts the app hands to Claude
