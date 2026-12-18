# Sip & Connect — Brand System

## The one-liner
Sip & Connect is the warm regular at your local café — the one who remembers your order and nudges you to meet the interesting stranger two tables over. The brand should feel **hand-poured, not machine-dispensed**: warm, a little worn-in, quietly playful, unmistakably human. It is a neighborhood café, not a SaaS dashboard.

## Personality
- **Warm over clean.** Coziness beats sterility. If a choice feels "crisp and modern," push it toward "lived-in and inviting."
- **Playful, not punny.** One wink, not a menu of coffee jokes. Confidence, not cutesy.
- **First-name basis.** It talks to people, not users. Casual, direct, kind.
- **Craft details.** Small human touches — a coffee-ring stamp, a slightly imperfect edge — over flawless geometry.

## Voice & tone
- Short, warm, spoken-aloud. "Pull up a chair." "You two should talk."
- Never corporate. No "leverage," "seamless," "empower," "delight your team."
- Encouraging and low-pressure — joining or skipping is always easy and judgment-free.
- Coffee metaphors are seasoning, used sparingly: a *pour*, a *refill*, *on the house*. Don't drown everything in latte art.

---

## Color

Warm, roasted, with one confident jolt of **terracotta** as the signal color. The accent is the thing that keeps this off the generic-brown path — it reads as heat, energy, and human connection.

### Light (default)
| Token | Hex | Role |
|-------|-----|------|
| `--espresso` | `#24150E` | Primary text / near-black, but warm |
| `--roast` | `#6B4226` | Brand brown — secondary surfaces, strong accents |
| `--cortado` | `#D1603D` | **Hero accent** — primary buttons, links, the "do it" color |
| `--crema` | `#E7B36A` | Soft caramel — highlights, tags, badges, the "foam" |
| `--oat` | `#FBF2E6` | Page background — steamed-milk, never stark white |
| `--paper` | `#FFFCF6` | Cards / raised surfaces |
| `--grounds` | `#8A6B52` | Muted text, captions, placeholder |
| `--ring` | `#E8D8C2` | Borders, dividers, hairlines |
| `--sage` | `#7E9070` | Calm state — "paused," resting, low-key |
| `--leaf` | `#5F7A4A` | Positive — "connected," met, success |

### Dark (roasted)
| Token | Hex | Role |
|-------|-----|------|
| `--espresso` | `#F3E6D5` | Primary text (inverts) |
| `--oat` | `#1A110B` | Page background — deep roast |
| `--paper` | `#241811` | Cards / raised surfaces |
| `--cortado` | `#E0744E` | Hero accent, nudged brighter so it pops on dark |
| `--crema` | `#E7B36A` | Highlights (holds) |
| `--grounds` | `#B9A48C` | Muted text |
| `--ring` | `#3A2A1E` | Borders |

### Rules
- **Cortado is rare and meaningful.** It marks the single most important action on a screen — the match, the join, the go. If everything is terracotta, nothing is.
- Text on `--cortado` is `--paper`. Text on `--crema` is `--espresso`.
- Backgrounds are always warm. If you ever reach for `#FFFFFF` or `#000000`, stop — use `--paper` / `--espresso`.

---

## Typography

Pairing a characterful serif with a humanist sans — warm and editorial, deliberately **not** Inter-on-everything.

- **Display / headings — [Fraunces](https://fonts.google.com/specimen/Fraunces)** (Google Fonts). Optical serif with soft, slightly old-timey warmth. Use the "Soft" optical axis, weights 400–600. This is the café's hand-painted sign.
- **Body / UI — [Hanken Grotesk](https://fonts.google.com/specimen/Hanken+Grotesk)** (Google Fonts). Friendly, legible, rounded humanist sans. Weights 400 / 500 / 700.
- **Detail / numerals — [Space Mono](https://fonts.google.com/specimen/Space+Mono)**, used *only* for small receipt-style labels, times, and counts (e.g. "ROUND 04", "2:30 PM"). It gives a menu-board / order-ticket feel. Never for paragraphs.

### Scale
| Use | Font | Size / weight |
|-----|------|---------------|
| Hero | Fraunces | 48–56px / 500, tight leading |
| H1 | Fraunces | 34px / 500 |
| H2 | Fraunces | 26px / 500 |
| H3 | Hanken Grotesk | 19px / 700 |
| Body | Hanken Grotesk | 16px / 400, 1.55 line-height |
| Small | Hanken Grotesk | 13.5px / 500 |
| Ticket label | Space Mono | 12px / 400, uppercase, +0.08em tracking |

Headlines can be a touch oversized and confident. Let Fraunces breathe.

---

## Shape, space & light
- **Radius:** generous and cup-like. Cards `16px`, buttons/pills `999px` (fully round), inputs `12px`. Nothing sharp-cornered.
- **Spacing:** roomy. Base unit `4px`; lean on `16 / 24 / 32` for comfortable, unhurried layouts.
- **Elevation:** shadows are *warm light*, never grey. Use a soft brown-tinted shadow: `0 8px 24px rgba(107,66,38,0.12)`. Low and diffuse, like afternoon café light.
- **Borders:** 1px `--ring`, used sparingly — warmth comes from fills and shadow, not hard lines.

## Components direction
- **Buttons:** fully rounded pills. Primary = `--cortado` fill, `--paper` text. Secondary = `--paper` fill with `--ring` border, `--espresso` text. They should feel pressable and warm, with a gentle lift on hover.
- **Cards (a Circle, a match):** `--paper` surface, 16px radius, warm soft shadow, generous padding. Think a cocktail napkin with a note on it.
- **Badges / tags (starters, states):** `--crema` fill with `--espresso` text for neutral; `--sage` for paused; `--leaf` for connected.
- **Avatars:** circular, and when an image is missing, use a **coffee-ring** placeholder (a thin terracotta ring) with the person's initials in Fraunces.
- **Inputs:** `--paper` fill, 12px radius, `--ring` border, `--cortado` focus ring.

## Motifs
- **The coffee ring.** A single thin circular stain/ring is the signature mark — use it behind avatars, as a bullet, as a section divider, as the loading spinner. It's the logo's heartbeat.
- **The cup & the pair.** Two overlapping circles (two cups, two people) is the core logo idea — simple, warm, legible at 16px.
- **Imagery:** candid, warm-lit, real hands and real mugs. Never glossy stock "diverse team high-fiving over laptops."

## Don'ts (the anti-generic guardrails)
- ✗ No Inter / Roboto / system-font-only. Use the pairing above.
- ✗ No teal or electric-blue "tech" accent. The jolt is terracotta.
- ✗ No pure white or pure black. Everything warm.
- ✗ No flat, cold, hard-cornered minimalism. No harsh grey drop shadows.
- ✗ No coffee-pun overload. One wink per screen, max.
- ✗ No generic gradient-mesh hero blobs. Keep it tactile and hand-made.
