import React, { useRef, useState } from 'react';
import { Check, ChevronsRight } from 'lucide-react';

export const SwipeConfirm: React.FC<{ label: string; onConfirm: () => void | Promise<void>; disabled?: boolean; tone?: 'blue' | 'red' }> = ({ label, onConfirm, disabled, tone = 'blue' }) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState(false);
  const [done, setDone] = useState(false);
  const start = useRef(0);
  const knob = 40;

  const max = () => (trackRef.current ? trackRef.current.clientWidth - knob - 4 : 0);
  const rtl = () => (trackRef.current ? getComputedStyle(trackRef.current).direction === 'rtl' : false);

  const down = (e: React.PointerEvent) => {
    if (disabled || done) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    start.current = e.clientX - x * (rtl() ? -1 : 1);
    setDrag(true);
  };
  const move = (e: React.PointerEvent) => {
    if (!drag) return;
    const raw = (e.clientX - start.current) * (rtl() ? -1 : 1);
    setX(Math.max(0, Math.min(max(), raw)));
  };
  const up = async () => {
    if (!drag) return;
    setDrag(false);
    if (x >= max() * 0.9) {
      setX(max());
      setDone(true);
      try { await onConfirm(); } finally {
        window.setTimeout(() => { setDone(false); setX(0); }, 700);
      }
    } else {
      setX(0);
    }
  };
  const fill = tone === 'red' ? 'bg-red-600/60' : 'bg-blue-600/60';
  const knobCls = tone === 'red' ? 'bg-red-500' : 'bg-blue-500';

  return (
    <div ref={trackRef} className={`relative h-11 select-none overflow-hidden rounded-full border border-slate-700 bg-slate-900 ${disabled ? 'opacity-50' : ''}`} style={{ touchAction: 'none' }}>
      <div className={`absolute inset-y-0 start-0 ${fill}`} style={{ width: x + knob, transition: drag ? 'none' : 'width 0.3s' }} />
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-300">{label}</span>
      <div
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className={`absolute top-0.5 flex h-10 w-10 cursor-grab items-center justify-center rounded-full text-white shadow ${knobCls}`}
        style={{ insetInlineStart: 2 + x, transition: drag ? 'none' : 'inset-inline-start 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
      >
        {done ? <Check className="h-5 w-5 fx-pop" /> : <ChevronsRight className="h-5 w-5 rtl:rotate-180" />}
      </div>
    </div>
  );
};
