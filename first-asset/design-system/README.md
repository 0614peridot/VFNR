# VFNR design system

Single source for UI tokens, icons and component specs, shared by the VR (Three.js world-space panels) and desktop/mobile (HTML/CSS) experiences.

**Source of truth:** Figma › *Ford Nuclear Reactor V2* › page **UI** (variables: `Primitives`, `Theme`, `Layout`; text styles; section `component`; section `Icons`).
**Theme:** one theme only, *Dark Grey*. **No glass / blur effects** — panels use the translucent `color/bg/panel` fill.

```
design-system/
├─ tokens/tokens.json        # W3C Design Tokens (DTCG). Exported from Figma — do not hand-edit
├─ build/tokens.css          # generated · desktop/mobile CSS custom properties + .ds-text-* classes
├─ build/tokens.ts           # generated · Three.js VR UI ({ hex, alpha } colors, px numbers)
├─ icons/*.svg               # 41 icons, fill="currentColor"
├─ icons/index.ts            # generated · iconNames, iconUrl(name)
├─ components/README.md      # component specs (variants, props, token mapping)
└─ scripts/build-tokens.mjs  # regenerates build/ and icons/index.ts (no dependencies)
```

## Use

**Desktop / mobile (HTML/CSS)**
```ts
import '../design-system/build/tokens.css';
```
```css
.panel { background: var(--color-bg-panel); border-radius: var(--radius-xl); padding: var(--space-16); }
.title { font: var(--typography-heading-xl); letter-spacing: var(--typography-heading-xl-letter-spacing); color: var(--color-text-primary); }
```
or `<h2 class="ds-text-heading-xl">`.

**VR (Three.js world-space panels)**
```ts
import { color, space, radius, typography } from '../design-system/build/tokens';
material.color.set(color.bg.panel.hex);
material.opacity = color.bg.panel.alpha;
material.transparent = color.bg.panel.alpha < 1;
```
Sizes are px at the Figma 1× frame; convert to metres in the panel layer with one shared scale constant.

**Icons**
```ts
import { iconUrl } from '../design-system/icons';
img.src = iconUrl('settings');        // desktop: color via CSS `color`
// VR: load iconUrl(...) as a texture and tint with color.icon.primary
```

## Update from Figma
1. Change variables / text styles / icons in Figma.
2. Re-export `tokens/tokens.json` and changed SVGs (ask Claude with the Figma MCP, or export manually).
3. `node design-system/scripts/build-tokens.mjs`
4. Commit `tokens/`, `build/`, `icons/` together.

## Rules
- Use tokens only. **No hard-coded colors, spacing, radii or font sizes** in UI code.
- Use semantic tokens (`color/bg/*`, `color/text/*`, `color/icon/*`, `color/border/*`) in components. Primitives (`--blue-600`, `primitive.*`) are only for new semantic tokens.
- Never edit `build/` or `icons/index.ts` by hand — regenerate.
- Missing token or component? Add it in Figma first, then export.
- Font: **Host Grotesk** (Google Fonts). Load it in each app.

To make coding agents follow this, add one line to the repo's `AGENTS.md` (not done automatically):
> Use `design-system/` for all UI tokens, icons and component specs. Do not hard-code visual values; see `design-system/README.md`.
