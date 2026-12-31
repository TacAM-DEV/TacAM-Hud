// Records the clips of the website / README video: CS2 plays the demos, OBS records the game with the HUD
// as browser source in real time (1080p60). Setup and commands: README.md → "Video".
//   node video-cs2.cjs <mirage|anubis|nuke> [clip name …]     → out/video/<clip>.mkv
// Clips: "video" in cs2-scenes.json. OBS runs from a portable copy (OBS_DIR), the normal OBS setup is not touched.
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { BASE, API, OUT, DATA_DIR, req, wait, scene, config } = require('./lib.cjs');
const { SCENES, SPEED, FROZEN, localPath, windowsPath, cs2, setup, observe, until, playDemo } = require('./cs2-lib.cjs');

const OBS = process.env.OBS_DIR; // local path of a copy of the obs-studio folder
const NAME = 'TacAM';
const VIDEO = path.join(OUT, 'video');

/** Portable OBS setup: one scene with the CS2 window and the HUD above it. */
function prepareObs() {
  const root = path.join(OBS, 'config', 'obs-studio');
  const profile = path.join(root, 'basic', 'profiles', NAME);
  const recordings = path.join(OBS, 'recordings');
  for (const dir of [profile, path.join(root, 'basic', 'scenes'), recordings, VIDEO]) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(OBS, 'portable_mode.txt'), '');
  const general = '[General]\nFirstRun=true\nEnableAutoUpdates=false\nInfoIncrement=99\n';
  fs.writeFileSync(path.join(root, 'global.ini'), general);
  fs.writeFileSync(path.join(root, 'user.ini'), `${general}ConfirmOnExit=false\n[Basic]\nProfile=${NAME}\nProfileDir=${NAME}\nSceneCollection=${NAME}\nSceneCollectionFile=${NAME}\n`);
  fs.writeFileSync(path.join(profile, 'basic.ini'), [
    '[General]', `Name=${NAME}`, '[Output]', 'Mode=Simple',
    '[SimpleOutput]', `FilePath=${windowsPath(recordings).replaceAll('\\', '\\\\')}`, 'RecFormat2=mkv', 'RecQuality=HQ', 'RecEncoder=x264', 'RecRB=false',
    '[Video]', 'BaseCX=1920', 'BaseCY=1080', 'OutputCX=1920', 'OutputCY=1080', 'FPSType=0', 'FPSCommon=60', '',
  ].join('\n'));
  const source = (name, id, settings) => ({ name, id, versioned_id: id, settings, enabled: true, muted: true });
  const item = (name, id) => ({ name, id, visible: true, pos: { x: 0, y: 0 }, scale: { x: 1, y: 1 }, bounds_type: 2, bounds: { x: 1920, y: 1080 } });
  fs.writeFileSync(path.join(root, 'basic', 'scenes', `${NAME}.json`), JSON.stringify({
    name: NAME, current_scene: 'Live', current_program_scene: 'Live', scene_order: [{ name: 'Live' }],
    sources: [
      source('CS2', 'window_capture', { window: 'Counter-Strike 2:SDL_app:cs2.exe', method: 2, priority: 2, cursor: false, client_area: true }),
      source('HUD', 'browser_source', { url: `${BASE}/hud/`, width: 1920, height: 1080, fps_custom: true, fps: 60 }),
      source('Live', 'scene', { id_counter: 2, items: [item('CS2', 1), item('HUD', 2)] }),
    ],
  }));
  return recordings;
}

/** Starts recording and returns a function that ends it (mkv survives the hard stop) and gives the file. */
async function record(recordings) {
  for (const f of fs.readdirSync(recordings)) fs.rmSync(path.join(recordings, f));
  const exe = windowsPath(path.join(OBS, 'bin', '64bit', 'obs64.exe'));
  const dir = path.win32.dirname(exe);
  const start = `(Start-Process '${exe}' -WorkingDirectory '${dir}' -PassThru -ArgumentList '--portable --multi --minimize-to-tray --disable-updater --disable-missing-files-check --disable-shutdown-check --startrecording --profile ${NAME} --collection ${NAME}').Id`;
  const pid = execFileSync('powershell.exe', ['-NoProfile', '-Command', start]).toString().trim();
  const stop = () => execFileSync('powershell.exe', ['-NoProfile', '-Command', `Stop-Process -Id ${pid} -Force; Wait-Process -Id ${pid} -ErrorAction SilentlyContinue`]);
  let since;
  for (let i = 0; ; i++) {
    const file = fs.readdirSync(recordings).find((f) => f.endsWith('.mkv'));
    if (file) since ??= Date.now();
    if (file && fs.statSync(path.join(recordings, file)).size > 100_000) return { file: path.join(recordings, file), since, stop };
    if (i > 300) { stop(); throw new Error('OBS does not record'); }
    await wait(100);
  }
}

/** Flies through the views [x, y, z, pitch, yaw, fov] with TacAM's own camera path (HLAE). */
async function flyPath({ views, names, seconds }, map) {
  const ids = [];
  for (const [i, [x, y, z, pitch, yaw, fov = 90]] of views.entries()) {
    for (const c of ['mirv_campath enabled 0', 'mirv_input end']) await cs2(c);
    await wait(300);
    for (const c of ['mirv_input camera', `mirv_input position ${x} ${y} ${z}`, `mirv_input angles ${pitch} ${yaw} 0`, `mirv_input fov ${fov}`]) await cs2(c);
    await wait(500);
    ids.push((await (await req(`${API}/camera-control/shots`, { name: names[i], map })).json()).id);
  }
  const load = async () => {
    await req(`${API}/camera-control/path`, { shotIds: ids, duration: seconds, hold: true });
    if (process.platform === 'win32') return;
    // From WSL the server hands CS2 a Linux path: give it a Windows copy instead.
    const copy = path.join(OBS, 'path.xml');
    fs.copyFileSync(path.join(DATA_DIR, 'campaths', 'tacam-path.xml'), copy);
    for (const c of ['mirv_input end', 'mirv_campath enabled 0', 'mirv_campath clear', `mirv_campath load "${windowsPath(copy)}"`, 'mirv_campath hold 1', 'mirv_campath offset current', 'mirv_campath enabled 1']) await cs2(c);
  };
  await load();
  // Back to the game view, or the HUD keeps hiding the spectated player.
  return () => req(`${API}/camera-control/release`, {});
}

async function main() {
  const [key, ...only] = process.argv.slice(2);
  const match = SCENES[key];
  if (!match?.demo || !OBS) throw new Error('usage: see the top of this file (OBS_DIR is needed)');
  const recordings = prepareObs();
  await setup(match);
  await scene('live');
  await cs2('engine_no_focus_sleep 0');
  const visibility = await playDemo(match);
  for (const clip of match.video.filter((c) => !only.length || only.includes(c.name))) {
    const { name, roundsPlayed, tick, seconds, player, path: flight, prediction = false, overlays = [], scene: full, freezetime } = clip;
    const reached = freezetime ? (s) => s.round === roundsPlayed && s.roundPhase === 'freezetime' : (s) => s.round === roundsPlayed && s.roundPhase === 'live';
    if (!(await until(full ? Infinity : roundsPlayed, full ? (s) => s.mapPhase === 'gameover' : reached))) continue;
    await config({ visibility: { ...visibility, prediction } });
    if (tick) {
      await cs2(`demo_timescale ${FROZEN}`); // or the clip starts later than the tick
      await cs2(`demo_gototick ${tick}`);
      await wait(2500);
    }
    if (player) await observe(player);
    await cs2(`demo_timescale ${FROZEN}`);
    const { file, since, stop } = await record(recordings);
    await wait(3000); // HUD loaded, capture running
    const endFlight = flight && (await flyPath(flight, match.map));
    if (full) await scene(full);
    const from = Date.now() - since;
    await cs2('demo_timescale 1');
    for (const overlay of overlays) {
      await config({ overlay });
      await wait((seconds * 1000) / overlays.length);
    }
    if (!overlays.length) await wait(seconds * 1000);
    const to = Date.now() - since;
    await cs2(`demo_timescale ${FROZEN}`);
    await wait(1500);
    stop();
    fs.copyFileSync(file, path.join(VIDEO, `${name}.mkv`));
    fs.writeFileSync(path.join(VIDEO, `${name}.json`), JSON.stringify({ from: from / 1000, to: to / 1000 }));
    console.log('clip', name, from, to);
    if (endFlight) await endFlight();
    await config({ overlay: 'none' });
    await scene('live');
    await cs2(`demo_timescale ${SPEED}`);
  }
  await config({ visibility });
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
