import { AIM_ON_TARGET, aimAt, distance, isGun, isSniper, type DirectorPlayer, type Vec3 } from './director.js';

/**
 * Kill prediction: a logistic regression estimates for every living player the chance
 * of a kill in the next 3 s. Trained offline on real demos in
 * https://github.com/TacAM-DEV/cs2-better-autodirector (`tools/replay`); after a new
 * training copy the numbers from `gui/director/model.go`.
 */

const INTERCEPT = -2.14078;
/** One weight per feature, in the order of `FeatureTracker.compute`. */
const WEIGHTS = [
  -1.64345, 0.26304, 0.19856, 0.38089, 0.7781, -0.45246, 0.32579, 0.10863, 0.3797, 0.67109, 0.0306, -0.24658, -0.61482, -1.2697, 0.11679, -0.04004, 0.2793, -0.5522,
  -1.55168, -0.23099, 0.03483, -0.15899, 1.20768,
];

export const killChance = (features: number[]) => 1 / (1 + Math.exp(-features.reduce((sum, value, i) => sum + value * WEIGHTS[i], INTERCEPT)));

const isRifle = (weapon: string) => /ak47|m4a1|aug|sg556|famas|galilar/.test(weapon);
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export class FeatureTracker {
  private positions = new Map<string, Vec3>();
  private lastAt = -Infinity;
  private kills = new Map<string, number>();
  private killedAt = new Map<string, number>();

  compute(players: DirectorPlayer[], now: number): Map<string, number[]> {
    const elapsed = (now - this.lastAt) / 1000;
    const dt = elapsed > 0 && elapsed <= 2 ? elapsed : 0;
    for (const p of players) {
      if (p.kills > (this.kills.get(p.steamid) ?? Infinity)) this.killedAt.set(p.steamid, now);
      this.kills.set(p.steamid, p.kills);
    }
    const nearest = new Map(
      players.map((p) => {
        let enemy: DirectorPlayer | null = null;
        let dist = Infinity;
        for (const o of players) {
          const d = o.team === p.team ? Infinity : distance(p.position, o.position);
          if (d < dist) [enemy, dist] = [o, d];
        }
        return [p.steamid, { enemy, dist }] as const;
      })
    );

    const result = new Map<string, number[]>();
    for (const p of players) {
      const mates = players.filter((o) => o.team === p.team);
      const enemies = players.filter((o) => o.team !== p.team);
      const { enemy, dist } = nearest.get(p.steamid)!;
      const near = (range: number) => enemies.filter((o) => distance(p.position, o.position) <= range);
      const inSight = near(3000);
      const ownAim = Math.max(-1, ...inSight.map((o) => aimAt(p, o) ?? -1));
      const aimedAt = Math.max(-1, ...inSight.map((o) => aimAt(o, p) ?? -1));

      let speed = 0;
      let closing = 0;
      const before = this.positions.get(p.steamid);
      if (before && dt) {
        const vx = (p.position.x - before.x) / dt;
        const vy = (p.position.y - before.y) / dt;
        speed = Math.min(Math.hypot(vx, vy) / 250, 2);
        if (enemy) {
          const dx = enemy.position.x - p.position.x;
          const dy = enemy.position.y - p.position.y;
          const length = Math.hypot(dx, dy);
          if (length > 1) closing = clamp((vx * dx + vy * dy) / length / 250, -2, 2);
        }
      }
      const toEnemy = enemy ? aimAt(p, enemy) ?? 0 : 0;
      const fromEnemy = enemy ? aimAt(enemy, p) ?? 0 : 0;
      const weapon = isSniper(p.weapon) ? 0 : isRifle(p.weapon) ? 1 : isGun(p.weapon) ? 2 : 3;

      result.set(p.steamid, [
        Math.min(dist / 1000, 4),
        near(800).length,
        near(1500).length,
        ownAim,
        ownAim >= AIM_ON_TARGET ? 1 : 0,
        aimedAt,
        aimedAt >= AIM_ON_TARGET ? 1 : 0,
        closing,
        speed,
        p.health / 100,
        ...[0, 1, 2, 3].map((kind) => (kind === weapon ? 1 : 0)),
        p.equipment / 5000,
        p.kills / 20,
        now - (this.killedAt.get(p.steamid) ?? -Infinity) < 5000 ? 1 : 0,
        mates.length / 5,
        enemies.length / 5,
        enemy ? Math.min(Math.abs(p.position.z - enemy.position.z) / 200, 3) : 0,
        p.team === 'CT' ? 1 : 0,
        // 0 = closest of the team to an opponent, 1 = furthest
        mates.length > 1 ? mates.filter((o) => nearest.get(o.steamid)!.dist < dist).length / (mates.length - 1) : 0,
        toEnemy > 0 && fromEnemy > 0 ? toEnemy * fromEnemy : 0,
      ]);
    }
    this.positions = new Map(players.map((p) => [p.steamid, p.position]));
    this.lastAt = now;
    return result;
  }
}
