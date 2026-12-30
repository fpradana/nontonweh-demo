// Nontonweh WebGL Optical Projection Engine & Synthetic Micro-Foley Audio
// Raw WebGL GLSL Fragment Shader: volumetric projection beam, flowing haze,
// animated 35mm grain, anamorphic horizontal flare, and live movie color bleed.
(function (global) {
  const PRESET_PALETTES = [
    [[0.46, 0.34, 0.16], [0.18, 0.13, 0.08]], // Arrakis Amber / Burnished Gold
    [[0.44, 0.24, 0.14], [0.14, 0.16, 0.24]], // Trinity Ember / Slate Blue
    [[0.38, 0.16, 0.26], [0.14, 0.22, 0.36]], // Spider-Verse Magenta / Cobalt
    [[0.18, 0.34, 0.36], [0.36, 0.28, 0.14]], // Deep Teal / Champagne
    [[0.34, 0.22, 0.14], [0.18, 0.16, 0.14]], // Gotham Ochre / Smoke
    [[0.22, 0.28, 0.42], [0.42, 0.32, 0.18]], // Interstellar Navy / Gold
    [[0.42, 0.26, 0.22], [0.22, 0.14, 0.18]], // Velvet Rose / Noir
    [[0.36, 0.30, 0.18], [0.12, 0.14, 0.18]], // Classic Champagne / Obsidian
  ];

  const VERT_SRC = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const FRAG_SRC = `
    precision mediump float;
    varying vec2 vUv;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform vec2 uMouse;
    uniform vec3 uColorA;
    uniform vec3 uColorB;
    uniform vec3 uColorAccent;
    uniform float uScroll;
    uniform float uPulse;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float amp = 0.5;
      for (int i = 0; i < 4; i++) {
        v += amp * noise(p);
        p = p * 2.02 + vec2(17.1, 31.7);
        amp *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = vUv;
      float aspect = uResolution.x / max(uResolution.y, 1.0);
      vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

      // Slow volumetric projection beam from top-center
      float beamX = p.x - (uMouse.x - 0.5) * 0.22;
      float beamWidth = mix(0.28, 0.92, clamp(1.0 - uv.y, 0.0, 1.0));
      float beam = exp(-pow(beamX / beamWidth, 2.0) * 2.6) * smoothstep(0.0, 1.0, uv.y) * 0.22;

      // Flowing cinema haze (kept <= 0.28 brightness for crisp text legibility)
      float t = uTime * 0.075;
      float n1 = fbm(p * 1.45 + vec2(t, -t * 0.6 + uScroll * 0.35));
      float n2 = fbm(p * 2.1 - vec2(t * 0.7, t * 0.4) + n1 * 0.65);

      vec3 base = vec3(0.020, 0.020, 0.028); // #050507
      vec3 haze = mix(uColorB, uColorA, smoothstep(0.25, 0.8, n2));
      vec3 col = base + haze * (0.19 + beam * 0.85) + uColorAccent * beam * 0.22;

      // Subtle anamorphic horizontal lens flare following cursor
      vec2 m = (uMouse - 0.5) * vec2(aspect, 1.0);
      float dy = abs(p.y - m.y);
      float dx = abs(p.x - m.x);
      float streak = exp(-dy * 42.0) * exp(-dx * 2.4) * 0.14;
      float halo = exp(-length(p - m) * 3.8) * 0.07;
      col += uColorAccent * (streak + halo);

      // Warm scene-switch pulse
      col += uColorAccent * uPulse * 0.08 * smoothstep(1.2, 0.0, length(p));

      // Micro animated 35mm film grain
      float grain = (hash(uv * uResolution + fract(uTime * 19.0)) - 0.5) * 0.032;
      col += grain;

      // Soft cinema vignette
      float vig = smoothstep(1.42, 0.35, length(p * vec2(0.85, 1.05)));
      col *= mix(0.62, 1.0, vig);

      // Clamp overall brightness so obsidian atmosphere stays deep
      col = min(col, vec3(0.30));

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  let canvas = null;
  let gl = null;
  let prog = null;
  let uniforms = {};
  let rafId = null;
  let running = false;
  let reducedMotion = false;
  let startTime = performance.now();

  const state = {
    mouseX: 0.5,
    mouseY: 0.45,
    targetMouseX: 0.5,
    targetMouseY: 0.45,
    scroll: 0,
    pulse: 0,
    colorA: [0.46, 0.34, 0.16],
    colorB: [0.18, 0.13, 0.08],
    colorAccent: [0.81, 0.66, 0.35], // #CFA958
  };

  const paletteCache = new Map();

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function resize() {
    if (!canvas || !gl) return;
    const dpr = Math.min(global.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.floor(global.innerWidth * dpr));
    const h = Math.max(1, Math.floor(global.innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  function drawFrame() {
    if (!running || !gl || !prog) return;
    const elapsed = (performance.now() - startTime) * 0.001;
    state.mouseX += (state.targetMouseX - state.mouseX) * 0.055;
    state.mouseY += (state.targetMouseY - state.mouseY) * 0.055;

    gl.useProgram(prog);
    gl.uniform1f(uniforms.uTime, elapsed);
    gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
    gl.uniform2f(uniforms.uMouse, state.mouseX, 1.0 - state.mouseY);
    gl.uniform3fv(uniforms.uColorA, state.colorA);
    gl.uniform3fv(uniforms.uColorB, state.colorB);
    gl.uniform3fv(uniforms.uColorAccent, state.colorAccent);
    gl.uniform1f(uniforms.uScroll, state.scroll);
    gl.uniform1f(uniforms.uPulse, state.pulse);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    rafId = requestAnimationFrame(drawFrame);
  }

  function init(canvasId = "cinema-gl") {
    reducedMotion = global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches;
    canvas = document.getElementById(canvasId);
    if (!canvas || reducedMotion) {
      document.body.classList.add("gl-fallback");
      return false;
    }

    try {
      gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: false });
      if (!gl) throw new Error("WebGL unavailable");

      const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
      const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) throw new Error("Shader compile failed");

      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("Shader link failed");

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );
      const aPos = gl.getAttribLocation(prog, "aPos");
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      uniforms = {
        uTime: gl.getUniformLocation(prog, "uTime"),
        uResolution: gl.getUniformLocation(prog, "uResolution"),
        uMouse: gl.getUniformLocation(prog, "uMouse"),
        uColorA: gl.getUniformLocation(prog, "uColorA"),
        uColorB: gl.getUniformLocation(prog, "uColorB"),
        uColorAccent: gl.getUniformLocation(prog, "uColorAccent"),
        uScroll: gl.getUniformLocation(prog, "uScroll"),
        uPulse: gl.getUniformLocation(prog, "uPulse"),
      };

      resize();
      global.addEventListener("resize", resize, { passive: true });
      global.addEventListener("pointermove", (e) => {
        state.targetMouseX = e.clientX / Math.max(global.innerWidth, 1);
        state.targetMouseY = e.clientY / Math.max(global.innerHeight, 1);
      }, { passive: true });

      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          running = false;
          if (rafId) cancelAnimationFrame(rafId);
        } else {
          running = true;
          rafId = requestAnimationFrame(drawFrame);
        }
      });

      running = true;
      rafId = requestAnimationFrame(drawFrame);
      return true;
    } catch {
      document.body.classList.add("gl-fallback");
      return false;
    }
  }

  function tweenPalette(targetA, targetB) {
    if (global.gsap && !reducedMotion) {
      global.gsap.to(state.colorA, { 0: targetA[0], 1: targetA[1], 2: targetA[2], duration: 1.15, ease: "power2.out", overwrite: "auto" });
      global.gsap.to(state.colorB, { 0: targetB[0], 1: targetB[1], 2: targetB[2], duration: 1.15, ease: "power2.out", overwrite: "auto" });
    } else {
      state.colorA = [...targetA];
      state.colorB = [...targetB];
    }
  }

  function setThemeFromMovie(movie) {
    if (!movie) return;
    const id = Number(movie.tmdbId || 0);
    const fallback = PRESET_PALETTES[Math.abs(id) % PRESET_PALETTES.length];

    if (paletteCache.has(id)) {
      const cached = paletteCache.get(id);
      tweenPalette(cached[0], cached[1]);
      return;
    }

    // Apply warm preset immediately for zero latency
    tweenPalette(fallback[0], fallback[1]);

    // Try live dominant color extraction from image if safe (data URI or CORS-enabled)
    const src = movie.backdropUrl || movie.posterUrl;
    if (!src || reducedMotion) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = 16;
        c.height = 16;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r1 = 0, g1 = 0, b1 = 0, n1 = 0;
        let r2 = 0, g2 = 0, b2 = 0, n2 = 0;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum > 0.22 && lum < 0.85) { r1 += r; g1 += g; b1 += b; n1++; }
          else { r2 += r; g2 += g; b2 += b; n2++; }
        }
        if (n1 > 6) {
          const colA = [Math.min(0.55, (r1 / n1) * 0.72), Math.min(0.45, (g1 / n1) * 0.68), Math.min(0.48, (b1 / n1) * 0.68)];
          const colB = n2 > 4
            ? [Math.min(0.32, (r2 / n2) * 0.55), Math.min(0.28, (g2 / n2) * 0.55), Math.min(0.34, (b2 / n2) * 0.55)]
            : fallback[1];
          paletteCache.set(id, [colA, colB]);
          tweenPalette(colA, colB);
        }
      } catch {
        // Silently keep preset when CORS blocks pixel readback
        paletteCache.set(id, fallback);
      }
    };
    img.onerror = () => paletteCache.set(id, fallback);
    img.src = src;
  }

  function pulse() {
    if (global.gsap && !reducedMotion) {
      global.gsap.fromTo(state, { pulse: 0.9 }, { pulse: 0, duration: 0.95, ease: "power3.out", overwrite: "auto" });
    }
  }

  function setScroll(p) {
    state.scroll = Number(p) || 0;
  }

  // ---- Synthetic Web Audio Micro-Foley (Default Muted, Zero MP3s) ----
  let foleyEnabled = false;
  let audioCtx = null;

  function ensureAudio() {
    if (!audioCtx && (global.AudioContext || global.webkitAudioContext)) {
      const AC = global.AudioContext || global.webkitAudioContext;
      audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playFoley(kind = "tick") {
    if (!foleyEnabled) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (kind === "shutter") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(68, now + 0.055);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
        osc.start(now);
        osc.stop(now + 0.065);
      } else if (kind === "confirm") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(630, now + 0.09);
        gain.gain.setValueAtTime(0.045, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
        osc.start(now);
        osc.stop(now + 0.12);
      } else {
        // Subtle warm mechanical switch
        osc.type = "sine";
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.028);
        gain.gain.setValueAtTime(0.028, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
        osc.start(now);
        osc.stop(now + 0.036);
      }
    } catch {
      // Ignore audio failures
    }
  }

  global.NontonwehCinemaGL = {
    init,
    setThemeFromMovie,
    pulse,
    setScroll,
    foley: {
      isEnabled: () => foleyEnabled,
      toggle: () => {
        foleyEnabled = !foleyEnabled;
        if (foleyEnabled) playFoley("confirm");
        return foleyEnabled;
      },
      play: playFoley,
    },
  };
})(window);
