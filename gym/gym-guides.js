/**
 * 栖光运动间 · 「教程」小红书风格双列瀑布流 + 沉浸式视频/图文笔记 (gym-guides.js)
 */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const CAT_LABELS = {
    all: "发现",
    posture: "体态",
    stretch: "拉伸",
    period: "经期",
    core: "核心",
    cardio: "有氧",
    article: "图文"
  };

  let guides = [];
  let loaded = false;
  let loading = false;
  let activeCat = "all";
  let currentGuide = null;
  let danmakuEnabled = true;
  let playbackRate = 1;
  let mirrored = false;
  let wakeLock = null;
  let shownNoteIds = new Set();
  let lastVideoTime = 0;
  let createKind = "video";
  let pendingVideoFile = null;
  let pendingCoverData = "";
  let pendingVideoDur = 0;
  let pendingArticleImages = []; // Array<{ dataUrl, thumbUrl }>
  let lightboxImages = [];
  let lightboxIndex = 0;
  let deleteConfirmId = "";
  let activeDrawer = ""; // "" | "settings" | "danmaku"
  const MAX_ARTICLE_IMAGES = 12;
  const GUIDES_SWR_KEY = "kr-guides-swr-v1";
  const warmedVideoIds = new Set();

  function KR() {
    return window.KineticRoom;
  }

  function esc(s) {
    return KR()?.escapeHtml ? KR().escapeHtml(s) : String(s ?? "");
  }

  function fmtSec(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function parseMmSs(str) {
    const clean = String(str || "").trim();
    if (/^\d+$/.test(clean)) return Math.max(0, Math.min(7200, Number(clean)));
    const m = clean.match(/^(\d{1,2}):(\d{1,2})$/);
    if (!m) return 0;
    return Math.max(0, Math.min(7200, Number(m[1]) * 60 + Number(m[2])));
  }

  function authorInfo(role) {
    const isHer = role === "her";
    const name = KR()?.roleName ? KR().roleName(role) : (isHer ? "娜娜" : "振国");
    const initial = (name || (isHer ? "娜" : "振")).slice(0, 1);
    return { isHer, name, initial };
  }

  function loadGuidesSwr() {
    try {
      const raw = localStorage.getItem(GUIDES_SWR_KEY);
      if (!raw) return false;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length) {
        guides = arr;
        updateGuideNavCount();
        renderGuidesGrid();
        return true;
      }
    } catch {}
    return false;
  }

  function saveGuidesSwr() {
    try {
      const compact = guides.slice(0, 40).map((g) => ({
        ...g,
        coverData: typeof g.coverData === "string" && g.coverData.length <= 55000 ? g.coverData : "",
        steps: Array.isArray(g.steps) ? g.steps.map((s) => ({ ...s, imageData: "" })) : []
      }));
      localStorage.setItem(GUIDES_SWR_KEY, JSON.stringify(compact));
    } catch {}
  }

  function prewarmVideoEdge(g) {
    if (!g || !g.streamUrl || g.kind === "article" || warmedVideoIds.has(g.id)) return;
    warmedVideoIds.add(g.id);
    fetch(g.streamUrl, { method: "HEAD", credentials: "include" }).catch(() => {});
  }

  async function fetchGuides(force = false) {
    if (!loaded && !guides.length) loadGuidesSwr();
    if (loading) return;
    if (loaded && !force) {
      renderGuidesGrid();
      return;
    }
    loading = true;
    try {
      const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
      const res = await KR().apiFetch(`${base}/guides`);
      if (res.ok && Array.isArray(res.data?.guides)) {
        guides = res.data.guides;
        loaded = true;
        saveGuidesSwr();
        updateGuideNavCount();
        renderGuidesGrid();
        const pinnedVid = guides.find((g) => g.isPinned && g.streamUrl);
        if (pinnedVid) prewarmVideoEdge(pinnedVid);
      }
    } finally {
      loading = false;
    }
  }

  function updateGuideNavCount() {
    const cntEl = $("kr-nav-guides-cnt");
    if (cntEl) cntEl.textContent = String(guides.length);
  }

  /* ==================== 1. XHS 2-COLUMN WATERFALL MASONRY RENDER ==================== */
  function renderGuidesGrid() {
    const grid = $("kr-guides-grid");
    if (!grid) return;

    const filtered = guides.filter((g) => {
      if (activeCat === "all") return true;
      if (activeCat === "period") return Boolean(g.isPeriodFriendly || g.category === "period");
      if (activeCat === "article") return g.kind === "article" || g.category === "article";
      return g.category === activeCat;
    });

    if (!filtered.length) {
      grid.innerHTML = `
        <div class="kr-guide-empty">
          <p style="margin:0 0 6px;font-size:1.35rem;">✦</p>
          <strong>${guides.length ? "这个分类下还没有笔记" : "还没有发布教程笔记"}</strong>
          <p style="margin:6px 0 0;font-size:0.78rem;">点右上角「+ 发布」，上传跟练视频或图文动作拆解</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered
      .map((g, idx) => {
        const isVid = g.kind !== "article";
        const au = authorInfo(g.authorRole);
        const stepImgs = Array.isArray(g.steps) ? g.steps.filter((s) => s?.imageData).map((s) => s.imageData) : [];
        const coverImg = g.coverData || stepImgs[0] || "";
        const multiCount = !isVid ? Math.max(stepImgs.length, g.coverData ? 1 : 0) : 0;
        // Staggered organic XHS aspect ratios for authentic waterfall rhythm
        const ratioClass = coverImg
          ? (isVid ? (idx % 3 === 0 ? "is-tall" : "is-wide") : "is-tall")
          : (idx % 2 === 0 ? "is-tall" : "is-square");
        const fallbackTheme = isVid
          ? "is-video"
          : (g.isPeriodFriendly || g.category === "period")
            ? "is-period"
            : g.category === "stretch"
              ? "is-stretch"
              : g.category === "core"
                ? "is-core"
                : "";
        const catShort = CAT_LABELS[g.category] || (isVid ? "跟练" : "图文");

        return `
          <article class="kr-xhs-card" data-guide-open="${esc(g.id)}">
            <div class="kr-xhs-cover ${ratioClass}">
              ${
                coverImg
                  ? `<img src="${coverImg}" alt="${esc(g.title)}" loading="lazy">`
                  : `<div class="kr-xhs-poster-fallback ${fallbackTheme}${g.isPinned ? " has-pin" : ""}">
                       <span class="kr-xhs-poster-kicker">${esc(catShort)} · ${isVid ? "VIDEO" : "NOTE"}</span>
                       <div class="kr-xhs-poster-title">${esc(g.title)}</div>
                       <span class="kr-xhs-poster-foot">${g.isPeriodFriendly ? "经期友好" : (g.durationSec > 0 ? `${Math.max(1, Math.round(g.durationSec / 60))} 分钟跟练` : "双人精选")}</span>
                     </div>`
              }
              ${g.isPinned ? `<span class="kr-xhs-pin-dot">置顶</span>` : ""}
              ${isVid ? `<span class="kr-xhs-play-dot" aria-hidden="true">▶</span>` : (multiCount > 1 ? `<span class="kr-xhs-multi-dot" aria-hidden="true">🖼 ${multiCount}</span>` : "")}
              ${isVid && g.durationSec > 0 ? `<span class="kr-xhs-dur">${fmtSec(g.durationSec)}</span>` : ""}
            </div>
            <div class="kr-xhs-card-body">
              <h3 class="kr-xhs-card-title">${esc(g.title)}</h3>
              <div class="kr-xhs-card-meta">
                <span class="kr-xhs-author-mini">
                  <span class="kr-xhs-mini-av${au.isHer ? " is-her" : ""}">${esc(au.initial)}</span>
                  <span>${esc(au.name)}</span>
                </span>
                <span class="kr-xhs-stat-mini" title="已跟练次数">
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
                  <span>${g.completedCount || 0}</span>
                </span>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-guide-open]").forEach((card) => {
      const g = guides.find((x) => x.id === card.dataset.guideOpen);
      if (g?.streamUrl) {
        card.addEventListener("pointerenter", () => prewarmVideoEdge(g), { once: true, passive: true });
        card.addEventListener("touchstart", () => prewarmVideoEdge(g), { once: true, passive: true });
      }
      card.addEventListener("click", () => {
        if (g) openGuidePlayer(g);
      });
    });
  }

  /* ==================== 2. WAKE LOCK & FLOATING DANMAKU ==================== */
  function releaseWakeLock() {
    if (wakeLock) {
      wakeLock.release().catch(() => {});
      wakeLock = null;
    }
  }

  async function toggleWakeLock() {
    if (wakeLock) {
      releaseWakeLock();
      KR()?.showToast?.("已关闭屏幕常亮", 1600);
      if (activeDrawer === "settings") renderDrawer();
      return;
    }
    if (!("wakeLock" in navigator)) {
      KR()?.showToast?.("当前浏览器暂不支持自动常亮", 2200);
      return;
    }
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      KR()?.showToast?.("☀️ 已开启屏幕常亮，跟练不息屏", 2000);
      wakeLock.addEventListener("release", () => {
        wakeLock = null;
        if (activeDrawer === "settings") renderDrawer();
      });
      if (activeDrawer === "settings") renderDrawer();
    } catch {
      KR()?.showToast?.("未能开启常亮，请保持页面在前台", 2200);
    }
  }

  function pushDanmakuBubble(note) {
    const layer = $("kr-danmaku-layer");
    if (!layer || !danmakuEnabled) return;
    const author = KR()?.roleName ? KR().roleName(note.authorRole) : (note.authorRole === "her" ? "娜娜" : "振国");
    const pill = document.createElement("div");
    pill.className = "kr-danmaku-pill";
    pill.innerHTML = `${esc(note.emoji || "💛")} <strong>${esc(author)}：</strong>${esc(note.text)}`;
    layer.appendChild(pill);
    setTimeout(() => {
      pill.style.transition = "opacity 0.4s ease, transform 0.4s ease";
      pill.style.opacity = "0";
      pill.style.transform = "translateY(-8px)";
      setTimeout(() => pill.remove(), 440);
    }, 5000);
  }

  /* ==================== 3. VIDEO BIND / REPLACE HELPER ==================== */
  async function handleBindOrReplaceVideo(file) {
    if (!file || !currentGuide) return;
    closeDrawer();
    const prog = $("kr-guide-bind-progress");
    if (prog) prog.textContent = `正在提取封面并上传 ${file.name} (${(file.size / 1024 / 1024).toFixed(1)} MB)…`;
    try {
      const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
      const meta = await captureVideoMeta(file).catch(() => ({ durationSec: 0, coverData: "" }));
      if (meta.coverData || meta.durationSec > 0) {
        await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}`, {
          method: "PUT",
          body: JSON.stringify({
            ...(meta.coverData ? { coverData: meta.coverData } : {}),
            ...(meta.durationSec > 0 ? { durationSec: meta.durationSec } : {})
          })
        }).catch(() => {});
      }
      const upRes = await fetch(
        `${base}/guides/${encodeURIComponent(currentGuide.id)}/upload-video?fileName=${encodeURIComponent(file.name)}`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": file.type || "video/mp4" },
          body: file
        }
      );
      const upData = await upRes.json().catch(() => null);
      if (upRes.ok && upData?.ok && upData.guide) {
        const idx = guides.findIndex((x) => x.id === currentGuide.id);
        if (idx !== -1) guides[idx] = upData.guide;
        currentGuide = upData.guide;
        saveGuidesSwr();
        renderGuidesGrid();
        openGuidePlayer(currentGuide);
        KR()?.showToast?.("🎬 视频已更新，点开即可秒播跟练！", 2800);
      } else {
        if (prog) prog.textContent = upData?.error || "上传失败，请重试";
      }
    } catch {
      if (prog) prog.textContent = "网络波动导致上传中断，请重试";
    }
  }

  /* ==================== 4. FOLDED BOTTOM DRAWERS (SETTINGS / DANMAKU) ==================== */
  function openDrawer(kind) {
    activeDrawer = kind;
    deleteConfirmId = "";
    renderDrawer();
  }

  function closeDrawer() {
    activeDrawer = "";
    deleteConfirmId = "";
    const bd = $("kr-xhs-drawer-backdrop");
    const dr = $("kr-xhs-drawer");
    if (bd) bd.hidden = true;
    if (dr) {
      dr.hidden = true;
      dr.innerHTML = "";
    }
  }

  function renderDrawer() {
    const bd = $("kr-xhs-drawer-backdrop");
    const dr = $("kr-xhs-drawer");
    if (!bd || !dr || !currentGuide || !activeDrawer) return;
    bd.hidden = false;
    dr.hidden = false;

    const isVid = currentGuide.kind !== "article";
    const videoEl = $("kr-guide-video-el");

    if (activeDrawer === "settings") {
      dr.innerHTML = `
        <div class="kr-xhs-drawer-head">
          <strong>播放与更多设置</strong>
          <button type="button" class="kr-xhs-icon-btn" id="kr-xhs-drawer-close" aria-label="收起">×</button>
        </div>
        ${
          isVid
            ? `<div class="kr-xhs-setting-group">
                 <span class="kr-xhs-setting-label">播放倍速</span>
                 <div class="kr-xhs-chip-row">
                   ${[0.75, 1, 1.25, 1.5]
                     .map((r) => `<button type="button" class="kr-guide-ctrl-btn${playbackRate === r ? " is-active" : ""}" data-vid-rate="${r}">${r === 1 ? "1.0× 原速" : `${r}×`}</button>`)
                     .join("")}
                 </div>
               </div>
               <div class="kr-xhs-setting-group">
                 <span class="kr-xhs-setting-label">跟练体验</span>
                 <div class="kr-xhs-chip-row">
                   <button type="button" class="kr-guide-ctrl-btn${danmakuEnabled ? " is-active" : ""}" id="kr-guide-dm-toggle">💬 心动弹幕：${danmakuEnabled ? "开" : "关"}</button>
                   <button type="button" class="kr-guide-ctrl-btn${mirrored ? " is-active" : ""}" id="kr-guide-mirror-btn">🪞 镜面翻转</button>
                   <button type="button" class="kr-guide-ctrl-btn${wakeLock ? " is-active" : ""}" id="kr-guide-wakelock-btn">☀️ 屏幕常亮</button>
                 </div>
               </div>`
            : ""
        }
        <div class="kr-xhs-setting-group">
          <span class="kr-xhs-setting-label">笔记管理</span>
          <div class="kr-xhs-chip-row">
            ${
              isVid
                ? `<label class="kr-guide-ctrl-btn" style="cursor:pointer;">
                     <span>🔄 ${currentGuide.streamUrl ? "替换视频" : "上传视频"}</span>
                     <input id="kr-guide-replace-video-in" type="file" accept="video/mp4,video/quicktime,video/webm" hidden>
                   </label>`
                : `<label class="kr-guide-ctrl-btn" style="cursor:pointer;">
                     <span>🖼 追加正文图片</span>
                     <input id="kr-guide-append-imgs-in" type="file" accept="image/*" multiple hidden>
                   </label>`
            }
            <button type="button" class="kr-guide-ctrl-btn is-danger" id="kr-guide-del-btn">🗑 删除这条笔记</button>
          </div>
        </div>
      `;

      dr.querySelector("#kr-xhs-drawer-close")?.addEventListener("click", closeDrawer);
      dr.querySelectorAll("[data-vid-rate]").forEach((btn) => {
        btn.addEventListener("click", () => {
          playbackRate = Number(btn.dataset.vidRate) || 1;
          if (videoEl) videoEl.playbackRate = playbackRate;
          renderDrawer();
          KR()?.showToast?.(`播放倍速已切为 ${playbackRate}×`, 1400);
        });
      });
      dr.querySelector("#kr-guide-dm-toggle")?.addEventListener("click", () => {
        danmakuEnabled = !danmakuEnabled;
        if (!danmakuEnabled && $("kr-danmaku-layer")) $("kr-danmaku-layer").innerHTML = "";
        renderDrawer();
      });
      dr.querySelector("#kr-guide-mirror-btn")?.addEventListener("click", () => {
        mirrored = !mirrored;
        if (videoEl) videoEl.classList.toggle("is-mirrored", mirrored);
        renderDrawer();
      });
      dr.querySelector("#kr-guide-wakelock-btn")?.addEventListener("click", toggleWakeLock);
      dr.querySelector("#kr-guide-replace-video-in")?.addEventListener("change", (ev) => {
        const f = ev.target?.files?.[0];
        if (f) handleBindOrReplaceVideo(f);
      });
      dr.querySelector("#kr-guide-append-imgs-in")?.addEventListener("change", async (ev) => {
        const files = Array.from(ev.target?.files || []);
        if (!files.length || !currentGuide) return;
        closeDrawer();
        const existingSteps = Array.isArray(currentGuide.steps) ? currentGuide.steps : [];
        const room = Math.max(0, MAX_ARTICLE_IMAGES - existingSteps.length);
        if (room <= 0) {
          KR()?.showToast?.(`每篇图文最多支持 ${MAX_ARTICLE_IMAGES} 张图片`, 2200);
          return;
        }
        const prog = $("kr-guide-bind-progress");
        if (prog) prog.textContent = `正在压缩并追加 ${Math.min(files.length, room)} 张高清图片…`;
        const totalPlanned = Math.min(MAX_ARTICLE_IMAGES, existingSteps.length + files.length);
        const perImgBudget = Math.floor(1_500_000 / Math.max(1, totalPlanned));
        const newSteps = [];
        for (const f of files.slice(0, room)) {
          const item = await compressArticleImage(f, perImgBudget);
          if (item?.dataUrl) newSteps.push({ title: "", desc: "", tip: "", imageData: item.dataUrl });
        }
        if (!newSteps.length) {
          if (prog) prog.textContent = "";
          KR()?.showToast?.("未能读取所选图片，请重试", 2200);
          return;
        }
        const mergedSteps = [...existingSteps, ...newSteps].slice(0, MAX_ARTICLE_IMAGES);
        const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
        const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}`, {
          method: "PUT",
          body: JSON.stringify({
            steps: mergedSteps,
            ...(!currentGuide.coverData && newSteps[0] ? { coverData: (await compressArticleImage(files[0], 45_000, 480))?.dataUrl || "" } : {})
          })
        });
        if (res.ok && res.data?.guide) {
          const idx = guides.findIndex((x) => x.id === currentGuide.id);
          if (idx !== -1) guides[idx] = res.data.guide;
          currentGuide = res.data.guide;
          saveGuidesSwr();
          renderGuidesGrid();
          openGuidePlayer(currentGuide);
          KR()?.showToast?.(`🖼 已追加 ${newSteps.length} 张图片，共 ${mergedSteps.length} 张`, 2400);
        } else {
          if (prog) prog.textContent = res?.data?.error || "追加图片失败，可减少单次张数重试";
        }
      });
      dr.querySelector("#kr-guide-del-btn")?.addEventListener("click", async (ev) => {
        const btn = ev.currentTarget;
        if (deleteConfirmId !== currentGuide.id) {
          deleteConfirmId = currentGuide.id;
          btn.textContent = "再点一次确认删除";
          return;
        }
        const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
        const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}`, { method: "DELETE" });
        if (res.ok) {
          guides = guides.filter((x) => x.id !== currentGuide.id);
          saveGuidesSwr();
          updateGuideNavCount();
          renderGuidesGrid();
          closeGuidePlayer();
          KR()?.showToast?.("已删除这条教程笔记", 2000);
        }
      });
      return;
    }

    if (activeDrawer === "danmaku") {
      const notes = Array.isArray(currentGuide.notes) ? currentGuide.notes : [];
      const curSec = videoEl ? Math.round(videoEl.currentTime || 0) : 0;
      dr.innerHTML = `
        <div class="kr-xhs-drawer-head">
          <strong>${isVid ? "💌 心动弹幕" : "💬 伴侣批注"}（${notes.length}）</strong>
          <button type="button" class="kr-xhs-icon-btn" id="kr-xhs-drawer-close" aria-label="收起">×</button>
        </div>
        <form id="kr-guide-note-form" class="kr-guide-danmaku-form">
          ${isVid ? `<input id="kr-guide-note-time" class="kr-guide-danmaku-time" type="text" value="${fmtSec(curSec)}" title="触发秒数">` : ""}
          <input id="kr-guide-note-text" type="text" maxlength="100" placeholder="${isVid ? "写一句播放到这秒浮现的鼓励…" : "写下给 TA 的暖心批注…"}">
          <button type="submit" class="kr-btn-primary" style="padding:8px 14px;font-size:0.8rem;border-radius:999px;">发送</button>
        </form>
        <div class="kr-guide-note-list" id="kr-guide-note-list">
          ${
            notes.length
              ? notes
                  .map((n) => {
                    const who = KR()?.roleName ? KR().roleName(n.authorRole) : (n.authorRole === "her" ? "娜娜" : "振国");
                    return `
                      <div class="kr-guide-note-item">
                        <div class="kr-guide-note-main" data-jump-sec="${n.timeSec}">
                          ${isVid ? `<span class="kr-guide-note-ts">${fmtSec(n.timeSec)}</span>` : ""}
                          <span class="kr-guide-note-txt">${esc(n.emoji || "💛")} <strong>${esc(who)}：</strong>${esc(n.text)}</span>
                        </div>
                        <button type="button" class="kr-guide-note-del" data-del-note="${esc(n.id)}" title="删除">✕</button>
                      </div>
                    `;
                  })
                  .join("")
              : `<div style="font-size:0.8rem;color:var(--kr-muted);text-align:center;padding:18px 0;">还没有留言，写下第一句温柔鼓励吧 💛</div>`
          }
        </div>
      `;

      dr.querySelector("#kr-xhs-drawer-close")?.addEventListener("click", closeDrawer);
      dr.querySelector("#kr-guide-note-text")?.focus();

      dr.querySelector("#kr-guide-note-form")?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const txtEl = dr.querySelector("#kr-guide-note-text");
        const timeEl = dr.querySelector("#kr-guide-note-time");
        const text = (txtEl?.value || "").trim();
        if (!text || !currentGuide) return;
        const timeSec = isVid ? parseMmSs(timeEl?.value || "0") : 0;
        const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
        const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}/notes`, {
          method: "POST",
          body: JSON.stringify({ timeSec, emoji: KR()?.myRole?.() === "her" ? "🌸" : "💛", text })
        });
        if (res.ok && Array.isArray(res.data?.notes)) {
          currentGuide.notes = res.data.notes;
          saveGuidesSwr();
          renderBottomBar();
          renderDrawer();
          KR()?.showToast?.(isVid ? `💌 弹幕已定格在 ${fmtSec(timeSec)}` : "💌 批注已保存", 2000);
        } else {
          KR()?.showToast?.(res?.data?.error || "发送失败", 2200);
        }
      });

      dr.querySelectorAll("[data-jump-sec]").forEach((row) => {
        row.addEventListener("click", () => {
          const v = $("kr-guide-video-el");
          if (v) {
            v.currentTime = Number(row.dataset.jumpSec) || 0;
            v.play().catch(() => {});
            shownNoteIds.clear();
            closeDrawer();
          }
        });
      });

      dr.querySelectorAll("[data-del-note]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const nid = btn.dataset.delNote;
          if (!nid || !currentGuide) return;
          const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
          const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}/notes/${encodeURIComponent(nid)}`, { method: "DELETE" });
          if (res.ok && Array.isArray(res.data?.notes)) {
            currentGuide.notes = res.data.notes;
            saveGuidesSwr();
            renderBottomBar();
            renderDrawer();
            KR()?.showToast?.("已删除", 1400);
          }
        });
      });
    }
  }

  /* ==================== 5. XHS STICKY BOTTOM ACTION BAR ==================== */
  function renderBottomBar() {
    const bar = $("kr-gp-bottom-bar");
    if (!bar || !currentGuide) return;
    const isVid = currentGuide.kind !== "article";
    const noteCnt = Array.isArray(currentGuide.notes) ? currentGuide.notes.length : 0;

    bar.innerHTML = `
      <button type="button" class="kr-xhs-say-pill" id="kr-xhs-say-btn">
        ${isVid ? "说点什么，发条心动弹幕…" : "说点什么，给 TA 留句批注…"}
      </button>
      <button type="button" class="kr-xhs-act-btn is-primary" id="kr-guide-complete-btn" title="练完一键打卡记入今日运动">
        <span>✦ 打卡</span>
        <span>${currentGuide.completedCount || 0}</span>
      </button>
      <button type="button" class="kr-xhs-act-btn" id="kr-xhs-dm-open-btn" title="查看全部弹幕与留言">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
        <span>${noteCnt}</span>
      </button>
    `;

    bar.querySelector("#kr-xhs-say-btn")?.addEventListener("click", () => openDrawer("danmaku"));
    bar.querySelector("#kr-xhs-dm-open-btn")?.addEventListener("click", () => openDrawer("danmaku"));
    bar.querySelector("#kr-guide-complete-btn")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      if (!currentGuide) return;
      btn.disabled = true;
      try {
        const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
        const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}/complete`, { method: "POST" });
        if (res.ok) {
          if (res.data?.guide) {
            const idx = guides.findIndex((x) => x.id === currentGuide.id);
            if (idx !== -1) guides[idx] = res.data.guide;
            currentGuide = res.data.guide;
          }
          if (res.data?.workout && KR()?.getState) {
            const st = KR().getState();
            if (Array.isArray(st.workouts)) st.workouts.unshift(res.data.workout);
            KR()?.recomputeClientSummary?.();
            KR()?.markTabsDirty?.("today", "logs");
          }
          saveGuidesSwr();
          renderGuidesGrid();
          renderBottomBar();
          KR()?.spawnKineticConfetti?.();
          KR()?.showToast?.(`🎉 太棒了！已完成「${currentGuide.title}」并记入今日打卡`, 3000);
        } else {
          KR()?.showToast?.(res?.data?.error || "打卡失败，请重试", 2200);
        }
      } finally {
        btn.disabled = false;
      }
    });
  }

  /* ==================== 6. IMMERSIVE XHS NOTE DETAIL VIEW ==================== */
  function openGuidePlayer(guide) {
    currentGuide = guide;
    shownNoteIds = new Set();
    lastVideoTime = 0;
    mirrored = false;
    playbackRate = 1;
    deleteConfirmId = "";
    closeDrawer();

    const bodyEl = $("kr-gp-body");
    if (!bodyEl) return;

    const au = authorInfo(guide.authorRole);
    const avEl = $("kr-gp-avatar");
    if (avEl) {
      avEl.textContent = au.initial;
      avEl.classList.toggle("is-her", au.isHer);
    }
    if ($("kr-gp-author")) $("kr-gp-author").textContent = au.name;
    if ($("kr-gp-cat-tag")) $("kr-gp-cat-tag").textContent = CAT_LABELS[guide.category] || "教程";
    if ($("kr-gp-title")) $("kr-gp-title").textContent = guide.title;

    const isVid = guide.kind !== "article";
    const chapters = Array.isArray(guide.chapters) ? guide.chapters : [];
    const steps = Array.isArray(guide.steps) ? guide.steps : [];
    const tags = Array.isArray(guide.tags) ? guide.tags : [];

    // Collect crisp HD images for swipeable XHS graphic note carousel (prefer HD step images over 480px cover thumb)
    const slideImgs = [];
    if (!isVid) {
      steps.forEach((st) => {
        if (st?.imageData && !slideImgs.includes(st.imageData)) slideImgs.push(st.imageData);
      });
      if (!slideImgs.length && guide.coverData) {
        slideImgs.push(guide.coverData);
      }
    }

    const mediaHtml = isVid
      ? (guide.streamUrl
          ? `<div class="kr-guide-video-stage">
               <video id="kr-guide-video-el" src="${esc(guide.streamUrl)}" playsinline webkit-playsinline x-webkit-airplay="allow" controls preload="metadata" ${guide.coverData ? `poster="${guide.coverData}"` : ""}></video>
               <div class="kr-danmaku-layer" id="kr-danmaku-layer"></div>
             </div>`
          : `<div class="kr-guide-empty" style="margin:14px;padding:28px 16px;">
               <p style="margin:0 0 8px;font-size:1.5rem;">🎬</p>
               <strong>还没有绑定视频文件</strong>
               <p style="margin:6px 0 14px;font-size:0.78rem;">选择本地 MP4 视频上传至私密云盘，点开即可秒播</p>
               <label class="kr-btn-primary" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;border-radius:999px;">
                 <span>📤 选择并上传视频</span>
                 <input id="kr-guide-bind-video-in" type="file" accept="video/mp4,video/quicktime,video/webm" hidden>
               </label>
             </div>`)
      : (slideImgs.length
          ? `<div class="kr-xhs-carousel-wrap">
               <div class="kr-xhs-carousel" id="kr-xhs-carousel">
                 ${slideImgs
                   .map(
                     (src, i) => `
                   <div class="kr-xhs-slide" data-lb-idx="${i}">
                     <img src="${src}" alt="${esc(guide.title)} 图 ${i + 1}">
                     <span class="kr-xhs-slide-hint">点图全屏放大</span>
                   </div>`
                   )
                   .join("")}
               </div>
               ${slideImgs.length > 1 ? `<span class="kr-xhs-slide-count" id="kr-xhs-slide-count">1/${slideImgs.length}</span>` : ""}
             </div>
             ${
               slideImgs.length > 1
                 ? `<div class="kr-xhs-dots" id="kr-xhs-dots">
                      ${slideImgs.map((_, i) => `<span class="kr-xhs-dot${i === 0 ? " is-active" : ""}"></span>`).join("")}
                    </div>`
                 : ""
             }`
          : "");

    const chaptersHtml = isVid && chapters.length
      ? `<div class="kr-guide-chapters">
           ${chapters.map((c) => `<button type="button" class="kr-guide-chap-btn" data-chap-sec="${c.timeSec}"><em>${fmtSec(c.timeSec)}</em>${esc(c.label)}</button>`).join("")}
         </div>`
      : "";

    const textSteps = steps.filter((st) => st && (st.title || st.desc || st.tip));
    const stepsHtml = !isVid && textSteps.length
      ? `<div class="kr-guide-steps-list">
           ${textSteps
             .map(
               (st, idx) => `
                 <div class="kr-guide-step-card">
                   <strong>${idx + 1}. ${esc(st.title || "动作要点")}</strong>
                   ${st.desc ? `<p style="margin:0;font-size:0.86rem;line-height:1.62;color:var(--kr-text-soft);">${esc(st.desc)}</p>` : ""}
                   ${st.tip ? `<small style="color:var(--kr-amber);">💡 ${esc(st.tip)}</small>` : ""}
                 </div>`
             )
             .join("")}
         </div>`
      : "";

    const tagPills = [
      ...(guide.isPeriodFriendly ? ["经期友好"] : []),
      ...(CAT_LABELS[guide.category] ? [CAT_LABELS[guide.category]] : []),
      ...tags
    ].filter((v, i, a) => v && a.indexOf(v) === i);

    bodyEl.innerHTML = `
      ${mediaHtml}
      <div id="kr-guide-bind-progress" class="kr-guide-upload-progress"></div>
      ${chaptersHtml}
      <article class="kr-xhs-article">
        <h2 class="kr-xhs-note-title">${esc(guide.title)}</h2>
        ${guide.subtitle ? `<p class="kr-xhs-note-sub">${esc(guide.subtitle)}</p>` : ""}
        ${!isVid && guide.articleBody ? `<p class="kr-xhs-note-sub">${esc(guide.articleBody)}</p>` : ""}
        ${stepsHtml}
        ${tagPills.length ? `<div class="kr-xhs-tags">${tagPills.map((t) => `<span class="kr-xhs-tag">#${esc(t)}</span>`).join("")}</div>` : ""}
        <div class="kr-xhs-note-meta">
          <span>${isVid ? "视频跟练" : "图文笔记"}</span>
          ${guide.durationSec > 0 ? `<span>· 约 ${Math.max(1, Math.round(guide.durationSec / 60))} 分钟</span>` : ""}
          <span>· 已跟练 ${guide.completedCount || 0} 次</span>
        </div>
      </article>
    `;

    renderBottomBar();

    // Direct video bind (when course has no video yet)
    bodyEl.querySelector("#kr-guide-bind-video-in")?.addEventListener("change", (ev) => {
      const f = ev.target?.files?.[0];
      if (f) handleBindOrReplaceVideo(f);
    });

    // Swipe carousel indicator sync
    const car = bodyEl.querySelector("#kr-xhs-carousel");
    if (car && slideImgs.length > 1) {
      car.addEventListener("scroll", () => {
        const idx = Math.round(car.scrollLeft / Math.max(1, car.clientWidth));
        const cnt = bodyEl.querySelector("#kr-xhs-slide-count");
        if (cnt) cnt.textContent = `${Math.min(slideImgs.length, idx + 1)}/${slideImgs.length}`;
        bodyEl.querySelectorAll("#kr-xhs-dots .kr-xhs-dot").forEach((d, i) => d.classList.toggle("is-active", i === idx));
      }, { passive: true });
    }

    // Tap any graphic slide to inspect fullscreen HD lightbox
    bodyEl.querySelectorAll(".kr-xhs-slide[data-lb-idx]").forEach((slide) => {
      slide.addEventListener("click", () => {
        openImageLightbox(slideImgs, Number(slide.dataset.lbIdx) || 0);
      });
    });

    // Video events: danmaku auto-trigger & iOS codec error hint
    const videoEl = $("kr-guide-video-el");
    if (videoEl) {
      videoEl.addEventListener("error", () => {
        const prog = $("kr-guide-bind-progress");
        if (prog) {
          prog.textContent = "⚠️ 该视频编码可能不被手机支持，请点右上角「···」→「🔄 替换视频」上传 H.264 通用版 MP4。";
        }
      });
      videoEl.addEventListener("timeupdate", () => {
        const t = videoEl.currentTime || 0;
        if (t < lastVideoTime - 2) shownNoteIds.clear();
        lastVideoTime = t;
        if (!danmakuEnabled || !currentGuide?.notes?.length) return;
        for (const n of currentGuide.notes) {
          if (!shownNoteIds.has(n.id) && t >= n.timeSec && t <= n.timeSec + 2.2) {
            shownNoteIds.add(n.id);
            pushDanmakuBubble(n);
          }
        }
      });
    }

    // Chapter jump
    bodyEl.querySelectorAll("[data-chap-sec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (videoEl) {
          videoEl.currentTime = Number(btn.dataset.chapSec) || 0;
          videoEl.play().catch(() => {});
          shownNoteIds.clear();
        }
      });
    });

    KR()?.openModal?.("kr-guide-player-modal");
  }

  function closeGuidePlayer() {
    closeDrawer();
    const v = $("kr-guide-video-el");
    if (v) {
      try { v.pause(); } catch {}
    }
    releaseWakeLock();
    KR()?.closeModal?.("kr-guide-player-modal");
  }

  /* ==================== 7. FULLSCREEN LIGHTBOX & MULTI-IMAGE UPLOAD HELPERS ==================== */
  function openImageLightbox(images, startIdx = 0) {
    if (!Array.isArray(images) || !images.length) return;
    lightboxImages = images;
    lightboxIndex = Math.max(0, Math.min(images.length - 1, Number(startIdx) || 0));
    syncImageLightbox();
    const lb = $("kr-xhs-lightbox");
    if (lb) lb.hidden = false;
  }

  function closeImageLightbox() {
    const lb = $("kr-xhs-lightbox");
    if (lb) lb.hidden = true;
  }

  function syncImageLightbox() {
    const img = $("kr-xhs-lb-img");
    const cnt = $("kr-xhs-lb-count");
    const prev = $("kr-xhs-lb-prev");
    const next = $("kr-xhs-lb-next");
    if (img) img.src = lightboxImages[lightboxIndex] || "";
    if (cnt) cnt.textContent = `${lightboxIndex + 1} / ${lightboxImages.length}`;
    if (prev) prev.hidden = lightboxImages.length <= 1;
    if (next) next.hidden = lightboxImages.length <= 1;
  }

  function captureVideoMeta(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.preload = "metadata";
      v.onloadeddata = () => {
        const dur = Math.round(v.duration || 0);
        v.currentTime = Math.min(2, Math.max(0.2, dur * 0.08));
      };
      v.onseeked = () => {
        let cover = "";
        try {
          const c = document.createElement("canvas");
          const w = 480;
          const h = Math.max(240, Math.round((v.videoHeight / (v.videoWidth || 1)) * w));
          c.width = w;
          c.height = h;
          c.getContext("2d").drawImage(v, 0, 0, w, h);
          cover = c.toDataURL("image/jpeg", 0.72);
        } catch {}
        URL.revokeObjectURL(url);
        resolve({ durationSec: Math.round(v.duration || 0), coverData: cover });
      };
      v.onerror = () => {
        URL.revokeObjectURL(url);
        resolve({ durationSec: 0, coverData: "" });
      };
      v.src = url;
    });
  }

  function compressArticleImage(file, maxChars = 220_000, maxWidth = 1080) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        let dataUrl = "";
        let thumbUrl = "";
        try {
          const nw = img.naturalWidth || maxWidth;
          const nh = img.naturalHeight || maxWidth;
          // Lightweight 480px cover thumbnail for fast waterfall feed & SWR
          const tc = document.createElement("canvas");
          const tScale = Math.min(1, 480 / nw);
          tc.width = Math.max(120, Math.round(nw * tScale));
          tc.height = Math.max(120, Math.round(nh * tScale));
          tc.getContext("2d").drawImage(img, 0, 0, tc.width, tc.height);
          thumbUrl = tc.toDataURL("image/jpeg", 0.72);

          // Adaptive HD compression keeping text infographics crisp while staying under Worker budget
          const c = document.createElement("canvas");
          const attempts = [
            { w: maxWidth, q: 0.82 },
            { w: Math.min(maxWidth, 960), q: 0.74 },
            { w: Math.min(maxWidth, 820), q: 0.66 },
            { w: Math.min(maxWidth, 680), q: 0.58 }
          ];
          for (const a of attempts) {
            const sc = Math.min(1, a.w / nw);
            c.width = Math.max(120, Math.round(nw * sc));
            c.height = Math.max(120, Math.round(nh * sc));
            c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
            const cand = c.toDataURL("image/jpeg", a.q);
            dataUrl = cand;
            if (cand.length <= maxChars) break;
          }
        } catch {}
        URL.revokeObjectURL(url);
        resolve({ dataUrl, thumbUrl });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve({ dataUrl: "", thumbUrl: "" });
      };
      img.src = url;
    });
  }

  function renderArticleUploadGrid() {
    const grid = $("kr-gc-images-grid");
    const cntEl = $("kr-gc-img-count");
    if (cntEl) cntEl.textContent = `${pendingArticleImages.length} / ${MAX_ARTICLE_IMAGES}`;
    if (!grid) return;

    const tiles = pendingArticleImages
      .map(
        (item, idx) => `
          <div class="kr-xhs-up-tile">
            <img src="${item.thumbUrl || item.dataUrl}" alt="图 ${idx + 1}">
            ${idx === 0 ? `<span class="kr-xhs-up-cover-tag">封面</span>` : `<button type="button" class="kr-xhs-up-move" data-up-cover="${idx}">设封面</button>`}
            <button type="button" class="kr-xhs-up-del" data-up-del="${idx}" aria-label="移除图片">×</button>
          </div>`
      )
      .join("");

    const addBtn = pendingArticleImages.length < MAX_ARTICLE_IMAGES
      ? `<button type="button" class="kr-xhs-up-add" id="kr-gc-add-img-btn">
           <span>+</span>
           <span>${pendingArticleImages.length ? "继续加图" : "选择图片"}</span>
         </button>`
      : "";

    grid.innerHTML = tiles + addBtn;

    grid.querySelector("#kr-gc-add-img-btn")?.addEventListener("click", () => {
      $("kr-gc-images-file")?.click();
    });
    grid.querySelectorAll("[data-up-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.upDel);
        if (Number.isInteger(i) && i >= 0) {
          pendingArticleImages.splice(i, 1);
          renderArticleUploadGrid();
        }
      });
    });
    grid.querySelectorAll("[data-up-cover]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.upCover);
        if (Number.isInteger(i) && i > 0 && i < pendingArticleImages.length) {
          const [picked] = pendingArticleImages.splice(i, 1);
          pendingArticleImages.unshift(picked);
          renderArticleUploadGrid();
        }
      });
    });
  }

  function openCreateGuideModal() {
    createKind = "video";
    pendingVideoFile = null;
    pendingCoverData = "";
    pendingVideoDur = 0;
    pendingArticleImages = [];
    syncCreateFormMode();
    renderArticleUploadGrid();
    const form = $("kr-guide-create-form");
    if (form) form.reset();
    const prog = $("kr-gc-progress");
    if (prog) prog.textContent = "";
    KR()?.openModal?.("kr-guide-create-modal");
  }

  function syncCreateFormMode() {
    document.querySelectorAll("#kr-gc-kind-seg [data-gc-kind]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.gcKind === createKind);
    });
    const vidBox = $("kr-gc-video-fields");
    const artBox = $("kr-gc-article-fields");
    if (vidBox) vidBox.hidden = createKind !== "video";
    if (artBox) artBox.hidden = createKind !== "article";
  }

  function bindGuideEvents() {
    if (document.body.dataset.krGuidesBound) return;
    document.body.dataset.krGuidesBound = "1";

    document.querySelectorAll("#kr-guides-cats [data-guide-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCat = btn.dataset.guideCat || "all";
        document.querySelectorAll("#kr-guides-cats [data-guide-cat]").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderGuidesGrid();
      });
    });

    $("kr-guides-new-btn")?.addEventListener("click", openCreateGuideModal);
    $("kr-gp-more-btn")?.addEventListener("click", () => {
      if (activeDrawer === "settings") closeDrawer();
      else openDrawer("settings");
    });
    $("kr-xhs-drawer-backdrop")?.addEventListener("click", closeDrawer);

    document.querySelectorAll("#kr-gc-kind-seg [data-gc-kind]").forEach((btn) => {
      btn.addEventListener("click", () => {
        createKind = btn.dataset.gcKind === "article" ? "article" : "video";
        syncCreateFormMode();
      });
    });

    $("kr-gc-video-file")?.addEventListener("change", async (ev) => {
      const f = ev.target?.files?.[0];
      if (!f) return;
      pendingVideoFile = f;
      const prog = $("kr-gc-progress");
      if (prog) prog.textContent = `已选视频：${f.name} (${(f.size / 1024 / 1024).toFixed(1)} MB)，正在提取封面…`;
      const meta = await captureVideoMeta(f);
      pendingVideoDur = meta.durationSec;
      pendingCoverData = meta.coverData;
      if (prog) prog.textContent = `✓ 已就绪：${f.name} · 时长 ${fmtSec(pendingVideoDur)}`;
      const titleIn = $("kr-gc-title");
      if (titleIn && !titleIn.value.trim()) {
        titleIn.value = f.name.replace(/\.[^.]+$/, "").slice(0, 60);
      }
    });

    $("kr-gc-images-file")?.addEventListener("change", async (ev) => {
      const files = Array.from(ev.target?.files || []);
      ev.target.value = "";
      if (!files.length) return;
      const room = Math.max(0, MAX_ARTICLE_IMAGES - pendingArticleImages.length);
      if (room <= 0) {
        KR()?.showToast?.(`最多上传 ${MAX_ARTICLE_IMAGES} 张图片`, 2000);
        return;
      }
      const chosen = files.slice(0, room);
      const totalPlanned = pendingArticleImages.length + chosen.length;
      const perImgBudget = Math.min(230_000, Math.floor(1_550_000 / Math.max(1, totalPlanned)));
      const prog = $("kr-gc-progress");
      if (prog) prog.textContent = `正在高清压缩 ${chosen.length} 张图片…`;
      for (const f of chosen) {
        const item = await compressArticleImage(f, perImgBudget);
        if (item.dataUrl) pendingArticleImages.push(item);
      }
      renderArticleUploadGrid();
      if (prog) prog.textContent = `✓ 已添加 ${pendingArticleImages.length} 张图文配图（第 1 张将作为封面）`;
    });

    // Fullscreen Lightbox controls
    $("kr-xhs-lb-close")?.addEventListener("click", closeImageLightbox);
    $("kr-xhs-lb-stage")?.addEventListener("click", (ev) => {
      if (ev.target === $("kr-xhs-lb-stage")) closeImageLightbox();
    });
    $("kr-xhs-lb-prev")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (lightboxImages.length <= 1) return;
      lightboxIndex = (lightboxIndex - 1 + lightboxImages.length) % lightboxImages.length;
      syncImageLightbox();
    });
    $("kr-xhs-lb-next")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (lightboxImages.length <= 1) return;
      lightboxIndex = (lightboxIndex + 1) % lightboxImages.length;
      syncImageLightbox();
    });

    document.querySelectorAll("[data-close-modal='kr-guide-player-modal']").forEach((el) => {
      el.addEventListener("click", closeGuidePlayer);
    });

    $("kr-guide-create-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const title = ($("kr-gc-title")?.value || "").trim();
      if (!title) {
        KR()?.showToast?.("请先填写教程标题", 2200);
        return;
      }
      const submitBtn = $("kr-gc-submit-btn");
      const prog = $("kr-gc-progress");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "正在发布…";
      }
      try {
        const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
        const articleSteps = createKind === "article"
          ? pendingArticleImages.map((item) => ({ title: "", desc: "", tip: "", imageData: item.dataUrl }))
          : [];
        const resolvedCover = createKind === "article"
          ? (pendingArticleImages[0]?.thumbUrl || pendingArticleImages[0]?.dataUrl || "")
          : pendingCoverData;
        const payload = {
          title,
          subtitle: ($("kr-gc-subtitle")?.value || "").trim(),
          category: $("kr-gc-category")?.value || "posture",
          kind: createKind,
          durationSec: pendingVideoDur || Math.round((Number($("kr-gc-dur-min")?.value) || 0) * 60),
          coverData: resolvedCover,
          videoUrl: createKind === "video" ? ($("kr-gc-video-url")?.value || "").trim() : "",
          videoSource: pendingVideoFile ? "gdrive" : "url",
          articleBody: createKind === "article" ? ($("kr-gc-article-body")?.value || "").trim() : "",
          steps: articleSteps,
          isPeriodFriendly: Boolean($("kr-gc-period")?.checked),
          isPinned: Boolean($("kr-gc-pinned")?.checked)
        };
        const res = await KR().apiFetch(`${base}/guides`, {
          method: "POST",
          body: JSON.stringify(payload)
        });
        if (!res.ok || !res.data?.guide) {
          KR()?.showToast?.(res?.data?.error || "发布教程失败", 2600);
          return;
        }
        let created = res.data.guide;
        if (createKind === "video" && pendingVideoFile) {
          if (prog) prog.textContent = `正在上传视频到私密云盘 (${(pendingVideoFile.size / 1024 / 1024).toFixed(1)} MB)…`;
          const upRes = await fetch(
            `${base}/guides/${encodeURIComponent(created.id)}/upload-video?fileName=${encodeURIComponent(pendingVideoFile.name)}`,
            {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": pendingVideoFile.type || "video/mp4" },
              body: pendingVideoFile
            }
          );
          const upData = await upRes.json().catch(() => null);
          if (!upRes.ok || !upData?.ok) {
            KR()?.showToast?.(upData?.error || "视频上传失败，可稍后重试", 3200);
          } else if (upData.guide) {
            created = upData.guide;
          }
        }
        guides.unshift(created);
        saveGuidesSwr();
        updateGuideNavCount();
        renderGuidesGrid();
        KR()?.closeModal?.("kr-guide-create-modal");
        KR()?.showToast?.(`✦ 已发布笔记：「${created.title}」`, 2600);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "发布到教学库 ✦";
        }
      }
    });
  }

  window.KineticGuides = {
    onBoot() {
      bindGuideEvents();
      fetchGuides(false);
    },
    render() {
      bindGuideEvents();
      fetchGuides(false);
    },
    onTabChange(tab) {
      if (tab === "guides") {
        bindGuideEvents();
        fetchGuides(false);
      } else {
        releaseWakeLock();
      }
    }
  };
})();
