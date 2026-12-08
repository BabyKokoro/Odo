interface CloseRequest extends EventTarget {
  destroy(): void;
}

export function androidBack(isHome: () => boolean, goHome: () => void, showExit: (visible: boolean) => void) {
  const CloseWatcher = (window as Window & { CloseWatcher?: new () => CloseRequest }).CloseWatcher;
  const enabled = /Android/i.test(navigator.userAgent)
    && window.matchMedia('(display-mode: standalone)').matches && !!CloseWatcher;
  let watcher: CloseRequest | undefined;
  let exitTimer: number | undefined;

  function reset(ready: boolean) {
    window.clearTimeout(exitTimer);
    watcher?.destroy();
    watcher = undefined;
    showExit(false);
    if (!ready || !enabled || !CloseWatcher) return;
    watcher = new CloseWatcher();
    watcher.addEventListener('close', () => {
      watcher = undefined;
      if (!isHome()) {
        goHome();
        return;
      }
      // Leave the next close request to Android until the message expires.
      showExit(true);
      exitTimer = window.setTimeout(() => reset(true), 2000);
    }, {once:true});
  }

  return {enabled, reset};
}
