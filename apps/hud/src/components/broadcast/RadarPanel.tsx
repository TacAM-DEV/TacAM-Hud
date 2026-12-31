import { useEffect, useState } from 'react';
import type { CSGO } from 'csgogsi';
import { normalizeMapName, prettyMapName } from '@tacam/shared';
import { useHud } from '../../state/store';
import { useAction } from '../../state/hooks';
import { FittedRadar } from '../radar/Radar';
import { cx } from './parts';
import { mapScore } from './Freezetime';

/** Panel width at the default radar size (366, the classic HUD's scale). */
const WIDTH = 312;
const DEFAULT_SIZE = 366;

/** Maps of the series above the radar, with the score of the played ones. */
function MapTabs({ game }: { game: CSGO }) {
  const match = useHud((s) => s.match);
  const current = normalizeMapName(game.map.name);
  const picks = (match?.vetos ?? []).filter((v) => v.type !== 'ban' && v.mapName);
  const shown = picks.length > 3 ? picks.filter((v) => v.mapName === current) : picks;
  if (!shown.length) return null;
  return (
    <div className="radar-panel__maps">
      {shown.map((veto) => {
        const live = veto.mapName === current;
        return (
          <span key={veto.mapName} className={cx(live && 'is-current', veto.mapEnd && 'is-played')}>
            {prettyMapName(veto.mapName)} {!live && veto.mapEnd && mapScore(veto.score)}
          </span>
        );
      })}
    </div>
  );
}

export function RadarPanel({ game }: { game: CSGO }) {
  const config = useHud((s) => s.config.radar);
  const visible = useHud((s) => s.config.visibility.radar);
  const [size, setSize] = useState(config.size);
  const [enlarged, setEnlarged] = useState(config.enlarged);
  useEffect(() => setSize(config.size), [config.size]);
  useEffect(() => setEnlarged(config.enlarged), [config.enlarged]);
  useAction('radarBigger', () => setSize((s) => s + 10));
  useAction('radarSmaller', () => setSize((s) => Math.max(150, s - 10)));
  useAction('toggleRadarView', () => setEnlarged((e) => !e));

  const scale = size / DEFAULT_SIZE;
  if (enlarged) {
    return (
      <div className={cx('radar-panel is-enlarged', !visible && 'is-hidden')}>
        <FittedRadar game={game} width={812} height={718} marker={40} />
      </div>
    );
  }
  return (
    <div className={cx('radar-panel', !visible && 'is-hidden')} style={{ width: WIDTH * scale }}>
      <MapTabs game={game} />
      <div className="radar-panel__map">
        <FittedRadar game={game} width={(WIDTH - 20) * scale} height={298 * scale} marker={18 * scale} />
      </div>
    </div>
  );
}
