(() => {
  const timers = new WeakMap();
  window.SWClearDone = id => {
    const button = document.getElementById(id);
    if (!button) return;
    clearTimeout(timers.get(button));
    button.classList.add('sw-clear-done');
    timers.set(button, setTimeout(() => button.classList.remove('sw-clear-done'), 1800));
  };
})();
