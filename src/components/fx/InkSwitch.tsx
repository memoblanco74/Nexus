import React, { useEffect, useRef, useState } from 'react';

export const InkSwitch: React.FC<{ checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: string }> = ({ checked, onChange, disabled, label }) => {
  const [moving, setMoving] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setMoving(true);
    const t = window.setTimeout(() => setMoving(false), 400);
    return () => window.clearTimeout(t);
  }, [checked]);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 overflow-hidden rounded-full border transition-colors duration-300 disabled:opacity-50 ${checked ? 'border-blue-500 bg-blue-600' : 'border-slate-600 bg-slate-800'}`}
    >
      <span className="absolute top-1/2 h-4 -translate-y-1/2 rounded-full bg-white shadow" style={{ width: moving ? 26 : 16, insetInlineStart: checked ? (moving ? 15 : 24) : 3, transition: 'inset-inline-start 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), width 0.2s ease' }} />
    </button>
  );
};
