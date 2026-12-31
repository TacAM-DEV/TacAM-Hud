import type { ObserverSettings } from '@tacam/shared';
import { killChance, FeatureTracker } from './prediction.js';

/**
 * Decides which player the camera should follow. Port of the `director` package of
 * https://github.com/TacAM-DEV/cs2-better-autodirector (MIT) – keep both in step when
 * the rules change. Pure logic: no clock, no console; `now` is passed in milliseconds.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** A living player, as far as the decision needs it. */
export interface DirectorPlayer {
  steamid: string;
  team: string;
  position: Vec3;
  /** Aim direction; null when GSI sends none. */
  forward: Vec3 | null;
  health: number;
  kills: number;
  equipment: number;
  defuser: boolean;
  weapon: string;
}

export type DirectorPhase = 'live' | 'freezetime' | 'warmup' | 'timeout';

export interface DirectorInput {
  players: DirectorPlayer[];
  phase: DirectorPhase;
  /** Player who is planting or defusing right now. */
  bombPlayer?: string | null;
}

export type DirectorSettings = Pick<ObserverSettings, 'mode' | 'minSeconds' | 'maxSeconds' | 'bonus'>;

const SECOND = 1000;
/** Cosine of the angle between where a player looks and the direction to the other one. */
export const AIM_ON_TARGET = 0.94; // ~20°
const AIM_AWAY = 0.5; // ~60°
const MAX_ENCOUNTER_DISTANCE = 1500;
const LONG_RANGE_EXTRA = 1000;
const MAX_DAMAGE_DISTANCE = 1500;
const MAX_DAMAGE_DISTANCE_SNIPER = 3000;
/** Further apart in height: different floors (Nuke, Vertigo), not a fight. */
const MAX_HEIGHT_DIFFERENCE = 250;
const MIN_HEALTH_LOSS = 20;
const KILL_BONUS = 120;
/** Shortest time between two switches caused by events (kill, damage). */
const EVENT_GAP = 750;
/** An encounter elsewhere must beat the current one by this much, going straight back by more. */
const SWITCH_MARGIN = 40;
const RETURN_MARGIN = 80;
const RETURN_WINDOW = 8 * SECOND;
/** Don't leave a player who just dealt damage or killed for an event elsewhere. */
const ACTION_PROTECT = 2 * SECOND;
/** Close encounters may keep the camera this much longer than the maximum. */
const EXTENDED_STAY = 10 * SECOND;
const PREDICT_MARGIN = 0.05;
const PREDICT_MIN_STAY = 3 * SECOND;
const PREDICT_SMOOTH = 0.5;

const BONUS_DURATION = { upset: 8 * SECOND, sniper: 5 * SECOND, kill: 6 * SECOND, damage: 5 * SECOND };
type BonusKind = keyof typeof BONUS_DURATION;

const LONG_RANGE = ['weapon_awp', 'weapon_ssg08', 'weapon_aug', 'weapon_sg556', 'weapon_deagle'];
export const isSniper = (weapon: string) => weapon === 'weapon_awp' || weapon === 'weapon_ssg08';
const isUtility = (weapon: string) => /grenade|molotov|flashbang|decoy|c4/.test(weapon);
export const isGun = (weapon: string) => !!weapon && weapon !== 'weapon_none' && weapon !== 'weapon_taser' && !weapon.includes('knife') && !isUtility(weapon);

export const distance = (a: Vec3, b: Vec3) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
const hasPosition = (p: DirectorPlayer) => p.position.x !== 0 || p.position.y !== 0 || p.position.z !== 0;

/** Cosine between the aim of `from` and the way from its eyes to the chest of `to`; null without data. */
export function aimAt(from: DirectorPlayer, to: DirectorPlayer): number | null {
  const f = from.forward;
  if (!f || !hasPosition(from) || !hasPosition(to)) return null;
  const dx = to.position.x - from.position.x;
  const dy = to.position.y - from.position.y;
  const dz = to.position.z + 40 - (from.position.z + 64);
  const length = Math.hypot(dx, dy, dz) * Math.hypot(f.x, f.y, f.z);
  return length < 0.001 ? null : (dx * f.x + dy * f.y + dz * f.z) / length;
}

interface Encounter {
  a: DirectorPlayer;
  b: DirectorPlayer;
  priority: number;
}

/** How interesting a duel between two opponents is; distance counts most. */
export function encounterPriority(a: DirectorPlayer, b: DirectorPlayer, dist: number, positions: boolean): number {
  const longA = LONG_RANGE.includes(a.weapon);
  const longB = LONG_RANGE.includes(b.weapon);
  let priority = 0;
  if (!positions) priority += 20;
  else if (dist < 300) priority += 150;
  else if (dist < 600) priority += 120;
  else if (dist < 1000) priority += 80;
  else if (dist < 1500) priority += 50;
  else if (dist < 2500) {
    priority += longA || longB ? 80 : 20;
    if (longA && longB) priority += a.weapon === 'weapon_awp' || b.weapon === 'weapon_awp' ? 130 : 100;
  } else priority += 10;

  priority += (a.equipment + b.equipment) / 2 / (positions ? 200 : 100);
  priority += ((a.kills + b.kills) / 2) * (positions ? 3 : 5);
  if (a.health < 50 || b.health < 50) priority += 10;
  if (a.health < 30 || b.health < 30) priority += 10;
  if (a.defuser || b.defuser) priority += 20;

  // Distance cannot see walls: aiming at each other makes a fight likely, both looking away unlikely.
  const ab = aimAt(a, b);
  const ba = aimAt(b, a);
  if (ab !== null && ba !== null) {
    if (ab >= AIM_ON_TARGET && ba >= AIM_ON_TARGET) priority += 70;
    else if (ab >= AIM_ON_TARGET || ba >= AIM_ON_TARGET) priority += 40;
    else if (ab < AIM_AWAY && ba < AIM_AWAY) priority -= 30;
  }
  return priority;
}

export class Director {
  /** Player the camera should be on. */
  current: string | null = null;
  private previous: string | null = null;
  private lastSwitch = -Infinity;
  private currentSince = -Infinity;
  /** Both players of the last top encounter, to notice when the one off camera wins it. */
  private duel: [string, string] | null = null;
  private kills = new Map<string, number>();
  private health = new Map<string, number>();
  private bonuses: Record<BonusKind, Map<string, { amount: number; at: number }>> = { upset: new Map(), sniper: new Map(), kill: new Map(), damage: new Map() };
  private features = new FeatureTracker();
  /** Chance of a kill in the next 3 s per living player (mode `prediction`). */
  chances = new Map<string, number>();

  constructor(private settings: () => DirectorSettings) {}

  /** CS2 shows another player than expected: go on from there. */
  sync(steamid: string, now: number) {
    this.current = steamid;
    this.currentSince = now;
  }

  switchedWithin(ms: number, now: number) {
    return now - this.lastSwitch < ms;
  }

  private give(kind: BonusKind, steamid: string, amount: number, now: number) {
    this.bonuses[kind].set(steamid, { amount, at: now });
  }

  private bonus(kind: BonusKind, steamid: string) {
    return this.bonuses[kind].get(steamid)?.amount ?? 0;
  }

  private inAction(now: number) {
    if (!this.current) return false;
    return (['damage', 'kill'] as const).some((kind) => now - (this.bonuses[kind].get(this.current!)?.at ?? -Infinity) < ACTION_PROTECT);
  }

  private switchTo(steamid: string, now: number) {
    this.previous = this.current;
    this.current = steamid;
    this.lastSwitch = this.currentSince = now;
    return steamid;
  }

  /** The survivor of the last top encounter, when the camera was not on them. */
  private detectUpset(players: DirectorPlayer[], now: number): string | null {
    if (!this.duel) return null;
    const alive = this.duel.filter((id) => players.some((p) => p.steamid === id));
    if (alive.length !== 1) return null;
    this.duel = null;
    const [winner] = alive;
    if (!this.current || winner === this.current) return null;
    this.give('upset', winner, this.settings().bonus.upset, now);
    return winner;
  }

  /** New kills since the last call. Several counters at once are a demo jump, not a fight. */
  private detectKills(players: DirectorPlayer[], live: boolean, now: number) {
    const killers = players.filter((p) => p.kills > (this.kills.get(p.steamid) ?? Infinity));
    for (const p of players) this.kills.set(p.steamid, p.kills);
    let sniper: DirectorPlayer | null = null;
    let killer: DirectorPlayer | null = null;
    for (const p of killers) {
      if (isSniper(p.weapon)) {
        this.give('sniper', p.steamid, this.settings().bonus.sniperKill * (p.weapon === 'weapon_awp' ? 1.5 : 1), now);
        sniper = p;
      } else if (!isUtility(p.weapon) && live && killers.length <= 2) {
        this.give('kill', p.steamid, KILL_BONUS, now);
        killer = p;
      }
    }
    return { sniper, killer };
  }

  /** Who most likely caused a loss of health: the opponent aiming at the victim, else the nearest. */
  private detectDamage(players: DirectorPlayer[], positions: boolean, now: number): string | null {
    let dealer: string | null = null;
    for (const victim of players) {
      const before = this.health.get(victim.steamid);
      this.health.set(victim.steamid, victim.health);
      if (before === undefined || before - victim.health < MIN_HEALTH_LOSS || !positions || !hasPosition(victim)) continue;
      let nearest: { steamid: string; dist: number } | null = null;
      let aiming: { steamid: string; aim: number } | null = null;
      for (const p of players) {
        if (p.team === victim.team || !hasPosition(p) || !isGun(p.weapon)) continue;
        const dist = distance(victim.position, p.position);
        if (dist > (isSniper(p.weapon) ? MAX_DAMAGE_DISTANCE_SNIPER : MAX_DAMAGE_DISTANCE)) continue;
        if (!nearest || dist < nearest.dist) nearest = { steamid: p.steamid, dist };
        const aim = aimAt(p, victim);
        if (aim !== null && aim > (aiming?.aim ?? 0.9)) aiming = { steamid: p.steamid, aim };
      }
      const attacker = aiming ?? nearest;
      if (!attacker) continue;
      this.give('damage', attacker.steamid, this.settings().bonus.damage, now);
      dealer = attacker.steamid;
    }
    return dealer;
  }

  /** Returns the player to switch to, or null to stay. */
  decide({ players, phase, bombPlayer }: DirectorInput, now: number): string | null {
    const settings = this.settings();
    const byId = new Map(players.map((p) => [p.steamid, p]));
    const positions = players.some(hasPosition);
    const live = phase === 'live';
    const maxStay = settings.maxSeconds * SECOND;

    let upset = this.detectUpset(players, now);
    for (const kind of Object.keys(this.bonuses) as BonusKind[]) {
      for (const [id, { at }] of this.bonuses[kind]) if (now - at > BONUS_DURATION[kind]) this.bonuses[kind].delete(id);
    }
    let { sniper, killer } = this.detectKills(players, live, now);
    let dealer = this.detectDamage(players, positions, now);

    // The model picks alone in live rounds, the reactive switches would fight it.
    const predictive = live && settings.mode === 'prediction' && positions;
    if (predictive) {
      upset = dealer = null;
      sniper = killer = null;
    }

    const sinceSwitch = now - this.lastSwitch;
    const follow =
      killer && killer.steamid !== this.current && sinceSwitch >= EVENT_GAP && this.hasEnemyNear(killer, players) ? killer.steamid : null;
    const damage = dealer !== this.current && sinceSwitch >= EVENT_GAP ? dealer : null;
    const bomb = live && bombPlayer && byId.has(bombPlayer) ? bombPlayer : null;

    const wasDead = !!this.current && !byId.has(this.current);
    if (wasDead) this.current = null;
    if (!players.length) return null;

    if (!wasDead && !predictive && !upset && !sniper && !damage && !follow && !(bomb && bomb !== this.current)) {
      const quiet = phase !== 'live';
      const interval = !quiet && players.length <= 4 ? SECOND : 2 * SECOND;
      const stay = phase === 'timeout' ? 10 * SECOND : quiet ? 5 * SECOND : maxStay;
      if (sinceSwitch < interval && !(this.current && now - this.currentSince >= stay)) return null;
    }

    if (upset && upset !== this.current && byId.has(upset)) return this.switchTo(upset, now);
    // Scout kills only get the bonus; a sniper on camera is not interrupted.
    if (sniper?.weapon === 'weapon_awp' && sniper.steamid !== this.current && !isSniper(byId.get(this.current ?? '')?.weapon ?? '')) {
      return this.switchTo(sniper.steamid, now);
    }
    if (follow) return this.switchTo(follow, now);
    if (damage && !this.inAction(now)) return this.switchTo(damage, now);
    // Plant and defuse decide rounds; a fight the camera is on goes first.
    if (bomb) return bomb === this.current || this.inAction(now) ? null : this.switchTo(bomb, now);

    if (predictive) {
      const choice = this.predict(players, now, maxStay);
      return choice ? this.switchTo(choice, now) : null;
    }
    const encounters = this.encounters(players, positions, now, maxStay);
    return encounters.length ? this.byEncounter(encounters, phase, now, settings.minSeconds * SECOND, maxStay) : this.byValue(players, phase, now);
  }

  private hasEnemyNear(player: DirectorPlayer, players: DirectorPlayer[]) {
    return players.some((p) => p.team !== player.team && distance(p.position, player.position) <= MAX_ENCOUNTER_DISTANCE);
  }

  /** All possible duels, most interesting first, including the bonuses of both players. */
  private encounters(players: DirectorPlayer[], positions: boolean, now: number, maxStay: number): Encounter[] {
    const clutch = players.length <= 4;
    const stayed = now - this.currentSince;
    const list: Encounter[] = [];
    players.forEach((a, i) => {
      for (const b of players.slice(i + 1)) {
        if (a.team === b.team) continue;
        let dist = 0;
        if (positions) {
          if (Math.abs(a.position.z - b.position.z) > MAX_HEIGHT_DIFFERENCE) continue;
          dist = distance(a.position, b.position);
          if (dist >= MAX_ENCOUNTER_DISTANCE + (LONG_RANGE.includes(a.weapon) || LONG_RANGE.includes(b.weapon) ? LONG_RANGE_EXTRA : 0)) continue;
        }
        let priority = encounterPriority(a, b, dist, positions);
        // A close fight of the current player keeps the camera – not forever.
        if ((a.steamid === this.current || b.steamid === this.current) && priority > 140 && stayed <= maxStay + EXTENDED_STAY) priority += clutch ? 10 : 30;
        for (const kind of Object.keys(this.bonuses) as BonusKind[]) priority += this.bonus(kind, a.steamid) + this.bonus(kind, b.steamid);
        list.push({ a, b, priority });
      }
    });
    return list.sort((x, y) => y.priority - x.priority);
  }

  private byEncounter(encounters: Encounter[], phase: DirectorPhase, now: number, minStay: number, maxStay: number): string | null {
    const [top] = encounters;
    const { a, b } = top;
    this.duel = [a.steamid, b.steamid];
    const stayed = now - this.currentSince;
    const involved = (e: Encounter) => e.a.steamid === this.current || e.b.steamid === this.current;

    if (involved(top)) {
      if (phase === 'live') {
        // Best player already on camera: look again in 3 s.
        if (stayed >= maxStay) this.currentSince = now - maxStay + 3 * SECOND;
        return null;
      }
      // Nothing happens in these phases, so change the picture now and then.
      return stayed >= (phase === 'timeout' ? 10 : 5) * SECOND ? this.switchTo(a.steamid === this.current ? b.steamid : a.steamid, now) : null;
    }

    const best = this.povScore(a, b) > this.povScore(b, a) ? a.steamid : b.steamid;
    // Against ping-pong between similar fights.
    if (this.current && phase === 'live' && stayed < maxStay) {
      if (stayed < minStay) return null;
      const own = encounters.find(involved)?.priority ?? 0;
      const margin = best === this.previous && now - this.lastSwitch < RETURN_WINDOW ? RETURN_MARGIN : SWITCH_MARGIN;
      if (own > 0 && top.priority < own + margin) return null;
    }
    return this.switchTo(best, now);
  }

  /** Which of the two shows the duel better. */
  private povScore(p: DirectorPlayer, opponent: DirectorPlayer) {
    const { bonus } = this.settings();
    return (
      p.equipment / 100 +
      p.kills * 10 +
      (p.health > 50 ? 5 : 0) +
      (p.weapon === 'weapon_awp' ? bonus.awp : p.weapon === 'weapon_ssg08' ? bonus.scout : p.weapon === 'weapon_ak47' ? bonus.ak47 : 0) +
      ((aimAt(p, opponent) ?? -1) >= AIM_ON_TARGET ? 25 : 0) +
      this.bonus('kill', p.steamid) / 4
    );
  }

  /** Nobody is near an opponent: the best equipped player, or a tour through the players between rounds. */
  private byValue(players: DirectorPlayer[], phase: DirectorPhase, now: number): string | null {
    this.duel = null;
    const value = (p: DirectorPlayer) =>
      p.equipment + 100 * (this.bonus('upset', p.steamid) + this.bonus('damage', p.steamid) + this.bonus('kill', p.steamid)) + 150 * this.bonus('sniper', p.steamid);
    const ranked = [...players].sort((a, b) => value(b) - value(a) || b.kills - a.kills);
    const stayed = now - this.currentSince;
    if (phase === 'live' || phase === 'timeout') {
      if (stayed < (phase === 'timeout' ? 10 : 5) * SECOND || ranked[0].steamid === this.current) return null;
      return this.switchTo(ranked[0].steamid, now);
    }
    if (stayed < 7.5 * SECOND) return null;
    const team = ranked.find((p) => p.steamid === this.current)?.team;
    const others = ranked.filter((p) => p.steamid !== this.current);
    const next = others.find((p) => p.team !== team && p.steamid !== this.previous) ?? others.find((p) => p.team !== team) ?? others[0];
    return next ? this.switchTo(next.steamid, now) : null;
  }

  private predict(players: DirectorPlayer[], now: number, maxStay: number): string | null {
    const chances = new Map<string, number>();
    for (const [id, features] of this.features.compute(players, now)) {
      const chance = killChance(features);
      const old = this.chances.get(id);
      chances.set(id, old === undefined ? chance : PREDICT_SMOOTH * old + (1 - PREDICT_SMOOTH) * chance);
    }
    this.chances = chances;
    const [best] = [...chances].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    const own = this.current ? chances.get(this.current) : undefined;
    if (own === undefined) return best[0];
    if (best[0] === this.current) return null;
    const stayed = now - this.currentSince;
    return (stayed >= PREDICT_MIN_STAY && best[1] >= own + PREDICT_MARGIN) || (stayed >= maxStay && best[1] > own) ? best[0] : null;
  }
}
