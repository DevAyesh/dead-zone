# Project Deadzone

An original browser-based cooperative survival game. **M1 is solo training only.**

```bash
npm ci
npm run dev
```

Use a desktop browser with WebGL 2. Select **Enter training yard**. WASD moves, Shift sprints, Space jumps, C crouches, and Esc pauses. Mouse aiming uses pointer lock; drag-to-look is available where locking is denied. Arrow keys also support forward/back and turning.

- `npm run typecheck`, `npm test`, `npm run build`
- Browser QA: `npx playwright install chromium`, then `npm run e2e`.
- `npm run server` starts the local JSON health check at `http://127.0.0.1:4100/health`.
- Client, server, and shared packages are separate. The yard meshes and colliders come from the same shared level layout.
- The crouch lowers camera height and walking speed; the collision capsule is unchanged in M1.
- The yard uses original procedural geometry and materials. No external art or audio included.

## Milestones

1. Solo rendering, movement and collision.
2. Private room and real two-browser synchronization; prove the remote WebSocket path before building more assets.
3. Fictional game combat.
4. Infected enemies and waves.
5. Co-op objectives and extraction.
6. Original assets and audio.
7. UX and settings.
8. Profiling and QA.
9. Local, Funnel, Vercel and VPS deployment guides.

No public endpoint is published in M1. A cloud browser test does not validate a player's Tailscale or VPS setup.
