import type { VultureClip } from './vulture3d';

/** The clips being mixed: a new one fades in over all the others, so a change never snaps. */
export class ClipMix<C extends string = VultureClip> {
  layers: Array<{ clip: C; time: number; weight: number; rate: number; once: boolean }>;
  private fade = 0.3;

  constructor(first: C = 'Flying' as C) {
    this.layers = [{ clip: first, time: 0, weight: 1, rate: 1, once: false }];
  }

  get clip(): C {
    return this.layers[this.layers.length - 1].clip;
  }

  /** seconds into the current clip */
  get time(): number {
    return this.layers[this.layers.length - 1].time;
  }

  play(clip: C, o: { rate?: number; fade?: number; from?: number; once?: boolean; restart?: boolean } = {}): void {
    const cur = this.layers[this.layers.length - 1];
    if (cur.clip === clip) {
      cur.rate = o.rate ?? 1;
      if (o.restart) cur.time = o.from ?? 0;
      return;
    }
    const i = this.layers.findIndex((l) => l.clip === clip);
    const old = i >= 0 ? this.layers.splice(i, 1)[0] : null; // (still fading out: carry on from there)
    this.layers.push({ clip, time: o.from ?? (o.once ? 0 : old?.time ?? 0), weight: old?.weight ?? 0, rate: o.rate ?? 1, once: !!o.once });
    this.fade = Math.max(0.05, o.fade ?? 0.3);
  }

  update(dt: number): void {
    const cur = this.layers[this.layers.length - 1];
    for (const l of this.layers) l.time += dt * l.rate;
    const w = Math.min(1, cur.weight + dt / this.fade);
    const rest = 1 - cur.weight;
    for (const l of this.layers) if (l !== cur) l.weight *= rest > 0 ? (1 - w) / rest : 0;
    cur.weight = w;
    this.layers = this.layers.filter((l) => l === cur || l.weight > 0.004);
  }
}
