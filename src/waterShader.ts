/**
 * Retro 320x180 WebGL GLSL Water Shader for Stage 2 (Pokhara) & Stage 4 (Chitwan).
 * Renders two scrolling perspective-compressed noise layers, harsh pixelated specular
 * shimmer glints, and a 3-stage soft shoreline blend (wet ground -> alpha lap -> foam).
 */
export class RetroWaterShader {
  public readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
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
      precision mediump float;
      varying vec2 v_uv;
      uniform float u_time;
      uniform float u_camX;
      uniform float u_shoreY0;
      uniform float u_shoreY1;
      uniform float u_shoreStartU;
      uniform float u_shoreEndU;
      uniform float u_mode; // 0.0 = Stage 2 Pokhara, 1.0 = Stage 4 Chitwan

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

      float fbm(vec2 p) {
        float v = 0.0;
        v += 0.65 * noise(p);
        v += 0.35 * noise(p * 2.07 + 3.1);
        return v;
      }

      void main() {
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
    mode: 0 | 1
  ): boolean {
    if (!this.gl || !this.program) return false;
    const gl = this.gl;
    gl.viewport(0, 0, 320, 180);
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
