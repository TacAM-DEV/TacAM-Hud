import { useHud } from '../../state/store';
import { useImageBounds } from '../../lib/imageBounds';
import { radarFor } from '../radar/maps';

/** Where the lower floor starts in our own radar images (y as a fraction); posters only show the upper one. */
const UPPER_FLOOR: Record<string, number> = { de_nuke: 0.534, de_vertigo: 0.577 };

/** Radar image of a map without players, as large as fits into the box. */
export function Minimap({ map, width, height }: { map: string; width: number; height: number }) {
  const style = useHud((s) => s.config.radar.style);
  const maxY = UPPER_FLOOR[map] ?? 1;
  // Maps with two floors always use our own image, the cut is only known there.
  const url = radarFor(map, maxY < 1 ? 'tacam' : style)?.map.file ?? null;
  const bounds = useImageBounds(url, maxY);
  if (!url || !bounds) return null;
  const size = Math.min(width / bounds.width, height / bounds.height);
  return (
    <div
      className="minimap"
      style={{
        width: bounds.width * size,
        height: bounds.height * size,
        backgroundImage: `url(${url})`,
        backgroundSize: `${size}px ${size}px`,
        backgroundPosition: `${-bounds.left * size}px ${-bounds.top * size}px`,
      }}
    />
  );
}
