import { useEffect, useRef } from 'react';

export const useSwipeTabs = (keys: string[], value: string, onChange: (k: any) => void) => {
  const stateRef = useRef({ keys, value, onChange });
  stateRef.current = { keys, value, onChange };

  useEffect(() => {
    let sx = 0, sy = 0, st = 0, ok = false;
    const blocked = (el: Element | null) => {
      for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
        if (n.matches('input,textarea,select,[contenteditable="true"],[data-no-swipe]')) return true;
        const cs = getComputedStyle(n);
        if (cs.position === 'fixed' ) return true;
        if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && n.scrollWidth > n.clientWidth + 2) return true;
      }
      return false;
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1 || document.querySelector('[class*="inset-0"][class*="bg-black"]')) { ok = false; return; }
      const t = e.touches[0];
      sx = t.clientX; sy = t.clientY; st = Date.now();
      ok = !blocked(e.target as Element);
    };
    const end = (e: TouchEvent) => {
      if (!ok) return;
      ok = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6 || Date.now() - st > 700) return;
      const { keys: ks, value: v, onChange: oc } = stateRef.current;
      const rtl = document.documentElement.dir === 'rtl';
      const forward = rtl ? dx > 0 : dx < 0;
      const i = ks.indexOf(v);
      const n = ks[i + (forward ? 1 : -1)];
      if (n) oc(n);
    };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchend', end, { passive: true });
    return () => { document.removeEventListener('touchstart', start); document.removeEventListener('touchend', end); };
  }, []);
};
