// Screenshots over the real game: CS2 plays a demo, the HUD is captured transparently and laid over the
// game frame (as OBS does). Setup and commands: README.md → "Over the real game (CS2)".
//   node shots-cs2.cjs <mirage|anubis|nuke> <kills|scenes> [shot …]
// Two runs, because the kill scenes jump in the demo, which spoils the statistics shown in the other scenes.
// Demos, teams and scenes: cs2-scenes.json (tick = the kill, roundsPlayed = rounds before it).
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { BASE, OUT, wait, scene, config, launch } = require('./lib.cjs');
const { SCENES, SPEED, FROZEN, live, localPath, windowsPath, cs2, setup, observe, until, playDemo } = require('./cs2-lib.cjs');

function frameGrabber() {
  const ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', windowsPath(path.join(__dirname, 'cs2-frame.ps1'))]);
  const line = () => new Promise((resolve) => ps.stdout.once('data', (d) => resolve(String(d).trim())));
  const ready = line();
  return {
    ready,
    async grab(target) {
      const answer = line();
      ps.stdin.write('frame\n');
      fs.copyFileSync(localPath(await answer), target);
    },
    close: () => ps.stdin.write('exit\n'),
  };
}

async function main() {
  const [key, only, ...names] = process.argv.slice(2);
  if (!SCENES[key]?.demo || !['kills', 'scenes'].includes(only)) throw new Error('usage: see the top of this file');
  const { freezetimes = [], kills } = SCENES[key];
  const prefix = `${key}-`;
  await setup(SCENES[key]);
  const grabber = frameGrabber();
  await grabber.ready;
  const browser = await launch();
  const hud = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await hud.goto(`${BASE}/hud/`);

  const shot = async (name) => {
    await wait(1500);
    const file = (suffix) => path.join(OUT, `${prefix}${name}${suffix}.png`);
    await hud.screenshot({ path: file('-hud'), omitBackground: true });
    await grabber.grab(file('-game'));
    execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\ng=Image.open(sys.argv[1]).convert("RGBA").resize((1920,1080))\ng.alpha_composite(Image.open(sys.argv[2]).convert("RGBA"))\ng.convert("RGB").save(sys.argv[3])', file('-game'), file('-hud'), file('')]);
    console.log('shot', name);
  };
  const sceneShot = async (name) => {
    await scene(name);
    await wait(900);
    await shot(`scene-${name}`);
    await scene('live');
  };

  /** Plays on at normal speed and freezes as soon as the player's next kill (expected after `ms`) shows up in the GSI data. */
  const untilKill = async (name, ms) => {
    const count = async () => (await live())?.players.find((p) => p.name.toLowerCase() === name.toLowerCase())?.kills ?? 0;
    const start = Date.now();
    await cs2('demo_timescale 1');
    while (Date.now() - start < ms - 700) await wait(20);
    const before = await count();
    while ((await count()) <= before && Date.now() - start < ms + 1500) await wait(15);
    await cs2(`demo_timescale ${FROZEN}`);
  };

  await scene('live');
  const visibility = await playDemo(SCENES[key]);
  // Taken inside the running rounds: after the match CS2 keeps its victory screen, even after seeking back.
  for (const [i, { name, tick, player, roundsPlayed, prediction = false }] of only === 'kills' ? kills.entries() : []) {
    if (!(await until(roundsPlayed, (s) => s.round === roundsPlayed && s.roundPhase === 'live'))) continue;
    await config({ visibility: { ...visibility, prediction } });
    // The scene plays at normal speed and stops at the kill, so movement, recoil and effects look like in the game.
    let lead = 200;
    if (kills[i - 1]?.player === player && tick > kills[i - 1].tick && tick - kills[i - 1].tick < 400) lead = tick - kills[i - 1].tick;
    else {
      await cs2(`demo_timescale ${FROZEN}`);
      await cs2(`demo_gototick ${tick - lead}`);
      await wait(2500);
      await observe(player);
      await wait(1000);
    }
    await untilKill(player, (lead / 64) * 1000);
    await shot(name);
    await cs2('demo_timescale 1');
    await wait(250);
    await cs2(`demo_timescale ${FROZEN}`);
    await shot(`${name}-late`);
    // Stay slow until the next scene of the same round, or the round is over before it.
    if (kills[i + 1]?.roundsPlayed !== roundsPlayed) await cs2(`demo_timescale ${SPEED}`);
  }
  await config({ visibility: { ...visibility, prediction: false } });
  if (only === 'scenes') await matchScenes();
  await config({ visibility });
  grabber.close();
  await browser.close();

  /** Overlays, scenes and control pages, each in the freezetime given in cs2-scenes.json, then the match end. */
  async function matchScenes() {
    const control = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    const wanted = freezetimes.map((f) => ({ ...f, shots: f.shots.filter((s) => !names.length || names.includes(s)) })).filter((f) => f.shots.length);
    for (const { round, player, shots } of wanted) {
      if (!(await until(round, (s) => s.round === round && s.roundPhase === 'freezetime'))) continue;
      if (player) {
        await wait(1700); // most of the team has bought
        await observe(player);
      }
      await cs2(`demo_timescale ${FROZEN}`);
      for (const name of shots) {
        const [kind, id] = name.split('-');
        if (kind === 'scene') await sceneShot(id);
        else if (kind === 'control') {
          await control.goto(`${BASE}/control/${id}`);
          await wait(2200);
          await control.screenshot({ path: path.join(OUT, `${prefix}${name}.png`) });
        } else {
          await config({ overlay: kind === 'overlay' ? id : 'none' });
          await shot(name);
          await config({ overlay: 'none' });
        }
      }
      await cs2(`demo_timescale ${SPEED}`);
    }
    if (names.length && !names.includes('scene-matchEnd')) return;
    await until(Infinity, (s) => s.mapPhase === 'gameover');
    await cs2(`demo_timescale ${FROZEN}`);
    await sceneShot('matchEnd');
  }
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
