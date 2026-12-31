import type { Player, Team } from 'csgogsi';
import { focusedPlayer, useHud } from '../../state/store';
import { Skull, WeaponIcon } from '../../lib/assets';
import { useAvatar } from '../TeamPanel';
import { Armor, DamageTag, DeathFlash, Grenades, HealthBar, KillDeath, Objective, RoundKills, StatusIcon, cx, isLow, loadout, veil, type Align } from './parts';
import { useHitEffects } from './useHitEffects';

interface PlayerProps {
  player: Player;
  focused: boolean;
}

const stateClasses = (player: Player, focused: boolean) =>
  cx(player.state.health === 0 && 'is-dead', isLow(player) && 'is-low', focused && 'is-focused');

/** One line of a team column (design "columns"). */
function PlayerRow({ player, focused, photo }: PlayerProps & { photo: boolean }) {
  const effects = useHitEffects(player);
  const avatar = useAvatar(player);
  const { state } = player;
  const { gun } = loadout(player);
  return (
    <div className={`player-row ${stateClasses(player, focused)}`} style={veil(player)}>
      <div className="player-row__slot">
        <span>{player.observer_slot}</span>
      </div>
      {photo && (
        <div className="player-row__photo">
          <img src={avatar} alt="" />
        </div>
      )}
      <div className="player-row__main">
        <div className="player-row__line">
          <span className="player-row__name">{player.name}</span>
          <RoundKills player={player} />
          <StatusIcon player={player} />
          <span className="player-row__space" />
          <KillDeath player={player} effects={effects} />
          <span className="player-row__money">${state.money}</span>
        </div>
        {state.health > 0 ? (
          <div className="player-row__line player-row__line--equipment">
            <span className="player-row__health">{state.health}</span>
            <Armor player={player} />
            <Objective player={player} />
            <span className="player-row__space" />
            <Grenades player={player} />
            <span className="player-row__gun">{gun && <WeaponIcon weapon={gun} />}</span>
          </div>
        ) : (
          <div className="player-row__line player-row__line--equipment">
            <Skull className="icon" />
            <span>{state.round_totaldmg} damage this round</span>
          </div>
        )}
        <HealthBar player={player} effects={effects} />
      </div>
      <DeathFlash effects={effects} />
      <DamageTag effects={effects} />
    </div>
  );
}

/** One card of the bottom row (design "row"). */
function PlayerTile({ player, focused }: PlayerProps) {
  const effects = useHitEffects(player);
  const avatar = useAvatar(player);
  const { state } = player;
  const { gun } = loadout(player);
  return (
    <div className={`player-tile ${stateClasses(player, focused)}`} style={veil(player)}>
      <div className="player-tile__top">
        <img className="player-tile__photo" src={avatar} alt="" />
        <span className="player-tile__slot">{player.observer_slot}</span>
        <RoundKills player={player} />
        <span className="player-tile__status">
          <StatusIcon player={player} />
        </span>
        {state.health > 0 ? <span className="player-tile__health">{state.health}</span> : <Skull className="player-tile__skull" />}
        <span className="player-tile__money">${state.money}</span>
      </div>
      <HealthBar player={player} effects={effects} />
      <div className="player-tile__line">
        <span className="player-tile__name">{player.name}</span>
        <KillDeath player={player} effects={effects} />
      </div>
      <div className="player-tile__line player-tile__line--equipment">
        {state.health > 0 ? (
          <>
            <span className="player-tile__gun">{gun && <WeaponIcon weapon={gun} />}</span>
            <span className="player-tile__items">
              <Objective player={player} />
              <Grenades player={player} />
            </span>
          </>
        ) : (
          <span>{state.round_totaldmg} damage</span>
        )}
      </div>
      <DeathFlash effects={effects} />
      <DamageTag effects={effects} />
    </div>
  );
}

export function TeamPlayers({ team, players, align, design }: { team: Team; players: Player[]; align: Align; design: 'columns' | 'row' }) {
  const focused = useHud((s) => focusedPlayer(s)?.steamid ?? null);
  const photos = useHud((s) => s.config.playerPhotos);
  return (
    <div className="team-players" data-align={align} data-side={team.side}>
      {players.map((p) =>
        design === 'row' ? (
          <PlayerTile key={p.steamid} player={p} focused={focused === p.steamid} />
        ) : (
          <PlayerRow key={p.steamid} player={p} focused={focused === p.steamid} photo={photos} />
        )
      )}
    </div>
  );
}
