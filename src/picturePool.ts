/**
 * iPhone / iPad: sprites without the memory that crashed Safari.
 *
 * What WebKit does with an <img> that is drawn onto a canvas (measured with Safari's own engine on a Mac, 540 sprites,
 * 200 MB unpacked): the page keeps the unpacked picture AND the graphics process keeps a second copy (430 MB together),
 * and dropping the element gives at best the first one back; the second stays for good. With every fighter drawn once at
 * each loading screen the game stood at 600 to 1000 MB, 1300 and more while loading, and Safari closed the page.
 * An ImageBitmap of the same file is held once, looks the same, and close() returns all of it.
 *
 * So there the sprite bank keeps its <img> elements only packed (never drawn, they cost next to nothing) and draws
 * bitmaps from here: made for the fighters of the stage, closed when the stage no longer needs them. A picture that is
 * asked for before its bitmap is ready is drawn from its element as before, so nothing is ever missing on screen.
 */
import { isAppleMobile } from './graphicsSettings';

export const LEAN_PICTURES = isAppleMobile() && typeof createImageBitmap === 'function';
const MB = 1048576;
/** above this the pictures not drawn for a while go */
export const POOL_LIMIT_MB = 120;
const UNUSED_MS = 20000;
const AT_ONCE = 6;

// Drawing a closed bitmap throws and would end the frame. Whoever still holds one (a cutscene that took its picture at
// the start) simply draws nothing.
if (LEAN_PICTURES && typeof CanvasRenderingContext2D !== 'undefined') {
  const P = CanvasRenderingContext2D.prototype as unknown as { drawImage: (...a: unknown[]) => void };
  const draw = P.drawImage;
  P.drawImage = function (this: unknown, ...a: unknown[]) {
    if ((a[0] as ImageBitmap | null)?.width === 0 && a[0] instanceof ImageBitmap) return;
    draw.apply(this, a);
  };
}

/** what the drawing code reads of a picture (it never learns that this one is a bitmap) */
type Pic = HTMLImageElement;

interface Held {
  pic: Pic;
  bitmap: ImageBitmap;
  bytes: number;
  used: number;
}

/** sprites that belong together (a fighter's folder) are fetched together; the loose ones of the main folder are not */
export function pictureGroup(name: string): string {
  const i = name.lastIndexOf('/');
  const g = i < 0 ? '' : name.slice(0, i);
  return g === 'props' || g === 'special' || g === 'chitwan' ? '' : g;
}

/** a bitmap that answers like an <img> */
function dress(b: ImageBitmap, src: string): Pic {
  Object.defineProperties(b, {
    naturalWidth: { value: b.width },
    naturalHeight: { value: b.height },
    complete: { value: true },
    src: { value: src },
  });
  return b as unknown as Pic;
}

export type MakeBitmap = (src: string) => Promise<ImageBitmap>;
const fromFile: MakeBitmap = (src) =>
  fetch(src)
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(src))))
    .then((b) => createImageBitmap(b));

export class PicturePool {
  private held = new Map<string, Held>();
  private groups = new Set<string>();
  private queue: string[] = [];
  private waiting = new Set<string>();
  /** could not be made into a bitmap: not tried again */
  private failed = new Set<string>();
  private running = 0;
  private bytes = 0;
  private round = 0;
  private idle: Array<() => void> = [];

  constructor(
    private names: () => Iterable<string>,
    private srcOf: (name: string) => string | undefined,
    private make: MakeBitmap = fromFile,
    private limit = POOL_LIMIT_MB * MB,
    private now: () => number = () => performance.now()
  ) {}

  get megabytes(): number {
    return this.bytes / MB;
  }

  /** the picture if it is here; if not it is on its way (with its whole group the first time) */
  get(name: string): Pic | undefined {
    const h = this.held.get(name);
    if (h) {
      h.used = this.now();
      return h.pic;
    }
    const g = pictureGroup(name);
    this.ask(name);
    if (g && !this.groups.has(g)) this.addGroup(g);
    this.pump();
    return undefined;
  }

  private addGroup(g: string): void {
    this.groups.add(g);
    for (const n of this.names()) if (pictureGroup(n) === g) this.ask(n);
  }

  private ask(name: string): void {
    if (this.held.has(name) || this.waiting.has(name) || this.failed.has(name)) return;
    this.waiting.add(name);
    this.queue.push(name);
  }

  /** A stage starts: these groups are made ready, all others closed at once (nothing is being drawn now). */
  stage(groups: Iterable<string>): Promise<void> {
    const keep = new Set(groups);
    this.round++;
    for (const [n, h] of this.held) if (!keep.has(pictureGroup(n))) this.close(n, h);
    for (const n of this.queue) this.waiting.delete(n);
    this.queue = [];
    this.groups.clear();
    for (const g of keep) this.addGroup(g);
    this.pump();
    return this.waiting.size ? new Promise((r) => this.idle.push(r)) : Promise.resolve();
  }

  private close(name: string, h: Held): void {
    this.held.delete(name);
    this.bytes -= h.bytes;
    h.bitmap.close();
  }

  private pump(): void {
    while (this.running < AT_ONCE && this.queue.length) {
      const name = this.queue.shift()!;
      const src = this.srcOf(name);
      if (!src) {
        this.waiting.delete(name);
        continue;
      }
      const round = this.round;
      this.running++;
      this.make(src)
        .then(
          (b) => {
            // (asked for by a stage that is over)
            if (this.held.has(name) || (round !== this.round && !this.groups.has(pictureGroup(name)))) return b.close();
            const bytes = b.width * b.height * 4;
            this.held.set(name, { pic: dress(b, src), bitmap: b, bytes, used: this.now() });
            this.bytes += bytes;
            if (this.bytes > this.limit) this.trim();
          },
          () => void this.failed.add(name) // (then its element goes on being drawn)
        )
        .finally(() => {
          this.waiting.delete(name);
          this.running--;
          this.pump();
        });
    }
    if (!this.running && !this.queue.length) for (const r of this.idle.splice(0)) r();
  }

  /** longest not drawn first; never one that was drawn in the last seconds */
  private trim(): void {
    const t = this.now();
    for (const [n, h] of [...this.held].sort((a, b) => a[1].used - b[1].used)) {
      if (this.bytes <= this.limit || t - h.used < UNUSED_MS) return;
      this.close(n, h);
    }
  }

  /** The GPU was reset: bitmaps may have come back blank, so the same groups are made again (the elements draw meanwhile). */
  renew(): void {
    void this.stage([...this.groups]);
    for (const [n, h] of [...this.held]) this.close(n, h);
    for (const g of [...this.groups]) this.addGroup(g);
    this.pump();
  }

  /** everything goes (a section that draws none of these begins) */
  clear(): void {
    void this.stage([]);
  }
}
