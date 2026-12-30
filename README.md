# Dhund Bhujia

[Play at Occult Kranti](https://occultkranti.com/dhundbhujia/) · [GitHub Pages](https://occult-kranti.github.io/Dhund-bhujia/) · [Android APK 1.0.1](https://github.com/occult-kranti/Dhund-bhujia/raw/refs/heads/main/releases/Dhund-Bhujia.apk) · [SHA-256](releases/Dhund-Bhujia.sha256)

Find the matching sev among hundreds of individual potato bhujia strands. Tap a match, swipe a channel through the pile, hold a strand to move it or drag the brass rim to tilt. Zoom and hints help with the later bowls. Tap the reference card for a larger view.

![Dhund Bhujia in the browser](screenshots/Dhund-Bhujia-Web.jpg)

## Playing

12 levels have two physical pours each. All three curls in level 1 can be picked immediately, including a partly hidden one. In level 2 you may need to swipe. Level 3 introduces a buried spiral. Each successive level narrows, lightens and covers the targets a little more. On average about 86% of the target centerline shows on level 1 and about 22% on level 12. The game starts without a timer and with unlimited attempts. For the timed challenge, tap the clock or pause button and turn on the timer. Misses cost hearts from level 4 in timed mode.

Use the arrow keys to move and Space to pick. Hold S to sift. H hints, Z zooms, T toggles tilt and P pauses. The optional phone controls need a device with a motion sensor and permission.

## World leaderboard

The daily trophy opens the world leaderboard. Guest participation is optional. It uses a randomly assigned nickname. Each day's best per level counts, with 100 points per found piece and two possible bonuses of 25 for no misses and 25 for no hints. Ties favor earlier finishes. Standings switch at midnight UTC. Scoring uses a server-issued single-use run and a 30-minute submission limit. Local play remains available offline.

This is a casual leaderboard. The server enforces score bounds and replay limits, but the device reports level completion, mistakes and hints. Google sign-in is on hold and disabled. Do not put credentials or signing material in this repository.

## Source and build

- `dist/` contains the complete offline game. Three.js and Rapier are bundled with their licenses. Run `python3 -m http.server 8080 --directory dist` for local play. A local origin can play without access to production rankings.
- `tools/godot/` contains the editable Godot 4.8 material studio. Run `godot --path tools/godot` for controls or `godot --headless --path tools/godot -- --bake` to bake the WebGL texture.
- `node tools/progression.mjs` measures actual coverage in both pours of every level. Run `node tests/solve-bowls.mjs` to collect all 112 targets. The simulation knows their positions and still has to uncover each one with physical swipes before picking it.
- `worker/` contains the leaderboard service and the real game route plus a standalone Worker build. Run `node worker/build.mjs` to generate `build/index.js`. The hosted game uses a D1 binding named DB and the migration under `drizzle/`. When using a separate domain, configure your own game URL and allowed origins in the client and server.
- `android/` contains the Android app, resource compiler, build instructions and tests. [Build instructions](android/README.md). Requires Android 8 or newer with an updated WebView. The release build has an offline copy of the game and requests internet access for rankings.
- `docs/index.html` is the Pages launch page. It links directly to the hosted game.
- With Node 24, run `npm test` and `node tests/bhujia.mjs` for game and in-memory leaderboard tests. Run `node worker/build.mjs && node tests/game-route.mjs` to check the versioned web assets, guest flow and Android cross-origin response headers. When releasing new game files, bump the asset path in `worker/bhujia-route.js` and the Android version together.

## Screens

[Launch page](screenshots/Website.jpg) · [Mobile website](screenshots/Mobile-Website.jpg) · [Mobile browser](screenshots/Dhund-Bhujia-Mobile.jpg) · [World leaderboard](screenshots/Dhund-Bhujia-Ranks.jpg) · [Website directory](screenshots/Dhund-Bhujia-Directory.jpg)

The mobile browser capture shows level 2 at 412 × 885. The Android images below come from the signed release running offline on an Android 15 emulator. The launch page links straight to the public game. Real phone testing is still recommended for sensor tilt, touch latency and thermal performance before distribution through a store.

[Android before swiping](screenshots/Dhund-Bhujia-Android-Portrait.png) · [After swiping](screenshots/Dhund-Bhujia-Android-Swipe.png) · [Landscape hint](screenshots/Dhund-Bhujia-Android-Landscape.png)


## Rebuilding the levels

The starting poses before the last physics pass are preserved in `tools/starting-bowls.tar.gz`. To reproduce both versions of every bowl in a temporary folder, run the following in the repository root with Node 24.

```sh
work=$(mktemp -d)
mkdir "$work/start"
tar -xzf tools/starting-bowls.tar.gz -C "$work/start"
node tools/progression.mjs "$work/start" "$work/settled"
diff -qr dist/bowls "$work/settled"
```

The replay checks mean visibility, depth and height at each stage. In level 1 every curl must be collectible immediately. In level 3 at least one spiral starts below the 50% exposure needed to collect it.
