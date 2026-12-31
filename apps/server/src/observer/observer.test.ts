import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { CSGORaw } from 'csgogsi';
import { describe, expect, it } from 'vitest';
import type { ObserverSettings } from '@tacam/shared';
import { CameraControl } from '../camera.js';
import type { GameConsole } from '../game.js';
import { Store } from '../store.js';
import { AutoObserver, directorPhase } from './observer.js';

const shot = (id: string) => ({ id, name: id, map: 'de_mirage', x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, fov: 90 });

function setup(settings: Partial<ObserverSettings> = {}, answer: () => Promise<string[]> = async () => []) {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'tacam-observer-')));
  const sent: string[] = [];
  const console_ = {
    sendAll: (commands: string[]) => {
      sent.push(...commands);
      return answer();
    },
  } as unknown as GameConsole;
  store.setDoc('settings', {
    ...store.doc('settings'),
    cameraShots: [shot('a'), shot('b')],
    cameraPaths: [{ id: 'p', name: 'Overview', map: 'de_mirage', shotIds: ['a', 'b'], duration: 5, hold: true }],
  });
  const clock = { now: 1_000_000 };
  const camera = new CameraControl(console_, store.dataDir);
  const observer = new AutoObserver(store, camera, console_, () => clock.now);
  observer.configure({ enabled: true, ...settings });
  /** Two duels: a–b far apart, c–d close to each other. */
  const update = (observed: string | null, { phase = 'live', endsIn = '60', wait = 600, countdown = phase } = {}) => {
    clock.now += wait;
    const p = (name: string, team: string, position: string) => ({
      name, team, position, match_stats: { kills: 0 }, weapons: { weapon_0: { name: 'weapon_ak47', state: 'active' } }, state: { health: 100, equip_value: 4000 },
    });
    observer.onUpdate({
      map: { name: 'de_mirage', phase: 'live' },
      round: { phase },
      phase_countdowns: { phase: countdown, phase_ends_in: endsIn },
      allplayers: { '1': p('ann', 'CT', '1000, 0, 0'), '2': p('ben', 'T', '2400, 0, 0'), '3': p('cat', 'CT', '9000, 0, 0'), '4': p('dan', 'T', '9200, 0, 0') },
      ...(observed ? { player: { steamid: observed } } : {}),
    } as unknown as CSGORaw);
  };
  const spectated = () => sent.filter((c) => c.startsWith('spec_player'));
  return { observer, camera, clock, sent, update, spectated };
}
const settled = () => new Promise((r) => setTimeout(r));

describe('AutoObserver', () => {
  it('does nothing while it is off', () => {
    const { update, sent, observer } = setup({ enabled: false });
    update('1');
    expect(sent).toEqual([]);
    expect(observer.status().state).toBe('off');
  });

  it('moves the camera to the close duel and switches X-ray on once', () => {
    const { update, spectated, sent, observer } = setup();
    update(null);
    expect(spectated()[0]).toMatch(/cat|dan/);
    update(observer.status().target);
    expect(sent.filter((c) => c === 'spec_show_xray 1')).toHaveLength(1);
    expect(observer.status().state).toBe('active');
  });

  it('leaves X-ray alone when told so', () => {
    const { update, sent } = setup({ xray: false });
    update(null);
    expect(sent.some((c) => c.includes('xray'))).toBe(false);
  });

  it('pauses after a manual move and takes over again', async () => {
    const { update, camera, observer, spectated, clock } = setup({ resumeAfter: 10 });
    await camera.spectate('ann');
    update('1');
    expect(observer.status()).toMatchObject({ state: 'paused', resumesIn: 10 });
    expect(spectated()).toHaveLength(1);
    clock.now += 10_000;
    update('1');
    expect(spectated().length).toBe(2);
  });

  it('pauses when a player is picked with the keys in CS2', () => {
    const { update, observer } = setup();
    update(null);
    const target = observer.status().target!;
    for (let i = 0; i < 7; i++) update(target);
    update('1');
    expect(observer.status().state).toBe('paused');
  });

  it('keeps a manual free camera until it is left', async () => {
    const { update, camera, observer, spectated, clock } = setup({ resumeAfter: 5 });
    await camera.free();
    clock.now += 60_000;
    update(null);
    expect(observer.status()).toMatchObject({ state: 'paused', resumesIn: null });
    expect(spectated()).toHaveLength(0);
  });

  it('tries again when CS2 did not follow', () => {
    const { update, spectated } = setup();
    // Nobody chosen yet: it stays with the player CS2 shows for the shortest time first.
    for (let i = 0; i < 8; i++) update('1');
    expect(spectated()).toHaveLength(1);
    update('1', { wait: 1600 });
    expect(spectated()).toHaveLength(2);
    expect(spectated()[1]).toBe(spectated()[0]);
  });

  it('flies a saved path in freezetime without X-ray and returns to the players', async () => {
    const { update, sent, observer, camera, spectated } = setup({ flightsInFreezetime: true });
    update('1', { phase: 'freezetime', endsIn: '19' });
    await settled();
    expect(observer.status().state).toBe('flight');
    expect(camera.state.mode).toBe('path');
    expect(sent).toContain('spec_show_xray 0');
    expect(sent).toContain('mirv_campath hold 0');
    update(null, { phase: 'freezetime', endsIn: '13', wait: 5100 });
    await settled();
    expect(camera.state.mode).toBe('game');
    const before = spectated().length;
    update('1', { phase: 'live' });
    expect(sent).toContain('spec_show_xray 1');
    expect(spectated().length).toBeGreaterThanOrEqual(before);
  });

  it('does not start a flight that would run into the round', () => {
    const { update, sent } = setup({ flightsInFreezetime: true });
    update('1', { phase: 'freezetime', endsIn: '5' });
    expect(sent.some((c) => c.startsWith('mirv_campath load'))).toBe(false);
  });

  it('reports a dead console and waits before the next try', async () => {
    const { update, observer, spectated } = setup({}, () => Promise.reject(new Error('Nothing listens')));
    update(null);
    await settled();
    expect(observer.status()).toMatchObject({ state: 'error', error: 'Nothing listens' });
    const tries = spectated().length;
    update(null);
    expect(spectated()).toHaveLength(tries);
    update(null, { wait: 10_000 });
    expect(spectated().length).toBeGreaterThan(tries);
  });

  it('knows timeouts and leaves the camera alone after a round', () => {
    const raw = (round: string, countdown: string) => ({ map: { phase: 'live' }, round: { phase: round }, phase_countdowns: { phase: countdown } }) as unknown as CSGORaw;
    expect(directorPhase(raw('freezetime', 'timeout_t'))).toBe('timeout');
    expect(directorPhase(raw('freezetime', 'paused'))).toBe('timeout');
    expect(directorPhase(raw('live', 'bomb'))).toBe('live');
    expect(directorPhase(raw('over', 'over'))).toBeNull();
  });
});
