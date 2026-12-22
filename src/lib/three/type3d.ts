/**
 * 3D type: the hero "ESCUETA" and the world titles "Design" and "Code" as troika SDF text,
 * one mesh per letter so letters can move in depth. Laid out once as a whole word (for kerning
 * and tracking), then split at the caret positions. Inter Tight 600, tracking −0.045em.
 * The DOM twins stay in the page for screen readers and search.
 */
import * as THREE from 'three';
import { Text } from 'troika-three-text';

export interface Letter {
  mesh: Text;
  /** rest position in the word's own space */
  x: number;
  w: number;
  /** live offsets (world units, radians) */
  off: THREE.Vector3;
  rot: THREE.Euler;
}

function synced(t: Text) {
  return new Promise<void>((r) => t.sync(r));
}

export class Word3D {
  readonly group = new THREE.Group();
  readonly letters: Letter[] = [];
  width = 0;
  capH = 0;
  private mats: THREE.MeshBasicMaterial[] = [];

  private constructor(
    readonly text: string,
    readonly size: number,
  ) {}

  static async create(text: string, size: number, font: string, color: THREE.Color) {
    const w = new Word3D(text, size);
    const base = (t: Text) => {
      t.font = font;
      t.fontSize = size;
      t.letterSpacing = -0.045;
      t.anchorY = 'bottom-baseline';
      t.sdfGlyphSize = 64;
      const m = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true });
      w.mats.push(m);
      t.material = m;
      t.color = color.getHex();
    };
    const whole = new Text();
    base(whole);
    whole.text = text;
    whole.anchorX = 'center';
    await synced(whole);
    const info = whole.textRenderInfo!;
    const cp = info.caretPositions;
    const [x0, , x1] = info.blockBounds;
    w.width = x1 - x0;
    w.capH = info.capHeight ?? size * 0.727;
    await Promise.all(
      [...text].map(async (ch, i) => {
        const t = new Text();
        base(t);
        t.text = ch;
        t.anchorX = 'left';
        t.letterSpacing = 0;
        const x = cp[i * 4];
        const lw = cp[i * 4 + 1] - x;
        await synced(t);
        // the letter's own pivot is its centre, so it can turn in place
        const pivot = new THREE.Group();
        t.position.set(-lw / 2, -w.capH / 2, 0);
        pivot.add(t);
        pivot.position.set(x + lw / 2, 0, 0);
        w.group.add(pivot);
        w.letters[i] = { mesh: t, x: x + lw / 2, w: lw, off: new THREE.Vector3(), rot: new THREE.Euler() };
      }),
    );
    whole.dispose();
    (whole.material as THREE.Material).dispose();
    return w;
  }

  /** centre of letter i's counter (for the U), in the word's space */
  counter(i: number) {
    const l = this.letters[i];
    return new THREE.Vector3(l.x, this.capH * 0.08, 0);
  }

  setColor(c: THREE.Color, opacity = 1) {
    for (const m of this.mats) {
      m.color.copy(c);
      m.opacity = opacity;
    }
    for (const l of this.letters) l.mesh.color = c.getHex();
  }

  /** push the live offsets onto the letter pivots */
  apply() {
    for (const l of this.letters) {
      const p = l.mesh.parent!;
      p.position.set(l.x + l.off.x, l.off.y, l.off.z);
      p.rotation.copy(l.rot);
    }
  }

  dispose() {
    for (const l of this.letters) l.mesh.dispose();
    for (const m of this.mats) m.dispose();
  }
}
