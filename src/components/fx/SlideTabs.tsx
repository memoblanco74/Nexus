import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSwipeTabs } from '../../lib/useSwipeTabs';

export const SlideTabs: React.FC<{ tabs: Array<[string, string, React.ReactNode?]>; value: string; onChange: (k: string) => void }> = ({ tabs, value, onChange }) => {
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const el = wrap.current?.querySelector<HTMLElement>(`[data-tab="${value}"]`);
      if (el) setBox({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    window.addEventListener('resize', measure);
    const t = window.setTimeout(measure, 120);
    return () => { window.removeEventListener('resize', measure); window.clearTimeout(t); };
  }, [value, tabs.length]);

  useSwipeTabs(tabs.map((x) => x[0]), value, onChange);

  useEffect(() => {
    wrap.current?.querySelector<HTMLElement>(`[data-tab="${value}"]`)?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  }, [value]);

  return (
    <div ref={wrap} className="relative flex gap-1 overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60 p-1">
      {box && <span className="pointer-events-none absolute top-1 bottom-1 rounded-xl bg-blue-500/20 ring-1 ring-blue-500/50" style={{ left: box.left, width: box.width, transition: 'left 0.35s cubic-bezier(0.34, 1.4, 0.64, 1), width 0.35s cubic-bezier(0.34, 1.4, 0.64, 1)' }} />}
      {tabs.map(([k, label, extra]) => (
        <button key={k} data-tab={k} onClick={() => onChange(k)} className={`relative z-10 shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold transition-colors ${value === k ? 'text-blue-300' : 'text-slate-400 hover:text-slate-200'}`}>
          {label}
          {extra}
        </button>
      ))}
    </div>
  );
};
