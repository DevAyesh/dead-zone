# QA record

## M1 — solo training yard

Verified on cloud Linux with Node 24.24.0 and Chromium 143 using SwiftShader:

- Dependency install, TypeScript check, all four Vitest tests, and Vite production build passed.
- Chromium at 640 x 400 entered training, rendered the yard, advanced the player with W, and paused on Escape.
- The local Express endpoint returned HTTP 200 with status ok.
- The minified client payload measured about 2.73 MB (0.96 MB gzipped), including physics WASM. This is a build-size baseline, not an FPS benchmark.

Not yet verified: real multiplayer, mobile controls, Windows runtime, physical GPU performance, Docker, or remote hosting. The M1 crouch changes stance and speed but does not let players fit under low obstacles.

## M2 — private multiplayer movement

- TypeScript, Vite build and six Vitest tests passed on cloud Linux.
- In two independent Chromium browser contexts over actual WebSockets, the host created a room, a guest joined, both readied, the host started, the guest observed the host move, and the guest refreshed and resumed the same seat.
- Four independent Chromium browser contexts joined and started one match; each received the other three participants in server snapshots.
- Socket integration tests covered the four-seat cap, host-only start, readiness, room segregation, origin allowlist, and rejection of an input event with an unexpected state field.
- Solo training and pause still passed. Vite's local proxy emitted socket-close warnings during browser teardown; reconnect passed.
- No owner-machine or cross-network Tailscale test, performance benchmark, combat, or deployment was performed.

## M3 — arcade combat foundation

- TypeScript, Vite production build, 11 Vitest tests and four Chromium tests passed.
- Browser QA covered selecting gear, firing, ammo and reloading, plus the solo and two-/four-browser regression checks.
- In two real WebSocket clients, the server resolved a practice target hit once and both received the same remaining target health.
- Original placeholder view models and generated cues use no external art/audio. They are not final animations or production assets.
- Practice targets respawn. Enemy attacks, downed/revival, combat difficulty, match end, pickups and extraction remain pending. No real-world weapon data is used.

## M4 — infected waves

- The two-socket regression initially failed: the first wave-1 snapshot announced
  the new wave but contained zero enemies. The fix serializes the wave and the
  new enemy list from the same simulation tick. The exact test passed afterward.
- The simulation tests cover detours around the warehouse barrier, party-scaled
  spawning, contact damage, and the Warden on wave five.
- No visual production, physical-machine performance, or public hosting is implied.

## M4 — final rerun

The two-socket first-wave test went from an empty target array to a populated,
synchronized wave. TypeScript, Vite build, 15 Vitest tests and five Chromium
checks passed at the M4 revision, including the solo first-wave smoke test.

## M5 — cooperate and extract

- Three test-first operation cases failed against the no-behavior version,
  then passed: proximity-limited revive, full-team extraction after the Warden,
  and one credit purchase for one interaction.
- TypeScript, production build, 19 Vitest tests and all five Chromium cases
  passed on cloud Linux. The room integration test verified host-only reset
  and readiness for the same seats after the reset.
- These are operation, socket and browser-smoke results, not a recorded
  human four-player playthrough to extraction. External networking, Docker,
  Windows, art polish and hardware FPS targets are not verified.

## M6 — Foundry art and audio pass

- The artifact check first failed because the kit was absent; after generation,
  it validated a 10,296-byte GLB with the three named landmark nodes and no
  external textures. Chromium loaded the kit and entered the playable yard.
- TypeScript, Vite production build, 20 Vitest tests and the six-case Chromium
  suite passed. The browser smoke checks still cover solo movement, equipment,
  the first wave and private WebSocket play with reconnect and four seats.
- The rendered yard was visually inspected in Chromium. These runs use software
  graphics on cloud Linux, not ordinary hardware FPS benchmarks. No external
  playtest, deployed build, professional rigging, or hardware audio check.

## Gameplay stabilization

See the [bug-fix report](BUGFIX_REPORT.md) for the baseline SHA, before/after
evidence, command results, and what remains unverified. Deterministic survival
fixtures, independent browser contexts, and human playtests are separate
evidence levels. Reproduce the local restart soak with
`node --import tsx scripts/soak.mjs`; it binds to loopback and starts four
independent WebSocket clients, not rendering clients.

### Optional Deathmatch bots: regression checks

- [ ] Create a room as the only human; with bots Off, Ready must not enable Start.
- [ ] Set 3 bots and choose Veteran, then start. Enter match must show three labeled bots, a normal Deathmatch timer, and no wave HUD.
- [ ] Invite friends before starting and confirm the server fills only the remaining seats. A guest cannot change the bot count.
- [ ] Watch for bots navigating around cover, taking a moment to react, and losing their shot behind a wall. Run `npm test -- tests/deathmatch-bot.test.ts` for deterministic reaction, line of sight, reload, and arena navigation checks.
- [ ] Check that bot eliminations count on the scoreboard and that bot matches do not alter a friends-only room. Keep four-human remote performance and physical-device playtesting separate from local automation.

### Deathmatch scoreboard and sightline

- Enter a match at 640×400 and 1280×720; the timer remains visible but the full table starts closed.
- Open and close using **B** or the **Scores** button; the next server snapshot must not undo the choice. Opening the menu closes the table.
- Score changes still arrive while the table is closed. End-of-match totals remain in the results dialog.
