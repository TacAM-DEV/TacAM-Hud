import { HUD_DESIGNS, type HudDesign } from '@tacam/shared';
import { useHud } from '../state/store';

/** `/hud/?design=row` pins a design, e.g. to compare two browser sources; otherwise the control panel decides. */
const pinned = HUD_DESIGNS.find((d) => d === new URLSearchParams(window.location.search).get('design'));

export function useDesign(): HudDesign {
  const configured = useHud((s) => s.config.design);
  return pinned ?? configured;
}
