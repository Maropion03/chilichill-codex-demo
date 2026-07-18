const root = document.documentElement;
const modeButtons = [...document.querySelectorAll(".mode-button")];
const routeStatus = document.querySelector("#route-status");
const terminalStatus = document.querySelector("#terminal-status");
const liveLabel = document.querySelector("#live-label");
const slice = document.querySelector(".glitch-slice");
const mapToggle = document.querySelector("#map-toggle");
const mapOverlay = document.querySelector("#map-overlay");
const mapClose = document.querySelector(".map-close");
const composer = document.querySelector("#composer");
const toast = document.querySelector("#toast");

const copy = {
  idle: {
    route: "驻地观察 · 空闲",
    terminal: "○ agent is idle at station 07",
    live: "等待启动",
  },
  running: {
    route: "夜间施工 · 运行中",
    terminal: "● agent is moving through the night route",
    live: "正在施工",
  },
  complete: {
    route: "路线点亮 · 已完成",
    terminal: "✓ station 07 completed — route light is on",
    live: "已经完成",
  },
};

let currentMode = "idle";
let toastTimer;

function setMode(mode) {
  if (!copy[mode] || mode === currentMode) return;
  currentMode = mode;
  root.dataset.mode = mode;
  routeStatus.textContent = copy[mode].route;
  terminalStatus.textContent = copy[mode].terminal;
  liveLabel.textContent = copy[mode].live;

  modeButtons.forEach((button) => {
    const active = button.dataset.mode === mode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  slice.classList.remove("is-switching");
  requestAnimationFrame(() => slice.classList.add("is-switching"));
  window.dispatchEvent(new CustomEvent("fangjie:mode", { detail: { mode } }));
}

modeButtons.forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
  button.setAttribute("aria-pressed", String(button.classList.contains("is-active")));
});

const initialMode = new URLSearchParams(window.location.search).get("mode");
if (initialMode && initialMode !== currentMode) setMode(initialMode);

function setMap(open) {
  mapOverlay.classList.toggle("is-open", open);
  mapOverlay.setAttribute("aria-hidden", String(!open));
  mapToggle.setAttribute("aria-expanded", String(open));
  if (open) mapClose.focus();
}

mapToggle.addEventListener("click", () => setMap(true));
mapClose.addEventListener("click", () => setMap(false));
mapOverlay.addEventListener("click", (event) => {
  if (event.target === mapOverlay) setMap(false);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") setMap(false);
});

composer.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = composer.querySelector("textarea");
  if (!input.value.trim()) {
    input.focus();
    return;
  }
  input.value = "";
  toast.textContent = "演示模式：指令已送往方街 07 号站";
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2600);
});

// Lightweight WebGL backdrop: procedural street-grid signals, no external dependency.
const canvas = document.querySelector("#street-shader");
const gl = canvas.getContext("webgl", { alpha: true, antialias: false });

if (gl) {
  const vertexSource = `
    attribute vec2 position;
    void main() { gl_Position = vec4(position, 0.0, 1.0); }
  `;

  const fragmentSource = `
    precision mediump float;
    uniform vec2 resolution;
    uniform float time;
    uniform float mode;

    float line(float value, float width) {
      return smoothstep(width, 0.0, abs(value));
    }

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / resolution.xy;
      vec2 p = uv - 0.5;
      p.x *= resolution.x / resolution.y;

      float drift = time * (0.012 + mode * 0.045);
      vec2 gridUv = p * vec2(8.0, 6.0);
      float vertical = line(fract(gridUv.x + drift) - 0.5, 0.014 + mode * 0.006);
      float horizontal = line(fract(gridUv.y - drift * 0.6) - 0.5, 0.012 + mode * 0.005);
      float grid = max(vertical, horizontal) * 0.34;

      float ring = line(length(p - vec2(0.34, -0.08)) - (0.21 + 0.02 * sin(time * 0.7)), 0.005);
      float diagonal = line(p.y - p.x * 0.42 - 0.13, 0.007);
      float stars = step(0.992 - mode * 0.004, hash(floor((p + drift) * 58.0)));

      vec3 day = vec3(0.09, 0.31, 0.62);
      vec3 night = vec3(0.30, 0.89, 0.85);
      vec3 accent = mix(day, night, mode);
      float alpha = grid * 0.16 + ring * 0.34 + diagonal * 0.12 + stars * mode * 0.24;
      gl_FragColor = vec4(accent, alpha);
    }
  `;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(shader));
    }
    return shader;
  }

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );

  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const resolution = gl.getUniformLocation(program, "resolution");
  const time = gl.getUniformLocation(program, "time");
  const modeUniform = gl.getUniformLocation(program, "mode");
  const modeTargets = { idle: 0, running: 1, complete: 0.28 };
  let shaderMode = 0;

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.floor(window.innerWidth * ratio);
    const height = Math.floor(window.innerHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
  }

  function render(timestamp) {
    resize();
    shaderMode += (modeTargets[currentMode] - shaderMode) * 0.035;
    gl.uniform2f(resolution, canvas.width, canvas.height);
    gl.uniform1f(time, timestamp * 0.001);
    gl.uniform1f(modeUniform, shaderMode);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
}
