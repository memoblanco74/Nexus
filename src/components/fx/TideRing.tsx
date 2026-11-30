import React from 'react';

export const TideRing: React.FC<{ percent: number; size?: number; label?: string }> = ({ percent, size = 84, label }) => {
  const p = Math.max(0, Math.min(100, percent));
  const y = size * (1 - p / 100);
  const w = size * 2;
  const wave = (amp: number) => `M0 ${amp} Q ${size * 0.25} 0 ${size * 0.5} ${amp} T ${size} ${amp} T ${size * 1.5} ${amp} T ${w} ${amp} V ${size * 2} H0 Z`;
  const id = React.useId().replace(/:/g, '');
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-hidden rounded-full bg-slate-900 ring-1 ring-slate-700">
        <clipPath id={`c${id}`}><circle cx={size / 2} cy={size / 2} r={size / 2} /></clipPath>
        <g clipPath={`url(#c${id})`}>
          <g style={{ transform: `translateY(${y}px)`, transition: 'transform 1s cubic-bezier(0.22, 1, 0.36, 1)' }}>
            <g style={{ animation: 'fx-wave 5s linear infinite' }}><path d={wave(6)} fill="#64748b" opacity="0.55" /></g>
            <g style={{ animation: 'fx-wave 3.2s linear infinite' }}><path d={wave(4)} fill="#3b82f6" opacity="0.9" /></g>
          </g>
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
        <span className="text-sm font-extrabold drop-shadow">{Math.round(p)}%</span>
        {label && <span className="text-[9px] opacity-80">{label}</span>}
      </div>
    </div>
  );
};
