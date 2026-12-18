# Known issues and limits

- No full human four-player run from lobby to boss defeat and extraction is
  recorded. Automated operation tests verify revival/extraction rules, but do
  not establish full browser playability through every wave.
- The 30 Hz simulation and 15 Hz snapshot settings are targets. The shared
  cloud CPU did not sustain them during the contended restart soaks. Repeat on
  a quiet machine and test with network shaping before setting a capacity target.
- Physical GPU FPS, display/audio hardware and Windows were not tested in the
  stabilization run. Software-rendered screenshots verify layout, not FPS.
- Reachable stationary routes tested successfully; dynamic blockers, arbitrary
  unreachable coordinates and crowds are not covered by that matrix.
- The client build still exceeds Vite's default chunk-size warning threshold
  and includes Rapier WASM. Vite can log proxy socket-close warnings during
  refresh or test teardown, and Rapier logs its initialization deprecation.
- Fullscreen requires a user gesture. Storage-disabled browsers can use
  settings for the current page but cannot retain them across refresh.
- No Docker runtime, Vercel deployment, Tailscale Funnel, or external
  Windows/Linux client pair was verified. The host stores rooms in memory;
  a server restart drops them. Mobile controls and full accessibility review
  are not complete.
