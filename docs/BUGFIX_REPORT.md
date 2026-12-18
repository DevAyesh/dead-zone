# Project Deadzone stabilization report

## 1. Executive summary

The branch restores authoritative equipment updates, preserves one-shot inputs,
routes infected around solid obstacles, resets gameplay between modes, and
persists validated settings. It adds lobby lifecycle coverage, teammate status,
resource cleanup, desktop layout fixes, and Linux Chromium CI. This is a
stabilized prototype, not a deployment or a complete acceptance playthrough.

Baseline: `4a2e2bbf152407c9af77d13495dfd023cd32de15`.
Environment: Linux x64 cloud, Node 24.24.0, npm 11.21.3, Chromium 158.0.8127.0
with SwiftShader. Playwright's standard Chromium download returned HTTP 403 in
this sandbox, so local tests used `CHROMIUM_PATH` with an available Chromium
binary. CI installs Playwright's standard Chromium.

## 2–6. Reproductions, root causes, fixes, files, and comparisons

| ID | Severity | Before and cause | Fix and after evidence | Main files |
| --- | --- | --- | --- | --- |
| BUG-01 | P0 | Four real WebSocket clients each received 21 world snapshots and zero equipment packets in a 1.6s sample. A second volatile emit could be discarded immediately after the first. | One personalized snapshot: own authoritative gear and credits, public world and team data. Real two/four-socket regression verifies each client's private state and room isolation. Next snapshot recovers a dropped packet. | `server/src/rooms.ts`, `shared/src/protocol.ts`, `client/src/main.ts`, `tests/rooms.test.ts` |
| BUG-02 | P0 | Send select, immediately send movement, then fire. The old latest-input slot overwrote the select; a practice target went from 80 to 64 (pistol), not 46 (marksman). A baseline two-browser test also showed pistol after pressing 4 then movement. | Epoch-bound, bounded ordered action IDs with acknowledgements and independent continuous input. Tests cover switching, reload, stale and duplicate packets and queue ordering. | `shared/src/action-buffer.ts`, `shared/src/protocol.ts`, `server/src/rooms.ts`, `client/src/main.ts`, `tests/action-buffer.test.ts` |
| BUG-03 | P0 | From (0,-17) to (13,-15), the enemy stuck at about (8.443,-17.908) through 100 seconds. Waypoint clearance and collision checks disagreed. Across the same 162 reachable stationary cases, 83 arrived and 79 stalled. | Shared sweep/clearance, bounded search, clearance-checked waypoints and progress-triggered replans. 162/162 reached first contact, no permanent stalls; exact repro 6.77s. Mean among successes: 12.69s before, 11.50s after. Includes nine gates, three enemy classes and three difficulties. | `shared/src/navigation.ts`, `shared/src/survival.ts`, `tests/navigation.test.ts` |
| BUG-04 | P0 | Lose a solo run, return to menu, enter training. In Chromium, stale defeated state left HP 0/armor 0 and prevented movement. | Explicit session modes and common reset for position/look, gear, operation, input, overlays, audio and actors. Same browser scenario with accelerated simulation through actual defeat (no state injection) returned HP 100/armor 25 and movement; keyboard pause/resume also passed independently. Explicit room leave releases the seat. | `client/src/main.ts`, `client/src/audio.ts`, `client/src/online.ts`, `server/src/rooms.ts`, `tests/browser/sessions.spec.ts`, `tests/room-leave.test.ts` |
| BUG-05 | P1 | Set sensitivity 10, reload: value returned to 4. Old preferences were runtime-only. | Validated versioned local storage, defaults/reset, corrupt/unavailable storage fallback. Chromium persisted 10 through refresh, and independent solo and WebSocket-room checks exercised preferences including isolated host/guest crosshair. | `client/src/settings.ts`, `client/src/settings-panel.ts`, `client/src/main.ts`, `client/src/audio.ts`, `tests/preferences.test.ts`, `tests/browser/preferences.spec.ts` |
| Lifecycle | High | Duplicate active resume reported an expired session; host authority did not transfer promptly. | Live duplicate has its own error. Earliest connected seat takes host on departure, disconnected actor stops accepting input, expiry cleans up physics, leave revokes token. Teammates see public health, armor, downed/revive and connection status. | `server/src/rooms.ts`, `client/src/online.ts`, `client/src/main.ts`, `tests/rooms.test.ts` |
| Layout | Medium | Menu overflowed by 62/62/55/0 CSS pixels at 1366×768, 1920×1080, 1280×720 and 1024×768. | Responsive wordmark and menu sizing. Local Chromium layout passed 4/4: zero overflow and non-overlapping HUD. Hosted CI detected an additional font/layout difference; a follow-up constrains the wordmark and leaves more room. | `client/src/style.css`, `tests/browser/layout.spec.ts` |

## 7. Automated command results

Baseline: `npm ci`, typecheck, build, 20 Vitest tests and 6 Chromium tests
passed. Vite built 2,988.78 kB JS (1,035.75 kB gzip) / 3.15 kB CSS
(1.24 kB gzip), including physics WASM. Existing warnings: Vite large chunk
and Zod pure annotation notices, Rapier initialization deprecation, and local
Vite socket-close warnings during refresh/teardown.

The stabilization checkout passed `npm ci`, `npm run typecheck`, `npm test`
(41 tests in 11 files) and `npm run build`. Production JS: 3,000.93 kB
(1,039.77 kB gzip); CSS: 4.67 kB (1.66 kB gzip). A GitHub Actions workflow
is configured for locked install, TypeScript, Vitest, Vite build, and Chromium
with retained failure reports. The integrated local suite passed 16/16 in
8.1 min. The first [hosted CI run](https://github.com/DevAyesh/dead-zone/actions/runs/50245366076)
passed install, typecheck, Vitest, build and all 12 non-layout browser cases,
but exposed 19–20 CSS px of menu overflow in standard Chromium at all four
resolutions. The follow-up leaves extra room for system font metrics and
constrains the heading to the menu width. Final CI is tracked on the PR.

## 8. Multiplayer evidence

Socket tests use distinct real WebSocket connections, not fake players. They
cover own equipment, room privacy/capacity, host permissions/migration, leave,
reconnect, input validation, and synchronized combat/waves. Server-side
expiry uses an injected clock; it is not a claim about browser timer timing.
The scoped Chromium training-room restart/leave test passed. The integrated
Chromium suite independently verified actual online survival defeat, return to
the same lobby, fresh training, and explicit leave. Two and four independent
browser contexts used real WebSockets: both tested their own equipment; the
two-player case also verified movement, ammo/reload, refresh/resume, and the
survival case confirmed damage in both the local and observer HUDs. A real-socket
regression accelerated the simulation timer, observed defeat without altering
player state, reset the same room, and confirmed fresh training. Operation fixtures
exercise downed/revival, purchases and extraction: they do not stand in for a
full browser playthrough. See [QA history](QA.md) and [limits](KNOWN_ISSUES.md).

## 9. Performance measurements

Reproduce with `node --import tsx scripts/soak.mjs` after `npm ci`. These are
application JSON sizes (not compressed wire bytes) and post-GC samples for a
fixed four-player training room. The patched measurement was taken at local
candidate `bc7ae3e`, which contains the networking fixes.

| Measurement | Baseline | Patched candidate |
| --- | ---: | ---: |
| Measured resets after 6 warmups | 36/36 | 36/36 |
| Elapsed | 63.02 s | 73.65 s |
| Mean snapshot size per recipient | 858.25 B | 1,243.02 B |
| Private gear messages in sample | 0 | 45 personalized snapshots per client |
| Server heap growth | +0.014 MiB | +0.082 MiB |
| Server RSS growth | +0.125 MiB | +0.375 MiB |
| Observed snapshots/s | 10.94–11.05 | 7.67–7.78 |
| Inferred simulation frames/s | 21.89–22.10 | 15.34–15.56 |
| p95 event-loop delay | 42.93 ms | 97.32 ms |

Linux AMD EPYC 7763 cloud CPU under competing browser workloads. The expected
payload increase includes private equipment. The cadence numbers are below
target and do not isolate a regression or prove hardware FPS. No major server
heap growth was observed in this bounded test. This is not a long browser
memory soak. Runtime changes avoid repeated HUD DOM writes and temporary
position vectors; scene objects clear on exits, and player physics worlds
are freed on seat removal.

## 10. Remaining issues and acceptance matrix

PASS means a recorded assertion or check passed in the stated environment;
PARTIAL means only some required behavior was verified; FAIL means observed
below target; BLOCKED requires an unavailable environment/permission;
NOT TESTED means no reliable evidence was collected.

| Requirement | Status | Evidence or remaining work |
| --- | --- | --- |
| Existing functionality and no architecture rewrite | PARTIAL | Baseline coverage retained; not every game transition played through manually. |
| Private authoritative equipment, ammo, reload, damage, shield, healing, credits, reconnect | PASS | Deterministic rules and real sockets; not every individual control tested in a browser. |
| Ordered, bounded one-time actions and server authority | PASS | Red/green integration, sequence/epoch and stale/duplicate tests. |
| Navigable stationary paths and no reproducible stalls in matrix | PASS | 162/162; dynamic obstacles/crowds and unreachable goals remain partial. |
| Defeat → fresh training; pause/resume; training → survival | PASS | Independent Chromium runs through actual game flow. |
| Restart, all mode transitions, lobby return | PARTIAL | Room training restart and survival defeat→lobby passed; online victory→next match not established. |
| Typed settings persistence, validation, default reset and presets | PASS | Vitest and Chromium; independent settings per browser. |
| Physical audio and fullscreen behavior | NOT TESTED | Fullscreen requires a genuine gesture; verify on a desktop. |
| Private rooms, isolation, capacity, host rules, expiry, valid reconnect/departure | PASS | Real socket assertions and browser subsets. Full cross-network latency behavior not established. |
| Teammate HUD and downed authority | PARTIAL | Browser damage and deterministic operation checks are separate. Full live revive/reconnect sequence needs a playtest. |
| Relay, credits/purchases, Warden progress, revival, extraction | PARTIAL | Unit/integration coverage; no complete four-player browser playthrough. |
| Four desktop layouts and screenshots | PARTIAL | Local Chromium passed 4/4 and captured screenshots; see the PR for the hosted rerun after the font fix. |
| 30 Hz simulation / 15–20 Hz snapshots sustained in measured load | FAIL | Configured 30/15. Contended cloud soak measured less; repeat in isolation. |
| No significant restart leak | PARTIAL | Bounded four-socket server soak; no long browser or production soak. |
| Physical GPU 60/30 FPS targets | NOT TESTED | SwiftShader is not target hardware. |
| TypeScript, unit/integration, production build | PASS | Local verification; see command results. |
| Complete browser acceptance and real latency simulation | PARTIAL | Report independent-context tests separately; missing checks remain open. |
| Docker, Windows, Vercel/Tailscale, public deployment | NOT TESTED | Not authorized to deploy. |
| CI configuration and QA documentation | PASS | Workflow and docs checked in; CI execution tracked separately. |
| Baseline console and bundle record; before/after evidence | PASS | Included above and in browser artifacts. |
| Branch push and pull request | PASS | [PR #17](https://github.com/DevAyesh/dead-zone/pull/17) opened; no direct push to main and no merge. |

## 11–15. Commits, branch, PR, milestone assessment, next steps

Branch: `fix/multiplayer-gameplay-stability` based on `main`. See the
[commit history](https://github.com/DevAyesh/dead-zone/compare/main...fix/multiplayer-gameplay-stability)
for individual changes to networking, input, AI, game, settings, room lifecycle,
performance, tests, CI and documentation. [PR #17](https://github.com/DevAyesh/dead-zone/pull/17):
**fix: stabilize multiplayer synchronization, enemy AI and gameplay lifecycle**.
Do not publish directly to main, merge automatically, or close milestone issues.

- M1–M5 remain playable prototypes with new regression coverage, not a full
  live acceptance run.
- M6 remains partial: first art/audio pass, no new production art requirement
  completed here.
- M7 improved with settings and layout; broader accessibility/polish remains.
- M8 improved with regression tests and local soak; hardware, network shaping
  and full coop extraction remain.
- M9 remains open: cross-network reachability and hosting not tested.

Next: run a shared four-person survival playtest on a quiet host with one
intentional disconnect/rejoin, revive, Warden kill and extraction. Record both
network cadence and client FPS on real hardware before approving a deploy.
