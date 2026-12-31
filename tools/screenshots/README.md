# Screenshots and visual checks

Dev helpers for the README / website screenshots (`docs/images`, `website/images`) and for before/after comparisons of the HUD. Not part of the npm workspaces and not needed to build TacAM HUD.

## Setup (once per PC)

```bash
cd tools/screenshots
npm install
npx playwright-core install chromium-headless-shell   # or set CHROMIUM_PATH to an installed Chromium
pip install pillow                                     # for to-webp.py and diff.py
```

## Usage

Start a test server from the repo root (the scripts default to these ports and `.data`; override with `HUD_PORT`, `GSI_PORT`, `TACAM_DATA_DIR`):

```bash
TACAM_DATA_DIR=./.data HUD_PORT=13490 GSI_PORT=23490 npx tsx apps/server/src/main.ts
curl -X POST localhost:13490/api/demo/seed      # demo teams, players and match on a fresh data folder
```

| Script | Takes |
| --- | --- |
| `node shots-fixtures.cjs` | live HUD, freezetime, halftime / match end / veto / starting soon scenes, control Live / Director / Stats / Theme – from the recorded GSI states in `fixtures/` (fast, repeatable) |
| `node shots-demo.cjs` | runs the demo match past halftime (~12 min): freezetime, halftime, match end, the three overlays, Stats, Director, Integrations → Signals with example rules, captain veto on a phone; restores signals and the match afterwards |
| `node shots-scenes.cjs` | upcoming matches and player to watch (start the demo match first) |
| `node record-fixtures.cjs` | records new `fixtures/` from a running demo match (freezetime + early/late state of one round) |
| `node shots-cs2.cjs …` | live HUD, scenes, overlays and control pages over the real game, from a demo in CS2 (see below) |
| `node shots-teams.cjs` | veto, upcoming, starting soon, Integrations → Signals, HUDs and the captain veto on a phone with fictional teams (~30 s; needs fresh, seeded server data; import a HUD first to show it on the HUDs page) |
| `node shots-camera.cjs` | Camera page with the Nuke flight as a saved camera path (after `video-cs2.cjs nuke nuke-flight`, CS2 still on Nuke) |
| `node video-cs2.cjs …`, `bash cut-video.sh` | records and cuts the video (see below) |
| `python3 to-webp.py [name …]` | converts `out/*.png` to `docs/images/*.webp` (quality 85) and refreshes the copies in `website/images` |
| `python3 diff.py out-before out` | pixel diff per screenshot (threshold 24) – copy `out` to `out-before` before a change |

## Over the real game (CS2)

The README / website screenshots with game footage come from `shots-cs2.cjs`: CS2 plays a demo and sends its GSI data to the test server, the HUD is captured transparently and laid over the game frame, as OBS does. Works on Windows and from WSL.

1. Put the demos into `game/csgo` (names and sources in `cs2-scenes.json`; they are too big for git), and a second `gamestate_integration_*.cfg` with the GSI port and token of the test server into `game/csgo/cfg`.
2. Back up `userdata/<id>/730/local/cfg`: CS2 saves the window size, `fps_max` and the kill feed position (`safezonex`, `safezoney`) set here.
3. Start CS2 with `cs2-start.ps1` (through TacAM's HLAE, 1920×1080 without border, console on port 2020) and connect the console of the test server (Integrations → CS2 console). In WSL that port is not reachable: run `node wsl-relay.cjs` in WSL and `wsl-relay.ps1` on Windows and set the console port of the test server to 2120.
4. Team logos: `python3 cs2-logos.py "<…>/game/csgo"` copies them from the CS2 installation to `media/logos`. Player photos: `media/players/<name>.png` (names as in `cs2-scenes.json`, transparent background), only with permission of the source. `media/` is git-ignored; without a logo a team gets a badge with its initials, without a photo the player gets the CS2 character.
5. `node shots-cs2.cjs mirage kills` and `node shots-cs2.cjs mirage scenes` (also `nuke`; `anubis` only `kills`) create the teams and the match with its original veto and play the demo at 6× speed, about 5 minutes each. The kill scenes jump in the demo, which spoils the statistics – that is why the overlays, scenes and control pages have their own run without jumps. Which picture is taken in which round is set under `freezetimes`; use different rounds, scores and players. Add names (`… scenes overlay-economy`) to take only some of them. At 6× speed the trade window (`TRADE_WINDOW_MS` in `packages/shared/src/stats.ts`) must be 830 ms on the test server for a correct KAST. Compare K/D/A and ADR with the published match statistics before using the pictures.
6. Pick the best shots in `out/`, copy them to the image names in `docs/images` and run `to-webp.py`.

New demo or scene: add it to `cs2-scenes.json`. Good kill scenes: the player has the rifle or AWP out and the enemy is in view. The scene plays at normal speed and stops when the kill arrives, so it looks like in the game; `-late` is the same scene a moment later – take the better one. With a grenade in hand CS2 draws its lineup crosshair over the picture. Use matches from public demos, no private ones (player names, SteamIDs on the Live page).

Screenshots land in `out/` (git-ignored). `hud-win-probability` is a crop (480,0 to 1440,170) of a kill scene. After new website images: tell the owner which files in `website/images` to upload.

## Video

`video-cs2.cjs` records the clips listed under `video` in `cs2-scenes.json` in real time (1080p60), with OBS as in a broadcast: window capture of CS2 with the HUD as browser source above it. Clips with `views` are HLAE camera flights.

1. Copy the `obs-studio` program folder and set `OBS_DIR` to the copy. It runs in portable mode, the normal OBS setup is not touched.
2. `node video-cs2.cjs mirage` (then `anubis`, `nuke`; add clip names to repeat single clips) → `out/video/<clip>.mkv` and `.json` with the start and end of the clip.
3. `bash cut-video.sh` cuts them to `website/images/tacam-hud.mp4` (no sound) and the short loop `docs/images/hud-in-action.webp` for the README.
