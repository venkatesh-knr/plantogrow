import { useEffect } from 'react';
import { BottomNav } from './components/BottomNav';
import { CaptureSheet } from './components/CaptureSheet';
import { ItemEditor } from './components/ItemEditor';
import { Tour } from './components/Tour';
import { Celebrate, Toast } from './components/Overlays';
import { useFocus } from './lib/focus';
import { applyTheme, watchSystemTheme } from './lib/theme';
import { initNative } from './lib/native';
import { useReminders } from './lib/reminders';
import { useRoute } from './lib/router';
import { useStore } from './store';
import { useUI } from './ui-store';
import { Decide } from './views/Decide';
import { Focus } from './views/Focus';
import { Habits } from './views/Habits';
import { ListView } from './views/ListView';
import { Lists } from './views/Lists';
import { Onboarding } from './views/Onboarding';
import { PlanDay } from './views/PlanDay';
import { Review } from './views/Review';
import { Settings } from './views/Settings';
import { Today } from './views/Today';

export default function App() {
  const { ready, settings, load } = useStore();
  const route = useRoute();
  useReminders();

  useEffect(() => {
    load();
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

  if (!ready) {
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
    case 'focus':
      view = <Focus itemId={route.itemId} />;
      break;
    default:
      view = <Today />;
  }

  return (
    <>
      <Tour />
      {view}
      {route.name !== 'plan' && <BottomNav route={route} />}
      <CaptureSheet />
      <ItemEditor />
      <Toast />
      <Celebrate />
    </>
  );
}
