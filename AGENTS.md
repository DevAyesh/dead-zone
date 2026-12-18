# Project Deadzone
Use strict TypeScript. Keep client rendering/input, server simulation, and shared schemas/level data separate. Use the repo lockfile and run typecheck, unit tests, production build, and affected browser tests. Keep original assets or record their licenses. Never commit secrets.

Start each selected milestone on a scoped feature branch from main. If it depends on an open prerequisite PR, use that branch as its base and document the stack. Use meaningful conventional commits and a pull request. Never push to main or merge. Record measured checks, targets, and unverified behavior separately. Never treat a fake player, a single client, or polling as proof of remote WebSocket multiplayer.

For cross-cutting updates, keep a small public-interface regression test that
can fail before the fix. Record the minimal before/after evidence in PRs and
note whether a revert needs data or infrastructure changes. Use GLOSSARY.md
for player-facing terms.
