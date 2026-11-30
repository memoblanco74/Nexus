import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';

export const SendPlane: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => {
  const ref = useRef<SVGSVGElement>(null);
  const [fly, setFly] = useState(false);
  useEffect(() => {
    const btn = ref.current?.closest('button');
    if (!btn) return;
    const go = () => setFly(true);
    btn.addEventListener('click', go);
    return () => btn.removeEventListener('click', go);
  }, []);
  return <Send ref={ref} className={`${className} ${fly ? 'fx-fly' : ''}`} onAnimationEnd={() => setFly(false)} />;
};
