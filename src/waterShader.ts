/**
 * Retro 320x180 WebGL GLSL Water Shader for Stage 2 (Pokhara) & Stage 4 (Chitwan).
 * Renders two scrolling perspective-compressed noise layers, harsh pixelated specular
 * shimmer glints, and a 3-stage soft shoreline blend (wet ground -> alpha lap -> foam).
 */
export class RetroWaterShader {
  public readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  public isContextLost(): boolean {
    return !!this.gl?.isContextLost();
  }
  private program: WebGLProgram | null = null;
  private uTime: WebGLUniformLocation | null = null;
  private uCamX: WebGLUniformLocation | null = null;
  private uShoreY0: WebGLUniformLocation | null = null;
  private uShoreY1: WebGLUniformLocation | null = null;
  private uShoreStartU: WebGLUniformLocation | null = null;
  private uShoreEndU: WebGLUniformLocation | null = null;
  private uMode: WebGLUniformLocation | null = null;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 320;
    this.canvas.height = 180;
    this.initGL();
  }

  private initGL(): void {
    const gl = this.canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: false });
    if (!gl) return;

    const vsSrc = `
      attribute vec2 a_pos;
      varying vec2 v_uv;
      void main() {
        v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
        gl_Position = vec4(a_pos, 0.0, 1.0);
      }
    `;

    const fsSrc = `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif
      varying vec2 v_uv;
      uniform float u_time;
      uniform float u_camX;
      uniform float u_shoreY0;
      uniform float u_shoreY1;
      uniform float u_shoreStartU;
      uniform float u_shoreEndU;
      uniform float u_mode; // 0 = legacy retro, 1 = Chitwan river HQ, 2 = Phewa lake HQ, 3 = distant lake band, 4 = distant river band

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      // ---- Chitwan high-quality water helpers ----
      float waveHeight(vec2 p, float t) {
        float h = noise(p * vec2(5.0, 12.0) + vec2(t * 0.32, t * 0.10)) * 0.50;
        h += noise(p * vec2(11.0, 25.0) + vec2(-t * 0.45, t * 0.18)) * 0.30;
        h += noise(p * vec2(24.0, 54.0) + vec2(t * 0.85, -t * 0.27)) * 0.20;
        return h;
      }

      // Cellular riverbed pebbles: x = edge distance, y = per-stone shade id
      vec2 pebbles(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        float d1 = 8.0;
        float d2 = 8.0;
        float id = 0.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y));
            vec2 o = vec2(hash21(i + g), hash21(i + g + 17.31));
            float d = length(g + o * 0.85 - f);
            if (d < d1) {
              d2 = d1;
              d1 = d;
              id = hash21(i + g + 5.17);
            } else if (d < d2) {
              d2 = d;
            }
          }
        }
        return vec2(d2 - d1, id);
      }

      vec4 chitwanWater(float dist) {
        float t = u_time;
        vec2 worldUv = vec2(v_uv.x + u_camX, v_uv.y);
        // Perspective: farther (top) water compresses, nearer (bottom) water spreads out
        vec2 p = vec2(worldUv.x * 1.5, worldUv.y * (1.1 + v_uv.y * 0.9));

        // Multi-layer animated surface normals from a 3-octave scrolling height field
        float e = 0.0035;
        float h0 = waveHeight(p, t);
        float hx = waveHeight(p + vec2(e, 0.0), t) - h0;
        float hy = waveHeight(p + vec2(0.0, e), t) - h0;
        vec3 n = normalize(vec3(-hx * 55.0, -hy * 55.0, 1.0));

        float depthMix = clamp(dist * 3.2, 0.0, 1.0);

        // Refracted riverbed pebbles (visible in shallows, fading with depth)
        vec2 refr = n.xy * (0.018 * (1.0 - depthMix * 0.6));
        vec2 bedUv = (worldUv + refr) * vec2(34.0, 22.0 + v_uv.y * 30.0);
        vec2 pb = pebbles(bedUv);
        vec3 bedCol = mix(vec3(0.36, 0.31, 0.22), vec3(0.64, 0.58, 0.46), pb.y);
        bedCol *= 0.62 + 0.38 * smoothstep(0.0, 0.14, pb.x);
        float caustic = smoothstep(0.58, 0.82, noise(p * vec2(26.0, 46.0) + n.xy * 3.5 + vec2(t * 0.5, -t * 0.35)));
        bedCol += vec3(0.55, 0.62, 0.45) * caustic * (1.0 - depthMix) * 0.45;

        // Depth-graded absorption: Chitwan turquoise -> emerald -> teal; Phewa Lake aqua -> lake blue -> deep navy
        bool lake = u_mode > 1.5;
        vec3 shallowCol = lake ? vec3(0.16, 0.66, 0.86) : vec3(0.12, 0.72, 0.68);
        vec3 midCol = lake ? vec3(0.06, 0.40, 0.66) : vec3(0.05, 0.50, 0.42);
        vec3 deepCol = lake ? vec3(0.03, 0.18, 0.36) : vec3(0.03, 0.24, 0.28);
        vec3 waterCol = depthMix < 0.5 ? mix(shallowCol, midCol, depthMix * 2.0) : mix(midCol, deepCol, depthMix * 2.0 - 1.0);
        vec3 col = mix(bedCol, waterCol, 0.30 + depthMix * 0.62);

        // Fresnel sky reflection + crisp sunlit specular highlights (sun upper-right)
        vec3 V = normalize(vec3(0.0, -0.45, 0.89));
        vec3 L = normalize(vec3(0.42, -0.62, 0.66));
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 4.0);
        col = mix(col, vec3(0.72, 0.87, 0.95), clamp(fres * 0.55, 0.0, 0.5));
        vec3 R = reflect(-L, n);
        float rv = max(dot(R, V), 0.0);
        col += vec3(1.0, 0.97, 0.86) * (pow(rv, 140.0) * 2.4 + pow(rv, 22.0) * 0.18);

        // Soft animated shoreline foam along the riverbank edge
        float foamW = 0.026 + noise(vec2(worldUv.x * 30.0 + t * 0.9, t * 0.6)) * 0.022;
        if (dist < foamW) {
          float fade = 1.0 - dist / foamW;
          float foam = smoothstep(0.42, 0.62, noise(vec2(worldUv.x * 70.0 - t * 1.3, dist * 160.0 + t * 0.9)));
          col = mix(col, vec3(0.95, 0.99, 1.0), clamp(foam * fade * 0.85 + fade * fade * 0.3, 0.0, 1.0));
        }

        float alpha = smoothstep(0.0, 0.022, dist) * mix(0.74, 0.93, depthMix);
        return vec4(col, alpha);
      }

      // Distant background water band (modes 3/4). v_uv.y: 0 = far waterline, 1 = near edge.
      // Alpha is low where the surface is most reflective (grazing angle, far away) so the mirrored
      // scenery drawn underneath by the engine reads as the reflection.
      vec4 distantWater() {
        float t = u_time;
        float y = v_uv.y;
        bool lake = u_mode < 3.5;
        float depth = 1.0 / (0.07 + y);
        vec2 p = vec2((v_uv.x - 0.5) * depth * 0.55 + u_camX * 1.2, depth * 0.35);
        float e = 0.004;
        float h0 = waveHeight(p, t * 0.7);
        float hx = waveHeight(p + vec2(e, 0.0), t * 0.7) - h0;
        float hy = waveHeight(p + vec2(0.0, e), t * 0.7) - h0;
        float detail = mix(0.18, 1.0, smoothstep(0.0, 1.0, y));
        vec3 n = normalize(vec3(-hx * 40.0 * detail, -hy * 40.0 * detail, 1.0));

        vec3 nearCol = lake ? vec3(0.14, 0.42, 0.66) : vec3(0.30, 0.66, 0.86);
        vec3 farCol = lake ? vec3(0.22, 0.52, 0.74) : vec3(0.52, 0.80, 0.94);
        vec3 col = mix(farCol, nearCol, y);
        col *= 0.86 + n.y * 1.6 + n.x * 0.4;

        // Thin horizontal ripple lines catching the light, compressed with distance
        float lines = noise(vec2(p.x * 14.0 + t * 0.25, depth * 9.0 - t * 0.6));
        col += vec3(0.75, 0.85, 0.95) * smoothstep(0.78, 0.95, lines) * mix(0.35, 0.18, y);
        // Sparkling glints
        float g = noise(vec2(p.x * 40.0 - t * 0.9, depth * 22.0 + t * 1.3));
        col += vec3(1.0, 0.97, 0.88) * pow(g, 14.0) * 1.6;

        // Fresnel: far water mirrors the scenery, near water shows its own colour
        float fres = mix(0.82, 0.32, smoothstep(0.0, 1.0, y)) + n.y * 0.6;
        float alpha = clamp(1.0 - fres, 0.12, 0.85);
        // River: mostly its own light-blue colour so it reads as water against green jungle; lake: soft lift
        alpha = lake ? max(alpha, 0.30) : clamp(alpha + 0.42, 0.55, 0.92);
        // Bright waterline at the far edge, soft dark lip at the near bank
        alpha = max(alpha, (1.0 - smoothstep(0.0, 0.06, y)) * 0.55);
        col = mix(col, vec3(0.85, 0.92, 1.0), (1.0 - smoothstep(0.0, 0.06, y)) * 0.5);
        col *= 1.0 - smoothstep(0.86, 1.0, y) * 0.35;
        return vec4(col, alpha);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        v += 0.65 * noise(p);
        v += 0.35 * noise(p * 2.07 + 3.1);
        return v;
      }

      void main() {
        if (u_mode > 2.5) {
          gl_FragColor = distantWater();
          return;
        }
        // Compute shoreline Y curve in normalized [0..1] top-down screen space
        float tSlope = clamp((v_uv.x - u_shoreStartU) / max(0.001, u_shoreEndU - u_shoreStartU), 0.0, 1.0);
        float shoreY = mix(u_shoreY0, u_shoreY1, tSlope);

        // Sine-wave lapping along the shoreline
        float lap = sin(v_uv.x * 16.0 + u_camX * 2.2 + u_time * 2.6) * 0.014
                  + cos(v_uv.x * 9.0 - u_camX * 1.1 - u_time * 1.7) * 0.009
                  + sin(u_time * 1.35) * 0.016;
        float dist = v_uv.y - (shoreY + lap);

        // Stage 1: Darkened wet concrete / mud gradient band on the ground edge
        if (dist < 0.0) {
          float wetBand = 0.058;
          if (dist > -wetBand) {
            float wetRatio = 1.0 - (-dist / wetBand);
            float wetAlpha = wetRatio * wetRatio * 0.52;
            vec3 wetCol = mix(vec3(0.06, 0.05, 0.04), vec3(0.04, 0.09, 0.14), wetRatio * 0.5);
            gl_FragColor = vec4(wetCol, wetAlpha);
            return;
          }
          discard;
        }

        if (u_mode > 0.5) {
          gl_FragColor = chitwanWater(dist);
          return;
        }

        // Perspective-compressed scrolling noise layers (faking 3D depth)
        vec2 worldUv = vec2(v_uv.x + u_camX, v_uv.y);
        float perspY = 18.0 + v_uv.y * 28.0;
        vec2 uv1 = vec2(worldUv.x * 9.5 + u_time * 0.42, worldUv.y * perspY + u_time * 0.24);
        vec2 uv2 = vec2(worldUv.x * 13.0 - u_time * 0.31, worldUv.y * (perspY * 1.25) + u_time * 0.19);
        float n1 = fbm(uv1);
        float n2 = fbm(uv2);
        float combined = n1 * 0.52 + n2 * 0.48;

        // Base arcade water palette
        vec3 shallowCol = u_mode > 0.5 ? vec3(0.06, 0.62, 0.78) : vec3(0.14, 0.68, 0.94);
        vec3 deepCol    = u_mode > 0.5 ? vec3(0.05, 0.28, 0.38) : vec3(0.04, 0.26, 0.44);
        float depthMix = clamp(dist * 3.8, 0.0, 1.0);
        vec3 col = mix(shallowCol, deepCol, depthMix);
        col += vec3(0.04, 0.12, 0.16) * (combined - 0.45);

        // Specular shimmer: harsh pixelated white/cyan highlight glints where both waves peak
        float peak = n1 * n2;
        if (peak > 0.43) {
          col = vec3(0.95, 0.99, 1.0);
        } else if (peak > 0.37) {
          col = vec3(0.40, 0.92, 0.99);
        }

        // Stage 3: Frothy, pixelated animated foam along the contact edge
        float foamEdge = 0.022 + noise(vec2(worldUv.x * 36.0 + u_time * 1.8, u_time * 1.2)) * 0.018;
        if (dist < foamEdge) {
          float foamMask = step(0.32, noise(vec2(worldUv.x * 48.0 - u_time * 2.5, dist * 90.0)));
          col = mix(col, vec3(0.92, 0.98, 1.0), 0.65 + 0.35 * foamMask);
        }

        // Stage 2: Semi-transparent alpha fade at the lapping waterline
        float alpha = smoothstep(0.0, 0.032, dist);
        alpha = mix(alpha * 0.62, 0.86, depthMix);
        gl_FragColor = vec4(col, alpha);
      }
    `;

    const compile = (type: number, src: string): WebGLShader | null => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    this.gl = gl;
    this.program = prog;
    this.uTime = gl.getUniformLocation(prog, 'u_time');
    this.uCamX = gl.getUniformLocation(prog, 'u_camX');
    this.uShoreY0 = gl.getUniformLocation(prog, 'u_shoreY0');
    this.uShoreY1 = gl.getUniformLocation(prog, 'u_shoreY1');
    this.uShoreStartU = gl.getUniformLocation(prog, 'u_shoreStartU');
    this.uShoreEndU = gl.getUniformLocation(prog, 'u_shoreEndU');
    this.uMode = gl.getUniformLocation(prog, 'u_mode');
  }

  public render(
    time: number,
    camXNorm: number,
    shoreY0: number,
    shoreY1: number,
    shoreStartU: number,
    shoreEndU: number,
    mode: 0 | 1 | 2 | 3 | 4,
    size?: { w: number; h: number }
  ): boolean {
    if (!this.gl || !this.program) return false;
    const gl = this.gl;
    // HQ modes render at 640x360 for crisp detail; legacy keeps the retro 320x180 look
    const w = size ? size.w : mode >= 1 ? 640 : 320;
    const h = size ? size.h : mode >= 1 ? 360 : 180;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);
    gl.uniform1f(this.uTime, time);
    gl.uniform1f(this.uCamX, camXNorm);
    gl.uniform1f(this.uShoreY0, shoreY0);
    gl.uniform1f(this.uShoreY1, shoreY1);
    gl.uniform1f(this.uShoreStartU, shoreStartU);
    gl.uniform1f(this.uShoreEndU, shoreEndU);
    gl.uniform1f(this.uMode, mode);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }
}
