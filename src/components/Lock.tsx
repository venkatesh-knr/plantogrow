import { CircleHelp, Delete, Fingerprint, KeyRound, LockKeyhole, Smartphone } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useJournal } from '../journal-store';
import { askPhone, isLocked, notesLocked, phoneSecurity, plainAnswer, useLock } from '../lib/lock';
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

/** Ways back in, offered right after a PIN is chosen and from Settings */
export function RecoverySetup({ onDone, start = 'question', laterText }: { onDone: () => void; start?: 'question' | 'code'; laterText?: string }) {
  const { config, setQuestion, newCode } = useLock();
  const say = useUI((s) => s.say);
  const [q, setQ] = useState(config?.question?.text ?? '');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const made = useRef(false);
  const make = useCallback(async () => {
    if (made.current) return;
    made.current = true;
    setCode(await newCode());
  }, [newCode]);
  useEffect(() => {
    if (start === 'code') void make();
  }, [start, make]);

  if (start === 'code' || code)
    return (
      <div className="flex flex-col gap-4 pb-2">
        <h2 className="font-display text-2xl font-semibold">Your recovery code</h2>
        <p className="text-[15px] leading-6 text-slate-700">Write it down and keep it away from the phone. It is shown only now. With it, you can set a new PIN.</p>
        <output className="select-text rounded-2xl bg-brand-soft px-3 py-5 text-center font-mono text-xl font-bold tracking-wide text-brand-dark">{code || 'Making it…'}</output>
        <Button
          variant="secondary"
          disabled={!code}
          onClick={() =>
            navigator.clipboard?.writeText(code).then(
              () => say('Code copied'),
              () => say('Copying is blocked here. Write it down.'),
            )
          }
        >
          Copy
        </Button>
        <Button disabled={!code} onClick={onDone}>
          I have saved it
        </Button>
      </div>
    );

  const short = !!a && plainAnswer(a).length < 4;
  const differ = !!b && plainAnswer(a) !== plainAnswer(b);
  const inside = plainAnswer(a).length >= 4 && plainAnswer(q).includes(plainAnswer(a));
  const field = 'h-12 w-full rounded-xl border border-line bg-white px-3 text-[15px] outline-none focus:border-brand';
  return (
    <form
      className="flex flex-col gap-4 pb-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await setQuestion(q, a);
        say('Recovery question saved');
        onDone();
      }}
    >
      <h2 className="font-display text-2xl font-semibold">If you forget your PIN</h2>
      <p className="text-[15px] leading-6 text-slate-700">Write a question only you can answer. The answer lets you set a new PIN.</p>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Your question
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={120} placeholder="e.g. What did I hide under the stairs?" className={cx(field, 'font-normal')} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Your answer
        <input value={a} onChange={(e) => setA(e.target.value)} autoComplete="off" autoCapitalize="none" className={cx(field, 'font-normal')} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Your answer again
        <input value={b} onChange={(e) => setB(e.target.value)} autoComplete="off" autoCapitalize="none" className={cx(field, 'font-normal')} />
      </label>
      <p role="status" className={cx('rounded-xl px-3.5 py-3 text-sm leading-[21px]', short || differ || inside ? 'bg-rose-50 text-rose-900' : 'bg-amber-50 text-amber-950')}>
        {short ? 'Use an answer of at least 4 letters.' : inside ? 'The question gives the answer away.' : differ ? 'The two answers are different.' : 'Avoid a birthday, a school or a pet’s name. Family can guess those.'}
      </p>
      <Button type="submit" className="min-h-12" disabled={busy || !q.trim() || !b || short || differ || inside}>
        {busy ? 'Saving…' : 'Save'}
      </Button>
      <button type="button" onClick={() => void make()} className="min-h-11 text-sm font-semibold text-brand">
        Use a recovery code instead
      </button>
      {laterText && (
        <button type="button" onClick={onDone} className="min-h-11 text-sm font-semibold text-muted">
          {laterText}
        </button>
      )}
    </form>
  );
}

const Way = ({ icon, title, sub, onClick }: { icon: ReactNode; title: string; sub: string; onClick: () => void }) => (
  <button onClick={onClick} className="flex min-h-18 items-center gap-3.5 rounded-2xl bg-white p-3.5 text-left">
    <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-brand-soft text-brand">{icon}</span>
    <span className="flex flex-col">
      <span className="text-base font-semibold">{title}</span>
      <span className="text-[13px] text-muted">{sub}</span>
    </span>
  </button>
);

function Forgot({ onBack, onProved }: { onBack: () => void; onProved: () => void }) {
  const { config, tryRecovery, remove } = useLock();
  const say = useUI((s) => s.say);
  const [kind, setKind] = useState<null | 'question' | 'code'>(null);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const native = isNative();
  const none = !native && !config?.question && !config?.code;

  const screenLock = async () => {
    if (!(await phoneSecurity()).screenLock) return say('This phone has no screen lock. Set one in Android settings, then try again.');
    if (await askPhone('Confirm it is you to set a new journal PIN', true)) onProved();
  };
  const back = (
    <button onClick={() => (kind ? (setKind(null), setMsg(''), setText('')) : onBack())} className="min-h-11 w-fit text-sm font-semibold text-brand">
      ‹ Back
    </button>
  );

  if (kind)
    return (
      <form
        className="flex w-full flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const until = useLock.getState().config?.waitUntil ?? 0;
          if (until > Date.now()) return setMsg(waitText(until));
          setBusy(true);
          const ok = await tryRecovery(kind, text);
          setBusy(false);
          if (ok) return onProved();
          const c = useLock.getState().config;
          setMsg(c && c.waitUntil > Date.now() ? waitText(c.waitUntil) : kind === 'question' ? 'That is not the answer. Try again.' : 'That is not the code. Try again.');
        }}
      >
        {back}
        <h2 className="break-words font-display text-2xl font-semibold">{kind === 'question' ? config?.question?.text : 'Enter your recovery code'}</h2>
        <p className="text-[15px] text-muted">{kind === 'question' ? 'Capital letters and extra spaces do not matter.' : '12 letters and numbers. Dashes do not matter.'}</p>
        <input
          autoFocus
          autoComplete="off"
          autoCapitalize={kind === 'code' ? 'characters' : 'none'}
          aria-label={kind === 'question' ? 'Your answer' : 'Recovery code'}
          placeholder={kind === 'question' ? 'Your answer' : 'XXXX-XXXX-XXXX'}
          value={text}
          onChange={(e) => (setText(e.target.value), setMsg(''))}
          className="h-13 w-full rounded-xl border-2 border-brand bg-white px-3.5 text-base outline-none"
        />
        {msg && (
          <p role="status" className="text-sm font-medium text-rose-700">
            {msg}
          </p>
        )}
        <Button type="submit" className="min-h-12" disabled={busy || !text.trim()}>
          {busy ? 'Checking…' : 'Set a new PIN'}
        </Button>
      </form>
    );

  return (
    <div className="flex w-full flex-col gap-4">
      {back}
      <h2 className="font-display text-[26px] font-semibold leading-tight">Forgot your PIN?</h2>
      <p className="text-[15px] leading-6 text-muted">
        {none ? 'No recovery question or code was set up, and a browser has no phone lock to confirm it is you.' : `Choose a way to set a new one. Your journal ${config?.notes ? 'and notes stay as they are' : 'stays as it is'}.`}
      </p>
      <div className="flex flex-col gap-2.5">
        {native && <Way icon={<Smartphone size={22} />} title="Use your phone’s screen lock" sub="Fingerprint, pattern or phone PIN" onClick={() => void screenLock()} />}
        {config?.question && <Way icon={<CircleHelp size={22} />} title="Answer your question" sub="The one you wrote yourself" onClick={() => setKind('question')} />}
        {config?.code && <Way icon={<KeyRound size={22} />} title="Enter your recovery code" sub="The one you saved" onClick={() => setKind('code')} />}
      </div>
      {!native &&
        (sure ? (
          <div className="flex flex-col gap-3 rounded-2xl bg-amber-50 p-4 text-sm leading-6 text-amber-950">
            <span>{config?.notes ? 'This deletes every journal entry and every note in this browser for good. Lists stay.' : 'This deletes every journal entry in this browser for good. Notes and lists stay.'}</span>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setSure(false)}>
                Keep it
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  await useJournal.getState().replaceAll(config?.notes ? { entries: [], notes: [] } : { entries: [] });
                  await remove();
                  say(config?.notes ? 'Journal and notes deleted, lock removed' : 'Journal deleted and lock removed');
                }}
              >
                {config?.notes ? 'Delete both' : 'Delete journal'}
              </Button>
            </div>
          </div>
        ) : (
          <button onClick={() => setSure(true)} className="min-h-11 text-sm font-semibold text-rose-700">
            {none ? (config?.notes ? 'Delete the journal and notes and start again' : 'Delete the journal and start again') : 'None of these work'}
          </button>
        ))}
    </div>
  );
}

export function LockScreen({ onUnlocked, what = 'journal' }: { onUnlocked?: () => void; what?: 'journal' | 'notes' }) {
  const { config, unlock } = useLock();
  const say = useUI((s) => s.say);
  const [view, setView] = useState<'pin' | 'forgot' | 'new'>('pin');
  const asked = useRef(false);

  const finger = useCallback(async () => {
    if (await askPhone(`Open your ${what}`)) {
      unlock();
      onUnlocked?.();
    }
  }, [unlock, onUnlocked, what]);

  useEffect(() => {
    if (config?.biometric && !asked.current) {
      asked.current = true;
      void finger();
    }
  }, [config?.biometric, finger]);

  if (view === 'new')
    return (
      <NewPin
        onDone={() => {
          say('New PIN saved');
          onUnlocked?.();
        }}
      />
    );
  if (view === 'forgot') return <Forgot onBack={() => setView('pin')} onProved={() => setView('new')} />;

  return (
    <div className="flex flex-col items-center gap-4">
      <span className="grid h-15 w-15 place-items-center rounded-3xl bg-brand-soft text-brand">
        <LockKeyhole size={28} />
      </span>
      <PinPad
        title={what === 'notes' ? 'Enter your PIN to open notes' : 'Enter your journal PIN'}
        onPin={async (p) => {
          const m = await checkPin(p);
          if (!m) onUnlocked?.();
          return m;
        }}
        onFingerprint={config?.biometric ? () => void finger() : undefined}
      />
      <button onClick={() => setView('forgot')} className="min-h-11 text-sm font-semibold text-brand">
        Forgot PIN?
      </button>
    </div>
  );
}

/** Shows its content only while the journal is unlocked */
export function Gate({ children, what = 'journal' }: { children: ReactNode; what?: 'journal' | 'notes' }) {
  const locked = useLock(what === 'notes' ? notesLocked : isLocked);
  const loaded = useLock((s) => s.loaded);
  if (!loaded) return null;
  if (!locked) return children;
  return (
    <main className="mx-auto flex max-w-lg flex-col gap-4 px-5 pb-10 pt-6">
      <a href="#/" className="flex min-h-11 w-fit items-center text-sm font-semibold text-brand">
        ‹ Today
      </a>
      <LockScreen what={what} />
    </main>
  );
}
