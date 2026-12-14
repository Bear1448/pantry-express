# Review

You are the reviewer, not the builder. Don't edit files unless Jake asks you to.

1. Read `AGENTS.md`, `docs/PLAN.md` and the step's prompt.
2. Look at what the branch changed: `git diff main...HEAD`, plus `git diff` and `git status` for anything
   not committed yet.
3. Check, in this order:
   - **Public repo:** any real names, emails, PINs, keys or `.env` files? Any secret key used under `src/` or `api/`?
   - **Data:** RLS on every new table, checked by `household_id`? New migrations only, none edited?
     Data calls only through `src/lib/`?
   - **Correctness:** does it do what the step's prompt says? Errors handled, no endless spinners,
     quantities and units kept as numbers plus a unit?
   - **Safety:** user URLs only `http(s)` and opened with `noopener`; user text never rendered as HTML;
     `api/` functions check the caller is a signed-in member.
   - **Style:** comments explain why, not what; no banned words; no generated-looking docstrings.
   - **Phone:** 44 px touch targets, labels on inputs, readable at 390 px.
   - **Tests:** do the new tests actually test the new behavior?
4. If the step touches one of Jake's hand-written pieces, review it like a teammate would: point out bugs and
   missing cases, explain why, and don't rewrite it.
5. Report findings as a list, most serious first: severity (blocker / should fix / nit), file:line, what's
   wrong, and the fix. If there are no blockers, say "No blockers" on the first line.
