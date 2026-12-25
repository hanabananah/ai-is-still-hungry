# A.I. is still hungry

A dark, satirical 3D game that runs in the browser. You steer Andrea Izza (A.I.), a hollow thing in a plush costume, along an endless track until nobody is left.

Static site: no build step and no server code. Any web host can serve this folder.

- `index.html`: page, game rules, dialogue, sound and picture grading
- `world.js`: track, stadium, failing lights, rain, held objects
- `actors.js`: monster and people (materials, movement)
- `monster.js`, `people/*.js`: packed 3D models
- `runs.js`: running motion, from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu)
- `three.min.js`: three.js r180 (MIT)

People: MakeHuman / MPFB bodies, skins, hair and clothes (CC0) assembled with HumanForge (MIT). The monster, track and held objects are original.
