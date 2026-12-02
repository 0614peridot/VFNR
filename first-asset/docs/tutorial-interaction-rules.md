# Tutorial interaction rules

Source: Figma `Tutorial - introduction` (`187:844`) and the shared components documented in `design-system/components/README.md`.

## Shared flow

- The ordered step data lives in `src/tutorial/tutorial-data.ts`; renderers must not define their own labels, order, answers, or transitions.
- `TutorialController` owns the current step, quiz selections, retry hint, and completion. Desktop and XR subscribe to the same controller state.
- The sequence is Welcome → VFNR introduction → history video → knowledge check introduction → quiz → retry hint when incomplete → success → tutorial completion.
- Skip and completion close the introduction flow. An XR session interruption keeps the current controller state and shows the same step again on desktop.

## Input equivalence

- XR uses the right index fingertip, falling back to the left when the right hand is unavailable, with the shared `PokeButtons` front-to-back touch rule.
- Desktop uses pointer hover and click on the same action and option IDs.
- A target activates only once per touch/click. XR targets must be approached from the front, cross the surface, then be released before they can activate again.
- While the introduction panel is active in XR, locomotion, teleport, and the wrist menu are suppressed so a tutorial touch cannot trigger another interaction.
- The WebXR session requires hand tracking because this prototype’s tutorial deliberately uses point-touch rather than controller select.

## Visual states

- All colors, spacing, radii, sizes, and typography come from `design-system/build/tokens.*`.
- Buttons use the shared primary/secondary states; pointer or fingertip proximity maps to hover.
- Quiz options use default, hover, selected, and correct states from the Figma `quizOption` component.
- Static imagery and checkbox/icon assets are stored under `public/ui/tutorial/`; runtime code must never reference temporary Figma asset URLs.
- The history step currently uses the poster supplied by Figma. Replace its `asset` with captioned media in the shared step data when an approved video file is supplied.
