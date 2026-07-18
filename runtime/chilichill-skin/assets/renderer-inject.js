((cssText, assetDataUrls) => {
  const STATE_KEY = "__CODEX_CHILICHILL_SKIN_STATE__";
  const STYLE_ID = "codex-chilichill-skin-style";
  const CHROME_ID = "codex-chilichill-skin-chrome";
  const VERSION = "0.5.3";
  window.__CODEX_CHILICHILL_SKIN_DISABLED__ = false;

  const previous = window[STATE_KEY];
  previous?.portal?.destroy?.();
  previous?.visualizer?.destroy?.();
  if (previous?.observer) previous.observer.disconnect();
  if (previous?.timer) clearInterval(previous.timer);
  if (previous?.scheduler?.timeout) clearTimeout(previous.scheduler.timeout);
  previous?.bindings?.destroy?.();

  const dataUrlToObjectUrl = (dataUrl) => {
    const comma = dataUrl.indexOf(",");
    const mime = dataUrl.slice(5, dataUrl.indexOf(";")) || "image/png";
    const binary = atob(dataUrl.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  };

  const assetUrls = Object.fromEntries(
    Object.entries(assetDataUrls).map(([key, value]) => [
      key,
      previous?.assetUrls?.[key] || dataUrlToObjectUrl(value),
    ]),
  );

  const compileShader = (gl, type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader) || "unknown shader error";
      gl.deleteShader(shader);
      throw new Error(message);
    }
    return shader;
  };

  const smoothingForFrame = (factor, frameScale) => 1 - ((1 - factor) ** frameScale);

  const createSignalField = (canvas) => {
    const root = document.documentElement;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      depth: false,
      premultipliedAlpha: true,
      powerPreference: "low-power",
    });

    if (!gl) {
      canvas.classList.add("chili-webgl-fallback");
      return { canvas, destroy() {} };
    }

    const vertexSource = `
      attribute vec2 a_position;
      void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
    `;
    const fragmentSource = `
      precision highp float;
      uniform vec2 u_resolution;
      uniform vec2 u_pointer;
      uniform float u_time;
      uniform vec3 u_accent;
      uniform float u_energy;
      uniform float u_task;
      uniform sampler2D u_cu;
      uniform sampler2D u_yuh;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float softCircle(vec2 uv, vec2 center, float radius, float feather) {
        return 1.0 - smoothstep(radius - feather, radius + feather, distance(uv, center));
      }
      float boxMask(vec2 uv) {
        return step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
      }
      void main() {
        vec2 uv = gl_FragCoord.xy / max(u_resolution.xy, vec2(1.0));
        float aspect = u_resolution.x / max(u_resolution.y, 1.0);
        vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
        vec2 pointer = vec2((u_pointer.x - 0.5) * aspect, u_pointer.y - 0.5);
        float t = u_time * 0.18;
        vec2 parallax = (u_pointer - 0.5) * vec2(0.055, 0.032);

        float n = noise(p * 3.2 + vec2(t, -t * 0.7));
        float ribbonA = 0.5 + 0.5 * sin(p.x * (8.0 + u_energy * 3.0) + sin(p.y * 6.0 - t * 2.1) + t * 3.0);
        float ribbonB = 0.5 + 0.5 * sin(p.x * (13.0 + u_energy * 4.0) - p.y * 4.0 - t * 2.4 + n * 2.0);
        float pointerGlow = exp(-distance(p, pointer) * 4.8);
        float core = softCircle(p, vec2(0.20 * aspect, 0.04), 0.34 + n * 0.08, 0.19);
        float beat = 0.5 + 0.5 * sin(t * 30.0 + p.x * 1.8);
        float carrierY = sin(p.x * 5.5 - t * 4.0) * (0.018 + u_energy * 0.045);
        float carrier = exp(-abs(p.y - carrierY) * (76.0 - u_energy * 28.0));

        vec3 midnight = vec3(0.018, 0.035, 0.090);
        vec3 cobalt = vec3(0.055, 0.290, 0.780);
        vec3 ice = vec3(0.350, 0.800, 0.910);
        vec3 acid = vec3(0.710, 1.000, 0.180);
        vec3 lip = vec3(1.000, 0.145, 0.430);

        vec3 color = mix(midnight, cobalt, core * 0.92 + ribbonA * 0.18);
        color = mix(color, ice, pow(ribbonB, 5.0) * 0.36);
        color += acid * pow(ribbonA, 12.0) * 0.16;
        color += lip * pointerGlow * (0.12 + 0.22 * ribbonB);
        color += u_accent * pow(ribbonA, 9.0) * (0.045 + u_energy * 0.18);
        color += u_accent * carrier * (0.04 + u_energy * 0.28) * (0.45 + beat * 0.55);
        color += vec3(n * 0.035);

        /* Task mode becomes a signal stage: characters live inside the shader,
           so their edges share the same light, scan and depth as the surface. */
        float stage = u_task * smoothstep(0.04, 0.90, uv.x);
        float stageFog = noise(vec2(uv.x * 3.1 - t * 0.45, uv.y * 4.4 + t * 0.27));
        vec3 stageColor = mix(midnight * 0.56, cobalt * 0.72, 0.18 + stageFog * 0.31);
        stageColor += mix(ice, u_accent, 0.54) * pow(ribbonB, 7.0) * (0.035 + u_energy * 0.085);
        color = mix(color, stageColor, stage * 0.86);

        vec2 sculptureP = (uv - vec2(0.735, 0.515) - parallax * 0.22) * vec2(1.0, 0.72);
        float sculptureRadius = length(sculptureP);
        float shell = exp(-abs(sculptureRadius - (0.245 + sin(atan(sculptureP.y, sculptureP.x) * 3.0 - t * 2.3) * 0.018)) * 38.0);
        float orbitA = exp(-abs(length(sculptureP * vec2(1.0, 1.8)) - 0.315) * 96.0);
        float orbitB = exp(-abs(length(sculptureP * vec2(1.7, 1.0)) - 0.285) * 108.0);
        float orbitGate = 0.44 + 0.56 * sin(atan(sculptureP.y, sculptureP.x) * 7.0 + u_time * 0.34);
        color += u_task * mix(ice, u_accent, 0.48) * shell * (0.045 + u_energy * 0.10);
        color += u_task * acid * (orbitA + orbitB) * max(0.0, orbitGate) * (0.055 + u_energy * 0.12);

        vec2 cuCenter = vec2(0.70, 0.64) + parallax * vec2(0.74, 0.42);
        vec2 cuSize = vec2(0.44, 0.46);
        vec2 cuUv = (uv - (cuCenter - cuSize * 0.5)) / cuSize;
        float cuInside = boxMask(cuUv);
        float cuBand = floor(cuUv.y * 34.0);
        float cuSlice = step(0.965 - u_energy * 0.026, hash(vec2(floor(u_time * 1.75), cuBand + 3.0)));
        cuUv.x += (hash(vec2(cuBand, floor(u_time * 1.75) + 8.0)) - 0.5) * 0.052 * cuSlice * u_energy;
        float cuChroma = 0.0012 + u_energy * 0.0041;
        vec4 cuMid = texture2D(u_cu, clamp(cuUv, 0.001, 0.999));
        vec4 cuRed = cuMid;
        vec4 cuBlue = cuMid;
        float cuEdge = 0.0;
        if (u_energy > 0.18) {
          cuRed = texture2D(u_cu, clamp(cuUv + vec2(cuChroma, 0.0), 0.001, 0.999));
          cuBlue = texture2D(u_cu, clamp(cuUv - vec2(cuChroma, 0.0), 0.001, 0.999));
          cuEdge = max(0.0, cuMid.a - texture2D(u_cu, clamp(cuUv + vec2(0.012, 0.0), 0.001, 0.999)).a);
        }
        float cuLuma = dot(vec3(cuRed.r, cuMid.g, cuBlue.b), vec3(0.299, 0.587, 0.114));
        float cuScan = pow(max(0.0, sin(cuUv.y * 45.0 - u_time * 1.32)), 18.0);
        vec3 cuTone = mix(midnight, mix(ice, u_accent, 0.38), smoothstep(0.05, 0.92, cuLuma));
        cuTone += acid * cuEdge * (0.22 + u_energy * 0.44) + u_accent * cuScan * 0.08;
        float cuAlpha = u_task * cuInside * cuMid.a * (0.34 + u_energy * 0.24) * smoothstep(0.0, 0.045, cuUv.y);
        color = mix(color, cuTone, cuAlpha);

        vec2 yuhCenter = vec2(0.855, 0.355) - parallax * vec2(0.58, 0.34);
        vec2 yuhSize = vec2(0.56, 0.48);
        vec2 yuhUv = (uv - (yuhCenter - yuhSize * 0.5)) / yuhSize;
        float yuhInside = boxMask(yuhUv);
        float yuhBand = floor(yuhUv.y * 38.0);
        float yuhSlice = step(0.968 - u_energy * 0.024, hash(vec2(floor(u_time * 1.57) + 11.0, yuhBand)));
        yuhUv.x += (hash(vec2(yuhBand + 6.0, floor(u_time * 1.57))) - 0.5) * 0.048 * yuhSlice * u_energy;
        float yuhChroma = 0.0011 + u_energy * 0.0038;
        vec4 yuhMid = texture2D(u_yuh, clamp(yuhUv, 0.001, 0.999));
        vec4 yuhRed = yuhMid;
        vec4 yuhBlue = yuhMid;
        float yuhEdge = 0.0;
        if (u_energy > 0.18) {
          yuhRed = texture2D(u_yuh, clamp(yuhUv + vec2(yuhChroma, 0.0), 0.001, 0.999));
          yuhBlue = texture2D(u_yuh, clamp(yuhUv - vec2(yuhChroma, 0.0), 0.001, 0.999));
          yuhEdge = max(0.0, yuhMid.a - texture2D(u_yuh, clamp(yuhUv - vec2(0.011, 0.0), 0.001, 0.999)).a);
        }
        float yuhLuma = dot(vec3(yuhRed.r, yuhMid.g, yuhBlue.b), vec3(0.299, 0.587, 0.114));
        float yuhScan = pow(max(0.0, sin(yuhUv.y * 48.0 + u_time * 1.18)), 18.0);
        vec3 yuhTone = mix(midnight, mix(ice, acid, 0.22), smoothstep(0.04, 0.92, yuhLuma));
        yuhTone += u_accent * yuhEdge * (0.21 + u_energy * 0.42) + acid * yuhScan * 0.065;
        float yuhAlpha = u_task * yuhInside * yuhMid.a * (0.31 + u_energy * 0.23) * smoothstep(0.0, 0.045, yuhUv.y);
        color = mix(color, yuhTone, yuhAlpha);

        float targetRing = exp(-abs(distance(uv, vec2(0.78, 0.50) + parallax * 0.18) - (0.105 + sin(u_time * 0.44) * 0.008)) * 155.0);
        float targetSweep = smoothstep(0.995, 1.0, sin(atan(uv.y - 0.50, uv.x - 0.78) * 3.0 - u_time * 0.75));
        color += u_task * mix(acid, u_accent, 0.42) * targetRing * (0.10 + targetSweep * 0.24 + u_energy * 0.14);

        float alpha = mix(0.78 + core * 0.18, 0.92 + stage * 0.07, u_task);
        gl_FragColor = vec4(clamp(color, 0.0, 1.0), alpha);
      }
    `;

    let program;
    let buffer;
    try {
      const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
      const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
      program = gl.createProgram();
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || "shader link failed");
      }
    } catch (error) {
      console.warn("[chilichill-skin] WebGL signal field unavailable:", error);
      canvas.classList.add("chili-webgl-fallback");
      return { canvas, destroy() {} };
    }

    const position = gl.getAttribLocation(program, "a_position");
    const resolution = gl.getUniformLocation(program, "u_resolution");
    const pointerUniform = gl.getUniformLocation(program, "u_pointer");
    const time = gl.getUniformLocation(program, "u_time");
    const accentUniform = gl.getUniformLocation(program, "u_accent");
    const energyUniform = gl.getUniformLocation(program, "u_energy");
    const taskUniform = gl.getUniformLocation(program, "u_task");
    const crewTextureUniforms = [
      gl.getUniformLocation(program, "u_cu"),
      gl.getUniformLocation(program, "u_yuh"),
    ];
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    let readyCrewTextures = 0;
    const crewTextures = [assetUrls.cu, assetUrls.yuh].map((url) => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
      const image = new Image();
      image.addEventListener("load", () => {
        if (destroyed) return;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        readyCrewTextures += 1;
        if (reducedMotion.matches) draw(performance.now());
        else wakeAnimation(520);
      }, { once: true });
      image.addEventListener("error", () => {
        if (!destroyed) canvas.classList.add("chili-crew-texture-fallback");
      }, { once: true });
      image.src = url;
      return { texture, image };
    });

    let raf = 0;
    let destroyed = false;
    let frameCount = 0;
    let lastDrawAt = 0;
    let pointer = [0.72, 0.36];
    let pointerTarget = [0.72, 0.36];
    let accent = [1.0, 0.145, 0.43];
    let accentTarget = [...accent];
    let energy = 0.12;
    let energyTarget = energy;
    let surfaceEnergyTarget = energy;
    let pulseEnergyTarget = energy;
    let surfaceActivity = "idle";
    let transientActivity = null;
    let transientUntil = 0;
    let activeCard = null;
    let activeTrackIndex = -2;
    let wakeUntil = performance.now() + 900;
    let lastPointerPulseAt = 0;
    const startedAt = performance.now();

    const trackProfiles = [
      { accent: [1.0, 0.145, 0.43], css: "#ff3974", code: "01 / EXPLORE", name: "探索声道" },
      { accent: [0.71, 1.0, 0.18], css: "#befe2d", code: "02 / BUILD", name: "构建声道" },
      { accent: [0.22, 0.49, 0.91], css: "#387de8", code: "03 / REVIEW", name: "审查声道" },
      { accent: [1.0, 0.36, 0.17], css: "#ff5b2c", code: "04 / REPAIR", name: "修复声道" },
    ];

    const syncActivityState = (now = performance.now()) => {
      if (transientActivity && now >= transientUntil) transientActivity = null;
      const activity = activeTrackIndex >= 0 ? "signal" : transientActivity || surfaceActivity;
      if (root.dataset.chiliActivity !== activity) root.dataset.chiliActivity = activity;
    };

    const wakeAnimation = (duration = 700) => {
      wakeUntil = Math.max(wakeUntil, performance.now() + duration);
      if (!destroyed && !document.hidden && !reducedMotion.matches && !raf) raf = requestAnimationFrame(draw);
    };

    const setTrackProfile = (index) => {
      const profile = Number.isInteger(index) ? trackProfiles[index] : null;
      const nextTrackIndex = profile ? index : -1;
      if (nextTrackIndex === activeTrackIndex) {
        if (profile) wakeAnimation(900);
        return;
      }
      activeTrackIndex = nextTrackIndex;
      accentTarget = profile ? [...profile.accent] : [1.0, 0.145, 0.43];
      energyTarget = profile ? 0.94 : 0.12;
      root.style.setProperty("--chili-live-accent", profile?.css || "#ff3974");
      root.dataset.chiliTrack = profile ? String(index + 1) : "idle";
      const chrome = canvas.closest(`#${CHROME_ID}`);
      const code = chrome?.querySelector(".chili-live-code");
      const name = chrome?.querySelector(".chili-live-name");
      if (code) code.textContent = profile?.code || "LIVE INPUT / IDLE";
      if (name) name.textContent = profile?.name || "方街声波台";
      if (reducedMotion.matches) {
        accent = [...accentTarget];
        energy = Math.max(energyTarget, surfaceEnergyTarget, pulseEnergyTarget);
        draw(performance.now());
      }
      syncActivityState();
      wakeAnimation(profile ? 1400 : 650);
      window.dispatchEvent(new Event("chilichill-track-change"));
    };

    const setSurfaceActivity = (activity) => {
      const nextActivity = activity === "compose" ? "compose" : "idle";
      const nextSurfaceEnergy = nextActivity === "compose" ? 0.72 : 0.12;
      if (nextActivity === surfaceActivity && nextSurfaceEnergy === surfaceEnergyTarget) {
        syncActivityState();
        if (nextActivity === "compose") wakeAnimation(700);
        return;
      }
      surfaceActivity = nextActivity;
      surfaceEnergyTarget = nextSurfaceEnergy;
      syncActivityState();
      wakeAnimation(nextActivity === "compose" ? 1100 : 650);
      if (reducedMotion.matches) {
        energy = Math.max(energyTarget, surfaceEnergyTarget, pulseEnergyTarget);
        draw(performance.now());
      }
    };

    const pulseSurface = (activity = "route", nextEnergy = 0.76, duration = 320) => {
      if (reducedMotion.matches) {
        transientActivity = null;
        pulseEnergyTarget = 0.12;
        syncActivityState();
        energy = Math.max(energyTarget, surfaceEnergyTarget);
        draw(performance.now());
        return;
      }
      transientActivity = activity;
      transientUntil = performance.now() + Math.max(80, duration);
      pulseEnergyTarget = Math.max(pulseEnergyTarget, Math.max(0.12, Math.min(1, nextEnergy)));
      syncActivityState();
      wakeAnimation(duration + 900);
    };

    const clearCardTilt = (card = activeCard) => {
      if (!card) return;
      for (const property of [
        "--chili-card-rx", "--chili-card-ry", "--chili-card-glow-x", "--chili-card-glow-y",
      ]) card.style.removeProperty(property);
      if (card === activeCard) activeCard = null;
      setTrackProfile(null);
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(devicePixelRatio || 1, 1.25);
      const width = Math.max(2, Math.round(rect.width * ratio));
      const height = Math.max(2, Math.round(rect.height * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
    };

    const onPointerMove = (event) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerTarget = [
          Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
          Math.max(0, Math.min(1, 1 - (event.clientY - rect.top) / rect.height)),
        ];
      }
      root.style.setProperty("--chili-shift-x", `${((event.clientX / innerWidth) - 0.5) * 12}px`);
      root.style.setProperty("--chili-shift-y", `${((event.clientY / innerHeight) - 0.5) * 8}px`);

      const card = event.target instanceof Element
        ? event.target.closest('[class~="group/home-suggestions"] button')
        : null;
      if (activeCard && activeCard !== card) clearCardTilt(activeCard);
      if (card) {
        const cardRect = card.getBoundingClientRect();
        const x = Math.max(0, Math.min(1, (event.clientX - cardRect.left) / Math.max(1, cardRect.width)));
        const y = Math.max(0, Math.min(1, (event.clientY - cardRect.top) / Math.max(1, cardRect.height)));
        card.style.setProperty("--chili-card-rx", `${((0.5 - y) * 6).toFixed(2)}deg`);
        card.style.setProperty("--chili-card-ry", `${((x - 0.5) * 8).toFixed(2)}deg`);
        card.style.setProperty("--chili-card-glow-x", `${(x * 100).toFixed(1)}%`);
        card.style.setProperty("--chili-card-glow-y", `${(y * 100).toFixed(1)}%`);
        activeCard = card;
        const grid = card.closest(".grid");
        const cards = grid ? [...grid.querySelectorAll(":scope > div > button")] : [];
        const trackIndex = cards.indexOf(card);
        if (trackIndex >= 0 && trackIndex !== activeTrackIndex) setTrackProfile(trackIndex);
      } else {
        const now = performance.now();
        const chrome = canvas.closest(`#${CHROME_ID}`);
        if (!chrome?.classList.contains("chili-native-panel-open") && now - lastPointerPulseAt > 90) {
          lastPointerPulseAt = now;
          pulseSurface("signal", 0.24, 360);
        }
      }
    };
    const onPointerOut = (event) => {
      if (!event.relatedTarget) clearCardTilt();
    };

    const draw = (now) => {
      if (destroyed) return;
      raf = 0;
      const elapsed = lastDrawAt ? now - lastDrawAt : 16.667;
      const frameCap = (root.dataset.chiliActivity || "idle") === "idle" && energy < 0.18 ? 30 : 60;
      if (!reducedMotion.matches && lastDrawAt && elapsed < (1000 / frameCap) - 1) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const frameScale = Math.max(0.5, Math.min(2, elapsed / 16.667));
      frameCount += 1;
      lastDrawAt = now;
      resize();
      pointer[0] += (pointerTarget[0] - pointer[0]) * smoothingForFrame(0.055, frameScale);
      pointer[1] += (pointerTarget[1] - pointer[1]) * smoothingForFrame(0.055, frameScale);
      pulseEnergyTarget += (0.12 - pulseEnergyTarget) * smoothingForFrame(0.032, frameScale);
      const composedEnergyTarget = Math.max(energyTarget, surfaceEnergyTarget, pulseEnergyTarget);
      energy += (composedEnergyTarget - energy) * smoothingForFrame(0.075, frameScale);
      syncActivityState(now);
      for (let index = 0; index < 3; index += 1) accent[index] += (accentTarget[index] - accent[index]) * smoothingForFrame(0.075, frameScale);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(resolution, canvas.width, canvas.height);
      gl.uniform2f(pointerUniform, pointer[0], pointer[1]);
      gl.uniform1f(time, reducedMotion.matches ? 0 : (now - startedAt) / 1000);
      gl.uniform3f(accentUniform, accent[0], accent[1], accent[2]);
      gl.uniform1f(energyUniform, energy);
      gl.uniform1f(taskUniform, canvas.closest(`#${CHROME_ID}`)?.classList.contains("chili-task-shell") ? 1 : 0);
      crewTextures.forEach(({ texture }, index) => {
        gl.activeTexture(gl.TEXTURE0 + index);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform1i(crewTextureUniforms[index], index);
      });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const pointerMoving = Math.abs(pointerTarget[0] - pointer[0]) > 0.001 || Math.abs(pointerTarget[1] - pointer[1]) > 0.001;
      const activity = root.dataset.chiliActivity || "idle";
      const shouldAnimate = activity !== "idle" || energy > 0.135 || pointerMoving || now < wakeUntil;
      if (!reducedMotion.matches && !document.hidden && shouldAnimate) raf = requestAnimationFrame(draw);
    };

    const syncAnimationLoop = () => {
      if (destroyed) return;
      if (document.hidden || reducedMotion.matches) {
        cancelAnimationFrame(raf);
        raf = 0;
        return;
      }
      if (!raf) raf = requestAnimationFrame(draw);
    };
    const onVisibility = () => {
      if (!document.hidden) wakeAnimation(600);
      else syncAnimationLoop();
    };
    const onMotionPreference = () => {
      if (reducedMotion.matches) {
        cancelAnimationFrame(raf);
        raf = 0;
        transientActivity = null;
        pulseEnergyTarget = 0.12;
        energy = Math.max(energyTarget, surfaceEnergyTarget);
        syncActivityState();
        draw(performance.now());
        return;
      }
      wakeAnimation(700);
    };
    const resizeObserver = new ResizeObserver(() => {
      resize();
      wakeAnimation(500);
    });
    setTrackProfile(null);
    resizeObserver.observe(canvas);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerout", onPointerOut, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    reducedMotion.addEventListener?.("change", onMotionPreference);
    raf = requestAnimationFrame(draw);

    return {
      canvas,
      get frameCount() { return frameCount; },
      get lastDrawAt() { return lastDrawAt; },
      get running() { return Boolean(raf && !document.hidden && !reducedMotion.matches); },
      get sleeping() { return Boolean(!raf && !document.hidden && !reducedMotion.matches); },
      get activeTrack() { return activeTrackIndex < 0 ? null : activeTrackIndex + 1; },
      get energy() { return energy; },
      get accent() { return [...accent]; },
      get pointer() { return [...pointer]; },
      get activity() { return root.dataset.chiliActivity || "idle"; },
      get surfaceEnergy() { return surfaceEnergyTarget; },
      get crewTexturesReady() { return readyCrewTextures === 2; },
      get frameCap() { return (root.dataset.chiliActivity || "idle") === "idle" && energy < 0.18 ? 30 : 60; },
      get pixelRatio() {
        const width = canvas.getBoundingClientRect().width;
        return width > 0 ? canvas.width / width : 0;
      },
      wake: wakeAnimation,
      setSurfaceActivity,
      pulseSurface,
      resetTrack() {
        if (activeCard) clearCardTilt(activeCard);
        else setTrackProfile(null);
      },
      destroy() {
        destroyed = true;
        cancelAnimationFrame(raf);
        raf = 0;
        resizeObserver.disconnect();
        clearCardTilt();
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerout", onPointerOut);
        document.removeEventListener("visibilitychange", onVisibility);
        reducedMotion.removeEventListener?.("change", onMotionPreference);
        crewTextures.forEach(({ texture }) => gl.deleteTexture(texture));
        if (buffer) gl.deleteBuffer(buffer);
        if (program) gl.deleteProgram(program);
      },
    };
  };

  const createPortalField = (canvas, signalVisualizer, initialActive) => {
    const root = document.documentElement;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      depth: false,
      premultipliedAlpha: false,
      powerPreference: "low-power",
    });

    if (!gl) {
      canvas.classList.add("chili-webgl-fallback");
      delete root.dataset.chiliIntegrated;
      return {
        canvas,
        signalVisualizer,
        fallback: true,
        texturesReady: false,
        frameCount: 0,
        running: false,
        sleeping: false,
        wake() {},
        setActive() {},
        destroy() {},
      };
    }

    const vertexSource = `
      attribute vec2 a_position;
      void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
    `;
    const fragmentSource = `
      precision highp float;
      uniform vec2 u_resolution;
      uniform vec2 u_pointer;
      uniform float u_time;
      uniform vec3 u_accent;
      uniform float u_energy;
      uniform sampler2D u_cover;
      uniform sampler2D u_cu;
      uniform sampler2D u_yuh;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float boxMask(vec2 q) {
        return step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
      }
      vec4 alphaOver(vec4 under, vec4 top) {
        float alpha = top.a + under.a * (1.0 - top.a);
        vec3 color = (top.rgb * top.a + under.rgb * under.a * (1.0 - top.a)) / max(alpha, 0.0001);
        return vec4(color, alpha);
      }
      void main() {
        vec2 uv = gl_FragCoord.xy / max(u_resolution.xy, vec2(1.0));
        float aspect = u_resolution.x / max(u_resolution.y, 1.0);
        vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
        vec2 parallax = (u_pointer - 0.5) * vec2(0.10, 0.045);
        float t = u_time;
        vec4 result = vec4(0.0);

        vec2 lensCenter = vec2(aspect * 0.5 - 0.57, 0.055) + parallax * 0.34;
        float lensRadius = 0.655;
        vec2 lensVector = p - lensCenter;
        float lensDistance = length(lensVector) / lensRadius;
        float lensMask = 1.0 - smoothstep(0.965, 1.018, lensDistance);
        vec2 lensQ = lensVector / (lensRadius * 2.0) + 0.5;
        vec2 coverUv = vec2(
          mix(0.12, 0.88, lensQ.x),
          mix(0.345, 0.985, lensQ.y)
        );
        vec2 lensNormal = lensVector / max(length(lensVector), 0.001);
        float refractWave = sin(lensDistance * 18.0 - t * 0.85) * (0.0014 + u_energy * 0.0018);
        vec2 refraction = lensNormal * (0.004 * (1.0 - min(lensDistance, 1.0)) + refractWave);
        vec2 chroma = lensNormal * (0.0012 + u_energy * 0.0021);
        vec4 photoMid = texture2D(u_cover, clamp(coverUv + refraction, 0.001, 0.999));
        vec4 photoRed = photoMid;
        vec4 photoBlue = photoMid;
        if (u_energy > 0.18) {
          photoRed = texture2D(u_cover, clamp(coverUv + refraction + chroma, 0.001, 0.999));
          photoBlue = texture2D(u_cover, clamp(coverUv + refraction - chroma, 0.001, 0.999));
        }
        vec3 photoColor = vec3(photoRed.r, photoMid.g, photoBlue.b);
        float photoLuma = dot(photoColor, vec3(0.299, 0.587, 0.114));
        vec3 photoDuotone = mix(vec3(0.025, 0.055, 0.12), u_accent, photoLuma * 0.72);
        photoColor = mix(photoColor, photoDuotone, 0.14 + (1.0 - u_energy) * 0.035);
        float lensSweep = pow(max(0.0, 1.0 - abs(dot(lensQ - 0.5, normalize(vec2(0.78, -0.62))) - sin(t * 0.26) * 0.48) * 7.0), 5.0);
        photoColor += vec3(0.17, 0.23, 0.30) * lensSweep * 0.34;
        result = alphaOver(result, vec4(photoColor, lensMask * (0.76 + u_energy * 0.075)));

        float shadow = exp(-pow((p.x - (aspect * 0.5 - 0.59)) / 0.78, 2.0) - pow((p.y + 0.435) / 0.068, 2.0));
        result = alphaOver(result, vec4(mix(vec3(0.015, 0.03, 0.07), u_accent, 0.20), shadow * (0.19 + u_energy * 0.10)));

        float compact = 1.0 - smoothstep(1.45, 1.75, aspect);
        vec2 cuSize = vec2(0.345, 0.455) * mix(1.0, 0.88, compact);
        vec2 cuCenter = vec2(aspect * 0.5 - 0.79 + compact * 0.07, -0.255 - compact * 0.015) + parallax * vec2(0.72, 0.38);
        vec2 cuQ = (p - (cuCenter - cuSize * 0.5)) / cuSize;
        float cuInside = boxMask(cuQ);
        float cuSliceGate = step(0.977, hash(vec2(floor(t * 1.55), floor(cuQ.y * 25.0))));
        cuQ.x += (hash(vec2(floor(t * 1.55), floor(cuQ.y * 25.0) + 4.0)) - 0.5) * 0.035 * cuSliceGate * u_energy;
        float cuAberration = 0.001 + u_energy * 0.0031;
        vec4 cuMid = texture2D(u_cu, clamp(cuQ, 0.001, 0.999));
        vec4 cuRed = cuMid;
        vec4 cuBlue = cuMid;
        float cuRim = 0.0;
        if (u_energy > 0.18) {
          cuRed = texture2D(u_cu, clamp(cuQ + vec2(cuAberration, 0.0), 0.001, 0.999));
          cuBlue = texture2D(u_cu, clamp(cuQ - vec2(cuAberration, 0.0), 0.001, 0.999));
          cuRim = max(0.0, cuMid.a - texture2D(u_cu, clamp(cuQ + vec2(0.011, 0.0), 0.001, 0.999)).a);
        }
        vec3 cuColor = vec3(cuRed.r, cuMid.g, cuBlue.b);
        float cuScan = pow(max(0.0, sin(cuQ.y * 34.0 - t * 1.45)), 20.0);
        cuColor = cuColor * (0.91 + cuScan * 0.13) + u_accent * cuRim * (0.16 + u_energy * 0.38);
        float cuOutsideLens = 1.0 - lensMask;
        vec3 cuSpectral = mix(vec3(0.055, 0.13, 0.31), u_accent, 0.34 + cuScan * 0.16);
        cuColor = mix(cuColor, cuSpectral, cuOutsideLens * (0.16 + u_energy * 0.10));
        float cuPortalBlend = mix(0.70, 0.985, lensMask) * smoothstep(0.0, 0.055, cuQ.y);
        vec4 cuLayer = vec4(clamp(cuColor, 0.0, 1.18), cuMid.a * cuInside * cuPortalBlend);
        result = alphaOver(result, cuLayer);

        vec2 yuhSize = vec2(0.410, 0.470) * mix(1.0, 0.91, compact);
        vec2 yuhCenter = vec2(aspect * 0.5 - 0.34 + compact * 0.035, -0.245 - compact * 0.01) - parallax * vec2(0.48, 0.30);
        vec2 yuhQ = (p - (yuhCenter - yuhSize * 0.5)) / yuhSize;
        float yuhInside = boxMask(yuhQ);
        float yuhSliceGate = step(0.979, hash(vec2(floor(t * 1.42) + 11.0, floor(yuhQ.y * 27.0))));
        yuhQ.x += (hash(vec2(floor(t * 1.42) + 2.0, floor(yuhQ.y * 27.0))) - 0.5) * 0.034 * yuhSliceGate * u_energy;
        float yuhAberration = 0.001 + u_energy * 0.0030;
        vec4 yuhMid = texture2D(u_yuh, clamp(yuhQ, 0.001, 0.999));
        vec4 yuhRed = yuhMid;
        vec4 yuhBlue = yuhMid;
        float yuhRim = 0.0;
        if (u_energy > 0.18) {
          yuhRed = texture2D(u_yuh, clamp(yuhQ + vec2(yuhAberration, 0.0), 0.001, 0.999));
          yuhBlue = texture2D(u_yuh, clamp(yuhQ - vec2(yuhAberration, 0.0), 0.001, 0.999));
          yuhRim = max(0.0, yuhMid.a - texture2D(u_yuh, clamp(yuhQ - vec2(0.011, 0.0), 0.001, 0.999)).a);
        }
        vec3 yuhColor = vec3(yuhRed.r, yuhMid.g, yuhBlue.b);
        float yuhScan = pow(max(0.0, sin(yuhQ.y * 36.0 + t * 1.35)), 20.0);
        yuhColor = yuhColor * (0.91 + yuhScan * 0.13) + u_accent * yuhRim * (0.16 + u_energy * 0.38);
        float yuhOutsideLens = 1.0 - lensMask;
        vec3 yuhSpectral = mix(vec3(0.055, 0.13, 0.31), u_accent, 0.31 + yuhScan * 0.18);
        yuhColor = mix(yuhColor, yuhSpectral, yuhOutsideLens * (0.15 + u_energy * 0.10));
        float yuhPortalBlend = mix(0.72, 0.99, lensMask) * smoothstep(0.0, 0.05, yuhQ.y);
        vec4 yuhLayer = vec4(clamp(yuhColor, 0.0, 1.18), yuhMid.a * yuhInside * yuhPortalBlend);
        result = alphaOver(result, yuhLayer);

        float lensRing = 1.0 - smoothstep(0.004, 0.021, abs(lensDistance - 1.0));
        vec3 ringColor = mix(vec3(0.74, 0.86, 0.96), u_accent, 0.45 + u_energy * 0.18);
        result = alphaOver(result, vec4(ringColor, lensRing * (0.55 + u_energy * 0.20)));
        float signalDot = 1.0 - smoothstep(0.018, 0.031, distance(p, lensCenter + vec2(-lensRadius, 0.0)));
        result = alphaOver(result, vec4(u_accent, signalDot * (0.68 + u_energy * 0.24)));

        float routeY = -0.365 + sin((p.x + 0.16) * 3.4 + t * 0.16) * 0.035;
        float routeLine = exp(-abs(p.y - routeY) * 175.0);
        float routeGate = smoothstep(-0.72, -0.30, p.x) * (1.0 - smoothstep(0.38, 0.88, p.x));
        result = alphaOver(result, vec4(mix(vec3(0.72, 1.0, 0.18), u_accent, 0.24), routeLine * routeGate * 0.62));
        float routeNodeA = 1.0 - smoothstep(0.012, 0.026, distance(p, vec2(-0.37, -0.365 + sin((-0.37 + 0.16) * 3.4 + t * 0.16) * 0.035)));
        float routeNodeB = 1.0 - smoothstep(0.012, 0.026, distance(p, vec2(0.10, -0.365 + sin((0.10 + 0.16) * 3.4 + t * 0.16) * 0.035)));
        result = alphaOver(result, vec4(vec3(0.96), (routeNodeA + routeNodeB) * 0.74));

        float airBeam = exp(-abs((p.x - lensCenter.x) * 0.54 + p.y - sin(t * 0.22) * 0.17) * 22.0);
        result.rgb += mix(vec3(0.20, 0.48, 0.92), u_accent, 0.44) * airBeam * result.a * (0.025 + u_energy * 0.035);
        gl_FragColor = vec4(clamp(result.rgb, 0.0, 1.0), clamp(result.a, 0.0, 1.0));
      }
    `;

    let program;
    let buffer;
    let destroyed = false;
    try {
      const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
      const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
      program = gl.createProgram();
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || "portal shader link failed");
      }
    } catch (error) {
      console.warn("[chilichill-skin] WebGL portal unavailable:", error);
      canvas.classList.add("chili-webgl-fallback");
      delete root.dataset.chiliIntegrated;
      return {
        canvas,
        signalVisualizer,
        fallback: true,
        texturesReady: false,
        frameCount: 0,
        running: false,
        sleeping: false,
        wake() {},
        setActive() {},
        destroy() {},
      };
    }

    const position = gl.getAttribLocation(program, "a_position");
    const resolution = gl.getUniformLocation(program, "u_resolution");
    const pointerUniform = gl.getUniformLocation(program, "u_pointer");
    const time = gl.getUniformLocation(program, "u_time");
    const accentUniform = gl.getUniformLocation(program, "u_accent");
    const energyUniform = gl.getUniformLocation(program, "u_energy");
    const textureUniforms = [
      gl.getUniformLocation(program, "u_cover"),
      gl.getUniformLocation(program, "u_cu"),
      gl.getUniformLocation(program, "u_yuh"),
    ];
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    let raf = 0;
    let frameCount = 0;
    let lastDrawAt = 0;
    let activeHome = Boolean(initialActive);
    let pointer = [0.58, 0.54];
    let pointerTarget = [...pointer];
    let readyTextures = 0;
    let wakeUntil = activeHome ? performance.now() + 1100 : 0;
    const startedAt = performance.now();
    root.dataset.chiliIntegrated = "loading";

    const wakeAnimation = (duration = 800) => {
      if (destroyed || !activeHome) return;
      wakeUntil = Math.max(wakeUntil, performance.now() + duration);
      if (!document.hidden && !reducedMotion.matches && !raf) raf = requestAnimationFrame(draw);
    };

    const textures = [assetUrls.cover, assetUrls.cu, assetUrls.yuh].map((url) => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
      const image = new Image();
      image.addEventListener("load", () => {
        if (destroyed) return;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        readyTextures += 1;
        if (readyTextures === 3) {
          root.dataset.chiliIntegrated = "ready";
          if (reducedMotion.matches && activeHome) draw(performance.now());
          else wakeAnimation(1000);
        }
      }, { once: true });
      image.addEventListener("error", () => {
        if (!destroyed) canvas.classList.add("chili-texture-fallback");
      }, { once: true });
      image.src = url;
      return { texture, image };
    });

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(devicePixelRatio || 1, 1.35);
      const width = Math.max(2, Math.round(rect.width * ratio));
      const height = Math.max(2, Math.round(rect.height * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
    };

    const onPointerMove = (event) => {
      if (!activeHome) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      pointerTarget = [
        Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
        Math.max(0, Math.min(1, 1 - (event.clientY - rect.top) / rect.height)),
      ];
      wakeAnimation(900);
    };

    const draw = (now) => {
      if (destroyed || !activeHome) return;
      raf = 0;
      const elapsed = lastDrawAt ? now - lastDrawAt : 16.667;
      const frameCap = signalVisualizer?.frameCap || 30;
      if (!reducedMotion.matches && lastDrawAt && elapsed < (1000 / frameCap) - 1) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const frameScale = Math.max(0.5, Math.min(2, elapsed / 16.667));
      frameCount += 1;
      lastDrawAt = now;
      resize();
      pointer[0] += (pointerTarget[0] - pointer[0]) * smoothingForFrame(0.065, frameScale);
      pointer[1] += (pointerTarget[1] - pointer[1]) * smoothingForFrame(0.065, frameScale);
      const accent = signalVisualizer?.accent || [1.0, 0.145, 0.43];
      const energy = signalVisualizer?.energy ?? 0.12;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(resolution, canvas.width, canvas.height);
      gl.uniform2f(pointerUniform, pointer[0], pointer[1]);
      gl.uniform1f(time, reducedMotion.matches ? 0 : (now - startedAt) / 1000);
      gl.uniform3f(accentUniform, accent[0], accent[1], accent[2]);
      gl.uniform1f(energyUniform, energy);
      textures.forEach(({ texture }, index) => {
        gl.activeTexture(gl.TEXTURE0 + index);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform1i(textureUniforms[index], index);
      });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const pointerMoving = Math.abs(pointerTarget[0] - pointer[0]) > 0.001 || Math.abs(pointerTarget[1] - pointer[1]) > 0.001;
      const signalActive = (signalVisualizer?.activity || "idle") !== "idle" || energy > 0.135;
      const shouldAnimate = signalActive || pointerMoving || now < wakeUntil;
      if (!reducedMotion.matches && !document.hidden && activeHome && shouldAnimate) raf = requestAnimationFrame(draw);
    };

    const syncAnimationLoop = () => {
      if (destroyed) return;
      if (!activeHome || document.hidden || reducedMotion.matches) {
        cancelAnimationFrame(raf);
        raf = 0;
        return;
      }
      if (!raf) raf = requestAnimationFrame(draw);
    };
    const onVisibility = () => {
      if (document.hidden) syncAnimationLoop();
      else wakeAnimation(700);
    };
    const onTrackChange = () => {
      if (reducedMotion.matches && activeHome) draw(performance.now());
      else wakeAnimation(1400);
    };
    const onMotionPreference = () => {
      if (reducedMotion.matches) {
        cancelAnimationFrame(raf);
        raf = 0;
        if (activeHome) draw(performance.now());
        return;
      }
      wakeAnimation(900);
    };
    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (reducedMotion.matches && activeHome) draw(performance.now());
      else wakeAnimation(600);
    });
    resizeObserver.observe(canvas);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("chilichill-track-change", onTrackChange);
    document.addEventListener("visibilitychange", onVisibility);
    reducedMotion.addEventListener?.("change", onMotionPreference);
    if (activeHome) wakeAnimation(1100);

    return {
      canvas,
      signalVisualizer,
      fallback: false,
      get texturesReady() { return readyTextures === 3; },
      get frameCount() { return frameCount; },
      get lastDrawAt() { return lastDrawAt; },
      get running() { return Boolean(raf && activeHome && !document.hidden && !reducedMotion.matches); },
      get sleeping() { return Boolean(activeHome && !raf && !document.hidden && !reducedMotion.matches); },
      get frameCap() { return signalVisualizer?.frameCap || 30; },
      get pixelRatio() {
        const width = canvas.getBoundingClientRect().width;
        return width > 0 ? canvas.width / width : 0;
      },
      setActive(next) {
        const nextActive = Boolean(next);
        if (nextActive === activeHome) return;
        activeHome = nextActive;
        if (!activeHome) {
          cancelAnimationFrame(raf);
          raf = 0;
          return;
        }
        resize();
        if (reducedMotion.matches) draw(performance.now());
        else wakeAnimation(1100);
      },
      wake: wakeAnimation,
      destroy() {
        destroyed = true;
        cancelAnimationFrame(raf);
        raf = 0;
        resizeObserver.disconnect();
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("chilichill-track-change", onTrackChange);
        document.removeEventListener("visibilitychange", onVisibility);
        reducedMotion.removeEventListener?.("change", onMotionPreference);
        textures.forEach(({ texture }) => gl.deleteTexture(texture));
        if (buffer) gl.deleteBuffer(buffer);
        if (program) gl.deleteProgram(program);
        delete root.dataset.chiliIntegrated;
      },
    };
  };

  let visualizer = null;
  let portal = null;
  let routeScrollTarget = null;
  let routeScrollRaf = 0;
  let routeScrollPulsePending = false;
  let surfaceActivityRaf = 0;

  const renderRouteProgress = () => {
    routeScrollRaf = 0;
    const root = document.documentElement;
    if (!root || !routeScrollTarget) {
      root?.style.removeProperty("--chili-route-progress");
      return;
    }
    const maximum = Math.max(0, routeScrollTarget.scrollHeight - routeScrollTarget.clientHeight);
    const distanceFromLatest = Math.min(maximum, Math.abs(routeScrollTarget.scrollTop));
    const progress = maximum > 0 ? 1 - (distanceFromLatest / maximum) : 1;
    root.style.setProperty("--chili-route-progress", `${(8 + progress * 70).toFixed(2)}%`);
    if (routeScrollPulsePending) {
      visualizer?.pulseSurface?.("route", 0.78, 360);
      routeScrollPulsePending = false;
    }
  };

  const scheduleRouteProgress = (event) => {
    if (event?.type === "scroll") routeScrollPulsePending = true;
    if (!routeScrollRaf) routeScrollRaf = requestAnimationFrame(renderRouteProgress);
  };

  const bindRouteScroll = (nextTarget) => {
    if (routeScrollTarget === nextTarget) {
      scheduleRouteProgress();
      return;
    }
    routeScrollTarget?.removeEventListener("scroll", scheduleRouteProgress);
    routeScrollTarget = nextTarget || null;
    routeScrollTarget?.addEventListener("scroll", scheduleRouteProgress, { passive: true });
    scheduleRouteProgress();
  };

  const syncSurfaceActivity = () => {
    surfaceActivityRaf = 0;
    visualizer?.setSurfaceActivity?.("idle");
  };

  const scheduleSurfaceActivity = () => {
    if (!surfaceActivityRaf) surfaceActivityRaf = requestAnimationFrame(syncSurfaceActivity);
  };

  const onSurfaceInput = (event) => {
    const composer = event.target instanceof Element
      ? event.target.closest(".composer-surface-chrome")
      : null;
    if (!composer) return;
    visualizer?.pulseSurface?.("compose", 0.98, 720);
  };

  const onSurfaceFocus = (event) => {
    const composer = event.target instanceof Element
      ? event.target.closest(".composer-surface-chrome")
      : null;
    if (composer) visualizer?.pulseSurface?.("compose", 0.54, 420);
  };

  const destroyBindings = () => {
    bindRouteScroll(null);
    cancelAnimationFrame(routeScrollRaf);
    routeScrollRaf = 0;
    routeScrollPulsePending = false;
    cancelAnimationFrame(surfaceActivityRaf);
    surfaceActivityRaf = 0;
    document.removeEventListener("focusin", onSurfaceFocus, true);
    document.removeEventListener("focusout", scheduleSurfaceActivity, true);
    document.removeEventListener("input", onSurfaceInput, true);
  };

  const chromeMarkup = `
    <div class="chili-signal-field">
      <canvas class="chili-signal-canvas"></canvas>
      <div class="chili-signal-grain"></div>
      <div class="chili-signal-scan"></div>
    </div>
    <div class="chili-top-ticker">
      <div class="chili-ticker-track">
        <span>CHILI CHILL SIGNAL</span><i></i><span>方街 / SQUARE STREET</span><i></i><span>EARTH MIX-IN 2026</span><i></i>
        <span>CHILI CHILL SIGNAL</span><i></i><span>方街 / SQUARE STREET</span><i></i><span>EARTH MIX-IN 2026</span><i></i>
      </div>
    </div>
    <div class="chili-task-route chili-task-only">
      <span class="chili-route-line"></span>
      <i class="chili-route-node chili-node-a"></i>
      <i class="chili-route-node chili-node-b"></i>
      <i class="chili-route-node chili-node-c"></i>
      <i class="chili-route-head"></i>
      <b>FANGJIE<br>LIVE ROUTE</b>
    </div>
    <div class="chili-task-ip-window chili-task-only">
      <div class="chili-map-crop"></div>
      <span>厚嘴唇星人<br><b>SIGNAL CREW</b></span>
    </div>
    <div class="chili-task-crew-meta chili-task-only">
      <small>厚嘴唇星人 / EARTH IP</small>
      <b>CU × YUH<br>LIVE SIGNAL CREW</b>
      <i></i>
    </div>
    <div class="chili-task-orbit chili-task-only">
      <span></span><i></i><b>26</b>
    </div>
    <div class="chili-utility-grid chili-utility-only"></div>
    <div class="chili-utility-mark chili-utility-only">
      <span>CHILI SYSTEM INDEX</span><i></i><b>方街 / 2026</b>
    </div>
    <div class="chili-shell-coordinate">
      <span>CC / EARTH NODE</span><i></i><b>30.67°N · 104.06°E</b>
    </div>
    <div class="chili-home-art">
      <div class="chili-home-logo"></div>
      <div class="chili-home-lockup">SQUARE STREET<br><b>LIVE SIGNAL 2026</b></div>
      <div class="chili-home-edition"><span>2026</span><b>《方街》巡演年度场刊</b></div>
      <div class="chili-home-street-type">方街</div>
      <div class="chili-hero-copy">
        <div><span class="chili-copy-prefix"></span><b class="chili-copy-mode"></b><span class="chili-copy-suffix"></span></div>
        <small>接入 ChiliChill 方街巡演信号，把今天的代码任务混进地球声场。</small>
      </div>
      <div class="chili-home-wayfinding">
        <span>成都</span><i></i><span>长沙</span><i></i><span>天津</span><i></i><span>北京</span><i></i><span>深圳</span><i></i><span>厦门</span>
      </div>
      <div class="chili-lip-signal"><i></i><b></b><span>厚嘴唇星人<br>SIGNAL CREW</span></div>
      <div class="chili-tour-lens"></div>
      <div class="chili-member-sheet"></div>
      <div class="chili-home-orbit chili-orbit-a"></div>
      <div class="chili-home-orbit chili-orbit-b"></div>
      <canvas class="chili-portal-canvas"></canvas>
      <div class="chili-depth-floor"></div>
      <div class="chili-home-resident chili-home-cu"></div>
      <div class="chili-home-resident chili-home-yuh"></div>
      <div class="chili-depth-arc"></div>
      <div class="chili-home-pass"><small class="chili-live-code">LIVE INPUT / IDLE</small><b><span class="chili-live-name">方街声波台</span> · 07</b></div>
      <div class="chili-home-route"><span>EARTH</span><i></i><span>方街</span><i></i><span>CODEX</span></div>
    </div>
    <div class="chili-home-dispatch">
      <span><small>TOUR ARCHIVE</small><b>2026 · 方街巡演</b></span>
      <i></i>
      <span><small>SIGNAL CREW</small><b>Cu夏 + YuH</b></span>
      <i></i>
      <span><small>EARTH IP</small><b>厚嘴唇星人</b></span>
      <i></i>
      <span><small>LIVE WORKSPACE</small><b>CODEX MIX / 07</b></span>
    </div>
    <div class="chili-composer-wave"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
  `;

  const ensure = () => {
    if (window.__CODEX_CHILICHILL_SKIN_DISABLED__) return;
    const root = document.documentElement;
    if (!root) return;
    root.classList.add("codex-chilichill-skin");
    const variableMap = {
      logo: "--chili-logo",
      cu: "--chili-cu",
      yuh: "--chili-yuh",
      cover: "--chili-cover",
      market: "--chili-market",
      members: "--chili-members",
    };
    for (const [key, property] of Object.entries(variableMap)) {
      if (assetUrls[key]) root.style.setProperty(property, `url("${assetUrls[key]}")`);
    }

    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      (document.head || root).appendChild(style);
    }
    if (style.textContent !== cssText) {
      style.textContent = cssText;
      style.dataset.chiliVersion = VERSION;
    }

    const settingsNav = document.querySelector('nav[aria-label="设置"]');
    const settingsBox = settingsNav?.getBoundingClientRect();
    const isSettings = Boolean(settingsBox && settingsBox.width > 20 && settingsBox.height > 20);
    root.classList.toggle("chili-settings-open", isSettings);
    const settingsSidebar = isSettings ? settingsNav.closest(".app-shell-left-panel") : null;
    const shellMain =
      document.querySelector("main.main-surface") ||
      document.querySelector("main") ||
      settingsSidebar?.nextElementSibling ||
      null;
    const home = isSettings ? null : document.querySelector('[role="main"]:has([data-testid="home-icon"])');
    const threadScroller = home || isSettings ? null : document.querySelector(".thread-scroll-container");
    const isTask = Boolean(!home && !isSettings && threadScroller);
    const isUtility = Boolean(!home && !isTask);
    const nextShell = isSettings ? "settings" : home ? "home" : isTask ? "task" : "utility";
    const shellChanged = root.dataset.chiliShell !== nextShell;
    root.dataset.chiliShell = nextShell;
    for (const candidate of document.querySelectorAll('[role="main"].chili-home')) {
      if (candidate !== home) candidate.classList.remove("chili-home");
    }
    for (const candidate of document.querySelectorAll(".chili-settings-surface")) {
      if (candidate !== shellMain) candidate.classList.remove("chili-settings-surface");
    }
    if (home) home.classList.add("chili-home");
    if (!shellMain || !document.body) return;
    shellMain.classList.toggle("chili-home-shell", Boolean(home));
    shellMain.classList.toggle("chili-settings-surface", isSettings);

    let chrome = document.getElementById(CHROME_ID);
    if (!chrome || chrome.parentElement !== document.body || chrome.dataset.chiliVersion !== "11") {
      portal?.destroy?.();
      portal = null;
      visualizer?.destroy?.();
      visualizer = null;
      chrome?.remove();
      chrome = document.createElement("div");
      chrome.id = CHROME_ID;
      chrome.dataset.chiliVersion = "11";
      chrome.setAttribute("aria-hidden", "true");
      chrome.innerHTML = chromeMarkup;
      document.body.appendChild(chrome);
    }

    const signalCanvas = chrome.querySelector(".chili-signal-canvas");
    if (signalCanvas && visualizer?.canvas !== signalCanvas) {
      portal?.destroy?.();
      portal = null;
      visualizer?.destroy?.();
      visualizer = createSignalField(signalCanvas);
      if (window[STATE_KEY]) window[STATE_KEY].visualizer = visualizer;
    }
    const portalCanvas = chrome.querySelector(".chili-portal-canvas");
    if (portalCanvas && (portal?.canvas !== portalCanvas || portal?.signalVisualizer !== visualizer)) {
      portal?.destroy?.();
      portal = createPortalField(portalCanvas, visualizer, Boolean(home));
      if (window[STATE_KEY]) window[STATE_KEY].portal = portal;
    }
    portal?.setActive?.(Boolean(home));

    const nativeTitle = home?.querySelector('[data-feature="game-source"]') || null;
    document.querySelectorAll(".chili-native-title-mirrored").forEach((node) => {
      if (node !== nativeTitle) node.classList.remove("chili-native-title-mirrored");
    });
    const heroCopy = chrome.querySelector(".chili-hero-copy");
    if (nativeTitle && heroCopy) {
      const fullText = (nativeTitle.textContent || "").replace(/\s+/g, "").trim();
      const modeText = (nativeTitle.querySelector("button")?.textContent || "").replace(/\s+/g, "").trim();
      const modeIndex = modeText ? fullText.indexOf(modeText) : -1;
      const prefix = modeIndex >= 0 ? fullText.slice(0, modeIndex) : fullText;
      const suffix = modeIndex >= 0 ? fullText.slice(modeIndex + modeText.length) : "";
      heroCopy.querySelector(".chili-copy-prefix").textContent = prefix;
      heroCopy.querySelector(".chili-copy-mode").textContent = modeText;
      heroCopy.querySelector(".chili-copy-suffix").textContent = suffix;
      nativeTitle.classList.add("chili-native-title-mirrored");
    }

    const shellBox = shellMain.getBoundingClientRect();
    chrome.style.left = `${Math.round(shellBox.left)}px`;
    chrome.style.top = `${Math.round(shellBox.top)}px`;
    chrome.style.width = `${Math.round(shellBox.width)}px`;
    chrome.style.height = `${Math.round(shellBox.height)}px`;
    chrome.classList.toggle("chili-home-shell", Boolean(home));
    chrome.classList.toggle("chili-task-shell", isTask);
    chrome.classList.toggle("chili-utility-shell", isUtility);
    chrome.classList.toggle("chili-settings-shell", isSettings);
    if (shellChanged) visualizer?.wake?.(900);
    bindRouteScroll(isTask ? threadScroller : null);
    if (!home) visualizer?.resetTrack?.();
    const summaryPanel = document.querySelector('[data-pip-obstacle="thread-summary-panel"]');
    const quickChatPanel = document.querySelector('[data-pip-obstacle="quick-chat"]');
    const summaryBox = summaryPanel?.getBoundingClientRect();
    const quickChatBox = quickChatPanel?.getBoundingClientRect();
    chrome.classList.toggle(
      "chili-quick-chat-open",
      Boolean(quickChatBox && quickChatBox.width > 20 && quickChatBox.height > 20),
    );
    chrome.classList.toggle(
      "chili-native-panel-open",
      Boolean(
        (summaryBox && summaryBox.width > 20 && summaryBox.height > 20) ||
        (quickChatBox && quickChatBox.width > 20 && quickChatBox.height > 20)
      ),
    );

    const hero = home?.firstElementChild?.firstElementChild?.firstElementChild || null;
    if (hero) {
      const heroBox = hero.getBoundingClientRect();
      chrome.style.setProperty("--chili-hero-x", `${Math.round(heroBox.left - shellBox.left)}px`);
      chrome.style.setProperty("--chili-hero-y", `${Math.round(heroBox.top - shellBox.top)}px`);
      chrome.style.setProperty("--chili-hero-w", `${Math.round(heroBox.width)}px`);
      chrome.style.setProperty("--chili-hero-h", `${Math.round(heroBox.height)}px`);
    }

    const composer = document.querySelector(".composer-surface-chrome");
    chrome.classList.toggle("chili-has-composer", Boolean(composer));
    if (composer) {
      const composerBox = composer.getBoundingClientRect();
      chrome.style.setProperty("--chili-composer-x", `${Math.round(composerBox.left - shellBox.left)}px`);
      chrome.style.setProperty("--chili-composer-y", `${Math.round(composerBox.top - shellBox.top)}px`);
      chrome.style.setProperty("--chili-composer-w", `${Math.round(composerBox.width)}px`);
      chrome.style.setProperty("--chili-composer-h", `${Math.round(composerBox.height)}px`);
    }
    scheduleSurfaceActivity();
  };

  const cleanup = () => {
    window.__CODEX_CHILICHILL_SKIN_DISABLED__ = true;
    portal?.destroy?.();
    visualizer?.destroy?.();
    destroyBindings();
    document.documentElement?.classList.remove("codex-chilichill-skin", "chili-settings-open");
    for (const property of [
      "--chili-logo", "--chili-cu", "--chili-yuh", "--chili-cover",
      "--chili-market", "--chili-members", "--chili-shift-x", "--chili-shift-y", "--chili-live-accent", "--chili-route-progress",
    ]) document.documentElement?.style.removeProperty(property);
    if (document.documentElement) {
      delete document.documentElement.dataset.chiliTrack;
      delete document.documentElement.dataset.chiliIntegrated;
      delete document.documentElement.dataset.chiliActivity;
      delete document.documentElement.dataset.chiliShell;
    }
    document.querySelectorAll(".chili-home").forEach((node) => node.classList.remove("chili-home"));
    document.querySelectorAll(".chili-home-shell").forEach((node) => node.classList.remove("chili-home-shell"));
    document.querySelectorAll(".chili-settings-surface").forEach((node) => node.classList.remove("chili-settings-surface"));
    document.querySelectorAll(".chili-native-title-mirrored").forEach((node) => node.classList.remove("chili-native-title-mirrored"));
    document.getElementById(STYLE_ID)?.remove();
    document.getElementById(CHROME_ID)?.remove();
    const state = window[STATE_KEY];
    state?.observer?.disconnect();
    if (state?.timer) clearInterval(state.timer);
    if (state?.scheduler?.timeout) clearTimeout(state.scheduler.timeout);
    Object.values(state?.assetUrls || {}).forEach((url) => URL.revokeObjectURL(url));
    delete window[STATE_KEY];
    return true;
  };

  const scheduler = { timeout: null };
  const scheduleEnsure = () => {
    if (scheduler.timeout) clearTimeout(scheduler.timeout);
    scheduler.timeout = setTimeout(() => {
      scheduler.timeout = null;
      ensure();
    }, 160);
  };
  const observer = new MutationObserver(scheduleEnsure);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  const timer = setInterval(ensure, 2800);
  document.addEventListener("focusin", onSurfaceFocus, true);
  document.addEventListener("focusout", scheduleSurfaceActivity, true);
  document.addEventListener("input", onSurfaceInput, true);
  window[STATE_KEY] = {
    ensure,
    cleanup,
    observer,
    timer,
    scheduler,
    bindings: { destroy: destroyBindings },
    assetUrls,
    visualizer,
    portal,
    version: VERSION,
  };
  ensure();
  return { installed: true, version: VERSION };
})(__CHILI_CSS_JSON__, __CHILI_ASSETS_JSON__)
