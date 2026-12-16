/**
 * Print font size for bills and KOTs in the desktop app. 1 = the sizes the web POS screens use.
 * The ticket now fills the printer's 72 mm page instead of being squeezed in from 80 mm, so 0.9
 * keeps the printed text the same size as before. Raise it for bigger text, lower it for smaller.
 */
export const PRINT_FONT_SCALE = 0.9

/** Scales a pixel font size for printing, in half-pixel steps. */
export const fs = (px: number): number => Math.round(px * PRINT_FONT_SCALE * 2) / 2
