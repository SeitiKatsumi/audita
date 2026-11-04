// A page that has handled user data is deliberately kept until manual navigation.
// Some modules hold uploads and analysis state only in memory.
export function installIdleRefresh({
  target = window, page = document, now = () => Date.now(),
  reload = () => window.location.reload(),
  schedule = (fn, ms) => setInterval(fn, ms),
  cancel = id => clearInterval(id), idleMs = 60 * 60 * 1000,
} = {}) {
  let lastActivity = now(), protectedWork = false, reloading = false;
  const listeners = [];
  const listen = (node, name, fn) => {
    node.addEventListener(name, fn, { capture: true, passive: true });
    listeners.push(() => node.removeEventListener(name, fn, true));
  };
  const activity = () => { lastActivity = now(); };
  const protect = () => { protectedWork = true; activity(); };
  const check = () => {
    if (reloading || protectedWork || page.visibilityState !== 'visible' || now() - lastActivity < idleMs) return;
    // Modules may additionally veto refresh while doing background work.
    const event = new Event('audita:before-idle-refresh', { cancelable: true });
    if (!target.dispatchEvent(event)) return;
    if (page.querySelector('[aria-busy="true"], .general-chat-thinking, input[type="file"]:disabled')) return;
    reloading = true;
    reload();
  };
  for (const name of ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart', 'wheel']) listen(target, name, activity);
  for (const name of ['input', 'change', 'submit', 'drop']) listen(target, name, protect);
  listen(page, 'visibilitychange', check);
  listen(target, 'focus', check);
  listen(target, 'pageshow', check);
  const timer = schedule(check, 15000);
  return () => { cancel(timer); listeners.forEach(remove => remove()); };
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') installIdleRefresh();
