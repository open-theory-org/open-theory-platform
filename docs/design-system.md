# OpenTheory design system

The platform uses the visual language of [open-theory.org](https://open-theory.org) (source: `open-theory-website/src/index.css`). Every brand value below is taken from the live site. The only additions are what the platform needs and the website doesn't: status colours, code blocks and controls for dense views.

The living reference is the `/design-system` route (`app/(site)/design-system/page.tsx`). Tokens are defined in `app/globals.css`. Components are in `components/ui` and imported from `@/components/ui`.

## Principles

1. **Paper and ink.** A warm grey page (`#f2f2f2`), near-black ink (`#010101`) and hairlines. Grey wells hold anything secondary. No shadows, no gradients, no white cards.
2. **Square by default.** Buttons, chips, inputs, tables and panels have square corners. The only rounded surface is the 28px figure panel that holds a diagram.
3. **Colour means status.** Colour appears only to show the status of a result, always with a distinct glyph shape and a text label.
4. **Grey until it matters.** Navigation, notes and inactive controls are grey (`ink-3`) and turn ink on hover or when active. The brand dot marks the current item.
5. **Light only.** The website has no dark theme, so neither does the platform.

## Tokens

Tailwind utilities follow the token name (`bg-paper`, `text-ink-3`, `border-line-strong`, `fill-st-verified`). CSS variables are `--color-<token>`.

### Surfaces

| Token | Value | Use |
|---|---|---|
| `paper` | `#f2f2f2` | Page background |
| `well` | `#e4e4e4` | Figure panels, chips, code, quiet buttons |
| `well-soft` | `#ececec` | Lemma nodes |
| `well-deep` | `#d8d8d8` | Theorem nodes |
| `nav` | paper at 72% | Sticky header, with `backdrop-blur-[16px]` |

### Ink

| Token | Value | Use |
|---|---|---|
| `ink` | `#010101` | Text, primary buttons, the dot |
| `ink-2` | `#6b6b6b` | Secondary text (the only grey for body copy you need to read) |
| `ink-3` | `#8a8a8a` | Nav links, notes, inactive tabs |
| `ink-4` | `#b0b0b0` | Index numerals (`001`) |
| `ink-5` | `#b5b5b5` | The grey continuation of a two-tone headline |

### Lines

| Token | Value | Use |
|---|---|---|
| `line` | ink at 14% | Column dividers |
| `line-strong` | ink at 20% | Rules, list rows, table rows |
| `line-edge` | ink at 38% | Diagram edges |
| `line-ink` | ink at 55% | Diagram node outlines, arrowheads |

### Status (functional)

| Display status | Token | Value | Glyph |
|---|---|---|---|
| Unexplored | `st-unexplored` | `#8a8a8a` | dashed ring |
| Conjectured | `st-conjectured` | `#b8322a` | ring |
| In progress | `st-progress` | `#1f6fd1` | half disc |
| Proved (on paper) | `st-proved` | `#a87a10` | disc |
| Verified (proved and checked by Lean) | `st-verified` | `#11825a` | sealed disc |
| Refuted | `st-refuted` | `#010101` | struck ring |
| Definition | `st-definition` | `#8a8a8a` | square |

The status colours were validated for contrast against `paper` and `well`, and for separation under normal vision and colour-vision deficiency. Conjectured (red) and verified (green) are close for deuteranopes, so **never use a status colour on its own**: render `StatusGlyph` or `StatusMark`, or a text label, next to it. In a treemap or matrix cell, put the glyph or label in the cell or in its tooltip.

### Type

Satoshi (variable, `app/fonts/Satoshi-Variable.woff2`) for everything. Geist Mono only for Lean code, declaration names and result ids.

| Token | Spec | From the site |
|---|---|---|
| `text-display` | 72 / 1.02, −0.03em | hero h1 |
| `text-manifesto` | 36–64 / 1.04, −0.045em | manifesto |
| `text-headline` | 32–44 / 1.05, −0.04em, use with `font-heavy` | section h2 |
| `text-essay` | 30 / 36 | essay paragraphs |
| `text-title` | 22 / 1.2, −0.03em, use with `font-heavy` | card h3 |
| `text-lead` | 18 / 1.4 | approach list |
| `text-body` | 16 / 22.4 | body, nav |
| `text-note` | 14 / 1.45 | card body, notes (pair with `text-ink-3`) |
| `text-index` | 12, +0.12em | `001` numerals (pair with `text-ink-4`) |

Weights: `font-book` (450) for reading, `font-heavy` (680) for headings. Use sentence case everywhere. Labels are not uppercase.

### Shape, space, motion

- Radius: `0` for controls; `rounded-node` (3px) for definition nodes; full pill for lemma and theorem nodes; `rounded-figure` (28px) for figure panels.
- Page gutter `--ot-pad` 40px (24px below 768px); column gap `--ot-gap` 20px; `.ot-grid` is the 12-column grid.
- Sections are spaced 72–120px apart.
- Easing `ease-ot` = `cubic-bezier(.215, .61, .355, 1)`. Hover: grey to ink, or opacity .88 on ink blocks. `.ot-link-line` draws an underline in over 600ms.

## Components (`@/components/ui`)

| Component | Props | Site origin |
|---|---|---|
| `Dot` | `size=10` | `.brand-dot` |
| `Brand` | `href='/'`, `suffix?` | `.brand` |
| `Button` / `ButtonLink` | `variant: primary \| well \| quiet \| outline`, `size: sm \| md \| lg`, `arrow?`; `ButtonLink` adds `href`, `external?` | `.btn-start`, `.nav-platform`, `.btn-community` |
| `buttonClass()` | same options, returns the class string | |
| `Chip` | `tone: well \| outline \| ink`, `mono?` | `.manifesto-play` |
| `StatusGlyph` | `status`, `size=12` | new |
| `StatusMark` | `status`, `label?`, `hideLabel?` | new |
| `STATUS_META`, `STATUS_ORDER` | labels, utility classes, stroke vars, descriptions, legend order | new |
| `IndexLabel` | `n`, `digits=3` | `.focus-index` |
| `SectionHeading` | `title`, `note?`, `as='h2'` | `.approach h2 + p` |
| `Statement` | `children`, `muted?` | `.theory-copy` |
| `NumberedList` | `items` | `.approach ol` |
| `Figure` | `caption?`, `className` | `.theory-figure` |
| `Columns` | `cols: 2 \| 3 \| 4` | `.focus-row` |
| `MetricStrip` | `metrics: {label, value, note?}[]` | `.focus-row` with numbers |
| `LineList` | `items: {label, note?, href?, external?}[]` | `.community-lines` |
| `Rule` | | `.rule` |
| `CodeBlock` | `children: string`, `title?`, `meta?` | new |
| `Tabs` | `items: {id, label, count?}[]`, `value`, `onChange`, `label`, `idPrefix='ot'` | nav links + brand dot |

`Tabs` handles the tab list and arrow-key navigation. Give each panel `role="tabpanel"`, `id={`${idPrefix}-panel-${id}`}` and `aria-labelledby={`${idPrefix}-tab-${id}`}`. The active dot hangs 14px to the left of the first label, so leave room for it in the gutter.

## Diagrams

Draw graphs as SVG on a `Figure` and use the shared classes so every diagram matches the homepage proof DAG:

- `.ot-dag-edge` for edges: 1.1px, `line-edge`, cubic curves that bend 18% of the horizontal offset.
- `.ot-dag-arrow` for 7px triangular arrowheads.
- `.ot-dag-node` for node outlines. Fill definitions with `paper` (3px corners), lemmas with `well-soft` (pill) and theorems with `well-deep` (pill).
- `.ot-dag-label` for 8.5px Satoshi 500 labels, centred.
- Show status with a `StatusGlyph` inside the node, not by recolouring the node.

## Data views

The map (`/`) and the open-problem views (`/problems`) are all generated from one knowledge graph (`content/`, read through `lib/registry.ts`).

### The map

- It is an app shell that fills the viewport, with no hero and no footer. It has three columns: a 250px index on the left, the canvas, and a 400px inspector that appears only when something is selected.
- The index lists the theorem families and the assumption axes as hairline rows with grey counts. The active row turns ink and gets the brand dot.
- The toolbar above the canvas holds search on a `well` field and `?` for a short how-to-read popover.
- The canvas is a 28px-radius `well` panel. The map floats on it like a document on a desk, with the status legend in a hairline `paper` box centred at the top and the camera controls (+, −, fit) as stacked 44px square buttons at the bottom right.

### One world, one camera

- The whole map is laid out once, in world units. The **assumption space** sits on top (60% of the height) and the **theorem space** runs below it as a horizontal band, with T1–T6 and Foundations as side-by-side columns. Everything inside is squarified.
- The camera (d3-zoom) pans and zooms freely, from a quarter of the fitted scale up to deep inside a cell. Scroll zooms, drag pans, double-clicking a block frames it, and "fit" frames the whole map.
- Text never scales with the camera. Labels and markers are drawn at a constant screen size and **appear once their cell is large enough on screen**:
  - A group label appears when its header strip is at least 12px tall on screen. The header strips are 30, 24, 16 and 12 world units by depth, so at the fitted scale you read the spaces, the axes and T1–T6, and zooming reveals the deeper families.
  - A result always shows its `StatusGlyph` marker. Its id and title appear once the cell is about 86 × 44px on screen.
  - An assumption leaf shows its name once the cell is about 48 × 18px, plus its Mathlib names when there is room.
- Fills alternate `paper` and `well-soft` by depth, with 2px gaps, square corners and no borders. The two spaces have a 1px `line-ink` outline.
- Search, the index and inspector links **fly** the camera (650ms, `ease-ot` timing) to frame the selection together with everything its edges reach. Clicking on the map selects without moving the camera.
- Hovering a cell shows a hairline-bordered `paper` tooltip: the name or path, then one mono line of counts.

### The graph on the map

The graph is drawn directly on the map, as straight lines between anchors in screen space, with 2.6px dots at the far ends and a target ring (a 10px ink circle with a 3.6px dot) on the selection.

| Edge | Stroke | Meaning |
|---|---|---|
| depends on | ink, 1.3px | a proof dependency |
| generalizes | ink, 1.3px, dashed `5 4` | extends a special case to a larger region |
| assumes | `line-ink`, 1px | a result's assumption (it links the two spaces) |
| stronger assumption | `line-ink`, 1px, dashed `2 3` | a result inside the selected region |

- Results anchor on their status marker. Groups anchor on their label. Assumption leaves anchor on their centre.
- The selected cell gets a 1.6px ink outline. When an assumption is selected, the theorem-space groups that stand for the same region get a dashed `line-ink` outline.
- Unrelated leaves fade to 35% opacity. A selected assumption lights its whole region (every stronger assumption inside it).
- "All dependencies" adds every result-to-result edge at 28% opacity.

### Inspector

- From the top: a kind line (`StatusMark` plus the kind, or "Assumption · axis"), a `text-title` heading, the mono declaration or id, and "Part of" links. Then the summary, the statement on a `well`, a key–value list (id, Lean status, stage), a primary "Theorem card →" button, and an outline "Lean ↗" button (disabled until the Lean core repository is linked).
- Below that are collapsible sections between hairlines: a ▸ marker, the title in 16px medium, and a grey count (Assumptions, Depends on, Used by, Generalization, Literature).
- The close button is a 36px square `line-strong` box.

### Open-problem views

- `Tabs` switch between Targets, Matrix and Timeline (`?view=`).
- **Matrix:** rows are research stages and columns are T1–T6, in a `well` figure table with 3px cell spacing. A filled cell (`well-soft`) shows its most advanced status as a glyph, a label and a count. An empty cell has a dashed `line` border and an em dash.
- **Targets and Timeline** use the 280px heading column next to hairline rows.

### Status in every view

- Show a status with `StatusGlyph` or `StatusMark` and its label, never with colour alone.
- Mathematical status and Lean status are separate. "Verified" is shown only when a result is proved and the Lean core repository reports it as kernel-verified. The Lean status is shown as grey text, never as a second colour.
- Math is rendered with KaTeX through `components/math/Tex` (`<Tex>` for LaTeX, `<RichText>` for prose with inline `$…$`).

## Don't

- Don't use raw Tailwind palette colours (`neutral-*`, `emerald-*`, `sky-*`) or `white`. Use the tokens.
- Don't add shadows, gradients, rounded buttons or uppercase labels.
- Don't show a status by colour alone.
- Don't use mono for prose or labels.
