import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { prettyMapName, roundText, type Match, type Side } from '@tacam/shared';
import { GSI, useHud } from '../../state/store';
import { useSides } from '../../state/hooks';
import { LogoPlate, cx } from '../../components/broadcast/parts';
import { StatsTable } from '../../components/broadcast/StatsTable';
import { uploadUrl } from '../../components/broadcast/Overlays';
import { mapScore } from '../../components/broadcast/Freezetime';
import { Sponsors } from '../../components/Sponsors';
import { useSceneTeams, type SceneTeam } from '../Scenes';

export type ColoredTeam = Omit<SceneTeam, 'side'> & { side: Side };

/** First map that is not played yet, null once all are done. */
export const nextMap = (match: Match | null) => match?.vetos.find((v) => v.type !== 'ban' && v.mapName && !v.mapEnd) ?? null;

const opposite = (side: Side): Side => (side === 'CT' ? 'T' : 'CT');

/** Both teams with a color: their side in the game, before it the one from the veto. */
export function useColoredTeams(): { left: ColoredTeam; right: ColoredTeam } {
  const { left, right } = useSceneTeams();
  const map = nextMap(useHud((s) => s.match));
  let side: Side = left.side ?? 'T';
  if (!left.side && map && map.side !== 'NO') side = map.teamId === left.id ? opposite(map.side) : map.side;
  return { left: { ...left, side }, right: { ...right, side: opposite(side) } };
}

export const bestOf = (match: Match | null) => (match ? `Best of ${match.matchType.slice(-1)}` : null);

export const Plate = ({ team, size }: { team: { logo: string | null; side?: Side }; size: number }) => <LogoPlate team={team as never} size={size} />;

/** One line of text, made smaller until it fits into the space it gets. */
export function FitText({ text, className }: { text: string; className: string }) {
  const element = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    let active = true;
    const fit = () => {
      const el = element.current;
      if (!el || !active) return;
      el.style.fontSize = '';
      if (el.scrollWidth > el.clientWidth) el.style.fontSize = `${Math.floor((parseFloat(getComputedStyle(el).fontSize) * el.clientWidth) / el.scrollWidth) - 1}px`;
    };
    fit();
    // The fallback font has other widths.
    void document.fonts.ready.then(fit);
    return () => {
      active = false;
    };
  }, [text, className]);
  return (
    <span ref={element} className={`scene-name ${className}`}>
      {text}
    </span>
  );
}

export const TeamName = ({ team, className }: { team: { name: string }; className: string }) => <FitText text={team.name} className={className} />;

/** Both teams side by side in their colors, with the score. */
export function ScoreBand({ height }: { height: number }) {
  const { left, right } = useColoredTeams();
  return (
    <div className="score-band" style={{ height }}>
      {[left, right].map((team, i) => (
        <div key={i} className="score-band__team" data-side={team.side}>
          <Plate team={team} size={160} />
          <TeamName team={team} className="score-band__name" />
          {team.score !== null && <b className="score-band__score">{team.score}</b>}
        </div>
      ))}
    </div>
  );
}

export function BothTables({ layout }: { layout: 'wide' | 'stacked' }) {
  const sides = useSides();
  const stats = useHud((s) => s.stats.players);
  if (!sides) return null;
  return (
    <div className={`scene-tables scene-tables--${layout}`}>
      <StatsTable team={sides.left} players={sides.leftPlayers} stats={stats} />
      <StatsTable team={sides.right} players={sides.rightPlayers} stats={stats} />
    </div>
  );
}

/** Maps of the series as boxes; `highlight` is the text on the current one. */
export function SeriesLine({ highlight }: { highlight?: string }) {
  const match = useHud((s) => s.match);
  const teams = useHud((s) => s.teams);
  const name = (id: string | null) => teams.find((t) => t.id === id)?.name ?? '';
  const maps = (match?.vetos ?? []).filter((v) => v.type !== 'ban' && v.mapName);
  const next = nextMap(match);
  if (!maps.length) return null;
  return (
    <div className="series-line">
      {maps.map((veto) => {
        const current = !!highlight && veto === next;
        let text = veto.type === 'decider' ? 'Decider' : name(veto.teamId) && `${name(veto.teamId)} pick`;
        if (veto.mapEnd) text = `${name(veto.winner)} ${mapScore(veto.score)}`;
        else if (current) text = highlight;
        return (
          <div key={veto.mapName} className={cx(current && 'is-current')}>
            <b>{prettyMapName(veto.mapName)}</b>
            <span>{text}</span>
          </div>
        );
      })}
    </div>
  );
}

/** "Mirage, round 14 / 24" of the running game. */
export function useMapText() {
  const game = useHud((s) => s.game);
  if (!game) return null;
  return `${prettyMapName(game.map.name)}, ${roundText(game.map.round, { regulationMR: GSI.regulationMR, overtimeMR: GSI.overtimeMR }).replace(/^Round/, 'round')}`;
}

/** Tournament name, sponsors and brand logo along the bottom. */
export function Footer() {
  const { tournamentName, tournamentLogo } = useHud((s) => s.theme);
  return (
    <div className="scene-footer">
      {tournamentLogo && <img src={uploadUrl(tournamentLogo)!} alt="" />}
      <span>{tournamentName}</span>
      <Sponsors />
    </div>
  );
}

export const FullScene = ({ name, children }: { name: string; children: ReactNode }) => <div className={`full-scene full-scene--${name}`}>{children}</div>;
