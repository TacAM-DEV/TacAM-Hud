import { useEffect, useState } from 'react';
import { DEFAULT_OBSERVER, type ObserverSettings, type ObserverStatus } from '@tacam/shared';
import { api, useLive, type CameraStatus } from '../api';
import { Card, Field, Toggle, useRun } from './ui';

const BONUS: [keyof ObserverSettings['bonus'], string][] = [
  ['awp', 'AWP in hand'],
  ['scout', 'Scout in hand'],
  ['ak47', 'AK-47 in hand'],
  ['damage', 'Dealt damage'],
  ['upset', 'Won a duel off camera'],
  ['sniperKill', 'Sniper kill'],
];

/** Number that is saved when the field is left, so half-typed values never reach the server. */
function NumberField({ label, value, min, max, onSave }: { label: string; value: number; min: number; max: number; onSave: (value: number) => Promise<unknown> }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = async () => {
    const next = Math.min(max, Math.max(min, Number(text)));
    if (!text.trim() || !Number.isFinite(next)) return setText(String(value));
    setText(String(next));
    // Refused by the server (toast): show what is still in effect.
    if (next !== value && !(await onSave(next))) setText(String(value));
  };
  return (
    <Field label={label}>
      <input type="number" min={min} max={max} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />
    </Field>
  );
}

function useStateText(status: ObserverStatus) {
  const summary = useLive((s) => s.summary);
  switch (status.state) {
    case 'off':
      return 'Off – the camera is yours.';
    case 'waiting':
      return 'Waiting for a running game or demo.';
    case 'flight':
      return 'Playing a camera path.';
    case 'paused':
      return status.resumesIn === null ? 'Paused – your camera stays until you go back to the game view or a player.' : `Paused, you moved the camera. Takes over again in ${status.resumesIn} s.`;
    case 'error':
      return status.error ?? 'No connection to CS2.';
    case 'active':
      return `Following ${summary?.players.find((p) => p.steamid === status.target)?.name ?? 'the action'}.`;
  }
}

/** Auto observer: switch, state and rules (apps/server/src/observer). */
export function ObserverPanel({ status: { observer }, reload }: { status: CameraStatus; reload: () => void }) {
  const run = useRun();
  const { settings, status } = observer;
  const text = useStateText(status);
  const save = async (patch: Parameters<typeof api.camera.observer>[0]) => {
    const saved = await run(() => api.camera.observer(patch));
    reload();
    return saved;
  };
  return (
    <>
      <Card title="Auto observer" actions={<Toggle checked={settings.enabled} onChange={(enabled) => save({ enabled })} label={settings.enabled ? 'On' : 'Off'} />}>
        <p className="muted small">
          TacAM picks the player and moves the CS2 camera: duels, kills, damage, plant and defuse. Needs the CS2 console (Integrations). Moving the camera
          yourself – here, with a shortcut or in CS2 – pauses it.
        </p>
        <div className="row wrap">
          <span className={`status_pill ${status.state === 'active' || status.state === 'flight' ? 'ok' : status.state === 'error' ? 'off' : ''}`}>{text}</span>
          {(status.state === 'paused' || status.state === 'error') && (
            <button className="button small" onClick={() => run(api.camera.resumeObserver).then(reload)}>
              Take over now
            </button>
          )}
        </div>
      </Card>
      <Card title="Auto observer: rules">
        <div className="row wrap">
          <Field label="Picks players by">
            <select value={settings.mode} onChange={(e) => save({ mode: e.target.value as ObserverSettings['mode'] })}>
              <option value="action">Action (duels, kills, damage)</option>
              <option value="prediction">Kill prediction (experimental)</option>
            </select>
          </Field>
          {settings.mode === 'action' && (
            <NumberField label="Shortest time on a player (s)" value={settings.minSeconds} min={1} max={30} onSave={(minSeconds) => save({ minSeconds })} />
          )}
          <NumberField label="Longest time on a player (s)" value={settings.maxSeconds} min={5} max={120} onSave={(maxSeconds) => save({ maxSeconds })} />
          <NumberField label="Take over again after (s)" value={settings.resumeAfter} min={3} max={300} onSave={(resumeAfter) => save({ resumeAfter })} />
        </div>
        <Toggle checked={settings.xray} onChange={(xray) => save({ xray })} label="Control X-ray: on with the players, off during camera paths" />
        <Toggle checked={settings.flightsInFreezetime} onChange={(flightsInFreezetime) => save({ flightsInFreezetime })} label="Play saved camera paths in freezetime" />
        <Toggle checked={settings.flightsInTimeouts} onChange={(flightsInTimeouts) => save({ flightsInTimeouts })} label="Play saved camera paths in timeouts and pauses" />
        <p className="muted small">Camera paths come from the tab “Views &amp; paths”, one after the other, and only when they end before the round goes live. They need HLAE.</p>
      </Card>
      {settings.mode === 'action' && (
        <Card
          title="Auto observer: preferences"
          actions={
            <button className="button small ghost" onClick={() => save({ bonus: DEFAULT_OBSERVER.bonus })}>
              Reset
            </button>
          }
        >
          <p className="muted small">Extra points that draw the camera to a player. For comparison: two opponents close to each other give 150 points.</p>
          <div className="row wrap">
            {BONUS.map(([key, label]) => (
              <NumberField key={key} label={label} value={settings.bonus[key]} min={0} max={500} onSave={(value) => save({ bonus: { [key]: value } })} />
            ))}
          </div>
        </Card>
      )}
    </>
  );
}
