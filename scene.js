'use strict';

(() => {
  const FRAME_COUNT = 97;
  const MAX_FRAME = FRAME_COUNT - 1;
  const FRAME_DIR = 'frames/';

  const root = document.documentElement;
  const stage = document.querySelector('.stage');
  const optic = document.getElementById('optic');
  const counter = document.getElementById('counter');
  const sceneBadge = document.getElementById('scene-badge');
  const slider = document.getElementById('frame-slider');
  const modeBtn = document.getElementById('mode');
  const printBtn = document.getElementById('print');
  const scenes = Array.from(document.querySelectorAll('.scene'));
  const dots = Array.from(document.querySelectorAll('.chapter-rail a'));
  const navLinks = Array.from(document.querySelectorAll('.topbar nav a[href^="#"]'));
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');

  if (!optic || !slider || !modeBtn) return;

  const THEMES = {
    hero: ['rgba(52, 118, 255, 0.30)', 'rgba(255, 110, 43, 0.20)'],
    vision: ['rgba(46, 178, 255, 0.26)', 'rgba(255, 110, 43, 0.16)'],
    ai: ['rgba(255, 110, 43, 0.28)', 'rgba(89, 217, 255, 0.24)'],
    findback: ['rgba(62, 214, 186, 0.24)', 'rgba(72, 134, 255, 0.22)'],
    systems: ['rgba(128, 108, 255, 0.24)', 'rgba(255, 118, 56, 0.18)'],
    resume: ['rgba(148, 186, 255, 0.16)', 'rgba(255, 110, 43, 0.10)'],
    finale: ['rgba(52, 118, 255, 0.28)', 'rgba(255, 110, 43, 0.26)'],
  };

  const frameCache = new Array(FRAME_COUNT);
  const frameLoaded = new Array(FRAME_COUNT).fill(false);

  let targetProgress = 0;
  let displayProgress = 0;
  let currentFrame = 0;
  let stillMode = media.matches;
  let manualLock = false;
  let lastScrollY = window.scrollY;
  let activeSceneIdx = 0;
  let rafId = 0;

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    return 1 - (1 - t) ** 3;
  }

  function frameUrl(index) {
    return `${FRAME_DIR}${index}.webp`;
  }

  function formatCounter(index) {
    return `OPTICS / ${String(index + 1).padStart(3, '0')}`;
  }

  function preloadFrame(index) {
    if (index < 0 || index > MAX_FRAME || frameCache[index]) return;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      frameLoaded[index] = true;
    };
    img.src = frameUrl(index);
    frameCache[index] = img;
  }

  function preloadSequence() {
    const priority = [0, 48, 96, 24, 72, 12, 36, 60, 84];
    for (const i of priority) preloadFrame(i);

    let cursor = 0;
    function loadBatch() {
      let count = 0;
      while (cursor < FRAME_COUNT && count < 5) {
        if (!frameCache[cursor]) {
          preloadFrame(cursor);
          count++;
        }
        cursor++;
      }
      if (cursor < FRAME_COUNT) {
        if ('requestIdleCallback' in window) {
          window.requestIdleCallback(loadBatch, { timeout: 220 });
        } else {
          window.setTimeout(loadBatch, 22);
        }
      }
    }
    loadBatch();
  }

  function computeScrollProgress() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return clamp(window.scrollY / maxScroll, 0, 1);
  }

  function applyLensPose(p) {
    const spread = Math.sin(Math.PI * p) ** 2;
    root.style.setProperty('--progress', p.toFixed(4));
    root.style.setProperty('--spread', spread.toFixed(4));

    if (stillMode || !stage) return;

    // Choreograph the lens gently across the 7 scenes so copy stays clear and the 3D object feels alive
    const isNarrow = window.innerWidth <= 980;
    let scale = 1.02 + spread * 0.14;
    let shiftX = 0;
    let shiftY = 0;
    let rot = -2 + p * 6;
    let opacity = 1;
    let blur = 0;

    if (!isNarrow) {
      // Shift lens away from the active left/right glass panel
      if (p < 0.16) {
        shiftY = lerp(-96, 0, p / 0.16);
        scale = lerp(0.92, 1.04, p / 0.16);
      } else if (p < 0.34) {
        const t = (p - 0.16) / 0.18;
        shiftX = lerp(0, 180, Math.sin(Math.PI * t));
      } else if (p < 0.52) {
        const t = (p - 0.34) / 0.18;
        shiftX = lerp(0, -180, Math.sin(Math.PI * t));
        scale = 1.12;
      } else if (p < 0.68) {
        const t = (p - 0.52) / 0.16;
        shiftX = lerp(0, 165, Math.sin(Math.PI * t));
      } else if (p < 0.80) {
        scale = 0.96;
        opacity = 0.52;
        blur = 1.5;
      } else if (p < 0.93) {
        scale = 0.9;
        opacity = 0.32;
        blur = 3;
      } else {
        const t = (p - 0.93) / 0.07;
        scale = lerp(0.92, 1.02, t);
        opacity = lerp(0.35, 0.72, t);
        blur = lerp(2.5, 0.4, t);
      }
    } else {
      // Keep centered behind mobile cards with softer opacity during dense text scenes
      if (p < 0.14) {
        shiftY = -125;
        scale = 0.88;
        opacity = 0.92;
      } else if (p >= 0.75 && p < 0.93) {
        opacity = 0.28;
        blur = 2;
      } else if (p >= 0.15 && p < 0.75) {
        opacity = 0.78;
      }
    }

    root.style.setProperty('--lens-scale', scale.toFixed(3));
    root.style.setProperty('--lens-x', `${shiftX.toFixed(1)}px`);
    root.style.setProperty('--lens-y', `${shiftY.toFixed(1)}px`);
    root.style.setProperty('--lens-rot', `${rot.toFixed(2)}deg`);
    root.style.setProperty('--lens-opacity', opacity.toFixed(2));
    root.style.setProperty('--lens-blur', `${blur.toFixed(1)}px`);
  }

  function renderFrame(index, { syncSlider = true } = {}) {
    const clamped = clamp(Math.round(index), 0, MAX_FRAME);
    currentFrame = clamped;

    const nextSrc = frameUrl(clamped);
    if (optic.getAttribute('src') !== nextSrc) {
      optic.src = nextSrc;
    }

    if (counter) {
      counter.textContent = formatCounter(clamped);
    }

    if (syncSlider && Number(slider.value) !== clamped) {
      slider.value = String(clamped);
    }

    slider.setAttribute('aria-valuetext', `Frame ${clamped + 1} of ${FRAME_COUNT}`);

    preloadFrame(clamped - 1);
    preloadFrame(clamped + 1);
    preloadFrame(clamped + 2);
  }

  function updateScenes() {
    const vh = window.innerHeight || 800;
    const mid = vh * 0.5;
    let bestIdx = 0;
    let bestDist = Infinity;

    scenes.forEach((scene, idx) => {
      const rect = scene.getBoundingClientRect();
      const center = rect.top + rect.height * 0.5;
      const dist = Math.abs(center - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }

      if (stillMode) {
        for (const el of scene.querySelectorAll('.anim')) {
          el.style.setProperty('--a', '1');
          el.style.setProperty('--dx', '0px');
          el.style.setProperty('--dy', '0px');
          el.style.setProperty('--sc', '1');
        }
        return;
      }

      // Normalized visibility factor: 0 when entering bottom/leaving top, 1 near viewport center
      const enter = clamp((vh - rect.top) / (vh * 0.55), 0, 1);
      const exit = clamp(rect.bottom / (vh * 0.55), 0, 1);
      const vis = idx === 0
        ? clamp(rect.bottom / (vh * 0.65), 0, 1)
        : Math.min(enter, exit);
      const eased = easeOutCubic(vis);
      const offset = clamp((center - mid) / vh, -1, 1);

      for (const el of scene.querySelectorAll('.anim')) {
        const role = el.dataset.role || 'rise';
        let dx = 0;
        let dy = 0;
        let sc = lerp(0.95, 1, eased);
        let alpha = idx === 0 ? lerp(0.15, 1, eased) : lerp(0.08, 1, eased);

        if (role === 'slide-left') {
          dx = offset * -22;
          dy = offset * 48;
        } else if (role === 'slide-right') {
          dx = offset * 22;
          dy = offset * 48;
        } else if (role === 'float-right') {
          dx = offset * 34;
          dy = offset * -58;
          sc = lerp(0.92, 1.02, eased);
        } else if (role === 'float-left') {
          dx = offset * -34;
          dy = offset * -58;
          sc = lerp(0.92, 1.02, eased);
        } else if (role === 'card-left') {
          dx = offset * -18;
          dy = offset * 44;
        } else if (role === 'card-right') {
          dx = offset * 18;
          dy = offset * 62;
        } else if (role === 'fade') {
          dy = offset * 22;
          sc = 1;
        } else {
          dy = offset * 40;
        }

        el.style.setProperty('--a', alpha.toFixed(3));
        el.style.setProperty('--dx', `${dx.toFixed(1)}px`);
        el.style.setProperty('--dy', `${dy.toFixed(1)}px`);
        el.style.setProperty('--sc', sc.toFixed(3));
      }
    });

    if (bestIdx !== activeSceneIdx || !sceneBadge.dataset.init) {
      activeSceneIdx = bestIdx;
      const activeScene = scenes[bestIdx];
      if (activeScene) {
        const themeKey = activeScene.dataset.theme || 'hero';
        const [ga, gb] = THEMES[themeKey] || THEMES.hero;
        root.style.setProperty('--glow-a', ga);
        root.style.setProperty('--glow-b', gb);
        if (sceneBadge) {
          sceneBadge.textContent = activeScene.dataset.label || '';
          sceneBadge.dataset.init = '1';
        }
        const activeId = activeScene.id;
        dots.forEach((d, i) => d.classList.toggle('is-active', i === bestIdx));
        navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${activeId}`));
      }
    }
  }

  function stepAnimation() {
    rafId = 0;

    if (!stillMode && !manualLock) {
      targetProgress = computeScrollProgress();
      const diff = targetProgress - displayProgress;
      if (Math.abs(diff) < 0.0008) {
        displayProgress = targetProgress;
      } else {
        displayProgress = lerp(displayProgress, targetProgress, 0.22);
      }

      const nextFrame = Math.round(displayProgress * MAX_FRAME);
      if (nextFrame !== currentFrame) {
        renderFrame(nextFrame);
      }
      applyLensPose(displayProgress);
      updateScenes();

      if (Math.abs(targetProgress - displayProgress) >= 0.0008) {
        rafId = window.requestAnimationFrame(stepAnimation);
      }
    } else {
      updateScenes();
    }
  }

  function scheduleTick() {
    if (!rafId) {
      rafId = window.requestAnimationFrame(stepAnimation);
    }
  }

  function syncModeUI() {
    root.dataset.motion = stillMode ? 'still' : 'scroll';
    if (stillMode) {
      modeBtn.textContent = 'Scroll motion';
      modeBtn.setAttribute('aria-pressed', 'true');
      modeBtn.title = 'Enable continuous scroll-driven animation';
      root.style.setProperty('--lens-scale', '1');
      root.style.setProperty('--lens-x', '0px');
      root.style.setProperty('--lens-y', '0px');
      root.style.setProperty('--lens-rot', '0deg');
      root.style.setProperty('--lens-opacity', '0.32');
      root.style.setProperty('--lens-blur', '0px');
    } else {
      modeBtn.textContent = 'Still view';
      modeBtn.setAttribute('aria-pressed', 'false');
      modeBtn.title = 'Switch to still reading view';
    }
  }

  function setStillMode(nextStill, { resetFrame = false } = {}) {
    stillMode = Boolean(nextStill);
    manualLock = false;
    syncModeUI();
    if (stillMode) {
      if (resetFrame) {
        displayProgress = 0;
        renderFrame(0);
      }
      updateScenes();
    } else {
      targetProgress = computeScrollProgress();
      displayProgress = targetProgress;
      renderFrame(Math.round(displayProgress * MAX_FRAME));
      applyLensPose(displayProgress);
      updateScenes();
    }
  }

  function manualFrame(index) {
    manualLock = true;
    const clamped = clamp(Math.round(index), 0, MAX_FRAME);
    displayProgress = clamped / MAX_FRAME;
    renderFrame(clamped);
    applyLensPose(displayProgress);
  }

  function handleKeyStep(e) {
    const map = {
      ArrowLeft: -1,
      ArrowDown: -1,
      ArrowRight: 1,
      ArrowUp: 1,
      PageDown: 8,
      PageUp: -8,
    };
    if (e.key in map) {
      e.preventDefault();
      manualFrame(currentFrame + map[e.key]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      manualFrame(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      manualFrame(MAX_FRAME);
    } else if (e.key === ' ' && e.target === stage) {
      e.preventDefault();
      setStillMode(!stillMode);
    }
  }

  optic.addEventListener('error', () => {
    if (currentFrame !== 0 && frameLoaded[0]) {
      optic.src = frameUrl(0);
    }
  });

  slider.disabled = false;
  modeBtn.disabled = false;

  slider.addEventListener('input', () => {
    manualLock = true;
    const val = Number(slider.value);
    displayProgress = val / MAX_FRAME;
    renderFrame(val, { syncSlider: false });
    applyLensPose(displayProgress);
  });

  slider.addEventListener('keydown', (e) => {
    if (e.key === 'Home' || e.key === 'End' || e.key === 'PageUp' || e.key === 'PageDown') {
      handleKeyStep(e);
    }
  });

  if (stage) {
    stage.addEventListener('keydown', handleKeyStep);
  }

  modeBtn.addEventListener('click', () => setStillMode(!stillMode));

  if (printBtn) {
    printBtn.addEventListener('click', () => window.print());
  }

  window.addEventListener(
    'scroll',
    () => {
      const y = window.scrollY;
      if (manualLock && Math.abs(y - lastScrollY) > 12) {
        manualLock = false;
      }
      lastScrollY = y;
      scheduleTick();
    },
    { passive: true }
  );

  window.addEventListener('resize', scheduleTick, { passive: true });

  const onMotionChange = (e) => setStillMode(e.matches, { resetFrame: e.matches });
  if (typeof media.addEventListener === 'function') {
    media.addEventListener('change', onMotionChange);
  } else if (typeof media.addListener === 'function') {
    media.addListener(onMotionChange);
  }

  // Initial state
  syncModeUI();
  targetProgress = computeScrollProgress();
  displayProgress = stillMode ? 0 : targetProgress;
  renderFrame(stillMode ? 0 : Math.round(displayProgress * MAX_FRAME));
  applyLensPose(displayProgress);
  updateScenes();
  preloadSequence();
})();
