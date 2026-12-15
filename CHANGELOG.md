# Changelog

Newest first.

| Date | What changed |
| --- | --- |
| 2026-12-14 | Step 01b: Market Fresh tokens and self-hosted fonts, base components (Avatar, Button, Tag, Card, ScreenHeader, icon set), redesigned sign-in (tall wordmark header for picking who's signing in, a slim header and compact spacing on the PIN step so it fits a 360x640 phone), removed the signed-in app bar in favor of a header avatar button that opens Settings, placeholder empty states (This Week gets a "Week of" meta line), fixed Vitest env so SignIn tests don't need `.env.local`, fixed a Windows crash in `members.mjs`, and `npm run shots` for screenshot-based review |
| 2026-12-14 | Step 01 review fixes: let service_role/postgres past the members column guard, block self role-escalation in the RLS test, reject .env.example placeholders in scripts, roll back the auth user when members.mjs add fails partway, add a member color palette and --color flag, check sign-in env vars at startup, fix a possible auth deadlock in me.tsx, and clean up sign-in icons |
| 2026-12-14 | Step 01: app shell, PWA, Supabase client, households/members migration with RLS, PIN sign-in, routes, bottom nav, members admin script |
| 2026-12-14 | Plan, house rules for Claude Code and Codex, and prompts for steps 01 to 09 |
