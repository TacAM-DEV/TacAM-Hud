import { describe, expect, it } from 'vitest';
import { DEFAULT_OBSERVER, type ObserverSettings } from '@tacam/shared';
import { Director, type DirectorPlayer, type Vec3 } from './director.js';

const at = (x: number, y: number, z = 0): Vec3 => ({ x, y, z });
const player = (steamid: string, team: 'CT' | 'T', position: Vec3, weapon = 'weapon_ak47', extra: Partial<DirectorPlayer> = {}): DirectorPlayer => ({
  steamid, team, position, weapon, forward: null, health: 100, kills: 0, equipment: 4500, defuser: false, ...extra,
});
const director = (current: string, now: number, settings: Partial<ObserverSettings> = {}) => {
  const d = new Director(() => ({ ...DEFAULT_OBSERVER, mode: 'action', ...settings }));
  d.sync(current, now - 5000);
  return d;
};
const T0 = 1_000_000;

// The scenarios of analyzer_scenario_test.go in cs2-better-autodirector.
describe('Director', () => {
  it('follows a player who just got a kill and stays for the next fight', () => {
    const d = director('priest', T0);
    const players = (sxKills: number, brz: boolean) => [
      player('lzer4', 'CT', at(2150, 1, 122), 'weapon_m4a1', { kills: 4 }),
      player('priest', 'T', at(1745, -363, 256), 'weapon_ak47', { kills: 7 }),
      player('FF', 'T', at(1097, 532, 124), 'weapon_ak47', { kills: 3 }),
      player('Bastos', 'CT', at(1376, 1227, 181), 'weapon_m4a1', { kills: 3 }),
      player('sX', 'T', at(1477, 322, 128), 'weapon_ak47', { kills: sxKills }),
      ...(brz ? [player('brz', 'CT', at(1512, 244, 133), 'weapon_m4a1', { kills: 7 })] : []),
    ];
    d.decide({ players: players(2, true), phase: 'live' }, T0);
    d.decide({ players: players(3, false), phase: 'live' }, T0 + 1000);
    expect(d.current).toBe('sX');
    d.decide({ players: players(3, false), phase: 'live' }, T0 + 1500);
    expect(d.current).toBe('sX');
  });

  it('credits damage to the opponent aiming at the victim, not to the nearest', () => {
    const d = director('near', T0);
    const players = (health: number) => [
      player('victim', 'CT', at(100, 100), 'weapon_m4a1', { health }),
      player('near', 'T', at(300, 100), 'weapon_ak47', { forward: at(1, 0) }),
      player('far', 'T', at(100, 1000), 'weapon_ak47', { forward: at(0, -1) }),
    ];
    d.decide({ players: players(100), phase: 'live' }, T0);
    expect(d.decide({ players: players(60), phase: 'live' }, T0 + 1000)).toBe('far');
  });

  it('does not jump between two similar fights, but to a clearly better one', () => {
    const players = (x: number) => [
      player('ct1', 'CT', at(1000, 1000), 'weapon_m4a1'),
      player('t1', 'T', at(1900, 1000)),
      player('ct2', 'CT', at(5000, 5000), 'weapon_m4a1'),
      player('t2', 'T', at(x, 5000), 'weapon_ak47', { kills: 14 }),
    ];
    expect(director('t1', T0).decide({ players: players(5850), phase: 'live' }, T0)).toBeNull();
    expect(director('t1', T0).decide({ players: players(5250), phase: 'live' }, T0)).not.toBeNull();
  });

  it('leaves a dead player at once', () => {
    const d = director('dead', T0);
    expect(d.decide({ players: [player('a', 'CT', at(1000, 0)), player('b', 'T', at(1500, 0))], phase: 'live' }, T0)).not.toBeNull();
  });

  it('shows planting and defusing, unless the camera is on a fight', () => {
    const players = [
      player('t1', 'T', at(1000, 1000), 'weapon_c4'),
      player('t2', 'T', at(4000, 1000)),
      player('ct1', 'CT', at(4400, 1000), 'weapon_m4a1'),
      player('ct2', 'CT', at(4500, 1000), 'weapon_m4a1'),
    ];
    const d = director('t2', T0);
    expect(d.decide({ players, phase: 'live', bombPlayer: 't1' }, T0)).toBe('t1');
    expect(d.decide({ players, phase: 'live', bombPlayer: 't1' }, T0 + 5000)).toBeNull();
    const fighting = director('t2', T0);
    const withKill = players.map((p) => (p.steamid === 't2' ? { ...p, kills: 1 } : p));
    fighting.decide({ players, phase: 'live' }, T0 - 1000);
    expect(fighting.decide({ players: withKill, phase: 'live', bombPlayer: 't1' }, T0)).toBeNull();
  });

  it('prediction: picks the duel, not the AWP at the back', () => {
    const d = director('awp', T0, { mode: 'prediction' });
    const choice = d.decide(
      {
        players: [
          player('awp', 'T', at(100, 100), 'weapon_awp', { forward: at(1, 0) }),
          player('entry', 'T', at(2000, 100), 'weapon_ak47', { forward: at(1, 0) }),
          player('ct', 'CT', at(2400, 100), 'weapon_m4a1', { forward: at(-1, 0) }),
          player('ct2', 'CT', at(2400, 2500), 'weapon_m4a1', { forward: at(0, 1) }),
        ],
        phase: 'live',
      },
      T0
    );
    expect(['entry', 'ct']).toContain(choice);
  });
});
