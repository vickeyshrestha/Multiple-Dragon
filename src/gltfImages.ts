/**
 * Every glTF model's textures load as plain <img> images instead of ImageBitmaps.
 *
 * three.js's GLTFLoader decodes textures into ImageBitmaps (Safari 17+, Chrome, Firefox). On iPhones those live in
 * Safari's GPU process: when it resets under memory pressure (the "glitch" that also wipes canvases and audio) the
 * bitmaps come back empty. The engine then rebuilds every 3D renderer, but re-uploading wiped bitmaps paints the
 * helicopter, tanks, alien ship, mini-boss vehicles... plain black until a page refresh. An <img> keeps its own
 * decoded copy, so a rebuilt renderer gets the real textures back.
 *
 * Side-effect module: import it once at startup (main.ts).
 */
import { TextureLoader } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

type ParserLike = { textureLoader: unknown; options: { manager?: unknown; crossOrigin?: string; requestHeader?: Record<string, string> } };
const patched = new WeakSet<object>();
const proto = GLTFLoader.prototype as unknown as {
  parse: (...args: unknown[]) => unknown;
  register: (cb: (parser: ParserLike) => { name: string }) => unknown;
};
const origParse = proto.parse;
proto.parse = function (this: object, ...args: unknown[]) {
  if (!patched.has(this)) {
    patched.add(this);
    (this as typeof proto).register((parser) => {
      const tl = new TextureLoader(parser.options.manager as ConstructorParameters<typeof TextureLoader>[0]);
      tl.setCrossOrigin(parser.options.crossOrigin ?? 'anonymous');
      if (parser.options.requestHeader) tl.setRequestHeader(parser.options.requestHeader);
      parser.textureLoader = tl;
      return { name: 'INJURED_DRAGONS_img_textures' };
    });
  }
  return origParse.apply(this, args);
};
