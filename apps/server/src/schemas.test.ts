import { describe, expect, it } from 'vitest';
import { DEFAULT_HUD_CONFIG, DEFAULT_THEME } from '@tacam/shared';
import { hudConfigSchema, themeSchema } from './schemas.js';

describe('settings saved before the HUD designs existed', () => {
  it('stay on the classic HUD with the default colors', () => {
    const { design: _design, playerPhotos: _photos, ...oldConfig } = DEFAULT_HUD_CONFIG;
    const { broadcastColors: _colors, ...oldTheme } = DEFAULT_THEME;
    expect(hudConfigSchema.parse(oldConfig)).toMatchObject({ design: 'classic', playerPhotos: false });
    expect(themeSchema.parse(oldTheme).broadcastColors).toEqual(DEFAULT_THEME.broadcastColors);
  });

  it('rejects an unknown design', () => {
    expect(hudConfigSchema.safeParse({ ...DEFAULT_HUD_CONFIG, design: 'neon' }).success).toBe(false);
  });
});
