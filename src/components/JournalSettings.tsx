import { useEffect, useState } from 'react';
import { allQuestions } from '../lib/night';
import { cryptoReady } from '../lib/crypto';
import { askPhone, phoneSecurity, useLock } from '../lib/lock';
import { uid } from '../lib/logic';
import { NIGHT_TIME, isNative } from '../lib/native';
import { useStore } from '../store';
import { useUI } from '../ui-store';
import { NewPin, PinPad, checkPin } from './Lock';
import { Button, Card, Overline, Sheet, Toggle, cx } from './ui';

export function JournalSettings() {
  const { settings, updateSettings } = useStore();
  const { config, setBiometric, remove } = useLock();
  const say = useUI((s) => s.say);
  const [flow, setFlow] = useState<null | { check?: 'remove' | 'change'; fresh?: boolean }>(null);
  const [finger, setFinger] = useState(false);
  const [showQ, setShowQ] = useState(false);
  const [own, setOwn] = useState('');
  useEffect(() => {
    void phoneSecurity().then((p) => setFinger(p.biometric));
  }, []);
  const row = 'flex min-h-13 items-center justify-between gap-3 border-t border-slate-100 first:border-0 text-[15px]';
  const off = settings.nightOff ?? [];
  const questions = allQuestions(settings);

  return (
    <>
      <Overline>Journal and bedtime</Overline>
      <Card className="flex flex-col px-4">
        <div className={row}>
          <span>Lock the journal with a PIN</span>
          <Toggle
            on={!!config}
            label="Lock the journal with a PIN"
            onChange={(v) => {
              if (v && !cryptoReady()) return say('The lock needs a secure (https) address.');
              setFlow(v ? { fresh: true } : { check: 'remove' });
            }}
          />
        </div>
        {config && (
          <button className={cx(row, 'text-left')} onClick={() => setFlow({ check: 'change' })}>
            Change PIN
          </button>
        )}
        {config && finger && (
          <div className={row}>
            <span>Open with fingerprint</span>
            <Toggle on={config.biometric} label="Open with fingerprint" onChange={async (v) => ((v ? await askPhone('Turn on fingerprint for your journal') : true) ? void setBiometric(v) : undefined)} />
          </div>
        )}
        <div className={row}>
          <span>Clear your mind reminder</span>
          <span className="flex items-center gap-2">
            {settings.nightReminder && (
              <input type="time" aria-label="Clear your mind time" value={settings.nightTime ?? NIGHT_TIME} onChange={(e) => e.target.value && updateSettings({ nightTime: e.target.value })} className="h-10 rounded-lg border border-line bg-white px-2 text-sm" />
            )}
            <Toggle on={!!settings.nightReminder} label="Clear your mind reminder" onChange={(v) => updateSettings({ nightReminder: v })} />
          </span>
        </div>
        <button className={cx(row, 'text-left')} aria-expanded={showQ} onClick={() => setShowQ(!showQ)}>
          <span>Bedtime questions</span>
          <span className="text-[13px] font-semibold text-brand">{showQ ? 'Hide' : `${questions.filter((q) => !off.includes(q.id)).length} on`}</span>
        </button>
        {showQ && (
          <div className="flex flex-col border-t border-slate-100 pb-3">
            {questions.map((q) => {
              const mine = settings.nightCustom?.some((c) => c.id === q.id);
              return (
                <div key={q.id} className="flex min-h-13 items-center justify-between gap-3 border-t border-slate-100 py-2 text-sm first:border-0">
                  <span className="min-w-0 break-words">{q.title}</span>
                  <span className="flex flex-none items-center gap-3">
                    {mine && (
                      <button className="min-h-11 text-[13px] font-semibold text-rose-700" onClick={() => updateSettings({ nightCustom: settings.nightCustom!.filter((c) => c.id !== q.id) })}>
                        Remove
                      </button>
                    )}
                    <Toggle on={!off.includes(q.id)} label={q.title} onChange={(v) => updateSettings({ nightOff: v ? off.filter((x) => x !== q.id) : [...off, q.id] })} />
                  </span>
                </div>
              );
            })}
            <form
              className="flex gap-2 pt-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!own.trim()) return;
                void updateSettings({ nightCustom: [...(settings.nightCustom ?? []), { id: `own-${uid()}`, text: own.trim() }] });
                setOwn('');
              }}
            >
              <input value={own} onChange={(e) => setOwn(e.target.value)} maxLength={120} aria-label="Your own question" placeholder="Your own question" className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand" />
              <Button type="submit" variant="secondary" disabled={!own.trim()}>
                Add
              </Button>
            </form>
          </div>
        )}
      </Card>
      <p className="-mt-2 text-xs leading-5 text-muted">
        The lock keeps other people who use this {isNative() ? 'phone' : 'browser'} out of your journal. It locks again one minute after you leave the app. The bedtime reminder is silent
        {settings.nightReminder && !settings.notifications ? ', and needs Notifications turned on above' : ''}.
      </p>
      <Sheet open={!!flow} onClose={() => setFlow(null)} title="Journal lock">
        {flow?.fresh && (
          <NewPin
            onDone={() => {
              setFlow(null);
              say('Journal lock is on');
            }}
          />
        )}
        {flow?.check && (
          <PinPad
            title="Enter your current PIN"
            onPin={async (p) => {
              const m = await checkPin(p);
              if (m) return m;
              if (flow.check === 'change') return setFlow({ fresh: true });
              await remove();
              setFlow(null);
              say('Journal lock is off');
            }}
          />
        )}
      </Sheet>
    </>
  );
}
