import { useEffect } from 'react';
import { BottomNav } from './components/BottomNav';
import { CaptureSheet } from './components/CaptureSheet';
import { ItemEditor } from './components/ItemEditor';
import { Gate } from './components/Lock';
import { Tour } from './components/Tour';
import { Celebrate, Toast } from './components/Overlays';
import { useFocus } from './lib/focus';
import { applyTheme, watchSystemTheme } from './lib/theme';
import { initNative, setSecureScreen } from './lib/native';
import { useReminders } from './lib/reminders';
import { useRoute } from './lib/router';
import { useJournal } from './journal-store';
import { isLocked, useLock, watchLeaving } from './lib/lock';
import { watchKeyboard } from './lib/keyboard';
import { nightDay } from './lib/logic';
import { useStore } from './store';
import { useUI } from './ui-store';
import { Decide } from './views/Decide';
import { Focus } from './views/Focus';
import { Habits } from './views/Habits';
import { JournalDay, JournalPast, JournalWrite } from './views/Journal';
import { ListView } from './views/ListView';
import { Lists } from './views/Lists';
import { Night } from './views/Night';
import { NoteView, Notes } from './views/Notes';
import { Onboarding } from './views/Onboarding';
import { PlanDay } from './views/PlanDay';
import { Review } from './views/Review';
import { Settings } from './views/Settings';
import { Today } from './views/Today';

export default function App() {
  const { ready, settings, load } = useStore();
  const route = useRoute();
  useReminders();

  const locked = useLock(isLocked);
  const journalReady = useJournal((s) => s.loaded);
  const hasLock = useLock((s) => !!s.config);
  const inJournal = route.name === 'journal';

  useEffect(() => {
    load();
    void useJournal.getState().load();
    void useLock.getState().load();
    // ask the browser to keep our data even when storage is low
    navigator.storage?.persist?.().catch(() => undefined);
  }, [load]);

  useEffect(() => {
    if (!ready) return;
    return initNative({
      back: () => {
        const ui = useUI.getState();
        if (ui.tour) return ui.closeTour(), true;
        if (ui.editor) return ui.closeEditor(), true;
        if (ui.capture) return ui.closeCapture(), true;
        return false;
      },
    });
  }, [ready]);

  useEffect(() => watchLeaving(), []);
  useEffect(() => watchKeyboard(), []);
  // a locked journal is hidden from recent apps and screenshots
  useEffect(() => {
    void setSecureScreen(hasLock && inJournal);
  }, [hasLock, inJournal]);

  const theme = settings.theme ?? 'system';
  useEffect(() => {
    if (!ready) return;
    applyTheme(theme);
    return watchSystemTheme(theme);
  }, [ready, theme]);

  // finish a focus session or break that ran out, also while on another screen
  useEffect(() => {
    if (!ready) return;
    const t = setInterval(() => void useFocus.getState().tick(), 1000);
    return () => clearInterval(t);
  }, [ready]);

  if (!ready || !journalReady) {
    return <div className="grid min-h-dvh place-items-center text-sm text-muted">Loading…</div>;
  }
  if (!settings.onboarded)
    return (
      <>
        <Onboarding />
        <Tour />
      </>
    );

  let view;
  switch (route.name) {
    case 'plan':
      view = <PlanDay />;
      break;
    case 'lists':
      view = <Lists route={route} />;
      break;
    case 'list':
      view = <ListView id={route.id} />;
      break;
    case 'habits':
      view = <Habits />;
      break;
    case 'review':
      view = <Review route={route} />;
      break;
    case 'decide':
      view = <Decide />;
      break;
    case 'settings':
      view = <Settings />;
      break;
    case 'journal':
      view = (
        <Gate>
          {route.view === 'write' ? (
            <JournalWrite key={route.date ?? 'now'} date={route.date ?? nightDay()} />
          ) : route.view === 'day' && route.date ? (
            <JournalDay key={route.date} date={route.date} />
          ) : route.view === 'night' ? (
            <Night />
          ) : (
            <JournalPast />
          )}
        </Gate>
      );
      break;
    case 'notes':
      view = <Notes />;
      break;
    case 'note':
      view = <NoteView key={route.id} id={route.id} />;
      break;
    case 'focus':
      view = <Focus itemId={route.itemId} />;
      break;
    default:
      view = <Today />;
  }

  // writing screens and the lock use the whole screen
  const bare = route.name === 'plan' || route.name === 'note' || (route.name === 'journal' && (locked || route.view === 'write' || route.view === 'night'));

  return (
    <>
      <Tour />
      {view}
      {!bare && <BottomNav route={route} />}
      <CaptureSheet />
      <ItemEditor />
      <Toast />
      <Celebrate />
    </>
  );
}
