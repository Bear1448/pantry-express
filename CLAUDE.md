@AGENTS.md

# Notes for Claude Code

- Start every session with `docs/STATUS.md`, then the step's prompt in `prompts/`.
- Jake tells you whether you're the builder or the reviewer for this step. If he doesn't say, ask.
- As builder: create the step branch first (`git switch -c step-NN-<name>`), do that one prompt, and stop
  at the end of it. Don't start the next step.
- Before saying a step is done: `npm run build` and `npm run test` pass, you've checked the screens at
  390 px wide, and `docs/STATUS.md` and `CHANGELOG.md` are updated.
- Don't commit. Finish with the list of changed files and one to three suggested commit messages.
- Core logic pieces (see AGENTS.md) get built and tested like everything else, edge cases included.
- If the plan is unclear, pick the option that's simpler for the family to use, and say what you picked.
- Run SQL against the live database only when Jake asks. Otherwise write the migration and tell him
  to run it (`docs/RUNBOOK.md`).
