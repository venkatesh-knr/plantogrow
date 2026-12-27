import { Delete, Fingerprint, LockKeyhole } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useJournal } from '../journal-store';
import { askPhone, isLocked, phoneSecurity, useLock } from '../lib/lock';
import { isNative } from '../lib/native';
import { useUI } from '../ui-store';
import { Button, cx } from './ui';

const LEN = 4;

/** Four dots and a keypad. onPin returns a message to show and try again, or nothing when accepted. */
export function PinPad({ title, onPin, onFingerprint, busyText }: { title: string; onPin: (pin: string) => Promise<string | void>; onFingerprint?: () => void; busyText?: string }) {
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');
  const busy = useRef(false);

  const press = useCallback(
    async (k: string) => {
      if (busy.current) return;
      if (k === 'del') return setPin((p) => p.slice(0, -1));
      const next = (pin + k).slice(0, LEN);
      setPin(next);
      setMsg('');
      if (next.length < LEN) return;
      busy.current = true;
      try {
        const m = await onPin(next);
        if (m) setMsg(m);
      } finally {
        busy.current = false;
        setPin('');
      }
    },
    [pin, onPin],
  );

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (/^\d$/.test(e.key)) void press(e.key);
      else if (e.key === 'Backspace') void press('del');
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [press]);

  const key = 'grid h-16 place-items-center rounded-2xl font-display text-2xl font-semibold active:scale-95';
  return (
    <div className="flex flex-col items-center gap-5">
      <h2 className="text-center font-display text-2xl font-semibold">{title}</h2>
      <div role="img" aria-label={`${pin.length} of ${LEN} digits entered`} className="flex gap-3.5">
        {Array.from({ length: LEN }, (_, i) => (
          <span key={i} className={cx('h-4 w-4 rounded-full border-2', i < pin.length ? 'border-brand bg-brand' : 'border-slate-400')} />
        ))}
      </div>
      <p role="status" className="min-h-5 text-center text-sm font-medium text-rose-700">
        {msg || (pin.length === LEN ? <span className="text-muted">{busyText ?? 'Checking…'}</span> : '')}
      </p>
      <div className="grid w-full max-w-sm grid-cols-3 gap-2.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
          <button key={k} type="button" onClick={() => void press(k)} className={cx(key, 'border border-line bg-white')}>
            {k}
          </button>
        ))}
        {onFingerprint ? (
          <button type="button" aria-label="Use fingerprint" onClick={onFingerprint} className={cx(key, 'text-brand')}>
            <Fingerprint size={30} />
          </button>
        ) : (
          <span />
        )}
        <button type="button" onClick={() => void press('0')} className={cx(key, 'border border-line bg-white')}>
          0
        </button>
        <button type="button" aria-label="Delete last digit" onClick={() => void press('del')} className={cx(key, 'text-brand')}>
          <Delete size={26} />
        </button>
      </div>
    </div>
  );
}

const waitText = (until: number) => {
  const s = Math.ceil((until - Date.now()) / 1000);
  return s > 90 ? `Too many tries. Wait ${Math.ceil(s / 60)} minutes.` : `Too many tries. Wait ${s} seconds.`;
};

/** Checks the PIN and gives the message for a wrong one */
export async function checkPin(pin: string): Promise<string | void> {
  const { config, tryPin } = useLock.getState();
  if (config && Date.now() < config.waitUntil) return waitText(config.waitUntil);
  if (await tryPin(pin)) return;
  const c = useLock.getState().config;
  return c && c.waitUntil > Date.now() ? waitText(c.waitUntil) : 'That is not the PIN. Try again.';
}

/** Choose a PIN, typed twice */
export function NewPin({ onDone }: { onDone: () => void }) {
  const setPin = useLock((s) => s.setPin);
  const [first, setFirst] = useState('');
  return (
    <PinPad
      title={first ? 'Type it once more' : 'Choose a 4-digit PIN'}
      busyText="Saving…"
      onPin={async (p) => {
        if (!first) return setFirst(p);
        if (p !== first) {
          setFirst('');
          return 'Those did not match. Choose again.';
        }
        await setPin(p);
        onDone();
      }}
    />
  );
}

export function LockScreen({ onUnlocked }: { onUnlocked?: () => void }) {
  const { config, unlock, remove } = useLock();
  const say = useUI((s) => s.say);
  const [reset, setReset] = useState(false);
  const [webForgot, setWebForgot] = useState(false);
  const asked = useRef(false);

  const finger = useCallback(async () => {
    if (await askPhone('Open your journal')) {
      unlock();
      onUnlocked?.();
    }
  }, [unlock, onUnlocked]);

  useEffect(() => {
    if (config?.biometric && !asked.current) {
      asked.current = true;
      void finger();
    }
  }, [config?.biometric, finger]);

  const forgot = async () => {
    if (!isNative()) return setWebForgot(true);
    if (!(await phoneSecurity()).screenLock) return say('Set a screen lock in Android settings first, then try again.');
    if (await askPhone('Confirm it is you to set a new journal PIN', true)) setReset(true);
  };

  if (reset)
    return (
      <NewPin
        onDone={() => {
          say('New PIN saved');
          onUnlocked?.();
        }}
      />
    );

  return (
    <div className="flex flex-col items-center gap-4">
      <span className="grid h-15 w-15 place-items-center rounded-3xl bg-brand-soft text-brand">
        <LockKeyhole size={28} />
      </span>
      <PinPad
        title="Enter your journal PIN"
        onPin={async (p) => {
          const m = await checkPin(p);
          if (!m) onUnlocked?.();
          return m;
        }}
        onFingerprint={config?.biometric ? () => void finger() : undefined}
      />
      {webForgot ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-amber-50 p-4 text-sm leading-6 text-amber-950">
          <span>A browser has no phone lock to confirm it is you. The only way in without the PIN is to delete the journal in this browser. Notes and lists stay.</span>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setWebForgot(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await useJournal.getState().replaceAll({ entries: [] });
                await remove();
                say('Journal deleted and lock removed');
              }}
            >
              Delete journal
            </Button>
          </div>
        </div>
      ) : (
        <button onClick={() => void forgot()} className="min-h-11 text-sm font-semibold text-brand">
          {isNative() ? 'Forgot PIN? Use your phone’s screen lock' : 'Forgot PIN?'}
        </button>
      )}
    </div>
  );
}

/** Shows its content only while the journal is unlocked */
export function Gate({ children }: { children: ReactNode }) {
  const locked = useLock(isLocked);
  const loaded = useLock((s) => s.loaded);
  if (!loaded) return null;
  if (!locked) return children;
  return (
    <main className="mx-auto flex max-w-lg flex-col gap-4 px-5 pb-10 pt-6">
      <a href="#/" className="flex min-h-11 w-fit items-center text-sm font-semibold text-brand">
        ‹ Today
      </a>
      <LockScreen />
    </main>
  );
}
