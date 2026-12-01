/**
 * Sanctuary Atelier — Cinematic Warm Study Interactive Engine
 * Zero-breakage visual, tactile, audio-resonance, and cross-module upgrade layer.
 * Built cleanly on top of window.StudyDiaryBridge and window.StudyDiary.
 */
(function () {
  "use strict";

  const REDUCED_MOTION = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const BRASS_INBOX_KEY = "study-brass-inbox-v1";
  const $ = (id) => document.getElementById(id);

  function bridge() {
    return window.StudyDiaryBridge;
  }

  function diaryApi() {
    return window.StudyDiary;
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* ============================================================================
     STAGE 1: L0 BOKEH WINDOW VIEWPORT & NIGHT DUST MOTES (60fps Light Canvas)
     ============================================================================ */
  function initBokehWindow() {
    const canvas = $("bokeh-window-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let rafId = null;

    const drops = Array.from({ length: 34 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.5 + Math.random() * 3.8,
      vy: 0.0022 + Math.random() * 0.0055,
      alpha: 0.25 + Math.random() * 0.45
    }));
    const snow = Array.from({ length: 38 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.4 + Math.random() * 3.4,
      vy: 0.0008 + Math.random() * 0.0018,
      drift: Math.random() * Math.PI * 2
    }));
    const clouds = Array.from({ length: 4 }, (_, i) => ({
      x: i * 0.32,
      y: 0.16 + i * 0.11,
      rx: 0.26 + Math.random() * 0.16,
      ry: 0.05 + Math.random() * 0.03,
      vx: 0.00012 + i * 0.00004
    }));
    let bird = { x: -0.15, y: 0.26, active: false, nextAt: 4000, phase: 0 };

    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.round(rect.width);
      h = Math.round(rect.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(now) {
      rafId = requestAnimationFrame(draw);
      if (document.hidden || !w || !h) return;
      if (document.body.dataset.windowFit === "hidden") return;

      const phase = document.body.getAttribute("data-time-phase") || "afternoon";
      const weatherEl = $("arch-weather-fx");
      let weather = weatherEl?.getAttribute("data-weather") || "clear";
      const bjMonth = bridge()?.getStudyClockNow?.().month || 12;

      ctx.clearRect(0, 0, w, h);

      // Dusk / Cloudy drifting amber or pearlescent bokeh clouds
      if (phase === "dusk" || weather === "cloudy") {
        const col = phase === "dusk" ? "rgba(244, 168, 96, 0.22)" : phase === "night" ? "rgba(180, 172, 162, 0.08)" : "rgba(255, 252, 246, 0.26)";
        for (const c of clouds) {
          c.x += REDUCED_MOTION ? 0 : c.vx;
          if (c.x > 1.35) c.x = -0.35;
          const grd = ctx.createRadialGradient(c.x * w, c.y * h, 4, c.x * w, c.y * h, c.rx * w);
          grd.addColorStop(0, col);
          grd.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = grd;
          ctx.beginPath();
          ctx.ellipse(c.x * w, c.y * h, c.rx * w, c.ry * h, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Rain: defocused bokeh droplets sliding down glass + mist refraction
      if (weather === "rain") {
        ctx.fillStyle = phase === "night" ? "rgba(20, 26, 32, 0.14)" : "rgba(220, 232, 238, 0.16)";
        ctx.fillRect(0, 0, w, h);
        for (const d of drops) {
          if (!REDUCED_MOTION) d.y += d.vy;
          if (d.y > 1.05) {
            d.y = -0.05;
            d.x = Math.random();
          }
          const px = d.x * w;
          const py = d.y * h;
          const g = ctx.createRadialGradient(px - d.r * 0.25, py - d.r * 0.25, 0.3, px, py, d.r * 1.6);
          g.addColorStop(0, `rgba(255, 253, 248, ${d.alpha})`);
          g.addColorStop(0.55, `rgba(210, 224, 232, ${d.alpha * 0.5})`);
          g.addColorStop(1, "rgba(210, 224, 232, 0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(px, py, d.r * 0.85, d.r * 1.45, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Snow: either explicit weather=snow OR gentle winter snow during Dec/Jan when night/morning
      if (weather === "snow" || (weather === "clear" && (bjMonth === 12 || bjMonth === 1) && phase === "morning")) {
        const count = weather === "snow" ? snow.length : 12;
        for (let i = 0; i < count; i++) {
          const s = snow[i];
          if (!REDUCED_MOTION) {
            s.y += s.vy;
            s.x += Math.sin(now * 0.0008 + s.drift) * 0.00045;
          }
          if (s.y > 1.04) {
            s.y = -0.04;
            s.x = Math.random();
          }
          const px = s.x * w;
          const py = s.y * h;
          const g = ctx.createRadialGradient(px, py, 0.2, px, py, s.r * 2);
          g.addColorStop(0, "rgba(255, 254, 250, 0.72)");
          g.addColorStop(1, "rgba(255, 254, 250, 0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, s.r * 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Clear sunlit afternoon/morning: occasional minimalist soaring bird silhouette
      if (weather === "clear" && (phase === "afternoon" || phase === "morning" || phase === "dusk") && !REDUCED_MOTION) {
        if (!bird.active && now > bird.nextAt) {
          bird = { x: -0.12, y: 0.18 + Math.random() * 0.22, active: true, nextAt: now + 18000 + Math.random() * 14000, phase: 0 };
        }
        if (bird.active) {
          bird.x += 0.0014;
          bird.phase += 0.085;
          const bx = bird.x * w;
          const by = bird.y * h + Math.sin(bird.phase * 0.45) * 4;
          const wing = Math.sin(bird.phase) * 4.5;
          ctx.strokeStyle = phase === "dusk" ? "rgba(74, 42, 24, 0.42)" : "rgba(74, 58, 46, 0.34)";
          ctx.lineWidth = 1.4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(bx - 9, by + wing);
          ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
          ctx.quadraticCurveTo(bx + 4, by - 4, bx + 9, by + wing);
          ctx.stroke();
          if (bird.x > 1.15) bird.active = false;
        }
      }
    }

    resize();
    window.addEventListener("resize", resize);
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }

  function initNightDustMotes() {
    const canvas = $("study-dust-canvas");
    if (!canvas || REDUCED_MOTION) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    const motes = Array.from({ length: 24 }, () => ({
      x: 0.24 + Math.random() * 0.56,
      y: 0.14 + Math.random() * 0.72,
      r: 0.7 + Math.random() * 1.4,
      vx: (Math.random() - 0.5) * 0.00018,
      vy: -(0.00008 + Math.random() * 0.00022),
      phase: Math.random() * Math.PI * 2
    }));

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(now) {
      requestAnimationFrame(draw);
      if (document.hidden || !document.body.classList.contains("dark-mode")) return;
      ctx.clearRect(0, 0, w, h);
      for (const m of motes) {
        m.x += m.vx + Math.sin(now * 0.0004 + m.phase) * 0.00009;
        m.y += m.vy;
        if (m.y < 0.08) {
          m.y = 0.88;
          m.x = 0.24 + Math.random() * 0.56;
        }
        const twinkle = 0.22 + 0.34 * (0.5 + 0.5 * Math.sin(now * 0.0014 + m.phase));
        ctx.fillStyle = `rgba(255, 224, 168, ${twinkle.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    resize();
    window.addEventListener("resize", resize);
    requestAnimationFrame(draw);
  }

  /* ============================================================================
     STAGE 2: INVISIBLE UI (ZEN TYPING), STATIONERY TRAY, INK DOCK & BRASS CLIP
     ============================================================================ */
  function initZenTypingMode() {
    let typingStartAt = 0;
    let lastKeyAt = 0;
    let activeEditorEl = null;

    const exitZenTyping = () => {
      document.body.classList.remove("is-zen-typing");
      typingStartAt = 0;
    };

    document.addEventListener("input", (ev) => {
      const target = ev.target;
      if (!(target instanceof Element)) return;
      const isWritingField = target.matches(".grid-textarea, #diary-content-input, #diary-title-input, #entry-title-input");
      if (!isWritingField) return;

      activeEditorEl = target.closest(".grid-card, .diary-paper-sheet, .editor-meta-card") || target;
      const now = Date.now();
      if (!typingStartAt || now - lastKeyAt > 2400) {
        typingStartAt = now;
      }
      lastKeyAt = now;

      if (now - typingStartAt >= 2500 && !document.body.classList.contains("is-zen-typing")) {
        document.body.classList.add("is-zen-typing");
      }
    });

    document.addEventListener("mousemove", (ev) => {
      if (!document.body.classList.contains("is-zen-typing") || !activeEditorEl) return;
      const rect = activeEditorEl.getBoundingClientRect();
      const pad = 24;
      const outside =
        ev.clientX < rect.left - pad ||
        ev.clientX > rect.right + pad ||
        ev.clientY < rect.top - pad ||
        ev.clientY > rect.bottom + pad;
      if (outside) exitZenTyping();
    }, { passive: true });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && document.body.classList.contains("is-zen-typing")) {
        exitZenTyping();
      }
    });

    document.addEventListener("focusout", () => {
      window.setTimeout(() => {
        const ae = document.activeElement;
        if (!ae || !ae.matches?.(".grid-textarea, #diary-content-input, #diary-title-input, #entry-title-input")) {
          exitZenTyping();
        }
      }, 150);
    });
  }

  function syncInkDockAutoVisibility(viewName) {
    const view = viewName || bridge()?.state?.activeView || "today";
    const inkDock = $("floating-ink-dock");
    if (!inkDock) return;

    const authScreen = $("auth-gate");
    const isAuthOpen = Boolean(authScreen && !authScreen.hidden);
    const isWritingView = !isAuthOpen && (view === "today" || view === "diary");
    if (!isWritingView || window.innerWidth <= 960) {
      inkDock.classList.add("is-dock-hidden");
      return;
    }

    // Hide floating ink dock whenever native save/footer bar is already visible on screen (prevents overlap & duplicate save buttons)
    const nativeAnchor =
      view === "diary"
        ? document.querySelector("#view-diary .diary-sheet-footer")
        : $("save-entry-top-btn");
    let nativeVisible = false;
    if (nativeAnchor && nativeAnchor.offsetParent !== null) {
      const r = nativeAnchor.getBoundingClientRect();
      nativeVisible = r.height > 0 && r.bottom > 44 && r.top < window.innerHeight - 18;
    }
    inkDock.classList.toggle("is-dock-hidden", nativeVisible);
  }

  function updateAdaptiveLayout() {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const authScreen = $("auth-gate");
    const isAuthOpen = Boolean(authScreen && !authScreen.hidden);
    document.body.classList.toggle("is-auth-visible", isAuthOpen);

    // Measure actual primary content box so the arched window NEVER overlaps content at any viewport aspect ratio
    const primaryEl = isAuthOpen
      ? authScreen.querySelector(".auth-card")
      : document.querySelector(".workspace-view:not([hidden])") || $("atelier-desk-bar");

    let fit = "hidden";
    if (primaryEl) {
      const rect = primaryEl.getBoundingClientRect();
      if (rect.width > 0) {
        const rightGutter = vw - rect.right;
        if (isAuthOpen) {
          if (vw >= 960 && vh >= 520 && rightGutter >= 230) fit = "full";
          else if (vw >= 768 && vh >= 480 && rightGutter >= 150) fit = "soft";
        } else {
          if (vw >= 1360 && vh >= 540 && rightGutter >= 240) fit = "full";
          else if (vw >= 1140 && vh >= 520 && rightGutter >= 175) fit = "soft";
        }

        // Center Floating Ink Dock precisely beneath the writing column rather than raw 50vw
        if (!isAuthOpen) {
          const cx = Math.round(rect.left + rect.width / 2);
          document.documentElement.style.setProperty("--ink-dock-cx", `${cx}px`);
        }
      }
    }

    document.body.dataset.windowFit = fit;
    syncInkDockAutoVisibility();
  }

  function initAdaptiveLayoutEngine() {
    let rafPending = false;
    const schedule = () => {
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(() => {
        rafPending = false;
        updateAdaptiveLayout();
      });
    };

    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("scroll", () => syncInkDockAutoVisibility(), { passive: true });

    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(schedule);
      const main = $("workspace-main");
      if (main) ro.observe(main);
    }

    const authScreen = $("auth-gate");
    if (authScreen) {
      const mo = new MutationObserver(schedule);
      mo.observe(authScreen, { attributes: true, attributeFilter: ["hidden"] });
    }

    updateAdaptiveLayout();
    window.setTimeout(updateAdaptiveLayout, 180);
  }

  function syncAtelierVisibility(viewName) {
    const view = viewName || bridge()?.state?.activeView || "today";
    const isWritingView = view === "today" || view === "diary";
    const deskBar = $("atelier-desk-bar");
    const inkDock = $("floating-ink-dock");
    const pocketStrip = $("pocket-leather-strip");

    if (deskBar) deskBar.classList.toggle("is-hidden-view", !isWritingView);
    if (inkDock) {
      inkDock.querySelectorAll("[data-ink-action]").forEach((btn) => {
        const act = btn.dataset.inkAction;
        if (act === "photo" || act === "lock") btn.hidden = view !== "diary";
        if (act === "meta") btn.hidden = view !== "today";
      });
    }
    if (pocketStrip) pocketStrip.hidden = !isWritingView;

    document.querySelectorAll("[data-tray-sheet]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.traySheet === view);
    });

    window.requestAnimationFrame(() => updateAdaptiveLayout());
  }

  function initStationeryTray() {
    document.querySelectorAll("[data-tray-sheet]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sheet = btn.dataset.traySheet;
        if (sheet === "burn") {
          diaryApi()?.openBurnModal?.();
          return;
        }
        if (sheet === "today" || sheet === "diary") {
          bridge()?.switchView?.(sheet);
        }
      });
    });
  }

  function initFloatingInkDock() {
    const dock = $("floating-ink-dock");
    if (!dock) return;

    dock.querySelectorAll("[data-ink-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.inkAction;
        const view = bridge()?.state?.activeView || "today";

        if (act === "save") {
          if (view === "diary") $("diary-save-btn")?.click();
          else $("save-entry-top-btn")?.click();
          return;
        }
        if (act === "slash") {
          if (view === "diary") {
            diaryApi()?.insertTimestampFragment?.(false);
          } else {
            const firstTa = document.querySelector("#view-today .grid-textarea");
            if (firstTa) {
              firstTa.focus();
              const pos = firstTa.selectionStart ?? firstTa.value.length;
              firstTa.value = `${firstTa.value.slice(0, pos)}/${firstTa.value.slice(pos)}`;
              firstTa.setSelectionRange(pos + 1, pos + 1);
              firstTa.dispatchEvent(new Event("input", { bubbles: true }));
            }
          }
          return;
        }
        if (act === "mood") {
          if (view === "diary") {
            $("diary-mood-swatches")?.scrollIntoView({ behavior: "smooth", block: "center" });
          } else {
            $("meta-drawer-toggle")?.click();
            $("meta-details-drawer")?.scrollIntoView({ behavior: "smooth", block: "center" });
          }
          return;
        }
        if (act === "meta") {
          const readTab = document.querySelector('[data-template="reading"]');
          if (readTab) readTab.click();
          window.setTimeout(() => {
            $("metadata-lookup-input")?.scrollIntoView({ behavior: "smooth", block: "center" });
            $("metadata-lookup-input")?.focus();
          }, 80);
          return;
        }
        if (act === "photo") {
          $("diary-photo-input")?.click();
          return;
        }
        if (act === "lock") {
          $("diary-lock-btn")?.click();
        }
      });
    });

    // Enable simple `/` slash shortcuts inside Freeform Diary textarea too
    const diaryTa = $("diary-content-input");
    diaryTa?.addEventListener("keydown", (ev) => {
      if ((ev.key === " " || ev.key === "Enter") && diaryTa.selectionStart === diaryTa.selectionEnd) {
        const before = diaryTa.value.slice(0, diaryTa.selectionStart);
        const replacements = [
          { re: /(^|\s)\/quote$/i, text: "\n> 「」" },
          { re: /(^|\s)\/todo$/i, text: "\n- [ ] " },
          { re: /(^|\s)\/hr$/i, text: "\n\n---\n\n" }
        ];
        for (const r of replacements) {
          if (r.re.test(before)) {
            ev.preventDefault();
            const cleanBefore = before.replace(r.re, "$1");
            const after = diaryTa.value.slice(diaryTa.selectionEnd);
            diaryTa.value = `${cleanBefore}${r.text}${after}`;
            const caret = cleanBefore.length + r.text.length;
            diaryTa.setSelectionRange(caret, caret);
            diaryTa.dispatchEvent(new Event("input", { bubbles: true }));
            break;
          }
        }
      }
    });
  }

  /* Brass Inbox Clip (待归档黄铜夹 — aggregates Quick Captures & Mobile Snippets) */
  function loadBrassSnippets() {
    let local = [];
    try {
      const raw = localStorage.getItem(BRASS_INBOX_KEY);
      if (raw) local = JSON.parse(raw);
    } catch {}
    if (!Array.isArray(local)) local = [];

    // Also pull recent quick-capture snippets (`[HH:MM] ...`) from recent entries cleanly
    const entries = bridge()?.state?.entries || [];
    const auto = [];
    for (const e of entries.slice(0, 8)) {
      for (const g of e.grids || []) {
        const lines = String(g.content || "").split("\n");
        for (const line of lines) {
          const m = line.match(/^\[(\d{2}:\d{2})\]\s+(.{4,})/);
          if (m) {
            auto.push({
              id: `qc_${e.id}_${m[1]}`,
              text: m[2].trim(),
              source: `${e.entryDate} ${m[1]} · 闪念`,
              isLocal: false
            });
          }
        }
      }
    }
    return [...local, ...auto.slice(0, 6)];
  }

  function saveLocalBrassSnippets(arr) {
    try {
      localStorage.setItem(BRASS_INBOX_KEY, JSON.stringify(arr.slice(0, 30)));
    } catch {}
  }

  function insertTextIntoActivePaper(text) {
    const clean = String(text || "").trim();
    if (!clean) return;
    const view = bridge()?.state?.activeView || "today";
    if (view === "diary") {
      const ta = $("diary-content-input");
      if (ta) {
        const prev = ta.value.trim();
        ta.value = prev ? `${prev}\n\n${clean}` : clean;
        ta.dispatchEvent(new Event("input", { bubbles: true }));
        bridge()?.showToast?.("碎片已从黄铜夹并入案头日记 ✦", 1600);
      }
    } else {
      bridge()?.appendToTodayGlimmer?.(clean);
    }
  }

  function renderBrassInboxClip() {
    const items = loadBrassSnippets();
    const countEl = $("brass-clip-count");
    const listEl = $("brass-clip-list");
    if (countEl) countEl.textContent = String(items.length);
    if (!listEl) return;

    if (!items.length) {
      listEl.innerHTML = `<p style="margin:0.6rem 0;font-size:0.78rem;color:var(--muted);text-align:center;">铜夹暂空 · 手机速记或「+ 夹入便签」会暂存于此</p>`;
      return;
    }

    listEl.innerHTML = items
      .map(
        (it) => `
        <div class="brass-clip-item" draggable="true" data-clip-id="${escapeHtml(it.id)}">
          <p>${escapeHtml(it.text)}</p>
          <div class="brass-clip-item-foot">
            <span>${escapeHtml(it.source || "案头便签")}</span>
            <div class="brass-clip-actions">
              <button type="button" class="text-btn" data-clip-insert="${escapeHtml(it.id)}">并入正文</button>
              ${it.isLocal ? `<button type="button" class="text-btn" data-clip-del="${escapeHtml(it.id)}">移除</button>` : ""}
            </div>
          </div>
        </div>`
      )
      .join("");

    listEl.querySelectorAll(".brass-clip-item").forEach((node) => {
      const item = items.find((x) => x.id === node.dataset.clipId);
      if (!item) return;
      node.addEventListener("dragstart", (ev) => {
        ev.dataTransfer?.setData("text/plain", item.text);
      });
    });

    listEl.querySelectorAll("[data-clip-insert]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = items.find((x) => x.id === btn.dataset.clipInsert);
        if (!item) return;
        insertTextIntoActivePaper(item.text);
        if (item.isLocal) {
          const rest = items.filter((x) => x.isLocal && x.id !== item.id);
          saveLocalBrassSnippets(rest);
          renderBrassInboxClip();
        }
        $("brass-clip-popover").hidden = true;
      });
    });

    listEl.querySelectorAll("[data-clip-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rest = items.filter((x) => x.isLocal && x.id !== btn.dataset.clipDel);
        saveLocalBrassSnippets(rest);
        renderBrassInboxClip();
      });
    });
  }

  function initBrassInboxClip() {
    const btn = $("brass-clip-btn");
    const pop = $("brass-clip-popover");
    if (!btn || !pop) return;

    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const nextOpen = pop.hidden;
      pop.hidden = !nextOpen;
      btn.setAttribute("aria-expanded", String(nextOpen));
      if (nextOpen) renderBrassInboxClip();
    });

    $("brass-clip-add-btn")?.addEventListener("click", () => {
      const txt = window.prompt("夹入一条待归档的灵感或碎片便签：");
      if (!txt || !txt.trim()) return;
      const now = bridge()?.getStudyClockNow?.();
      let local = [];
      try { local = JSON.parse(localStorage.getItem(BRASS_INBOX_KEY) || "[]"); } catch {}
      if (!Array.isArray(local)) local = [];
      local.unshift({
        id: `loc_${Date.now().toString(36)}`,
        text: txt.trim().slice(0, 400),
        source: `${now ? `${now.dateStr} ${now.hhmm}` : "刚刚"} · 铜夹便签`,
        isLocal: true
      });
      saveLocalBrassSnippets(local);
      renderBrassInboxClip();
      bridge()?.showToast?.("已夹入案头黄铜夹 ✦", 1400);
    });

    document.addEventListener("click", (ev) => {
      if (!pop.hidden && !ev.target.closest?.("#brass-clip-wrap")) {
        pop.hidden = true;
        btn.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && !pop.hidden) {
        pop.hidden = true;
        btn.setAttribute("aria-expanded", "false");
      }
    });

    // Enable drag-drop directly onto Diary & Grid textareas
    document.addEventListener("dragover", (ev) => {
      const ta = ev.target.closest?.(".grid-textarea, #diary-content-input");
      if (ta) {
        ev.preventDefault();
        ta.classList.add("is-drop-ready");
      }
    });
    document.addEventListener("dragleave", (ev) => {
      const ta = ev.target.closest?.(".grid-textarea, #diary-content-input");
      if (ta) ta.classList.remove("is-drop-ready");
    });
    document.addEventListener("drop", (ev) => {
      const ta = ev.target.closest?.(".grid-textarea, #diary-content-input");
      if (!ta) return;
      ta.classList.remove("is-drop-ready");
      const text = ev.dataTransfer?.getData("text/plain");
      if (text) {
        ev.preventDefault();
        const pos = ta.selectionStart ?? ta.value.length;
        const prefix = ta.value.length && !ta.value.endsWith("\n") ? "\n" : "";
        ta.value = `${ta.value.slice(0, pos)}${prefix}${text}${ta.value.slice(pos)}`;
        ta.dispatchEvent(new Event("input", { bubbles: true }));
        bridge()?.showToast?.("铜夹碎片已落入纸面 ✦", 1400);
      }
    });
  }

  function initPocketLeatherStrip() {
    $("pocket-threeline-btn")?.addEventListener("click", () => {
      bridge()?.switchView?.("diary");
      window.setTimeout(() => {
        diaryApi()?.switchSubTab?.("write");
        if (!diaryApi()?.dState?.isThreeLine) $("diary-threeline-toggle")?.click();
        $("diary-tl-1")?.focus();
      }, 90);
    });
    $("pocket-voice-btn")?.addEventListener("click", () => {
      bridge()?.openQuickModal?.();
      window.setTimeout(() => $("voice-capture-btn")?.click(), 180);
    });
    $("pocket-flashcard-btn")?.addEventListener("click", () => {
      bridge()?.openFlashcardModal?.();
    });
  }

  /* ============================================================================
     STAGE 3: DOOR TRANSITION, VIEW TRANSITIONS, SVG INCENSE, STAMPS, WAX & BURN
     ============================================================================ */
  async function playDoorTransition(onReveal) {
    const veil = $("study-door-veil");
    if (!veil || REDUCED_MOTION) {
      if (typeof onReveal === "function") await onReveal();
      return;
    }
    veil.hidden = false;
    veil.classList.remove("is-opening");
    bridge()?.studySoundscape?.playDoorSoftSound?.();
    const workPromise = typeof onReveal === "function" ? onReveal() : Promise.resolve();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    veil.classList.add("is-opening");
    await Promise.all([workPromise, new Promise((r) => setTimeout(r, 860))]);
    veil.hidden = true;
    veil.classList.remove("is-opening");
  }

  function withViewTransition(fn) {
    if (REDUCED_MOTION || typeof document.startViewTransition !== "function") {
      fn();
      return;
    }
    try {
      document.startViewTransition(() => fn());
    } catch {
      fn();
    }
  }

  /* Song-Dynasty Celadon Incense Burner & HiDPI Fluid Volumetric Smoke Engine */
  const INCENSE_GEOM = {
    vw: 264,
    vh: 164,
    x0: 51.4,
    y0: 129.1,
    xMax: 214.0,
    yMax: 103.5
  };

  const incenseState = {
    pct: 100,
    burning: false,
    emberHeat: 0,
    igniteFlash: 0,
    ashLength: 0,
    lastAshCalveAt: 0,
    mouseX: -999,
    mouseY: -999,
    prevMouseX: -999,
    prevMouseY: -999,
    windVx: 0,
    windVy: 0,
    hoverActive: false,
    smokeChain: [],
    wisps: [],
    fallingAsh: [],
    ashBed: []
  };

  function getIncenseTip(pct) {
    const frac = Math.max(0.03, Math.min(1, pct / 100));
    return {
      frac,
      x: INCENSE_GEOM.x0 + (INCENSE_GEOM.xMax - INCENSE_GEOM.x0) * frac,
      y: INCENSE_GEOM.y0 + (INCENSE_GEOM.yMax - INCENSE_GEOM.y0) * frac
    };
  }

  function rebuildStaticAshBed(frac) {
    const burned = Math.max(0, 1 - frac);
    const count = Math.floor(burned * 18);
    const bed = [];
    for (let i = 0; i < count; i++) {
      const t = i / 18;
      const ax = INCENSE_GEOM.xMax - t * (INCENSE_GEOM.xMax - INCENSE_GEOM.x0 - 24) - ((i * 7) % 5);
      const ay = 131.8 + Math.sin(i * 2.1) * 1.6;
      bed.push({
        x: Math.max(72, Math.min(226, ax)),
        y: ay,
        len: 3.4 + (i % 4) * 1.4,
        rot: ((i * 19) % 28 - 14) * (Math.PI / 180),
        alpha: 0.42 + (i % 3) * 0.13
      });
    }
    incenseState.ashBed = bed;
  }

  function updateIncenseStickGeometry(remaining, total, burning) {
    const wasBurning = incenseState.burning;
    incenseState.pct = Math.max(0, Math.min(100, (remaining / Math.max(1, total)) * 100));
    incenseState.burning = Boolean(burning);

    if (!wasBurning && incenseState.burning) {
      incenseState.igniteFlash = 1.0;
      incenseState.lastAshCalveAt = performance.now();
    }
    if (incenseState.pct > 99.6 && !incenseState.burning) {
      incenseState.ashLength = 0;
    }

    const stage = $("incense-atelier-stage");
    const mark = $("incense-stage-mark");
    if (stage) stage.classList.toggle("is-burning", incenseState.burning);
    if (mark) {
      mark.textContent = incenseState.burning
        ? "AGARWOOD · 香篆缓燃"
        : incenseState.pct < 99.5
          ? "AGARWOOD · 暂歇余韵"
          : "AGARWOOD · 静候点香";
    }

    const tip = getIncenseTip(incenseState.pct);
    const trayGlow = $("incense-tray-glow");
    if (trayGlow) {
      trayGlow.setAttribute("cx", tip.x.toFixed(1));
    }

    rebuildStaticAshBed(tip.frac);
  }

  function initIncenseAtelier() {
    const stage = $("incense-atelier-stage");
    const canvas = $("incense-smoke-canvas");
    if (!stage || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let cw = INCENSE_GEOM.vw;
    let ch = INCENSE_GEOM.vh;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let lastFrame = performance.now();

    function syncCanvasSize() {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.round(rect.width * dpr);
      const nextH = Math.round(rect.height * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      cw = rect.width;
      ch = rect.height;
      return true;
    }

    function mapCoord(clientX, clientY) {
      const rect = stage.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / Math.max(1, rect.width)) * INCENSE_GEOM.vw,
        y: ((clientY - rect.top) / Math.max(1, rect.height)) * INCENSE_GEOM.vh
      };
    }

    stage.addEventListener("mousemove", (ev) => {
      const pt = mapCoord(ev.clientX, ev.clientY);
      if (incenseState.hoverActive) {
        incenseState.windVx = Math.max(-6, Math.min(6, (pt.x - incenseState.mouseX) * 0.42));
        incenseState.windVy = Math.max(-4, Math.min(4, (pt.y - incenseState.mouseY) * 0.35));
      }
      incenseState.prevMouseX = incenseState.mouseX;
      incenseState.prevMouseY = incenseState.mouseY;
      incenseState.mouseX = pt.x;
      incenseState.mouseY = pt.y;
      incenseState.hoverActive = true;
    });

    stage.addEventListener("mouseleave", () => {
      incenseState.hoverActive = false;
      incenseState.windVx *= 0.4;
      incenseState.windVy *= 0.4;
    });

    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(() => syncCanvasSize());
      ro.observe(stage);
    }

    function spawnSmokeNode(tipX, tipY, heat) {
      incenseState.smokeChain.unshift({
        x: tipX + (Math.random() - 0.5) * 0.45,
        y: tipY - 0.9,
        vx: (Math.random() - 0.5) * 0.08,
        vy: -(0.54 + Math.random() * 0.14),
        age: 0,
        maxAge: 2.85 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        heat
      });
      if (incenseState.smokeChain.length > 96) {
        incenseState.smokeChain.length = 96;
      }

      // Occasional gossamer curl wisp puff that rides the vortex crest
      if (Math.random() < 0.24) {
        incenseState.wisps.push({
          x: tipX,
          y: tipY - 12,
          vx: 0.04 + (Math.random() - 0.5) * 0.16,
          vy: -(0.42 + Math.random() * 0.18),
          r: 2.5 + Math.random() * 2.5,
          age: 0,
          maxAge: 2.5 + Math.random() * 1.1,
          phase: Math.random() * Math.PI * 2,
          heat
        });
        if (incenseState.wisps.length > 36) incenseState.wisps.shift();
      }
    }

    function drawAgarwoodStick(tip, isDark, heat, now) {
      const { x0, y0, xMax, yMax } = INCENSE_GEOM;
      const dx = xMax - x0;
      const dy = yMax - y0;
      const len = Math.hypot(dx, dy);
      const ux = dx / len;
      const uy = dy / len;
      // Normal pointing visually downward
      const nx = -uy;
      const ny = ux;

      // 1. Soft cast shadow of stick onto celadon trough
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x0 + 3, 133.6);
      ctx.lineTo(tip.x + 2, 132.2);
      ctx.strokeStyle = isDark ? "rgba(0, 0, 0, 0.38)" : "rgba(18, 12, 8, 0.24)";
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();

      // 2. Accumulated pale mineral ash curls resting inside celadon trough
      for (const a of incenseState.ashBed) {
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.rot);
        ctx.beginPath();
        ctx.moveTo(-a.len * 0.5, 0);
        ctx.quadraticCurveTo(0, -0.9, a.len * 0.5, 0.3);
        ctx.strokeStyle = isDark
          ? `rgba(190, 184, 176, ${a.alpha * 0.62})`
          : `rgba(218, 214, 206, ${a.alpha * 0.72})`;
        ctx.lineWidth = 1.65;
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.restore();
      }

      // 3. Falling ash flakes drifting softly into the trough
      for (const f of incenseState.fallingAsh) {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.strokeStyle = isDark ? "rgba(210, 204, 196, 0.78)" : "rgba(224, 218, 210, 0.85)";
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-f.len * 0.5, 0);
        ctx.lineTo(f.len * 0.5, 0);
        ctx.stroke();
        ctx.restore();
      }

      // 4. Tapered 3D Unburned Agarwood Body
      const bodyEndX = tip.x - ux * (heat > 0.05 ? 2.4 : 0);
      const bodyEndY = tip.y - uy * (heat > 0.05 ? 2.4 : 0);

      // Underside dark edge for cylindrical volume
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x0 + nx * 0.55, y0 + ny * 0.55);
      ctx.lineTo(bodyEndX + nx * 0.45, bodyEndY + ny * 0.45);
      ctx.strokeStyle = "#1E120B";
      ctx.lineWidth = 2.65;
      ctx.lineCap = "round";
      ctx.stroke();

      // Main warm agarwood core gradient
      const stickGrad = ctx.createLinearGradient(x0, y0, tip.x, tip.y);
      if (isDark) {
        stickGrad.addColorStop(0, "#5B3B25");
        stickGrad.addColorStop(0.76, "#71492F");
        stickGrad.addColorStop(1, "#442B1B");
      } else {
        stickGrad.addColorStop(0, "#8B5E3F");
        stickGrad.addColorStop(0.78, "#9E6E4B");
        stickGrad.addColorStop(1, "#66432B");
      }
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(bodyEndX, bodyEndY);
      ctx.strokeStyle = stickGrad;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.stroke();

      // Delicate upper cylindrical sunlit rim highlight
      ctx.beginPath();
      ctx.moveTo(x0 - nx * 0.55, y0 - ny * 0.55);
      ctx.lineTo(bodyEndX - nx * 0.45, bodyEndY - ny * 0.45);
      ctx.strokeStyle = isDark ? "rgba(232, 194, 146, 0.24)" : "rgba(248, 218, 178, 0.46)";
      ctx.lineWidth = 0.68;
      ctx.lineCap = "round";
      ctx.stroke();

      // 5. Charred Carbon Pyrolysis Band right behind the ember
      if (heat > 0.04 || incenseState.pct < 99.6) {
        ctx.beginPath();
        ctx.moveTo(tip.x - ux * 3.1, tip.y - uy * 3.1);
        ctx.lineTo(tip.x + ux * 0.4, tip.y + uy * 0.4);
        ctx.strokeStyle = "#1E1612";
        ctx.lineWidth = 2.25;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      // 6. Delicate Drooping Pale Silver-Gray Ash Tip ahead of the coal
      if (incenseState.ashLength > 0.8) {
        const al = incenseState.ashLength;
        const midX = tip.x + ux * (al * 0.55);
        const midY = tip.y + uy * (al * 0.55) + al * 0.08;
        const endX = tip.x + ux * al;
        const endY = tip.y + uy * al + al * 0.24;

        ctx.beginPath();
        ctx.moveTo(tip.x + ux * 0.8, tip.y + uy * 0.8);
        ctx.quadraticCurveTo(midX, midY, endX, endY);
        ctx.strokeStyle = isDark ? "rgba(182, 176, 168, 0.84)" : "rgba(174, 168, 160, 0.92)";
        ctx.lineWidth = 1.9;
        ctx.lineCap = "round";
        ctx.stroke();

        // Pale mineral top edge on ash tip
        ctx.beginPath();
        ctx.moveTo(tip.x + ux * 0.8, tip.y + uy * 0.8 - 0.5);
        ctx.quadraticCurveTo(midX, midY - 0.5, endX, endY - 0.4);
        ctx.strokeStyle = isDark ? "rgba(226, 222, 214, 0.45)" : "rgba(232, 228, 220, 0.72)";
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }

      // 7. Pinpoint Living Coal Ember (Multi-Frequency Natural Oxygen Breathing + Ignition Flare)
      if (heat > 0.02) {
        const flicker =
          0.84 +
          0.1 * Math.sin(now * 0.0052) +
          0.06 * Math.sin(now * 0.0137 + 1.4);
        const intensity = Math.min(1.25, heat * flicker + incenseState.igniteFlash * 0.45);

        // Tight, realistic warm glow halo (never a giant neon ball)
        const haloR = (8.5 + incenseState.igniteFlash * 10) * Math.min(1.15, intensity);
        const glow = ctx.createRadialGradient(tip.x, tip.y, 0.5, tip.x, tip.y, haloR);
        glow.addColorStop(0, `rgba(255, 222, 164, ${(0.52 * heat).toFixed(3)})`);
        glow.addColorStop(0.35, `rgba(236, 98, 38, ${(0.28 * heat).toFixed(3)})`);
        glow.addColorStop(1, "rgba(220, 68, 24, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, haloR, 0, Math.PI * 2);
        ctx.fill();

        // Warm match-ignition micro flare when first lit
        if (incenseState.igniteFlash > 0.04) {
          const fl = incenseState.igniteFlash;
          const fg = ctx.createRadialGradient(tip.x, tip.y - 2, 0.5, tip.x, tip.y - 2, 11 * fl);
          fg.addColorStop(0, `rgba(255, 246, 212, ${(0.85 * fl).toFixed(3)})`);
          fg.addColorStop(0.55, `rgba(255, 162, 68, ${(0.45 * fl).toFixed(3)})`);
          fg.addColorStop(1, "rgba(240, 102, 32, 0)");
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.ellipse(tip.x, tip.y - 3 * fl, 4.5 * fl, 8.5 * fl, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Pinpoint crimson-amber coal collar
        ctx.fillStyle = `rgba(218, 56, 24, ${(0.95 * heat).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(tip.x, tip.y, 2.0, 1.45, -0.16, 0, Math.PI * 2);
        ctx.fill();

        // Incandescent pinpoint core
        ctx.fillStyle = `rgba(255, 232, 182, ${(0.94 * Math.min(1, intensity)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(tip.x + 0.2, tip.y - 0.15, 0.95, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawFluidSmokePlume(tip, isDark, now) {
      const chain = incenseState.smokeChain;
      if (chain.length < 3 && !incenseState.wisps.length) return;

      const t = now * 0.001;

      // 1. Soft Gossamer Curl Puffs (luminous backlit pearl-silver mist in both sunlit walnut alcove & obsidian tea-room)
      for (const w of incenseState.wisps) {
        const life = w.age / w.maxAge;
        if (life >= 1) continue;
        const fadeTop = Math.max(0, Math.min(1, (w.y - 6) / 28));
        const env = Math.sin(life * Math.PI) * (1 - life * 0.42) * fadeTop;
        const rad = w.r + life * 16.5;
        const alpha = env * (isDark ? 0.115 : 0.13);
        if (alpha < 0.003) continue;

        const rg = ctx.createRadialGradient(w.x, w.y, 0.5, w.x, w.y, rad);
        if (isDark) {
          rg.addColorStop(0, `rgba(226, 230, 238, ${alpha.toFixed(4)})`);
          rg.addColorStop(0.52, `rgba(182, 194, 212, ${(alpha * 0.45).toFixed(4)})`);
          rg.addColorStop(1, "rgba(182, 194, 212, 0)");
        } else {
          rg.addColorStop(0, `rgba(250, 244, 234, ${alpha.toFixed(4)})`);
          rg.addColorStop(0.52, `rgba(226, 218, 206, ${(alpha * 0.45).toFixed(4)})`);
          rg.addColorStop(1, "rgba(226, 218, 206, 0)");
        }
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(w.x, w.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Three Smooth Quadratic-Spline Silk-Ribbon Smoke Filaments (Laminar Thread -> Poetic Song-Dynasty S-Scroll)
      if (chain.length >= 4) {
        const layers = [
          { offsetMul: 0, widthMul: 1.0, alphaMul: 1.0, phaseShift: 0 },
          { offsetMul: 1.05, widthMul: 2.55, alphaMul: 0.34, phaseShift: 0.75 },
          { offsetMul: -0.9, widthMul: 1.85, alphaMul: 0.28, phaseShift: -0.95 }
        ];

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        for (const layer of layers) {
          // Precompute offset points for silky midpoint quadratic curves
          const pts = [];
          for (let i = 0; i < chain.length; i++) {
            const p = chain[i];
            const life = p.age / p.maxAge;
            const turb = Math.max(0, (life - 0.18) / 0.82);
            const spread = layer.offsetMul * turb * turb * 12.5 * Math.sin(life * 5.6 - t * 1.35 + layer.phaseShift);
            pts.push({ x: p.x + spread, y: p.y, life, turb, heat: p.heat });
          }

          for (let i = 1; i < pts.length - 1; i++) {
            const prev = pts[i - 1];
            const cur = pts[i];
            const next = pts[i + 1];
            if (cur.life >= 0.99) continue;

            const mx0 = (prev.x + cur.x) * 0.5;
            const my0 = (prev.y + cur.y) * 0.5;
            const mx1 = (cur.x + next.x) * 0.5;
            const my1 = (cur.y + next.y) * 0.5;

            const fadeIn = Math.min(1, cur.life / 0.045);
            const fadeOut = Math.pow(Math.max(0, 1 - cur.life), 1.38);
            const fadeTop = Math.max(0, Math.min(1, (cur.y - 6) / 30));
            const baseAlpha = fadeIn * fadeOut * fadeTop * layer.alphaMul * (isDark ? 0.56 : 0.62);
            if (baseAlpha < 0.004) continue;

            const width = (0.88 + cur.turb * 6.4) * layer.widthMul;

            // Physical ember uplighting tint on lowest 16px above glowing coal + warm sunbeam catch in day alcove
            const nearEmber = Math.max(0, 1 - Math.hypot(cur.x - tip.x, cur.y - tip.y) / 17) * cur.heat;
            let strokeStyle;
            if (isDark) {
              const r = Math.round(224 + nearEmber * 31);
              const g = Math.round(226 - nearEmber * 46);
              const b = Math.round(234 - nearEmber * 116);
              strokeStyle = `rgba(${r}, ${g}, ${b}, ${baseAlpha.toFixed(4)})`;
            } else {
              const r = Math.round(244 + nearEmber * 11);
              const g = Math.round(238 - nearEmber * 44);
              const b = Math.round(228 - nearEmber * 102);
              strokeStyle = `rgba(${r}, ${g}, ${b}, ${baseAlpha.toFixed(4)})`;
            }

            ctx.beginPath();
            ctx.moveTo(mx0, my0);
            ctx.quadraticCurveTo(cur.x, cur.y, mx1, my1);
            ctx.strokeStyle = strokeStyle;
            ctx.lineWidth = width;
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    function drawReducedMotionPlume(tip, isDark) {
      if (!incenseState.burning) return;
      ctx.save();
      const grad = ctx.createLinearGradient(tip.x, tip.y, tip.x + 8, tip.y - 82);
      grad.addColorStop(0, "rgba(255, 206, 152, 0.52)");
      grad.addColorStop(0.32, isDark ? "rgba(222, 228, 236, 0.38)" : "rgba(246, 240, 230, 0.44)");
      grad.addColorStop(1, "rgba(230, 224, 214, 0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.65;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y - 1);
      ctx.bezierCurveTo(tip.x - 1, tip.y - 26, tip.x + 15, tip.y - 48, tip.x - 4, tip.y - 82);
      ctx.stroke();
      ctx.restore();
    }

    function stepSimulation(now) {
      requestAnimationFrame(stepSimulation);
      if (document.hidden) {
        lastFrame = now;
        return;
      }
      const pop = $("study-desk-popover");
      if (pop && pop.hidden) {
        lastFrame = now;
        return;
      }

      if (!syncCanvasSize()) return;
      const dt = Math.min(0.05, Math.max(0.008, (now - lastFrame) / 1000));
      lastFrame = now;

      const isDark = document.body.classList.contains("dark-mode");
      const tip = getIncenseTip(incenseState.pct);

      // Smooth ember heating & extinguishing cool-down
      const targetHeat = incenseState.burning ? 1 : 0;
      incenseState.emberHeat += (targetHeat - incenseState.emberHeat) * Math.min(1, dt * (incenseState.burning ? 6.5 : 2.6));
      if (incenseState.igniteFlash > 0) {
        incenseState.igniteFlash = Math.max(0, incenseState.igniteFlash - dt * 1.9);
      }

      // Live warm reflection pool on celadon trough below ember
      const trayGlow = $("incense-tray-glow");
      if (trayGlow) {
        const reflAlpha = incenseState.emberHeat * (isDark ? 0.74 : 0.46);
        trayGlow.setAttribute("opacity", reflAlpha.toFixed(3));
      }

      // Grow curved ash tip slowly & periodically calve delicate ash flakes into trough
      if (incenseState.burning && !REDUCED_MOTION) {
        incenseState.ashLength = Math.min(11.5, incenseState.ashLength + dt * 0.42);
        if (incenseState.ashLength >= 9.5 && now - incenseState.lastAshCalveAt > 16000) {
          incenseState.lastAshCalveAt = now;
          const calveLen = 5.4;
          incenseState.ashLength = Math.max(2.0, incenseState.ashLength - calveLen);
          incenseState.fallingAsh.push({
            x: tip.x + 7,
            y: tip.y + 1.2,
            vx: 0.14 + (Math.random() - 0.5) * 0.18,
            vy: 0.2,
            rot: -0.15,
            vrot: (Math.random() - 0.5) * 0.08,
            len: calveLen
          });
        }
      }

      // Step falling ash flakes
      for (let i = incenseState.fallingAsh.length - 1; i >= 0; i--) {
        const f = incenseState.fallingAsh[i];
        f.vy += 2.2 * dt;
        f.x += f.vx + Math.sin(now * 0.008 + i) * 0.16;
        f.y += f.vy;
        f.rot += f.vrot;
        if (f.y >= 132.2) {
          incenseState.ashBed.push({
            x: Math.max(72, Math.min(228, f.x)),
            y: 132.2 + (Math.random() - 0.5) * 2.2,
            len: f.len,
            rot: (Math.random() - 0.5) * 0.5,
            alpha: 0.62
          });
          if (incenseState.ashBed.length > 26) incenseState.ashBed.shift();
          incenseState.fallingAsh.splice(i, 1);
        }
      }

      // Step smoke fluid nodes (continues smoothly while burning OR while residual wisp clears after extinguish)
      if (!REDUCED_MOTION) {
        if (incenseState.burning && incenseState.emberHeat > 0.25) {
          spawnSmokeNode(tip.x, tip.y, incenseState.emberHeat);
        }

        const t = now * 0.001;
        incenseState.windVx *= 0.92;
        incenseState.windVy *= 0.92;

        const stepParticle = (p, isWisp) => {
          p.age += dt;
          const life = p.age / p.maxAge;
          const turb = Math.max(0, (life - 0.18) / 0.82);

          // Multi-harmonic curl drift (laminar 20px vertical start -> graceful Song-dynasty S-scroll)
          const curlX =
            (Math.sin(p.y * 0.068 - t * 1.45 + p.phase * 0.22) * 0.82 +
              Math.cos(p.y * 0.12 + t * 0.88) * 0.46) *
              turb -
            0.16 * turb;

          // Interactive cursor airflow impulse field
          if (incenseState.hoverActive) {
            const dx = p.x - incenseState.mouseX;
            const dy = p.y - incenseState.mouseY;
            const distSq = dx * dx + dy * dy;
            if (distSq < 1850) {
              const falloff = 1 - Math.sqrt(distSq) / 43;
              p.vx += (incenseState.windVx * 0.24 + (dx >= 0 ? 0.18 : -0.18)) * falloff * falloff;
              p.vy += incenseState.windVy * 0.12 * falloff * falloff;
            }
          }

          p.vx = p.vx * 0.94 + curlX * (isWisp ? 0.14 : 0.16);
          p.vy = p.vy * 0.97 + (isWisp ? -0.015 : -0.02);
          p.x += p.vx * (dt * 60);
          p.y += p.vy * (dt * 60);
        };

        for (let i = incenseState.smokeChain.length - 1; i >= 0; i--) {
          const p = incenseState.smokeChain[i];
          stepParticle(p, false);
          if (p.age >= p.maxAge || p.y < -12) {
            incenseState.smokeChain.splice(i, 1);
          }
        }
        for (let i = incenseState.wisps.length - 1; i >= 0; i--) {
          const w = incenseState.wisps[i];
          stepParticle(w, true);
          if (w.age >= w.maxAge || w.y < -16) {
            incenseState.wisps.splice(i, 1);
          }
        }
      }

      // Render crisp HiDPI scene mapped cleanly to the 264x146 SVG coordinate system
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const scaleX = (cw * dpr) / INCENSE_GEOM.vw;
      const scaleY = (ch * dpr) / INCENSE_GEOM.vh;
      ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

      drawAgarwoodStick(tip, isDark, incenseState.emberHeat, now);
      if (REDUCED_MOTION) {
        drawReducedMotionPlume(tip, isDark);
      } else {
        drawFluidSmokePlume(tip, isDark, now);
      }
      ctx.restore();
    }

    updateIncenseStickGeometry(25 * 60, 25 * 60, false);
    requestAnimationFrame(stepSimulation);
  }

  /* Cinnabar Habit Stamp Tilt & Press Spring */
  function hashTilt(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Number((((Math.abs(h) % 80) / 10) - 4).toFixed(1)); // -4.0deg .. +4.0deg
  }

  let pendingStampId = "";
  let pendingStampAt = 0;

  function decorateHabitStamps() {
    const now = Date.now();
    document.querySelectorAll(".habit-seal-btn, .habit-pill").forEach((el, idx) => {
      const key = el.dataset.habitId || el.textContent || String(idx);
      el.style.setProperty("--seal-tilt", `${hashTilt(key)}deg`);
      if (pendingStampId && key === pendingStampId && now - pendingStampAt < 650) {
        el.classList.remove("is-stamping");
        void el.offsetWidth;
        el.classList.add("is-stamping");
        pendingStampId = "";
        window.setTimeout(() => el.classList.remove("is-stamping"), 380);
      }
    });
  }

  function initHabitStampPhysics() {
    decorateHabitStamps();
    const strip = $("habit-pills-container") || document.querySelector(".habit-strip");
    if (strip) {
      const obs = new MutationObserver(() => decorateHabitStamps());
      obs.observe(strip, { childList: true, subtree: true });
    }
    document.addEventListener("click", (ev) => {
      const stamp = ev.target.closest?.(".habit-seal-btn, .habit-pill");
      if (!stamp) return;
      pendingStampId = stamp.dataset.habitId || stamp.textContent || "";
      pendingStampAt = Date.now();
      stamp.classList.remove("is-stamping");
      void stamp.offsetWidth;
      stamp.classList.add("is-stamping");
      if (navigator.vibrate) {
        try { navigator.vibrate(12); } catch {}
      }
      window.setTimeout(() => stamp.classList.remove("is-stamping"), 380);
    }, true);
  }

  /* Wax Seal Press / Unseal Ritual */
  function playWaxSealAnimation(mode) {
    const stage = $("wax-seal-stage");
    const emblem = $("wax-ritual-emblem");
    const glyph = $("wax-ritual-glyph");
    const cap = $("wax-ritual-caption");
    if (!stage || !emblem || REDUCED_MOTION) return;

    const isSeal = mode !== "unseal";
    if (glyph) glyph.textContent = isSeal ? "密" : "启";
    if (cap) cap.textContent = isSeal ? "朱砂火漆 · 封缄落印" : "启封火漆 · 唯执钥者阅";
    emblem.classList.remove("is-sealing", "is-unsealing");
    stage.hidden = false;
    void emblem.offsetWidth;
    emblem.classList.add(isSeal ? "is-sealing" : "is-unsealing");
    if (navigator.vibrate) {
      try { navigator.vibrate(isSeal ? [15, 30, 22] : 16); } catch {}
    }
    window.setTimeout(() => {
      stage.hidden = true;
      emblem.classList.remove("is-sealing", "is-unsealing");
    }, 920);
  }

  /* Canvas 2D Multi-Octave Value/Perlin Noise Paper Burn */
  function runPerlinBurn({ textarea, canvas, afterglow, btn, countEl, afterglowTextEl, quotes }) {
    btn.disabled = true;
    const rect = textarea.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect.width));
    const h = Math.max(210, Math.round(rect.height));
    canvas.width = w;
    canvas.height = h;
    canvas.hidden = false;

    const ctx = canvas.getContext("2d");
    const gridW = 28;
    const gridH = 22;
    const randGrid = new Float32Array((gridW + 2) * (gridH + 2));
    for (let i = 0; i < randGrid.length; i++) randGrid[i] = Math.random();

    const sampleNoise = (nx, ny) => {
      const gx = nx * gridW;
      const gy = ny * gridH;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const tx = gx - x0;
      const ty = gy - y0;
      const sx = tx * tx * (3 - 2 * tx);
      const sy = ty * ty * (3 - 2 * ty);
      const idx = (x, y) => randGrid[y * (gridW + 2) + x];
      const a = idx(x0, y0) + (idx(x0 + 1, y0) - idx(x0, y0)) * sx;
      const b = idx(x0, y0 + 1) + (idx(x0 + 1, y0 + 1) - idx(x0, y0 + 1)) * sx;
      return a + (b - a) * sy;
    };

    const fbm = (nx, ny) =>
      sampleNoise(nx, ny) * 0.62 +
      sampleNoise((nx * 2) % 1, (ny * 2) % 1) * 0.28 +
      sampleNoise((nx * 4) % 1, (ny * 4) % 1) * 0.1;

    // Precompute smooth multi-octave noise map at finer resolution for organic velvety fire frontier
    const bw = Math.min(260, Math.max(140, Math.round(w / 1.8)));
    const bh = Math.min(180, Math.max(105, Math.round(h / 1.8)));
    const noiseField = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        noiseField[y * bw + x] = fbm(x / bw, y / bh);
      }
    }
    const off = document.createElement("canvas");
    off.width = bw;
    off.height = bh;
    const offCtx = off.getContext("2d");
    const imgData = offCtx.createImageData(bw, bh);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const embers = Array.from({ length: 85 }, () => ({
      x: Math.random() * w,
      y: h * (0.65 + Math.random() * 0.35),
      vx: (Math.random() - 0.5) * 1.1,
      vy: -(1.2 + Math.random() * 2.6),
      r: 1.1 + Math.random() * 2.6,
      hue: 18 + Math.random() * 28
    }));

    const start = performance.now();
    const duration = REDUCED_MOTION ? 400 : 1750;

    function frame(now) {
      const progress = Math.min(1, (now - start) / duration);
      textarea.style.opacity = String(Math.max(0, 1 - progress * 1.35));

      const data = imgData.data;
      const threshold = progress * 1.48;
      for (let y = 0; y < bh; y++) {
        const bottomBias = 1 - y / bh; // 0 at bottom, 1 at top
        for (let x = 0; x < bw; x++) {
          const i = y * bw + x;
          const v = bottomBias * 0.88 + noiseField[i] * 0.42;
          const diff = threshold - v;
          const p = i * 4;
          if (diff <= 0) {
            data[p + 3] = 0;
          } else if (diff < 0.025) {
            // Soft amber-white incandescent edge feather
            const t = diff / 0.025;
            data[p] = 255;
            data[p + 1] = Math.round(188 + t * 50);
            data[p + 2] = Math.round(72 + t * 55);
            data[p + 3] = Math.round(t * 235);
          } else if (diff < 0.07) {
            // Luminous orange-gold burning ember ribbon
            const t = (diff - 0.025) / 0.045;
            data[p] = Math.round(255 - t * 65);
            data[p + 1] = Math.round(150 - t * 92);
            data[p + 2] = Math.round(44 - t * 24);
            data[p + 3] = 242;
          } else if (diff < 0.145) {
            // Charred carbon transition
            const t = (diff - 0.07) / 0.075;
            data[p] = Math.round(52 - t * 28);
            data[p + 1] = Math.round(30 - t * 14);
            data[p + 2] = Math.round(22 - t * 10);
            data[p + 3] = Math.round(234 - t * 16);
          } else {
            // Consumed ash void dissolving upward
            const fade = Math.max(0, 1 - (diff - 0.145) * 1.9);
            data[p] = 18;
            data[p + 1] = 14;
            data[p + 2] = 12;
            data[p + 3] = Math.round(fade * 198);
          }
        }
      }
      offCtx.putImageData(imgData, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(off, 0, 0, w, h);

      // Rising sparks & ash
      for (const e of embers) {
        e.x += e.vx + Math.sin(now * 0.009 + e.y * 0.05) * 0.55;
        e.y += e.vy;
        if (e.y < 0 && progress < 0.72) {
          e.y = h * (1 - progress * 0.8);
          e.x = Math.random() * w;
        }
        const alpha = Math.max(0, (1 - progress) * 0.92);
        ctx.fillStyle = `hsla(${e.hue}, 96%, 64%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r * (1 - progress * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }

      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        textarea.value = "";
        textarea.hidden = true;
        canvas.hidden = true;
        if (countEl) countEl.textContent = "已化青烟";
        if (afterglowTextEl && Array.isArray(quotes) && quotes.length) {
          afterglowTextEl.textContent = quotes[Math.floor(Math.random() * quotes.length)];
        }
        if (afterglow) afterglow.hidden = false;
      }
    }

    requestAnimationFrame(frame);
  }

  /* ============================================================================
     STAGE 4: FLOW AUDIO FILTER, 24 SOLAR TERMS, LIBRARY INDEX CARD, CONSTELLATION,
              DUAL-STYLE BOOK & SANITIZED PUBLIC ESSAY EXPORTER
     ============================================================================ */

  /* 4.1 Typing Cadence × Web Audio Low-Pass Flow Filter */
  function initFlowAudioResonance() {
    const keyTimestamps = [];
    let lastPauseChimeAt = 0;

    document.addEventListener("keydown", (ev) => {
      const target = ev.target;
      if (!(target instanceof Element)) return;
      if (!target.matches(".grid-textarea, #diary-content-input")) return;
      if (ev.key.length > 1 && ev.key !== "Backspace" && ev.key !== "Enter") return;
      keyTimestamps.push(Date.now());
    });

    window.setInterval(() => {
      const sound = bridge()?.studySoundscape;
      if (!sound || !sound.isActive?.()) return;
      const now = Date.now();
      while (keyTimestamps.length && now - keyTimestamps[0] > 10000) keyTimestamps.shift();
      const rate = keyTimestamps.length; // keys per 10 seconds

      if (rate >= 18) {
        // Deep typing flow: smoothly warm-envelop ambience via low-pass cutoff
        sound.setFlowCutoff(1150);
      } else if (rate >= 7) {
        sound.setFlowCutoff(3200);
      } else {
        // Contemplative pause: reopen crisp highs + occasional gentle wind chime
        sound.setFlowCutoff(14000);
        if (rate === 0 && now - lastPauseChimeAt > 48000 && Math.random() < 0.28) {
          lastPauseChimeAt = now;
          sound.playSoftChime?.();
        }
      }
    }, 1500);
  }

  /* 4.2 24 Solar Terms Micro-Prop & 23:30+ Late-Night Scholar Whisper */
  function getSeasonPropMeta(month) {
    if (month === 12 || month <= 2) {
      return {
        moodText: "岁寒温茶 · 围炉落墨",
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M5 11h11v4a5 5 0 01-5 5H10a5 5 0 01-5-5v-4z"/><path d="M16 12h2a2 2 0 010 4h-2"/><path d="M8.5 7.5c0-1.5 1-1.5 1-3M12 7.5c0-1.5 1-1.5 1-3" opacity="0.65"/></svg>'
      };
    }
    if (month >= 3 && month <= 5) {
      return {
        moodText: "春风新绿 · 展卷听雨",
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 20V10"/><path d="M12 12C8 12 6 8 7 5c3 0 6 2 5 7z"/><path d="M12 14c4 0 6-3 5-6-3 0-5 2-5 6z"/></svg>'
      };
    }
    if (month >= 6 && month <= 8) {
      return {
        moodText: "清夏荷风 · 静心深潜",
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2"/></svg>'
      };
    }
    return {
      moodText: "清秋桂香 · 案头沉思",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 20c0-5 5-7 7-13-6 1-10 4-11 10"/><path d="M12 20c-1-3-4-5-7-6"/></svg>'
    };
  }

  function updateSolarAndLateNight() {
    const now = bridge()?.getStudyClockNow?.();
    if (!now) return;

    const lunar = diaryApi()?.getLunarAndSolar?.(now.dateStr) || "";
    const season = getSeasonPropMeta(now.month);
    const ico = $("solar-prop-ico");
    const txt = $("solar-prop-text");
    if (ico) ico.innerHTML = season.svg;
    if (txt) txt.textContent = lunar ? `${lunar} · ${season.moodText.split(" · ")[0]}` : season.moodText;

    // After Beijing 23:30 (or before 04:30) gently display scholar whisper
    const whisper = $("late-night-whisper");
    const whisperText = $("late-night-whisper-text");
    if (whisper) {
      const isLateNight = now.mins >= 23 * 60 + 30 || now.mins < 4 * 60 + 30;
      const isWritingView = ["today", "diary"].includes(bridge()?.state?.activeView || "today");
      whisper.hidden = !(isLateNight && isWritingView);
      if (isLateNight && whisperText) {
        const isResearch = bridge()?.state?.editor?.templateType === "research";
        whisperText.textContent = isResearch
          ? "夜深露重，今日推演已足，留三分算力与明日晨光。"
          : "夜已渐深，记完此刻心绪便合卷安歇，明日的案头依然为你留白。";
      }
    }
  }

  /* 4.3 Resilient Public DOI / arXiv / ISBN Fallback & Vintage Library Index Card */
  async function fetchPublicMetadataFallback(query) {
    const q = String(query || "").trim();
    if (!q) return null;
    const fetchWithTimeout = async (url, ms = 6500) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), ms);
      try {
        return await fetch(url, { signal: ctrl.signal });
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      // DOI
      const doiMatch = q.match(/10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/);
      if (doiMatch) {
        const doi = doiMatch[0].replace(/[.,;)]+$/, "");
        const res = await fetchWithTimeout(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
        if (res.ok) {
          const j = await res.json();
          const m = j.message || {};
          const title = Array.isArray(m.title) ? m.title[0] : m.title || "";
          const authors = (m.author || []).slice(0, 4).map((a) => [a.given, a.family].filter(Boolean).join(" ")).join(", ");
          const year = m.issued?.["date-parts"]?.[0]?.[0] || "";
          const journal = Array.isArray(m["container-title"]) ? m["container-title"][0] : "";
          return {
            sourceType: "doi",
            meta: { bookTitle: title, author: authors, progress: [journal, year].filter(Boolean).join(" · "), quote: `DOI: ${doi}`, identifier: doi }
          };
        }
      }

      // arXiv
      const arxivMatch = q.match(/(?:arxiv\.org\/(?:abs|pdf)\/|arxiv:)?(\d{4}\.\d{4,5}(?:v\d+)?)/i);
      if (arxivMatch) {
        const id = arxivMatch[1];
        const res = await fetchWithTimeout(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}`);
        if (res.ok) {
          const xml = await res.text();
          const entry = xml.match(/<entry>([\s\S]*?)<\/entry>/)?.[1] || "";
          const title = (entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "").replace(/\s+/g, " ").trim();
          const authors = [...entry.matchAll(/<name>([\s\S]*?)<\/name>/g)].slice(0, 4).map((m) => m[1].trim()).join(", ");
          const year = (entry.match(/<published>(\d{4})/)?.[1] || "");
          if (title) {
            return {
              sourceType: "arxiv",
              meta: { bookTitle: title, author: authors, progress: `arXiv:${id}${year ? ` (${year})` : ""}`, quote: `https://arxiv.org/abs/${id}`, identifier: `arXiv:${id}` }
            };
          }
        }
      }

      // ISBN
      const isbn = q.replace(/[-\s]/g, "");
      if (/^(97[89])?\d{9}[\dXx]$/.test(isbn)) {
        const res = await fetchWithTimeout(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
        if (res.ok) {
          const j = await res.json();
          const b = j[`ISBN:${isbn}`];
          if (b) {
            return {
              sourceType: "isbn",
              meta: {
                bookTitle: b.title || "",
                author: (b.authors || []).map((a) => a.name).join(", "),
                progress: [b.publishers?.[0]?.name, b.publish_date].filter(Boolean).join(" · "),
                quote: `ISBN ${isbn}`,
                identifier: `ISBN ${isbn}`
              }
            };
          }
        }
      }
    } catch {}
    return null;
  }

  function renderLibraryIndexCard(targetEl, meta) {
    if (!targetEl) return;
    if (!meta || !meta.bookTitle) {
      targetEl.hidden = true;
      targetEl.innerHTML = "";
      return;
    }
    const callNo = meta.identifier || meta.query || `WSS-${String(meta.bookTitle).length.toString().padStart(3, "0")}`;
    targetEl.hidden = false;
    targetEl.innerHTML = `
      <div class="lib-card-top">
        <span>SANCTUARY LIBRARY INDEX CARD</span>
        <span>${escapeHtml(String(callNo).slice(0, 32))}</span>
      </div>
      <h4 class="lib-card-title">《${escapeHtml(meta.bookTitle)}》</h4>
      <p class="lib-card-meta">著者：${escapeHtml(meta.author || "未署")} · 出处/进度：${escapeHtml(meta.progress || "案头藏书")}</p>
      <span class="lib-card-punch" aria-hidden="true"></span>
    `;
  }

  function syncDossierLibraryCard() {
    const book = bridge()?.getCurrentDossierBook?.();
    renderLibraryIndexCard($("dossier-library-card"), book);
  }

  /* 4.4 Cognitive Constellation Graph (认知内化星轨图 — Interactive 60fps Canvas) */
  let constellationRaf = null;
  function initConstellationGraph() {
    const canvas = $("constellation-canvas");
    const tip = $("constellation-tooltip");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let nodes = [];
    let edges = [];
    let hoverNode = null;

    function buildGraphData() {
      const st = bridge()?.state;
      if (!st) return;
      const insights = st.insights || [];
      const entries = st.entries || [];
      const diaries = st.diaries || [];
      nodes = [];
      edges = [];

      const count = Math.max(1, insights.length);
      const cx = w / 2;
      const cy = h / 2;
      const isCompact = w < 480;
      const rx = Math.min(w * (isCompact ? 0.32 : 0.31), 255);
      const ry = Math.min(h * (isCompact ? 0.33 : 0.31), 160);

      insights.forEach((ins, i) => {
        const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
        const ring = count <= 4 ? (i % 2 === 0 ? 1 : isCompact ? 0.84 : 0.78) : (i % 2 === 0 ? 1 : 0.68);
        const sx = count === 1 ? cx : cx + Math.cos(angle) * rx * ring;
        const sy = count === 1 ? cy : cy + Math.sin(angle) * ry * ring;
        const starR = ins.mastery === "mastered" ? 9.5 : ins.mastery === "practicing" ? 7.2 : 5.2;
        const starNode = {
          kind: "star",
          id: ins.id,
          label: ins.title,
          sub: `${ins.mastery === "mastered" ? "已内化" : ins.mastery === "practicing" ? "实践中" : "初识"} · 温故 ${ins.reviewCount || 0} 次`,
          mastery: ins.mastery,
          x: sx,
          y: sy,
          r: starR,
          item: ins
        };
        nodes.push(starNode);

        // Find orbiting entries/diaries sharing sourceEntryId, [[wikilink]], or tag
        const insTags = new Set((ins.tags || []).map((t) => t.toLowerCase()));
        const related = [];
        for (const e of entries) {
          const byId = ins.sourceEntryId && e.id === ins.sourceEntryId;
          const byDate = ins.sourceDate && e.entryDate === ins.sourceDate;
          const byTag = (e.tags || []).some((t) => insTags.has(t.toLowerCase()));
          const byLink = (e.grids || []).some((g) => String(g.content || "").includes(`[[${ins.title}]]`));
          if (byId || byDate || byTag || byLink) {
            related.push({ kind: "entry", id: e.id, label: e.title || `${e.entryDate} 手札`, sub: `${e.entryDate} · ${e.templateType}`, item: e });
          }
          if (related.length >= 4) break;
        }
        for (const d of diaries) {
          if (related.length >= 5) break;
          if (!d.isLocked && (d.tags || []).some((t) => insTags.has(t.toLowerCase()))) {
            related.push({ kind: "diary", id: d.id, label: d.title || `${d.diaryDate} 日记`, sub: `${d.diaryDate} · 案头日记`, item: d });
          }
        }

        related.forEach((rel, k) => {
          const orbitR = 34 + k * 14;
          const baseAng = angle + k * 1.45;
          const pNode = {
            kind: "planet",
            refKind: rel.kind,
            id: `${ins.id}_${rel.id}`,
            label: rel.label,
            sub: rel.sub,
            parent: starNode,
            orbitR,
            speed: 0.00022 + (k % 3) * 0.00012,
            baseAng,
            x: sx + Math.cos(baseAng) * orbitR,
            y: sy + Math.sin(baseAng) * orbitR,
            r: 4.2,
            item: rel.item
          };
          nodes.push(pNode);
          edges.push({ from: starNode, to: pNode });
        });
      });

      const badge = $("vault-stars-count");
      if (badge) badge.textContent = String(insights.length);
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.round(rect.width);
      h = Math.round(rect.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildGraphData();
    }

    function draw(now) {
      constellationRaf = requestAnimationFrame(draw);
      const panel = $("vault-panel-constellation");
      if (!panel || panel.hidden || document.hidden || !w || !h) return;

      ctx.clearRect(0, 0, w, h);

      // Faint background celestial dust
      ctx.fillStyle = "rgba(246, 224, 186, 0.25)";
      for (let i = 0; i < 42; i++) {
        const bx = ((i * 197) % 1000) / 1000 * w;
        const by = ((i * 313) % 1000) / 1000 * h;
        ctx.fillRect(bx, by, 1.2, 1.2);
      }

      // Update orbiting planet positions
      for (const n of nodes) {
        if (n.kind === "planet") {
          const ang = n.baseAng + (REDUCED_MOTION ? 0 : now * n.speed);
          n.x = n.parent.x + Math.cos(ang) * n.orbitR;
          n.y = n.parent.y + Math.sin(ang) * n.orbitR;
        }
      }

      // Draw orbit rings & connecting filaments
      for (const e of edges) {
        const lit = hoverNode && (hoverNode === e.from || hoverNode === e.to || hoverNode.parent === e.from);
        ctx.beginPath();
        ctx.arc(e.from.x, e.from.y, e.to.orbitR, 0, Math.PI * 2);
        ctx.strokeStyle = lit ? "rgba(244, 185, 94, 0.28)" : "rgba(244, 214, 168, 0.08)";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(e.from.x, e.from.y);
        ctx.lineTo(e.to.x, e.to.y);
        ctx.strokeStyle = lit ? "rgba(246, 200, 120, 0.65)" : "rgba(180, 210, 224, 0.16)";
        ctx.lineWidth = lit ? 1.4 : 0.8;
        ctx.stroke();
      }

      // Pass 1: Draw planets & glowing star orbs
      for (const n of nodes) {
        const isHover = hoverNode === n;
        if (n.kind === "star") {
          const haloR = n.r * (isHover ? 3.8 : 2.8);
          const g = ctx.createRadialGradient(n.x, n.y, 1, n.x, n.y, haloR);
          g.addColorStop(0, "rgba(255, 224, 152, 0.95)");
          g.addColorStop(0.45, "rgba(244, 178, 84, 0.35)");
          g.addColorStop(1, "rgba(244, 178, 84, 0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(n.x, n.y, haloR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#FFE5A8";
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r * (isHover ? 1.2 : 1), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = isHover ? "#BAE6FD" : "#7FB9CE";
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r * (isHover ? 1.35 : 1), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Pass 2: Draw star titles ABOVE orbits with subtle obsidian pill so planets never obscure text
      const compactLabel = w < 460;
      const maxChars = compactLabel ? 8 : 13;
      ctx.font = `${compactLabel ? "10.5px" : "11.5px"} "Noto Serif SC", serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const n of nodes) {
        if (n.kind !== "star") continue;
        const isHover = hoverNode === n;
        const text = n.label.length > maxChars ? `${n.label.slice(0, maxChars - 1)}…` : n.label;
        const tw = ctx.measureText(text).width;
        const padX = compactLabel ? 6 : 7;
        const pillH = compactLabel ? 18 : 19;
        const lx = Math.max(tw / 2 + padX + 6, Math.min(w - tw / 2 - padX - 6, n.x));
        const ly = Math.min(h - 14, n.y + n.r + (compactLabel ? 16 : 17));
        const rx = lx - tw / 2 - padX;
        const ry = ly - pillH / 2;
        const rw = tw + padX * 2;
        ctx.fillStyle = isHover ? "rgba(32, 24, 18, 0.92)" : "rgba(16, 12, 10, 0.78)";
        ctx.beginPath();
        if (typeof ctx.roundRect === "function") ctx.roundRect(rx, ry, rw, pillH, 9);
        else ctx.rect(rx, ry, rw, pillH);
        ctx.fill();
        ctx.fillStyle = isHover ? "#FFF5DE" : "rgba(246, 232, 208, 0.9)";
        ctx.fillText(text, lx, ly + 0.5);
      }
      ctx.textBaseline = "alphabetic";

      if (!nodes.length) {
        ctx.fillStyle = "rgba(235, 218, 194, 0.72)";
        ctx.font = '14px "Noto Serif SC", serif';
        ctx.textAlign = "center";
        ctx.fillText("提炼你的第一张「个人原则卡」后，认知星轨将在此点亮 ✦", w / 2, h / 2);
      }
    }

    function findNodeAt(mx, my) {
      let best = null;
      let bestDist = 18;
      for (const n of nodes) {
        const d = Math.hypot(mx - n.x, my - n.y);
        if (d < Math.max(bestDist, n.r + 8)) {
          best = n;
          bestDist = d;
        }
      }
      return best;
    }

    canvas.addEventListener("mousemove", (ev) => {
      const rect = canvas.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      hoverNode = findNodeAt(mx, my);
      if (hoverNode && tip) {
        tip.innerHTML = `<strong>${escapeHtml(hoverNode.label)}</strong><small>${escapeHtml(hoverNode.sub)}</small>`;
        tip.style.left = `${Math.max(90, Math.min(w - 90, hoverNode.x))}px`;
        tip.style.top = `${Math.max(40, hoverNode.y - 12)}px`;
        tip.hidden = false;
      } else if (tip) {
        tip.hidden = true;
      }
    });

    canvas.addEventListener("mouseleave", () => {
      hoverNode = null;
      if (tip) tip.hidden = true;
    });

    canvas.addEventListener("click", () => {
      if (!hoverNode) return;
      if (hoverNode.kind === "star") {
        bridge()?.openInsightModal?.(hoverNode.item);
      } else if (hoverNode.refKind === "entry") {
        const list = bridge()?.state?.entries || [];
        const idx = list.findIndex((e) => e.id === hoverNode.item.id);
        if (idx >= 0) bridge()?.openEntryModal?.(list, idx);
      } else if (hoverNode.refKind === "diary") {
        bridge()?.switchView?.("diary");
        diaryApi()?.loadDiaryIntoEditor?.(hoverNode.item);
      }
    });

    window.addEventListener("resize", () => {
      const panel = $("vault-panel-constellation");
      if (panel && !panel.hidden) resize();
    });
    if (typeof ResizeObserver === "function" && canvas.parentElement) {
      const ro = new ResizeObserver(() => {
        const panel = $("vault-panel-constellation");
        if (panel && !panel.hidden) resize();
      });
      ro.observe(canvas.parentElement);
    }

    return {
      refresh() {
        resize();
        if (!constellationRaf) constellationRaf = requestAnimationFrame(draw);
      }
    };
  }

  /* 4.5 Dual-Style Bound Diary Book Enrichment (Cover Mood Tapestry Ribbon + Top 3 Keywords + Style Switch) */
  function extractTopKeywords(diaries) {
    const freq = new Map();
    const stop = new Set(["今天", "自己", "一个", "没有", "可以", "还是", "觉得", "开始", "因为", "所以", "就是", "真的", "时候", "我们", "什么", "一些", "这样", "那么", "一下", "一点", "如果", "但是", "现在", "已经", "希望", "以及"]);
    for (const d of diaries) {
      for (const t of d.tags || []) {
        const clean = String(t || "").trim();
        if (clean.length >= 2) freq.set(clean, (freq.get(clean) || 0) + 4);
      }
      const chunks = String(`${d.title || ""} ${d.content || ""}`).match(/[\u4e00-\u9fa5]{2,4}/g) || [];
      for (const c of chunks) {
        if (!stop.has(c)) freq.set(c, (freq.get(c) || 0) + 1);
      }
    }
    return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w);
  }

  function enhanceDiaryBookPreview() {
    const body = $("diary-book-preview");
    if (!body) return;
    const cover = body.querySelector(".book-cover");
    if (!cover || cover.querySelector(".book-tapestry-ribbon")) return;

    const api = diaryApi();
    if (!api) return;
    const items = (api.getDiaries?.() || []).map(api.resolveDiaryForDisplay).filter((d) => !d.isLocked || d.isTemporarilyUnlocked);
    if (!items.length) return;

    const ribbon = document.createElement("div");
    ribbon.className = "book-tapestry-ribbon";
    ribbon.setAttribute("aria-label", "当期心情气候色带");
    ribbon.innerHTML = items.slice(0, 24).map((d) => {
      const m = api.MOOD_MAP?.[d.moodColor] || api.MOOD_PALETTE?.[0];
      return `<span style="background:${m ? m.hex : "#5F8FA0"}" title="${escapeHtml(d.diaryDate)} · ${escapeHtml(m?.mood || "")}"></span>`;
    }).join("");
    cover.appendChild(ribbon);

    const kws = extractTopKeywords(items);
    if (kws.length) {
      const kwBox = document.createElement("div");
      kwBox.className = "book-flyleaf-keywords";
      kwBox.innerHTML = kws.map((k) => `<span>关键词 · ${escapeHtml(k)}</span>`).join("");
      cover.appendChild(kwBox);
    }
  }

  function initDualStyleBook() {
    const switchEl = $("diary-book-style-switch");
    const preview = $("diary-book-preview");
    if (!switchEl || !preview) return;

    switchEl.querySelectorAll("[data-book-style]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const style = btn.dataset.bookStyle || "kinfolk";
        switchEl.querySelectorAll("[data-book-style]").forEach((b) => b.classList.toggle("is-active", b === btn));
        preview.setAttribute("data-book-style", style);
        bridge()?.syncAllSliders?.();
      });
    });

    const obs = new MutationObserver(() => enhanceDiaryBookPreview());
    obs.observe(preview, { childList: true });
  }

  /* 4.6 Sanitized Public Essay Exporter (脱敏推入公开随笔) */
  function buildSanitizedFrontmatter({ title, date, category, tags, summary, body }) {
    const cleanTitle = String(title || "案头随笔").replace(/"/g, "'");
    const cleanDate = date || bridge()?.getTodayStr?.() || new Date().toISOString().slice(0, 10);
    const cleanSummary = String(summary || body || "").replace(/[#>*`\n]+/g, " ").trim().slice(0, 110);
    const cleanTags = (tags || []).filter((t) => !/私密|情绪|熬夜|焦虑/.test(t));
    return [
      "---",
      `title: "${cleanTitle}"`,
      `date: ${cleanDate}`,
      `category: "${category || "思考沉淀"}"`,
      `tags: [${cleanTags.map((t) => `"${t}"`).join(", ")}]`,
      `summary: "${cleanSummary}"`,
      "visibility: public",
      "---",
      "",
      `# ${cleanTitle}`,
      "",
      body.trim(),
      ""
    ].join("\n");
  }

  function openPublicEssayModal(payload) {
    const md = buildSanitizedFrontmatter(payload);
    const ta = $("public-essay-md");
    if (ta) {
      ta.value = md;
      ta.dataset.filename = `${payload.date || "essay"}-${String(payload.title || "note").replace(/[^\w\u4e00-\u9fa5-]+/g, "-").slice(0, 32)}.md`;
    }
    bridge()?.openModal?.("public-essay-modal");
  }

  function initPublicEssayExporter() {
    $("modal-public-essay-entry")?.addEventListener("click", () => {
      const e = bridge()?.getCurrentModalEntry?.();
      if (!e) return;
      // Strip private emotion / energy grids automatically
      const safeGrids = (e.grids || []).filter((g) => !/情绪|精力|卡点/.test(g.prompt || "") && (g.content || "").trim());
      const body = safeGrids.map((g) => `## ${g.prompt}\n\n${g.content.trim()}`).join("\n\n") || "（请补充可公开分享的方法论要点）";
      openPublicEssayModal({
        title: e.title || `${e.entryDate} 思考笔记`,
        date: e.entryDate,
        category: e.templateType === "research" ? "科研随笔" : e.templateType === "reading" ? "读书笔记" : "方法沉淀",
        tags: e.tags || [],
        body
      });
    });

    $("insight-public-essay-btn")?.addEventListener("click", () => {
      const title = ($("insight-title-input")?.value || "").trim() || "个人方法原则";
      const content = ($("insight-content-input")?.value || "").trim();
      const date = $("insight-source-date-input")?.value || bridge()?.getTodayStr?.();
      const cat = $("insight-category-select")?.selectedOptions?.[0]?.textContent || "方法原则";
      const tags = ($("insight-tags-input")?.value || "").split(/[,，\s]+/).filter(Boolean);
      openPublicEssayModal({ title, date, category: cat, tags, body: content });
    });

    $("dossier-public-essay-btn")?.addEventListener("click", () => {
      const book = bridge()?.getCurrentDossierBook?.();
      if (!book) return;
      const bodyParts = [];
      if (book.author) bodyParts.push(`> 著者：${book.author}`);
      if (book.quote) bodyParts.push(`> 「${book.quote}」`);
      for (const n of book.notes || []) {
        const text = (n.grids || []).map((g) => g.content).filter(Boolean).join("\n\n").trim();
        if (text) bodyParts.push(`## ${n.title || n.entryDate}\n\n${text}`);
      }
      openPublicEssayModal({
        title: `《${book.bookTitle}》阅读笔记`,
        date: bridge()?.getTodayStr?.(),
        category: "读书随笔",
        tags: ["读书笔记", book.bookTitle],
        body: bodyParts.join("\n\n")
      });
    });

    $("public-essay-copy-btn")?.addEventListener("click", async () => {
      const text = $("public-essay-md")?.value || "";
      try {
        await navigator.clipboard.writeText(text);
        bridge()?.showToast?.("已复制脱敏公开随笔 Markdown ✦", 1800);
      } catch {
        bridge()?.showToast?.("复制失败，请手动全选复制", 1800);
      }
    });

    $("public-essay-download-btn")?.addEventListener("click", () => {
      const ta = $("public-essay-md");
      if (!ta) return;
      const blob = new Blob([ta.value], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = ta.dataset.filename || "public-essay.md";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
      bridge()?.showToast?.("已导出脱敏 Markdown 随笔文件 ✦", 1800);
    });
  }

  /* ============================================================================
     ORCHESTRATOR & LIFECYCLE
     ============================================================================ */
  let constellationCtrl = null;

  function initAll() {
    initBokehWindow();
    initNightDustMotes();
    initZenTypingMode();
    initStationeryTray();
    initFloatingInkDock();
    initBrassInboxClip();
    initPocketLeatherStrip();
    initIncenseAtelier();
    initHabitStampPhysics();
    initFlowAudioResonance();
    initDualStyleBook();
    initPublicEssayExporter();
    constellationCtrl = initConstellationGraph();

    document.addEventListener("click", (ev) => {
      const wrap = ev.target.closest?.(".security-emblem-wrap");
      document.querySelectorAll(".security-emblem-wrap.is-tip-open").forEach((el) => {
        if (el !== wrap) el.classList.remove("is-tip-open");
      });
      if (wrap) wrap.classList.toggle("is-tip-open");
    });

    // Update Library Index Card on metadata resolve or book dossier open
    window.addEventListener("study:metadata-resolved", (ev) => {
      renderLibraryIndexCard($("editor-library-card"), ev.detail);
    });
    const dossierModal = $("book-dossier-modal");
    if (dossierModal) {
      const obs = new MutationObserver(() => {
        if (!dossierModal.hidden) syncDossierLibraryCard();
      });
      obs.observe(dossierModal, { attributes: true, attributeFilter: ["hidden"] });
    }

    initAdaptiveLayoutEngine();
    syncAtelierVisibility(bridge()?.state?.activeView || "today");
    updateSolarAndLateNight();
    window.setInterval(updateSolarAndLateNight, 60 * 1000);
  }

  window.StudyAtelier = {
    playDoorTransition,
    withViewTransition,
    onIncenseUpdate: updateIncenseStickGeometry,
    playWaxSealAnimation,
    runPerlinBurn,
    fetchPublicMetadataFallback,
    updateAdaptiveLayout,
    onBootstrap() {
      renderBrassInboxClip();
      decorateHabitStamps();
      updateSolarAndLateNight();
      syncAtelierVisibility(bridge()?.state?.activeView || "today");
      updateAdaptiveLayout();
      const badge = $("vault-stars-count");
      if (badge) badge.textContent = String((bridge()?.state?.insights || []).length);
    },
    onViewChange(viewName) {
      syncAtelierVisibility(viewName);
      updateSolarAndLateNight();
      updateAdaptiveLayout();
      if (viewName === "vault" && bridge()?.state?.vaultTab === "constellation") {
        constellationCtrl?.refresh?.();
      }
    },
    onVaultTabChange(tab) {
      if (tab === "constellation") {
        window.requestAnimationFrame(() => constellationCtrl?.refresh?.());
      }
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
