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
  let createKind = "article";
  let pendingVideoFile = null;
  let pendingCoverData = "";
  let rawVideoFrameCover = "";
  let customCoverRaw = "";
  let pendingVideoDur = 0;
  let pendingArticleImages = []; // Array<{ dataUrl, thumbUrl, filter?: string }>
  let studioIdx = 0;
  let stickerStyle = "none"; // "none" | "cream" | "red" | "ink"
  let stickerText = "";
  let selectedTags = [];
  let pickIntent = ""; // "entry-photo" | "append-photo" | "entry-video" | "replace-video"
  let videoObjUrl = "";
  let scrubVideoEl = null;
  let scrubTimeSec = 1;
  let scrubBusy = false;
  let lightboxImages = [];
  let lightboxIndex = 0;
  let deleteConfirmId = "";
  let activeDrawer = ""; // "" | "settings" | "danmaku"
  const MAX_ARTICLE_IMAGES = 12;
  const GUIDES_SWR_KEY = "kr-guides-swr-v1";
  const XHS_DRAFT_KEY = "kr-xhs-guide-draft-v1";
  const HOT_TOPICS = ["骨盆回正", "体态改善", "睡前拉伸", "经期舒缓", "核心塑形", "居家跟练", "肩颈放松", "动作干货"];
  const FILTER_CSS = {
    none: "none",
    warm: "saturate(1.18) sepia(0.11) brightness(1.04)",
    clear: "contrast(1.07) saturate(1.10) brightness(1.05)",
    film: "contrast(1.09) sepia(0.19) saturate(0.94)",
    soft: "brightness(1.06) contrast(0.95) saturate(1.06)"
  };
  const CAT_DISPLAY = {
    posture: "🧘‍♀️ 体态骨盆",
    stretch: "✨ 拉伸放松",
    period: "🌙 经期舒缓",
    core: "💪 核心力量",
    cardio: "🔥 有氧燃脂",
    article: "📖 图文干货"
  };
  const warmedVideoIds = new Set();

  function KR() {
    return window.KineticRoom;
  }

  function esc(s) {
    return KR()?.escapeHtml ? KR().escapeHtml(s) : String(s ?? "");
  }

  function formatXhsBodyHtml(raw) {
    const safe = esc(raw || "");
    if (!safe) return "";
    return safe
      .replace(/(#[^\s#@]{1,24})/g, '<span class="kr-xhs-inline-tag">$1</span>')
      .replace(/(@(?:娜娜|振国|王振国))/g, '<span class="kr-xhs-inline-tag">$1</span>');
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

    const showSub = Boolean(guide.subtitle && guide.subtitle.trim() !== (guide.articleBody || "").trim());
    const showBody = Boolean(guide.articleBody && guide.articleBody.trim());

    bodyEl.innerHTML = `
      ${mediaHtml}
      <div id="kr-guide-bind-progress" class="kr-guide-upload-progress"></div>
      ${chaptersHtml}
      <article class="kr-xhs-article">
        <h2 class="kr-xhs-note-title">${esc(guide.title)}</h2>
        ${showSub ? `<p class="kr-xhs-note-sub">${formatXhsBodyHtml(guide.subtitle)}</p>` : ""}
        ${showBody ? `<p class="kr-xhs-note-sub">${formatXhsBodyHtml(guide.articleBody)}</p>` : ""}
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

  /* ==================== 8. AUTHENTIC XIAOHONGSHU 3-STAGE PUBLISHER ==================== */
  function readSavedDraft() {
    try {
      const raw = localStorage.getItem(XHS_DRAFT_KEY);
      if (!raw) return null;
      const d = JSON.parse(raw);
      return d && typeof d === "object" ? d : null;
    } catch {
      return null;
    }
  }

  function syncDraftIndicator() {
    const draft = readSavedDraft();
    const dot = $("kr-guides-draft-dot");
    if (dot) dot.hidden = !draft;
    const banner = $("kr-xhs-draft-banner");
    const sumEl = $("kr-xhs-draft-summary");
    if (banner) banner.hidden = !draft;
    if (draft && sumEl) {
      const ttl = draft.title ? `《${draft.title.slice(0, 14)}》` : "未命名笔记";
      const kindTxt = draft.kind === "article"
        ? `图文${Array.isArray(draft.images) && draft.images.length ? ` (${draft.images.length}张)` : ""}`
        : "视频笔记";
      sumEl.textContent = `${ttl} · ${kindTxt}`;
    }
  }

  function saveCurrentDraft(silent = false) {
    try {
      const draft = {
        savedAt: Date.now(),
        kind: createKind,
        title: ($("kr-gc-title")?.value || "").trim(),
        articleBody: $("kr-gc-article-body")?.value || "",
        category: $("kr-gc-category")?.value || "posture",
        durMin: Number($("kr-gc-dur-min")?.value) || 8,
        videoUrl: ($("kr-gc-video-url")?.value || "").trim(),
        isPeriodFriendly: Boolean($("kr-gc-period")?.checked),
        isPinned: Boolean($("kr-gc-pinned")?.checked),
        tags: [...selectedTags],
        stickerStyle,
        stickerText,
        coverData: pendingCoverData || rawVideoFrameCover || customCoverRaw || "",
        // Store compact thumbnails + up to 6 slides in localStorage safely within 5MB browser quota
        images: pendingArticleImages.slice(0, 6).map((it) => ({
          dataUrl: (it.dataUrl || "").length <= 240_000 ? it.dataUrl : (it.thumbUrl || ""),
          thumbUrl: it.thumbUrl || "",
          filter: it.filter || "none"
        }))
      };
      localStorage.setItem(XHS_DRAFT_KEY, JSON.stringify(draft));
      syncDraftIndicator();
      if (!silent) {
        KR()?.showToast?.("📥 已存入草稿箱，下次点击「发布」可继续编辑", 2600);
      }
      return true;
    } catch {
      if (!silent) KR()?.showToast?.("草稿图片较大，已仅保留文字与设置草稿", 2600);
      try {
        localStorage.setItem(
          XHS_DRAFT_KEY,
          JSON.stringify({
            savedAt: Date.now(),
            kind: createKind,
            title: ($("kr-gc-title")?.value || "").trim(),
            articleBody: $("kr-gc-article-body")?.value || "",
            category: $("kr-gc-category")?.value || "posture",
            durMin: Number($("kr-gc-dur-min")?.value) || 8,
            videoUrl: ($("kr-gc-video-url")?.value || "").trim(),
            isPeriodFriendly: Boolean($("kr-gc-period")?.checked),
            isPinned: Boolean($("kr-gc-pinned")?.checked),
            tags: [...selectedTags],
            stickerStyle,
            stickerText,
            images: []
          })
        );
        syncDraftIndicator();
      } catch {}
      return false;
    }
  }

  function clearSavedDraft() {
    try { localStorage.removeItem(XHS_DRAFT_KEY); } catch {}
    syncDraftIndicator();
  }

  function releaseScrubVideo() {
    if (scrubVideoEl) {
      try {
        scrubVideoEl.pause();
        scrubVideoEl.removeAttribute("src");
        scrubVideoEl.load();
      } catch {}
      scrubVideoEl = null;
    }
    if (videoObjUrl) {
      try { URL.revokeObjectURL(videoObjUrl); } catch {}
      videoObjUrl = "";
    }
  }

  function resetPublisherState(defaultKind = "article") {
    releaseScrubVideo();
    createKind = defaultKind;
    pendingVideoFile = null;
    pendingCoverData = "";
    rawVideoFrameCover = "";
    customCoverRaw = "";
    pendingVideoDur = 0;
    pendingArticleImages = [];
    studioIdx = 0;
    stickerStyle = "none";
    stickerText = "";
    selectedTags = [];
    scrubTimeSec = 1;
    const form = $("kr-guide-create-form");
    if (form) form.reset();
    if ($("kr-xhs-sticker-text")) {
      $("kr-xhs-sticker-text").value = "";
      $("kr-xhs-sticker-text").hidden = true;
    }
    if ($("kr-gc-category")) $("kr-gc-category").value = defaultKind === "article" ? "article" : "posture";
    if ($("kr-gc-dur-min")) $("kr-gc-dur-min").value = "8";
    if ($("kr-gc-progress-wrap")) $("kr-gc-progress-wrap").hidden = true;
    if ($("kr-gc-progress")) $("kr-gc-progress").textContent = "";
    if ($("kr-gc-progress-fill")) $("kr-gc-progress-fill").style.width = "0%";
    if ($("kr-xhs-preview-overlay")) $("kr-xhs-preview-overlay").hidden = true;
    if ($("kr-xhs-exit-sheet")) $("kr-xhs-exit-sheet").hidden = true;
    // Collapse cell drawers cleanly
    ["cat", "dur", "adv"].forEach((k) => {
      const exp = $(`kr-xhs-expand-${k}`);
      const cell = $(`kr-xhs-cell-${k}`);
      if (exp) exp.hidden = true;
      if (cell) cell.classList.remove("is-open");
    });
    syncTitleCounter();
    syncCategoryUI();
    syncDurationUI();
    syncAdvancedUI();
    renderTopicSection();
    renderPublishMediaStrip();
  }

  function hasUnsavedWork() {
    const ttl = ($("kr-gc-title")?.value || "").trim();
    const body = ($("kr-gc-article-body")?.value || "").trim();
    const url = ($("kr-gc-video-url")?.value || "").trim();
    return Boolean(ttl || body || url || pendingArticleImages.length || pendingVideoFile || selectedTags.length);
  }

  /* ---- Stage 0: Entry Bottom Action Sheet (+ 发布) ---- */
  function openCreateGuideModal() {
    syncDraftIndicator();
    KR()?.openModal?.("kr-xhs-entry-sheet");
  }

  function closeEntrySheet() {
    KR()?.closeModal?.("kr-xhs-entry-sheet");
  }

  function resumeFromSavedDraft() {
    const d = readSavedDraft();
    if (!d) return;
    closeEntrySheet();
    resetPublisherState(d.kind === "video" ? "video" : "article");
    if ($("kr-gc-title")) $("kr-gc-title").value = d.title || "";
    if ($("kr-gc-article-body")) $("kr-gc-article-body").value = d.articleBody || "";
    if ($("kr-gc-category")) $("kr-gc-category").value = d.category || "posture";
    if ($("kr-gc-dur-min")) $("kr-gc-dur-min").value = String(d.durMin || 8);
    if ($("kr-gc-video-url")) $("kr-gc-video-url").value = d.videoUrl || "";
    if ($("kr-gc-period")) $("kr-gc-period").checked = Boolean(d.isPeriodFriendly);
    if ($("kr-gc-pinned")) $("kr-gc-pinned").checked = Boolean(d.isPinned);
    selectedTags = Array.isArray(d.tags) ? [...d.tags] : [];
    stickerStyle = d.stickerStyle || "none";
    stickerText = d.stickerText || "";
    if ($("kr-xhs-sticker-text")) $("kr-xhs-sticker-text").value = stickerText;
    pendingCoverData = d.coverData || "";
    rawVideoFrameCover = d.coverData || "";
    if (Array.isArray(d.images) && d.images.length) {
      pendingArticleImages = d.images.map((x) => ({
        dataUrl: x.dataUrl || x.thumbUrl || "",
        thumbUrl: x.thumbUrl || x.dataUrl || "",
        filter: x.filter || "none"
      }));
    }
    syncTitleCounter();
    syncCategoryUI();
    syncDurationUI();
    syncAdvancedUI();
    renderTopicSection();
    showPublisherModalStep("publish");
  }

  function showPublisherModalStep(step) {
    const studioEl = $("kr-xhs-step-studio");
    const pubEl = $("kr-guide-create-form");
    if (studioEl) studioEl.hidden = step !== "studio";
    if (pubEl) pubEl.hidden = step !== "publish";
    if ($("kr-xhs-preview-overlay")) $("kr-xhs-preview-overlay").hidden = true;
    if ($("kr-xhs-exit-sheet")) $("kr-xhs-exit-sheet").hidden = true;
    if (step === "studio") {
      renderStudioView();
    } else {
      renderPublishMediaStrip();
      syncTitleCounter();
      syncCategoryUI();
      syncDurationUI();
      syncAdvancedUI();
      renderTopicSection();
    }
    const modal = $("kr-guide-create-modal");
    if (modal && modal.hidden) {
      KR()?.openModal?.("kr-guide-create-modal");
    }
  }

  /* ---- Stage 1: Media & Cover Studio (Filters, 3:4 Cover Sticker, Video Frame Scrubber, Reorder) ---- */
  function renderStudioView() {
    const isVid = createKind === "video";
    const scrubBox = $("kr-xhs-video-scrubber-box");
    const photoBox = $("kr-xhs-photo-tools-box");
    const titleEl = $("kr-xhs-studio-title");
    const badgeEl = $("kr-xhs-studio-badge");
    const imgEl = $("kr-xhs-studio-img");

    if (scrubBox) scrubBox.hidden = !isVid;
    if (photoBox) photoBox.hidden = isVid;

    if (isVid) {
      if (titleEl) titleEl.textContent = "设置视频封面";
      if (badgeEl) badgeEl.textContent = customCoverRaw ? "自定义相册封面" : `视频封面帧 · ${fmtSec(scrubTimeSec)}`;
      const baseSrc = customCoverRaw || rawVideoFrameCover || pendingCoverData || "";
      if (imgEl) {
        imgEl.src = baseSrc;
        imgEl.style.filter = "none";
      }
      const range = $("kr-xhs-video-scrub");
      if (range && pendingVideoDur > 0) {
        range.max = String(Math.max(1, pendingVideoDur));
        range.value = String(Math.min(pendingVideoDur, scrubTimeSec));
      }
      if ($("kr-xhs-scrub-time")) {
        $("kr-xhs-scrub-time").textContent = `${fmtSec(scrubTimeSec)} / ${fmtSec(pendingVideoDur)}`;
      }
    } else {
      if (!pendingArticleImages.length) {
        studioIdx = 0;
      } else if (studioIdx >= pendingArticleImages.length) {
        studioIdx = pendingArticleImages.length - 1;
      }
      const cur = pendingArticleImages[studioIdx];
      if (titleEl) titleEl.textContent = `编辑图文 (${pendingArticleImages.length ? studioIdx + 1 : 0}/${pendingArticleImages.length})`;
      if (badgeEl) badgeEl.textContent = studioIdx === 0 ? "笔记封面 (第 1 张)" : `第 ${studioIdx + 1} 张配图`;
      if (imgEl) {
        imgEl.src = cur ? (cur.dataUrl || cur.thumbUrl) : "";
        imgEl.style.filter = FILTER_CSS[cur?.filter || "none"] || "none";
      }
      if ($("kr-xhs-studio-count")) {
        $("kr-xhs-studio-count").textContent = `${pendingArticleImages.length} / ${MAX_ARTICLE_IMAGES}`;
      }
      document.querySelectorAll("#kr-xhs-filter-bar [data-xhs-filter]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.xhsFilter === (cur?.filter || "none"));
      });
      renderStudioFilmstrip();
    }

    syncStickerPreview();
  }

  function syncStickerPreview() {
    const live = $("kr-xhs-sticker-live");
    const inp = $("kr-xhs-sticker-text");
    document.querySelectorAll("#kr-xhs-sticker-styles [data-st-style]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.stStyle === stickerStyle);
    });
    if (inp) inp.hidden = stickerStyle === "none";
    const showOnCurrent = createKind === "video" || studioIdx === 0;
    if (!live) return;
    const txt = (stickerText || "").trim();
    if (stickerStyle === "none" || !showOnCurrent || !txt) {
      live.hidden = true;
      return;
    }
    live.hidden = false;
    live.className = `kr-xhs-sticker-live is-${stickerStyle}`;
    live.textContent = txt;
  }

  function renderStudioFilmstrip() {
    const strip = $("kr-xhs-studio-filmstrip");
    if (!strip) return;
    const items = pendingArticleImages
      .map(
        (it, idx) => `
          <div class="kr-xhs-film-item${idx === studioIdx ? " is-selected" : ""}" data-film-idx="${idx}">
            <img src="${it.thumbUrl || it.dataUrl}" alt="图 ${idx + 1}" style="filter:${FILTER_CSS[it.filter || "none"] || "none"}">
            ${idx === 0 ? `<span class="kr-xhs-film-badge">封面</span>` : `<button type="button" class="kr-xhs-film-promote" data-film-cover="${idx}">设封面</button>`}
            <button type="button" class="kr-xhs-film-del" data-film-del="${idx}" aria-label="删除">×</button>
          </div>`
      )
      .join("");
    const addHtml = pendingArticleImages.length < MAX_ARTICLE_IMAGES
      ? `<button type="button" class="kr-xhs-film-add" id="kr-xhs-film-add-btn"><span>+</span><span>加图</span></button>`
      : "";
    strip.innerHTML = items + addHtml;

    strip.querySelectorAll(".kr-xhs-film-item[data-film-idx]").forEach((el) => {
      el.addEventListener("click", (ev) => {
        if (ev.target.closest("button")) return;
        studioIdx = Number(el.dataset.filmIdx) || 0;
        renderStudioView();
      });
    });
    strip.querySelectorAll("[data-film-cover]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const idx = Number(btn.dataset.filmCover);
        if (idx > 0 && idx < pendingArticleImages.length) {
          const [picked] = pendingArticleImages.splice(idx, 1);
          pendingArticleImages.unshift(picked);
          studioIdx = 0;
          renderStudioView();
        }
      });
    });
    strip.querySelectorAll("[data-film-del]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const idx = Number(btn.dataset.filmDel);
        if (idx >= 0 && idx < pendingArticleImages.length) {
          pendingArticleImages.splice(idx, 1);
          if (studioIdx >= pendingArticleImages.length) studioIdx = Math.max(0, pendingArticleImages.length - 1);
          renderStudioView();
        }
      });
    });
    strip.querySelector("#kr-xhs-film-add-btn")?.addEventListener("click", () => {
      pickIntent = "append-photo";
      $("kr-gc-images-file")?.click();
    });
  }

  function initVideoScrubber(file) {
    releaseScrubVideo();
    return new Promise((resolve) => {
      videoObjUrl = URL.createObjectURL(file);
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.preload = "auto";
      scrubVideoEl = v;

      const grabFrame = () => {
        let cover = "";
        try {
          const c = document.createElement("canvas");
          const w = 540;
          const h = Math.max(280, Math.round(((v.videoHeight || 640) / (v.videoWidth || 480)) * w));
          c.width = w;
          c.height = h;
          c.getContext("2d").drawImage(v, 0, 0, w, h);
          cover = c.toDataURL("image/jpeg", 0.78);
        } catch {}
        return cover;
      };

      v.onloadeddata = () => {
        pendingVideoDur = Math.max(1, Math.round(v.duration || 0));
        scrubTimeSec = Math.min(2, Math.max(0.2, Number((pendingVideoDur * 0.08).toFixed(1))));
        if ($("kr-gc-dur-min")) {
          $("kr-gc-dur-min").value = String(Math.max(1, Math.round(pendingVideoDur / 60)));
          syncDurationUI();
        }
        v.currentTime = scrubTimeSec;
      };
      v.onseeked = () => {
        rawVideoFrameCover = grabFrame();
        if (!customCoverRaw) pendingCoverData = rawVideoFrameCover;
        scrubBusy = false;
        if (!$("kr-xhs-step-studio")?.hidden) renderStudioView();
        resolve({ durationSec: pendingVideoDur, coverData: rawVideoFrameCover });
      };
      v.onerror = () => {
        scrubBusy = false;
        resolve({ durationSec: 0, coverData: "" });
      };
      v.src = videoObjUrl;
    });
  }

  function seekScrubFrame(sec) {
    if (!scrubVideoEl) return;
    customCoverRaw = ""; // scrubbing switches back from custom album cover to live video frame
    scrubTimeSec = Math.max(0, Math.min(pendingVideoDur || 60, Number(sec) || 0));
    if ($("kr-xhs-scrub-time")) {
      $("kr-xhs-scrub-time").textContent = `${fmtSec(scrubTimeSec)} / ${fmtSec(pendingVideoDur)}`;
    }
    if (scrubBusy) return;
    scrubBusy = true;
    try {
      scrubVideoEl.currentTime = scrubTimeSec;
    } catch {
      scrubBusy = false;
    }
  }

  // Bake CSS filter & optional XHS cover title sticker into image DataURL cleanly
  function bakeImageCanvas(srcUrl, filterKey, withSticker, maxW = 540, quality = 0.78, crop3x4 = false) {
    return new Promise((resolve) => {
      if (!srcUrl) return resolve("");
      const needFilter = filterKey && filterKey !== "none" && FILTER_CSS[filterKey];
      const txt = (stickerText || "").trim();
      const needSticker = withSticker && stickerStyle !== "none" && txt;
      if (!needFilter && !needSticker && !crop3x4) return resolve(srcUrl);

      const img = new Image();
      img.onload = () => {
        try {
          const nw = img.naturalWidth || maxW;
          const nh = img.naturalHeight || maxW;
          let sx = 0, sy = 0, sw = nw, sh = nh, w = maxW, h = maxW;
          if (crop3x4 || needSticker) {
            // Center-crop to Xiaohongshu standard 3:4 cover frame so cover sticker NEVER clips in 3:4 feed cards!
            const targetRatio = 3 / 4;
            const srcRatio = nw / Math.max(1, nh);
            if (srcRatio > targetRatio) {
              sw = Math.round(nh * targetRatio);
              sx = Math.round((nw - sw) / 2);
            } else {
              sh = Math.round(nw / targetRatio);
              sy = Math.round((nh - sh) / 2);
            }
            w = 450;
            h = 600;
          } else {
            const sc = Math.min(1, maxW / nw);
            w = Math.max(160, Math.round(nw * sc));
            h = Math.max(160, Math.round(nh * sc));
          }

          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const ctx = c.getContext("2d");
          if (needFilter) ctx.filter = FILTER_CSS[filterKey];
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
          ctx.filter = "none";

          if (needSticker) {
            const padX = Math.round(w * 0.065);
            const boxW = w - padX * 2;
            const fontPx = Math.max(18, Math.round(w * 0.062));
            ctx.font = `800 ${fontPx}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`;
            const boxH = Math.round(fontPx * 2.0);
            const boxY = h - boxH - Math.round(h * 0.065);
            const r = Math.round(fontPx * 0.45);

            ctx.save();
            ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
            ctx.shadowBlur = 14;
            ctx.shadowOffsetY = 4;
            ctx.beginPath();
            ctx.roundRect(padX, boxY, boxW, boxH, r);
            if (stickerStyle === "cream") {
              ctx.fillStyle = "rgba(255, 251, 242, 0.96)";
              ctx.fill();
              ctx.lineWidth = Math.max(2, Math.round(w * 0.006));
              ctx.strokeStyle = "#FF2442";
              ctx.stroke();
            } else if (stickerStyle === "red") {
              ctx.fillStyle = "#FF2442";
              ctx.fill();
            } else {
              ctx.fillStyle = "rgba(18, 18, 20, 0.90)";
              ctx.fill();
              ctx.lineWidth = Math.max(1.5, Math.round(w * 0.004));
              ctx.strokeStyle = "rgba(255, 224, 130, 0.78)";
              ctx.stroke();
            }
            ctx.restore();

            ctx.fillStyle = stickerStyle === "cream" ? "#1F1A17" : stickerStyle === "red" ? "#FFFFFF" : "#FFE082";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(txt, w / 2, boxY + boxH / 2 + 1, boxW - 22);
          }

          resolve(c.toDataURL("image/jpeg", quality));
        } catch {
          resolve(srcUrl);
        }
      };
      img.onerror = () => resolve(srcUrl);
      img.src = srcUrl;
    });
  }

  async function refreshBakedCoverPreview() {
    if (createKind === "video") {
      const base = customCoverRaw || rawVideoFrameCover || "";
      pendingCoverData = await bakeImageCanvas(base, "none", true, 540, 0.78);
    } else if (pendingArticleImages.length) {
      const first = pendingArticleImages[0];
      pendingCoverData = await bakeImageCanvas(first.thumbUrl || first.dataUrl, first.filter || "none", true, 540, 0.78);
    } else {
      pendingCoverData = "";
    }
  }

  /* ---- Stage 2: Final Xiaohongshu Publish Note Page UI Sync ---- */
  function renderPublishMediaStrip() {
    const strip = $("kr-gc-media-strip");
    const extBox = $("kr-gc-ext-url-box");
    if (!strip) return;

    if (createKind === "video") {
      const coverSrc = pendingCoverData || customCoverRaw || rawVideoFrameCover || "";
      const thumbHtml = coverSrc
        ? `<div class="kr-xhs-pub-thumb is-video-cover" id="kr-xhs-pub-edit-cover" title="点击重新截取或美化封面">
             <img src="${coverSrc}" alt="视频封面">
             <span class="kr-xhs-pub-thumb-cap">选封面</span>
           </div>`
        : `<button type="button" class="kr-xhs-pub-add-tile" id="kr-xhs-pub-pick-vid">
             <span>🎬</span>
             <span>选视频</span>
           </button>`;

      const metaHtml = pendingVideoFile
        ? `<div class="kr-xhs-vid-meta-card">
             <strong>🎬 ${esc(pendingVideoFile.name)}</strong>
             <small>时长 ${fmtSec(pendingVideoDur)} · ${(pendingVideoFile.size / 1024 / 1024).toFixed(1)} MB</small>
             <div class="kr-xhs-vid-meta-acts">
               <button type="button" class="kr-xhs-mini-ghost" id="kr-xhs-pub-go-studio">✂️ 选封面/花字</button>
               <button type="button" class="kr-xhs-mini-ghost" id="kr-xhs-pub-change-vid">更换视频</button>
               <button type="button" class="kr-xhs-mini-ghost" id="kr-xhs-pub-switch-art">改发图文</button>
             </div>
           </div>`
        : `<div class="kr-xhs-vid-meta-card">
             <strong>支持上传本地视频或粘贴外部链接</strong>
             <small>MP4 / MOV / WebM ≤ 95MB，也支持直接切为图文笔记</small>
             <div class="kr-xhs-vid-meta-acts">
               <button type="button" class="kr-xhs-mini-ghost" id="kr-xhs-pub-change-vid">📤 选择本地视频</button>
               <button type="button" class="kr-xhs-mini-ghost" id="kr-xhs-pub-switch-art">🖼 改发多图图文</button>
             </div>
           </div>`;

      strip.innerHTML = thumbHtml + metaHtml;
      if (extBox) extBox.hidden = Boolean(pendingVideoFile);

      strip.querySelector("#kr-xhs-pub-edit-cover")?.addEventListener("click", () => showPublisherModalStep("studio"));
      strip.querySelector("#kr-xhs-pub-go-studio")?.addEventListener("click", () => showPublisherModalStep("studio"));
      strip.querySelector("#kr-xhs-pub-pick-vid")?.addEventListener("click", () => {
        pickIntent = "replace-video";
        $("kr-gc-video-file")?.click();
      });
      strip.querySelector("#kr-xhs-pub-change-vid")?.addEventListener("click", () => {
        pickIntent = "replace-video";
        $("kr-gc-video-file")?.click();
      });
      strip.querySelector("#kr-xhs-pub-switch-art")?.addEventListener("click", () => {
        createKind = "article";
        if ($("kr-gc-category") && $("kr-gc-category").value === "posture" && !pendingArticleImages.length) {
          $("kr-gc-category").value = "article";
          syncCategoryUI();
        }
        renderPublishMediaStrip();
      });
    } else {
      if (extBox) extBox.hidden = true;
      const tiles = pendingArticleImages
        .map((it, idx) => {
          const src = idx === 0 && pendingCoverData ? pendingCoverData : (it.thumbUrl || it.dataUrl);
          return `
            <div class="kr-xhs-pub-thumb" data-pub-img="${idx}" title="点击编辑滤镜、顺序与封面字">
              <img src="${src}" alt="配图 ${idx + 1}" style="${idx === 0 && pendingCoverData ? "" : `filter:${FILTER_CSS[it.filter || "none"] || "none"}`}">
              ${idx === 0 ? `<span class="kr-xhs-pub-thumb-cap">编辑封面</span>` : ""}
              <button type="button" class="kr-xhs-pub-thumb-del" data-pub-del="${idx}" aria-label="移除图片">×</button>
            </div>`;
        })
        .join("");

      const addTile = pendingArticleImages.length < MAX_ARTICLE_IMAGES
        ? `<button type="button" class="kr-xhs-pub-add-tile" id="kr-gc-add-img-btn">
             <span>+</span>
             <span>${pendingArticleImages.length ? `${pendingArticleImages.length}/${MAX_ARTICLE_IMAGES}` : "添加图片"}</span>
           </button>`
        : "";

      const switchVidTile = !pendingArticleImages.length
        ? `<button type="button" class="kr-xhs-pub-add-tile" id="kr-xhs-pub-switch-vid">
             <span>🎬</span>
             <span>发视频</span>
           </button>`
        : "";

      strip.innerHTML = tiles + addTile + switchVidTile;

      strip.querySelectorAll(".kr-xhs-pub-thumb[data-pub-img]").forEach((el) => {
        el.addEventListener("click", (ev) => {
          if (ev.target.closest("button")) return;
          studioIdx = Number(el.dataset.pubImg) || 0;
          showPublisherModalStep("studio");
        });
      });
      strip.querySelectorAll("[data-pub-del]").forEach((btn) => {
        btn.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          const i = Number(btn.dataset.pubDel);
          if (i >= 0 && i < pendingArticleImages.length) {
            pendingArticleImages.splice(i, 1);
            await refreshBakedCoverPreview();
            renderPublishMediaStrip();
          }
        });
      });
      strip.querySelector("#kr-gc-add-img-btn")?.addEventListener("click", () => {
        pickIntent = "append-photo";
        $("kr-gc-images-file")?.click();
      });
      strip.querySelector("#kr-xhs-pub-switch-vid")?.addEventListener("click", () => {
        createKind = "video";
        if ($("kr-gc-category")?.value === "article") {
          $("kr-gc-category").value = "posture";
          syncCategoryUI();
        }
        renderPublishMediaStrip();
      });
    }
  }

  function syncTitleCounter() {
    const inp = $("kr-gc-title");
    const cnt = $("kr-gc-title-cnt");
    if (!inp || !cnt) return;
    const len = Array.from((inp.value || "").trim()).length;
    cnt.textContent = `${len}/20`;
    cnt.classList.toggle("is-warn", len > 20);
  }

  function syncCategoryUI() {
    const cat = $("kr-gc-category")?.value || "posture";
    if ($("kr-xhs-cat-val")) $("kr-xhs-cat-val").textContent = CAT_DISPLAY[cat] || "🧘‍♀️ 体态骨盆";
    document.querySelectorAll("#kr-xhs-cat-pills [data-cat-opt]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.catOpt === cat);
    });
  }

  function syncDurationUI() {
    const mins = Math.max(1, Math.min(120, Number($("kr-gc-dur-min")?.value) || 8));
    if ($("kr-xhs-dur-val")) $("kr-xhs-dur-val").textContent = `${mins} 分钟`;
    document.querySelectorAll("#kr-xhs-dur-pills [data-dur-opt]").forEach((b) => {
      b.classList.toggle("is-active", Number(b.dataset.durOpt) === mins);
    });
  }

  function syncAdvancedUI() {
    const p = Boolean($("kr-gc-period")?.checked);
    const pin = Boolean($("kr-gc-pinned")?.checked);
    const parts = [];
    if (p) parts.push("经期友好");
    if (pin) parts.push("置顶");
    if ($("kr-xhs-adv-val")) $("kr-xhs-adv-val").textContent = parts.length ? parts.join(" · ") : "常规发布";
  }

  function addTopicTag(rawTag) {
    const clean = String(rawTag || "").replace(/^[#\s]+|\s+$/g, "").slice(0, 18);
    if (!clean) return;
    if (selectedTags.includes(clean)) return;
    if (selectedTags.length >= 8) {
      KR()?.showToast?.("最多添加 8 个话题标签", 1800);
      return;
    }
    selectedTags.push(clean);
    renderTopicSection();
  }

  function renderTopicSection() {
    const chosenBox = $("kr-gc-selected-tags");
    const recBox = $("kr-gc-rec-tags");
    if (chosenBox) {
      chosenBox.hidden = selectedTags.length === 0;
      chosenBox.innerHTML = selectedTags
        .map((t, i) => `<span class="kr-xhs-chosen-pill">#${esc(t)}<button type="button" data-rm-tag="${i}" aria-label="移除话题">×</button></span>`)
        .join("");
      chosenBox.querySelectorAll("[data-rm-tag]").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedTags.splice(Number(btn.dataset.rmTag), 1);
          renderTopicSection();
        });
      });
    }
    if (recBox) {
      const chips = HOT_TOPICS.map(
        (t) => `<button type="button" class="kr-xhs-rec-tag${selectedTags.includes(t) ? " is-picked" : ""}" data-rec-tag="${esc(t)}">#${esc(t)}</button>`
      ).join("");
      recBox.innerHTML = `${chips}<button type="button" class="kr-xhs-rec-tag" id="kr-xhs-open-custom-tag">+ 自定义话题</button>`;
      recBox.querySelectorAll("[data-rec-tag]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const t = btn.dataset.recTag;
          const idx = selectedTags.indexOf(t);
          if (idx >= 0) selectedTags.splice(idx, 1);
          else addTopicTag(t);
          renderTopicSection();
        });
      });
      recBox.querySelector("#kr-xhs-open-custom-tag")?.addEventListener("click", () => {
        const row = $("kr-gc-custom-tag-row");
        if (row) {
          row.hidden = !row.hidden;
          if (!row.hidden) $("kr-gc-custom-tag-in")?.focus();
        }
      });
    }
  }

  function insertAtTextareaCursor(text) {
    const ta = $("kr-gc-article-body");
    if (!ta) return;
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    ta.value = ta.value.slice(0, start) + text + ta.value.slice(end);
    const nextPos = start + text.length;
    ta.focus();
    try { ta.setSelectionRange(nextPos, nextPos); } catch {}
  }

  function renderPreviewOverlay() {
    const box = $("kr-xhs-preview-body");
    const ov = $("kr-xhs-preview-overlay");
    if (!box || !ov) return;
    const title = ($("kr-gc-title")?.value || "").trim() || "未填写标题";
    const body = ($("kr-gc-article-body")?.value || "").trim();
    const cat = $("kr-gc-category")?.value || "posture";
    const mins = Math.max(1, Number($("kr-gc-dur-min")?.value) || 8);
    const viewerRole = KR()?.state?.viewer?.role || "him";
    const au = authorInfo(viewerRole);
    const cover = pendingCoverData || pendingArticleImages[0]?.thumbUrl || pendingArticleImages[0]?.dataUrl || customCoverRaw || rawVideoFrameCover || "";
    const allTags = extractMergedTags(body);

    box.innerHTML = `
      <div style="font-size:0.76rem;color:var(--kr-muted);font-weight:600;">① 瀑布流封面卡片预览</div>
      <div style="width:186px;margin:0 auto;">
        <article class="kr-xhs-card" style="margin:0;">
          <div class="kr-xhs-cover is-tall">
            ${
              cover
                ? `<img src="${cover}" alt="封面预览">`
                : `<div class="kr-xhs-poster-fallback">
                     <span class="kr-xhs-poster-kicker">${esc(CAT_LABELS[cat] || "教程")} · ${mins}MIN</span>
                     <strong class="kr-xhs-poster-title">${esc(title)}</strong>
                     <span class="kr-xhs-poster-foot">${createKind === "article" ? "图文笔记" : "视频跟练"}</span>
                   </div>`
            }
            ${createKind === "video" ? `<span class="kr-xhs-play-dot">▶</span>` : (pendingArticleImages.length > 1 ? `<span class="kr-xhs-multi-dot">🖼 ${pendingArticleImages.length}</span>` : "")}
          </div>
          <div class="kr-xhs-card-body">
            <h4 class="kr-xhs-card-title">${esc(title)}</h4>
            <div class="kr-xhs-card-meta">
              <span class="kr-xhs-author-mini">
                <em class="kr-xhs-mini-av${au.isHer ? " is-her" : ""}">${esc(au.initial)}</em>
                <span>${esc(au.name)}</span>
              </span>
              <span class="kr-xhs-stat-mini">♡ 0</span>
            </div>
          </div>
        </article>
      </div>
      <div style="font-size:0.76rem;color:var(--kr-muted);font-weight:600;margin-top:4px;">② 笔记正文与话题预览</div>
      <article class="kr-xhs-article" style="background:var(--kr-surface);border-radius:16px;border:1px solid rgba(128,112,96,0.12);">
        <h2 class="kr-xhs-note-title">${esc(title)}</h2>
        ${body ? `<p class="kr-xhs-note-sub">${formatXhsBodyHtml(body)}</p>` : `<p class="kr-xhs-note-sub" style="opacity:0.5;">（暂未填写正文）</p>`}
        ${allTags.length ? `<div class="kr-xhs-tags">${allTags.map((t) => `<span class="kr-xhs-tag">#${esc(t)}</span>`).join("")}</div>` : ""}
      </article>
    `;
    ov.hidden = false;
  }

  function extractMergedTags(bodyText) {
    const merged = [...selectedTags];
    const matches = String(bodyText || "").match(/#([^\s#@]{1,18})/g) || [];
    for (const m of matches) {
      const clean = m.replace(/^#+/, "");
      if (clean && !merged.includes(clean) && merged.length < 8) merged.push(clean);
    }
    return merged;
  }

  function uploadVideoWithProgress(url, file, onProgress) {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url, true);
      xhr.withCredentials = true;
      xhr.setRequestHeader("Content-Type", file.type || "video/mp4");
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && typeof onProgress === "function") {
          onProgress(ev.loaded, ev.total);
        }
      };
      xhr.onload = () => {
        let data = null;
        try { data = JSON.parse(xhr.responseText || "{}"); } catch {}
        resolve({ ok: xhr.status >= 200 && xhr.status < 300 && Boolean(data?.ok), status: xhr.status, data });
      };
      xhr.onerror = () => resolve({ ok: false, status: 0, data: null });
      xhr.send(file);
    });
  }

  function requestClosePublisher() {
    if (hasUnsavedWork()) {
      const sheet = $("kr-xhs-exit-sheet");
      if (sheet) {
        sheet.hidden = false;
        return;
      }
    }
    releaseScrubVideo();
    KR()?.closeModal?.("kr-guide-create-modal");
  }

  function bindGuideEvents() {
    if (document.body.dataset.krGuidesBound) return;
    document.body.dataset.krGuidesBound = "1";

    syncDraftIndicator();

    document.querySelectorAll("#kr-guides-cats [data-guide-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCat = btn.dataset.guideCat || "all";
        document.querySelectorAll("#kr-guides-cats [data-guide-cat]").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderGuidesGrid();
      });
    });

    // ---- Stage 0 Entry Sheet Events ----
    $("kr-guides-new-btn")?.addEventListener("click", openCreateGuideModal);
    $("kr-xhs-entry-backdrop")?.addEventListener("click", closeEntrySheet);
    $("kr-xhs-entry-cancel-btn")?.addEventListener("click", closeEntrySheet);
    $("kr-xhs-draft-resume-btn")?.addEventListener("click", resumeFromSavedDraft);
    $("kr-xhs-draft-discard-btn")?.addEventListener("click", () => {
      clearSavedDraft();
      KR()?.showToast?.("已清除未发布草稿", 1800);
    });

    $("kr-xhs-pick-photos-btn")?.addEventListener("click", () => {
      pickIntent = "entry-photo";
      $("kr-gc-images-file")?.click();
    });
    $("kr-xhs-pick-video-btn")?.addEventListener("click", () => {
      pickIntent = "entry-video";
      $("kr-gc-video-file")?.click();
    });
    $("kr-xhs-pick-link-btn")?.addEventListener("click", () => {
      closeEntrySheet();
      resetPublisherState("article");
      showPublisherModalStep("publish");
    });

    // ---- Note Detail More Drawer ----
    $("kr-gp-more-btn")?.addEventListener("click", () => {
      if (activeDrawer === "settings") closeDrawer();
      else openDrawer("settings");
    });
    $("kr-xhs-drawer-backdrop")?.addEventListener("click", closeDrawer);

    // ---- File Pickers (Photos, Video, Custom Video Cover) ----
    $("kr-gc-images-file")?.addEventListener("change", async (ev) => {
      const files = Array.from(ev.target?.files || []);
      ev.target.value = "";
      if (!files.length) return;

      if (pickIntent === "entry-photo") {
        closeEntrySheet();
        resetPublisherState("article");
      } else {
        createKind = "article";
      }

      const room = Math.max(0, MAX_ARTICLE_IMAGES - pendingArticleImages.length);
      if (room <= 0) {
        KR()?.showToast?.(`最多上传 ${MAX_ARTICLE_IMAGES} 张图片`, 2000);
        return;
      }
      const chosen = files.slice(0, room);
      const totalPlanned = pendingArticleImages.length + chosen.length;
      const perImgBudget = Math.min(230_000, Math.floor(1_550_000 / Math.max(1, totalPlanned)));
      KR()?.showToast?.(`正在处理 ${chosen.length} 张高清图片…`, 1400);

      const startLen = pendingArticleImages.length;
      for (const f of chosen) {
        const item = await compressArticleImage(f, perImgBudget);
        if (item.dataUrl) pendingArticleImages.push({ ...item, filter: "none" });
      }
      studioIdx = startLen < pendingArticleImages.length ? startLen : 0;
      if (pickIntent === "entry-photo") studioIdx = 0;
      await refreshBakedCoverPreview();

      // Authentic XHS Flow: after picking album photos from Entry Sheet -> enter Stage 1 Media/Cover Studio!
      if (pickIntent === "entry-photo" || !$("kr-xhs-step-studio")?.hidden) {
        showPublisherModalStep("studio");
      } else {
        renderPublishMediaStrip();
      }
    });

    $("kr-gc-video-file")?.addEventListener("change", async (ev) => {
      const f = ev.target?.files?.[0];
      ev.target.value = "";
      if (!f) return;

      if (pickIntent === "entry-video") {
        closeEntrySheet();
        resetPublisherState("video");
      } else {
        createKind = "video";
      }

      pendingVideoFile = f;
      customCoverRaw = "";
      const titleIn = $("kr-gc-title");
      if (titleIn && !titleIn.value.trim()) {
        titleIn.value = f.name.replace(/\.[^.]+$/, "").slice(0, 50);
        syncTitleCounter();
      }
      await initVideoScrubber(f);
      await refreshBakedCoverPreview();
      // Authentic XHS Flow: after picking local video -> enter Stage 1 Video Cover Frame Scrubber!
      showPublisherModalStep("studio");
    });

    $("kr-gc-custom-cover-file")?.addEventListener("change", async (ev) => {
      const f = ev.target?.files?.[0];
      ev.target.value = "";
      if (!f) return;
      const compressed = await compressArticleImage(f, 200_000, 720);
      if (compressed.thumbUrl || compressed.dataUrl) {
        customCoverRaw = compressed.thumbUrl || compressed.dataUrl;
        await refreshBakedCoverPreview();
        renderStudioView();
      }
    });

    // ---- Stage 1 Studio Controls ----
    $("kr-xhs-studio-back-btn")?.addEventListener("click", () => {
      // If came from Publish page with work, return to Publish; otherwise close back to Entry Sheet
      if (($("kr-gc-title")?.value || "").trim() || ($("kr-gc-article-body")?.value || "").trim()) {
        showPublisherModalStep("publish");
      } else {
        requestClosePublisher();
      }
    });

    $("kr-xhs-studio-next-btn")?.addEventListener("click", async () => {
      const btn = $("kr-xhs-studio-next-btn");
      if (btn) {
        btn.disabled = true;
        btn.textContent = "处理中…";
      }
      try {
        await refreshBakedCoverPreview();
        showPublisherModalStep("publish");
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = "下一步";
        }
      }
    });

    $("kr-xhs-video-scrub")?.addEventListener("input", (ev) => {
      seekScrubFrame(ev.target.value);
    });
    $("kr-xhs-pick-cover-btn")?.addEventListener("click", () => {
      $("kr-gc-custom-cover-file")?.click();
    });

    document.querySelectorAll("#kr-xhs-filter-bar [data-xhs-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (createKind !== "article" || !pendingArticleImages[studioIdx]) return;
        pendingArticleImages[studioIdx].filter = btn.dataset.xhsFilter || "none";
        renderStudioView();
      });
    });

    document.querySelectorAll("#kr-xhs-sticker-styles [data-st-style]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stickerStyle = btn.dataset.stStyle || "none";
        if (stickerStyle !== "none" && !stickerText) {
          const ttl = ($("kr-gc-title")?.value || "").trim();
          if (ttl) {
            stickerText = ttl.slice(0, 14);
            if ($("kr-xhs-sticker-text")) $("kr-xhs-sticker-text").value = stickerText;
          }
        }
        syncStickerPreview();
        if (stickerStyle !== "none") $("kr-xhs-sticker-text")?.focus();
      });
    });

    $("kr-xhs-sticker-text")?.addEventListener("input", (ev) => {
      stickerText = ev.target.value || "";
      syncStickerPreview();
    });

    // ---- Stage 2 Publish Page Controls ----
    $("kr-xhs-pub-back-btn")?.addEventListener("click", () => {
      if ((createKind === "article" && pendingArticleImages.length) || (createKind === "video" && pendingVideoFile)) {
        showPublisherModalStep("studio");
      } else {
        requestClosePublisher();
      }
    });
    $("kr-xhs-pub-backdrop")?.addEventListener("click", requestClosePublisher);

    $("kr-xhs-exit-cancel")?.addEventListener("click", () => {
      if ($("kr-xhs-exit-sheet")) $("kr-xhs-exit-sheet").hidden = true;
    });
    $("kr-xhs-exit-stay")?.addEventListener("click", () => {
      if ($("kr-xhs-exit-sheet")) $("kr-xhs-exit-sheet").hidden = true;
    });
    $("kr-xhs-exit-save")?.addEventListener("click", () => {
      saveCurrentDraft(false);
      releaseScrubVideo();
      KR()?.closeModal?.("kr-guide-create-modal");
    });
    $("kr-xhs-exit-discard")?.addEventListener("click", () => {
      releaseScrubVideo();
      KR()?.closeModal?.("kr-guide-create-modal");
    });

    $("kr-gc-draft-btn")?.addEventListener("click", () => {
      saveCurrentDraft(false);
      releaseScrubVideo();
      KR()?.closeModal?.("kr-guide-create-modal");
    });

    $("kr-xhs-preview-btn")?.addEventListener("click", async () => {
      await refreshBakedCoverPreview();
      renderPreviewOverlay();
    });
    $("kr-xhs-preview-close-btn")?.addEventListener("click", () => {
      if ($("kr-xhs-preview-overlay")) $("kr-xhs-preview-overlay").hidden = true;
    });

    $("kr-gc-title")?.addEventListener("input", syncTitleCounter);

    // Quick Bar: #话题 | @TA | Emoji dividers
    $("kr-gc-topic-btn")?.addEventListener("click", () => {
      const row = $("kr-gc-custom-tag-row");
      if (row) {
        row.hidden = false;
        $("kr-gc-custom-tag-in")?.focus();
      }
    });
    $("kr-gc-at-btn")?.addEventListener("click", () => {
      const myRole = KR()?.state?.viewer?.role || "him";
      const partnerName = myRole === "her"
        ? (KR()?.roleName ? KR().roleName("him") : "振国")
        : (KR()?.roleName ? KR().roleName("her") : "娜娜");
      insertAtTextareaCursor(`@${partnerName} `);
    });
    document.querySelectorAll(".kr-xhs-emoji-rail [data-ins-emo]").forEach((btn) => {
      btn.addEventListener("click", () => insertAtTextareaCursor(btn.dataset.insEmo || ""));
    });

    const addCustomTagNow = () => {
      const inp = $("kr-gc-custom-tag-in");
      if (!inp) return;
      const val = inp.value.trim();
      if (val) {
        addTopicTag(val);
        inp.value = "";
      }
    };
    $("kr-gc-custom-tag-add")?.addEventListener("click", addCustomTagNow);
    $("kr-gc-custom-tag-in")?.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        addCustomTagNow();
      }
    });

    // Flat Xiaohongshu Accordion Cells (归属频道 / 跟练时长 / 高级选项)
    const toggleCell = (key) => {
      ["cat", "dur", "adv"].forEach((k) => {
        const exp = $(`kr-xhs-expand-${k}`);
        const cell = $(`kr-xhs-cell-${k}`);
        if (!exp || !cell) return;
        const nextOpen = k === key ? exp.hidden : false;
        exp.hidden = !nextOpen;
        cell.classList.toggle("is-open", nextOpen);
      });
    };
    $("kr-xhs-cell-cat")?.addEventListener("click", () => toggleCell("cat"));
    $("kr-xhs-cell-dur")?.addEventListener("click", () => toggleCell("dur"));
    $("kr-xhs-cell-adv")?.addEventListener("click", () => toggleCell("adv"));

    document.querySelectorAll("#kr-xhs-cat-pills [data-cat-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if ($("kr-gc-category")) $("kr-gc-category").value = btn.dataset.catOpt || "posture";
        syncCategoryUI();
      });
    });
    document.querySelectorAll("#kr-xhs-dur-pills [data-dur-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if ($("kr-gc-dur-min")) $("kr-gc-dur-min").value = btn.dataset.durOpt || "8";
        syncDurationUI();
      });
    });
    $("kr-gc-dur-min")?.addEventListener("input", syncDurationUI);
    $("kr-gc-period")?.addEventListener("change", syncAdvancedUI);
    $("kr-gc-pinned")?.addEventListener("change", syncAdvancedUI);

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

    // ---- Final Xiaohongshu Publish Submit ----
    $("kr-guide-create-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const title = ($("kr-gc-title")?.value || "").trim();
      const bodyRaw = ($("kr-gc-article-body")?.value || "").trim();
      const extUrl = ($("kr-gc-video-url")?.value || "").trim();

      if (!title) {
        KR()?.showToast?.("请先填写笔记标题", 2200);
        $("kr-gc-title")?.focus();
        return;
      }
      if (createKind === "video" && !pendingVideoFile && !extUrl) {
        KR()?.showToast?.("请选择本地视频或粘贴外部视频链接（也可点「改发图文」）", 2600);
        return;
      }

      const submitBtn = $("kr-gc-submit-btn");
      const progWrap = $("kr-gc-progress-wrap");
      const progFill = $("kr-gc-progress-fill");
      const prog = $("kr-gc-progress");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "正在发布…";
      }
      if (progWrap) progWrap.hidden = false;
      if (progFill) progFill.style.width = "18%";
      if (prog) prog.textContent = "正在处理封面与笔记素材…";

      try {
        const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
        await refreshBakedCoverPreview();

        // Bake per-image filters cleanly for multi-image graphic notes
        const articleSteps = [];
        if (createKind === "article" && pendingArticleImages.length) {
          const perImgMaxW = pendingArticleImages.length > 6 ? 880 : 1080;
          const perImgQ = pendingArticleImages.length > 6 ? 0.72 : 0.80;
          for (let i = 0; i < pendingArticleImages.length; i++) {
            const it = pendingArticleImages[i];
            const baked = await bakeImageCanvas(it.dataUrl, it.filter || "none", false, perImgMaxW, perImgQ);
            articleSteps.push({ title: "", desc: "", tip: "", imageData: baked });
          }
        }

        const mergedTags = extractMergedTags(bodyRaw);
        const firstLineSummary = bodyRaw.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || "";
        const resolvedCover = pendingCoverData || (createKind === "article" ? (pendingArticleImages[0]?.thumbUrl || pendingArticleImages[0]?.dataUrl || "") : "");

        const payload = {
          title,
          subtitle: firstLineSummary.slice(0, 120),
          category: $("kr-gc-category")?.value || (createKind === "article" ? "article" : "posture"),
          kind: createKind,
          durationSec: pendingVideoDur || Math.round((Number($("kr-gc-dur-min")?.value) || 0) * 60),
          coverData: resolvedCover,
          videoUrl: createKind === "video" ? extUrl : "",
          videoSource: pendingVideoFile ? "gdrive" : "url",
          articleBody: bodyRaw,
          steps: articleSteps,
          tags: mergedTags,
          isPeriodFriendly: Boolean($("kr-gc-period")?.checked),
          isPinned: Boolean($("kr-gc-pinned")?.checked)
        };

        if (progFill) progFill.style.width = pendingVideoFile ? "30%" : "75%";
        if (prog) prog.textContent = "正在写入笔记…";

        const res = await KR().apiFetch(`${base}/guides`, {
          method: "POST",
          body: JSON.stringify(payload)
        });
        if (!res.ok || !res.data?.guide) {
          KR()?.showToast?.(res?.data?.error || "发布笔记失败", 2600);
          return;
        }
        let created = res.data.guide;

        if (createKind === "video" && pendingVideoFile) {
          const totalMb = (pendingVideoFile.size / 1024 / 1024).toFixed(1);
          if (prog) prog.textContent = `正在上传视频 0% (0.0 / ${totalMb} MB)…`;
          const upRes = await uploadVideoWithProgress(
            `${base}/guides/${encodeURIComponent(created.id)}/upload-video?fileName=${encodeURIComponent(pendingVideoFile.name)}`,
            pendingVideoFile,
            (loadedBytes, totalBytes) => {
              const pct = Math.min(99, Math.round((loadedBytes / Math.max(1, totalBytes)) * 100));
              const curMb = (loadedBytes / 1024 / 1024).toFixed(1);
              if (progFill) progFill.style.width = `${Math.max(30, pct)}%`;
              if (prog) prog.textContent = `正在上传视频 ${pct}% (${curMb} / ${totalMb} MB)…`;
            }
          );
          if (!upRes.ok) {
            KR()?.showToast?.(upRes.data?.error || "视频上传未完成，可在详情页右上角「···」替换补传", 3400);
          } else if (upRes.data?.guide) {
            created = upRes.data.guide;
          }
        }

        if (progFill) progFill.style.width = "100%";
        clearSavedDraft();
        releaseScrubVideo();
        guides.unshift(created);
        saveGuidesSwr();
        updateGuideNavCount();
        renderGuidesGrid();
        KR()?.closeModal?.("kr-guide-create-modal");
        KR()?.showToast?.(`✦ 笔记已发布：「${created.title}」`, 2600);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "发布笔记";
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
