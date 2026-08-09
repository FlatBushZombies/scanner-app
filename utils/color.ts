/** Lightens (positive percent) or darkens (negative percent) a #rrggbb color. */
export function shadeColor(hex: string, percent: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const amount = Math.round(2.55 * percent);

  const channel = (shift: number) => {
    const value = (num >> shift) & 0xff;
    return Math.max(0, Math.min(255, value + amount));
  };

  const r = channel(16);
  const g = channel(8);
  const b = channel(0);

  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}
