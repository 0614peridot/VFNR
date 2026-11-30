VFNR ORIGINAL ENVIRONMENT PREVIEW

Install into the existing starter:
1. Extract this ZIP.
2. Copy the CONTENTS of the extracted first-asset folder into:
   C:\Users\arnav\VFNR-2\first-asset
3. Allow Windows to merge src and public. Replace vite.config.js if it is
   still the starter/demo version. If customized, add vfnr-room.html as a
   build entry instead. Other demo files remain on disk.
4. Stop Vite using Ctrl+C, then run npm.cmd run dev again from first-asset.
5. Open http://localhost:5173/vfnr-room.html in Chrome or Edge.
   Use the port Vite reports if different. Wait for Environment loaded.
6. Click Enter scene. WASD moves, mouse looks, Shift moves faster.
7. Press E near the starting sample table for the original six preparation
   questions, displayed over the scene. Return to scene and click Enter scene
   to resume movement. Esc releases the mouse.
8. 1 returns to the sample table; 2 moves to the bridge; 3 previews the core.
   R/F adjusts elevation for inspecting stairs/pool. 0 resets the view.

WHAT IS CONFIRMED:
Original exported geometry and coordinate layout are used, with the sample
spawn and bridge markers retained. Redundant LOD variants are stripped so that
only the most detailed exported variant in each group is drawn. Collision
helper meshes and named trigger/collision shapes are not drawn. Mesh buffers
unused after that removal are omitted. Original textures are retained.

LIMITS:
The GLB is about 108 MiB before ZIP compression. This is a desktop feasibility
preview, not an optimized headset release. It does not contain working Unreal
Blueprints or FMU code. Movement uses simple ray wall blocking; ground following,
stairs, doors and physics have not been reproduced. R/F and position shortcuts
are inspection aids. Some original materials and lighting did not survive
FBX conversion. The sample paddle is spawned at runtime in Unreal and was not
included in this map export. At the end of the preparation quiz, this preview
reports that missing stage. It does not pretend to perform irradiation/cooling.
The VR button provides an exploratory headset view over HTTPS; VR quiz inputs
and locomotion remain pending. No original assets have been replaced with
newly generated model assets.

Validation:
Vite production build, GLB geometry parsing, retained location markers.
Browser/headset behavior must be checked on your device.
