# Project Deadzone

An original browser-based cooperative survival game. **Playable slice: solo/private training and a five-wave survival prototype with extraction.**

```bash
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Use a desktop browser with WebGL 2. Select **Enter training yard**. WASD moves, Shift sprints, Space jumps, C crouches, and Esc pauses. Click to use equipment, R reloads, and 1–7 select a slot. Mouse aiming uses pointer lock; drag-to-look is available where locking is denied. Arrow keys also support forward/back and turning.

- `npm run typecheck`, `npm test`, `npm run build`
- Browser QA: `npx playwright install chromium`, then `npm run e2e`.
- `npm run server` starts the local JSON health check at `http://127.0.0.1:4100/health`.
- Client, server, and shared packages are separate. The yard meshes and colliders come from the same shared level layout.
- The crouch lowers camera height and walking speed; the collision capsule is unchanged in M1.
- The yard uses original procedural geometry and materials. No external art or audio included.

## Multiplayer development

Start the website as above and run `npm run server` in a second terminal. Open
`http://127.0.0.1:5173` in two independent browser sessions. Enter nicknames,
create and join the same private room, ready both players, then start as host.
Choose **Training** or **Survival** before starting, then use **Enter match** in each browser. The solo survival button begins a stand-alone run. A refresh in the same tab can resume the
seat within 60 seconds.

Vite forwards local WebSocket connections to port 4100. For an independently
hosted client, set `VITE_SERVER_URL` before building and set `ALLOWED_ORIGINS`
on the server to the exact frontend origin. The staged public pilot is
documented in [Networking](docs/NETWORKING.md); no public endpoint was opened.

## Survival controls

Choose a difficulty and start **Solo survival**, or let the room host choose
**Survival**. Defend the relay through five waves. Walk over glowing supply
crates to collect them; use **E** at the amber supply ring to spend earned
credits on armor and reserve ammo. Hold **E** near a downed teammate to revive
them before they bleed out. After the Warden is down, bring all surviving
players into the green ring and hold it to extract. The host can return a
finished match to the lobby.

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

No public endpoint is published. A cloud browser test does not validate a player's Tailscale or VPS setup.

Original art, licensing and generation: [assets](docs/ASSETS.md).
