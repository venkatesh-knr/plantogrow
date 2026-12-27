import { useEffect, useRef } from 'react';

/** Saves shortly after typing stops, and at once when the screen closes or the app is left */
export function useAutosave<T>(value: T, save: (v: T) => void, ms = 500) {
  const ref = useRef({ value, save, dirty: false });
  const first = useRef(true);
  ref.current.value = value;
  ref.current.save = save;
  const key = JSON.stringify(value);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const r = ref.current;
    r.dirty = true;
    const t = setTimeout(() => {
      if (!r.dirty) return;
      r.dirty = false;
      r.save(r.value);
    }, ms);
    return () => clearTimeout(t);
  }, [key, ms]);
  useEffect(() => {
    const r = ref.current;
    const flush = () => {
      if (!r.dirty) return;
      r.dirty = false;
      r.save(r.value);
    };
    const hide = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      flush();
    };
  }, []);
}
