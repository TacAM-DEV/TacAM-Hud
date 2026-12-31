import mirage from '../../assets/radar/mirage.png';
import cache from '../../assets/radar/cache.png';
import dust2 from '../../assets/radar/dust2.png';
import inferno from '../../assets/radar/inferno.png';
import train from '../../assets/radar/train.png';
import overpass from '../../assets/radar/overpass.png';
import nuke from '../../assets/radar/nuke.png';
import vertigo from '../../assets/radar/vertigo.png';
import ancient from '../../assets/radar/ancient.png';
import anubis from '../../assets/radar/anubis.png';
import { RADAR_CALIBRATION, SETPOS_CALIBRATION, radarStyleFor, type RadarLayer, type RadarStyle } from '@tacam/shared';

/** Maps game units to pixels on the 1024×1024 radar image. */
export interface RadarTransform {
  origin: { x: number; y: number };
  pxPerUX: number;
  pxPerUY: number;
  originHeight?: number;
}

export interface SingleLayerMap {
  config: RadarTransform;
  file: string;
}

export interface MultiLayerMap {
  configs: { id: string; config: RadarTransform; isVisible: (height: number) => boolean }[];
  file: string;
}

/**
 * First non-transparent pixel column and row of each radar image (of 1024). Used
 * to place the visible map below the map strip and inside the screen regardless
 * of the image padding.
 */
const CONTENT: Record<string, [left: number, top: number]> = {
  de_ancient: [123, 72],
  de_anubis: [146, 26],
  de_cache: [30, 175],
  de_dust2: [55, 21],
  de_inferno: [62, 53],
  de_mirage: [109, 159],
  de_nuke: [39, 29],
  de_overpass: [161, 13],
  de_train: [68, 129],
  de_vertigo: [251, 34],
};

/** Same for the setpos.gg images, printed by tools/radar/setpos.py. */
const SETPOS_CONTENT: Record<string, [left: number, top: number]> = {
  de_mirage: [109, 159],
  de_dust2: [56, 21],
  de_anubis: [148, 24],
  de_inferno: [67, 67],
  de_ancient: [125, 73],
  de_nuke: [43, 6],
  de_cache: [26, 164],
  de_cbble: [30, 0],
  de_overpass: [162, 16],
  de_train: [25, 67],
  cs_office: [9, 138],
  cs_italy: [240, 0],
  de_vertigo: [255, 6],
};

export type RadarMap = SingleLayerMap | MultiLayerMap;

const FILES: Record<string, string> = {
  de_mirage: mirage,
  de_cache: cache,
  de_dust2: dust2,
  de_inferno: inferno,
  de_train: train,
  de_overpass: overpass,
  de_nuke: nuke,
  de_vertigo: vertigo,
  de_ancient: ancient,
  de_anubis: anubis,
};

const transform = (l: RadarLayer): RadarTransform => ({ origin: { x: l.originX, y: l.originY }, pxPerUX: l.pxPerUX, pxPerUY: l.pxPerUY });

const setposFiles = import.meta.glob<string>('../../assets/radar-setpos/*.png', { import: 'default', eager: true });
const SETPOS_FILES = Object.fromEntries(
  Object.keys(SETPOS_CALIBRATION).map((name) => [name, setposFiles[`../../assets/radar-setpos/setpos-${name.replace(/^(de|cs)_/, '')}.png`]])
);

/** Radar maps built from the shared calibration (packages/shared/src/radar.ts). */
const build = (calibration: Record<string, RadarLayer[]>, files: Record<string, string>): Record<string, RadarMap> =>
  Object.fromEntries(
    Object.entries(calibration).map(([name, layers]) => [
      name,
      layers.length === 1
        ? { config: transform(layers[0]), file: files[name] }
        : {
            file: files[name],
            configs: layers.map((l) => ({
              id: l.id,
              config: transform(l),
              isVisible: (h: number) => (l.minHeight === undefined || h >= l.minHeight) && (l.maxHeight === undefined || h < l.maxHeight),
            })),
          },
    ])
  );

const STYLES: Record<RadarStyle, { maps: Record<string, RadarMap>; content: Record<string, [left: number, top: number]> }> = {
  tacam: { maps: build(RADAR_CALIBRATION, FILES), content: CONTENT },
  setpos: { maps: build(SETPOS_CALIBRATION, SETPOS_FILES), content: SETPOS_CONTENT },
};

/** Radar of a map in the chosen style, null for unknown maps. */
export function radarFor(mapName: string, style: RadarStyle): { map: RadarMap; content: [left: number, top: number] } | null {
  const { maps, content } = STYLES[radarStyleFor(mapName, style)];
  return maps[mapName] ? { map: maps[mapName], content: content[mapName] ?? [0, 0] } : null;
}
