import type { Player } from 'csgogsi';
import { focusedPlayer, useHud } from '../../state/store';
import { WeaponIcon } from '../../lib/assets';
import { useAvatar } from '../TeamPanel';
import { Armor, DamageTag, HealthBar, Objective, RoundKills, StatusIcon, cx, isLow, veil } from './parts';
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

/** Pictures of all players stay loaded, so switching the camera shows the right face at once. */
function Photos({ steamid }: { steamid: string }) {
  const players = useHud((s) => s.game?.players);
  return (
    <div className="observed__photo">
      {players?.map((p) => <Photo key={p.steamid} player={p} active={p.steamid === steamid} />)}
    </div>
  );
}

const Photo = ({ player, active }: { player: Player; active: boolean }) => (
  <img src={useAvatar(player)} alt="" decoding="sync" className={active ? 'is-active' : ''} />
);

function Details({ player }: { player: Player }) {
  const effects = useHitEffects(player);
  const stats = useHud((s) => s.stats.players.find((p) => p.steamid === player.steamid));
  const { kills, deaths, assists } = player.stats;
  return (
    <div className="observed__main">
      <div className="observed__content">
        <div className="observed__identity">
          <div className="observed__name">
            <span>{player.name}</span>
            <RoundKills player={player} />
            <StatusIcon player={player} />
          </div>
          <div className="observed__stats">
            {kills} / {deaths} / {assists}
            {stats && <span>ADR {stats.adr}</span>}
          </div>
        </div>
        <div className="observed__values">
          <span className="observed__health">
            <span className="observed__gear">
              <Armor player={player} />
              <Objective player={player} />
            </span>
            <b>{player.state.health}</b>
          </span>
          <span className="observed__weapon">
            <Ammo player={player} />
          </span>
        </div>
      </div>
      <HealthBar player={player} effects={effects} />
      <DamageTag effects={effects} />
    </div>
  );
}

/** The spectated player, bottom center. */
export function Observed() {
  const player = useHud(focusedPlayer);
  if (!player) return null;
  return (
    <div className={cx('observed', isLow(player) && 'is-low')} data-side={player.team.side} style={veil(player)}>
      <Photos steamid={player.steamid} />
      <Details key={player.steamid} player={player} />
    </div>
  );
}
