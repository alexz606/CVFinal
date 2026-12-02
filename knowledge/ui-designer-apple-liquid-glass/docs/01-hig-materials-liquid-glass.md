# Apple HIG — Materials and Liquid Glass

**Source:** Human Interface Guidelines › Materials, https://developer.apple.com/design/human-interface-guidelines/materials
(read Dec 2026 via the HIG JSON at developer.apple.com/tutorials/data/design/human-interface-guidelines/materials.json)

## What a material is
"A material is a visual effect that creates a sense of depth, layering, and hierarchy between foreground and background
elements." Apple has two types: **Liquid Glass** and **standard materials** (ultra-thin, thin, regular, thick).

## Liquid Glass rules (quoted)
- "Liquid Glass forms a distinct functional layer for controls and navigation elements — like tab bars and sidebars —
  that floats above the content layer".
- "**Don't use Liquid Glass in the content layer.** … Instead, use standard materials for elements in the content
  layer, such as app backgrounds." Exception: transient controls like sliders and toggles take on Liquid Glass while active.
- "**Use Liquid Glass effects sparingly.** … overusing this material in multiple custom controls can provide a subpar
  user experience by distracting from that content. Limit these effects to the most important functional elements".
- Variants: **regular** "blurs and adjusts the luminosity of background content to maintain legibility". **clear** "is
  highly translucent", so use it only "for components that appear over visually rich backgrounds".
- Dimming for clear glass: "If the underlying content is bright, consider adding a dark dimming layer of 35% opacity."
- "Help ensure legibility by using vibrant colors on top of materials." "Thicker materials, which are more opaque, can
  provide better contrast for text … Thinner materials … help people retain their context".

## HIG Color on Liquid Glass (https://developer.apple.com/design/human-interface-guidelines/color)
- "By default, Liquid Glass has no inherent color, and instead takes on colors from the content directly behind it."
- "Apply color sparingly to the Liquid Glass material, and to symbols or text on the material."
- "Avoid using similar colors in control labels if your app has a colorful background." This matters here because the
  content is a colorful photo.

## Translating to CSS (this app)
| HIG concept | CSS |
|---|---|
| functional layer over content | `position: sticky/fixed` toolbar, palette tray and sheets above the photo |
| regular glass | `background: rgb(var(--glass-tint) / .72); backdrop-filter: blur(24px) saturate(1.6)` |
| thicker material for text | raise alpha (dark scheme measured: .70 → 5.76:1 worst case; .80 → 8.25:1 for `--ink` but only 4.2:1 for `--ink-2` on a fill; **.84 is the final token**, D-008) |
| clear glass over bright content | add a `rgb(0 0 0 / .35)` dimming layer under the control |
| standard materials in content | solid or lightly tinted surfaces for library cards and backgrounds, no blur |
MDN `backdrop-filter`: "lets you apply graphical effects such as blurring or color shifting to the area behind an
element … to see the effect the element or its background needs to be transparent or partially transparent."
https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter

We evoke the style only. Apple's SF fonts, SF Symbols and system assets are licensed for Apple platforms, so use
`system-ui` and our own icons.
