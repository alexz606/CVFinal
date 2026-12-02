---
name: apple-hig-interaction-design
description: "Apple Human Interface Guidelines applied to this web app: one clear primary action, sheets and navigation, feedback and progress, permission priming, empty states, gestures and 44pt touch targets. Use when designing flows, screens or interactions."
---

# Apple HIG interaction design

Owner: `ux-designer-apple-hig` (Wren) · Used by: `ui-designer-apple-liquid-glass`, `accessibility-expert`, `frontend-engineer`

## Core flows
1. **Add photo** (primary action, always reachable): Choose photo · Take photo (if camera
   available) · drag/paste on desktop.
2. **Processing**: immediate preview of the photo, progress with stage text, cancel.
3. **Result**: palette swatches ordered by dominance; tap a swatch to copy HEX (confirm with a
   brief toast); options: K slider, re-run, crop to subject (if detected).
4. **Library**: newest first grid; open entry; delete (with undo); export/import.
5. **Settings**: palette size, color format, storage used, persist status, about/privacy.

## HIG principles to apply
- Clarity, deference to content, depth (layers via glass sheets).
- One primary action per screen; destructive actions confirmed or undoable.
- **Feedback** within 100 ms for every action; progress for anything > 1 s.
- **Permission priming:** explain why before triggering the camera prompt; graceful denial path.
- **Empty states** that teach: first-run library shows how to add a photo.
- Touch targets ≥ 44×44 pt; standard gestures only (tap, swipe-to-delete optional with button
  alternative); keyboard shortcuts on desktop.
- Respect system settings: dark mode, reduced motion, reduced transparency, larger text.

## Deliverables
User flow diagram, screen list with all states, copy deck, and an interaction spec per screen,
handed to Sable (visuals) and `frontend-engineer` via the orchestrator.

## Undo delete: no time limit (D-006; `docs/design/flow-and-states.md` §10.2)
Delete at once in IndexedDB, **keep the full `getEntry(id)` result (with Blobs) in memory**, and Undo calls `restoreEntry(entry)`
(same ids, one transaction). Show a **persistent "Undo delete" button** beside the "Your library" heading until the next delete or
the page is left; never a timed toast. After a delete, focus goes to **Undo delete** (D-008 V2). Do not depend on a `pagehide` write.

## Dialogs and announcements (Noor A-series, D-007)
Live regions go **inside** every modal dialog (the page is inert behind it). Announce a message by focus **or** by an alert, never
both with the same text. Give dialogs `scroll-padding` for sticky headers/footers so focus is never hidden. Banners: max 2 visible, "[n more]".
