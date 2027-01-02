import { useEffect, useState } from 'react';
import { allTopics } from '../lib/night';
import { cryptoReady } from '../lib/crypto';
import { askPhone, phoneSecurity, useLock } from '../lib/lock';
import { uid } from '../lib/logic';
import { NIGHT_TIME, isNative } from '../lib/native';
import { useStore } from '../store';
import { useUI } from '../ui-store';
import { NewPin, PinPad, RecoverySetup, checkPin } from './Lock';
import { Button, Card, Overline, Sheet, Toggle, cx } from './ui';

export function JournalSettings() {
  const { settings, updateSettings } = useStore();
  const { config, setBiometric, setNotes, remove } = useLock();
  const say = useUI((s) => s.say);
  const [flow, setFlow] = useState<null | { check?: 'remove' | 'notes' | 'change' | 'question' | 'code'; fresh?: boolean; recovery?: 'question' | 'code'; later?: boolean }>(null);
  const [finger, setFinger] = useState(false);
  const [showQ, setShowQ] = useState(false);
  const [own, setOwn] = useState('');
  useEffect(() => {
    void phoneSecurity().then((p) => setFinger(p.biometric));
  }, []);
  const row = 'flex min-h-13 items-center justify-between gap-3 border-t border-slate-100 first:border-0 text-[15px]';
  const off = settings.nightOff ?? [];
  const topics = allTopics(settings);
  const noWayBack = !!config && !config.question && !config.code;

  return (
    <>
      <div id="journal-lock" className="scroll-mt-4">
        <Overline>Journal and bedtime</Overline>
      </div>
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
          <div className={row}>
            <span className="flex flex-col py-2">
              <span>Lock notes too</span>
              <span className="text-[13px] text-muted">The same PIN opens both</span>
            </span>
            <Toggle
              on={!!config.notes}
              label="Lock notes too"
              onChange={(v) => {
                // taking the lock off needs the PIN, putting it on does not
                if (!v) return setFlow({ check: 'notes' });
                void setNotes(true);
                say('Notes are locked too');
              }}
            />
          </div>
        )}
        {config && (
          <button className={cx(row, 'text-left')} onClick={() => setFlow({ check: 'change' })}>
            Change PIN
          </button>
        )}
        {config && (
          <>
            <button className={cx(row, 'text-left')} onClick={() => setFlow({ check: 'question' })}>
              <span className="flex flex-col py-2">
                <span>Recovery question</span>
                {noWayBack && <span className="text-[13px] text-amber-700">Add one, in case you forget the PIN</span>}
              </span>
              <span className="flex-none text-[13px] font-semibold text-brand">{config.question ? 'Change' : 'Add'}</span>
            </button>
            <button className={cx(row, 'text-left')} onClick={() => setFlow({ check: 'code' })}>
              <span>Recovery code</span>
              <span className="flex-none text-[13px] font-semibold text-brand">{config.code ? 'Make a new one' : 'Add'}</span>
            </button>
          </>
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
          <span>Bedtime topics</span>
          <span className="text-[13px] font-semibold text-brand">{showQ ? 'Hide' : `${topics.filter((q) => !off.includes(q.id)).length} on`}</span>
        </button>
        {showQ && (
          <div className="flex flex-col border-t border-slate-100 pb-3">
            {topics.map((q) => {
              const mine = settings.nightCustom?.some((c) => c.id === q.id);
              return (
                <div key={q.id} className="flex min-h-13 items-center justify-between gap-3 border-t border-slate-100 py-2 text-sm first:border-0">
                  <span className="flex min-w-0 flex-col break-words">
                    {q.topic}
                    {q.ask !== q.topic && <span className="text-xs text-muted">{q.ask}</span>}
                  </span>
                  <span className="flex flex-none items-center gap-3">
                    {mine && (
                      <button className="min-h-11 text-[13px] font-semibold text-rose-700" onClick={() => updateSettings({ nightCustom: settings.nightCustom!.filter((c) => c.id !== q.id) })}>
                        Remove
                      </button>
                    )}
                    <Toggle on={!off.includes(q.id)} label={q.topic} onChange={(v) => updateSettings({ nightOff: v ? off.filter((x) => x !== q.id) : [...off, q.id] })} />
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
              <input value={own} onChange={(e) => setOwn(e.target.value)} maxLength={120} aria-label="Your own topic or question" placeholder="Your own topic or question" className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand" />
              <Button type="submit" variant="secondary" disabled={!own.trim()}>
                Add
              </Button>
            </form>
          </div>
        )}
      </Card>
      <p className="-mt-2 text-xs leading-5 text-muted">
        The lock keeps other people who use this {isNative() ? 'phone' : 'browser'} out of your journal{config?.notes ? ' and notes' : ''}. It locks again one minute after you leave the app. The bedtime reminder is silent
        {settings.nightReminder && !settings.notifications ? ', and needs Notifications turned on above' : ''}.
      </p>
      <Sheet open={!!flow} onClose={() => setFlow(null)} title="Journal lock">
        {flow?.fresh && (
          <NewPin
            onDone={() => {
              say('PIN saved');
              // a new lock gets a way back in; after a change the old one still works
              setFlow(noWayBack || !config ? { recovery: 'question', later: true } : null);
            }}
          />
        )}
        {flow?.recovery && <RecoverySetup key={flow.recovery} start={flow.recovery} laterText={flow.later ? 'Not now' : undefined} onDone={() => setFlow(null)} />}
        {flow?.check && (
          <PinPad
            title="Enter your current PIN"
            onPin={async (p) => {
              const m = await checkPin(p);
              if (m) return m;
              if (flow.check === 'change') return setFlow({ fresh: true });
              if (flow.check === 'question' || flow.check === 'code') return setFlow({ recovery: flow.check });
              if (flow.check === 'notes') {
                await setNotes(false);
                setFlow(null);
                return say('Notes open without a PIN');
              }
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
