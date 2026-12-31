import { useEffect, useRef, useState } from 'react';
import type { CSGO, Player, Team } from 'csgogsi';
import { formatClock, matchPoint, roundText } from '@tacam/shared';
import { GSI, useHud } from '../../state/store';
import { useGsiEvent, type Sides } from '../../state/hooks';
import { BombIcon, Defuse } from '../../lib/assets';
import { seriesWins, useBombTimers } from '../MatchBar';
import { useWinProbability } from '../WinProbability';
import { TeamLogo } from '../TeamLogo';
import { LogoPlate, cx, type Align } from './parts';

const BOMB_TIME = 40;
const PLANT_TIME = 3;
const WIN_TIME = 5000;

const OUTCOMES: [suffix: string, text: string][] = [
  ['bomb', 'bomb exploded'],
  ['defuse', 'bomb defused'],
  ['time', 'time ran out'],
  ['elimination', 'enemies eliminated'],
];

function useRoundWin() {
  const [winner, setWinner] = useState<Team['orientation'] | null>(null);
  const timer = useRef(0);
  useGsiEvent('roundEnd', (score) => {
    setWinner(score.winner.orientation);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setWinner(null), WIN_TIME);
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return winner;
}

function TeamHalf({ team, align, won }: { team: Team; align: Align; won: boolean }) {
  const match = useHud((s) => s.match);
  const bestOf = match ? Number(match.matchType.slice(-1)) : 0;
  const needed = bestOf > 1 ? Math.floor(bestOf / 2) + 1 : 0;
  const wins = seriesWins(team, match);
  return (
    <div className={cx('top-bar__team', won && 'is-winner')} data-align={align} data-side={team.side}>
      <div className="top-bar__identity">
        {won ? <LogoPlate team={team} size={46} /> : <TeamLogo team={team} className="top-bar__logo" />}
        <div className="top-bar__labels">
          <span className={cx('top-bar__name', team.name.length > 12 && 'is-long')}>{team.name}</span>
          {needed > 0 && (
            <span className="top-bar__series">
              {Array.from({ length: needed }, (_, i) => (
                <i key={i} className={i < wins ? 'is-won' : ''} />
              ))}
            </span>
          )}
        </div>
      </div>
      <div className="top-bar__score">{team.score}</div>
    </div>
  );
}

function Clock({ game }: { game: CSGO }) {
  const bomb = useBombTimers();
  const site = game.bomb?.site;
  const rules = { regulationMR: GSI.regulationMR, overtimeMR: GSI.overtimeMR };
  if (bomb.state === 'defusing') {
    const total = bomb.player?.state.defusekit ? 5 : 10;
    return (
      <div className="top-bar__clock" data-state="defusing">
        <div className="top-bar__time">
          <Defuse />
          {formatClock(bomb.defuseTime)}
        </div>
        <div className="top-bar__caption">{bomb.player ? `${bomb.player.name} defusing` : 'Defusing'}</div>
        <div className="top-bar__progress" style={{ width: `${(bomb.defuseTime / total) * 100}%` }} />
      </div>
    );
  }
  if (bomb.state === 'planted') {
    return (
      <div className="top-bar__clock" data-state="planted">
        <div className="top-bar__time">
          <BombIcon />
          {formatClock(bomb.bombTime)}
        </div>
        <div className="top-bar__caption">{site ? `Bomb on ${site}` : 'Bomb planted'}</div>
        <div className="top-bar__progress" style={{ width: `${(bomb.bombTime / BOMB_TIME) * 100}%` }} />
      </div>
    );
  }
  const planting = bomb.state === 'planting';
  return (
    <div className="top-bar__clock" data-state={planting ? 'planting' : undefined}>
      <div className="top-bar__time">{formatClock(game.phase_countdowns.phase_ends_in)}</div>
      <div className="top-bar__caption">{planting ? `${bomb.player?.name ?? 'T'} planting` : roundText(game.map.round, rules)}</div>
      {planting && <div className="top-bar__progress" style={{ width: `${(1 - bomb.plantTime / PLANT_TIME) * 100}%` }} />}
    </div>
  );
}

const alive = (players: Player[]) => players.filter((p) => p.state.health > 0).length;

/** One line under the clock: the most important message of the moment. */
function Notice({ game, sides, winner }: { game: CSGO; sides: Sides; winner: Team | null }) {
  const { phase } = game.phase_countdowns;
  if (winner) {
    // CS2 has already counted the finished round here; without its entry there is no reason to show yet.
    const outcome = game.map.rounds.find((r) => r.round === game.map.round)?.outcome ?? '';
    const reason = OUTCOMES.find(([suffix]) => outcome.endsWith(suffix))?.[1];
    return (
      <div className="top-bar__notice" data-side={winner.side}>
        {winner.name} wins{reason && outcome.startsWith(winner.side.toLowerCase()) ? `, ${reason}` : ''}
      </div>
    );
  }
  if (phase === 'timeout_ct' || phase === 'timeout_t') {
    const team = phase === 'timeout_t' ? game.map.team_t : game.map.team_ct;
    return (
      <div className="top-bar__notice">
        {team.name} timeout, {team.timeouts_remaining} left
      </div>
    );
  }
  if (phase === 'paused') return <div className="top-bar__notice">Match paused</div>;
  if (phase === 'warmup') return <div className="top-bar__notice">Warmup</div>;
  if (phase === 'freezetime') {
    const point = matchPoint(sides.left.score, sides.right.score, { regulationMR: GSI.regulationMR, overtimeMR: GSI.overtimeMR });
    if (!point) return <div className="top-bar__notice">Freezetime</div>;
    return (
      <div className="top-bar__notice" data-side={sides[point].side}>
        Match point {sides[point].name}
      </div>
    );
  }
  const [left, right] = [alive(sides.leftPlayers), alive(sides.rightPlayers)];
  const clutch = Math.min(left, right) === 1 && Math.max(left, right) > 1;
  return (
    <div className="top-bar__alive">
      <b data-side={sides.left.side}>{left}</b>
      <span>vs</span>
      <b data-side={sides.right.side}>{right}</b>
      {clutch && <em>clutch</em>}
    </div>
  );
}

function WinChance({ game, sides }: { game: CSGO; sides: Sides }) {
  const left = Math.round(useWinProbability(game, sides) * 100);
  if (game.round?.phase !== 'live') return null;
  return (
    <div className="win-chance">
      <div className="win-chance__bar">
        <div data-side={sides.left.side} style={{ width: `${left}%` }} />
        <div data-side={sides.right.side} />
      </div>
      <div className="win-chance__values">
        <span>{left}% to win</span>
        <span>{100 - left}% to win</span>
      </div>
    </div>
  );
}

/** Teams, score and clock; bomb, round wins and notices appear in the same place instead of covering each other. */
export function TopBar({ game, sides }: { game: CSGO; sides: Sides }) {
  const orientation = useRoundWin();
  const prediction = useHud((s) => s.config.visibility.prediction);
  const winner = orientation ? ([sides.left, sides.right].find((t) => t.orientation === orientation) ?? null) : null;
  return (
    <div className="top-bar">
      <div className="top-bar__main">
        <TeamHalf team={sides.left} align="left" won={winner === sides.left} />
        <Clock game={game} />
        <TeamHalf team={sides.right} align="right" won={winner === sides.right} />
      </div>
      {prediction && <WinChance game={game} sides={sides} />}
      <Notice game={game} sides={sides} winner={winner} />
    </div>
  );
}
