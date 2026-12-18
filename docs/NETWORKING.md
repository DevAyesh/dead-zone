# Private multiplayer development

The server owns lobby membership and the 30 Hz Rapier movement tick. At a
target 15 Hz it emits one personalized, replaceable snapshot per connected
player. The snapshot contains the public world, public teammate status, and
exactly one private equipment/credit record: the recipient's. It does not send
a second volatile event that can be dropped behind the world packet. A later
snapshot heals a lost packet; stale frames are ignored. Lobby changes have
their own event.

Clients send controls, not positions, health, ammunition, or rewards.
Movement is latest-wins; inputs older than 250 ms expire. A separate ordered
window of up to 16 pending actions carries equip, reload, jump, and interaction
presses. Clients repeat unacknowledged actions until the server consumes them.
The server accepts only contiguous IDs and rotates an input epoch at session
boundaries so delayed packets cannot run again in a new match. Movement
prediction, reconciliation, and remote interpolation remain client-side.

A random 40-bit invitation code identifies a room. The resume token is separate
and stored in the joining tab's session storage; it is never in the public invite.
Membership and ready status are server state. The in-memory server holds seats
for 60 seconds after disconnect; restarting it removes all rooms. Rooms and
connections are capped. Zod validation and exact-origin checks apply on the
server. Origins are not player authentication; invitation and session checks
remain necessary. A token cannot take over a connected seat. When a host
disconnects, a connected teammate takes over; a detached seat can resume
without reclaiming host. Explicit leave removes the seat and revokes its token.
Expiry cleans up the abandoned seat and its physics actor.

## Remote acceptance (not yet run)

1. Both local processes should work first; verify the server's `/health` and join
   a room from separate local browser profiles.
2. When ready to expose the game, use the owner's chosen Tailscale Funnel HTTPS
   URL for the backend and set that value as `VITE_SERVER_URL` for the deployed
   Vite client. Allow just the actual Vercel frontend origin on the backend.
   A Funnel URL is publicly reachable even when a room code is required.
3. Have a friend on another network join. Check the HUD says WebSocket and
   reports latency, each browser sees the other move, and refreshing one tab
   successfully resumes. Verify no room code or session details were logged.
4. Stop the test exposure when done. Keep this result separate from cloud QA.

Multiplayer covers lobby, movement and arena target hits. The server owns ammo, firing cadence, target damage, armor and health; friendly fire is not enabled. The server also owns revived health, pickups, credits, relay integrity and extraction progress.

Survival mode advances server-owned creature movement, contact damage and wave
state. The client receives visible creature and wave state, not navigation routes.
Difficulty affects enemy health, speed and contact damage. The final Warden wave
opens extraction. A team can still lose the relay or be wiped out. The host can reset a finished operation without losing the room's seats.

## Current public mode: Deathmatch

A normal room offers Foundry Annex free-for-all. At least one human and at least two total seats are required. The host can set 0–3 bots and a difficulty while in the lobby; connected humans have priority for the four seats. Bots are created only at match start, use no socket or rejoin credential, cannot be elected host, and are freed on lobby return or room deletion. A bot match pauses while all human players are disconnected, subject to the normal reconnect expiry. Bot inputs use the same simulated movement, gear, collision, score and respawn rules as humans; only human sockets receive private equipment snapshots.
The host starts after everyone is ready. Player movement, obstacle collisions,
hits, damage, score, elapsed time, respawns and the result are server-owned.
Personalized snapshots carry a common scoreboard and each recipient's own
gear. A score of 10 or the five-minute limit ends the round. Defeated players
return after two seconds with a one-second protection window. Ties at time
limit are draws. The room host can reopen the lobby after results.

Earlier solo/training/survival sections in this repository describe a
superseded prototype. Its checks use a test-only client opt-in and explicit
server fixture settings. Do not enable those fixture settings for hosting.
