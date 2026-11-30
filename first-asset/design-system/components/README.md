# Components (spec)

Source of truth: Figma › *Ford Nuclear Reactor V2* › page **UI** › section **component** (`118:857`).
These are **specs**, not code yet. Build each one in `src/ui/` of the app that needs it (Three.js panel for VR, HTML/CSS for desktop), using **only** tokens from `../build/`.

Token names below are the Figma names; in CSS they become `--color-bg-panel`, and in TS `color.bg.panel`.

> Not included on purpose: glass / blur effects. Panels use the translucent `color/bg/panel` fill only.

---

## Surfaces

| Component | Anatomy | Tokens | Variants / props |
|---|---|---|---|
| **popup** (pattern, not a component) | vertical stack: `popupHeader` → content → `popupActions` | bg `color/bg/panel`, radius `radius/xl`, padding `space/16`, gap `space/24` | width 543 (default) · 720 (media) |
| **popupHeader** | title + description | title `typography/heading/xl` `color/text/primary`; description `typography/body/lg` `color/text/secondary`; gap `space/8` | `title` text · `description` text · `showDescription` bool |
| **popupActions** | row of `button` | gap `space/8`, buttons fill width | `count` = 1 (primary) · 2 (secondary + primary) |
| **taskPanel** | title, `progress bar`, list of `Task` | bg `color/bg/overlay`, radius `radius/lg`, padding/gap `space/16` | `title` text; task done states via `Task` / `Bar` |
| **wristMenu** | `taskPanel` + quick teleport panel + actions row | gap `space/8`; quick teleport panel bg `color/bg/overlay`, radius `radius/lg`, padding `space/16`, gap `space/12` | `showTeleport` bool · `showActions` bool. **Rule:** hidden while a task popup is shown |

## Controls

| Component | Tokens | Variants / props |
|---|---|---|
| **button** | height `size/button/height` (56), radius `radius/md`, label `typography/label/md` | `variant` primary (`color/bg/accent`) · secondary (`color/bg/overlay`) · subtle (`color/bg/strong`) × `state` default · hover · disabled; `label` text · `showIcon` bool · nested `iconButton` icon swap |
| **iconButton** | circle (`radius/full`) | `style` primary · secondary · subtle × `state` default · hover · selected · accent × `size` sm (16) · md (24); `icon` swap |
| **menuButton** | height 40, radius `radius/md`, padding `space/10`/`space/12`, gap `space/8`, bg `color/bg/overlay`, icon `size/icon/md`, label `typography/label/sm` | `state` default · hover (+ `color/border/hover`); `label` text · `icon` swap |
| **quickTeleport** | 52×60, radius `radius/md`, number `typography/heading/lg`, name `typography/caption` | `state` default (`color/bg/subtle`) · hover (`color/bg/subtle-hover` + `color/border/hover`) · current (`color/bg/accent`); `number` · `name` text. Spots: 1 Lobby · 2 Bridge · 3 Core · 4 Cooling (= keys 1–4 on desktop) |
| **controller** (virtual joystick) | ring `color/bg/neutral`, arrows, handle | `state` default · hover · active · highlight × `direction` none · up · right · down · left |

## Feedback & guidance

| Component | Tokens | Variants / props |
|---|---|---|
| **instructionChip** | radius `radius/lg`, padding `space/10`/`space/20`, gap `space/10`, label `typography/label/md` | `state` default (`color/bg/accent-translucent`) = instructing · active (`color/bg/accent-translucent-hover`) = gesture in progress; `label` text · `icon` swap (gesture-pinch / gesture-point / gesture-move …) |
| **toastMessage** | radius `radius/lg`, message `typography/body/md` | `type` info (`color/bg/accent-translucent-subtle`, icon info) · success (`color/bg/accent-translucent`, icon check) · warning (`color/bg/sunken`, icon warning on `color/bg/warning`) · error (`color/bg/sunken`, icon error on `color/bg/danger`); `message` text · `showIcon` bool |
| **tooltip** | like toast, single line | `message` text · `showIcon` bool |
| **hint** | bg `color/bg/sunken`, radius `radius/md`, padding `space/8`, gap `space/4`; message `typography/body/sm` | nested `tag` (error/warning/system) · `message` text · `showTag` bool |
| **tag** | pill (`radius/full`), `typography/caption` | `type` error (`color/bg/danger`) · warning (`color/bg/warning`) · system (`color/bg/accent`); `label` text |
| **skillChip** | pill, bg `color/bg/subtle`, check icon `color/icon/highlight`, label `typography/label/sm` | `label` text |

## Quiz

| Component | Tokens | Variants / props |
|---|---|---|
| **quizOption** | height 52, radius `radius/md`, padding `space/16`, label `typography/body/md` | `type` single (circle check) · multiple (square check) × `state` default · hover · selected · correct · wrong; `label` text |
| **Check** | 20×20 | `state` default · selected · correct · wrong × `shape` square · circle |
| **Task** / **Bar** / **progress bar** | — | `done` yes · no |

---

## Icons
`../icons/*.svg` (41). All use `fill="currentColor"`. UI icons are 24×24; `gesture-*`, `check`, `location` are 96×96 artboards (scale down).
Color with `color/icon/*` tokens.
