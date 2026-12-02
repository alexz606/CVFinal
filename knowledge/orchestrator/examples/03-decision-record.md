# Worked example 03 — settling a conflict with a decision record (docs/decisions.md entry)

```
## D-007 — Text contrast on dark Liquid Glass (2026-12-02)
Context: Sable's tray used dark glass alpha .70 (more translucent, more "glass"). accessibility-expert measured the worst
case over white photo areas at 5.76:1 — passes WCAG 1.4.3 (≥ 4.5:1) but below the team's 7:1 margin for text on
variable backgrounds.
Evidence: knowledge/ui-designer-apple-liquid-glass/examples/01 (run with --dark): .70 → 5.76:1, .80 → 8.25:1.
HIG basis: Materials — "Thicker materials, which are more opaque, can provide better contrast for text";
"If the underlying content is bright, consider adding a dark dimming layer".
Options: (a) keep .70, (b) raise to .80, (c) keep .70 and add a 35% dimming layer only over bright photos.
Decision: (b) — simplest, always legible, still visibly translucent. Revisit (c) if the design feels heavy.
Owners informed: Sable (update tokens.css), frontend-engineer (no code change beyond tokens), QA (add the dark-mode
contrast check to the a11y suite).
```

Why this is good: it cites measured evidence, quotes the governing guideline, lists the options considered, names a
single decision, and says who must act.
