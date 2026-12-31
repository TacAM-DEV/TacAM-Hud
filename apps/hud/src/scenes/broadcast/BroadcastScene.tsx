import { didTeamWinThatRound } from 'csgogsi';
import { countryFlagEmoji, normalizeMapName, prettyMapName, type SceneId, type TeamProfile, type Veto } from '@tacam/shared';
import { GSI, useHud } from '../../state/store';
import { useSides } from '../../state/hooks';
import { defaultAvatar, mapShot } from '../../lib/assets';
import { OutcomeIcon, cx } from '../../components/broadcast/parts';
import { Minimap } from '../../components/broadcast/Minimap';
import { Stat, statTiles, uploadUrl } from '../../components/broadcast/Overlays';
import { BackgroundVideo } from '../BackgroundVideo';
import { formatStart, selectUpcoming, useMatches } from '../UpcomingMatches';
import { useCountdown, useMvp } from '../Scenes';
import { BothTables, FitText, Footer, FullScene, Plate, ScoreBand, SeriesLine, TeamName, bestOf, nextMap, useColoredTeams, useMapText } from './parts';

function Starting({ message, countdownTo }: { message: string; countdownTo: number | null }) {
  const { left, right } = useColoredTeams();
  const match = useHud((s) => s.match);
  const clock = useCountdown(countdownTo);
  return (
    <FullScene name="starting">
      <BackgroundVideo />
      <div className="starting__title">
        <h1>{message || 'Starting soon'}</h1>
        <span>{[match?.title, bestOf(match)].filter(Boolean).join(', ')}</span>
      </div>
      {clock && <div className={cx('starting__clock', clock.length > 4 && 'is-long')}>{clock}</div>}
      <SeriesLine />
      <div className="starting__teams">
        {[left, right].map((team, i) => (
          <div key={i} data-side={team.side}>
            <Plate team={team} size={240} />
            <TeamName team={team} className="starting__name" />
          </div>
        ))}
      </div>
      <Footer />
    </FullScene>
  );
}

function BeRightBack({ message }: { message: string }) {
  const { left, right } = useColoredTeams();
  const theme = useHud((s) => s.theme);
  const match = useHud((s) => s.match);
  const game = useHud((s) => s.game);
  const running = game ? normalizeMapName(game.map.name) : null;
  const map = nextMap(match)?.mapName ?? running;
  const live = map === running;
  const shot = map && mapShot(map);
  return (
    <FullScene name="brb">
      <div className="brb__picture">
        {theme.backgroundVideos.length > 0 ? <BackgroundVideo /> : shot ? <img src={shot} alt="" /> : map && <Minimap map={map} width={760} height={760} />}
      </div>
      <span className="brb__event">{[theme.tournamentName, match?.title].filter(Boolean).join(', ')}</span>
      <h1>
        We’ll be
        <br />
        right back
      </h1>
      <p>{message || (map && !live ? `${prettyMapName(map)} starts after the break.` : '')}</p>
      <div className="brb__teams">
        <Plate team={left} size={84} />
        <TeamName team={left} className="brb__name" />
        <b>{live && left.score !== null ? `${left.score} : ${right.score}` : match ? `${left.seriesWins} : ${right.seriesWins}` : 'vs'}</b>
        <TeamName team={right} className="brb__name" />
        <Plate team={right} size={84} />
      </div>
      <SeriesLine highlight={live ? 'Playing now' : 'Up next'} />
      <Footer />
    </FullScene>
  );
}

function Pause({ message, title }: { message: string; title: string }) {
  const map = useMapText();
  return (
    <FullScene name="pause">
      <div className="pause__title">
        <h1>{title}</h1>
        <span>{map}</span>
      </div>
      <ScoreBand height={210} />
      <BothTables layout="wide" />
      <p>{message}</p>
      <Footer />
    </FullScene>
  );
}

/** Rounds of the first half in the color each team is shown in. */
function HalfRounds() {
  const rounds = useHud((s) => s.stats.rounds);
  const round = useHud((s) => s.game?.map.round ?? 0) + 1;
  const sides = useSides();
  if (!sides) return null;
  return (
    <div className="half-rounds">
      {rounds
        .filter((r) => r.winner)
        .slice(-GSI.regulationMR)
        .map((r) => {
          const left = didTeamWinThatRound(sides.left, r.round, r.winner!, round, GSI.regulationMR, GSI.overtimeMR);
          return (
            <span key={r.round} data-side={left ? sides.left.side : sides.right.side}>
              <OutcomeIcon outcome={r.outcome} />
            </span>
          );
        })}
    </div>
  );
}

function Halftime({ message }: { message: string }) {
  return (
    <FullScene name="halftime">
      <ScoreBand height={300} />
      <div className="halftime__line">
        <h1>Halftime</h1>
        <HalfRounds />
      </div>
      <BothTables layout="wide" />
      <p>{message}</p>
      <Footer />
    </FullScene>
  );
}

function VetoTile({ veto, teams, side }: { veto: Veto; teams: TeamProfile[]; side?: string }) {
  const name = (id: string | null) => teams.find((t) => t.id === id)?.name ?? '';
  const match = useHud((s) => s.match);
  const banned = veto.type === 'ban';
  const shot = banned ? null : mapShot(veto.mapName);
  const opponent = match?.left.id === veto.teamId ? match?.right.id : match?.left.id;
  let text = '';
  if (veto.mapEnd) text = `${name(veto.winner)} ${Object.values(veto.score).sort((a, b) => b - a).join(':')}`;
  else if (!banned && veto.side !== 'NO' && veto.teamId) text = `${name(opponent ?? null)} starts ${veto.side}`;
  else if (veto.type === 'decider') text = 'Knife round';
  return (
    <div className={cx('veto-tile', banned && 'is-banned')} data-side={side}>
      <div className="veto-tile__type">{veto.type === 'decider' ? 'Decider' : `${name(veto.teamId)} ${veto.type}`}</div>
      <div className="veto-tile__picture">
        {shot && <img src={shot} alt="" />}
        <div className="veto-tile__name">
          <b>{prettyMapName(veto.mapName)}</b>
          <span>{text}</span>
        </div>
        <div className="veto-tile__map">
          <Minimap map={veto.mapName} width={banned ? 160 : 270} height={196} />
        </div>
      </div>
    </div>
  );
}

function VetoScene({ message }: { message: string }) {
  const { left, right } = useColoredTeams();
  const match = useHud((s) => s.match);
  const teams = useHud((s) => s.teams);
  const side = (id: string | null) => (id === null ? undefined : id === left.id ? left.side : right.side);
  return (
    <FullScene name="veto">
      <div className="veto__title">
        <h1>{message || 'Map veto'}</h1>
        <TeamName team={left} className={`veto__team is-${left.side}`} />
        <span>vs</span>
        <TeamName team={right} className={`veto__team is-${right.side}`} />
        <span>{bestOf(match)}</span>
      </div>
      <div className="veto__maps">
        {match?.vetos
          .filter((v) => v.mapName)
          .map((v) => <VetoTile key={v.mapName} veto={v} teams={teams} side={side(v.teamId)} />)}
      </div>
      <Footer />
    </FullScene>
  );
}

function Upcoming({ message }: { message: string }) {
  const matches = selectUpcoming(useMatches());
  const teams = useHud((s) => s.teams);
  const today = formatStart(new Date().toISOString()).day;
  const team = (id: string | null, size: number) => {
    const profile = teams.find((t) => t.id === id);
    return {
      name: <span className={cx('upcoming-match__name', (profile?.name.length ?? 0) > 14 && 'is-long')}>{profile?.name ?? 'TBD'}</span>,
      plate: profile?.logo ? (
        <Plate team={{ logo: uploadUrl(profile.logo) }} size={size} />
      ) : (
        <span className="initials" style={{ width: size, height: size, fontSize: size * 0.42 }}>
          {profile ? profile.name.slice(0, 2).toUpperCase() : '??'}
        </span>
      ),
    };
  };
  return (
    <FullScene name="upcoming">
      <BackgroundVideo />
      <h1>{message || 'Upcoming matches'}</h1>
      <div className="upcoming-matches">
        {!matches.length && <p>No upcoming matches scheduled</p>}
        {matches.map((m, i) => {
          const start = formatStart(m.startTime);
          const size = i ? 72 : 104;
          const [a, b] = [team(m.left.id, size), team(m.right.id, size)];
          return (
            <div key={m.id} className={cx('upcoming-match', !i && 'is-next')}>
              <div className="upcoming-match__time">
                <span>{start.day === today ? 'Today' : start.day}</span>
                <b>{start.time}</b>
              </div>
              <div className="upcoming-match__team">
                {a.name}
                {a.plate}
              </div>
              <span>vs</span>
              <div className="upcoming-match__team">
                {b.plate}
                {b.name}
              </div>
              <div className="upcoming-match__info">
                <b>{m.title}</b>
                <span>{bestOf(m)}</span>
              </div>
            </div>
          );
        })}
      </div>
      <Footer />
    </FullScene>
  );
}

function PlayerToWatch({ message }: { message: string }) {
  const steamid = useHud((s) => s.config.playerToWatch);
  const profile = useHud((s) => s.players.find((p) => p.steamid === steamid));
  const team = useHud((s) => s.teams.find((t) => t.id === profile?.teamId));
  const stats = useHud((s) => s.stats.players.find((p) => p.steamid === steamid));
  const live = useHud((s) => s.game?.players.find((p) => p.steamid === steamid));
  const { left } = useColoredTeams();
  const side = live?.team.side ?? (team && team.id === left.id ? left.side : left.side === 'CT' ? 'T' : 'CT');
  const name = profile?.name ?? live?.name;
  return (
    <FullScene name="player">
      <div className="player-scene__photo" data-side={side}>
        {team?.logo && <Plate team={{ logo: uploadUrl(team.logo) }} size={150} />}
        {name && <img src={profile?.avatar || defaultAvatar(side)} alt="" />}
      </div>
      <div className="player-scene__info" data-side={side}>
        <span className="player-scene__title">{message || 'Player to watch'}</span>
        <FitText text={name ?? 'No player selected'} className="player-scene__name" />
        <b className="player-scene__team">{team?.name ?? live?.team.name}</b>
        {profile?.realName && (
          <span className="player-scene__real-name">
            {countryFlagEmoji(profile.country)} {profile.realName}
          </span>
        )}
      </div>
      <div className="player-scene__stats">
        {stats ? (
          [...statTiles(stats), { label: 'Opening kills', value: stats.openingKills }].map((tile) => <Stat key={tile.label} {...tile} />)
        ) : (
          <p>{name && 'Stats appear once the match is live'}</p>
        )}
      </div>
      <Footer />
    </FullScene>
  );
}

function MatchEnd({ message }: { message: string }) {
  const { left, right } = useColoredTeams();
  const match = useHud((s) => s.match);
  const map = useHud((s) => s.game?.map.name);
  const best = useMvp();
  const mvp = useHud((s) => s.players.find((p) => p.steamid === best?.stat.steamid));
  const [winner, loser] = (left.score ?? 0) >= (right.score ?? 0) ? [left, right] : [right, left];
  const decided = winner.score !== null && winner.score !== loser.score;
  return (
    <FullScene name="match-end">
      <div className="match-end__title" data-side={winner.side}>
        {decided && <Plate team={winner} size={170} />}
        <FitText text={decided ? `${winner.name} wins` : 'Map over'} className="match-end__winner" />
        {winner.score !== null && (
          <div>
            <b>
              {winner.score} : {loser.score}
            </b>
            <span>
              {[map && prettyMapName(map), match && match.matchType !== 'bo1' && `series ${winner.seriesWins} : ${loser.seriesWins}`].filter(Boolean).join(', ')}
            </span>
          </div>
        )}
      </div>
      {best && (
        <div className="mvp" data-side={best.winner.side}>
          <div className="mvp__photo">
            <img src={mvp?.avatar || defaultAvatar(best.winner.side)} alt="" />
          </div>
          <div className="mvp__name">
            <FitText text={mvp?.name || best.stat.name} className="mvp__player" />
            <b>MVP</b>
          </div>
          <div className="mvp__stats">
            {statTiles(best.stat)
              .slice(0, 4)
              .map((tile) => (
                <Stat key={tile.label} {...tile} />
              ))}
          </div>
        </div>
      )}
      <BothTables layout="stacked" />
      {message && <p>{message}</p>}
      <Footer />
    </FullScene>
  );
}

/** Full-screen scenes of the designs "columns" and "row". */
export function BroadcastScene({ scene }: { scene: SceneId }) {
  const { message, countdownTo } = useHud((s) => s.scene);
  switch (scene) {
    case 'live':
      return null;
    case 'starting':
      return <Starting message={message} countdownTo={countdownTo} />;
    case 'brb':
      return <BeRightBack message={message} />;
    case 'pause':
      return <Pause title={message || 'Technical pause'} message={message ? '' : 'The match continues in a moment.'} />;
    case 'scoreboard':
      return <Pause title={message || 'Scoreboard'} message="" />;
    case 'halftime':
      return <Halftime message={message} />;
    case 'veto':
      return <VetoScene message={message} />;
    case 'upcoming':
      return <Upcoming message={message} />;
    case 'playerToWatch':
      return <PlayerToWatch message={message} />;
    case 'matchEnd':
      return <MatchEnd message={message} />;
  }
}
