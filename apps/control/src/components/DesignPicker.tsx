import type { HudConfig, HudDesign } from '@tacam/shared';
import { Card, Toggle } from './ui';

type Rect = [x: number, y: number, w: number, h: number];

const TOP: Rect[] = [[28, 1, 44, 4]];
const DESIGNS: { id: HudDesign; name: string; text: string; sketch: Rect[] }[] = [
  {
    id: 'columns',
    name: 'Columns',
    text: 'Teams left and right, observed player at the bottom. Leaves the most of the game visible.',
    sketch: [...TOP, [1, 1, 16, 15], [1, 37, 16, 18], [83, 37, 16, 18], [35, 49, 30, 6]],
  },
  {
    id: 'row',
    name: 'Row',
    text: 'Teams with player photos in one row at the bottom.',
    sketch: [...TOP, [1, 1, 16, 15], [1, 47, 38, 8], [61, 47, 38, 8], [41, 48, 18, 7]],
  },
  {
    id: 'classic',
    name: 'Classic',
    text: 'The HUD TacAM started with, using the kill feed of CS2.',
    sketch: [[25, 1, 50, 5], [1, 1, 18, 18], [1, 33, 18, 22], [81, 33, 18, 22], [38, 45, 24, 10]],
  },
];

/** Choice of the HUD design; applies to every HUD browser source right away. */
export function DesignPicker({ config, save }: { config: HudConfig; save: (patch: Partial<HudConfig>) => void }) {
  return (
    <Card title="HUD design">
      <div className="design_list">
        {DESIGNS.map((d) => (
          <button key={d.id} className={`design_option ${config.design === d.id ? 'active' : ''}`} aria-pressed={config.design === d.id} onClick={() => save({ design: d.id })}>
            <svg viewBox="0 0 100 56" aria-hidden="true">
              {d.sketch.map(([x, y, w, h], i) => (
                <rect key={i} x={x} y={y} width={w} height={h} />
              ))}
            </svg>
            <b>{d.name}</b>
            <span>{d.text}</span>
          </button>
        ))}
      </div>
      {config.design === 'columns' && (
        <Toggle checked={config.playerPhotos} onChange={(playerPhotos) => save({ playerPhotos })} label="Player photos in the team columns" />
      )}
      <p className="muted small">Applies right away. The scenes (starting soon, pause, halftime …) follow the design.</p>
    </Card>
  );
}
