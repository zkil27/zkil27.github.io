declare module 'troika-three-text' {
  import type { Material, Mesh, Color } from 'three';
  export interface TextRenderInfo {
    caretPositions: Float32Array;
    blockBounds: [number, number, number, number];
    visibleBounds: [number, number, number, number];
    capHeight?: number;
  }
  export class Text extends Mesh {
    text: string;
    font: string | null;
    fontSize: number;
    letterSpacing: number;
    lineHeight: number | 'normal';
    anchorX: number | 'left' | 'center' | 'right' | string;
    anchorY: number | 'top' | 'top-baseline' | 'top-cap' | 'top-ex' | 'middle' | 'bottom-baseline' | 'bottom' | string;
    color: number | string | Color | null;
    fillOpacity: number;
    sdfGlyphSize: number | null;
    material: Material;
    textRenderInfo: TextRenderInfo | null;
    sync(cb?: () => void): void;
    dispose(): void;
  }
  export function preloadFont(opts: { font: string; characters?: string }, cb: () => void): void;
}
