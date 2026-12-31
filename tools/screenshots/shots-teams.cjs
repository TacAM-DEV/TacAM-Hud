// Scenes and pages that need no game, with the fictional demo teams (about 30 s, fresh server data):
// veto, upcoming matches, starting soon, Integrations → Signals, HUDs and the captain veto on a phone.
//   curl -X POST localhost:13490/api/demo/seed && node shots-teams.cjs
const fs = require('fs');
const path = require('path');
const { BASE, API, OUT, GSI_URL, DATA_DIR, req, get, scene, launch } = require('./lib.cjs');

const inDays = (days, hour) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
const create = async (url, body) => (await req(API + url, body)).json();

async function main() {
  const current = (await get('/matches')).find((m) => m.current);
  const team = async (name, shortName) => (await create('/teams', { name, shortName })).id;
  const [nord, raptors] = [await team('Nordlicht Esports', 'NOR'), await team('Red Raptors', 'RED')];
  for (const [left, right, startTime, title, matchType] of [
    [current.left.id, nord, inDays(2, 15), 'Semi-final 1', 'bo3'],
    [current.right.id, raptors, inDays(2, 18), 'Semi-final 2', 'bo3'],
    [null, null, inDays(3, 17), 'Grand final', 'bo5'],
  ]) await create('/matches', { left: { id: left }, right: { id: right }, matchType, title, startTime });

  // Freezetime of round 1, so both teams have their side and logo.
  const state = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'freeze.json'), 'utf8'));
  Object.assign(state.map, { round: 0, round_wins: {} });
  state.map.team_ct.score = state.map.team_t.score = 0;
  state.auth = { token: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'db.json'), 'utf8')).settings.gsiToken };
  await req(GSI_URL, state);

  const browser = await launch();
  const hud = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  for (const name of ['veto', 'upcoming', 'starting']) {
    await scene(name, name === 'starting' ? Date.now() + 9 * 60000 + 42000 : null);
    await hud.goto(`${BASE}/hud/`);
    await hud.addStyleTag({ content: 'body{background:#0b0d10}' });
    await hud.waitForTimeout(1800);
    await hud.screenshot({ path: path.join(OUT, `scene-${name}.png`) });
  }
  await scene('live');

  await req(`${API}/settings/signals`, [
    { id: 'ex1', enabled: true, event: 'roundEnd', filter: null, output: { kind: 'action', action: 'overlay-scoreboard' }, delay: 2 },
    { id: 'ex2', enabled: true, event: 'roundLive', filter: null, output: { kind: 'action', action: 'overlay-off' }, delay: 0 },
    { id: 'ex3', enabled: true, event: 'ace', filter: 'left', output: { kind: 'http', method: 'POST', url: 'http://192.168.1.20:8000/api/location/1/0/3/press' }, delay: 0 },
  ], 'PUT');
  const page = async (name, url, viewport, deviceScaleFactor = 1) => {
    const p = await browser.newPage({ viewport, deviceScaleFactor });
    await p.goto(BASE + url);
    await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(OUT, `${name}.png`) });
  };
  await page('control-integrations', '/control/integrations/signals', { width: 1600, height: 1000 });
  // Import a HUD first (e.g. the LHM default HUD) to show it here.
  await page('control-huds', '/control/huds', { width: 1500, height: 450 });

  const veto = await create(`/matches/${current.id}/captain-veto`, { first: 'left', sideChoice: true, pool: ['de_ancient', 'de_anubis', 'de_cache', 'de_dust2', 'de_inferno', 'de_mirage', 'de_nuke'] });
  const { left, right } = veto.captainVeto.tokens;
  await create(`/captain/${left}`, { action: 'ban', map: 'de_nuke' });
  await create(`/captain/${right}`, { action: 'ban', map: 'de_dust2' });
  await create(`/captain/${left}`, { action: 'pick', map: 'de_cache' });
  await page('veto-phone', `/control/veto.html?t=${right}`, { width: 400, height: 740 }, 2);
  await browser.close();
}

main().catch((error) => { console.error(error); process.exit(1); });
