# CForge design rules

CForge is for first-year IT students learning C. Every page should answer three questions in this order: what do I do next, how am I doing, what is weak. These rules come from the Learning Analytics polish and apply to every page.

## 1. One focal point per page

- Each page has one standout element: its main next action (Up next, Continue, Start the skill check, Run).
- Only the focal point gets a stronger surface: the accent tint (`--accent-soft`), with one primary button inside it.
- Everything below it is calm detail: plain text, ruled lists and tables, with no competing highlight.

## 2. Hierarchy through type and spacing, not boxes

- Show what matters by type size, weight and space. Don't put a box around a section to show that it exists.
- Sections sit on the page canvas under an `h2`. Lists inside a section use hairline dividers (`divide-y divide-line` with `border-y border-line`).
- A framed surface (`cf-panel`) is only for content that needs an edge: tables, forms, code and editors, visualizers, and the focal block.
- A section title has at most one short aside on its right, such as a count or a link. Explanations go in the info popover by the page title, not under section titles.
- Cards in a row keep their own height (`items-start`). If side by side leaves a large empty area, stack them.

**Exceptions: pages built from side-by-side panels that must line up.** These pages keep their cards, including equal-height rows where they were approved:

- the module overview: every section is a card, rows equal height
- the activity workspace: task panel, code panel, tool panel and tool rail
- the lab page: setup card, code and memory panels

The "no box around every section" rule is for pages that read top to bottom, such as the Dashboard, Learning Path and Profile and Settings.

## 3. Theme tokens

Use the CSS variables in `src/styles/tokens.css` through Tailwind names (`bg-surface`, `text-ink-muted`, ...). Never write a raw hex value in a component.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--canvas` | #f6f7f9 | #0f1420 | Page background |
| `--surface` | #ffffff | #161c2a | Framed surfaces, menus, popovers |
| `--sunken` | #eef0f4 | #0b0f18 | Bar tracks, hover rows, code wells |
| `--line` | #dde1e8 | #262e40 | Hairlines and frames |
| `--line-strong` | #8a93a5 | #66738f | Input and button borders (3:1 or higher) |
| `--ink` | #1b2230 | #e6e9f0 | Main text |
| `--ink-muted` | #4c566a | #a3adc2 | Secondary text, labels |
| `--ink-faint` | #667085 | #8591a8 | Meta, goals, dimmed empty rows (4.5:1 or higher on canvas and surface) |
| `--accent` | #2b4acb | #8ba2ff | Actions, links, focus (see section 6) |
| `--accent-soft` | #e8ecfb | #1c2547 | The focal block tint, the current nav item |

Dark theme is the default. Every change is checked in both themes.

## 4. Spacing: one 8px scale

- Steps: 4 (inside a control only), 8, 16, 24, 32, 48. In Tailwind: `1`, `2`, `4`, `6`, `8`, `12`.
- Between page sections: 32 (`space-y-8`).
- Page title to the first controls: 16 (`space-y-4`). No large empty band under the title.
- Inside a list row: 8 to 16 vertical. Gaps between controls in a row: 8 or 16.
- No odd values (12, 20, 28) for layout gaps.

## 5. Type scale

Fonts: IBM Plex Sans for the interface, JetBrains Mono for code, memory and objective codes. Weights 400, 500 and 600 only.

| Role | Size | Weight | Notes |
|---|---|---|---|
| Page title (`h1`) | 2rem (32px) | 600 | Clearly the largest text on the page; line-height 1.2 |
| Key number | 1.75rem (28px) | 600 | `tabular-nums` |
| Focal title | 1.25rem (20px) | 600 | The objective or activity in the focal block |
| Section title (`h2`) | 1.125rem (18px) | 600 | One step below the key numbers |
| Body | 1rem (16px) | 400 | Line-height 1.5 to 1.6 |
| Secondary, labels | 0.875rem (14px) | 400 or 500 | Labels above controls, list meta |
| Meta | 0.75rem (12px) | 400 | Timestamps and legal text only, never the main content of a list or table |

- Muted one-line notes (empty sections) may use 15px.
- Don't add new sizes.

## 6. Colour: when each colour may be used

**The periwinkle accent (`--accent`) is for actions only:**
- primary buttons
- links
- the focus ring
- the current navigation item
- the Up next highlight

It never marks a status, a difficulty or a category.

**Status colours carry status meaning only.** Each status has its own colour, and the status name is always written beside it, so colour is never the only signal:

| Status | Colour | Shape |
|---|---|---|
| Not Assessed | `--ink-faint` | Hollow ring |
| Needs Development | `--error` (red) | Dot |
| Developing | `--warn` (amber) | Dot |
| Applying Independently | teal `--applying` (#0a6e7a light, #87d5d8 dark), never the accent | Dot |
| Demonstrated Competency | `--ok` (green) | Dot |
| Needs Reinforcement | `--reinforce` (magenta) | Outline with a refresh icon |

**Other colour rules:**
- `--error` is also used for errors in forms and code.
- `--ok` and `--warn` are also used for the independent and guided bars, which always carry a written label.
- Difficulty has no hue: it is the word plus one to three filled dots.
- Use solid surfaces. The only tone change allowed is the focal block's accent tint. No gradients.

## 7. Motion

- At most one short staggered reveal per page, on load only (`cf-rise`, about 200ms), never replayed by filters or state changes.
- Motion that answers an action, such as opening, expanding or confirming, is allowed when it shows what changed.
- With `prefers-reduced-motion`, nothing moves.

## 8. Wording

- Write what the student understands, not how the system works. "Resubmitted, no change", not "Same as before · counted once".
- Status names are always exact: Not Assessed, Needs Development, Developing, Applying Independently, Demonstrated Competency, Needs Reinforcement.
- Buttons are a verb, plus an object where it helps: "Start the skill check", "Reset filters", "Continue".
- No emojis. No "demo", "mock", "fake" or "simulated" in app text. Memory addresses are "teaching addresses".
- Tutor text is labelled AI-generated or Rule-based.

## 9. DO NOT USE

- identical bordered rounded cards around every section
- rows of equal look-alike tiles
- full-width dropdown grids for filters
- long sentences under section titles
- scroll boxes inside the page
- cards stretched to a neighbor's height leaving them empty
- two statuses with the same color
- status colors that reuse the action accent
- system wording
- dot-separated meta text where a phrase reads better
- glows, gradient buttons, decorative icons, extra badges

## 10. Accessibility

- Touch and click targets at least 44 by 44px (`min-h-11`, `min-w-11` for icon buttons).
- Visible focus on everything that can be focused (the 2px accent outline). Never remove it.
- WCAG 2.1 AA contrast: 4.5:1 for text, 3:1 for large text, borders of controls and chart marks. Check both themes.
- Headings in order: one `h1` per page, then `h2`, then `h3`, with no skipped levels.
- Every control has a visible label. Collapsible groups are real buttons with `aria-expanded`.
- Colour is never the only signal: a word, an icon or a shape goes with it.
- Reduced motion is honoured (section 7).
- No sideways page scroll at 390px. A wide table may scroll sideways inside its own region only.

## 11. Before a page is done

1. Screenshots before and after at 1440x900 and 390x844, dark and light, from the test server, in `docs/ui/polish/<page>`.
2. Data, behaviour, routes and the meaning of the wording are unchanged. Only system wording is rewritten.
3. Typecheck, lint, unit tests, content validator, answer check and browser tests pass.
4. Checked against sections 1 to 10, and any new default pattern is written down as a candidate for section 9.
