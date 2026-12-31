# Project status

Hand-over state for the next session. Latest release: **v0.5.0** (setpos.gg radar style, radars for Office, Italy and Cobblestone, radar calibration, statistics fixes). Before: v0.4.1 (HUD overlay window fits any display size, updater points to TacAM-DEV), v0.4.0 (export / import of settings as a zip on every page, Settings → Backup & transfer; community files and Discussions), v0.3.0 (CSV export, fixed saving of camera paths in the desktop app, GitHub buttons, code signing prepared). Versioning since v0.2.0: semantic versions, `CHANGELOG.md`, betas as GitHub pre-releases (beta channel not tried yet – the first beta tests it).

## Open tasks

### New HUD designs (branch `feat/new-huds`, not released)

- `columns` and `row` next to `classic`: layout, overlays, scenes, radar, kill feed, colors in the theme editor. The classic HUD was compared pixel by pixel with v0.5.0 (only the radar crosses of dead players differ, a fix).
- **Run in CS2** with a Mirage demo (both designs, X-ray on): kill feed of CS2 is hidden, observed player, freezetime, round win. Fixed on the way: scroll bar that moved the HUD on every kill, flicker, moving numbers, late player pictures, blurred team name on scaled HUDs. **Open:** screenshots for README / website, map pictures for all maps (only Mirage, Anubis and Nuke have a provisional one).
- Later: look of the control panel and website to match, player cameras, map flyovers for BRB.

### Auto observer (branch `feat/new-huds`, not released)

- `apps/server/src/observer/`, port of cs2-better-autodirector (Go). Same recorded match through both: 132 of 138 decisions identical, the rest are ties the Go version breaks at random. Run in CS2 with the Mirage demo in both modes: CS2 was on the chosen player in 381 of 383 samples; pause after a manual camera path and taking over again worked. **Open:** live match / GOTV, timeouts, defuse, tuning – in the 9 recorded minutes (40 kills) the killer was on camera in 12 (action) and 16 (prediction) cases, little data; prediction is the default (owner's decision), measure on more demos.

### Statistics (v0.5.0)

- Fixed: the kill that ends a round was not counted (`inferKills`), because CS2 raises `map.round` in the same update. Found by comparing demos with published match statistics; K/D/A of 9z vs. TYLOO (Nuke) now matches for 9 of 10 players, ADR within 2 except for one player. Checked at 6× demo speed; **still to check in a live match**.
- Fixed: the last round of a map was missing in KAST, ADR, rating and round history, and signals got `roundStart` instead of `roundEnd`. CS2 goes from `live` straight to map phase `gameover` with round phase `freezetime`, never `over` (seen in demos of Mirage and Nuke) → `mapEndedRound()`. Covered by unit tests with that sequence; checked in CS2 with the Mirage demo Falcons vs. Spirit (last two rounds at normal speed): 21 of 21 rounds, `roundEnd:CT` at the map end, K/D/A equal to CS2's own counters for all 10 players. **Not yet checked in a live match.**
- Fixed: one assist was counted twice when two players died in the same update (found in the same run).

### Radar style setpos.gg (v0.5.0)

- `radar.style` in `HudConfig`, `radarFor()` in `apps/hud/src/components/radar/maps.ts`, images from `tools/radar/setpos.py`. Checked with real player positions on all 13 maps (≥ 99.8 % on the drawn map; Cobblestone with bots in CS2).
- **Tested in CS2** (2026-12-31, started via HLAE 2.194.0, demos at 1 % speed): Cache with the bomb at B and Nuke with players on the lower floor – players, bomb and fire sit where CS2's own radar shows them, in both styles.
- Cobblestone (`de_cbble`) is in the match / veto lists with a banner, not in the default pool. The small radar no longer starts left of the screen on wide maps.
- Note: HLAE 2.192.7 crashes on start with the CS2 update of 2026-12-16 (*Problem in … addresses.cpp*); 2.194.0 works.

### Radar calibration (v0.5.0)

- Cache, Train and Ancient recalibrated in `packages/shared/src/radar.ts`, Nuke floor split -450 → -495 (value from the CS2 overview file). Method: image matched against the setpos.gg maps (which use the CS2 overview origin and scale), then checked with player positions from real matches (own demos, [CS2CD dataset](https://huggingface.co/datasets/CS2CD/CS2CD.Counter-Strike_2_Cheat_Detection)). Share of positions more than 3 px beside the drawn map, before → after: Cache 1.3–1.6 % → 0.03 %, Train 0.8–1.1 % → 0 %, Ancient 0.3–0.4 % → 0 %. Mirage, Anubis, Overpass, Inferno, Nuke and Vertigo were fine (≤ 0.5 %) apart from the Nuke split; Dust2 only compared with the image (≤ 1 px).

### HUD overlay window (v0.4.1, PR #6 by axmc1)

- `App.tsx` → `useScale` sets `--hud-scale` (design size 1920×1080), `#root` in `base.css` scales HUD and scenes. Checked in the browser at 1080p (pixel-identical to before), 1440p, 4K and ultrawide. **Owner to test on Windows:** Alt+H on a display that is not 1080p and with several monitors, and the in-app update from v0.4.0.

### Repository moved (2026-12-21)

- Repo transferred from `zGLados/TacAM-Hud` to `TacAM-DEV/TacAM-Hud` (GitHub redirects the old URLs, so installed versions still find updates). Updater owner, bug-report links and all docs point to the new address. Website uploaded. The *Copilot code review* ruleset is disabled (no Copilot costs for the organization); the design repo `TacAM-Hud-Skin` is private and no longer linked from the docs.

### Code review (2026-10-12)

- Ruleset *Copilot code review* on `main` (id 24939282) is **disabled** since 2026-12-21 (no Copilot costs for the organization). Bigger features now go through a branch + pull request, small fixes and docs straight to `main` (see `docs/development.md` → Pull requests and code review).

### Continuing on another PC (2026-10-12)

- Dev helpers for screenshots moved from the local `.ref/` into `tools/screenshots/` (see its README). Private project knowledge is kept by the owner outside the repo (owner's decision).

### Website hud.tac.am and community

- `website/` (static, see `website/README.md`) is **online at https://hud.tac.am** since 2026-10-11 (hosted by the owner, HTTPS, http redirects). Repo homepage and README link set. Since 2026-12-31 with a video and screenshots over real CS2 footage (`tools/screenshots`: `shots-cs2.cjs`, `video-cs2.cjs`); player photos from HLTV.org are credited under the gallery and in the README. When screenshots change, update `website/images` too and tell the owner to re-upload.
- 2026-10-11, after Reddit feedback ("lead with keeping your LHM / JTs-Hud HUD, spell out what needs `-insecure`"): sections *Made for*, *What runs where* (also in the README), *Get involved*, *Roadmap*, *FAQ*. **Owner:** upload `index.html` and `style.css`. No legal notice / privacy page for now (owner's decision 2026-10-11: non-commercial project page; revisit once there is a project e-mail – a short privacy note in the footer, or a c/o address service for a full Impressum). Code of Conduct reports go to @zGLados via a discussion / GitHub *Report content*. Keep the roadmap section in sync with releases.
- Community setup (owner's wish: everyone can take part, no money involved): `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1), GitHub Discussions enabled (default categories: Ideas, Q&A, Show and tell …), issue chooser links to them. Starter issues #1–#5 were created and dropped again on 2026-10-11 (owner: contributors will take a while; the owner deletes them in the GitHub UI). Their ideas, for later: radar + banner for more maps (calibration from the CS2 overview txt: originX = -pos_x/scale, originY = pos_y/scale, pxPerU = ±1/scale), test community HUDs with the import, German website, tournament setup guide, test Stream Deck / shortcuts / Companion on Windows.
- Ideas for later: a real trailer, a feature tour with large images, a showcase of broadcasts from *Show and tell*; overlays / scenes on top of imported HUDs (makes "keep your HUD" complete – TacAM overlays only work with the TacAM HUD today).

### Code signing – declined (2026-12-21)

- SignPath Foundation declined the application; the owner accepts unsigned installers for now. README *Code signing* and the website FAQ explain the SmartScreen warning. The optional signing steps in `release.yml` stay inactive (no `SIGNPATH_ORGANIZATION_ID`), the setup guide in `docs/development.md` is kept for a later attempt.

### Export / import of settings – released in v0.4.0 (owner's wish, 2026-10-11)

- **Done (v0.4.0):** `apps/server/src/transfer.ts` + `components/Transfer.tsx`. One zip per export (manifest + JSON per section + uploads + imported HUD folders); Export / Import in the header of Teams, Players, Matches, Theme, HUDs, Camera, Integrations; *Settings → Backup & transfer* for any combination (videos optional). Import = preview (dry run) → choose sections → merge or replace. Secrets never exported. Details: `docs/features.md` → Export / import.
- Tested: 10 unit tests (`transfer.test.ts`: round trip to an empty install, merge by name / SteamID, replace, upload name clash, invalid entries, imported HUDs, secrets); end to end in the browser with two local servers (export download → import on the Teams page and in Settings).
- **Owner to test in the desktop app (Windows):** save dialog for the zip, import on a second PC (or after a fresh install), large exports with background videos / imported HUDs.
- Kept: CSV import / export for players and teams (Excel editing). Possible later: coach flag in the CSV.

### Camera control (owner tested 2026-10-11)

- **Works on the owner's PC (v0.1.17):** CS2 via HLAE, HLAE detection, HLAE free camera (`mirv_input camera`), camera path playback. Console test buttons now use HLAE commands (`spec_goto`/`spec_lerpto` are not needed).
- **Player selection, released in v0.1.18:** Camera page *Players* (one button per player → `spec_player "<name>"` + `spec_mode 1`, after leaving HLAE camera/path), *Previous/Next player*, Stream Deck actions *Spectate player on slot 1–0*. Tested against a fake console with the demo match. **Owner to test in CS2:** does a click switch to the right player in a demo / as GOTV spectator, also after a free camera or a path? Names starting with a digit cannot be targeted (CS2 limitation) → Next/Previous.
- **Fixed after the owner's test (v0.1.18):** jumping to a saved view tilted the camera sideways – `mirv_input angles` takes pitch yaw roll (HLAE's usage text says otherwise). Black screen after loading another demo: TacAM now ends HLAE camera/path when GSI reports a new map. If it stays black, the console command `mirv_input end; mirv_campath enabled 0` or *Back to game view* should help – owner to confirm.
- **Free camera on demo / map load (v0.1.18):** TacAM ends camera/path and enters `mirv_input camera` from the current game view (toggle on the Camera page, default on), plus a key overview. Owner's report "picture shrinks to a white dot after a disconnect" = HLAE FOV growing to 180° (Page Down / Numpad 1 or wheel seen as held) – Home resets it; entering the free camera fresh resets it too.
- **Console commands on demo / map load and back in the menu – released in v0.1.19** (Camera page, last card; defaults `cl_draw_only_deathnotices 1/0`, `engine_no_focus_sleep 0/60`). Tested against a fake console. Open question: CS2 kill feed or TacAM kill feed in the stream (both visible = duplicate).
- **Saved camera paths – v0.2.0** (owner's test: paths smoother ✓, player hidden / back ✓; saving did nothing in the desktop app → fixed in v0.3.0, `window.prompt` unsupported in Electron; owner confirmed v0.3.0 on 2026-10-11: saving / renaming paths and the CSV export work): name per map, ▶ one click, Edit/Update, action `camera-path-<id>` for Stream Deck / shortcuts / signals.
- **Camera page in tabs, camera mode, CS2 auto director – v0.1.19** (owner's wishes): tabs *Players & director* / *Views & paths* / *Setup*; during free camera / view / path the HUD shows no focused player; button + action for `spec_autodirector`. Owner confirmed: `spec_autodirector 1` works in a demo via the console. Owner's v0.1.19 test showed the player during a path: the OBS / overlay HUD still ran the v0.1.18 code (not reloaded after the update) – reproduced the path locally, works with a fresh HUD. Fix (v0.2.0): the HUD reloads itself when the server ships a new HUD build, but only unseen (HUD hidden or 5 s without game data – owner: viewers must not see a reload); *Stay on the last view* now defaults to off (owner expected the camera to go back to the player). Smoother paths (owner's report): spline through the views, even speed, soft start/stop, speed hint. Owner to test again after the next release. Kill feed: owner uses the CS2 one (TacAM kill feed stays off by default).
- Own auto observer (#17): built, see *Auto observer* above.
- Other ideas: Stream Deck / shortcut actions per saved view, signals → camera (e.g. round start → overview path).

- HUD import (LHM / JTs-Hud format) **done**, released in v0.1.10. Tested with the official LHM CS2 default HUD (lexogrine/cs2-react-hud, built locally): live data, teams, radar, match series, settings panel (trivia, side boxes). Still to test: other community HUDs and a JTs-Hud HUD package.
- LHM roadmap ([lhm-roadmap.md](lhm-roadmap.md)): **phase 1 done** (#1–#7) and released in v0.1.7.
- LHM roadmap phase 2 **done** (#8–#12b): captain veto, Companion state URLs, OBS WebSocket, signals, quick setup + team CSV, MatchZy export. Released in v0.1.8; v0.1.9 reorganized the control panel (Integrations page, grouped navigation, Director jump bar). Phase 3 items are proposals.
- Still to confirm on Windows with v0.1.7: global shortcuts (defaults + re-registering after a change), Stream Deck trigger URLs (Elgato "Website" action in background mode), overlays and "keep team sides" in a real match, a real wingman game.

- Phase 3: #15 win probability **done**, released in v0.1.11. Next candidate #14 tournaments; cameras, OBS replays and the auto observer only after tests with real hardware/CS2.

- **Background: camera paths in CS2.** Needs a console bridge to the observer client (`-netconport`). Plan: saved camera positions per map (`getpos` → `spec_goto`), smooth paths via `spec_lerpto` if CS2 still has it, else HLAE `mirv_campath` (insecure mode, observer PC only). Done so far: *Start CS2* with launch options (adds `-netconport`) and the console bridge with a test console (Integrations → CS2 console). Connection solved: on Windows CS2 needs `-tools -netconport 2020` (Workshop Tools; CS2 bug #3603), confirmed working. With `-tools` CS2 freezes as soon as another program has the focus (`engine_no_focus_sleep 0` does not help), so a HLAE launch mode was added (`-afxFixNetCon` = HLAE's fix for the netcon bug, no `-tools` needed; HLAE also has `mirv_campath`). HLAE can be installed/updated from TacAM (v0.1.16). Next: the owner tests HLAE mode, then which commands work as a GOTV spectator (test buttons for `getpos`, `spec_mode`, `spec_goto`, `spec_lerpto`, `spec_player`). The same bridge is the base for the auto observer (#17).

## Decided / not planned

- Not planned: bomb damage preview in the health bars (CS2 July 2026 bomb rework). CS2 computes it from damage data baked into the map and GSI does not send it (checked with a raw payload during a plant); an approximation would be wrong behind walls.
- From zGLados/wartescreen: fixed OBS URL per scene, background videos, "upcoming matches" and "player to watch" are done. FACEIT import (tournaments rarely run on FACEIT) and a veto animation are not planned.

## Releases

- `.github/workflows/release.yml` builds the Windows installer for every published release (verified v0.1.0–v0.4.0; update to v0.3.0 tested by the owner).
- Since v0.1.4 the release also carries `latest.yml` + `.blockmap`; the installed app offers updates itself. The updates 0.1.4 → 0.1.5 → 0.1.6 → 0.1.7 were verified on Windows (prompt, silent install, restart, data in `%APPDATA%\TacAM HUD` kept).

## Environment / dependencies

- Node ≥ 22.12 and npm ≥ 11 (see `docs/development.md`). On the dev machine the system Node is 18; Node 22 is installed user-locally in `~/.local/node22`.
- Changing shared types → `npm run build -w @tacam/shared` before server/HUD.

## Known audit findings (accepted)

`npm audit` reports 8 moderate findings, all from `sprintf-js` inside electron-builder's download chain (`@electron/get` → `global-agent` → `roarr`). It only runs while building the installer, never in the app or server; the suggested "fix" is a downgrade of electron-builder. Check again when electron-builder updates its dependencies.
