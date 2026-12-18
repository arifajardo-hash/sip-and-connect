# Sip & Connect — Brand System

## The concept
The office coffee-corner **pinboard**: the cork board by the kettle where someone tacks a "coffee at 3?" note, a polaroid from last week, and a half-punched loyalty card. Handmade, communal, a little analog. This is the opposite of a clean SaaS dashboard — it looks like people use it. Every surface should feel **tacked-up, stamped, and warm**, not floated on a gradient.

> This brand deliberately rejects the current "tasteful AI" default (cream background + elegant serif + terracotta accent). That combination is Anthropic's own house look and reads instantly as AI-generated. We go somewhere grounded and specific instead.

## Personality
- **Handmade over sleek.** Slight imperfection is the point — a stamp sits crooked, a card is pinned at an angle.
- **Communal, analog warmth.** Pinboards, index cards, rubber stamps, punch cards, newsprint grain.
- **First-name basis, low-pressure.** Talks like a friendly colleague, not a product.
- **Confident, not loud.** One bold move per screen; everything else quiet and disciplined.

## Voice & tone
- Short, warm, spoken-aloud. "Pull up a chair." "You two should talk."
- No corporate filler ("seamless," "empower," "delight"). No coffee-pun overload — one wink, max.
- Buttons say exactly what happens: "Join the next round," not "Submit." The action keeps its name through the flow.
- Empty states invite ("No one's paired yet — be the first to opt in"); errors explain plainly, in the interface's voice.

---

## Color

A dominant deep **pine green** (the coffee plant, café-enamel signage) with a warm **ochre** (crema, honey) and a single loud **poppy red** (the coffee cherry — used only as the "stamp"). On warm **kraft** paper, warm charcoal ink. Each color is tied to a coffee referent, not picked at random.

### Light (default)
| Token | Hex | Referent / role |
|-------|-----|-----------------|
| `--kraft` | `#EAE0CC` | Paper bag / cup sleeve — page background |
| `--mist` | `#D8CEB8` | A shade off kraft — secondary surfaces, cards |
| `--ink` | `#2A2722` | Roasted bean — text (warm, never pure black) |
| `--pine` | `#1F5A4E` | Coffee-plant leaf / enamel sign — **primary brand**, most buttons, headers |
| `--honey` | `#DFA12C` | Crema / raw honey — warm accent, highlights, tags |
| `--poppy` | `#CB4B33` | Coffee cherry — **the single loud signal**: the one key action, the stamp |
| `--sage` | `#9BAE96` | Muted green — calm/paused states |
| `--line` | `#CDBFA4` | Borders, hairlines, dotted edges |

### Dark (late-night roast)
| Token | Hex | Role |
|-------|-----|------|
| `--kraft` | `#16211C` | Deep roasted background |
| `--mist` | `#1E2A24` | Surfaces/cards |
| `--ink` | `#EAE0CC` | Text (inverts to kraft) |
| `--pine` | `#3E8C7B` | Primary, brightened to hold on dark |
| `--honey` | `#E6B048` | Accent |
| `--poppy` | `#E0624A` | Signal |

### Rules
- **Pine dominates, poppy is rare.** Poppy marks the single most important action or the stamp on a screen — never more than one focal poppy element per view. If everything is poppy, nothing is.
- Text on `--pine` is `--kraft`; text on `--poppy` is `#FFF7EC`; text on `--honey` is `--ink`.
- Backgrounds are warm paper. Never `#FFFFFF`/`#000000`, never a purple/indigo/aurora gradient.

---

## Typography

Deliberately inverts the usual "serif display + sans body." We use a **characterful grotesque for display** and keep a clean body — none of them is Inter, and none is the elegant high-contrast serif that signals AI.

- **Display / headings — [Bricolage Grotesque](https://fonts.google.com/specimen/Bricolage+Grotesque)** (Google Fonts), 600–800. Quirky, poster-like, a little condensed in spirit — the hand-painted café sign. Set large and confident, tight leading.
- **Body / UI — [Hanken Grotesk](https://fonts.google.com/specimen/Hanken+Grotesk)** (Google Fonts), 400 / 500 / 700. Friendly, legible, humanist. Not Inter.
- **Human voice — [Newsreader](https://fonts.google.com/specimen/Newsreader) *italic*** (Google Fonts), used *only* for member intros and shared highlights — the actual human words people write. It makes a person's sentence feel like it's in their own hand.

### Scale (Elements-of-Typographic-Style spirit)
| Use | Font | Size / weight |
|-----|------|---------------|
| Hero | Bricolage Grotesque | 52px / 700, leading 1.0 |
| H1 | Bricolage Grotesque | 34px / 700 |
| H2 | Bricolage Grotesque | 25px / 600 |
| H3 | Hanken Grotesk | 18px / 700 |
| Body | Hanken Grotesk | 16px / 400, line-height 1.55, max ~68ch |
| Small | Hanken Grotesk | 13.5px / 500 |
| Intro / quote | Newsreader italic | 18–20px / 400 |

**Typographic don'ts:** no all-caps tracked "eyebrow" labels above headings; no accenting one word of a headline in another color/italic; no monospace for data labels; no "→" appended to button or link text. (The only caps allowed are inside the stamp motif below, because a stamp genuinely is set in caps.)

---

## Shape, space & material
- **Radius:** modest and varied by hierarchy — cards `10px`, buttons `8px`, inputs `8px`, stamps are circles/ovals. Do **not** put one big radius on everything.
- **Spacing:** roomy, base `4px`; lean on `16 / 24 / 40`. Asymmetric, left-aligned layouts — not centered hero + subhead + two buttons.
- **Shadow:** warm and firm, like a card resting on cork — `0 6px 0 rgba(42,39,34,0.08), 0 10px 22px rgba(31,90,78,0.10)`. Never the uniform grey `rgba(0,0,0,.1)` under every element.
- **Grain:** a faint paper/halftone noise overlay on backgrounds (~5% opacity) gives the newsprint/riso warmth. Apply once, globally.

## Signature motifs (spend the boldness here)
- **Rubber stamp.** The signature element. A thin-ringed oval/round stamp, set in Bricolage caps, in `--poppy`, rotated a few degrees, with a slightly rough/ink-bled edge. Use it for states: `BREWING`, `MATCHED`, `MET`, `PAUSED`. This replaces every badge and every emoji.
- **Pinned cards.** Cards look like index cards or sticky notes — warm `--mist` paper, a small pushpin or strip of tape at one corner, rotated ±1–3deg (vary per card). Sizes vary; never a uniform equal-card grid.
- **Punch card.** A person's round history is a row of circles; each completed coffee is a "punched"/stamped hole. Grounded, legible, and clearly ours.
- **Dotted / perforated edges** (like a tear-off ticket) for dividers and the round schedule.

---

## Icons — make them, don't borrow them

Do **not** use Lucide / Feather / Heroicons (another AI tell) or emoji. Draw a small **custom set** in the house style:

- **Style:** single-weight line, 2px stroke at 24px, round caps, joins slightly imperfect — a hand-inked / woodcut feel, not geometric-perfect. A touch of wobble is correct.
- **Grid:** 24px box, ~2px padding, consistent stroke, optical balance over mathematical.
- **How to build them:** author each as inline SVG (hand-tune the paths) and ship as React components in `src/components/icons/`. Sketch on paper or in Figma first if it helps, then trace to clean SVG. Keep them monochrome (`currentColor`) so they take `--ink` / `--pine` / `--poppy`.
- **Starter set (described so they stay on-theme, not generic):**
  - *Cup* — a simple mug with one curl of steam.
  - *Pair* — two mugs overlapping.
  - *Round / schedule* — a tear-off ticket with a dotted edge.
  - *Skip* — a mug with a small step-over arc (not a literal arrow).
  - *Pause* — a mug with two short "sip" bars.
  - *Wall / pin* — a pushpin.
  - *Value* — a coffee bean (used where a star would normally go).
  - *Connected* — two mugs clinking.

## Imagery & illustration — make it, don't stock it

Never the "diverse team high-fiving over laptops" stock shot. Pick **one** of these and commit to it everywhere:

- **Option A — grainy candid photography.** Real mugs, hands, steam, a café corner — close, textured, imperfect. Art-direct one consistent grade: lift shadows warm, slightly desaturate, add fine grain. How to make it: shoot a few real photos (phone is fine) or pick warm candid images, then apply one shared grain + warm LUT so they read as a set.
- **Option B — two-color riso/woodcut spot illustration.** Flat hand-drawn shapes in just `--pine`, `--poppy`, `--honey`, with visible halftone grain and a ~2px color misregistration for the printed-by-hand feel. How to make it: draw flat vector shapes limited to the palette, add a halftone/grain texture, offset the color layers slightly. If generating with an image model, prompt for *"two-color risograph print, flat hand-drawn shapes, visible halftone grain, limited palette, no gradients, no 3D"* then recolor to the brand inks.

Unify photos and illustrations with the **same global grain** so the whole thing reads as one printed system. 

**Logo / mark:** two overlapping mugs forming a single connected shape, or a stamped ring — one color, legible at 16px.

## Motion
One signature moment: when a match lands, the `MATCHED` stamp **thunks** in (quick scale-down, tiny settle, a few degrees of rotation), like a real stamp hitting paper. A cup-fill can show round progress. Otherwise, motion only answers an action (opening, confirming). **No** fade-and-slide-up on every section; **no** hover-lift on every card; respect `prefers-reduced-motion`.

## Components
- **Button:** `--pine` fill, kraft text, 8px radius, firm warm shadow (pressable, not floaty). Exactly one `--poppy` button per screen for the key action, styled like a stamped ticket. Secondary = `--mist` fill with a `--line` border.
- **Card:** pinned index-card (see motifs) — warm paper, pin/tape, slight rotation, varied size.
- **State badge:** the rubber-stamp motif, not a pill, not an emoji.
- **Avatar:** a stamped-ring monogram (initials in Bricolage inside a poppy ring); no photo needed.
- **Input:** paper field, `--line` border, `--pine` focus ring.

---

## The anti-slop ban list (do none of these)
- The cream `#F4F1EA` + terracotta `#D97757` + elegant-serif combo — it is the Anthropic/Claude default and the exact "typical Claude" look we're escaping.
- Purple/indigo anything; purple-to-blue gradients; aurora/mesh blobs; glassmorphism.
- shadcn-default identical rounded cards, one radius on everything, the uniform grey `rgba(0,0,0,.1)` shadow under every element.
- Inter / Roboto / Arial / system-font-only.
- Gradient text; all-caps tracked eyebrows; monospace data labels; "→" in buttons; "A · B · C" middot meta strings.
- Emoji as icons or decoration; Lucide / Feather / Heroicons default icon packs.
- Floating-product-on-gradient hero; identical 3-column feature grid; fade-slide-up on every section.
- Pure black or pure white — warm ink and kraft only.
