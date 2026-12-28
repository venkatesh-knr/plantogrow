/**
 * Keeps the field being typed in above the on-screen keyboard. The window
 * itself gets shorter when the keyboard opens (MainActivity on Android,
 * interactive-widget in index.html on the web); this brings the field into
 * view and hides the bottom bar meanwhile (index.css, html[data-kb]).
 */
const TYPED = /^(text|search|password|email|number|tel|url)$/;

const typing = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && TYPED.test(el.type));

export function watchKeyboard(): () => void {
  const height = () => window.visualViewport?.height ?? window.innerHeight;
  let full = height();
  let width = window.innerWidth;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const show = () => {
    const el = document.activeElement;
    if (!typing(el)) return;
    const r = el.getBoundingClientRect();
    const view = height();
    const footer = el.closest('[role=dialog]')?.querySelector('[data-footer]')?.getBoundingClientRect().height ?? 0;
    const room = view - footer;
    // a tall text box: the browser already follows the cursor inside it
    if (r.height > room * 0.7) return;
    if (r.top < 56 || r.bottom > room - 12) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  const update = () => {
    if (window.innerWidth !== width) {
      width = window.innerWidth;
      full = height();
    }
    full = Math.max(full, height());
    const open = typing(document.activeElement) && full - height() > 120;
    document.documentElement.toggleAttribute('data-kb', open);
    clearTimeout(timer);
    if (open) timer = setTimeout(show, 80);
  };
  const focus = () => {
    update();
    clearTimeout(timer);
    timer = setTimeout(show, 350); // after the keyboard has slid in
  };
  const blur = () => setTimeout(update, 60);

  document.addEventListener('focusin', focus);
  document.addEventListener('focusout', blur);
  window.addEventListener('resize', update);
  window.visualViewport?.addEventListener('resize', update);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('focusin', focus);
    document.removeEventListener('focusout', blur);
    window.removeEventListener('resize', update);
    window.visualViewport?.removeEventListener('resize', update);
  };
}
