export type PaletteKey = 'classic' | 'teal' | 'lavender' | 'coral' | 'sage' | 'indigo' | 'gold';

export const PALETTES: { key: PaletteKey; ar: string; en: string; dot: [string, string] }[] = [
  { key: 'classic', ar: 'الكلاسيكي', en: 'Classic', dot: ['#3b82f6', '#22d3ee'] },
  { key: 'teal', ar: 'تركواز هادئ', en: 'Calm Teal', dot: ['#14b8a6', '#5eead4'] },
  { key: 'lavender', ar: 'لافندر ناعم', en: 'Soft Lavender', dot: ['#8b5cf6', '#c4b5fd'] },
  { key: 'coral', ar: 'مرجاني دافئ', en: 'Warm Coral', dot: ['#f43f5e', '#fda4af'] },
  { key: 'sage', ar: 'أخضر مريمية', en: 'Sage Green', dot: ['#22c55e', '#86efac'] },
  { key: 'indigo', ar: 'نيلي عصري', en: 'Modern Indigo', dot: ['#6366f1', '#a5b4fc'] },
  { key: 'gold', ar: 'ذهبي دافئ', en: 'Warm Gold', dot: ['#f59e0b', '#fcd34d'] },
];

export const isPalette = (v: unknown): v is PaletteKey => PALETTES.some((p) => p.key === v);

export const applyPalette = (key: PaletteKey) => {
  const root = document.documentElement;
  if (key === 'classic') root.removeAttribute('data-palette');
  else root.setAttribute('data-palette', key);
};
