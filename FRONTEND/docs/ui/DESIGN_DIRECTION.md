# CForge design direction (v2)

A calm, focused learning workspace for first-year BSIT students. Every page answers three questions: **Where am I? What should I do next? Why?** Looks serve learning: colour carries meaning (status, difficulty, errors, valid or invalid pointers) and always comes with words.

Skills used: `frontend-design` for visual direction; UI UX Pro Max for the palette and font pairing (v1) and its priority-1 and priority-2 rules (contrast, keyboard, 44px touch targets), checked by measurement; VectorLab `ux-audit` for the page audit. Measured checks: `ui-shots/audit.spec.ts` (overflow, hit targets with and without touch emulation, labels, text under 12px) and `ui-shots/keyboard.spec.ts`.

## What stays fixed

- **Fonts:** IBM Plex Sans (interface) and JetBrains Mono (code, memory cells, SO numbers), bundled; weights 400, 500 and 600 only.
- **Colours:** the approved accent and status colours in `src/styles/tokens.css`, light and dark. No new hues.
- **Status names**, exactly: Not Assessed, Needs Development, Developing, Applying Independently, Demonstrated Competency, Needs Reinforcement.
- **Behaviour:** the adaptive engine, locks, remediation, no-reveal feedback, grading and the scripted learner cases. This pass changes only how they look, read and flow.

## Token refinements (v2)

| Token | Value | Why |
|---|---|---|
| `.cf-panel` | surface, 1px `--line` border, radius **10px**, `--shadow-rest` | Page-level surfaces without a header bar. Fewer lines than `.card` |
| `--shadow-rest` | light `0 1px 2px rgba(16,24,40,.04)`, dark none | Lifts panels off the canvas in light mode (alpha < 0.08) |
| `--edge-light` | light `0 0 0 0 transparent` (was `none`), dark unchanged | Can be combined with other shadows in one `box-shadow` |
| Radius scale | controls 6px · panels 10px · pills 4px | Hierarchy by size, not one radius everywhere |
| Status edge | `inset 4px 0 0 <status colour>` (`STATUS_VAR`) | A card's status is visible at a glance, next to the status pill |

## Type scale

| Role | Size / line-height / weight |
|---|---|
| Page title | 28px / 1.2 / 600, −0.01em |
| Section title | 18px / 1.25 / 600 |
| Card title | 18px / 1.35 / 600 |
| Hero title | 24px / 1.2 / 600 |
| Body | 16px / 1.55 / 400 |
| Reading text in cards and panels (descriptions, reasons) | **15px** / 1.55, colour `ink-muted` |
| Secondary (labels, meta lines, buttons) | 14px / 1.5 |
| Meta (timestamps, addresses, kbd) | 12px only |

Text a student must read uses `ink` or `ink-muted`, never `ink-faint`. No `line-clamp` on descriptions.

## Spacing and layout grid

- 4/8 rhythm. Between page sections: 32px (`space-y-8`). Inside panels: 20px padding. List rows: 12–16px vertical.
- Content column: `max-w-6xl` (1152px), with the 240px sidebar from 1024px up. The Workspace uses up to 1800px.
- Dashboard: hero across the full width, then `1.6fr / 1fr` (skills by module | needs attention), then two equal columns (coming up | recent activity). Below 1024px, everything is one column.
- Module page: header, then one "about" panel with three columns, then **Available now** before **Locked**, two cards per row from 768px.
- One main (filled) button per screen. Other actions are outline buttons or text links.

## Surfaces

| Level | Use |
|---|---|
| L0 `--canvas` | page background |
| L1 `.cf-panel` / `.card` | panels, cards, lists (always a 1px border plus hairline row dividers) |
| L1 tint `--sunken` | code, memory cells, the ring track |
| L2 overlays | popovers, menus and dialogs: `--line-strong` border, `--shadow-overlay` |

## Motion

- Only on state changes: the progress ring fills (300ms), the "changed" marker in the visualizer, Radix overlays opening. Colour transitions are 150ms.
- `prefers-reduced-motion` removes all transitions and animations. Every changed state is also shown without motion (the left marker, the counts).
- Planned for Step 3: Sonner toasts when a status changes ("SO 1.2 is now Applying Independently"). No confetti, glass or gradients.

## Components (one of each, used everywhere)

| Component | File | Notes |
|---|---|---|
| `PageHeader` | `components/ui.tsx` | eyebrow, title, summary, actions |
| `Panel` | `components/ui.tsx` | section title outside, content on `.cf-panel` |
| `StatusPill` | `components/ui.tsx` | dot (↻ for Needs Reinforcement) plus the exact status name |
| `DifficultyMeter` | `components/ui.tsx` | the word plus 1–3 dots |
| `TryPill` | `components/ui.tsx` | Independent or Guided |
| `EmptyState` | `components/ui.tsx` | one sentence, at most one action, no illustration |
| `ProgressRing` | `components/ui.tsx` | **real ratios only** ("3 of 15 activities"), never a percentage |
| `LockNote` | `components/ui.tsx` | "Locked · needs 2 earlier skills" plus a **Why?** popover listing each one by name and status. For remediation locks it shows the engine's full reason instead |
| `Callout` / `Notice` | `components/ui.tsx`, `primitives.tsx` | coloured left edge plus a text title |
| `ActivityRow` | planned (Step 3, Objective page) | title, type icon, difficulty, state |

## Workspace: layout per width (measured, Scenario C, `2.2-M1`)

Current layout (before Step 3), measured with `ui-shots/workspace-widths.spec.ts`. Page overflow is 0 at every width.

| Width | Sidebar | Problem | Editor | Visualizer | "Check My Skill" |
|---|---|---|---|---|---|
| 1366 | 240 | 240 | **347** | 465 | wraps below Run |
| 1280 | 240 | 240 | **310** | 416 | wraps below Run |
| 1024 | 240 | 240 | **200** | 270 | wraps below Run |
| 820 | drawer | drawer button | 770 (stacked) | 772 (below editor) | one row |
| 768 | drawer | drawer button | 718 (stacked) | 720 (below editor) | one row |
| 375 | drawer | drawer button | 341 (stacked) | 343 | wraps |

At 1024 the three columns leave the editor 200px wide, too narrow to read code. Between 768 and 1023 the stacked layout makes the student scroll from code to memory.

Planned for Step 3 (proposal):

| Width | Layout |
|---|---|
| ≥ 1280 | Three resizable panels: problem (collapsible, ~22%), editor (~38%), visualizer/tests (~40%). Run and Check on one row, with Check as the only filled button |
| 1024–1279 | Problem collapsed by default (opens as a side sheet); editor and visualizer side by side, resizable |
| 768–1023 | Tabs: **Problem / Code / Memory / Tests**, one full-width view at a time. Run and Check stay pinned in the tab bar |
| < 768 | The same tabs, stacked controls. Usable, not optimised |

The tests/feedback panel stays a plain region (not a Vaul drawer); see `PROGRESS.md` for why.

## Screens in the plan

Step 3 order: Shell → Learning Path → Objective → Workspace → Skill check, Quick check and Remediation flow → Labs → Integrated → Analytics → Settings → Login and sign-up. Each got its own commit with before and after screenshots (the before set, `docs/ui/v2-before`, was removed on 2026-12-01: it showed the removed in-browser mode).

## Workspace: layout per width (after, measured)

Built in Step 3. Panels are resizable (drag, or arrow keys on the handle). Measured with `ui-shots/workspace-widths.spec.ts`; page overflow is 0 at every width.

| Width | Layout | Problem | Editor | Visualizer | Run and Check |
|---|---|---|---|---|---|
| 1366 | three panels | 260 | **378** (was 347) | 422 | one row, Check filled |
| 1280 | three panels | 260 | **378** (was 310) | 340 | one row |
| 1024 | two panels, Problem opens as a side sheet | sheet | **406** (was 200) | 340 | one row |
| 820 / 768 | tabs: Problem · Code · Memory · Tests | tab | full width | full width | pinned in the tab bar |
| 375 | the same tabs | tab | full width | full width | pinned in the tab bar |

The skill bar has no "Assistance" label or sub-skill row any more (both are in the Problem panel). The bottom panel is a plain region, collapsed to a tab bar until a run or a check.

## Layout rules (applied on every page)

- One content width: **1200px** (the Workspace is the only exception), centred, 12-column grid, 24px gaps, 20px panel padding, 32px between sections.
- Cards in one row have equal height and pinned footers. No half-empty columns: when one side is short, the other spans the full width.
- One filled button per screen. Banner buttons are outline. Details that belong elsewhere sit behind "View all →".
- Exact status names only. Percentages only for real ratios and only when there is data.
- Keyboard: roving tabindex for the Learning Path map, arrow-key splitters in the Workspace, Esc then Tab leaves the code editor, popovers return focus to their button.
- Touch (coarse pointer): buttons and standalone links are at least 44px; links inside a sentence keep their inline size.

## Components added in Step 3

`RemediationSteps`, `ActivityRow` (both in `components/ui.tsx`), the Workspace `Splitter`, breadcrumbs and the grouped sidebar in the Shell. `LockNote` now always shows the short form with the engine sentence in its Why? popover.

## Final checks (Step 4)

- Page overflow is 0 at 375, 768, 820, 1024, 1366 and 1920 on Dashboard, Learning Path, Objective, Module, Laboratories, a laboratory, Integrated, Analytics, Settings, Workspace and skill check (`ui-shots/audit.spec.ts`, touch emulation).
- With touch emulation the only small target is the visually hidden "Skip to content" link. No unlabelled controls, no text under 12px.
- Type-check, lint (0 errors), 83 unit tests, content validator (0 problems) and 12 browser tests pass.
- Not done: a screen-reader pass (no NVDA or VoiceOver run), and contrast was checked from the token values, not per rendered pixel.
