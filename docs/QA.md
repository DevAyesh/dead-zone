# QA record

## M1 — solo training yard

Verified on cloud Linux with Node 24.24.0 and Chromium 143 using SwiftShader:

- Dependency install, TypeScript check, all four Vitest tests, and Vite production build passed.
- Chromium at 640 x 400 entered training, rendered the yard, advanced the player with W, and paused on Escape.
- The local Express endpoint returned HTTP 200 with status ok.
- The minified client payload measured about 2.73 MB (0.96 MB gzipped), including physics WASM. This is a build-size baseline, not an FPS benchmark.

Not yet verified: real multiplayer, mobile controls, Windows runtime, physical GPU performance, Docker, or remote hosting. The M1 crouch changes stance and speed but does not let players fit under low obstacles.
