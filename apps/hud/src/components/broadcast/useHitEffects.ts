import { useEffect, useRef, useState } from 'react';
import type { Player } from 'csgogsi';

const TRAIL_DELAY = 720;
const TAG_TIME = 1800;

/**
 * Calm reactions to damage and kills: the lost health stays visible for a moment
 * (`trail`), hits in quick succession add up to one number (`damage`), `deaths`
 * and `kills` count up so a CSS animation can be restarted via the React key.
 */
export function useHitEffects(player: Player) {
  const health = player.state.health;
  const kills = player.stats.kills;
  const [state, setState] = useState({ trail: health, damage: 0, deaths: 0, kills: 0 });
  const last = useRef({ steamid: player.steamid, health, kills });
  const timers = useRef<{ trail?: number; tag?: number }>({});

  useEffect(() => {
    const before = last.current;
    last.current = { steamid: player.steamid, health, kills };
    const stop = () => {
      window.clearTimeout(timers.current.trail);
      window.clearTimeout(timers.current.tag);
    };
    // Another player is observed or a new round started: jump without effects.
    if (before.steamid !== player.steamid || health > before.health) {
      stop();
      setState((s) => ({ ...s, trail: health, damage: 0, kills: before.steamid !== player.steamid ? 0 : s.kills, deaths: 0 }));
      return;
    }
    if (kills > before.kills) setState((s) => ({ ...s, kills: s.kills + 1 }));
    if (health < before.health) {
      stop();
      setState((s) => ({ ...s, damage: s.damage + before.health - health, deaths: health === 0 ? s.deaths + 1 : s.deaths }));
      timers.current.trail = window.setTimeout(() => setState((s) => ({ ...s, trail: health })), TRAIL_DELAY);
      timers.current.tag = window.setTimeout(() => setState((s) => ({ ...s, damage: 0 })), TAG_TIME);
    }
  }, [player.steamid, health, kills]);
  useEffect(() => () => Object.values(timers.current).forEach((t) => window.clearTimeout(t)), []);

  return state;
}

export type HitEffects = ReturnType<typeof useHitEffects>;
