// Shared by shots-cs2.cjs and video-cs2.cjs: CS2 console, demo playback, teams and match from cs2-scenes.json.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ROOT, API, req, get, wait, config, launch } = require('./lib.cjs');

const SCENES = require('./cs2-scenes.json');
const SPEED = 6; // faster playback loses GSI updates
const FROZEN = 0.02; // a paused demo sends no GSI, a very slow one does

const live = async () => (await get('/live')).summary;
const localPath = (p) => (process.platform === 'win32' ? p : execFileSync('wslpath', ['-u', p]).toString().trim());
const windowsPath = (p) => (process.platform === 'win32' ? p : execFileSync('wslpath', ['-w', p]).toString().trim());

async function cs2(command) {
  for (let i = 0; i < 4; i++) {
    if ((await req(API + '/game/console', { command })).ok) return;
    await wait(1500);
  }
  throw new Error(`CS2 console does not answer: ${command}`);
}

async function send(url, body, method) {
  const res = await req(API + url, body, method);
  if (!res.ok) throw new Error(`${url}: ${res.status} ${await res.text()}`);
  return res.json();
}

async function upload(data, name, type) {
  const form = new FormData();
  form.append('file', new Blob([data], { type }), name);
  const res = await fetch(`${API}/uploads`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
  return (await res.json()).file;
}

const TYPES = { svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg' };
/** Uploads media/<folder>/<name>.<svg|png|webp|jpg>; null when there is none. */
async function uploadMedia(folder, name) {
  for (const [ext, type] of Object.entries(TYPES)) {
    const file = path.join(__dirname, 'media', folder, `${name}.${ext}`);
    if (fs.existsSync(file)) return upload(fs.readFileSync(file), `${name}.${ext}`, type);
  }
  return null;
}

/** Badge with the team's initials for teams without a logo in media/logos. */
async function uploadBadge(label, color) {
  const font = fs.readFileSync(path.join(ROOT, 'website/fonts/montserrat-bold.woff2')).toString('base64');
  const shield = 'M256 24 L456 92 V262 C456 380 366 452 256 492 C146 452 56 380 56 262 V92 Z';
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
  await page.setContent(`<style>@font-face{font-family:M;src:url(data:font/woff2;base64,${font})}body{margin:0}</style>
    <svg width="512" height="512" viewBox="0 0 512 512"><defs>
      <linearGradient id="g" x2="0" y2="1"><stop stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity=".55"/></linearGradient>
      <clipPath id="c"><path d="${shield}"/></clipPath></defs>
      <path d="${shield}" fill="#14181f"/><g clip-path="url(#c)"><rect width="512" height="512" fill="url(#g)"/><path d="M0 330 L512 170 V512 H0 Z" fill="#000" opacity=".28"/></g>
      <path d="${shield}" fill="none" stroke="#fff" stroke-width="18" stroke-linejoin="round"/>
      <text x="256" y="262" fill="#fff" font-family="M" font-size="${label.length > 2 ? 150 : 200}" text-anchor="middle" dominant-baseline="central">${label}</text></svg>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const png = await page.screenshot({ omitBackground: true });
  await browser.close();
  return upload(png, 'badge.png', 'image/png');
}

/** Teams with their players, and a fresh match as the current one (names, series score and map list in the HUD). */
async function setup({ left, right, maps }) {
  const ids = {};
  for (const name of [left, right]) {
    const { shortName, color, logo, players } = SCENES.teams[name];
    const team = (await get('/teams')).find((t) => t.name === name);
    ids[name] = (team ?? (await send('/teams', { name, shortName, logo: (logo && (await uploadMedia('logos', logo))) ?? (await uploadBadge(shortName, color)) }))).id;
    const known = new Set((await get('/players')).map((p) => p.steamid));
    for (const [username, [steamid, country]] of Object.entries(players)) {
      if (!known.has(steamid)) await send('/players', { username, steamid, ...(country && { country }), avatar: await uploadMedia('players', username), teamId: ids[name] });
    }
  }
  const [l, r] = [ids[left], ids[right]];
  const wins = [0, 0];
  const vetos = maps.map(({ map, type = 'pick', by, score }) => {
    const veto = { type, mapName: map, teamId: by ? ids[by] : null };
    if (!score) return veto;
    const winner = score[0] > score[1] ? 0 : 1;
    wins[winner]++;
    return { ...veto, score: { [l]: score[0], [r]: score[1] }, winner: [l, r][winner], mapEnd: true };
  });
  const match = await send('/matches', { left: { id: l, wins: wins[0] }, right: { id: r, wins: wins[1] }, matchType: 'bo3', title: 'Pro demo', vetos });
  await send(`/matches/${match.id}/current`, {});
}

const observe = async (player) => {
  await cs2(`spec_player ${player}`);
  await cs2('spec_mode 1');
};

const playerId = (name) => Object.values(SCENES.teams).map((t) => t.players[name]).find(Boolean)[0];

/** Waits for a state of the match; false when it is already past the given round. */
async function until(round, reached) {
  for (;;) {
    const s = await live();
    if (s && reached(s)) return true;
    if (s && s.round > round) return console.log('missed round', round), false;
    await wait(200);
  }
}

/** Loads the demo and plays it fast from the start, so the statistics are complete. */
async function playDemo({ demo, map, compare }) {
  const { visibility } = await get('/hud/config');
  await config({ overlay: 'none', visibility: { ...visibility, prediction: false }, comparison: { left: playerId(compare[0]), right: playerId(compare[1]) }, playerToWatch: playerId(compare[0]) });
  await cs2('demo_timescale 1');
  await cs2(`playdemo ${demo}`);
  await wait(4000);
  while ((await get('/live')).status.map !== map) await wait(500);
  // CS2's kill feed: right edge in line with the player panels, below the sponsor logos.
  for (const c of ['cl_draw_only_deathnotices 1', 'safezonex 0.99', 'safezoney 0.88']) await cs2(c);
  await cs2('demoui'); // hides the demo bar (it opens with every demo)
  await cs2(`demo_timescale ${SPEED}`);
  return visibility;
}

module.exports = { SCENES, SPEED, FROZEN, live, localPath, windowsPath, cs2, setup, observe, until, playDemo };
