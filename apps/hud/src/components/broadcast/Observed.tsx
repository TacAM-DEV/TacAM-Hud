import type { Player } from 'csgogsi';
import { focusedPlayer, useHud } from '../../state/store';
import { WeaponIcon } from '../../lib/assets';
import { useAvatar } from '../TeamPanel';
import { Armor, DamageTag, HealthBar, Objective, StatusIcon, cx, isLow, veil } from './parts';
import { useHitEffects } from './useHitEffects';

function Ammo({ player }: { player: Player }) {
  const active = player.weapons.find((w) => w.state === 'active' || w.state === 'reloading');
  if (!active || active.type === 'C4') return null;
  if (active.ammo_clip === undefined) return <WeaponIcon weapon={active.name} className="observed__item" />;
  return (
    <span className="observed__ammo">
      <b>{active.ammo_clip}</b>
      <span>/ {active.ammo_reserve ?? 0}</span>
    </span>
  );
}

function ObservedCard({ player }: { player: Player }) {
  const effects = useHitEffects(player);
  const avatar = useAvatar(player);
  const stats = useHud((s) => s.stats.players.find((p) => p.steamid === player.steamid));
  const { kills, deaths, assists } = player.stats;
  return (
    <div className={cx('observed', isLow(player) && 'is-low')} data-side={player.team.side} style={veil(player)}>
      <div className="observed__photo">
        <img src={avatar} alt="" />
      </div>
      <div className="observed__main">
        <div className="observed__content">
          <div className="observed__identity">
            <div className="observed__name">
              <span>{player.name}</span>
              <StatusIcon player={player} />
            </div>
            <div className="observed__stats">
              {kills} / {deaths} / {assists}
              {stats && <span>ADR {stats.adr}</span>}
            </div>
          </div>
          <div className="observed__values">
            <span className="observed__health">
              <b>{player.state.health}</b>
              <Armor player={player} />
              <Objective player={player} />
            </span>
            <Ammo player={player} />
          </div>
        </div>
        <HealthBar player={player} effects={effects} />
      </div>
      <DamageTag effects={effects} />
    </div>
  );
}

/** The spectated player, bottom center. */
export function Observed() {
  const player = useHud(focusedPlayer);
  return player ? <ObservedCard player={player} /> : null;
}
