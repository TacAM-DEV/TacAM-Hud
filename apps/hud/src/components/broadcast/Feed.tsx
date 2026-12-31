import type { KillFeedEntry } from '@tacam/shared';
import { focusedPlayer, useHud } from '../../state/store';
import { Headshot, Suicide, WeaponIcon } from '../../lib/assets';

function Kill({ kill, own }: { kill: KillFeedEntry; own: boolean }) {
  const killer = kill.killer?.steamid === kill.victim.steamid ? null : kill.killer;
  return (
    <div className={`feed__kill ${own ? 'is-own' : ''}`}>
      {killer && (
        <span className="feed__name" data-side={killer.side}>
          {killer.name}
        </span>
      )}
      {killer && kill.assister && (
        <span className="feed__assist">
          + <span data-side={kill.assister.side}>{kill.assister.name}</span>
        </span>
      )}
      {killer ? <WeaponIcon weapon={kill.weapon} /> : <Suicide className="icon" />}
      {kill.headshot && <Headshot className="feed__headshot" />}
      <span className="feed__name" data-side={kill.victim.side}>
        {kill.victim.name}
      </span>
    </div>
  );
}

/** Kill feed; kills of the observed player are outlined. Entries fade out via CSS. */
export function Feed() {
  const kills = useHud((s) => s.killfeed);
  const observed = useHud((s) => focusedPlayer(s)?.steamid);
  return (
    <div className="feed">
      {kills.slice(-6).map((kill) => (
        <Kill key={kill.id} kill={kill} own={!!observed && kill.killer?.steamid === observed} />
      ))}
    </div>
  );
}
