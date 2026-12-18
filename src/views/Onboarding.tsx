import { Check } from 'lucide-react';
import { useState } from 'react';
import { Button, Field, Toggle, cx, inputCls } from '../components/ui';
import { AREAS } from '../config';
import { isNative, requestNotifications } from '../lib/native';
import { useStore } from '../store';
import { useUI } from '../ui-store';
import type { AreaId } from '../types';

export function Onboarding() {
  const { settings, completeOnboarding } = useStore();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [areas, setAreas] = useState<AreaId[]>(settings.areas);
  const [planTime, setPlanTime] = useState(settings.planTime);
  const [reviewTime, setReviewTime] = useState(settings.reviewTime);
  // the Android app's main job is reminding you: on by default there
  const [notify, setNotify] = useState(isNative());
  const [first, setFirst] = useState(['', '', '']);

  const toggleArea = (a: AreaId) => setAreas(areas.includes(a) ? areas.filter((x) => x !== a) : [...areas, a]);

  const askNotify = async (v: boolean) => {
    if (!v) return setNotify(false);
    setNotify(await requestNotifications());
  };

  const finish = async () => {
    const allowed = notify ? await requestNotifications() : false;
    await completeOnboarding({ name: name.trim(), areas: areas.length ? areas : settings.areas, planTime, reviewTime, notifications: allowed }, first);
    useUI.getState().openTour();
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col gap-4 px-5 pb-6 pt-5">
      <div className="flex gap-1.5" aria-label={`Step ${step + 1} of 3`}>
        {[0, 1, 2].map((i) => (
          <div key={i} className={cx('h-1 flex-1 rounded-full', i <= step ? 'bg-brand' : 'bg-slate-300')} />
        ))}
      </div>

      {step === 0 && (
        <section className="flex flex-1 flex-col gap-4">
          <img src="./logo.webp" alt="PlanToGrow: Plan. Do. Grow." className="mx-auto h-auto max-h-[20dvh] w-auto max-w-full object-contain" width="720" height="462" />
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-[26px] font-semibold leading-tight">Plan less. Finish more. Grow.</h1>
            <p className="text-[15px] leading-6 text-muted">
              Write down everything you want to do. Each day, pick just 3. The app reminds you, helps you start, and cheers every finish.
            </p>
          </div>
          <ul className="flex flex-col gap-2 text-[15px]">
            {['All your lists in one place', 'A short morning plan and evening review', 'Habits by morning, day, evening and night'].map((t) => (
              <li key={t} className="flex items-center gap-2.5">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                  <Check size={14} strokeWidth={3} />
                </span>
                {t}
              </li>
            ))}
          </ul>
          <Field label="What should I call you?" htmlFor="ob-name">
            <input id="ob-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="given-name" />
          </Field>
          <div className="mt-auto flex flex-col gap-2 pt-1">
            <Button onClick={() => setStep(1)} className="h-13">
              Get started
            </Button>
            <p className="text-center text-xs text-muted">
              No account, data stays on this device ·{' '}
              <button onClick={() => useUI.getState().openTour()} className="font-semibold text-brand underline-offset-2 hover:underline">
                See how it works
              </button>
            </p>
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="flex flex-1 flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-brand">Step 2 of 3 · takes 1 minute</span>
            <h1 className="font-display text-[26px] font-semibold leading-tight">Pick what you want to stay on top of</h1>
            <p className="text-[15px] text-muted">Start small. Every list stays available in Lists; these come first.</p>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {AREAS.map((a) => {
              const on = areas.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleArea(a.id)}
                  className={cx(
                    'min-h-16 rounded-2xl px-2 text-sm transition',
                    on ? 'border-2 border-brand bg-brand-soft font-semibold text-indigo-900' : 'border border-line bg-white text-slate-700',
                  )}
                >
                  {a.name}
                </button>
              );
            })}
          </div>
          <div className="flex flex-col gap-4 rounded-2xl bg-white p-4">
            <span className="font-semibold">When should I nudge you?</span>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Plan my day" htmlFor="ob-plan">
                <input id="ob-plan" type="time" className={inputCls} value={planTime} onChange={(e) => setPlanTime(e.target.value)} />
              </Field>
              <Field label="Evening review" htmlFor="ob-review">
                <input id="ob-review" type="time" className={inputCls} value={reviewTime} onChange={(e) => setReviewTime(e.target.value)} />
              </Field>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm">Allow notifications</span>
              <Toggle on={notify} onChange={askNotify} label="Allow notifications" />
            </div>
          </div>
          <div className="mt-auto grid grid-cols-2 gap-2.5">
            <Button variant="secondary" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button onClick={() => setStep(2)}>Next</Button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="flex flex-1 flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-brand">Step 3 of 3</span>
            <h1 className="font-display text-[26px] font-semibold leading-tight">Your first 3 things for today</h1>
            <p className="text-[15px] text-muted">Only 3. Finishing builds the habit faster than listing. You can skip this.</p>
          </div>
          <div className="flex flex-col gap-2.5">
            {first.map((v, i) => (
              <input
                key={i}
                aria-label={`Item ${i + 1}`}
                className={inputCls}
                value={v}
                placeholder={['e.g. Call Amma', 'e.g. Buy milk and eggs', 'e.g. Walk 30 minutes'][i]}
                onChange={(e) => setFirst(first.map((x, j) => (j === i ? e.target.value : x)))}
              />
            ))}
          </div>
          <div className="mt-auto grid grid-cols-2 gap-2.5">
            <Button variant="secondary" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button onClick={finish}>Start my day</Button>
          </div>
        </section>
      )}
    </main>
  );
}
