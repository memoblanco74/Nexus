import React, { useEffect, useRef, useState } from 'react';

export const WormBar: React.FC<{ index: number; total: number }> = ({ index, total }) => {
  const prev = useRef(index);
  const [span, setSpan] = useState({ a: index, b: index });
  useEffect(() => {
    const from = prev.current;
    prev.current = index;
    if (from === index) return;
    setSpan({ a: Math.min(from, index), b: Math.max(from, index) });
    const t = window.setTimeout(() => setSpan({ a: index, b: index }), 220);
    return () => window.clearTimeout(t);
  }, [index]);
  const w = 100 / total;
  return (
    <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-800" dir="ltr">
      <span className="absolute top-0 h-full rounded-full bg-blue-500" style={{ left: `${span.a * w}%`, width: `${(span.b - span.a + 1) * w}%`, transition: 'left 0.3s cubic-bezier(0.22, 1, 0.36, 1), width 0.3s cubic-bezier(0.22, 1, 0.36, 1)' }} />
    </div>
  );
};
