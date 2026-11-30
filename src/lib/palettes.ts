export type PaletteKey = 'classic' | 'glass' | 'teal' | 'lavender' | 'coral' | 'sage' | 'indigo' | 'gold';

export const PALETTES: { key: PaletteKey; ar: string; en: string; dot: [string, string] }[] = [
  { key: 'classic', ar: 'الكلاسيكي', en: 'Classic', dot: ['#3b82f6', '#22d3ee'] },
  { key: 'glass', ar: 'زجاجي شفاف', en: 'Frosted glass', dot: ['#1d4f9c', '#c2562a'] },
  { key: 'teal', ar: 'تركواز هادئ', en: 'Calm Teal', dot: ['#14b8a6', '#5eead4'] },
  { key: 'lavender', ar: 'لافندر ناعم', en: 'Soft Lavender', dot: ['#8b5cf6', '#c4b5fd'] },
  { key: 'coral', ar: 'مرجاني دافئ', en: 'Warm Coral', dot: ['#f43f5e', '#fda4af'] },
  { key: 'sage', ar: 'أخضر مريمية', en: 'Sage Green', dot: ['#22c55e', '#86efac'] },
  { key: 'indigo', ar: 'نيلي عصري', en: 'Modern Indigo', dot: ['#6366f1', '#a5b4fc'] },
  { key: 'gold', ar: 'ذهبي دافئ', en: 'Warm Gold', dot: ['#f59e0b', '#fcd34d'] },
];

export const DEFAULT_PALETTE: PaletteKey = 'glass';

export const isPalette = (v: unknown): v is PaletteKey => PALETTES.some((p) => p.key === v);

export const applyPalette = (key: PaletteKey) => {
  const root = document.documentElement;
  try {
    if ((navigator.hardwareConcurrency || 8) <= 4) root.classList.add('nx-lite');
  } catch { /* ignore */ }
  if (key === 'classic') root.removeAttribute('data-palette');
  else root.setAttribute('data-palette', key);
};
