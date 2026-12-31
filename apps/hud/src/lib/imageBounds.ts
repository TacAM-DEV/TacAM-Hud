import { useEffect, useState } from 'react';

export interface Bounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

const cache = new Map<string, Bounds>();
const SAMPLE = 256;

/** Visible (non-transparent) part of a square image as fractions of its size. */
function measure(image: HTMLImageElement, maxY: number): Bounds {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SAMPLE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, SAMPLE, SAMPLE);
  const { data } = ctx.getImageData(0, 0, SAMPLE, SAMPLE);
  let [x0, y0, x1, y1] = [SAMPLE, SAMPLE, 0, 0];
  for (let y = 0; y < SAMPLE * maxY; y++) {
    for (let x = 0; x < SAMPLE; x++) {
      if (data[(y * SAMPLE + x) * 4 + 3] < 40) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x + 1);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y + 1);
    }
  }
  if (x1 <= x0 || y1 <= y0) return { left: 0, top: 0, width: 1, height: 1 };
  return { left: x0 / SAMPLE, top: y0 / SAMPLE, width: (x1 - x0) / SAMPLE, height: (y1 - y0) / SAMPLE };
}

/**
 * Bounds of the drawn map in a radar image, so it can fill its panel whatever the padding. Null while loading.
 * `maxY` (0–1) ignores everything below, e.g. the lower floor.
 */
export function useImageBounds(url: string | null, maxY = 1): Bounds | null {
  const [, loaded] = useState(0);
  const key = `${url}|${maxY}`;
  useEffect(() => {
    if (!url || cache.has(key)) return;
    let active = true;
    const image = new Image();
    image.onload = () => {
      cache.set(key, measure(image, maxY));
      if (active) loaded((n) => n + 1);
    };
    image.src = url;
    return () => {
      active = false;
    };
  }, [url, key, maxY]);
  return url ? (cache.get(key) ?? null) : null;
}
