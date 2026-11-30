import React from 'react';

export const Spinner: React.FC<{ size?: number; className?: string }> = ({ size = 16, className = '' }) => {
  const stroke = Math.max(2, Math.round(size / 8));
  return (
    <span className={`relative inline-block shrink-0 ${className}`} style={{ width: size, height: size }} role="status" aria-label="loading">
      <span className="absolute inset-0 rounded-full border-current opacity-25" style={{ borderWidth: stroke, borderStyle: 'solid' }} />
      <span className="absolute inset-0" style={{ animation: 'fx-revolve 1s linear infinite' }}>
        <span className="absolute left-1/2 top-0 -translate-x-1/2 rounded-full bg-current" style={{ width: stroke * 1.6, height: stroke * 1.6 }} />
      </span>
    </span>
  );
};
