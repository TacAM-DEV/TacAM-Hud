import type { CSGORaw } from 'csgogsi';
import { normalizeMapName, type CameraPath, type ObserverSettings, type ObserverStatus } from '@tacam/shared';
import type { Store } from '../store.js';
import { pathViews, type CameraControl } from '../camera.js';
import { Director, type DirectorPhase, type DirectorPlayer, type Vec3 } from './director.js';

/** Time between two decisions; the smoothing of the kill prediction is tuned to it. */
const TICK = 500;
/** GSI keeps reporting the old player for a moment after a switch. */
const SWITCH_GRACE = 1500;
const RETRIES = 2;
/** The console does not answer: wait before trying again. */
const ERROR_PAUSE = 10_000;
/** A flight has to end this long before the round goes live. */
const FLIGHT_MARGIN = 1500;
/** Time with the players between two flights of one timeout. */
const FLIGHT_BREAK = 8000;

const vector = (text: unknown): Vec3 | null => {
  const [x, y, z] = typeof text === 'string' ? text.split(',').map(Number) : [];
  return [x, y, z].every(Number.isFinite) ? { x, y, z } : null;
};

/** The living players of a GSI payload. */
export function directorPlayers(raw: CSGORaw): DirectorPlayer[] {
  return Object.entries(raw.allplayers ?? {})
    .filter(([, p]) => p.state?.health > 0 && (p.team === 'CT' || p.team === 'T'))
    .map(([steamid, p]) => ({
      steamid,
      team: p.team!,
      position: vector(p.position) ?? { x: 0, y: 0, z: 0 },
      forward: vector(p.forward),
      health: p.state.health,
      kills: p.match_stats?.kills ?? 0,
      equipment: p.state.equip_value ?? 0,
      defuser: !!p.state.defusekit,
      weapon: Object.values(p.weapons ?? {}).find((w) => w.state === 'active')?.name ?? '',
    }))
    .sort((a, b) => (a.steamid < b.steamid ? -1 : 1));
}

/** Phase for the director; null while it should leave the camera alone (round over, no round). */
export function directorPhase(raw: CSGORaw): DirectorPhase | null {
  if (raw.map?.phase === 'warmup') return 'warmup';
  const countdown = raw.phase_countdowns?.phase ?? '';
  if (countdown === 'paused' || countdown.startsWith('timeout')) return 'timeout';
  const phase = raw.round?.phase;
  return phase === 'live' || phase === 'freezetime' ? phase : null;
}

/**
 * Auto observer: runs the director on every GSI update and moves the CS2 camera through
 * CameraControl. In breaks it can fly saved camera paths, X-ray goes off meanwhile. Any
 * camera move by a person (TacAM or in CS2) pauses it for a while.
 */
export class AutoObserver {
  private director = new Director(() => this.settings());
  private map: string | null = null;
  private lastTick = -Infinity;
  private pausedUntil = -Infinity;
  private error: string | null = null;
  private phase: DirectorPhase | null = null;
  private phaseSince = -Infinity;
  private flight: { path: CameraPath; until: number } | null = null;
  private nextFlight = Infinity;
  private flightIndex = 0;
  private xray: boolean | null = null;
  private seen: string | null = null;
  private wanted: { steamid: string; at: number; tries: number } | null = null;
  /** True while the observer itself calls the camera, see `own`. */
  private moving = false;

  constructor(
    private store: Store,
    private camera: CameraControl,
    private console: { sendAll(commands: string[]): Promise<unknown> },
    private now: () => number = Date.now
  ) {
    camera.onMove = () => {
      if (!this.moving) this.pause();
    };
  }

  settings(): ObserverSettings {
    return this.store.doc('settings').observer;
  }

  configure(patch: Partial<ObserverSettings>) {
    const before = this.settings();
    const observer = { ...before, ...patch };
    this.store.setDoc('settings', { ...this.store.doc('settings'), observer });
    if (observer.enabled && !before.enabled) {
      this.resume();
      this.xray = null;
    }
    if (!observer.enabled && this.flight) this.land();
    return observer;
  }

  toggle() {
    this.configure({ enabled: !this.settings().enabled });
  }

  /** Ends a pause at once. */
  resume() {
    this.pausedUntil = -Infinity;
    this.error = null;
  }

  status(): ObserverStatus {
    const now = this.now();
    const { enabled } = this.settings();
    const state = !enabled ? 'off' : this.error ? 'error' : this.paused(now) ? 'paused' : this.flight ? 'flight' : now - this.lastTick > 5000 ? 'waiting' : 'active';
    return {
      state,
      error: enabled ? this.error : null,
      target: state === 'active' ? this.director.current : null,
      resumesIn: state === 'paused' && this.camera.state.mode === 'game' && !this.camera.state.autoDirector ? Math.ceil((this.pausedUntil - now) / 1000) : null,
    };
  }

  /** Runs a camera move without taking it for one by a person (CameraControl reports it before the first await). */
  own<T>(move: () => Promise<T>): Promise<T> {
    this.moving = true;
    try {
      return move();
    } finally {
      this.moving = false;
    }
  }

  /** Someone else moves the camera. A running path is theirs now. */
  private pause() {
    this.pausedUntil = this.now() + this.settings().resumeAfter * 1000;
    this.flight = null;
    this.wanted = null;
  }

  private paused(now: number) {
    // A free camera or view set by a person stays until they leave it.
    const { mode, autoDirector } = this.camera.state;
    return now < this.pausedUntil || autoDirector || (mode !== 'game' && !this.flight);
  }

  private run(task: () => Promise<unknown>) {
    this.own(task).then(
      () => (this.error = null),
      (error: Error) => {
        this.error = error.message;
        this.pausedUntil = this.now() + ERROR_PAUSE;
        this.xray = null;
      }
    );
  }

  private setXray(on: boolean) {
    if (!this.settings().xray || this.xray === on) return;
    this.xray = on;
    this.run(() => this.console.sendAll([`spec_show_xray ${on ? 1 : 0}`]));
  }

  private spectate(raw: CSGORaw, steamid: string, now: number, tries = 0) {
    const name = raw.allplayers?.[steamid]?.name;
    if (!name) return;
    this.wanted = { steamid, at: now, tries };
    this.run(() => this.camera.spectate(name));
  }

  onUpdate(raw: CSGORaw) {
    const now = this.now();
    if (!this.settings().enabled || !raw.map || now - this.lastTick < TICK) return;
    this.lastTick = now;
    if (raw.map.name !== this.map) {
      this.map = raw.map.name;
      this.director = new Director(() => this.settings());
      this.flight = this.wanted = this.xray = null;
    }
    if (this.error && now >= this.pausedUntil) this.error = null;

    const phase = directorPhase(raw);
    if (phase !== this.phase) {
      this.phase = phase;
      this.phaseSince = now;
      this.nextFlight = now;
    }
    const players = directorPlayers(raw);
    const observed = raw.player?.steamid ?? null;
    if (this.takenOver(observed, players, now)) this.pause();
    this.seen = observed;

    if (this.camera.state.mode !== 'game' && !this.flight) this.pausedUntil = Math.max(this.pausedUntil, now + this.settings().resumeAfter * 1000);
    const paused = this.paused(now);
    if (!paused) this.fly(raw, phase, now);
    const watching = !paused && !this.flight;
    if (watching && phase) this.setXray(true);

    this.follow(raw, observed, players, now, watching);
    if (!phase) return;
    const target = this.director.decide({ players, phase, bombPlayer: this.bombPlayer(raw) }, now);
    // Paused or in the air the director only keeps up with kills and health.
    if (!watching) {
      if (observed) this.director.sync(observed, now);
    } else if (target) this.spectate(raw, target, now);
  }

  private bombPlayer(raw: CSGORaw) {
    const { state, player } = raw.bomb ?? {};
    return state === 'planting' || state === 'defusing' ? (player ?? null) : null;
  }

  /** Someone picked a player with the keys in CS2. A dead player or a new phase makes CS2 switch on its own. */
  private takenOver(observed: string | null, players: DirectorPlayer[], now: number) {
    if (!observed || !this.seen || observed === this.seen || this.flight || this.wanted) return false;
    if (observed === this.director.current || now - this.phaseSince < 3000) return false;
    return players.some((p) => p.steamid === this.seen);
  }

  /** Checks that CS2 followed the last switch; if not, tries again and then goes on from the player CS2 shows. */
  private follow(raw: CSGORaw, observed: string | null, players: DirectorPlayer[], now: number, watching: boolean) {
    if (!watching) return;
    const { wanted } = this;
    if (wanted) {
      if (observed === wanted.steamid) this.wanted = null;
      else if (now - wanted.at < SWITCH_GRACE) return;
      else if (wanted.tries < RETRIES && players.some((p) => p.steamid === wanted.steamid)) return this.spectate(raw, wanted.steamid, now, wanted.tries + 1);
      else this.wanted = null;
    }
    if (observed && observed !== this.director.current) this.director.sync(observed, now);
  }

  /** Saved camera paths of this map in freezetime and timeouts, one after the other. */
  private fly(raw: CSGORaw, phase: DirectorPhase | null, now: number) {
    if (this.flight) {
      if (phase === 'live' || now >= this.flight.until) {
        this.nextFlight = phase === 'timeout' ? now + FLIGHT_BREAK : Infinity;
        this.land();
        if (this.director.current) this.spectate(raw, this.director.current, now);
      }
      return;
    }
    const { flightsInFreezetime, flightsInTimeouts } = this.settings();
    if (!((phase === 'freezetime' && flightsInFreezetime) || (phase === 'timeout' && flightsInTimeouts)) || now < this.nextFlight) return;
    const left = raw.phase_countdowns?.phase === 'paused' ? Infinity : Number(raw.phase_countdowns?.phase_ends_in) * 1000;
    const { cameraPaths, cameraShots } = this.store.doc('settings');
    const map = normalizeMapName(raw.map!.name);
    const known = new Set(cameraShots.map((s) => s.id));
    const paths = cameraPaths.filter((p) => p.map === map && p.duration * 1000 + FLIGHT_MARGIN <= left && p.shotIds.filter((id) => known.has(id)).length >= 2);
    if (!paths.length) return;
    const path = paths[this.flightIndex++ % paths.length];
    this.wanted = null;
    this.flight = { path, until: now + path.duration * 1000 };
    this.setXray(false);
    this.run(() => this.camera.playPath(pathViews(path, cameraShots), path.duration, false));
  }

  private land() {
    this.flight = null;
    this.run(() => this.camera.release());
  }
}
