import type { HudConfig } from '@tacam/shared';
import { api, useLive } from '../api';
import { useRun } from './ui';

/** The live HUD config with a save function for single fields. */
export function useConfigEditor() {
  const run = useRun();
  const config = useLive((s) => s.config);
  const save = (patch: Partial<HudConfig>) => config && run(() => api.hud.saveConfig({ ...config, ...patch }));
  return { config, save };
}
