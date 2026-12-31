import type { CSGO, Team } from 'csgogsi';
import { sideInRound, type PlayerMatchStats, type TeamProfile } from '@tacam/shared';
import { GSI, useHud } from '../../state/store';
import type { Sides } from '../../state/hooks';
import { defaultAvatar } from '../../lib/assets';
import { usePreviewMatch } from '../Overlays';
import { LogoPlate, cx, dollars } from './parts';
import { StatsTable } from './StatsTable';

export const uploadUrl = (file: string | null | undefined) => (file ? `/uploads/${encodeURIComponent(file)}` : null);

export function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="stat">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

export const statTiles = (s: PlayerMatchStats) => [
  { label: 'Rating', value: s.rating.toFixed(2) },
  { label: 'K / D', value: `${s.kills} / ${s.deaths}` },
  { label: 'ADR', value: s.adr },
  { label: 'KAST', value: `${s.kast}%` },
  { label: 'Headshots', value: `${s.hsPercent}%` },
];

function EconomyChart({ game, sides }: { game: CSGO; sides: Sides }) {
  const rounds = useHud((s) => s.stats.rounds);
  const currentRound = game.map.round + 1;
  const rules = { regulationMR: GSI.regulationMR, overtimeMR: GSI.overtimeMR };
  const shown = rounds.slice(-12);
  const teams = [sides.left, sides.right];
  const value = (team: Team, i: number) => shown[i].economy[sideInRound(team.side, currentRound, shown[i].round, rules)]?.equipment ?? 0;
  const top = Math.ceil(Math.max(30000, ...shown.flatMap((_, i) => teams.map((t) => value(t, i)))) / 10000) * 10000;
  const lines = Array.from({ length: top / 10000 }, (_, i) => (i + 1) * 10000);
  const equipment = [sides.leftPlayers, sides.rightPlayers].map((players) => players.reduce((sum, p) => sum + p.state.equip_value, 0));
  return (
    <div className="overlay-panel economy-chart">
      <div className="economy-chart__header">
        <b>Equipment value</b>
        {teams.map((team, i) => (
          <span key={team.side} data-side={team.side}>
            {team.name} {dollars(equipment[i])}
          </span>
        ))}
      </div>
      <div className="economy-chart__plot">
        {lines.map((line) => (
          <div key={line} className="economy-chart__line" style={{ bottom: `${(line / top) * 100}%` }}>
            <span>${line / 1000}k</span>
          </div>
        ))}
        {shown.map((round, i) => (
          <div key={round.round} className="economy-chart__round">
            {teams.map((team) => (
              <i key={team.side} data-side={team.side} style={{ height: `${(value(team, i) / top) * 100}%` }} />
            ))}
          </div>
        ))}
      </div>
      <div className="economy-chart__numbers">
        {shown.map((round) => (
          <span key={round.round} data-side={teams.find((t) => sideInRound(t.side, currentRound, round.round, rules) === round.winner)?.side}>
            {round.round}
          </span>
        ))}
      </div>
      <p>Round number in the color of the winner</p>
    </div>
  );
}

const COMPARE: { label: string; value: (p: PlayerMatchStats) => number; format?: (v: number) => string }[] = [
  { label: 'Rating', value: (p) => p.rating, format: (v) => v.toFixed(2) },
  { label: 'Kills', value: (p) => p.kills },
  { label: 'Deaths', value: (p) => p.deaths },
  { label: 'ADR', value: (p) => p.adr },
  { label: 'KAST', value: (p) => p.kast, format: (v) => `${v}%` },
  { label: 'Headshots', value: (p) => p.hsPercent, format: (v) => `${v}%` },
  { label: 'Opening kills', value: (p) => p.openingKills },
];

function ComparedPlayer({ player }: { player: PlayerMatchStats }) {
  const profile = useHud((s) => s.players.find((p) => p.steamid === player.steamid));
  const team = useHud((s) => s.teams.find((t) => t.id === profile?.teamId));
  return (
    <div className="compare__player" data-side={player.side}>
      <img src={profile?.avatar || defaultAvatar(player.side)} alt="" />
      <div>
        <b>{profile?.name || player.name}</b>
        {team && <span>{team.name}</span>}
      </div>
    </div>
  );
}

function Comparison() {
  const { left: leftId, right: rightId } = useHud((s) => s.config.comparison);
  const stats = useHud((s) => s.stats.players);
  const left = stats.find((p) => p.steamid === leftId);
  const right = stats.find((p) => p.steamid === rightId);
  if (!left || !right) return null;
  return (
    <div className="overlay-panel compare">
      <div className="compare__header">
        <ComparedPlayer player={left} />
        <ComparedPlayer player={right} />
      </div>
      <div className="compare__rows">
        {COMPARE.map(({ label, value, format = String }) => {
          const [a, b] = [value(left), value(right)];
          const max = Math.max(a, b) || 1;
          return (
            <div key={label} className="compare__row">
              <b>{format(a)}</b>
              <div>
                <i data-side={left.side} style={{ width: `${(a / max) * 100}%` }} />
              </div>
              <span>{label}</span>
              <div>
                <i data-side={right.side} style={{ width: `${(b / max) * 100}%` }} />
              </div>
              <b>{format(b)}</b>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Center overlay chosen in the control panel; one at a time. */
export function CenterOverlay({ game, sides }: { game: CSGO; sides: Sides }) {
  const overlay = useHud((s) => s.config.overlay);
  const stats = useHud((s) => s.stats.players);
  if (overlay === 'economy') return <EconomyChart game={game} sides={sides} />;
  if (overlay === 'comparison') return <Comparison />;
  if (overlay !== 'scoreboard') return null;
  return (
    <div className="overlay-panel overlay-panel--tables">
      <StatsTable team={sides.left} players={sides.leftPlayers} stats={stats} />
      <StatsTable team={sides.right} players={sides.rightPlayers} stats={stats} />
    </div>
  );
}

function TriviaCard() {
  const trivia = useHud((s) => s.config.trivia);
  if (!trivia.visible) return null;
  return (
    <div className="trivia-card">
      <b>{trivia.title}</b>
      <p>{trivia.content}</p>
    </div>
  );
}

function PlayerCard({ game }: { game: CSGO }) {
  const { steamid, visible } = useHud((s) => s.config.playerPreview);
  const profile = useHud((s) => s.players.find((p) => p.steamid === steamid));
  const team = useHud((s) => s.teams.find((t) => t.id === profile?.teamId));
  const stats = useHud((s) => s.stats.players.find((p) => p.steamid === steamid));
  const live = game.players.find((p) => p.steamid === steamid);
  if (!visible || !steamid || (!profile && !live)) return null;
  const side = live?.team.side;
  return (
    <div className="preview-card" data-side={side}>
      <div className="preview-card__photo">
        <img src={profile?.avatar || defaultAvatar(side)} alt="" />
      </div>
      <div className="preview-card__main">
        <div className="preview-card__header">
          <b>{profile?.name || live?.name}</b>
          <span className="preview-card__team">{team?.name ?? live?.team.name}</span>
          <span>This match</span>
        </div>
        <div className="preview-card__stats">
          {stats ? statTiles(stats).map((tile) => <Stat key={tile.label} {...tile} />) : <span>Stats appear once the match is live</span>}
        </div>
      </div>
    </div>
  );
}

const startTime = (value: string | null) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : null;
};

function MatchCard() {
  const match = usePreviewMatch();
  const teams = useHud((s) => s.teams);
  const left = teams.find((t) => t.id === match?.left.id);
  const right = teams.find((t) => t.id === match?.right.id);
  if (!match || !left || !right) return null;
  const time = startTime(match.startTime);
  const team = (t: TeamProfile) => (
    <div className="match-card__team">
      <LogoPlate team={{ logo: uploadUrl(t.logo) as never }} size={120} />
      <b className={cx(t.name.length > 14 && 'is-long')}>{t.name}</b>
    </div>
  );
  return (
    <div className="match-card">
      <div className="match-card__time">
        <span>Up next</span>
        {time && <b>{time}</b>}
        <span>Best of {match.matchType.slice(-1)}</span>
      </div>
      <div className="match-card__teams">
        {team(left)}
        <span>vs</span>
        {team(right)}
      </div>
    </div>
  );
}

/** Cards above the observed player, switched on in the control panel. */
export function CenterCards({ game }: { game: CSGO }) {
  return (
    <div className="center-cards">
      <PlayerCard game={game} />
      <MatchCard />
      <TriviaCard />
    </div>
  );
}
