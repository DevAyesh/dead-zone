# Project Deadzone

A desktop-browser co-op survival shooter set in **Foundry 07**, an abandoned industrial research facility. Train solo or play in a private room with up to four players. Defend the relay, survive five waves, defeat the Warden, and hold the extraction zone.

**Status: playable prototype.** Movement, private rooms, arcade combat, and the survival loop are implemented. The Foundry art and audio have had a first pass. No public server is running.

## Run locally

**Prerequisites:** Node.js 22.12 or newer, npm, and a desktop browser with WebGL 2. From the repo root:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open `http://127.0.0.1:5173`. Choose **Enter training yard** to try the controls or **Solo survival** to start a run. Solo mode does not need the multiplayer server.

### Play with another browser on the same computer

1. Keep the client running and start the backend in a second terminal:

   ```sh
   npm run server
   ```

2. Check `http://127.0.0.1:4100/health`. Then open the game in two separate browser profiles or one regular and one private window.
3. Enter nicknames. Create a private room in one browser and join using its code in the other.
4. Choose **Training** or **Survival**, ready up, then start as host. Select **Enter match** in both browsers. Refreshing the same tab can restore its seat within 60 seconds.

The local client forwards WebSockets to port 4100. For a separately hosted client, copy the settings you need from [client/.env.example](client/.env.example) and [server/.env.example](server/.env.example). Set `VITE_SERVER_URL` before building the client and allow its exact origin on the backend. See the [networking and remote test guide](docs/NETWORKING.md). This localhost setup does not expose the game to friends on another network.

## Controls

| Input | Action |
| --- | --- |
| WASD, mouse | Move and aim. Drag to look if pointer lock is unavailable. |
| Shift, Space, C | Sprint, jump, and crouch. Crouch lowers the view and speed; it does not shrink the collision capsule yet. |
| Click, R, 1–7 | Use equipment, reload, or switch slots. |
| E | Use credits at the amber supply ring. Hold E near a downed teammate to revive them. |
| Esc | Pause solo play or release the cursor in multiplayer. |

Walk over supply crates to collect them. After defeating the Warden, bring the surviving team to the green extraction ring and hold it to finish. The host can return the room to the lobby. Use **Leave room** to release your seat and return to solo play. If a host disconnects, the next connected player takes over.

Open **Settings** from the menu or pause screen to change sensitivity, field of view, audio, quality, crosshair and motion. Preferences are saved in this browser. Fullscreen is a separate action because browsers require a click or keypress.

## Checks and roadmap

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run e2e
```

See the [stabilization report](docs/BUGFIX_REPORT.md) for verified results, [QA history](docs/QA.md), and [known issues](docs/KNOWN_ISSUES.md). Local WebSocket tests do not establish cross-network stability, Windows support or hardware frame rates.

| Milestone | Status |
| --- | --- |
| [M1–M5](https://github.com/DevAyesh/dead-zone/issues?q=is%3Aissue+is%3Aopen) | Playable prototype: movement, rooms, combat, waves, and extraction |
| [M6](https://github.com/DevAyesh/dead-zone/issues/6) | First art and audio pass; expanded interiors and production rigs still open |
| [M7](https://github.com/DevAyesh/dead-zone/issues/7) | Settings and desktop layout checks added; accessibility and UI polish remain |
| [M8](https://github.com/DevAyesh/dead-zone/issues/8) | Regression coverage and a local restart soak added; hardware and cross-network testing remain |
| [M9](https://github.com/DevAyesh/dead-zone/issues/9) | Final deployment instructions, Docker verification, and remote playtest pending |

## Repository

- [client](client): Vite and Three.js rendering, controls, lobby, HUD, and Web Audio.
- [server](server): Express health endpoint, Socket.IO rooms, and authoritative match state.
- [shared](shared): TypeScript protocol, Rapier movement, level geometry, and gameplay rules.
- [Design](docs/DESIGN.md), [architecture decision](docs/adr/0001-server-authoritative-matches.md), and [original asset provenance](docs/ASSETS.md).

Changes land through pull requests. Use meaningful conventional commits and record which checks ran in the PR.
