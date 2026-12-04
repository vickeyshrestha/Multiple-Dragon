import * as THREE from 'three';

export interface RainDrop3DInput {
  x: number;
  y: number;
  len: number;
  dx: number;
  z: number;
}

const MAX_DROPS = 900;

/**
 * MAXIMUM-tier refractive rain: foreground drops rendered as elongated capsule meshes in ONE draw call
 * (THREE.InstancedMesh). Each droplet samples a snapshot of the already-drawn game frame through its
 * surface normal (water IOR ~1.333 lens inversion) and adds a sun/moon rim highlight, so drops visibly
 * refract the sky, street lights and stage colours behind them.
 *
 * MeshPhysicalMaterial transmission only refracts objects inside the Three.js scene; this game's stage
 * and characters are drawn on a 2D canvas, so a custom ShaderMaterial samples that canvas instead.
 */
export class RainDrops3D {
  public readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(0, 1, 0, -1, -50, 50);
  private mesh: THREE.InstancedMesh | null = null;
  private material: THREE.ShaderMaterial | null = null;
  private bgTex: THREE.CanvasTexture | null = null;
  private bgSource: HTMLCanvasElement | null = null;
  private w = 0;
  private h = 0;
  private tmpObj = new THREE.Object3D();

  constructor() {
    this.canvas = document.createElement('canvas');
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, premultipliedAlpha: true });
      this.renderer.setPixelRatio(1);
      this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      this.renderer.setClearColor(0x000000, 0);
    } catch {
      this.renderer = null;
      return;
    }
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uBg: { value: null },
        uRes: { value: new THREE.Vector2(1, 1) },
        uLight: { value: new THREE.Color(0xffe6b0) },
      },
      vertexShader: `
        varying vec3 vN;
        void main() {
          vN = normalize(mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uBg;
        uniform vec2 uRes;
        uniform vec3 uLight;
        varying vec3 vN;
        void main() {
          vec3 n = normalize(vN);
          vec2 uv = gl_FragCoord.xy / uRes;
          // Water-drop lens (IOR 1.333): inverted, magnified sample of what is behind the drop
          vec2 refr = uv - n.xy * 0.05;
          vec3 bg = texture2D(uBg, clamp(refr, 0.0, 1.0)).rgb;
          float rim = pow(1.0 - abs(n.z), 2.2);
          float spec = pow(max(dot(n, normalize(vec3(0.45, 0.6, 0.66))), 0.0), 36.0);
          vec3 col = bg * 1.1 + vec3(0.05, 0.07, 0.09) + uLight * (rim * 0.55 + spec * 1.4);
          float a = 0.6 + rim * 0.35;
          gl_FragColor = vec4(col * a, a);
        }
      `,
    });
    // Elongated teardrop/capsule: radius 0.5, straight length 1 => 2 units tall before instance scaling
    const geo = new THREE.CapsuleGeometry(0.5, 1, 3, 8);
    this.mesh = new THREE.InstancedMesh(geo, this.material, MAX_DROPS);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.scene.add(this.mesh);
  }

  private ensureSize(w: number, h: number): void {
    if (!this.renderer || (w === this.w && h === this.h)) return;
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.left = 0;
    this.camera.right = w;
    this.camera.top = 0;
    this.camera.bottom = -h;
    this.camera.updateProjectionMatrix();
    if (this.material) this.material.uniforms.uRes.value.set(w, h);
  }

  /**
   * Render the given foreground drops refracting `background` (the game canvas as drawn so far).
   * Returns the overlay canvas to composite at (0, 0, w, h), or null if WebGL is unavailable.
   */
  public render(drops: RainDrop3DInput[], background: HTMLCanvasElement, w: number, h: number, lightColor: number): HTMLCanvasElement | null {
    if (!this.renderer || !this.mesh || !this.material) return null;
    this.ensureSize(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));

    if (this.bgSource !== background || !this.bgTex) {
      this.bgTex?.dispose();
      this.bgTex = new THREE.CanvasTexture(background);
      this.bgTex.generateMipmaps = false;
      this.bgTex.minFilter = THREE.LinearFilter;
      this.bgTex.magFilter = THREE.LinearFilter;
      this.bgTex.colorSpace = THREE.NoColorSpace;
      this.bgSource = background;
      this.material.uniforms.uBg.value = this.bgTex;
    }
    this.bgTex.needsUpdate = true; // snapshot of the current frame
    this.material.uniforms.uLight.value.setHex(lightColor);

    const n = Math.min(MAX_DROPS, drops.length);
    const o = this.tmpObj;
    for (let i = 0; i < n; i++) {
      const d = drops[i];
      o.position.set(d.x + d.dx * 0.5, -(d.y + d.len * 0.5), 0);
      o.rotation.set(0, 0, Math.atan2(d.dx, d.len));
      o.scale.set(1.6 + d.z * 2.4, Math.max(4, d.len) * 0.5, 1.6 + d.z * 2.4);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    return this.canvas;
  }

  public dispose(): void {
    this.mesh?.geometry.dispose();
    this.material?.dispose();
    this.bgTex?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
