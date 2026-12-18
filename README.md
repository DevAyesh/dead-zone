# Project Deadzone

An original desktop-browser **free-for-all deathmatch** set in **Foundry Annex**. Create a private room with up to four humans or bots, explore a 60 × 64 m industrial arena with two walk-through buildings, and play until a player reaches 10 eliminations or the five-minute timer expires.

**Status: playable prototype.** This is arena Deathmatch, not battle royale: eliminated players return after a short respawn. No zombie waves, solo survival, or public server in the normal game. Touch controls and cross-network performance are not yet verified.

## Run locally

**Prerequisites:** Node.js 22.12 or newer, npm, and a desktop browser with WebGL 2. From the repo root:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open `http://127.0.0.1:5173` once both the client and backend are running.

### Play against bots or invite friends

1. Keep the client running and start the backend in a second terminal:

   ```sh
   npm run server
   ```

2. Check `http://127.0.0.1:4100/health`. Open the game in a desktop browser and create a private room.
3. For solo or mixed play, select **1–3 Bot opponents** and a **Bot difficulty**. Bots fill only unused seats when you start, so you can still invite friends using the room code. With bots **Off** (the default), at least two humans are required.
4. Ready up and select **Start match** as host. Each player selects **Enter match**. Press **B** or choose **Scores** to see eliminations and deaths. Refreshing the same tab can restore its seat within 60 seconds.

The local client forwards WebSockets to port 4100. For a separately hosted client, copy the settings you need from [client/.env.example](client/.env.example) and [server/.env.example](server/.env.example). Set `VITE_SERVER_URL` before building the client and allow its exact origin on the backend. See the [networking and remote test guide](docs/NETWORKING.md). This localhost setup does not expose the game to friends on another network.

## Controls

| Input | Action |
| --- | --- |
| WASD, mouse | Move and aim. Drag to look if pointer lock is unavailable. |
| Shift, Space, C | Sprint, jump, and crouch. Crouch lowers the view and speed; it does not shrink the collision capsule yet. |
| Click, R, 1–7 | Use equipment, reload, or switch slots. |
| B | Show or hide the Deathmatch scoreboard. |
| Esc | Open the menu and release the cursor; the match continues. |

Eliminated players return after two seconds and have one second of spawn protection. The host can return everyone to the lobby once results are shown. Use **Leave room** to release your seat. If a host disconnects, the next connected player takes over.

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

Existing survival and training checks are retained as **historical regression fixtures** in the test harness. The production menu and server do not offer those modes. Current priorities: finish player animation and touch controls, measure performance on real hardware, and verify an external private match before hosting.

## Repository

- [client](client): Vite and Three.js rendering, controls, lobby, HUD, and Web Audio.
- [server](server): Express health endpoint, Socket.IO rooms, and authoritative match state.
- [shared](shared): TypeScript protocol, Rapier movement, level geometry, and gameplay rules.
- [Design](docs/DESIGN.md), [architecture decision](docs/adr/0001-server-authoritative-matches.md), and [original asset provenance](docs/ASSETS.md).

Changes land through pull requests. Use meaningful conventional commits and record which checks ran in the PR.
