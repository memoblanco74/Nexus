import React from 'react';

const Digit: React.FC<{ d: number }> = ({ d }) => (
  <span className="relative inline-block overflow-hidden align-bottom" style={{ height: '1em', lineHeight: '1em', width: '0.62em' }}>
    <span className="absolute inset-x-0 top-0 flex flex-col" style={{ transform: `translateY(${-d}em)`, transition: 'transform 0.7s cubic-bezier(0.22, 1, 0.36, 1)' }}>
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
        <span key={n} className="block text-center" style={{ height: '1em', lineHeight: '1em' }}>{n}</span>
      ))}
    </span>
  </span>
);

export const Odometer: React.FC<{ value: string | number; className?: string }> = ({ value, className = '' }) => {
  const chars = String(value).split('');
  return (
    <span dir="ltr" className={`inline-flex items-end tabular-nums ${className}`} style={{ lineHeight: '1em' }} aria-label={String(value)}>
      {chars.map((c, i) => (/\d/.test(c) ? <Digit key={`${chars.length - i}`} d={Number(c)} /> : <span key={`${chars.length - i}`} style={{ lineHeight: '1em' }}>{c}</span>))}
    </span>
  );
};
