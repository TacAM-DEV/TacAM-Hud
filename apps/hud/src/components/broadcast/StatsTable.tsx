import type { Player, Team } from 'csgogsi';
import type { PlayerMatchStats } from '@tacam/shared';
import { LogoPlate, cx } from './parts';

export const ratingClass = (rating: number) => cx(rating >= 1.1 && 'is-good', rating > 0 && rating < 0.85 && 'is-bad');

/** Players of a team with their match stats, used by the overlay and the scenes. */
export function StatsTable({ team, players, stats }: { team: Team; players: Player[]; stats: PlayerMatchStats[] }) {
  const rows = players.map((p) => ({ player: p, stats: stats.find((s) => s.steamid === p.steamid) })).sort((a, b) => (b.stats?.rating ?? 0) - (a.stats?.rating ?? 0));
  return (
    <table className="stat-table" data-side={team.side}>
      <thead>
        <tr>
          <th>
            <span className="stat-table__team">
              <LogoPlate team={team} size={36} />
              <span>{team.name}</span>
            </span>
          </th>
          <th>K</th>
          <th>D</th>
          <th>A</th>
          <th>ADR</th>
          <th>KAST</th>
          <th>Rating</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ player, stats: s }) => (
          <tr key={player.steamid}>
            <td>{player.name}</td>
            <td>{player.stats.kills}</td>
            <td>{player.stats.deaths}</td>
            <td>{player.stats.assists}</td>
            <td>{s?.adr ?? 0}</td>
            <td>{s?.kast ?? 0}%</td>
            <td className={ratingClass(s?.rating ?? 0)}>{(s?.rating ?? 0).toFixed(2)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
