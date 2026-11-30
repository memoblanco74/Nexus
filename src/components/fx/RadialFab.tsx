import React, { useState } from 'react';
import { Plus } from 'lucide-react';

export interface RadialAction { key: string; label: string; icon: React.ReactNode; run: () => void }

export const RadialFab: React.FC<{ actions: RadialAction[] }> = ({ actions }) => {
  const [open, setOpen] = useState(false);
  if (actions.length === 0) return null;
  const n = actions.length;
  const span = Math.min(110, 40 * n);
  return (
    <div className="fixed bottom-20 end-4 z-30 sm:hidden">
      {open && <div className="fixed inset-0 -z-10 bg-slate-950/50" onClick={() => setOpen(false)} />}
      {actions.map((a, i) => {
        const angle = (n === 1 ? 90 : 90 - span / 2 + (span / (n - 1)) * i) * (Math.PI / 180);
        const r = 84;
        const dx = Math.cos(angle) * r * -1;
        const dy = Math.sin(angle) * r;
        return (
          <button
            key={a.key}
            onClick={() => { setOpen(false); a.run(); }}
            className="absolute bottom-0 end-0 flex h-11 w-11 items-center justify-center rounded-full bg-slate-700 text-white shadow-lg"
            style={{ transform: open ? `translate(${dx}px, ${-dy}px) scale(1)` : 'translate(0, 0) scale(0.3)', opacity: open ? 1 : 0, pointerEvents: open ? 'auto' : 'none', transition: `transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) ${open ? i * 40 : 0}ms, opacity 0.2s` }}
            aria-label={a.label}
            title={a.label}
          >
            {a.icon}
          </button>
        );
      })}
      <button onClick={() => setOpen((v) => !v)} className="relative flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white shadow-xl shadow-blue-600/40 active:scale-95" aria-label="actions">
        <Plus className="h-6 w-6" style={{ transform: open ? 'rotate(45deg)' : 'rotate(0)', transition: 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }} />
      </button>
      {open && (
        <div className="absolute bottom-14 end-0 flex flex-col items-end gap-1">
          {actions.map((a, i) => (
            <span key={a.key} className="rounded-lg bg-slate-900/90 px-2 py-1 text-[10px] font-bold text-white" style={{ transform: 'translateY(0)', opacity: 0, animation: `fx-pop 0.3s ${100 + i * 40}ms forwards`, marginInlineEnd: 56 }}>{a.label}</span>
          ))}
        </div>
      )}
    </div>
  );
};
