import { useRef, type CSSProperties } from 'react';
import type { Player, Team } from 'csgogsi';
import { ArmorHalf, ArmorHelmet, Blind, BombIcon, Burning, Defuse, Hourglass, KillsIcon, Skull, WeaponIcon } from '../../lib/assets';
import { TeamLogo } from '../TeamLogo';
import type { HitEffects } from './useHitEffects';

export type Align = 'left' | 'right';
export const LOW_HEALTH = 25;
export const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ');
export const dollars = (value: number) => `$${value.toLocaleString('en-US')}`;
export const isLow = (player: Player) => player.state.health > 0 && player.state.health <= LOW_HEALTH;

/** Logo on a dark square, so it stays visible on the team color. */
export function LogoPlate({ team, size }: { team: Pick<Team, 'logo'> & { side?: Team['side'] }; size: number }) {
  return (
    <span className="logo-plate" style={{ width: size, height: size }}>
      <TeamLogo team={team} className="logo-plate__logo" />
    </span>
  );
}

export function loadout(player: Player) {
  const weapons = player.weapons.map((w) => ({ ...w, name: w.name.replace('weapon_', '') }));
  const primary = weapons.find((w) => !['C4', 'Pistol', 'Knife', 'Grenade', undefined].includes(w.type));
  const gun = primary ?? weapons.find((w) => w.type === 'Pistol') ?? weapons.find((w) => w.name === 'taser') ?? null;
  const grenades = weapons.filter((w) => w.type === 'Grenade').flatMap((w) => Array.from({ length: w.ammo_reserve === 2 ? 2 : 1 }, () => w.name));
  return { gun: gun?.name ?? null, grenades, hasBomb: weapons.some((w) => w.type === 'C4'), hasKit: !!player.state.defusekit };
}

export const Armor = ({ player }: { player: Player }) =>
  player.state.armor > 0 ? player.state.helmet ? <ArmorHelmet className="icon" /> : <ArmorHalf className="icon" /> : null;

/** Bomb or defuse kit of a living player. */
export function Objective({ player }: { player: Player }) {
  const { hasBomb, hasKit } = loadout(player);
  if (hasBomb) return <BombIcon className="icon icon--bomb" />;
  return hasKit ? <Defuse className="icon icon--kit" /> : null;
}

export const Grenades = ({ player }: { player: Player }) => (
  <>
    {loadout(player).grenades.map((name, i) => (
      <WeaponIcon key={`${name}${i}`} weapon={name} isGrenade />
    ))}
  </>
);

/** 0–1: how much a flashbang still blinds the player. */
export const blindness = (player: Player) => (player.state.health > 0 ? Math.min(1, player.state.flashed / 255) : 0);

export function StatusIcon({ player }: { player: Player }) {
  if (!player.state.health) return null;
  if (blindness(player) > 0.15) return <Blind className="icon icon--status" />;
  return player.state.burning > 0 ? <Burning className="icon icon--status" /> : null;
}

export function HealthBar({ player, effects }: { player: Player; effects: HitEffects }) {
  const { health } = player.state;
  return (
    <div className={cx('health-bar', isLow(player) && 'is-low')}>
      <div className={cx('health-bar__trail', effects.trail <= health && 'is-settled')} style={{ width: `${Math.max(effects.trail, health)}%` }} />
      <div className="health-bar__fill" style={{ width: `${health}%` }} />
    </div>
  );
}

export function DamageTag({ effects }: { effects: HitEffects }) {
  // The number stays while the tag fades out.
  const shown = useRef(0);
  if (effects.damage > 0) shown.current = effects.damage;
  return <span className={cx('damage-tag', effects.damage > 0 && 'is-visible')}>−{shown.current}</span>;
}

/** Soft flash when the player dies; the key restarts the animation. */
export const DeathFlash = ({ effects }: { effects: HitEffects }) => (effects.deaths > 0 ? <div key={effects.deaths} className="death-flash" /> : null);

export const KillDeath = ({ player, effects }: { player: Player; effects: HitEffects }) => (
  <span key={effects.kills} className={cx('kill-death', effects.kills > 0 && 'is-new')}>
    {player.stats.kills} / {player.stats.deaths}
  </span>
);

/** Kills of the current round, only once there is one. */
export const RoundKills = ({ player }: { player: Player }) =>
  player.state.round_kills > 0 ? (
    <span className="round-kills">
      <KillsIcon className="round-kills__icon" />
      {player.state.round_kills}
    </span>
  ) : null;

export const veil = (player: Player) => ({ '--blind': blindness(player) }) as CSSProperties;

export function OutcomeIcon({ outcome }: { outcome: string | null }) {
  if (outcome?.endsWith('bomb')) return <BombIcon />;
  if (outcome?.endsWith('defuse')) return <Defuse />;
  if (outcome?.endsWith('time')) return <Hourglass />;
  return <Skull />;
}
