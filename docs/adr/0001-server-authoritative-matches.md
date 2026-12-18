# Server owns match state

**Status:** Accepted for the prototype

## Context

The first host is a local machine and all players use browsers. Reconnect,
match consistency, and protection against client-owned scores must work from
the first real co-op test.

## Decision

Clients send controls, not positions or damage. The room simulation owns
movement, combat, progression, and results. The browser predicts its own
movement and turns snapshots into visuals. Training and solo survival reuse
the same rules without a server. Match state lives in memory; restarting
the server ends active matches.

## Consequences

This costs more server CPU than trusting clients, but avoids making peers
reconcile contradictory match outcomes. Reconnect restores a seat in the
same process; migration between server processes is not promised. Measure
the room count and snapshot costs before changing the hosting model.
