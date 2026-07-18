import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

function parseArgs(argv) {
  const options = { port: 9335, mode: "watch", timeoutMs: 30000, screenshot: null, reload: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--port") options.port = Number(argv[++i]);
    else if (arg === "--once") options.mode = "once";
    else if (arg === "--watch") options.mode = "watch";
    else if (arg === "--verify") options.mode = "verify";
    else if (arg === "--remove") options.mode = "remove";
    else if (arg === "--timeout-ms") options.timeoutMs = Number(argv[++i]);
    else if (arg === "--screenshot") options.screenshot = path.resolve(argv[++i]);
    else if (arg === "--reload") options.reload = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!Number.isInteger(options.port) || options.port < 1024 || options.port > 65535) {
    throw new Error(`Invalid port: ${options.port}`);
  }
  return options;
}

class CdpSession {
  constructor(target) {
    this.target = target;
    this.ws = new WebSocket(target.webSocketDebuggerUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
  }

  async open() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (event) => this.onMessage(event));
    this.ws.addEventListener("close", () => {
      this.closed = true;
      for (const waiter of this.pending.values()) waiter.reject(new Error("CDP socket closed"));
      this.pending.clear();
    });
    await this.send("Runtime.enable");
    await this.send("Page.enable");
    return this;
  }

  onMessage(event) {
    const message = JSON.parse(String(event.data));
    if (message.id) {
      const waiter = this.pending.get(message.id);
      if (!waiter) return;
      this.pending.delete(message.id);
      if (message.error) waiter.reject(new Error(`${message.error.message} (${message.error.code})`));
      else waiter.resolve(message.result);
      return;
    }
    for (const listener of this.listeners.get(message.method) ?? []) listener(message.params ?? {});
  }

  on(method, listener) {
    const listeners = this.listeners.get(method) ?? [];
    listeners.push(listener);
    this.listeners.set(method, listeners);
  }

  send(method, params = {}) {
    if (this.closed) return Promise.reject(new Error("CDP session is closed"));
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: false,
    });
    if (result.exceptionDetails) {
      const detail = result.exceptionDetails.exception?.description ?? result.exceptionDetails.text;
      throw new Error(`Renderer evaluation failed: ${detail}`);
    }
    return result.result?.value;
  }

  close() {
    if (!this.closed) this.ws.close();
    this.closed = true;
  }
}

async function waitForTargets(port, timeoutMs, includeAuxiliary = false) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const targets = await response.json();
      const pages = targets.filter((item) => {
        const url = String(item?.url || "");
        const isAvatarOverlay = url.includes("initialRoute=%2Favatar-overlay") || url.includes("/avatar-overlay");
        const isQuickChatPrewarm = url.includes("initialRoute=%2Fchatgpt%2Fquick-chat") || url.includes("/chatgpt/quick-chat");
        return item.type === "page" && url.startsWith("app://") && !isQuickChatPrewarm && (includeAuxiliary || !isAvatarOverlay);
      });
      if (pages.length) return pages;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  throw new Error(`No Codex renderer target on 127.0.0.1:${port}: ${lastError?.message ?? "timed out"}`);
}

async function loadPayload() {
  const [css, template, logo, cu, yuh, cover, market, members] = await Promise.all([
    fs.readFile(path.join(root, "assets", "chili-skin.css"), "utf8"),
    fs.readFile(path.join(root, "assets", "renderer-inject.js"), "utf8"),
    fs.readFile(path.join(root, "assets", "chilichill-logo.png")),
    fs.readFile(path.join(root, "assets", "cu-aigc-cutout.png")),
    fs.readFile(path.join(root, "assets", "yuh-aigc-cutout.png")),
    fs.readFile(path.join(root, "assets", "cover-2026.webp")),
    fs.readFile(path.join(root, "assets", "market-map.webp")),
    fs.readFile(path.join(root, "assets", "members-cu-yuh.webp")),
  ]);
  const assets = {
    logo: `data:image/png;base64,${logo.toString("base64")}`,
    cu: `data:image/png;base64,${cu.toString("base64")}`,
    yuh: `data:image/png;base64,${yuh.toString("base64")}`,
    cover: `data:image/webp;base64,${cover.toString("base64")}`,
    market: `data:image/webp;base64,${market.toString("base64")}`,
    members: `data:image/webp;base64,${members.toString("base64")}`,
  };
  return template
    .replace("__CHILI_CSS_JSON__", JSON.stringify(css))
    .replace("__CHILI_ASSETS_JSON__", JSON.stringify(assets));
}

async function connectTarget(target) {
  return new CdpSession(target).open();
}

async function applyToSession(session, payload) {
  return session.evaluate(payload);
}

async function removeFromSession(session) {
  return session.evaluate(`(() => {
    window.__CODEX_CHILICHILL_SKIN_DISABLED__ = true;
    const state = window.__CODEX_CHILICHILL_SKIN_STATE__;
    if (state?.cleanup) return state.cleanup();
    document.documentElement?.classList.remove('codex-chilichill-skin', 'chili-settings-open');
    for (const property of [
      '--chili-logo', '--chili-cu', '--chili-yuh', '--chili-cover',
      '--chili-market', '--chili-members', '--chili-shift-x', '--chili-shift-y',
      '--chili-live-accent', '--chili-route-progress',
    ]) {
      document.documentElement?.style.removeProperty(property);
    }
    if (document.documentElement) {
      delete document.documentElement.dataset.chiliTrack;
      delete document.documentElement.dataset.chiliIntegrated;
      delete document.documentElement.dataset.chiliActivity;
      delete document.documentElement.dataset.chiliShell;
    }
    document.getElementById('codex-chilichill-skin-style')?.remove();
    document.getElementById('codex-chilichill-skin-chrome')?.remove();
    document.querySelectorAll('.chili-native-title-mirrored').forEach((node) => node.classList.remove('chili-native-title-mirrored'));
    document.querySelectorAll('.chili-settings-surface').forEach((node) => node.classList.remove('chili-settings-surface'));
    return true;
  })()`);
}

async function verifySession(session) {
  return session.evaluate(`(() => {
    const box = (node) => {
      if (!node) return null;
      const r = node.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const home = document.querySelector('.chili-home');
    const settingsNav = document.querySelector('nav[aria-label="设置"]');
    const settingsSurface = document.querySelector('.chili-settings-surface');
    const settingsSidebar = settingsNav?.closest('.app-shell-left-panel') ?? null;
    const suggestions = home?.querySelector('.group\\\\/home-suggestions') ?? null;
    const cards = suggestions ? [...suggestions.querySelectorAll('button')].map(box) : [];
    const chrome = document.getElementById('codex-chilichill-skin-chrome');
    const signalCanvas = document.querySelector('.chili-signal-canvas');
    const portalCanvas = document.querySelector('.chili-portal-canvas');
    const taskRoute = chrome?.querySelector('.chili-task-route') ?? null;
    const taskIpWindow = chrome?.querySelector('.chili-task-ip-window') ?? null;
    const taskCrewMeta = chrome?.querySelector('.chili-task-crew-meta') ?? null;
    const taskOrbit = chrome?.querySelector('.chili-task-orbit') ?? null;
    const utilityGrid = chrome?.querySelector('.chili-utility-grid') ?? null;
    const utilityMark = chrome?.querySelector('.chili-utility-mark') ?? null;
    const quickChat = document.querySelector('[data-pip-obstacle="quick-chat"]');
    const quickChatHeader = quickChat?.querySelector('header') ?? null;
    const shellMode = home
      ? 'home'
      : chrome?.classList.contains('chili-settings-shell')
        ? 'settings'
      : chrome?.classList.contains('chili-task-shell')
        ? 'task'
        : chrome?.classList.contains('chili-utility-shell')
          ? 'utility'
          : 'unknown';
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animations = document.getAnimations();
    const animationNames = [...new Set(animations.map((animation) => animation.animationName).filter(Boolean))];
    const runningAnimations = animations.filter((animation) => animation.playState === 'running').length;
    const registeredChiliAnimations = animationNames.filter((name) => name.startsWith('chili-')).length;
    const requiredHomeAnimations = [
      'chili-wave-stretch', 'chili-glass-sweep', 'chili-type-breathe', 'chili-depth-arc',
    ];
    const visualizer = window.__CODEX_CHILICHILL_SKIN_STATE__?.visualizer;
    const portal = window.__CODEX_CHILICHILL_SKIN_STATE__?.portal;
    let signalGl = null;
    try { signalGl = signalCanvas?.getContext('webgl') ?? null; } catch {}
    const signalFallback = Boolean(signalCanvas?.classList.contains('chili-webgl-fallback'));
    let portalGl = null;
    try { portalGl = portalCanvas?.getContext('webgl') ?? null; } catch {}
    const portalFallback = Boolean(portalCanvas?.classList.contains('chili-webgl-fallback'));
    const mirroredTitle = home?.querySelector('.chili-native-title-mirrored') ?? null;
    const result = {
      installed: document.documentElement.classList.contains('codex-chilichill-skin'),
      version: window.__CODEX_CHILICHILL_SKIN_STATE__?.version ?? null,
      stylePresent: Boolean(document.getElementById('codex-chilichill-skin-style')),
      chromePresent: Boolean(chrome),
      chromeVersion: chrome?.dataset.chiliVersion ?? null,
      shellMode,
      shellDataset: document.documentElement.dataset.chiliShell ?? null,
      settings: {
        present: Boolean(settingsNav),
        rootClass: document.documentElement.classList.contains('chili-settings-open'),
        shellClass: Boolean(chrome?.classList.contains('chili-settings-shell')),
        nav: box(settingsNav),
        sidebar: box(settingsSidebar),
        surface: box(settingsSurface),
        sidebarBackgroundColor: settingsSidebar ? getComputedStyle(settingsSidebar).backgroundColor : null,
        surfaceBackgroundImage: settingsSurface ? getComputedStyle(settingsSurface).backgroundImage : null,
      },
      heroCopy: (chrome?.querySelector('.chili-hero-copy > div')?.textContent ?? '').trim() || null,
      nativeTitleMirror: {
        count: document.querySelectorAll('.chili-native-title-mirrored').length,
        opacity: mirroredTitle ? getComputedStyle(mirroredTitle).opacity : null,
      },
      chromePointerEvents: getComputedStyle(chrome || document.body).pointerEvents,
      trackState: document.documentElement.dataset.chiliTrack ?? null,
      activityState: document.documentElement.dataset.chiliActivity ?? null,
      liveReadout: {
        code: chrome?.querySelector('.chili-live-code')?.textContent ?? null,
        name: chrome?.querySelector('.chili-live-name')?.textContent ?? null,
      },
      homePresent: Boolean(home),
      suggestionsPresent: Boolean(suggestions),
      hero: box(home?.firstElementChild?.firstElementChild?.firstElementChild),
      cards,
      depthFloor: box(chrome?.querySelector('.chili-depth-floor')),
      depthArc: box(chrome?.querySelector('.chili-depth-arc')),
      homeDispatch: box(chrome?.querySelector('.chili-home-dispatch')),
      routeHead: box(chrome?.querySelector('.chili-route-head')),
      routeProgress: getComputedStyle(document.documentElement).getPropertyValue('--chili-route-progress').trim() || null,
      taskDecorations: {
        routeDisplay: taskRoute ? getComputedStyle(taskRoute).display : null,
        ipDisplay: taskIpWindow ? getComputedStyle(taskIpWindow).display : null,
        ipOpacity: taskIpWindow ? getComputedStyle(taskIpWindow).opacity : null,
        crewMeta: box(taskCrewMeta),
        crewMetaDisplay: taskCrewMeta ? getComputedStyle(taskCrewMeta).display : null,
        crewMetaOpacity: taskCrewMeta ? getComputedStyle(taskCrewMeta).opacity : null,
        orbitDisplay: taskOrbit ? getComputedStyle(taskOrbit).display : null,
        orbitOpacity: taskOrbit ? getComputedStyle(taskOrbit).opacity : null,
      },
      utilityDecorations: {
        grid: box(utilityGrid),
        gridDisplay: utilityGrid ? getComputedStyle(utilityGrid).display : null,
        mark: box(utilityMark),
        markDisplay: utilityMark ? getComputedStyle(utilityMark).display : null,
      },
      quickChat: {
        box: box(quickChat),
        openClass: Boolean(chrome?.classList.contains('chili-quick-chat-open')),
        borderTopRightRadius: quickChat ? getComputedStyle(quickChat).borderTopRightRadius : null,
        backgroundImage: quickChat ? getComputedStyle(quickChat).backgroundImage : null,
        headerBackgroundColor: quickChatHeader ? getComputedStyle(quickChatHeader).backgroundColor : null,
      },
      signalCanvas: box(signalCanvas),
      portalCanvas: box(portalCanvas),
      integratedState: document.documentElement.dataset.chiliIntegrated ?? null,
      signalRenderer: {
        webgl: Boolean(signalGl),
        contextLost: signalGl?.isContextLost?.() ?? null,
        fallback: signalFallback,
        frameCount: visualizer?.frameCount ?? null,
        running: visualizer?.running ?? null,
        sleeping: visualizer?.sleeping ?? null,
        activeTrack: visualizer?.activeTrack ?? null,
        activity: visualizer?.activity ?? null,
        surfaceEnergy: visualizer?.surfaceEnergy ?? null,
        crewTexturesReady: visualizer?.crewTexturesReady ?? null,
        frameCap: visualizer?.frameCap ?? null,
        pixelRatio: visualizer?.pixelRatio ?? null,
        energy: visualizer?.energy ?? null,
        accent: visualizer?.accent ?? null,
      },
      portalRenderer: {
        webgl: Boolean(portalGl),
        contextLost: portalGl?.isContextLost?.() ?? null,
        fallback: portalFallback,
        texturesReady: portal?.texturesReady ?? null,
        frameCap: portal?.frameCap ?? null,
        pixelRatio: portal?.pixelRatio ?? null,
        frameCount: portal?.frameCount ?? null,
        running: portal?.running ?? null,
        sleeping: portal?.sleeping ?? null,
      },
      reducedMotion,
      runningAnimations,
      registeredChiliAnimations,
      animationNames,
      composer: box(document.querySelector('.composer-surface-chrome')),
      sidebar: box(document.querySelector('aside.app-shell-left-panel') || settingsSidebar),
      projectSelector: box(document.querySelector('.group\\\\/project-selector button')),
      viewport: { width: innerWidth, height: innerHeight },
      documentOverflow: {
        x: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        y: document.documentElement.scrollHeight > document.documentElement.clientHeight,
      },
    };
    const signalRendererPass = result.signalRenderer.fallback || (
      result.signalRenderer.webgl && result.signalRenderer.contextLost === false && result.signalRenderer.frameCount > 0 &&
      [30, 60].includes(result.signalRenderer.frameCap) && result.signalRenderer.pixelRatio <= 1.26 &&
      (result.reducedMotion || result.signalRenderer.running === true ||
        (result.signalRenderer.activity === 'idle' && result.signalRenderer.sleeping === true))
    );
    const portalRendererPass = result.portalRenderer.fallback || (
      result.portalRenderer.webgl && result.portalRenderer.contextLost === false &&
      result.portalRenderer.texturesReady === true && result.portalRenderer.frameCount > 0 &&
      [30, 60].includes(result.portalRenderer.frameCap) && result.portalRenderer.pixelRatio > 0 && result.portalRenderer.pixelRatio <= 1.36 &&
      result.integratedState === 'ready' && (result.reducedMotion || result.portalRenderer.running === true ||
        (result.activityState === 'idle' && result.portalRenderer.sleeping === true))
    );
    const homeMotionPass = result.reducedMotion || requiredHomeAnimations.every((name) =>
      (name === 'chili-wave-stretch' && !result.suggestionsPresent) || animationNames.includes(name)
    );
    const taskRoutePass = result.shellMode !== 'task' || (
      Boolean(result.routeHead) && Boolean(result.routeProgress) && result.taskDecorations.routeDisplay !== 'none' &&
      result.taskDecorations.ipDisplay === 'none' && result.taskDecorations.crewMetaDisplay !== 'none' &&
      Boolean(result.taskDecorations.crewMeta?.width) && result.signalRenderer.crewTexturesReady === true
    );
    const isUtilityMode = result.shellMode === 'utility' || result.shellMode === 'settings';
    const utilityPass = !isUtilityMode || (
      result.utilityDecorations.gridDisplay !== 'none' && Boolean(result.utilityDecorations.grid) &&
      result.utilityDecorations.markDisplay !== 'none' && Boolean(result.utilityDecorations.mark) &&
      result.taskDecorations.routeDisplay === 'none' && result.taskDecorations.ipDisplay === 'none' && result.taskDecorations.orbitDisplay === 'none'
    );
    const settingsPass = result.shellMode !== 'settings' || (
      result.settings.present && result.settings.rootClass && result.settings.shellClass &&
      Boolean(result.settings.nav) && Boolean(result.settings.sidebar) && Boolean(result.settings.surface) &&
      result.settings.surfaceBackgroundImage !== 'none'
    );
    const surfaceControlPass = isUtilityMode || Boolean(result.composer);
    const motionPass = result.reducedMotion || result.registeredChiliAnimations >= (isUtilityMode ? 3 : 6);
    const quickChatVisible = Boolean(result.quickChat.box?.width && result.quickChat.box?.height);
    const quickChatPass = !quickChatVisible || (
      result.quickChat.openClass && result.quickChat.borderTopRightRadius === '30px' &&
      result.quickChat.backgroundImage !== 'none' && result.quickChat.headerBackgroundColor === 'rgb(7, 17, 38)' &&
      result.taskDecorations.ipOpacity === '0' && result.taskDecorations.crewMetaOpacity === '0' && result.taskDecorations.orbitOpacity === '0'
    );
    const activityPass = ['idle', 'compose', 'route', 'signal'].includes(result.activityState) &&
      result.signalRenderer.activity === result.activityState && Number.isFinite(result.signalRenderer.surfaceEnergy);
    result.pass = result.installed && result.stylePresent && result.chromePresent && result.chromeVersion === '11' &&
      result.shellDataset === result.shellMode &&
      result.chromePointerEvents === 'none' && surfaceControlPass && Boolean(result.sidebar) &&
      !result.documentOverflow.x && signalRendererPass && taskRoutePass && utilityPass && settingsPass && quickChatPass && activityPass && motionPass &&
      (!result.homePresent || (Boolean(result.hero) && Boolean(result.signalCanvas) && Boolean(result.portalCanvas) &&
        portalRendererPass && Boolean(result.depthFloor) &&
        Boolean(result.depthArc) && Boolean(result.projectSelector) && Boolean(result.heroCopy) &&
        (result.viewport.height <= 820 || Boolean(result.homeDispatch?.width)) &&
        result.nativeTitleMirror.count === 1 && result.nativeTitleMirror.opacity === '0' &&
        Boolean(result.liveReadout.code) && Boolean(result.liveReadout.name) && homeMotionPass &&
        (!result.suggestionsPresent || (result.cards.length >= 2 && result.cards.length <= 4))));
    return result;
  })()`);
}

async function waitForVerifiedSession(session, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastResult;
  while (Date.now() < deadline) {
    lastResult = await verifySession(session);
    if (lastResult.pass) return lastResult;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return lastResult;
}

async function capture(session, outputPath) {
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await session.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await session.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  const viewport = await session.evaluate("({ width: innerWidth, height: innerHeight })");
  await session.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: Math.round(viewport.width * 0.64),
    y: Math.round(viewport.height * 0.62),
    button: "none",
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const result = await session.send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: false,
  });
  await fs.writeFile(outputPath, Buffer.from(result.data, "base64"));
}

async function runOneShot(options) {
  const targets = await waitForTargets(options.port, options.timeoutMs, options.mode === "remove");
  const payload = (options.mode === "once" || options.reload) ? await loadPayload() : null;
  const results = [];
  for (const target of targets) {
    const session = await connectTarget(target);
    try {
      if (options.mode === "remove") await removeFromSession(session);
      else if (options.mode === "once") await applyToSession(session, payload);
      if (options.mode === "once") {
        await new Promise((resolve) => setTimeout(resolve, 850));
      }
      if (options.reload) {
        await session.send("Page.reload", { ignoreCache: true });
        await new Promise((resolve) => setTimeout(resolve, 1600));
        if (options.mode !== "remove") await applyToSession(session, payload);
      }
      const verified = options.mode === "remove"
        ? await session.evaluate("!document.documentElement.classList.contains('codex-chilichill-skin')")
        : (options.reload || options.mode === "once")
          ? await waitForVerifiedSession(session, options.timeoutMs)
          : await verifySession(session);
      results.push({ targetId: target.id, title: target.title, url: target.url, result: verified });
      if (options.screenshot) await capture(session, options.screenshot);
    } finally {
      session.close();
    }
  }
  console.log(JSON.stringify({ mode: options.mode, port: options.port, targets: results }, null, 2));
  if (options.mode === "verify" && results.some((item) => !item.result.pass)) process.exitCode = 2;
}

async function runWatch(options) {
  const payload = await loadPayload();
  const sessions = new Map();
  let stopping = false;
  const stop = () => { stopping = true; };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  while (!stopping) {
    let targets = [];
    try {
      targets = await waitForTargets(options.port, 2000);
    } catch (error) {
      console.error(`[chilichill-skin] ${new Date().toISOString()} ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 1000));
      continue;
    }

    const activeIds = new Set(targets.map((target) => target.id));
    for (const [id, session] of sessions) {
      if (!activeIds.has(id) || session.closed) {
        session.close();
        sessions.delete(id);
      }
    }

    for (const target of targets) {
      if (sessions.has(target.id)) continue;
      try {
        const session = await connectTarget(target);
        session.on("Page.loadEventFired", () => {
          setTimeout(() => applyToSession(session, payload).catch((error) => {
            console.error(`[chilichill-skin] reinject failed: ${error.message}`);
          }), 250);
        });
        await applyToSession(session, payload);
        sessions.set(target.id, session);
        console.log(`[chilichill-skin] injected target ${target.id} (${target.title || target.url})`);
      } catch (error) {
        console.error(`[chilichill-skin] inject failed for ${target.id}: ${error.message}`);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 900));
  }

  for (const session of sessions.values()) session.close();
}

const options = parseArgs(process.argv.slice(2));
if (options.mode === "watch") await runWatch(options);
else await runOneShot(options);
