# Private multiplayer development

The server owns lobby membership and the 30 Hz Rapier movement tick. It sends
only current player positions, yaw, a minimal movement state and acknowledged
input sequences at 15 Hz. Lobby state changes send a separate small message.
Clients send controls (no position, health, or rewards), predict movement, replay
unacknowledged inputs after a snapshot, and smooth remote coordinates. Dormant
inputs expire after 250 ms. Blank avatars are original geometry.

A random 40-bit invitation code identifies a room. The resume token is separate
and stored in the joining tab's session storage; it is never in the public invite.
Membership and ready status are server state. The in-memory server holds seats
for 60 seconds after disconnect; restarting it removes all rooms. Rooms and
connections are capped. Zod validation and exact-origin checks apply on the
server. Origins are not player authentication; invitation and session checks
remain necessary.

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
