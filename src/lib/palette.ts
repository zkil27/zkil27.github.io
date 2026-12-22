/** The two worlds' colours as hex. Three-free, so the 2D signature layer and the brand page can share them. */
export const HEX = { bgD: '#f1efea', bgC: '#0b0b0d', fgD: '#141416', fgC: '#eceae6', lav: '#b79cff' };

/** '#rrggbb' to [r, g, b] in 0..1 (sRGB, no conversion) */
export const rgb01 = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
