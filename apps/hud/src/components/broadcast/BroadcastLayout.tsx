import type { HudDesign } from '@tacam/shared';
import { useHud } from '../../state/store';
import { useHudToggle, useSides } from '../../state/hooks';
import { Sponsors } from '../Sponsors';
import { cx, type Align } from './parts';
import { CenterCards, CenterOverlay } from './Overlays';
import { Feed } from './Feed';
import { InfoCard, Rounds, Series, TeamEconomy, Utility } from './Freezetime';
import { Observed } from './Observed';
import { RadarPanel } from './RadarPanel';
import { TeamPlayers } from './Players';
import { TopBar } from './TopBar';

/** In-game HUD of the designs "columns" and "row"; they differ only in how the teams are placed. */
export function BroadcastLayout({ design }: { design: Exclude<HudDesign, 'classic'> }) {
  const game = useHud((s) => s.game);
  const visibility = useHud((s) => s.config.visibility);
  const match = useHud((s) => s.match);
  const rounds = useHud((s) => s.stats.rounds);
  const sides = useSides();
  const hidden = useHudToggle();
  if (!game || !sides) return null;
  const freezetime = game.round?.phase === 'freezetime' || game.phase_countdowns.phase === 'freezetime';

  const team = (align: Align) => {
    const [side, players] = align === 'left' ? [sides.left, sides.leftPlayers] : [sides.right, sides.rightPlayers];
    return (
      <div className="team-side" data-align={align} data-side={side.side}>
        <InfoCard align={align} />
        <div className="team-side__facts">
          {freezetime && visibility.economy && <TeamEconomy team={side} players={players} />}
          {(design === 'columns' || (freezetime && visibility.economy)) && <Utility team={side} players={players} />}
        </div>
        <TeamPlayers team={side} players={players} align={align} design={design} />
      </div>
    );
  };

  return (
    <div className={cx('broadcast', (!visibility.hud || hidden) && 'is-hidden')} data-design={design}>
      <RadarPanel game={game} />
      <TopBar game={game} sides={sides} />
      <Sponsors />
      {freezetime && visibility.roundHistory && <Rounds rounds={rounds} sides={sides} currentRound={game.map.round + 1} />}
      {freezetime && match ? <Series match={match} game={game} sides={sides} /> : <Feed />}
      {team('left')}
      {team('right')}
      <CenterCards game={game} />
      <Observed />
      <CenterOverlay game={game} sides={sides} />
    </div>
  );
}
