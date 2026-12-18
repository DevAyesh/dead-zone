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
