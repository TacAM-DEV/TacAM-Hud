import { didTeamWinThatRound, type CSGO, type Player, type Team } from 'csgogsi';
import { normalizeMapName, prettyMapName, type Match, type RoundRecord } from '@tacam/shared';
import { GSI, useHud } from '../../state/store';
import type { Sides } from '../../state/hooks';
import { WeaponIcon } from '../../lib/assets';
import { OutcomeIcon, dollars, type Align } from './parts';

/** Played rounds in the color of the winner; in overtime only the current overtime with the score before it. */
export function Rounds({ rounds, sides, currentRound }: { rounds: RoundRecord[]; sides: Sides; currentRound: number }) {
  const half = GSI.regulationMR;
  const regulation = half * 2;
  const length = GSI.overtimeMR * 2;
  const overtime = currentRound > regulation;
  const first = overtime ? regulation + Math.floor((currentRound - regulation - 1) / length) * length + 1 : 1;
  const count = overtime ? length : regulation;
  const wins = (team: Team) =>
    rounds.filter((r) => r.round < first && r.winner && didTeamWinThatRound(team, r.round, r.winner, currentRound, GSI.regulationMR, GSI.overtimeMR)).length;
  return (
    <div className={`rounds ${overtime ? 'is-overtime' : ''}`}>
      {overtime && (
        <span className="rounds__before">
          {wins(sides.left)}:{wins(sides.right)}
        </span>
      )}
      {Array.from({ length: count }, (_, i) => {
        const number = first + i;
        const round = rounds.find((r) => r.round === number);
        // Colored like the team is shown now, not by the side it played then.
        const winner = round?.winner
          ? didTeamWinThatRound(sides.left, number, round.winner, currentRound, GSI.regulationMR, GSI.overtimeMR)
            ? sides.left.side
            : sides.right.side
          : undefined;
        return (
          <span key={number} className={`rounds__round ${i === count / 2 ? 'is-half-start' : ''}`} data-side={winner}>
            {winner ? <OutcomeIcon outcome={round!.outcome} /> : number}
          </span>
        );
      })}
    </div>
  );
}

export const mapScore = (score: Record<string, number>) =>
  Object.values(score)
    .sort((a, b) => b - a)
    .join(':');

/** Maps of the series with picker and score, top right. */
export function Series({ match, game, sides }: { match: Match; game: CSGO; sides: Sides }) {
  const teams = useHud((s) => s.teams);
  const current = normalizeMapName(game.map.name);
  const maps = match.vetos.filter((v) => v.type !== 'ban' && v.mapName);
  if (maps.length < 2) return null;
  return (
    <div className="series">
      {maps.map((veto) => {
        const live = veto.mapName === current && !veto.mapEnd;
        const picker = teams.find((t) => t.id === veto.teamId);
        return (
          <div key={veto.mapName} className={`series__map ${live ? 'is-current' : ''}`}>
            <b>{prettyMapName(veto.mapName)}</b>
            <span>{veto.type === 'decider' ? 'Decider' : picker ? `${picker.name} pick` : ''}</span>
            <b>{live ? `${sides.left.score}:${sides.right.score}` : mapScore(veto.score)}</b>
          </div>
        );
      })}
    </div>
  );
}

const GRENADES = [
  { icon: 'smokegrenade', names: ['smokegrenade'] },
  { icon: 'flashbang', names: ['flashbang'] },
  { icon: 'molotov', iconCT: 'incgrenade', names: ['incgrenade', 'molotov'] },
  { icon: 'hegrenade', names: ['hegrenade'] },
];

export function Utility({ team, players }: { team: Team; players: Player[] }) {
  const grenades = players.filter((p) => p.state.health > 0).flatMap((p) => p.weapons.filter((w) => w.type === 'Grenade'));
  return (
    <div className="utility">
      <span className="utility__label">Utility</span>
      {GRENADES.map(({ icon, iconCT, names }) => (
        <span key={icon} className="utility__item">
          <WeaponIcon weapon={team.side === 'CT' && iconCT ? iconCT : icon} isGrenade />
          {grenades.filter((g) => names.includes(g.name.replace('weapon_', ''))).reduce((sum, g) => sum + (g.ammo_reserve || 1), 0)}
        </span>
      ))}
    </div>
  );
}

export function TeamEconomy({ team, players }: { team: Team; players: Player[] }) {
  const losses = Math.min(team.consecutive_round_losses, 4);
  const sum = (value: (p: Player) => number) => dollars(players.reduce((total, p) => total + value(p), 0));
  return (
    <div className="team-economy">
      <div>
        <span>Bank</span>
        <b>{sum((p) => p.state.money)}</b>
      </div>
      <div>
        <span>Equipment</span>
        <b>{sum((p) => p.state.equip_value)}</b>
      </div>
      <div>
        <span>Next loss</span>
        <b>{dollars(1400 + losses * 500)}</b>
        <span className="team-economy__losses">
          {[1, 2, 3, 4].map((level) => (
            <i key={level} className={losses >= level ? 'is-active' : ''} />
          ))}
        </span>
      </div>
    </div>
  );
}

/** Free text box of a side, from the control panel. */
export function InfoCard({ align }: { align: Align }) {
  const boxes = useHud((s) => s.config.sideBoxes);
  const { title, subtitle, image } = boxes[align];
  if (boxes.hidden || !title) return null;
  return (
    <div className="info-card">
      {image && (
        <span className="info-card__image">
          <img src={`/uploads/${encodeURIComponent(image)}`} alt="" />
        </span>
      )}
      <div className="info-card__text">
        <b>{title}</b>
        <span>{subtitle}</span>
      </div>
    </div>
  );
}
