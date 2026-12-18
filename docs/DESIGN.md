# Design direction

This is original work; the references are for design principles only, not a source of maps, models, branding, sounds, or interfaces.

- [Krunker](https://krunker.io/): prioritize responsive input and quick launch before visual polish.
- [Zombie Siege Co-op](https://gamesbf.itch.io/zombie-siege): make joining by room code easy and expose increasing wave pressure clearly.
- [War Brokers](https://warbrokers.io/): use industrial cover and sightlines that are easy to read.
- [Shell Shockers](https://shellshock.io/): make the first match accessible without making players configure everything first.
- [Zombie Hunters Online](https://www.crazygames.com/game/zombie-hunters-online): use short survival goals and readable pacing between waves.

The first milestone tests movement and collision in a solo loading yard. The next networking slice must establish measured real WebSocket transport, independent browser sessions and reconnect behavior before committing to full visual production. A real external Tailscale test is separate from local browser automation.

## Foundry 07 art pass

The central amber-lit portal introduces the loading yard; green identifies
signal and extraction props. Cool steel walls and roof canopies frame the
yard and side passages. Supply, relay, and portal colliders are in the shared
level description, so offline and room physics agree. Repeated wall details
are instanced; the kit uses shared mesh geometry and no downloaded textures.

## Menu and HUD references

- [David Candland, Bungie, GDC 2016](https://www.gdcvault.com/play/1023460/Agency-Drive-and-Motivation)
  discusses balancing discoverability for new players with speed for experienced
  players. Deadzone keeps both solo starts and both room actions on the first
  screen. The full control guide and settings open from the footer.
- [Riot Games, VALORANT interface preview](https://playvalorant.com/en-us/news/game-updates/preview-the-future-of-valorant-s-interface/)
  describes aligning the client with the game's art direction and giving
  screens a consistent visual hierarchy. The Foundry menu, lobby, HUD and
  results use amber for primary actions and objectives, with the same
  condensed labels and high-contrast dark backing.

These are public design references. All UI code and icons are local to this
project. See [asset provenance](ASSETS.md) for the illustration and font licenses.

For a public code example of controlling which HUD elements are visible in
different game states, see [Valve's Source SDK HUD implementation](https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/game/client/hud.cpp).
Deadzone uses its own TypeScript and HTML implementation in
[`main.ts`](../client/src/main.ts) and [`interface.ts`](../client/src/interface.ts).

## Match view

[The Call of Duty team's HUD breakdown](https://www.callofduty.com/blog/2026/03/black-ops-7-black-ops-royale-battle-royale-deep-dive)
is a reference for the placement of navigation, vitals, weapon information
and quick equipment access. Deadzone's own compass and north-up floor plan
track the active player's yaw and position. The minimap shows shared cover
and survival objectives. Amber marks the supply ring and cyan marks the
relay or extraction. Only the active item is highlighted in the seven-slot
equipment strip. The resupply prompt uses the same radius and credit cost
as the simulation.

The first-person pass uses a separate depth buffer clear and a fixed lens
so the hand and sights stay in frame across world FOV changes. The yard
uses static contact shading at all presets. High quality adds directional
shadows for fixed architecture. The distant skyline is decorative.

## First relay encounter

In the first Survival wave, a single optional Foundry guard stands next to the
relay. Approach the relay from the loading yard to see the encounter; training
mode does not spawn the guard. An amber HUD warning and audible cue give a
short moment to back out, then the authoritative simulation applies one shot
and advances to recovery. An interrupted warning does not release a shot.
The guard is not required to finish the wave and does not replace the infected.

The guard's render and HUD consume the same snapshot state in co-op; shot IDs
deduplicate effects and a late join does not replay the most recent shot.
Limit the first art change to the relay floor, one guard, one muted fictional
prop, and local HUD readout backgrounds. Leave geometry and collision unchanged.

The warning distinguishes the targeted player from teammates. Its charge bar
shows the server's remaining alert time without reading numbers aloud.
Teammates don't receive the targeted player's private cue. Rejoining resets
the client's presentation baseline so the last shot isn't replayed. Cosmetic
relay apron markings do not change the collision or the objective ring.

## Current playable direction: Foundry Annex Deathmatch

The player-facing prototype pivots to a single multiplayer free-for-all.
Foundry Annex is an original 60 × 64 m industrial map built from shared
collision geometry. Fabrication and Stores have walk-through entrances and
different silhouettes; cover creates a central route and exterior loops.
There are eight candidate spawn pads; first-spawn protection and distant
respawn selection reduce immediate repeat eliminations. The UI shows the timer,
scoreboard and respawn state. No zombies, waves, loot circle or battle royale
appear in normal matches. Earlier relay notes are historical,
and the associated code remains available only to regression fixtures.

### Optional arena bots

Bots are explicitly labeled and off unless selected by the host. They patrol with the arena collision grid, track only visible opponents, lose the shot when line of sight breaks, and search the last seen position briefly. Recruit, Standard and Veteran tune reaction delay, turn speed and aiming error. These are local server rules, not a paid AI service. No zombie waves are restored.
