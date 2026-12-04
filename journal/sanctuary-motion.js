/**
 * Sanctuary Motion & Fluidity Runtime (`window.StudyMotion`)
 * - Smooth Lerp-damped RAF specular card light tracking (0% idle CPU!)
 * - Auto-hiding translucent scrollbar reveal controller (rAF-coalesced)
 * - Velocity-continuous Exit transitions (`cubic-bezier(0.7, 0, 0.84, 0)`) for modals & popovers
 * - Dynamic `will-change: transform, opacity` cleanup on animationend / transitionend
 */
(function () {
  "use strict";

  const REDUCED_MOTION =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const exitTimers = new WeakMap();

  /* ==================== 1. DYNAMIC WILL-CHANGE & ANIMATED EXIT LIFECYCLE ==================== */
  function attachTempWillChange(el, fallbackMs = 360) {
    if (!el || REDUCED_MOTION) return;
    el.classList.add("motion-will-change");
    if (el._wcTimer) window.clearTimeout(el._wcTimer);
    const cleanup = () => {
      if (el._wcTimer) {
        window.clearTimeout(el._wcTimer);
        el._wcTimer = 0;
      }
      el.classList.remove("motion-will-change");
    };
    el.addEventListener("animationend", cleanup, { once: true });
    el._wcTimer = window.setTimeout(cleanup, fallbackMs);
  }

  function showWithEnter(el) {
    if (!el) return;
    const prevTimer = exitTimers.get(el);
    if (prevTimer) {
      window.clearTimeout(prevTimer);
      exitTimers.delete(el);
    }
    el.classList.remove("is-exiting");
    el.hidden = false;
    attachTempWillChange(el, 360);
  }

  function hideWithExit(el, onDone, durationMs = 175) {
    if (!el) {
      if (typeof onDone === "function") onDone();
      return;
    }
    if (el.hidden) {
      el.classList.remove("is-exiting", "motion-will-change");
      if (typeof onDone === "function") onDone();
      return;
    }
    if (REDUCED_MOTION) {
      el.classList.remove("is-exiting", "motion-will-change");
      el.hidden = true;
      if (typeof onDone === "function") onDone();
      return;
    }

    const prevTimer = exitTimers.get(el);
    if (prevTimer) window.clearTimeout(prevTimer);

    el.classList.add("motion-will-change", "is-exiting");
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      const t = exitTimers.get(el);
      if (t) {
        window.clearTimeout(t);
        exitTimers.delete(el);
      }
      // If caller re-opened this element before exit finished, abort hiding!
      if (!el.classList.contains("is-exiting")) return;
      el.hidden = true;
      el.classList.remove("is-exiting", "motion-will-change");
      if (typeof onDone === "function") onDone();
    };

    const tid = window.setTimeout(finish, durationMs + 16);
    exitTimers.set(el, tid);
  }

  /* ==================== 2. LERP-DAMPED RAF SPECULAR CARD SHEEN (0% IDLE CPU) ==================== */
  function initLerpSpecularSheen() {
    if (REDUCED_MOTION) return;
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;

    const CARD_SELECTOR = ".grid-card, .review-card, .insight-card, .book-card, .kpi-card";
    let activeCard = null;
    let activeRect = null;
    let rectStamp = 0;
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;

    function step() {
      if (!activeCard || !activeCard.isConnected) {
        rafId = 0;
        activeCard = null;
        return;
      }
      const dx = targetX - curX;
      const dy = targetY - curY;
      // Smooth exponential Lerp damping (liquid silk follow!)
      curX += dx * 0.18;
      curY += dy * 0.18;
      activeCard.style.setProperty("--mx", `${curX.toFixed(1)}px`);
      activeCard.style.setProperty("--my", `${curY.toFixed(1)}px`);

      if (Math.abs(dx) < 0.35 && Math.abs(dy) < 0.35) {
        activeCard.style.setProperty("--mx", `${targetX.toFixed(1)}px`);
        activeCard.style.setProperty("--my", `${targetY.toFixed(1)}px`);
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(step);
    }

    document.addEventListener(
      "pointermove",
      (ev) => {
        const card = ev.target?.closest?.(CARD_SELECTOR);
        if (!card) return;
        const now = performance.now();
        const switched = card !== activeCard;
        if (switched || !activeRect || now - rectStamp > 240) {
          activeRect = card.getBoundingClientRect();
          rectStamp = now;
        }
        const nextX = ev.clientX - activeRect.left;
        const nextY = ev.clientY - activeRect.top;
        if (switched) {
          activeCard = card;
          curX = nextX;
          curY = nextY;
          targetX = nextX;
          targetY = nextY;
          card.style.setProperty("--mx", `${curX.toFixed(1)}px`);
          card.style.setProperty("--my", `${curY.toFixed(1)}px`);
          return;
        }
        targetX = nextX;
        targetY = nextY;
        if (!rafId) rafId = requestAnimationFrame(step);
      },
      { passive: true }
    );

    window.addEventListener(
      "scroll",
      () => {
        rectStamp = 0;
      },
      { passive: true }
    );
  }

  /* ==================== 3. AUTO-HIDING SCROLLBAR REVEAL ENGINE (RAF-COALESCED) ==================== */
  function initAutoHideScrollbars() {
    let rootHideTimer = 0;
    let scrollRaf = 0;
    const pendingTargets = new Set();
    const elemTimers = new WeakMap();

    function flushScrollState() {
      scrollRaf = 0;
      for (const target of pendingTargets) {
        if (target === document || target === window || target === document.documentElement || target === document.body) {
          document.documentElement.classList.add("is-scrolling");
          if (rootHideTimer) window.clearTimeout(rootHideTimer);
          rootHideTimer = window.setTimeout(() => {
            rootHideTimer = 0;
            document.documentElement.classList.remove("is-scrolling");
          }, 950);
        } else if (target instanceof Element) {
          target.classList.add("is-scrolling");
          const prev = elemTimers.get(target);
          if (prev) window.clearTimeout(prev);
          const tid = window.setTimeout(() => {
            elemTimers.delete(target);
            target.classList.remove("is-scrolling");
          }, 950);
          elemTimers.set(target, tid);
        }
      }
      pendingTargets.clear();
    }

    window.addEventListener(
      "scroll",
      (ev) => {
        pendingTargets.add(ev.target || document.documentElement);
        if (!scrollRaf) scrollRaf = requestAnimationFrame(flushScrollState);
      },
      { passive: true, capture: true }
    );
  }

  /* ==================== BOOT ==================== */
  function init() {
    initLerpSpecularSheen();
    initAutoHideScrollbars();
  }

  function isOpen(el) {
    return Boolean(el && !el.hidden && !el.classList.contains("is-exiting"));
  }

  function hasAnyExiting() {
    return Boolean(document.querySelector(".is-exiting"));
  }

  window.StudyMotion = {
    showWithEnter,
    hideWithExit,
    attachTempWillChange,
    isOpen,
    hasAnyExiting,
    usesLerpSheen: true
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
