# Step 01c: Pop pass

Read `AGENTS.md`, `docs/DESIGN.md` (especially "Pop") and `docs/STATUS.md` first. Branch: `step-01c-pop`.

Goal: the app feels bright, colorful and family friendly. Every tab has its own color world, screens have
real backgrounds instead of plain paper, and the copy talks to people by name.

## 1. Tokens

Add the Pop tokens from `docs/DESIGN.md` to `src/index.css`: lime, sky, lilac, coral, the five tab tints,
and the darker aisle colors (white text must pass 4.5:1 on every one).

## 2. Components

- `TabHeader`: a color band behind the top of the screen (the tab's color, 170 to 220 px tall, content
  overlaps its bottom edge), a small line above the title (greeting or meta), the 38 px title, and a right
  slot (the header avatar). Takes `tab: 'week' | 'list' | 'recipes' | 'pantry' | 'ask'`.
- `Doodles`: original line doodles (lemon slice, leaf, carrot, jar, dots) drawn as one inline SVG at 30%
  opacity in ink, placed in the band's right side. One set per tab so tabs feel different. `aria-hidden`.
- Bottom nav: the active tab gets a 52 x 30 pill in its tab color behind its icon, label in 800 weight.
- Screen backgrounds: each tab's tint fills the whole screen under the band.

## 3. Screens built so far

- **Sign in:** the name tiles become big color cards (88 px tall, radius 22) in each member's color, with a
  white initial badge and the name in white 800. The header gets a few flat produce shapes in the Pop colors
  and the line "What's for dinner? We've got it." The PIN step keeps the slim bar; the button reads
  "Let's eat"; the avatar gets a ring in the member's color; PIN dots fill in the member's color.
- **This Week, List, Recipes, Pantry, Ask placeholders:** `TabHeader` in their tab colors. This Week's small
  line says "Hey <name>!". Each empty state card names what's coming, in the same friendly voice.
- **Settings:** `TabHeader` in ink with lilac doodles. Add an empty "Cards" section (it fills in at step 07b);
  hide the section when the member has no cards.

## 4. Check

Update `npm run shots` and look at every screenshot at 390 x 844 and 360 x 640. Contrast: run every text color
against its background, including white on member and aisle colors.

## Done when

Build and tests pass, shots look like the "v2 Pop" page of the design canvas, STATUS and CHANGELOG are updated
(add a row for 01c), and commits are suggested. Then the other agent runs `prompts/ui-review.md`.
