# Design: Market Fresh

Bright and friendly, but built to be used one-handed in a busy store. Bold type for what matters right now,
white cards on warm paper, and a color for every aisle so the list scans at a glance. The screens in Jake's
design canvas (This Week, Shop, Recipe, Pantry, Ask, Sign in, style guide) are the reference; this file is the
source of truth for the code.

## Tokens

Put these in `src/index.css` under `@theme` and use the names, never raw hex in components.

| Token | Value | Use |
| --- | --- | --- |
| `--color-basil` | #1E6B47 | Primary buttons, Tonight card, active tab, checked boxes |
| `--color-basil-tint` | #E3F0E8 | Have chip, SET MEAL tag, soft highlights |
| `--color-saffron` | #F4C552 | Highlight pill (Suggest, Copy prompt), Low chip, TRY-IT tag, counts on dark |
| `--color-saffron-tint` | #FFF6DC | Try-it rows, AI draft cards |
| `--color-tomato` | #B23A27 | Out chip, errors, destructive actions |
| `--color-tomato-tint` | #FBE7E3 | Out tiles |
| `--color-ink` | #18211C | Main text, dark cards (shopping list link), selected day and store tab |
| `--color-ink-2` | #5E6862 | Quiet text (meta, labels). Passes 4.5:1 on white and paper |
| `--color-paper` | #F6F4EE | Screen background |
| `--color-card` | #FFFFFF | Cards and rows |
| `--color-line` | #E4DFD3 | Borders, nav top line |
| `--color-done` | #EFEDE6 | Checked list rows |

Store aisle colors on `categories.color`. See the Pop palette below.

**Member colors** (avatars, white initial on top, all pass 4.5:1): #1E6B47, #3A72C4, #B85C1A, #7A4FB0,
#C2412D, #2C7F8F. `scripts/members.mjs add` picks the next one by sort order unless `--color` is given.

## Pop (v2): the current look

Market Fresh turned up: every tab has its own color world, screens have real backgrounds, and the app talks to
people by name. Where this section and the rest of the file disagree, this section wins.

| Tab | Band color | Screen tint | Text on the band |
| --- | --- | --- | --- |
| This Week | Saffron #F4C552 | #FFF6DA | Ink |
| List | Lime #B9E769 | #F0F8E1 | Ink |
| Recipes | Coral #F26B4F | #FDEBE5 | Ink |
| Pantry | Sky #8EC9F2 | #EAF5FD | Ink |
| Ask | Lilac #C3B1FA | #F1ECFF | Ink |
| Settings | Ink #18211C | #F6F4EE | White |

New tokens: `--color-lime`, `--color-sky`, `--color-lilac`, `--color-coral`, and `--color-tint-week`,
`-list`, `-recipes`, `-pantry`, `-ask`.

**Aisle colors**

Keep the background unchanged. Use white (#FFFFFF) when its contrast against the band is at least
4.5:1. Otherwise use ink (#18211C). Apply the same rule to labels, counts, arrows and check marks.

| Category | Band | Text and icons |
| --- | --- | --- |
| Produce | #2E7D4A | White |
| Meat and seafood | #C2412D | White |
| Dairy and eggs | #3A72C4 | White |
| Bakery | #9A5F12 | White |
| Deli | #B3366F | White |
| Frozen | #2C7F8F | White |
| Pantry | #8A6F4E | White |
| Canned goods | #B9E769 | Ink |
| Spices and baking | #F4C552 | Ink |
| Snacks | #F7A8C4 | Ink |
| Drinks | #8EC9F2 | Ink |
| Household | #7A4FB0 | White |
| Personal care | #C3B1FA | Ink |
| Other | #5E6862 | White |

- **Header band:** the tab color, 170 to 220 px tall, with that tab's original line doodles at 30% ink
  opacity on the right. Content overlaps the band's bottom edge.
- **This Week:** the Tonight card is filled in the cook's member color; day tiles are filled in each night's
  cook color, the selected day ringed in ink; try-it nights sit on a lilac tint with a sparkle icon.
- **Shop:** each aisle name is a full-width 34 px band in its aisle color. Checkboxes ring and
  fill in the aisle color; a dark "All in the cart!" card with a few confetti shapes when a store is done.
- **Pantry:** tiles tinted by section (staples saffron, spices coral, fridge blue, household lilac tints).
- **Sign in:** name tiles are big cards in each member's color; the button says "Let's eat".
- **Nav:** the active tab gets a 52 x 30 pill in its tab color behind the icon.
- **Copy:** use names. "Hey Sam!", "Riley is cooking tonight", "Sam's try-it night · Riley helps".
- Still no gradients, no drop shadows, no emoji; motion stays quick and rare.

## Type

Self-host both fonts from `@fontsource` (Latin only) so the installed app works offline.

| Style | Font | Size / weight |
| --- | --- | --- |
| Screen title | Bricolage Grotesque | 32 / 800, letter-spacing -0.5px |
| Card title | Bricolage Grotesque | 26, 22 or 19 / 800, line-height 1.1 |
| Big numbers (counts, servings) | Bricolage Grotesque | 22 to 24 / 800 |
| List row in the store | Inter | 17 / 600 |
| Body | Inter | 15 / 400 |
| Meta | Inter | 13 / 400 to 600 |
| Labels | Inter | 11 to 13 / 700, caps, letter-spacing 1px |

## Layout

- Phone first, 390 px wide. 20 px side margins, 10 to 14 px between blocks.
- Cards: white, radius 16 (big feature cards 24), no shadows, no left-border stripes, no gradients.
- Buttons: radius 14, height 46 to 52. Primary = basil fill, white text. Secondary = 2 px ink border.
  Pill = saffron fill, ink text, fully rounded.
- Tap targets: 44 px minimum; list rows in the store are 56.
- Bottom nav: 76 px, white, 1 px line on top, five tabs with 2 px stroke icons (calendar, checklist, bowl,
  jar, chat bubble). Active = basil and bold.

## Components

| Component | Look |
| --- | --- |
| Tonight card | Basil, radius 24, white text; caps label "TONIGHT · SUN 14", title, meta, cook avatar + "Sam is cooking", Open recipe (white) and Mark cooked (outline) buttons, a simple food illustration in the corner |
| Week strip | 7 equal tiles (day, date, a dot in the cook's color); selected = ink fill, saffron dot |
| Meal row | White row: day + date column, meal and meta, cook avatar on the right. Try-it nights: saffron tint with a dashed saffron border and a TRY-IT tag |
| Tags | 11 px caps, radius 8: SET MEAL (basil tint), TRY-IT (saffron), AI DRAFT (saffron) |
| Store tabs | Segmented control on a #E9E5DA track; selected = ink with a saffron count |
| Progress | "6 of 18 in the cart" in Bricolage, a 10 px basil bar |
| Shop row | 56 px, 28 px round checkbox with an aisle-colored fill and contrasting check when done, name 17/600, "for Fajitas, Tacos" under it, quantity pill on the right. Done rows sink to the bottom of their aisle, gray and struck through |
| Pantry tile | 2-column grid; tap cycles Have → Low → Out; each state has a tint, an icon and a word, never color alone |
| Ask job card | 2x2 grid; selected = basil. Then numbered steps: copy prompt (saffron), paste answer, check |
| Sign in | Basil header with the basket illustration and the stacked "Pantry Express" wordmark; a paper sheet with "Who's here?" name tiles (avatar + name); PIN screen with a big avatar, six dots and a 56 px keypad |
| Avatar | Circle, member color, white initial, 800 weight |

## Voice

Short, warm and plain. Say who and what: "Sam is cooking", "6 of 18 in the cart", "Still have these?",
"Copy prompt". No exclamation marks on errors; say what to do next.

## Rules

- Status never by color alone: Have, Low and Out always carry an icon and a word.
- Text passes 4.5:1 contrast, even small labels.
- No emoji. Icons are inline 2 px stroke SVGs, `aria-hidden` when next to a label, `aria-label` when alone.
- Motion is quick and rare (a check-off, the progress bar) and stops under `prefers-reduced-motion`.
- Illustrations are simple flat shapes in the palette, original only. Recipe photos from imports go in the
  same slots when a recipe has one.
