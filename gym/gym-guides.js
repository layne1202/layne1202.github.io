/**
 * 栖光运动间 · 「笔记」小红书风格双人万物与运动社区（双列瀑布流 + 点赞评论 + 双击红心 + 运动联动）
 */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const CAT_LABELS = {
    all: "发现",
    daily: "日常",
    workout: "打卡",
    follow: "跟练",
    life: "心愿",
    posture: "体态",
    stretch: "拉伸",
    period: "经期",
    core: "核心",
    cardio: "有氧",
    article: "图文"
  };
  const FOLLOW_CATS = new Set(["posture", "stretch", "period", "core", "cardio", "article"]);

  let guides = [];
  let loaded = false;
  let loading = false;
  let activeCat = "all";
  let currentGuide = null;
  let danmakuEnabled = true;
  let playbackRate = 1;
  let mirrored = false;
  let wakeLock = null;
  let wakeLockDesired = false;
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
  let pendingWorkoutRef = null;
  let pendingImportedGuideId = "";
  let pendingImportedVideoDriveId = "";
  let pendingImportedVideoSize = 0;
  let pendingImportedMediaIds = [];
  let pendingSourceRef = null;
  let importedDraft = null;
  let importBusy = false;
  let composerOpen = false;
  let replyTarget = null; // { id, role, name }
  let deepLinkHandled = false;
  let pickIntent = ""; // "entry-photo" | "append-photo" | "entry-video" | "replace-video"
  let videoObjUrl = "";
  let scrubVideoEl = null;
  let scrubTimeSec = 1;
  let scrubBusy = false;
  let pendingScrubSec = null;
  let lightboxImages = [];
  let lightboxIndex = 0;
  let deleteConfirmId = "";
  let activeDrawer = ""; // "" | "settings" | "danmaku"
  let gridDirty = false;
  let idleFetchHandle = 0;
  let idleFetchIsRic = false;
  const likeInFlight = new Set();
  const pinInFlight = new Set();
  const MAX_ARTICLE_IMAGES = 12;
  const MAX_VIDEO_BYTES = 95 * 1024 * 1024;
  const GUIDES_SWR_PREFIX = "kr-guides-swr-v2:";
  const XHS_DRAFT_PREFIX = "kr-xhs-guide-draft-v1:";
  const HOT_TOPICS = ["日常碎片", "今日打卡", "美食种草", "想和你一起", "骨盆回正", "睡前拉伸", "经期呵护", "体态蜕变", "好物分享"];
  const FILTER_CSS = {
    none: "none",
    warm: "saturate(1.18) sepia(0.11) brightness(1.04)",
    clear: "contrast(1.07) saturate(1.10) brightness(1.05)",
    film: "contrast(1.09) sepia(0.19) saturate(0.94)",
    soft: "brightness(1.06) contrast(0.95) saturate(1.06)"
  };
  const CAT_DISPLAY = {
    daily: "✨ 日常碎片",
    workout: "🔥 运动打卡",
    life: "📍 探店/心愿",
    posture: "🧘‍♀️ 体态跟练",
    stretch: "🌿 拉伸放松",
    period: "🌙 经期舒缓",
    core: "💪 核心燃脂",
    cardio: "🔥 有氧燃脂",
    article: "📖 图文干货"
  };
  const warmedVideoIds = new Set();

  function KR() {
    return window.KineticRoom;
  }

  function guidesSwrKey() {
    return `${GUIDES_SWR_PREFIX}${KR()?.myRole?.() || "him"}`;
  }

  function xhsDraftKey() {
    return `${XHS_DRAFT_PREFIX}${KR()?.myRole?.() || "him"}`;
  }

  function esc(s) {
    return KR()?.escapeHtml ? KR().escapeHtml(s) : String(s ?? "");
  }

  function safeImgSrc(raw) {
    if (typeof raw !== "string") return "";
    const s = raw.trim();
    if (!s) return "";
    if (/^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return esc(s);
    if (/^\/api\/journal\/withnana\/gym\/guides\/media\/[A-Za-z0-9_-]+(?:\?[A-Za-z0-9_=&.-]*)?$/.test(s)) return esc(s);
    if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return esc(s);
    return "";
  }

  function safeHrefUrl(raw) {
    if (typeof raw !== "string") return "";
    const s = raw.trim();
    if (!s) return "";
    if (/^(?:https?:\/\/|\/)[^\s"'<>]+$/i.test(s)) return esc(s);
    return "";
  }

  function formatXhsBodyHtml(raw) {
    const safe = esc(raw || "");
    if (!safe) return "";
    return safe
      .replace(/(#[^\s#@]{1,24})/g, '<span class="kr-xhs-inline-tag">$1</span>')
      .replace(/(@(?:娜娜|振国|王振国))/g, '<span class="kr-xhs-inline-tag">$1</span>');
  }

  function relTimeNote(iso) {
    if (!iso) return "刚刚";
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return "";
    const sec = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (sec < 60) return "刚刚";
    if (sec < 3600) return `${Math.floor(sec / 60)}分钟前`;
    if (sec < 86400) return `${Math.floor(sec / 3600)}小时前`;
    if (sec < 86400 * 7) return `${Math.floor(sec / 86400)}天前`;
    return new Date(ms + 8 * 3600 * 1000).toISOString().slice(5, 10);
  }

  function isFollowAlongNote(g) {
    if (!g) return false;
    if (g.workoutRef?.isFollowAlong) return true;
    return FOLLOW_CATS.has(g.category) && (g.kind === "video" || Number(g.durationSec) > 0 || Number(g.completedCount) > 0);
  }

  function heartSvg(filled, size = 14) {
    return filled
      ? `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`
      : `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
  }

  function spawnDoubleTapHeart(x, y) {
    const el = document.createElement("div");
    el.className = "kr-xhs-dbl-heart";
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.innerHTML = heartSvg(true, 76);
    document.body.appendChild(el);
    try { navigator.vibrate?.(15); } catch {}
    setTimeout(() => el.remove(), 820);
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

  function loadGuidesSwr(shouldRender = true) {
    try {
      const raw = localStorage.getItem(guidesSwrKey());
      if (!raw) return false;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length) {
        guides = arr;
        updateGuideNavCount();
        if (shouldRender) renderGuidesGrid();
        else gridDirty = true;
        renderTodayNotesRail();
        return true;
      }
    } catch {}
    return false;
  }

  function saveGuidesSwr() {
    try {
      const compact = guides.slice(0, 40).map((g) => ({
        ...g,
        coverData:
          typeof g.coverData === "string" &&
          (/^\/api\/|^https?:\/\//i.test(g.coverData) || g.coverData.length <= 55000)
            ? g.coverData
            : "",
        steps: Array.isArray(g.steps)
          ? g.steps.map((s) => {
              const img = typeof s?.imageData === "string" ? s.imageData : "";
              const isUrl = /^\/api\/|^https?:\/\//i.test(img);
              return {
                ...s,
                imageData: isUrl ? img : "",
                ...(img && !isUrl ? { hasImage: true } : {})
              };
            })
          : []
      }));
      localStorage.setItem(guidesSwrKey(), JSON.stringify(compact));
    } catch {}
  }

  function clearIdleGuideFetch() {
    if (!idleFetchHandle) return;
    if (idleFetchIsRic && typeof cancelIdleCallback === "function") {
      try { cancelIdleCallback(idleFetchHandle); } catch {}
    } else {
      clearTimeout(idleFetchHandle);
    }
    idleFetchHandle = 0;
    idleFetchIsRic = false;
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
      renderTodayNotesRail();
      checkDeepLinkNote();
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
        renderTodayNotesRail();
        if (currentGuide) {
          const fresh = guides.find((g) => g.id === currentGuide.id);
          if (fresh) {
            const playerModal = $("kr-guide-player-modal");
            const v = $("kr-guide-video-el");
            const isVideoPlaying = Boolean(v && !v.paused && !v.ended);
            currentGuide = fresh;
            if (playerModal && !playerModal.hidden && !isVideoPlaying && !composerOpen && !activeDrawer) {
              openGuidePlayer(fresh);
            } else if (playerModal && !playerModal.hidden) {
              renderCommentsSection();
              renderBottomBar();
            }
          }
        }
        checkDeepLinkNote();
        const pinnedVid = guides.find((g) => g.isPinned && g.streamUrl);
        if (pinnedVid) prewarmVideoEdge(pinnedVid);
      }
    } finally {
      loading = false;
    }
  }

  function checkDeepLinkNote() {
    if (deepLinkHandled || !guides.length) return;
    try {
      const wantId = new URLSearchParams(window.location.search).get("note");
      if (!wantId) return;
      const target = guides.find((g) => g.id === wantId);
      if (target) {
        deepLinkHandled = true;
        KR()?.switchTab?.("guides");
        setTimeout(() => openGuidePlayer(target), 120);
      }
    } catch {}
  }

  function renderTodayNotesRail() {
    // Homepage ("此刻") stays pure workout rhythm & check-in stream — notes live strictly in the "笔记" tab.
  }

  function patchCardLikeUi(guideId, liked, likeCount) {
    const grid = $("kr-guides-grid");
    if (!grid) return;
    const btn = grid.querySelector(`[data-card-like="${CSS.escape(guideId)}"]`);
    if (!btn) {
      gridDirty = true;
      return;
    }
    btn.classList.toggle("is-liked", Boolean(liked));
    btn.innerHTML = `${heartSvg(Boolean(liked), 13)}<span>${likeCount || "赞"}</span>`;
    if (liked) {
      btn.classList.remove("is-popping");
      void btn.offsetWidth;
      btn.classList.add("is-popping");
    }
  }

  async function toggleGuideLike(guideId, forceLike = null, btnEl = null) {
    const g = guides.find((x) => x.id === guideId) || (currentGuide?.id === guideId ? currentGuide : null);
    if (!g || likeInFlight.has(guideId)) return;
    const myRole = KR()?.myRole?.() || "him";
    const wasLiked = Boolean(g.likedByMe);
    const nextLiked = typeof forceLike === "boolean" ? forceLike : !wasLiked;
    if (nextLiked === wasLiked) {
      if (nextLiked && btnEl) {
        btnEl.classList.remove("is-popping");
        void btnEl.offsetWidth;
        btnEl.classList.add("is-popping");
      }
      return;
    }

    // Snapshot prior like state so failed requests roll back cleanly
    const prevLikedRoles = Array.isArray(g.likedRoles) ? [...g.likedRoles] : [];
    const prevLikedByMe = Boolean(g.likedByMe);
    const prevLikeCount = Number(g.likeCount) || 0;

    // Optimistic UI update (<5ms instant feedback, patching button in place without rebuilding the waterfall!)
    likeInFlight.add(guideId);
    const roles = new Set(prevLikedRoles);
    if (nextLiked) roles.add(myRole);
    else roles.delete(myRole);
    g.likedRoles = Array.from(roles);
    g.likedByMe = nextLiked;
    g.likeCount = g.likedRoles.length;
    if (currentGuide?.id === guideId) {
      currentGuide.likedRoles = g.likedRoles;
      currentGuide.likedByMe = g.likedByMe;
      currentGuide.likeCount = g.likeCount;
      renderBottomBar();
      const mutEl = $("kr-xhs-detail-mutual");
      if (mutEl) mutEl.hidden = g.likeCount < 2;
    }
    saveGuidesSwr();
    patchCardLikeUi(guideId, g.likedByMe, g.likeCount);
    renderTodayNotesRail();

    const rollbackLike = (errMsg) => {
      g.likedRoles = prevLikedRoles;
      g.likedByMe = prevLikedByMe;
      g.likeCount = prevLikeCount;
      if (currentGuide?.id === guideId) {
        currentGuide.likedRoles = prevLikedRoles;
        currentGuide.likedByMe = prevLikedByMe;
        currentGuide.likeCount = prevLikeCount;
        renderBottomBar();
        const mutEl = $("kr-xhs-detail-mutual");
        if (mutEl) mutEl.hidden = g.likeCount < 2;
      }
      saveGuidesSwr();
      patchCardLikeUi(guideId, prevLikedByMe, prevLikeCount);
      renderTodayNotesRail();
      KR()?.showToast?.(errMsg || "点赞同步失败，请稍后重试", 2000);
    };

    try {
      const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
      const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(guideId)}/like`, {
        method: "POST",
        body: JSON.stringify({ liked: nextLiked })
      });
      if (res?.ok && typeof res.data?.likeCount === "number") {
        g.likedByMe = Boolean(res.data.liked);
        g.likeCount = res.data.likeCount;
        g.likedRoles = Array.isArray(res.data.likedRoles) ? res.data.likedRoles : g.likedRoles;
        if (currentGuide?.id === guideId) {
          currentGuide.likedByMe = g.likedByMe;
          currentGuide.likeCount = g.likeCount;
          currentGuide.likedRoles = g.likedRoles;
          renderBottomBar();
          const mutEl = $("kr-xhs-detail-mutual");
          if (mutEl) mutEl.hidden = g.likeCount < 2;
        }
        saveGuidesSwr();
        patchCardLikeUi(guideId, g.likedByMe, g.likeCount);
        renderTodayNotesRail();
      } else {
        rollbackLike(res?.data?.error);
      }
    } catch {
      rollbackLike("网络异常，点赞未能保存");
    } finally {
      likeInFlight.delete(guideId);
    }
  }

  function updateGuideNavCount() {
    const cntEl = $("kr-nav-guides-cnt");
    if (cntEl) cntEl.textContent = String(guides.length);
  }

  /* ==================== 1. XHS 2-COLUMN WATERFALL MASONRY RENDER ==================== */
  function getMasonryColCount() {
    const w = window.innerWidth || document.documentElement?.clientWidth || 390;
    if (w >= 1080) return 4;
    if (w >= 720) return 3;
    return 2;
  }

  let lastRenderedColCount = 0;

  function pickCardRatioClass(g, hasCover) {
    const isVid = g.kind !== "article";
    const key = String(g.id || g.title || "");
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = (hash * 31 + key.charCodeAt(i)) | 0;
    }
    const bucket = Math.abs(hash) % 5;
    if (hasCover) {
      if (isVid) return bucket < 2 ? "is-tall" : "is-wide";
      return bucket === 4 ? "is-square" : "is-tall";
    }
    return bucket < 2 ? "is-tall" : bucket < 4 ? "is-square" : "is-wide";
  }

  function renderGuideCardHtml(g, _idx, explicitRatioClass = "") {
    const isVid = g.kind !== "article";
    const au = authorInfo(g.authorRole);
    const stepImgs = Array.isArray(g.steps) ? g.steps.filter((s) => s?.imageData).map((s) => s.imageData) : [];
    const stepImgCount = Array.isArray(g.steps) ? g.steps.filter((s) => s?.imageData || s?.hasImage).length : 0;
    const coverImg = g.coverData || stepImgs[0] || "";
    const multiCount = !isVid ? Math.max(stepImgCount, g.coverData ? 1 : 0) : 0;
    const likeCnt = Number(g.likeCount) || 0;
    const cmtCnt = Number(g.commentCount) || (Array.isArray(g.comments) ? g.comments.length : 0);
    const wkRef = g.workoutRef;
    const safeCover = safeImgSrc(coverImg);
    const ratioClass = explicitRatioClass || pickCardRatioClass(g, Boolean(safeCover));
    const fallbackTheme = isVid
      ? "is-video"
      : (g.isPeriodFriendly || g.category === "period")
        ? "is-period"
        : g.category === "stretch"
          ? "is-stretch"
          : g.category === "core" || g.category === "workout"
            ? "is-core"
            : "";
    const catShort = CAT_LABELS[g.category] || (isVid ? "视频" : "笔记");
    const fallbackKicker = `${catShort} · ${isVid ? "VIDEO" : "NOTE"}`;

    return `
      <article class="kr-xhs-card" data-guide-open="${esc(g.id)}">
        <div class="kr-xhs-cover ${ratioClass}">
          ${
            safeCover
              ? `<img src="${safeCover}" alt="${esc(g.title)}" loading="lazy" decoding="async" data-fb-theme="${fallbackTheme}${g.isPinned ? " has-pin" : ""}" data-fb-kicker="${esc(fallbackKicker)}">`
              : `<div class="kr-xhs-poster-fallback ${fallbackTheme}${g.isPinned ? " has-pin" : ""}">
                   <span class="kr-xhs-poster-kicker">${esc(fallbackKicker)}</span>
                   <div class="kr-xhs-poster-title">${esc(g.title)}</div>
                   <span class="kr-xhs-poster-foot">${wkRef?.title ? `${esc(wkRef.icon || "⚡")} ${wkRef.durationMin ? `${wkRef.durationMin}m · ` : ""}${esc(wkRef.title)}` : (g.isPeriodFriendly ? "经期友好" : "双人笔记")}</span>
                 </div>`
          }
          ${g.isPinned ? `<span class="kr-xhs-pin-dot">置顶</span>` : ""}
          ${isVid ? `<span class="kr-xhs-play-dot" aria-hidden="true">▶</span>` : (multiCount > 1 ? `<span class="kr-xhs-multi-dot" aria-hidden="true">🖼 ${multiCount}</span>` : "")}
          ${safeCover && wkRef?.title ? `<span class="kr-xhs-wk-pill">${esc(wkRef.icon || "⚡")} ${wkRef.durationMin ? `${wkRef.durationMin}m ` : ""}${esc(wkRef.title)}</span>` : ""}
          ${isVid && g.durationSec > 0 ? `<span class="kr-xhs-dur">${fmtSec(g.durationSec)}</span>` : ""}
        </div>
        <div class="kr-xhs-card-body">
          <h3 class="kr-xhs-card-title">${esc(g.title)}</h3>
          <div class="kr-xhs-card-meta">
            <span class="kr-xhs-author-mini">
              <span class="kr-xhs-mini-av${au.isHer ? " is-her" : ""}">${esc(au.initial)}</span>
              <span>${esc(au.name)}</span>
              ${g.sourceRef?.platform ? `<em class="kr-xhs-src-micro" title="导入自${g.sourceRef.platform === "xhs" ? "小红书" : " X"}">${g.sourceRef.platform === "xhs" ? "📕" : "𝕏"}</em>` : ""}
            </span>
            <span class="kr-xhs-card-stats">
              ${cmtCnt > 0 ? `<span class="kr-xhs-cmt-mini" title="${cmtCnt} 条评论">💬 ${cmtCnt}</span>` : ""}
              <button type="button" class="kr-xhs-like-mini${g.likedByMe ? " is-liked" : ""}" data-card-like="${esc(g.id)}" aria-label="点赞" title="点赞笔记">
                ${heartSvg(Boolean(g.likedByMe), 13)}
                <span>${likeCnt || "赞"}</span>
              </button>
            </span>
          </div>
        </div>
      </article>
    `;
  }

  function renderGuidesGrid() {
    const viewEl = $("kr-view-guides");
    const grid = $("kr-guides-grid");
    if (!grid) return;
    if (viewEl && viewEl.hidden) {
      gridDirty = true;
      return;
    }
    gridDirty = false;

    const filtered = guides
      .filter((g) => {
        if (activeCat === "all") return true;
        if (activeCat === "period") return Boolean(g.isPeriodFriendly || g.category === "period");
        if (activeCat === "follow") return FOLLOW_CATS.has(g.category);
        if (activeCat === "workout") return g.category === "workout" || Boolean(g.workoutRef && !g.workoutRef.isFollowAlong);
        if (activeCat === "article") return g.kind === "article" || g.category === "article";
        return g.category === activeCat;
      })
      .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    if (!filtered.length) {
      grid.innerHTML = `
        <div class="kr-guide-empty">
          <p style="margin:0 0 6px;font-size:1.35rem;">📕</p>
          <strong>${guides.length ? "这个频道还没有笔记哦" : "还没有发布第一篇双人笔记"}</strong>
          <p style="margin:6px 0 0;font-size:0.78rem;">点右上角「+ 发布」，分享生活碎片、美食心愿、运动打卡或跟练视频</p>
        </div>
      `;
      return;
    }

    // Shortest-column masonry balancing weighted by card aspect ratio + estimated title height
    const colCount = getMasonryColCount();
    lastRenderedColCount = colCount;
    const cols = Array.from({ length: colCount }, () => []);
    const colHeights = new Array(colCount).fill(0);
    const RATIO_WEIGHT = { "is-tall": 1.33, "is-square": 1.0, "is-wide": 0.75 };
    filtered.forEach((g, idx) => {
      const stepImgs = Array.isArray(g.steps) ? g.steps.filter((s) => s?.imageData) : [];
      const hasCover = Boolean(safeImgSrc(g.coverData || stepImgs[0]?.imageData || ""));
      const ratioClass = pickCardRatioClass(g, hasCover);
      let minCol = 0;
      for (let c = 1; c < colCount; c++) {
        if (colHeights[c] < colHeights[minCol]) minCol = c;
      }
      cols[minCol].push(renderGuideCardHtml(g, idx, ratioClass));
      const titleLines = Math.min(2, Math.max(1, Math.ceil(Array.from(String(g.title || "")).length / 12)));
      colHeights[minCol] += (RATIO_WEIGHT[ratioClass] || 1.0) + 0.36 + titleLines * 0.14;
    });

    grid.innerHTML = cols
      .map((cards) => `<div class="kr-guides-col">${cards.join("")}</div>`)
      .join("");

    grid.querySelectorAll(".kr-xhs-cover img").forEach((img) => {
      img.onerror = () => {
        if (img.dataset.fallbackDone) return;
        img.dataset.fallbackDone = "1";
        const fb = document.createElement("div");
        fb.className = `kr-xhs-poster-fallback ${img.dataset.fbTheme || ""}`;
        fb.innerHTML = `<span class="kr-xhs-poster-kicker">${esc(img.dataset.fbKicker || "NOTE")}</span><div class="kr-xhs-poster-title">${esc(img.alt || "")}</div><span class="kr-xhs-poster-foot">双人笔记</span>`;
        img.replaceWith(fb);
      };
    });

    grid.querySelectorAll("[data-card-like]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        toggleGuideLike(btn.dataset.cardLike, null, btn);
      });
    });

    grid.querySelectorAll("[data-guide-open]").forEach((card) => {
      const g = guides.find((x) => x.id === card.dataset.guideOpen);
      if (g?.streamUrl) {
        card.addEventListener("pointerenter", () => prewarmVideoEdge(g), { once: true, passive: true });
        card.addEventListener("touchstart", () => prewarmVideoEdge(g), { once: true, passive: true });
      }
      card.addEventListener("click", (ev) => {
        if (ev.target.closest("[data-card-like]")) return;
        if (g) openGuidePlayer(g);
      });
    });
  }

  /* ==================== 2. WAKE LOCK & FLOATING DANMAKU ==================== */
  function releaseWakeLock(clearDesired = true) {
    if (clearDesired) wakeLockDesired = false;
    if (wakeLock) {
      wakeLock.release().catch(() => {});
      wakeLock = null;
    }
  }

  async function acquireWakeLock(silent = false) {
    if (!("wakeLock" in navigator)) {
      if (!silent) KR()?.showToast?.("当前浏览器暂不支持自动常亮", 2200);
      return false;
    }
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      if (!silent) KR()?.showToast?.("☀️ 已开启屏幕常亮，跟练不息屏", 2000);
      wakeLock.addEventListener("release", () => {
        wakeLock = null;
        if (activeDrawer === "settings") renderDrawer();
      });
      if (activeDrawer === "settings") renderDrawer();
      return true;
    } catch {
      if (!silent) KR()?.showToast?.("未能开启常亮，请保持页面在前台", 2200);
      return false;
    }
  }

  async function toggleWakeLock() {
    if (wakeLock || wakeLockDesired) {
      releaseWakeLock(true);
      KR()?.showToast?.("已关闭屏幕常亮", 1600);
      if (activeDrawer === "settings") renderDrawer();
      return;
    }
    wakeLockDesired = true;
    const ok = await acquireWakeLock(false);
    if (!ok) wakeLockDesired = false;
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
    if (file.size > MAX_VIDEO_BYTES) {
      KR()?.showToast?.(`视频体积 ${(file.size / 1024 / 1024).toFixed(1)} MB 超过 95 MB 上限，请压缩后再试`, 2800);
      return;
    }
    const targetId = currentGuide.id;
    closeDrawer();
    const prog = $("kr-guide-bind-progress");
    if (prog) prog.textContent = `正在提取封面并上传 ${file.name} (${(file.size / 1024 / 1024).toFixed(1)} MB)…`;
    try {
      const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
      const meta = await captureVideoMeta(file).catch(() => ({ durationSec: 0, coverData: "" }));
      if (meta.coverData || meta.durationSec > 0) {
        await KR().apiFetch(`${base}/guides/${encodeURIComponent(targetId)}`, {
          method: "PUT",
          body: JSON.stringify({
            ...(meta.coverData ? { coverData: meta.coverData } : {}),
            ...(meta.durationSec > 0 ? { durationSec: meta.durationSec } : {})
          })
        }).catch(() => {});
      }
      const upRes = await fetch(
        `${base}/guides/${encodeURIComponent(targetId)}/upload-video?fileName=${encodeURIComponent(file.name)}`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": file.type || "video/mp4" },
          body: file
        }
      );
      const upData = await upRes.json().catch(() => null);
      if (upRes.ok && upData?.ok && upData.guide) {
        const idx = guides.findIndex((x) => x.id === targetId);
        if (idx !== -1) guides[idx] = upData.guide;
        saveGuidesSwr();
        renderGuidesGrid();
        if (currentGuide?.id === targetId) {
          currentGuide = upData.guide;
          openGuidePlayer(currentGuide);
        }
        KR()?.showToast?.("🎬 视频已更新，点开即可秒播跟练！", 2800);
      } else if (currentGuide?.id === targetId) {
        const curProg = $("kr-guide-bind-progress");
        if (curProg) curProg.textContent = upData?.error || "上传失败，请重试";
      }
    } catch {
      if (currentGuide?.id === targetId) {
        const curProg = $("kr-guide-bind-progress");
        if (curProg) curProg.textContent = "网络波动导致上传中断，请重试";
      }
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
                   <button type="button" class="kr-guide-ctrl-btn" id="kr-guide-dm-manage">💌 时间轴弹幕 (${(currentGuide.notes || []).length})</button>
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
      dr.querySelector("#kr-guide-dm-manage")?.addEventListener("click", () => {
        openDrawer("danmaku");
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
        const targetId = currentGuide.id;
        const existingSteps = Array.isArray(currentGuide.steps) ? [...currentGuide.steps] : [];
        const hadCover = Boolean(currentGuide.coverData);
        closeDrawer();
        const room = Math.max(0, MAX_ARTICLE_IMAGES - existingSteps.length);
        if (room <= 0) {
          KR()?.showToast?.(`每篇图文最多支持 ${MAX_ARTICLE_IMAGES} 张图片`, 2200);
          return;
        }
        const chosenFiles = files.slice(0, room);
        const prog = $("kr-guide-bind-progress");
        if (prog) prog.textContent = `正在压缩并追加 ${chosenFiles.length} 张高清图片…`;
        const existingBytes = existingSteps.reduce(
          (sum, st) => sum + (typeof st?.imageData === "string" && st.imageData.startsWith("data:") ? st.imageData.length : 0),
          0
        );
        const remainingBudget = Math.max(120_000, 1_550_000 - existingBytes);
        const perImgBudget = Math.min(230_000, Math.floor(remainingBudget / Math.max(1, chosenFiles.length)));
        const newSteps = [];
        for (const f of chosenFiles) {
          const item = await compressArticleImage(f, perImgBudget);
          if (item?.dataUrl) newSteps.push({ title: "", desc: "", tip: "", imageData: item.dataUrl });
        }
        if (!newSteps.length) {
          if (currentGuide?.id === targetId && $("kr-guide-bind-progress")) $("kr-guide-bind-progress").textContent = "";
          KR()?.showToast?.("未能读取所选图片，请重试", 2200);
          return;
        }
        const mergedSteps = [...existingSteps, ...newSteps].slice(0, MAX_ARTICLE_IMAGES);
        const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
        const newCover = !hadCover && newSteps[0] ? (await compressArticleImage(chosenFiles[0], 45_000, 480))?.dataUrl || "" : "";
        const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(targetId)}`, {
          method: "PUT",
          body: JSON.stringify({
            steps: mergedSteps,
            ...(newCover ? { coverData: newCover } : {})
          })
        });
        if (res?.ok && res.data?.guide) {
          const idx = guides.findIndex((x) => x.id === targetId);
          if (idx !== -1) guides[idx] = res.data.guide;
          saveGuidesSwr();
          renderGuidesGrid();
          if (currentGuide?.id === targetId) {
            currentGuide = res.data.guide;
            openGuidePlayer(currentGuide);
          }
          KR()?.showToast?.(`🖼 已追加 ${newSteps.length} 张图片，共 ${mergedSteps.length} 张`, 2400);
        } else if (currentGuide?.id === targetId) {
          const curProg = $("kr-guide-bind-progress");
          if (curProg) curProg.textContent = res?.data?.error || "追加图片失败，可减少单次张数重试";
        }
      });
      dr.querySelector("#kr-guide-del-btn")?.addEventListener("click", async (ev) => {
        const btn = ev.currentTarget;
        if (btn.disabled) return;
        if (deleteConfirmId !== currentGuide.id) {
          deleteConfirmId = currentGuide.id;
          btn.textContent = "再点一次确认删除";
          return;
        }
        btn.disabled = true;
        try {
          const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
          const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}`, { method: "DELETE" });
          if (res.ok) {
            guides = guides.filter((x) => x.id !== currentGuide.id);
            saveGuidesSwr();
            updateGuideNavCount();
            renderGuidesGrid();
            renderTodayNotesRail();
            closeGuidePlayer();
            KR()?.showToast?.("已删除这篇笔记", 2000);
          }
        } finally {
          btn.disabled = false;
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
        const subBtn = ev.currentTarget.querySelector('button[type="submit"]');
        if (subBtn?.disabled) return;
        const txtEl = dr.querySelector("#kr-guide-note-text");
        const timeEl = dr.querySelector("#kr-guide-note-time");
        const text = (txtEl?.value || "").trim();
        if (!text || !currentGuide) return;
        const timeSec = isVid ? parseMmSs(timeEl?.value || "0") : 0;
        if (subBtn) subBtn.disabled = true;
        try {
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
        } finally {
          if (subBtn) subBtn.disabled = false;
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
          if (!nid || !currentGuide || btn.disabled) return;
          btn.disabled = true;
          try {
            const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
            const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}/notes/${encodeURIComponent(nid)}`, { method: "DELETE" });
            if (res.ok && Array.isArray(res.data?.notes)) {
              currentGuide.notes = res.data.notes;
              saveGuidesSwr();
              renderBottomBar();
              renderDrawer();
              KR()?.showToast?.("已删除", 1400);
            }
          } finally {
            btn.disabled = false;
          }
        });
      });
    }
  }

  /* ==================== 5. XHS STICKY BOTTOM SOCIAL BAR & COMMENT COMPOSER ==================== */
  async function submitGuideComment(rawText) {
    const text = String(rawText || "").trim();
    if (!text || !currentGuide) return false;
    const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
    const payload = {
      text,
      replyToId: replyTarget?.id || "",
      replyToRole: replyTarget?.role || ""
    };
    const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}/comments`, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    if (res.ok && Array.isArray(res.data?.comments)) {
      currentGuide.comments = res.data.comments;
      currentGuide.commentCount = res.data.commentCount ?? res.data.comments.length;
      const idx = guides.findIndex((x) => x.id === currentGuide.id);
      if (idx !== -1) {
        guides[idx].comments = currentGuide.comments;
        guides[idx].commentCount = currentGuide.commentCount;
      }
      composerOpen = false;
      replyTarget = null;
      saveGuidesSwr();
      renderGuidesGrid();
      renderTodayNotesRail();
      renderCommentsSection();
      renderBottomBar();
      KR()?.showToast?.("💬 评论已发出 ✦", 1600);
      return true;
    }
    KR()?.showToast?.(res?.data?.error || "评论发送失败", 2200);
    return false;
  }

  async function triggerFollowComplete(btn) {
    if (!currentGuide) return;
    if (btn) btn.disabled = true;
    try {
      const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
      const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}/complete`, { method: "POST" });
      if (res.ok) {
        if (res.data?.guide) {
          const idx = guides.findIndex((x) => x.id === currentGuide.id);
          if (idx !== -1) guides[idx] = res.data.guide;
          currentGuide = res.data.guide;
        }
        if (res.data?.workout) {
          if (KR()?.upsertWorkoutLocal) {
            KR().upsertWorkoutLocal(res.data.workout);
          } else if (KR()?.getState) {
            const st = KR().getState();
            if (Array.isArray(st.workouts)) st.workouts.unshift(res.data.workout);
            KR()?.recomputeClientSummary?.();
            KR()?.markTabsDirty?.("today", "logs");
          }
        }
        saveGuidesSwr();
        renderGuidesGrid();
        renderTodayNotesRail();
        renderBottomBar();
        const cntSpan = $("kr-xhs-follow-done-cnt");
        if (cntSpan) cntSpan.textContent = String(currentGuide.completedCount || 0);
        KR()?.spawnKineticConfetti?.();
        KR()?.showToast?.(`🎉 太棒了！已完成「${currentGuide.title}」并记入今日打卡`, 3000);
      } else {
        KR()?.showToast?.(res?.data?.error || "打卡失败，请重试", 2200);
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function openCommentComposer(replyObj = null) {
    replyTarget = replyObj;
    composerOpen = true;
    renderBottomBar();
    setTimeout(() => $("kr-xhs-cmt-input")?.focus(), 40);
  }

  function renderBottomBar() {
    const bar = $("kr-gp-bottom-bar");
    if (!bar || !currentGuide) return;

    if (composerOpen) {
      bar.innerHTML = `
        <form id="kr-xhs-composer-form" class="kr-xhs-composer-form">
          <div class="kr-xhs-composer-in-wrap">
            ${
              replyTarget
                ? `<span class="kr-xhs-reply-chip">回复 ${esc(replyTarget.name)}<button type="button" id="kr-xhs-clear-reply" aria-label="取消回复">×</button></span>`
                : ""
            }
            <input id="kr-xhs-cmt-input" type="text" maxlength="500" placeholder="${replyTarget ? `回复 ${esc(replyTarget.name)}…` : "说点什么，给 TA 点情绪价值…"}" autocomplete="off">
          </div>
          <button type="submit" class="kr-xhs-send-pill" id="kr-xhs-cmt-send">发送</button>
        </form>
      `;
      const clrReplyBtn = bar.querySelector("#kr-xhs-clear-reply");
      if (clrReplyBtn) {
        const keepFocus = (ev) => ev.preventDefault();
        clrReplyBtn.addEventListener("pointerdown", keepFocus);
        clrReplyBtn.addEventListener("mousedown", keepFocus);
        clrReplyBtn.addEventListener("click", () => {
          replyTarget = null;
          renderBottomBar();
          $("kr-xhs-cmt-input")?.focus();
        });
      }
      bar.querySelector("#kr-xhs-cmt-input")?.addEventListener("blur", () => {
        setTimeout(() => {
          const inp = $("kr-xhs-cmt-input");
          if (inp && !inp.value.trim() && document.activeElement !== $("kr-xhs-cmt-send")) {
            composerOpen = false;
            replyTarget = null;
            renderBottomBar();
          }
        }, 160);
      });
      bar.querySelector("#kr-xhs-composer-form")?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const inp = $("kr-xhs-cmt-input");
        const btn = $("kr-xhs-cmt-send");
        if (!inp || !inp.value.trim() || btn?.disabled) return;
        if (btn) btn.disabled = true;
        try {
          await submitGuideComment(inp.value);
        } finally {
          if (btn) btn.disabled = false;
        }
      });
      return;
    }

    const likeCnt = Number(currentGuide.likeCount) || 0;
    const liked = Boolean(currentGuide.likedByMe);
    const cmtCnt = Number(currentGuide.commentCount) || (Array.isArray(currentGuide.comments) ? currentGuide.comments.length : 0);
    const isFollow = isFollowAlongNote(currentGuide);

    bar.innerHTML = `
      <button type="button" class="kr-xhs-say-pill" id="kr-xhs-say-btn">✏️ 说点什么…</button>
      <button type="button" class="kr-xhs-act-btn${liked ? " is-liked" : ""}" id="kr-xhs-like-btn" title="点赞">
        ${heartSvg(liked, 18)}
        <span>${likeCnt || "赞"}</span>
      </button>
      <button type="button" class="kr-xhs-act-btn" id="kr-xhs-cmt-btn" title="查看与发表评论">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
        <span>${cmtCnt || "评论"}</span>
      </button>
      ${
        isFollow
          ? `<button type="button" class="kr-xhs-act-btn is-primary" id="kr-guide-complete-btn" title="完成跟练一键记入今日运动">
               <span>✦ 跟练</span>
               <span>${currentGuide.completedCount || 0}</span>
             </button>`
          : `<button type="button" class="kr-xhs-act-btn${currentGuide.isPinned ? " is-pinned" : ""}" id="kr-xhs-pin-btn" title="置顶收藏">
               <span>${currentGuide.isPinned ? "★" : "☆"}</span>
               <span>${currentGuide.isPinned ? "已置顶" : "置顶"}</span>
             </button>`
      }
    `;

    bar.querySelector("#kr-xhs-say-btn")?.addEventListener("click", () => openCommentComposer(null));
    bar.querySelector("#kr-xhs-like-btn")?.addEventListener("click", (ev) => {
      toggleGuideLike(currentGuide.id, null, ev.currentTarget);
    });
    bar.querySelector("#kr-xhs-cmt-btn")?.addEventListener("click", () => {
      $("kr-xhs-comments-sec")?.scrollIntoView({ behavior: "smooth", block: "start" });
      openCommentComposer(null);
    });
    bar.querySelector("#kr-guide-complete-btn")?.addEventListener("click", (ev) => triggerFollowComplete(ev.currentTarget));
    bar.querySelector("#kr-xhs-pin-btn")?.addEventListener("click", async () => {
      const targetId = currentGuide?.id;
      if (!targetId || pinInFlight.has(targetId)) return;
      pinInFlight.add(targetId);
      const prevPin = Boolean(currentGuide.isPinned);
      const nextPin = !prevPin;
      currentGuide.isPinned = nextPin;
      renderBottomBar();
      try {
        const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
        const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(targetId)}`, {
          method: "PUT",
          body: JSON.stringify({ isPinned: nextPin })
        });
        if (res?.ok && res.data?.guide) {
          const idx = guides.findIndex((x) => x.id === targetId);
          if (idx !== -1) guides[idx] = res.data.guide;
          if (currentGuide?.id === targetId) currentGuide = res.data.guide;
          guides.sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)) || String(b.createdAt).localeCompare(String(a.createdAt)));
          saveGuidesSwr();
          renderGuidesGrid();
          renderTodayNotesRail();
          if (currentGuide?.id === targetId) renderBottomBar();
          KR()?.showToast?.(nextPin ? "📌 已置顶到笔记最前" : "已取消置顶", 1600);
        } else {
          if (currentGuide?.id === targetId) {
            currentGuide.isPinned = prevPin;
            renderBottomBar();
          }
          KR()?.showToast?.(res?.data?.error || "置顶操作失败，请重试", 2000);
        }
      } catch {
        if (currentGuide?.id === targetId) {
          currentGuide.isPinned = prevPin;
          renderBottomBar();
        }
        KR()?.showToast?.("网络异常，置顶操作失败", 2000);
      } finally {
        pinInFlight.delete(targetId);
      }
    });
  }

  function renderCommentsSection() {
    const sec = $("kr-xhs-comments-sec");
    if (!sec || !currentGuide) return;
    const comments = Array.isArray(currentGuide.comments) ? currentGuide.comments : [];
    const myRole = KR()?.myRole?.() || "him";
    const isWorkoutish = currentGuide.category === "workout" || Boolean(currentGuide.workoutRef) || isFollowAlongNote(currentGuide);
    const quickChips = isWorkoutish
      ? ["🔥 太自律了！", "💪 核心超稳", "🧊 递杯冰水夸夸", "🏃‍♀️ 我也跟练打卡啦"]
      : ["🥰 太可爱了！", "🤤 下次一起去！", "📸 拍得真好看", "🫂 贴贴宝贝"];

    sec.innerHTML = `
      <div class="kr-xhs-cmt-head">
        <span>共 ${comments.length} 条评论</span>
        <span id="kr-xhs-detail-mutual" class="kr-xhs-mutual-like" ${Number(currentGuide.likeCount) >= 2 ? "" : "hidden"}>❤️ 双人同频喜爱</span>
      </div>
      <div class="kr-xhs-quick-replies">
        ${quickChips.map((q) => `<button type="button" class="kr-xhs-qreply-chip" data-quick-cmt="${esc(q)}">${esc(q)}</button>`).join("")}
      </div>
      <div class="kr-xhs-cmt-list">
        ${
          comments.length
            ? comments
                .map((c) => {
                  const au = authorInfo(c.authorRole);
                  const isNoteAuthor = c.authorRole === currentGuide.authorRole;
                  const canDel = c.authorRole === myRole || myRole === "him";
                  const replyToName = c.replyToRole ? authorInfo(c.replyToRole).name : "";
                  return `
                    <div class="kr-xhs-cmt-item" data-cmt-id="${esc(c.id)}">
                      <span class="kr-xhs-cmt-av${au.isHer ? " is-her" : ""}">${esc(au.initial)}</span>
                      <div class="kr-xhs-cmt-main">
                        <div class="kr-xhs-cmt-author">
                          <span>${esc(au.name)}</span>
                          ${isNoteAuthor ? `<em class="kr-xhs-author-pill">作者</em>` : ""}
                        </div>
                        <p class="kr-xhs-cmt-txt" data-reply-cmt="${esc(c.id)}" data-reply-role="${esc(c.authorRole)}" data-reply-name="${esc(au.name)}">${replyToName ? `<span class="kr-xhs-cmt-reply-to">回复 @${esc(replyToName)}：</span>` : ""}${formatXhsBodyHtml(c.text)}</p>
                        <div class="kr-xhs-cmt-foot">
                          <span>${esc(relTimeNote(c.createdAt))}</span>
                          <button type="button" class="kr-xhs-cmt-link" data-reply-cmt="${esc(c.id)}" data-reply-role="${esc(c.authorRole)}" data-reply-name="${esc(au.name)}">回复</button>
                          ${canDel ? `<button type="button" class="kr-xhs-cmt-link is-del" data-del-cmt="${esc(c.id)}">删除</button>` : ""}
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join("")
            : `<div class="kr-xhs-cmt-empty">还没有评论，点上方快捷气泡给 TA 留第一句暖心话吧 ✨</div>`
        }
      </div>
    `;

    sec.querySelectorAll("[data-quick-cmt]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (btn.disabled) return;
        btn.disabled = true;
        try {
          await submitGuideComment(btn.dataset.quickCmt);
        } finally {
          btn.disabled = false;
        }
      });
    });
    sec.querySelectorAll("[data-reply-cmt]").forEach((el) => {
      el.addEventListener("click", () => {
        openCommentComposer({
          id: el.dataset.replyCmt,
          role: el.dataset.replyRole,
          name: el.dataset.replyName
        });
      });
    });
    sec.querySelectorAll("[data-del-cmt]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const cid = btn.dataset.delCmt;
        if (!cid || !currentGuide || btn.disabled) return;
        btn.disabled = true;
        try {
          const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
          const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}/comments/${encodeURIComponent(cid)}`, {
            method: "DELETE"
          });
          if (res.ok && Array.isArray(res.data?.comments)) {
            currentGuide.comments = res.data.comments;
            currentGuide.commentCount = res.data.commentCount ?? res.data.comments.length;
            const idx = guides.findIndex((x) => x.id === currentGuide.id);
            if (idx !== -1) {
              guides[idx].comments = currentGuide.comments;
              guides[idx].commentCount = currentGuide.commentCount;
            }
            saveGuidesSwr();
            renderGuidesGrid();
            renderTodayNotesRail();
            renderCommentsSection();
            renderBottomBar();
            KR()?.showToast?.("已删除评论", 1400);
          }
        } finally {
          btn.disabled = false;
        }
      });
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
    composerOpen = false;
    replyTarget = null;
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
    if ($("kr-gp-cat-tag")) $("kr-gp-cat-tag").textContent = CAT_LABELS[guide.category] || "笔记";
    if ($("kr-gp-title")) $("kr-gp-title").textContent = guide.title;

    const isVid = guide.kind !== "article";
    const chapters = Array.isArray(guide.chapters) ? guide.chapters : [];
    const steps = Array.isArray(guide.steps) ? guide.steps : [];
    const tags = Array.isArray(guide.tags) ? guide.tags : [];

    // Collect crisp HD images for swipeable XHS graphic note carousel (prefer HD step images over 480px cover thumb)
    const slideImgs = [];
    if (!isVid) {
      steps.forEach((st) => {
        if (st?.imageData && safeImgSrc(st.imageData) && !slideImgs.includes(st.imageData)) slideImgs.push(st.imageData);
      });
      if (!slideImgs.length && guide.coverData && safeImgSrc(guide.coverData)) {
        slideImgs.push(guide.coverData);
      }
    }

    const safeStream = safeHrefUrl(guide.streamUrl);
    const safePoster = safeImgSrc(guide.coverData);
    const mediaHtml = isVid
      ? (safeStream
          ? `<div class="kr-guide-video-stage">
               <video id="kr-guide-video-el" src="${safeStream}" playsinline webkit-playsinline x-webkit-airplay="allow" controls preload="metadata" ${safePoster ? `poster="${safePoster}"` : ""}></video>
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
                     <img src="${safeImgSrc(src)}" alt="${esc(guide.title)} 图 ${i + 1}" decoding="async">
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

    const cleanSub = (guide.subtitle || "").trim();
    const cleanBody = (guide.articleBody || "").trim();
    const showBody = Boolean(cleanBody);
    const showSub = Boolean(cleanSub && (!showBody || !cleanBody.includes(cleanSub)));
    const wkRef = guide.workoutRef;
    const isFollow = isFollowAlongNote(guide);
    const myRole = KR()?.myRole?.() || "him";

    const wkEmbedHtml = wkRef && wkRef.title
      ? `<div class="kr-xhs-wk-embed">
           <div class="kr-xhs-wk-embed-left">
             <span class="kr-xhs-wk-embed-ico">${esc(wkRef.icon || "⚡")}</span>
             <div class="kr-xhs-wk-embed-copy">
               <strong>${esc(wkRef.title)}</strong>
               <small>${wkRef.durationMin ? `${wkRef.durationMin} 分钟` : ""}${wkRef.calories ? ` · ${wkRef.calories} kcal` : ""}${wkRef.workoutDate ? ` · ${esc(wkRef.workoutDate)}` : ""}</small>
             </div>
           </div>
           ${
             guide.authorRole !== myRole && wkRef.id
               ? `<button type="button" class="kr-xhs-wk-embed-cta" id="kr-xhs-join-linked-wk">🤝 合练同款</button>`
               : `<button type="button" class="kr-xhs-wk-embed-cta" id="kr-xhs-log-same-wk">⚡ 记同款</button>`
           }
         </div>`
      : "";

    const followStripHtml = isFollow
      ? `<div class="kr-xhs-follow-strip">
           <div class="kr-xhs-follow-info">
             <strong>🏃‍♀️ 跟练联动 · 练完自动同步今日运动打卡</strong>
             <small>${guide.durationSec > 0 ? `预计 ${Math.max(1, Math.round(guide.durationSec / 60))} 分钟 · ` : ""}双人已累计跟练 <b id="kr-xhs-follow-done-cnt">${guide.completedCount || 0}</b> 次</small>
           </div>
           <div class="kr-xhs-follow-acts">
             ${isVid ? `<button type="button" class="kr-xhs-mini-ghost" id="kr-xhs-inline-dm-btn">💌 弹幕 ${(guide.notes || []).length}</button>` : ""}
             <button type="button" class="kr-xhs-wk-embed-cta" id="kr-xhs-inline-complete-btn">✦ 完成跟练</button>
           </div>
         </div>`
      : "";

    const srcRef = guide.sourceRef;
    const safeSourceUrl = srcRef && srcRef.url ? safeHrefUrl(srcRef.url) : "";
    const sourceStripHtml = safeSourceUrl
      ? `<div class="kr-xhs-source-strip">
           <span class="kr-xhs-source-left">
             <span>${srcRef.platform === "xhs" ? "📕 来源 · 小红书" : "𝕏 来源 · X"}</span>
             ${srcRef.authorName ? `<span>@${esc(srcRef.authorName)}</span>` : (srcRef.authorHandle ? `<span>@${esc(srcRef.authorHandle)}</span>` : "")}
           </span>
           <span class="kr-xhs-source-acts">
             <button type="button" class="kr-xhs-copy-clean-btn" id="kr-xhs-copy-clean-btn">复制文案</button>
             <a class="kr-xhs-source-link" href="${safeSourceUrl}" target="_blank" rel="noopener noreferrer">原帖 ↗</a>
           </span>
         </div>`
      : "";

    bodyEl.innerHTML = `
      <div id="kr-xhs-media-hit">${mediaHtml}</div>
      <div id="kr-guide-bind-progress" class="kr-guide-upload-progress"></div>
      ${chaptersHtml}
      <article class="kr-xhs-article">
        <h2 class="kr-xhs-note-title">${esc(guide.title)}</h2>
        ${showSub ? `<p class="kr-xhs-note-sub">${formatXhsBodyHtml(guide.subtitle)}</p>` : ""}
        ${showBody ? `<p class="kr-xhs-note-sub">${formatXhsBodyHtml(guide.articleBody)}</p>` : ""}
        ${wkEmbedHtml}
        ${followStripHtml}
        ${stepsHtml}
        ${tagPills.length ? `<div class="kr-xhs-tags">${tagPills.map((t) => `<span class="kr-xhs-tag">#${esc(t)}</span>`).join("")}</div>` : ""}
        ${sourceStripHtml}
        <div class="kr-xhs-note-meta">
          <span>${esc(relTimeNote(guide.createdAt) || (isVid ? "视频笔记" : "图文笔记"))}</span>
          <span>· ${isVid ? "视频" : "图文"}</span>
          <span>· 双击画面可点赞 ♥</span>
        </div>
      </article>
      <section class="kr-xhs-comments-sec" id="kr-xhs-comments-sec"></section>
    `;

    bodyEl.querySelector("#kr-xhs-copy-clean-btn")?.addEventListener("click", async () => {
      const cleanCopy = [guide.title, guide.articleBody || guide.subtitle || ""].filter(Boolean).join("\n\n").trim();
      try {
        await navigator.clipboard.writeText(cleanCopy);
        KR()?.showToast?.("📋 已复制纯净笔记文案", 1800);
      } catch {
        KR()?.showToast?.("当前环境暂不支持自动复制，可长按文字拷贝", 2200);
      }
    });

    renderCommentsSection();
    renderBottomBar();

    // Double-tap / double-click media stage -> floating red heart + automatic Like!
    let singleTapTimer = null;
    const mediaHit = bodyEl.querySelector("#kr-xhs-media-hit");
    if (mediaHit) {
      let lastTapTs = 0;
      let touchStartPt = null;
      mediaHit.addEventListener("touchstart", (ev) => {
        const t = ev.touches?.[0];
        touchStartPt = t && ev.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
      }, { passive: true });
      mediaHit.addEventListener("dblclick", (ev) => {
        if (ev.target.closest("video")) return;
        if (singleTapTimer) {
          clearTimeout(singleTapTimer);
          singleTapTimer = null;
        }
        spawnDoubleTapHeart(ev.clientX || window.innerWidth / 2, ev.clientY || 260);
        toggleGuideLike(guide.id, true);
      });
      mediaHit.addEventListener("touchend", (ev) => {
        if (ev.target.closest("video")) {
          touchStartPt = null;
          return;
        }
        const t = ev.changedTouches?.[0];
        if (touchStartPt && t) {
          const dx = t.clientX - touchStartPt.x;
          const dy = t.clientY - touchStartPt.y;
          if (Math.hypot(dx, dy) > 12) {
            touchStartPt = null;
            lastTapTs = 0;
            return;
          }
        }
        touchStartPt = null;
        const now = Date.now();
        if (now - lastTapTs > 0 && now - lastTapTs < 290) {
          if (singleTapTimer) {
            clearTimeout(singleTapTimer);
            singleTapTimer = null;
          }
          lastTapTs = 0;
          spawnDoubleTapHeart(t?.clientX || window.innerWidth / 2, t?.clientY || 260);
          toggleGuideLike(guide.id, true);
          ev.preventDefault();
        } else {
          lastTapTs = now;
        }
      });
    }

    // Linked workout actions inside Note
    bodyEl.querySelector("#kr-xhs-join-linked-wk")?.addEventListener("click", () => {
      if (wkRef?.id && KR()?.joinPartnerWorkout) {
        closeGuidePlayer();
        KR().joinPartnerWorkout(wkRef.id);
      }
    });
    bodyEl.querySelector("#kr-xhs-log-same-wk")?.addEventListener("click", () => {
      closeGuidePlayer();
      KR()?.openWorkoutModal?.();
    });
    bodyEl.querySelector("#kr-xhs-inline-dm-btn")?.addEventListener("click", () => openDrawer("danmaku"));
    bodyEl.querySelector("#kr-xhs-inline-complete-btn")?.addEventListener("click", (ev) => triggerFollowComplete(ev.currentTarget));

    // Direct video bind (when course has no video yet)
    bodyEl.querySelector("#kr-guide-bind-video-in")?.addEventListener("change", (ev) => {
      const f = ev.target?.files?.[0];
      if (f) handleBindOrReplaceVideo(f);
    });

    // Swipe carousel indicator sync (throttled via requestAnimationFrame & clamped against iOS overscroll)
    const car = bodyEl.querySelector("#kr-xhs-carousel");
    if (car && slideImgs.length > 1) {
      let carRaf = 0;
      car.addEventListener("scroll", () => {
        if (carRaf) return;
        carRaf = requestAnimationFrame(() => {
          carRaf = 0;
          const idx = Math.max(0, Math.min(slideImgs.length - 1, Math.round(car.scrollLeft / Math.max(1, car.clientWidth))));
          const cnt = bodyEl.querySelector("#kr-xhs-slide-count");
          if (cnt) cnt.textContent = `${idx + 1}/${slideImgs.length}`;
          bodyEl.querySelectorAll("#kr-xhs-dots .kr-xhs-dot").forEach((d, i) => d.classList.toggle("is-active", i === idx));
        });
      }, { passive: true });
    }

    // Tap any graphic slide to inspect fullscreen HD lightbox (delayed 260ms so double-tap cancels cleanly)
    bodyEl.querySelectorAll(".kr-xhs-slide[data-lb-idx]").forEach((slide) => {
      slide.addEventListener("click", () => {
        const lbIdx = Number(slide.dataset.lbIdx) || 0;
        if (singleTapTimer) clearTimeout(singleTapTimer);
        singleTapTimer = setTimeout(() => {
          singleTapTimer = null;
          if (currentGuide?.id === guide.id) {
            openImageLightbox(slideImgs, lbIdx);
          }
        }, 260);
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

  function cleanupGuidePlayer() {
    closeDrawer();
    const v = $("kr-guide-video-el");
    if (v) {
      try {
        v.pause();
        v.removeAttribute("src");
        v.load();
      } catch {}
    }
    const bodyEl = $("kr-gp-body");
    if (bodyEl) bodyEl.innerHTML = "";
    const barEl = $("kr-gp-bottom-bar");
    if (barEl) barEl.innerHTML = "";
    releaseWakeLock();
    currentGuide = null;
    composerOpen = false;
    replyTarget = null;
  }

  function closeGuidePlayer() {
    const m = $("kr-guide-player-modal");
    if (m) m.hidden = true;
    cleanupGuidePlayer();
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
    const img = $("kr-xhs-lb-img");
    if (img) img.removeAttribute("src");
  }

  function navigateLightbox(delta) {
    if (lightboxImages.length <= 1) return;
    lightboxIndex = (lightboxIndex + delta + lightboxImages.length) % lightboxImages.length;
    syncImageLightbox();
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
      let settled = false;
      const done = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        try {
          v.pause();
          v.removeAttribute("src");
          v.load();
        } catch {}
        try { URL.revokeObjectURL(url); } catch {}
        resolve(result);
      };
      const timeoutId = setTimeout(() => {
        done({ durationSec: Math.round(v.duration || 0), coverData: "" });
      }, 4000);
      v.onloadeddata = () => {
        const dur = Math.round(v.duration || 0);
        try {
          v.currentTime = Math.min(2, Math.max(0.2, dur * 0.08));
        } catch {
          done({ durationSec: dur, coverData: "" });
        }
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
          c.width = 0;
          c.height = 0;
        } catch {}
        done({ durationSec: Math.round(v.duration || 0), coverData: cover });
      };
      v.onerror = () => done({ durationSec: 0, coverData: "" });
      v.src = url;
    });
  }

  function clampImageDims(nw, nh, maxW, maxH = 2160, maxPixels = 4_000_000) {
    const safeW = Math.max(1, Number(nw) || maxW);
    const safeH = Math.max(1, Number(nh) || maxW);
    let sc = Math.min(1, maxW / safeW, maxH / safeH);
    const area = safeW * sc * safeH * sc;
    if (area > maxPixels) {
      sc *= Math.sqrt(maxPixels / area);
    }
    return {
      w: Math.max(1, Math.round(safeW * sc)),
      h: Math.max(1, Math.round(safeH * sc))
    };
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
          // Lightweight 480px cover thumbnail for fast waterfall feed & SWR (bounded height for tall screenshots)
          const tc = document.createElement("canvas");
          const tDims = clampImageDims(nw, nh, 480, 960, 500_000);
          tc.width = tDims.w;
          tc.height = tDims.h;
          tc.getContext("2d").drawImage(img, 0, 0, tc.width, tc.height);
          thumbUrl = tc.toDataURL("image/jpeg", 0.72);
          tc.width = 0;
          tc.height = 0;

          // Adaptive HD compression clamping both width, height (<=2160px) and total megapixels (<=4MP)
          const c = document.createElement("canvas");
          const attempts = [
            { w: maxWidth, q: 0.82 },
            { w: Math.min(maxWidth, 960), q: 0.74 },
            { w: Math.min(maxWidth, 820), q: 0.66 },
            { w: Math.min(maxWidth, 680), q: 0.58 }
          ];
          for (const a of attempts) {
            const dims = clampImageDims(nw, nh, a.w, 2160, 4_000_000);
            c.width = dims.w;
            c.height = dims.h;
            c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
            const cand = c.toDataURL("image/jpeg", a.q);
            dataUrl = cand;
            if (cand.length <= maxChars) break;
          }
          c.width = 0;
          c.height = 0;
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
      const raw = localStorage.getItem(xhsDraftKey());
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
        : draft.needsVideoReselect && !draft.importedVideoDriveId
          ? "视频草稿（需重选视频）"
          : "视频笔记";
      sumEl.textContent = `${ttl} · ${kindTxt}`;
    }
  }

  function saveCurrentDraft(silent = false) {
    const rawCoverData = customCoverRaw || rawVideoFrameCover || "";
    const truncatedImages = pendingArticleImages.length > 6;
    const needsVideoReselect = Boolean(pendingVideoFile && !pendingImportedVideoDriveId);
    const baseDraft = {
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
      workoutRef: pendingWorkoutRef || null,
      importedGuideId: pendingImportedGuideId || "",
      importedVideoDriveId: pendingImportedVideoDriveId || "",
      importedVideoSize: Number(pendingImportedVideoSize) || 0,
      importedMediaIds: [...pendingImportedMediaIds],
      sourceRef: pendingSourceRef || null,
      pendingVideoDur: Number(pendingVideoDur) || 0,
      needsVideoReselect,
      rawCoverData: rawCoverData.length <= 160_000 ? rawCoverData : "",
      coverData: !rawCoverData && pendingCoverData.length <= 160_000 ? pendingCoverData : ""
    };
    try {
      const draft = {
        ...baseDraft,
        // Store compact thumbnails + up to 6 slides in localStorage safely within 5MB browser quota
        images: pendingArticleImages.slice(0, 6).map((it) => ({
          dataUrl: (it.dataUrl || "").length <= 240_000 ? it.dataUrl : (it.thumbUrl || ""),
          thumbUrl: it.thumbUrl || "",
          filter: it.filter || "none"
        }))
      };
      localStorage.setItem(xhsDraftKey(), JSON.stringify(draft));
      syncDraftIndicator();
      if (!silent) {
        if (truncatedImages) {
          KR()?.showToast?.(`📥 草稿已保存（仅保留前 6 张图片，超出部分下次需重选）`, 3000);
        } else if (needsVideoReselect) {
          KR()?.showToast?.("📥 已存入草稿箱（本地视频文件下次需重新选择）", 2800);
        } else {
          KR()?.showToast?.("📥 已存入草稿箱，下次点击「发布」可继续编辑", 2600);
        }
      }
      return true;
    } catch {
      if (!silent) KR()?.showToast?.("草稿图片较大，已仅保留文字与设置草稿", 2600);
      try {
        localStorage.setItem(
          xhsDraftKey(),
          JSON.stringify({
            ...baseDraft,
            rawCoverData: "",
            coverData: "",
            images: []
          })
        );
        syncDraftIndicator();
      } catch {}
      return false;
    }
  }

  function clearSavedDraft() {
    try { localStorage.removeItem(xhsDraftKey()); } catch {}
    syncDraftIndicator();
  }

  function releaseScrubVideo() {
    pendingScrubSec = null;
    scrubBusy = false;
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
    pendingWorkoutRef = null;
    pendingImportedGuideId = "";
    pendingImportedVideoDriveId = "";
    pendingImportedVideoSize = 0;
    pendingImportedMediaIds = [];
    pendingSourceRef = null;
    scrubTimeSec = 1;
    const form = $("kr-guide-create-form");
    if (form) form.reset();
    if ($("kr-xhs-sticker-text")) {
      $("kr-xhs-sticker-text").value = "";
      $("kr-xhs-sticker-text").hidden = true;
    }
    if ($("kr-gc-category")) $("kr-gc-category").value = defaultKind === "article" ? "daily" : "posture";
    if ($("kr-gc-dur-min")) $("kr-gc-dur-min").value = "8";
    if ($("kr-gc-progress-wrap")) $("kr-gc-progress-wrap").hidden = true;
    if ($("kr-gc-progress")) $("kr-gc-progress").textContent = "";
    if ($("kr-gc-progress-fill")) $("kr-gc-progress-fill").style.width = "0%";
    if ($("kr-xhs-preview-overlay")) $("kr-xhs-preview-overlay").hidden = true;
    if ($("kr-xhs-exit-sheet")) $("kr-xhs-exit-sheet").hidden = true;
    // Collapse cell drawers cleanly
    ["cat", "wk", "dur", "adv"].forEach((k) => {
      const exp = $(`kr-xhs-expand-${k}`);
      const cell = $(`kr-xhs-cell-${k}`);
      if (exp) exp.hidden = true;
      if (cell) cell.classList.remove("is-open");
    });
    syncTitleCounter();
    syncCategoryUI();
    syncWorkoutPickerUI();
    syncDurationUI();
    syncAdvancedUI();
    renderTopicSection();
    renderPublishMediaStrip();
  }

  function hasUnsavedWork() {
    const ttl = ($("kr-gc-title")?.value || "").trim();
    const body = ($("kr-gc-article-body")?.value || "").trim();
    const url = ($("kr-gc-video-url")?.value || "").trim();
    return Boolean(ttl || body || url || pendingArticleImages.length || pendingVideoFile || pendingImportedVideoDriveId || selectedTags.length);
  }

  /* ---- Stage 0: Entry Bottom Action Sheet (+ 发布) ---- */
  function openCreateGuideModal() {
    syncDraftIndicator();
    KR()?.openModal?.("kr-xhs-entry-sheet");
  }

  function closeEntrySheet() {
    KR()?.closeModal?.("kr-xhs-entry-sheet");
  }

  async function resumeFromSavedDraft() {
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
    if ($("kr-xhs-sticker-text")) {
      $("kr-xhs-sticker-text").value = stickerText;
      $("kr-xhs-sticker-text").hidden = stickerStyle === "none";
    }
    pendingWorkoutRef = d.workoutRef || null;
    pendingImportedGuideId = d.importedGuideId || "";
    pendingImportedVideoDriveId = d.importedVideoDriveId || "";
    pendingImportedVideoSize = Number(d.importedVideoSize) || 0;
    pendingImportedMediaIds = Array.isArray(d.importedMediaIds) ? [...d.importedMediaIds] : [];
    pendingSourceRef = d.sourceRef || null;
    pendingVideoDur = Number(d.pendingVideoDur) || 0;
    // Restore unbaked raw cover so stickers are NEVER double-baked upon restore
    if (d.rawCoverData) {
      customCoverRaw = d.rawCoverData;
      rawVideoFrameCover = d.rawCoverData;
    } else if (d.coverData) {
      pendingCoverData = d.coverData;
      if (stickerStyle === "none" || !stickerText) rawVideoFrameCover = d.coverData;
    }
    if (Array.isArray(d.images) && d.images.length) {
      pendingArticleImages = d.images.map((x) => ({
        dataUrl: x.dataUrl || x.thumbUrl || "",
        thumbUrl: x.thumbUrl || x.dataUrl || "",
        filter: x.filter || "none"
      }));
    }
    if (d.rawCoverData || pendingArticleImages.length) {
      await refreshBakedCoverPreview();
    }
    syncTitleCounter();
    syncCategoryUI();
    syncWorkoutPickerUI();
    syncDurationUI();
    syncAdvancedUI();
    renderTopicSection();
    showPublisherModalStep("publish");
    if (d.needsVideoReselect && !pendingImportedVideoDriveId) {
      KR()?.showToast?.("🎬 草稿原为本地视频，请点击「选择本地视频」重新选取文件", 3200);
    }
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
      syncWorkoutPickerUI();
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
            <img src="${safeImgSrc(it.thumbUrl || it.dataUrl)}" alt="图 ${idx + 1}" style="filter:${FILTER_CSS[it.filter || "none"] || "none"}">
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
      let initSettled = false;
      const resolveInit = (val) => {
        if (initSettled) return;
        initSettled = true;
        clearTimeout(timeoutId);
        resolve(val);
      };
      const timeoutId = setTimeout(() => {
        scrubBusy = false;
        resolveInit({ durationSec: pendingVideoDur || Math.round(v.duration || 0), coverData: rawVideoFrameCover || "" });
      }, 4000);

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
          c.width = 0;
          c.height = 0;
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
        try {
          v.currentTime = scrubTimeSec;
        } catch {
          resolveInit({ durationSec: pendingVideoDur, coverData: "" });
        }
      };
      v.onseeked = () => {
        rawVideoFrameCover = grabFrame();
        if (!customCoverRaw) pendingCoverData = rawVideoFrameCover;
        scrubBusy = false;
        if (!$("kr-xhs-step-studio")?.hidden) renderStudioView();
        resolveInit({ durationSec: pendingVideoDur, coverData: rawVideoFrameCover });
        if (pendingScrubSec !== null) {
          const nextSec = pendingScrubSec;
          pendingScrubSec = null;
          if (Math.abs(nextSec - (v.currentTime || 0)) > 0.05) {
            seekScrubFrame(nextSec);
          }
        }
      };
      v.onerror = () => {
        scrubBusy = false;
        pendingScrubSec = null;
        resolveInit({ durationSec: 0, coverData: "" });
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
    if (scrubBusy) {
      pendingScrubSec = scrubTimeSec;
      return;
    }
    scrubBusy = true;
    pendingScrubSec = null;
    try {
      scrubVideoEl.currentTime = scrubTimeSec;
    } catch {
      scrubBusy = false;
    }
  }

  // Bake CSS filter & optional XHS cover title sticker into image DataURL cleanly
  function bakeImageCanvas(srcUrl, filterKey, withSticker, maxW = 540, quality = 0.78, crop3x4 = false, maxChars = 0) {
    return new Promise((resolve) => {
      if (!srcUrl) return resolve("");
      const needFilter = filterKey && filterKey !== "none" && FILTER_CSS[filterKey];
      const txt = (stickerText || "").trim();
      const needSticker = withSticker && stickerStyle !== "none" && txt;
      if (!needFilter && !needSticker && !crop3x4 && !(maxChars > 0 && srcUrl.length > maxChars)) return resolve(srcUrl);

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
            const dims = clampImageDims(nw, nh, maxW, 2160, 4_000_000);
            w = dims.w;
            h = dims.h;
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

          let q = quality;
          let outUrl = c.toDataURL("image/jpeg", q);
          while (maxChars > 0 && outUrl.length > maxChars && q > 0.42) {
            q = Math.max(0.42, Number((q - 0.1).toFixed(2)));
            outUrl = c.toDataURL("image/jpeg", q);
          }
          c.width = 0;
          c.height = 0;
          resolve(outUrl);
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
      pendingCoverData = await bakeImageCanvas(base, "none", true, 540, 0.78, false, 140_000);
    } else if (pendingArticleImages.length) {
      const first = pendingArticleImages[0];
      pendingCoverData = await bakeImageCanvas(first.thumbUrl || first.dataUrl, first.filter || "none", true, 540, 0.78, false, 140_000);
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
      const coverSrc = safeImgSrc(pendingCoverData || customCoverRaw || rawVideoFrameCover || "");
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
        : pendingImportedVideoDriveId
          ? `<div class="kr-xhs-vid-meta-card">
               <strong>🎬 已免翻墙转存原帖高清视频</strong>
               <small>${pendingVideoDur ? `时长 ${fmtSec(pendingVideoDur)} · ` : ""}${pendingImportedVideoSize ? `${(pendingImportedVideoSize / 1024 / 1024).toFixed(1)} MB · ` : ""}已托管至私密云盘</small>
               <div class="kr-xhs-vid-meta-acts">
                 <button type="button" class="kr-xhs-mini-ghost" id="kr-xhs-pub-go-studio">✂️ 美化封面/花字</button>
                 <button type="button" class="kr-xhs-mini-ghost" id="kr-xhs-pub-change-vid">换本地视频</button>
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
      if (extBox) extBox.hidden = Boolean(pendingVideoFile || pendingImportedVideoDriveId);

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
          const src = safeImgSrc(idx === 0 && pendingCoverData ? pendingCoverData : (it.thumbUrl || it.dataUrl));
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
    const cat = $("kr-gc-category")?.value || "daily";
    if ($("kr-xhs-cat-val")) $("kr-xhs-cat-val").textContent = CAT_DISPLAY[cat] || "✨ 日常碎片";
    document.querySelectorAll("#kr-xhs-cat-pills [data-cat-opt]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.catOpt === cat);
    });
    // Show follow-along duration row only when publishing a video or a follow-along channel
    const durGroup = $("kr-xhs-group-dur");
    if (durGroup) {
      durGroup.hidden = !(createKind === "video" || FOLLOW_CATS.has(cat));
    }
  }

  function buildWorkoutRefFromItem(w) {
    if (!w) return null;
    const spMap = KR()?.SPORT_MAP || {};
    const norm = KR()?.normalizeSportType ? KR().normalizeSportType(w.type) : w.type;
    const sp = spMap[norm] || { icon: "⚡", name: "运动打卡" };
    return {
      id: w.id || "",
      title: w.title || sp.name || "运动打卡",
      type: norm || "fitness",
      icon: sp.icon || "⚡",
      durationMin: Number(w.durationMin) || 0,
      calories: Math.round(Number(w.calories) || 0),
      distanceKm: w.distanceKm || null,
      intensity: w.intensity || "moderate",
      workoutDate: w.workoutDate || "",
      isFollowAlong: false
    };
  }

  function syncWorkoutPickerUI() {
    const valEl = $("kr-xhs-wk-val");
    const box = $("kr-xhs-wk-picker");
    if (valEl) {
      valEl.textContent = pendingWorkoutRef?.title
        ? `${pendingWorkoutRef.icon || "⚡"} ${pendingWorkoutRef.durationMin ? `${pendingWorkoutRef.durationMin}m ` : ""}${pendingWorkoutRef.title}`
        : "不关联";
    }
    if (!box) return;
    const st = KR()?.getState ? KR().getState() : null;
    const myRole = KR()?.myRole?.() || "him";
    const recentMine = Array.isArray(st?.workouts)
      ? st.workouts.filter((w) => w.ownerRole === myRole).slice(0, 5)
      : [];

    const optsHtml = [
      `<button type="button" class="kr-xhs-wk-opt${!pendingWorkoutRef ? " is-active" : ""}" data-pick-wk="">
         <span>不关联运动打卡</span>
         <small>普通日常/图文分享</small>
       </button>`,
      ...recentMine.map((w) => {
        const ref = buildWorkoutRefFromItem(w);
        const active = pendingWorkoutRef?.id === w.id;
        return `
          <button type="button" class="kr-xhs-wk-opt${active ? " is-active" : ""}" data-pick-wk="${esc(w.id)}">
            <span>${esc(ref.icon)} ${esc(ref.title)} · ${ref.durationMin}分钟</span>
            <small>${esc(w.workoutDate || "")}</small>
          </button>
        `;
      })
    ].join("");
    box.innerHTML = optsHtml;

    box.querySelectorAll("[data-pick-wk]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const wid = btn.dataset.pickWk;
        if (!wid) {
          pendingWorkoutRef = null;
        } else {
          const found = recentMine.find((x) => x.id === wid);
          pendingWorkoutRef = buildWorkoutRefFromItem(found);
          if (pendingWorkoutRef && $("kr-gc-category")?.value === "daily") {
            $("kr-gc-category").value = "workout";
            syncCategoryUI();
          }
        }
        syncWorkoutPickerUI();
      });
    });
  }

  function openShareWorkoutNote(workout) {
    if (!workout) return;
    closeEntrySheet();
    KR()?.switchTab?.("guides");
    resetPublisherState("article");
    pendingWorkoutRef = buildWorkoutRefFromItem(workout);
    if ($("kr-gc-category")) $("kr-gc-category").value = "workout";
    if ($("kr-gc-title")) {
      $("kr-gc-title").value = `${pendingWorkoutRef.icon} 今日打卡：${pendingWorkoutRef.durationMin}分钟${pendingWorkoutRef.title}`;
    }
    if ($("kr-gc-article-body")) {
      $("kr-gc-article-body").value = workout.note
        ? `${workout.note}\n✨ 刚流完汗超畅快！`
        : `今天完成了 ${pendingWorkoutRef.durationMin} 分钟${pendingWorkoutRef.title}${pendingWorkoutRef.calories ? `，燃脂约 ${pendingWorkoutRef.calories} kcal` : ""}！🔥`;
    }
    selectedTags = ["今日打卡"];
    syncTitleCounter();
    syncCategoryUI();
    syncWorkoutPickerUI();
    renderTopicSection();
    showPublisherModalStep("publish");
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
    const viewerRole = KR()?.myRole?.() || "him";
    const au = authorInfo(viewerRole);
    const cover = safeImgSrc(pendingCoverData || pendingArticleImages[0]?.thumbUrl || pendingArticleImages[0]?.dataUrl || customCoverRaw || rawVideoFrameCover || "");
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
                     <span class="kr-xhs-poster-kicker">${esc(CAT_LABELS[cat] || "笔记")} · ${mins}MIN</span>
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

  /* ---- Post Saver Social Link Importer (两步式：先从分享口令提取纯链接 -> 再识别图文高清转存) ---- */
  const SOCIAL_HOST_CLIENT_RE =
    /(?:^|\.)(?:xhslink\.com|xiaohongshu\.com|rednote\.com|x\.com|twitter\.com|t\.co|fxtwitter\.com|vxtwitter\.com|fixupx\.com)$/i;

  function extractCleanSocialUrl(rawText) {
    const cleanedInput = String(rawText || "")
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "")
      .trim();
    if (!cleanedInput) return null;

    const candidates = [];
    const explicitMatches =
      cleanedInput.match(/https?:\/\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]+/gi) || [];
    candidates.push(...explicitMatches);

    const bareRe =
      /(?:^|[^A-Za-z0-9./:])((?:www\.)?(?:xhslink\.com|xiaohongshu\.com|rednote\.com|x\.com|twitter\.com|t\.co|fxtwitter\.com|vxtwitter\.com|fixupx\.com)\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]+)/gi;
    let bm;
    while ((bm = bareRe.exec(cleanedInput)) !== null) {
      if (bm[1]) candidates.push(`https://${bm[1]}`);
    }

    for (const rawCand of candidates) {
      let cand = rawCand
        .replace(/[.,;!?)\]}>'"，。！？、；：）】》」』”’]+$/g, "")
        .replace(/^http:\/\//i, "https://");
      cand = cand.replace(
        /^(https:\/\/(?:www\.)?xhslink\.com\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]{6,16}?)(?:Copy|Open)$/i,
        "$1"
      );
      try {
        const u = new URL(cand);
        if ((u.protocol !== "https:" && u.protocol !== "http:") || !SOCIAL_HOST_CLIENT_RE.test(u.hostname)) {
          continue;
        }
        const host = u.hostname.toLowerCase();
        const platform = /(?:^|\.)(?:xhslink\.com|xiaohongshu\.com|rednote\.com)$/.test(host) ? "xhs" : "x";
        const hadNoise = cleanedInput.replace(/^http:\/\//i, "https://") !== cand;
        return { platform, url: cand, hadNoise };
      } catch {}
    }
    return null;
  }

  function detectClientPlatform(rawText) {
    return extractCleanSocialUrl(rawText)?.platform || "";
  }

  /* ---- Browser-Side Residential-IP XHS Snapshot Resolver (bypasses Cloudflare AS13335 blocks & shared-IP 429s) ---- */
  function isXhsPlaceholderMediaClient(urlStr) {
    return /picasso-static\.xiaohongshu\.com\/fe-platform\/|\/fe-platform|rednotelogo\.png|rednote-qr-logo|(?:xhscdn|rednotecdn)\.com\/avatar\//i.test(
      String(urlStr || "")
    );
  }

  function toHttpsXhsMediaClient(raw) {
    const s = String(raw || "").trim().replace(/^\/\//, "https://").replace(/^http:\/\//i, "https://");
    try {
      const u = new URL(s);
      if (u.protocol !== "https:") return "";
      if (!/(?:^|\.)(?:xhscdn\.com|rednotecdn\.com|xiaohongshu\.com|rednote\.com)$/i.test(u.hostname)) return "";
      return s;
    } catch {
      return "";
    }
  }

  function extractBalancedInitialStateClient(html) {
    const markerIdx = html ? html.indexOf("__INITIAL_STATE__") : -1;
    if (markerIdx < 0) return null;
    const eqIdx = html.indexOf("=", markerIdx);
    if (eqIdx < 0) return null;
    const braceStart = html.indexOf("{", eqIdx);
    if (braceStart < 0 || braceStart - eqIdx > 40) return null;

    let depth = 0;
    let inStr = false;
    let escFlag = false;
    let endIdx = -1;
    const limit = Math.min(html.length, braceStart + 2_500_000);
    for (let i = braceStart; i < limit; i++) {
      const ch = html[i];
      if (inStr) {
        if (escFlag) escFlag = false;
        else if (ch === "\\") escFlag = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      }
    }
    if (endIdx < 0) return null;
    const rawObj = html
      .slice(braceStart, endIdx + 1)
      .replace(/:\s*undefined\b/g, ":null")
      .replace(/([\[,])\s*undefined\b/g, "$1null")
      .replace(/new\s+Set\(\s*(\[[^()]*\])?\s*\)/g, (_, arr) => arr || "[]")
      .replace(/new\s+Map\(\s*(\[[^()]*\])?\s*\)/g, "{}")
      .replace(/:\s*(?:NaN|Infinity|-Infinity)\b/g, ":null");
    try {
      return JSON.parse(rawObj);
    } catch {
      return null;
    }
  }

  function extractNoteFromXhsStateClient(state) {
    if (!state || typeof state !== "object") return null;
    const ok = (c) =>
      c &&
      typeof c === "object" &&
      Boolean(
        c.title ||
          c.desc ||
          (Array.isArray(c.imageList) && c.imageList.length) ||
          (Array.isArray(c.imagesList) && c.imagesList.length) ||
          c.video?.media?.stream ||
          c.video?.consumer?.originVideoKey
      );
    if (ok(state?.noteData?.data?.noteData)) return state.noteData.data.noteData;
    const map = state?.note?.noteDetailMap;
    if (map && typeof map === "object") {
      for (const k of Object.keys(map)) {
        if (ok(map[k]?.note)) return map[k].note;
      }
    }
    if (ok(state?.noteData?.normalNotePreloadData)) return state.noteData.normalNotePreloadData;
    return null;
  }

  function extractHtmlMetaClient(html) {
    const out = { title: "", desc: "", images: [], video: "", author: "" };
    if (!html) return out;
    try {
      const doc = new DOMParser().parseFromString(html, "text/html");
      doc.querySelectorAll("meta").forEach((m) => {
        const k = (m.getAttribute("property") || m.getAttribute("name") || "").trim().toLowerCase();
        const v = (m.getAttribute("content") || "").trim();
        if (!k || !v) return;
        if ((k === "og:title" || k === "twitter:title") && !out.title) out.title = v;
        else if ((k === "og:description" || k === "description" || k === "twitter:description") && !out.desc) out.desc = v;
        else if (k === "og:image" || k === "twitter:image") {
          const u = toHttpsXhsMediaClient(v);
          if (u && !isXhsPlaceholderMediaClient(u) && !out.images.includes(u)) out.images.push(u);
        } else if ((k === "og:video" || k === "og:video:url" || k === "og:video:secure_url") && !out.video) {
          out.video = toHttpsXhsMediaClient(v);
        } else if ((k === "author" || k === "og:xhs:note_author") && !out.author) {
          out.author = v;
        }
      });
      if (!out.title && doc.title) out.title = doc.title.trim();
    } catch {}
    return out;
  }

  async function prefetchXhsSnapshotInBrowser(extractedUrl) {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 14000);
      let res;
      try {
        res = await fetch(`https://r.jina.ai/${extractedUrl}`, {
          method: "GET",
          headers: {
            Accept: "application/json",
            "X-Return-Format": "html"
          },
          credentials: "omit",
          signal: ctl.signal
        });
      } finally {
        clearTimeout(timer);
      }
      if (!res || !res.ok) return null;
      const payload = await res.json().catch(() => null);
      const data = payload?.data || {};
      const html = typeof data.html === "string" ? data.html : "";
      const state = extractBalancedInitialStateClient(html);
      const note = extractNoteFromXhsStateClient(state);
      const meta = extractHtmlMetaClient(html);

      const imageCandidatesList = [];
      const rawImgs = Array.isArray(note?.imageList)
        ? note.imageList
        : Array.isArray(note?.imagesList)
          ? note.imagesList
          : [];
      for (const item of rawImgs.slice(0, 12)) {
        const cands = [];
        const push = (u) => {
          const s = toHttpsXhsMediaClient(u);
          if (s && !isXhsPlaceholderMediaClient(s) && !cands.includes(s)) cands.push(s);
        };
        if (Array.isArray(item?.infoList)) {
          for (const inf of item.infoList) {
            if (/DTL|DFT/i.test(String(inf?.imageScene || ""))) push(inf?.url);
          }
        }
        push(item?.urlDefault);
        push(item?.url);
        push(item?.urlPre);
        if (Array.isArray(item?.infoList)) {
          for (const inf of item.infoList) push(inf?.url);
        }
        if (cands.length) imageCandidatesList.push(cands);
      }
      if (!imageCandidatesList.length && meta.images.length) {
        for (const og of meta.images.slice(0, 12)) {
          if (!isXhsPlaceholderMediaClient(og)) imageCandidatesList.push([og]);
        }
      }

      const videoCandidates = [];
      const pushVid = (u) => {
        const s = toHttpsXhsMediaClient(u);
        if (s && !videoCandidates.includes(s)) videoCandidates.push(s);
      };
      const streams = note?.video?.media?.stream;
      if (streams && typeof streams === "object") {
        for (const codec of ["h264", "h265", "av1"]) {
          const arr = Array.isArray(streams[codec]) ? streams[codec] : [];
          for (const v of arr) {
            pushVid(v?.masterUrl);
            if (Array.isArray(v?.backupUrls)) v.backupUrls.forEach(pushVid);
          }
        }
      }
      const originKey = note?.video?.consumer?.originVideoKey || note?.video?.originVideoKey || "";
      if (originKey) {
        pushVid(`https://sns-video-bd.xhscdn.com/${String(originKey).replace(/^\/+/, "")}`);
      }
      if (meta.video) pushVid(meta.video);

      const desc = String(note?.desc || meta.desc || data.description || "").trim();
      if (!desc && !imageCandidatesList.length && !videoCandidates.length) return null;

      return {
        noteTitle: String(note?.title || "").trim(),
        metaTitle: String(meta.title || data.title || "").trim(),
        desc,
        tagList: Array.isArray(note?.tagList)
          ? note.tagList.slice(0, 12).map((t) => ({ name: String(t?.name || "") }))
          : [],
        authorName: String(note?.user?.nickname || note?.user?.nickName || meta.author || "").trim(),
        type: String(note?.type || ""),
        durationSec: Number(note?.video?.media?.video?.duration || note?.video?.capa?.duration || 0) || 0,
        finalUrl: String(data.finalUrl || extractedUrl),
        imageCandidatesList,
        videoCandidates
      };
    } catch {
      return null;
    }
  }

  function syncSocialInputStatus(justCleanedNoise = false) {
    const inp = $("kr-si-input");
    const badge = $("kr-si-plat-badge");
    const clr = $("kr-si-clear-btn");
    const extOnlyBtn = $("kr-si-extract-only-btn");
    const extBar = $("kr-si-extracted-bar");
    const extTag = $("kr-si-ext-tag");
    const extUrlEl = $("kr-si-extracted-url");
    const cleanBtn = $("kr-si-clean-url-btn");

    const val = (inp?.value || "").trim();
    if (clr) clr.hidden = !val;
    const detected = extractCleanSocialUrl(val);
    const plat = detected?.platform || "";

    if (extBar && extUrlEl) {
      if (detected) {
        extBar.hidden = false;
        extUrlEl.textContent = detected.url;
        if (extTag) {
          extTag.textContent = detected.hadNoise
            ? "① 已从口令提取链接"
            : justCleanedNoise
              ? "✓ 已剔除杂字·提取链接"
              : "✓ 目标识别链接";
        }
        if (cleanBtn) cleanBtn.hidden = !detected.hadNoise;
        if (extOnlyBtn) extOnlyBtn.hidden = !detected.hadNoise;
      } else {
        extBar.hidden = true;
        extUrlEl.textContent = "";
        if (cleanBtn) cleanBtn.hidden = true;
        if (extOnlyBtn) extOnlyBtn.hidden = true;
      }
    }

    if (!badge) return;
    badge.classList.toggle("is-xhs", plat === "xhs");
    badge.classList.toggle("is-x", plat === "x");
    badge.textContent =
      plat === "xhs"
        ? "📕 已提取小红书链接"
        : plat === "x"
          ? "𝕏 已提取 X 平台链接"
          : "支持 小红书 / X";
  }

  function cleanSocialInputToPureUrl(showFeedback = true) {
    const inp = $("kr-si-input");
    if (!inp) return null;
    const detected = extractCleanSocialUrl(inp.value || "");
    if (!detected) return null;
    const changed = inp.value.trim() !== detected.url;
    inp.value = detected.url;
    syncSocialInputStatus(changed);
    if (changed && showFeedback) {
      KR()?.showToast?.(`✓ 已提取纯净链接：${detected.url}`, 1800);
    }
    return detected;
  }

  function openSocialImportModal(prefillText = "") {
    closeEntrySheet();
    importedDraft = null;
    importBusy = false;
    const preDetected = extractCleanSocialUrl(prefillText || "");
    if ($("kr-si-input")) $("kr-si-input").value = preDetected ? preDetected.url : (prefillText || "");
    if ($("kr-si-custom-note")) $("kr-si-custom-note").value = "";
    if ($("kr-si-progress-box")) $("kr-si-progress-box").hidden = true;
    if ($("kr-si-error-box")) {
      $("kr-si-error-box").hidden = true;
      $("kr-si-error-box").textContent = "";
    }
    if ($("kr-si-preview-card")) $("kr-si-preview-card").hidden = true;
    if ($("kr-si-init-actions")) $("kr-si-init-actions").hidden = false;
    syncSocialInputStatus(Boolean(preDetected?.hadNoise));
    KR()?.openModal?.("kr-social-import-modal");
    setTimeout(() => $("kr-si-input")?.focus(), 80);
  }

  function renderImportedPreviewCard(draft) {
    const card = $("kr-si-preview-card");
    if (!card || !draft) return;
    const platLabel = draft.platform === "xhs" ? "📕 小红书" : "𝕏 X (Twitter)";
    const au = draft.sourceRef?.authorName
      ? ` · @${draft.sourceRef.authorName}`
      : draft.sourceRef?.authorHandle
        ? ` · @${draft.sourceRef.authorHandle}`
        : "";
    if ($("kr-si-prev-source")) $("kr-si-prev-source").textContent = `${platLabel}${au}`;

    const imgCount = Array.isArray(draft.imageUrls) ? draft.imageUrls.length : 0;
    if ($("kr-si-prev-media-tag")) {
      $("kr-si-prev-media-tag").textContent =
        draft.kind === "video" && draft.videoDriveId
          ? `🎬 高清视频已转存${draft.videoSize ? ` (${(draft.videoSize / 1024 / 1024).toFixed(1)}MB)` : ""}`
          : imgCount > 0
            ? `🖼 已免翻墙转存 ${imgCount} 张高清图`
            : "📝 纯净文案已提取";
    }

    const thumbs = $("kr-si-thumbs");
    if (thumbs) {
      const urls = (imgCount ? draft.imageUrls : (draft.coverData ? [draft.coverData] : []))
        .map((u) => safeImgSrc(u))
        .filter(Boolean);
      thumbs.hidden = !urls.length;
      thumbs.innerHTML = urls
        .map((u, i) => `<img src="${u}" alt="提取配图 ${i + 1}" decoding="async">`)
        .join("");
    }

    if ($("kr-si-prev-title")) $("kr-si-prev-title").textContent = draft.title || "精选分享笔记";
    if ($("kr-si-prev-desc")) $("kr-si-prev-desc").textContent = draft.articleBody || "（无正文描述）";

    const pillCat = ["daily", "workout", "posture", "period", "life"].includes(draft.category)
      ? draft.category
      : FOLLOW_CATS.has(draft.category)
        ? "posture"
        : "daily";
    document.querySelectorAll("#kr-si-cat-pills [data-si-cat]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.siCat === pillCat);
    });
    card.hidden = false;
    setTimeout(() => {
      try { card.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch {}
    }, 40);
  }

  async function runSocialImport(autoPublish = false) {
    if (importBusy) return;
    const rawText = ($("kr-si-input")?.value || "").trim();
    const customNote = ($("kr-si-custom-note")?.value || "").trim();
    const errBox = $("kr-si-error-box");
    const progBox = $("kr-si-progress-box");
    const progTxt = $("kr-si-progress-text");
    const parseBtn = $("kr-si-parse-btn");
    const quickBtn = $("kr-si-quick-pub-btn");

    if (!rawText) {
      KR()?.showToast?.("请先粘贴小红书分享口令或 X 平台链接", 2200);
      $("kr-si-input")?.focus();
      return;
    }

    // Step 1: Explicitly extract pure HTTP(S) URL from mixed share copy / command text
    const detected = extractCleanSocialUrl(rawText);
    if (!detected) {
      if (errBox) {
        errBox.hidden = false;
        errBox.textContent = "未从粘贴文本中提取到小红书 (xhslink.com / xiaohongshu.com / rednote.com) 或 X (x.com / twitter.com) 链接，请检查粘贴内容。";
      }
      return;
    }
    const extractedUrl = detected.url;
    if ($("kr-si-input") && detected.hadNoise) {
      $("kr-si-input").value = extractedUrl;
      syncSocialInputStatus(true);
    }

    importBusy = true;
    if (errBox) errBox.hidden = true;
    if ($("kr-si-preview-card") && !autoPublish) $("kr-si-preview-card").hidden = true;
    if (progBox) progBox.hidden = false;
    if (progTxt) {
      progTxt.textContent = autoPublish
        ? `① 已提取 ${extractedUrl} → ② 正在识别图文并免翻墙高清发布…`
        : `① 已提取 ${extractedUrl} → ② 正在识别图文并转存至本站…`;
    }
    if (parseBtn) parseBtn.disabled = true;
    if (quickBtn) quickBtn.disabled = true;

    try {
      let clientXhs = null;
      if (detected.platform === "xhs") {
        clientXhs = await prefetchXhsSnapshotInBrowser(extractedUrl);
        if (clientXhs && progTxt) {
          const imgCnt = clientXhs.imageCandidatesList?.length || 0;
          progTxt.textContent = autoPublish
            ? `② 已解析原帖${imgCnt ? `（${imgCnt} 张图）` : ""} → ③ 正在免翻墙高清转存并发布…`
            : `② 已解析原帖${imgCnt ? `（${imgCnt} 张图）` : ""} → ③ 正在免翻墙高清转存至本站…`;
        }
      }
      const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
      const res = await KR().apiFetch(`${base}/guides/import-link`, {
        method: "POST",
        body: JSON.stringify({ url: extractedUrl, rawText, clientXhs, customNote, autoPublish })
      });

      if (!res.ok || !res.data?.ok) {
        if (errBox) {
          errBox.hidden = false;
          errBox.textContent = res?.data?.error || "解析链接失败，请确认帖子公开或重新复制分享口令";
        }
        return;
      }

      if (autoPublish && res.data.guide) {
        const created = res.data.guide;
        guides = [created, ...guides.filter((g) => g.id !== created.id)];
        saveGuidesSwr();
        updateGuideNavCount();
        activeCat = "all";
        document.querySelectorAll("#kr-guides-cats [data-guide-cat]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.guideCat === "all");
        });
        renderGuidesGrid();
        renderTodayNotesRail();
        KR()?.closeModal?.("kr-social-import-modal");
        KR()?.switchTab?.("guides");
        KR()?.showToast?.(`✦ 已自动提取并发布：「${created.title}」`, 2800);
        return;
      }

      importedDraft = res.data.draft;
      renderImportedPreviewCard(importedDraft);
    } finally {
      importBusy = false;
      if (progBox) progBox.hidden = true;
      if (parseBtn) parseBtn.disabled = false;
      if (quickBtn) quickBtn.disabled = false;
    }
  }

  async function publishImportedDraftNow() {
    if (!importedDraft || importBusy) return;
    importBusy = true;
    const btn = $("kr-si-publish-btn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "发布中…";
    }
    try {
      const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
      const customNote = ($("kr-si-custom-note")?.value || "").trim();
      let bodyText = importedDraft.articleBody || "";
      if (customNote && !bodyText.startsWith(customNote)) {
        bodyText = `${customNote}\n\n${bodyText}`.trim();
      }
      const firstSub = bodyText.split(/\n/).map((l) => l.trim()).find(Boolean)?.slice(0, 120) || "";
      const steps =
        importedDraft.kind === "article"
          ? (importedDraft.imageUrls || []).map((u) => ({ title: "", desc: "", tip: "", imageData: u }))
          : [];
      const res = await KR().apiFetch(`${base}/guides`, {
        method: "POST",
        body: JSON.stringify({
          id: importedDraft.id,
          title: importedDraft.title,
          subtitle: firstSub,
          category: importedDraft.category || "daily",
          kind: importedDraft.kind,
          durationSec: importedDraft.durationSec || 0,
          coverData: importedDraft.coverData || "",
          videoSource: "gdrive",
          videoDriveId: importedDraft.videoDriveId || "",
          articleBody: bodyText,
          steps,
          tags: importedDraft.tags || [],
          sourceRef: importedDraft.sourceRef || null,
          mediaIds: importedDraft.mediaIds || [],
          isPeriodFriendly: Boolean(importedDraft.isPeriodFriendly) || importedDraft.category === "period"
        })
      });
      if (!res.ok || !res.data?.guide) {
        KR()?.showToast?.(res?.data?.error || "发布笔记失败", 2400);
        return;
      }
      const created = res.data.guide;
      guides = [created, ...guides.filter((g) => g.id !== created.id)];
      saveGuidesSwr();
      updateGuideNavCount();
      activeCat = "all";
      document.querySelectorAll("#kr-guides-cats [data-guide-cat]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.guideCat === "all");
      });
      renderGuidesGrid();
      renderTodayNotesRail();
      KR()?.closeModal?.("kr-social-import-modal");
      KR()?.switchTab?.("guides");
      KR()?.showToast?.(`✦ 笔记已发布：「${created.title}」`, 2600);
    } finally {
      importBusy = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = "⚡ 一键发布笔记";
      }
    }
  }

  async function loadImportedDraftIntoStudio() {
    if (!importedDraft) return;
    const d = importedDraft;
    const customNote = ($("kr-si-custom-note")?.value || "").trim();
    KR()?.closeModal?.("kr-social-import-modal");

    resetPublisherState(d.kind === "video" ? "video" : "article");
    pendingImportedGuideId = d.id || "";
    pendingImportedVideoDriveId = d.videoDriveId || "";
    pendingImportedVideoSize = Number(d.videoSize) || 0;
    pendingImportedMediaIds = Array.isArray(d.mediaIds) ? [...d.mediaIds] : [];
    pendingSourceRef = d.sourceRef || null;
    pendingVideoDur = Number(d.durationSec) || 0;

    if (d.kind === "video") {
      customCoverRaw = d.coverData || "";
      pendingCoverData = d.coverData || "";
    } else {
      pendingArticleImages = (d.imageUrls || []).map((u) => ({
        dataUrl: u,
        thumbUrl: u,
        filter: "none"
      }));
      pendingCoverData = d.coverData || d.imageUrls?.[0] || "";
    }

    if ($("kr-gc-title")) $("kr-gc-title").value = d.title || "";
    let bodyText = d.articleBody || "";
    if (customNote && !bodyText.startsWith(customNote)) {
      bodyText = `${customNote}\n\n${bodyText}`.trim();
    }
    if ($("kr-gc-article-body")) $("kr-gc-article-body").value = bodyText;
    if ($("kr-gc-category")) $("kr-gc-category").value = d.category || (d.kind === "video" ? "posture" : "daily");
    if ($("kr-gc-period")) $("kr-gc-period").checked = Boolean(d.isPeriodFriendly) || d.category === "period";
    if (pendingVideoDur > 0 && $("kr-gc-dur-min")) {
      $("kr-gc-dur-min").value = String(Math.max(1, Math.round(pendingVideoDur / 60)));
    }
    selectedTags = Array.isArray(d.tags) ? d.tags.slice(0, 8) : [];

    syncTitleCounter();
    syncCategoryUI();
    syncDurationUI();
    syncAdvancedUI();
    renderTopicSection();
    renderPublishMediaStrip();
    showPublisherModalStep("publish");
    KR()?.showToast?.("✏️ 已载入提取图文与媒体，微调后即可发布", 2200);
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

    window.addEventListener("resize", () => {
      const nextCols = getMasonryColCount();
      if (nextCols !== lastRenderedColCount && guides.length) {
        renderGuidesGrid();
      }
    }, { passive: true });

    // ---- Stage 0 Entry Sheet & Social Link Importer Events ----
    $("kr-guides-new-btn")?.addEventListener("click", openCreateGuideModal);
    $("kr-today-new-note-btn")?.addEventListener("click", openCreateGuideModal);
    $("kr-guides-import-btn")?.addEventListener("click", () => openSocialImportModal());
    $("kr-xhs-import-social-btn")?.addEventListener("click", () => openSocialImportModal());
    $("kr-si-input")?.addEventListener("input", () => syncSocialInputStatus(false));
    $("kr-si-input")?.addEventListener("paste", (ev) => {
      const pasted = ev.clipboardData?.getData("text") || "";
      const detected = extractCleanSocialUrl(pasted);
      if (detected && detected.hadNoise && $("kr-si-input")) {
        ev.preventDefault();
        $("kr-si-input").value = detected.url;
        syncSocialInputStatus(true);
      }
    });
    $("kr-si-clean-url-btn")?.addEventListener("click", () => cleanSocialInputToPureUrl(true));
    $("kr-si-extract-only-btn")?.addEventListener("click", () => cleanSocialInputToPureUrl(true));
    $("kr-si-clear-btn")?.addEventListener("click", () => {
      if ($("kr-si-input")) $("kr-si-input").value = "";
      if ($("kr-si-preview-card")) $("kr-si-preview-card").hidden = true;
      if ($("kr-si-error-box")) $("kr-si-error-box").hidden = true;
      syncSocialInputStatus(false);
      $("kr-si-input")?.focus();
    });
    $("kr-si-paste-btn")?.addEventListener("click", async () => {
      try {
        const clip = await navigator.clipboard.readText();
        if (clip && $("kr-si-input")) {
          const detected = extractCleanSocialUrl(clip);
          $("kr-si-input").value = detected ? detected.url : clip.trim();
          syncSocialInputStatus(Boolean(detected?.hadNoise));
          KR()?.showToast?.(
            detected?.hadNoise ? `📋 已从剪贴板口令提取链接：${detected.url}` : "📋 已读取剪贴板链接",
            1800
          );
        } else {
          $("kr-si-input")?.focus();
          KR()?.showToast?.("剪贴板为空，请直接在输入框粘贴", 1800);
        }
      } catch {
        $("kr-si-input")?.focus();
        KR()?.showToast?.("请在输入框内长按或 Ctrl+V 粘贴链接", 2000);
      }
    });
    // Also rescue mixed Xiaohongshu / X share copy pasted into external video URL input
    $("kr-gc-video-url")?.addEventListener("input", () => {
      const el = $("kr-gc-video-url");
      if (!el) return;
      const val = el.value.trim();
      const social = extractCleanSocialUrl(val);
      if (social) {
        el.value = "";
        if (hasUnsavedWork()) saveCurrentDraft(true);
        KR()?.closeModal?.("kr-guide-create-modal");
        openSocialImportModal(social.url);
        KR()?.showToast?.("🔗 已提取链接并切入智能图文导入（原编辑已暂存草稿）", 2400);
        return;
      }
      const genericHttp = val.match(/https?:\/\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]+/i);
      if (genericHttp && genericHttp[0] !== val) {
        el.value = genericHttp[0].replace(/[.,;!?)\]}>'"，。！？、；：）】》]+$/g, "");
      }
    });
    $("kr-si-parse-btn")?.addEventListener("click", () => runSocialImport(false));
    $("kr-si-quick-pub-btn")?.addEventListener("click", () => runSocialImport(true));
    $("kr-si-publish-btn")?.addEventListener("click", publishImportedDraftNow);
    $("kr-si-edit-btn")?.addEventListener("click", loadImportedDraftIntoStudio);
    document.querySelectorAll("#kr-si-cat-pills [data-si-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!importedDraft) return;
        importedDraft.category = btn.dataset.siCat || "daily";
        if (importedDraft.category === "period") importedDraft.isPeriodFriendly = true;
        document.querySelectorAll("#kr-si-cat-pills [data-si-cat]").forEach((b) => {
          b.classList.toggle("is-active", b === btn);
        });
      });
    });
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
      const existingBytes = pendingArticleImages.reduce(
        (sum, it) => sum + (typeof it?.dataUrl === "string" && it.dataUrl.startsWith("data:") ? it.dataUrl.length : 0),
        0
      );
      const remainingBudget = Math.max(120_000, 1_550_000 - existingBytes);
      const perImgBudget = Math.min(230_000, Math.floor(remainingBudget / Math.max(1, chosen.length)));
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
      if (f.size > MAX_VIDEO_BYTES) {
        KR()?.showToast?.(`视频体积 ${(f.size / 1024 / 1024).toFixed(1)} MB 超过 95 MB 上限，请压缩后再试`, 2800);
        return;
      }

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
      const myRole = KR()?.myRole?.() || "him";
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

    // Flat Xiaohongshu Accordion Cells (归属频道 / 关联运动 / 跟练时长 / 高级选项)
    const toggleCell = (key) => {
      ["cat", "wk", "dur", "adv"].forEach((k) => {
        const exp = $(`kr-xhs-expand-${k}`);
        const cell = $(`kr-xhs-cell-${k}`);
        if (!exp || !cell) return;
        const nextOpen = k === key ? exp.hidden : false;
        exp.hidden = !nextOpen;
        cell.classList.toggle("is-open", nextOpen);
      });
    };
    $("kr-xhs-cell-cat")?.addEventListener("click", () => toggleCell("cat"));
    $("kr-xhs-cell-wk")?.addEventListener("click", () => {
      syncWorkoutPickerUI();
      toggleCell("wk");
    });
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

    // Fullscreen Lightbox controls + horizontal touch-swipe navigation
    $("kr-xhs-lb-close")?.addEventListener("click", closeImageLightbox);
    const lbStage = $("kr-xhs-lb-stage");
    if (lbStage) {
      let lbTouchStart = null;
      lbStage.addEventListener("click", (ev) => {
        if (ev.target === lbStage) closeImageLightbox();
      });
      lbStage.addEventListener("touchstart", (ev) => {
        const t = ev.touches?.[0];
        lbTouchStart = t && ev.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
      }, { passive: true });
      lbStage.addEventListener("touchend", (ev) => {
        if (!lbTouchStart || !ev.changedTouches?.length) return;
        const t = ev.changedTouches[0];
        const dx = t.clientX - lbTouchStart.x;
        const dy = t.clientY - lbTouchStart.y;
        lbTouchStart = null;
        if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          navigateLightbox(dx < 0 ? 1 : -1);
        }
      }, { passive: true });
    }
    $("kr-xhs-lb-prev")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      navigateLightbox(-1);
    });
    $("kr-xhs-lb-next")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      navigateLightbox(1);
    });

    // Pause active guide video on background & re-acquire wakeLock on foreground return
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        const v = $("kr-guide-video-el");
        if (v && !v.paused) {
          try { v.pause(); } catch {}
        }
      } else if (
        wakeLockDesired &&
        !wakeLock &&
        currentGuide &&
        $("kr-guide-player-modal") &&
        !$("kr-guide-player-modal").hidden
      ) {
        acquireWakeLock(true);
      }
    });

    // ---- Final Xiaohongshu Publish Submit ----
    $("kr-guide-create-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const submitBtn = $("kr-gc-submit-btn");
      if (submitBtn?.disabled) return;
      const title = ($("kr-gc-title")?.value || "").trim();
      const bodyRaw = ($("kr-gc-article-body")?.value || "").trim();
      const extUrl = ($("kr-gc-video-url")?.value || "").trim();

      if (!title) {
        KR()?.showToast?.("请先填写笔记标题", 2200);
        $("kr-gc-title")?.focus();
        return;
      }
      if (createKind === "video" && !pendingVideoFile && !pendingImportedVideoDriveId && !extUrl) {
        KR()?.showToast?.("请选择本地视频或粘贴外部视频链接（也可点「改发图文」）", 2600);
        return;
      }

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

        // Bake per-image filters cleanly for multi-image graphic notes with adaptive payload cap
        const articleSteps = [];
        if (createKind === "article" && pendingArticleImages.length) {
          const perImgMaxW = pendingArticleImages.length > 6 ? 880 : 1080;
          const perImgQ = pendingArticleImages.length > 6 ? 0.72 : 0.80;
          const perImgMaxChars = Math.min(240_000, Math.floor(1_550_000 / Math.max(1, pendingArticleImages.length)));
          for (let i = 0; i < pendingArticleImages.length; i++) {
            const it = pendingArticleImages[i];
            const baked = await bakeImageCanvas(it.dataUrl, it.filter || "none", false, perImgMaxW, perImgQ, false, perImgMaxChars);
            articleSteps.push({ title: "", desc: "", tip: "", imageData: baked });
          }
        }

        const mergedTags = extractMergedTags(bodyRaw);
        const firstLineSummary = bodyRaw.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || "";
        const resolvedCover = pendingCoverData || (createKind === "article" ? (pendingArticleImages[0]?.thumbUrl || pendingArticleImages[0]?.dataUrl || "") : "");

        const chosenCat = $("kr-gc-category")?.value || (createKind === "article" ? "daily" : "posture");
        const includeDuration = createKind === "video" || FOLLOW_CATS.has(chosenCat);
        const payload = {
          ...(pendingImportedGuideId ? { id: pendingImportedGuideId } : {}),
          title,
          subtitle: firstLineSummary.slice(0, 120),
          category: chosenCat,
          kind: createKind,
          durationSec: pendingVideoDur || (includeDuration ? Math.round((Number($("kr-gc-dur-min")?.value) || 0) * 60) : 0),
          coverData: resolvedCover,
          videoUrl: createKind === "video" && !pendingVideoFile && !pendingImportedVideoDriveId ? extUrl : "",
          videoDriveId: createKind === "video" && !pendingVideoFile ? pendingImportedVideoDriveId : "",
          videoSource: (pendingVideoFile || pendingImportedVideoDriveId) ? "gdrive" : "url",
          articleBody: bodyRaw,
          steps: articleSteps,
          tags: mergedTags,
          workoutRef: pendingWorkoutRef,
          sourceRef: pendingSourceRef,
          mediaIds: pendingImportedMediaIds,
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
        renderTodayNotesRail();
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

  function scheduleDeferredGuidesFetch() {
    clearIdleGuideFetch();
    const hasDeepLink = (() => {
      try { return Boolean(new URLSearchParams(window.location.search).get("note")); } catch { return false; }
    })();
    const tabVisible = $("kr-view-guides") && !$("kr-view-guides").hidden;
    if (tabVisible || hasDeepLink) {
      fetchGuides(false);
      return;
    }
    const run = () => {
      idleFetchHandle = 0;
      idleFetchIsRic = false;
      if (KR()?.getState?.()?.authenticated && !loaded && !loading) {
        fetchGuides(false);
      }
    };
    if (typeof requestIdleCallback === "function") {
      idleFetchIsRic = true;
      idleFetchHandle = requestIdleCallback(run, { timeout: 3000 });
    } else {
      idleFetchIsRic = false;
      idleFetchHandle = setTimeout(run, 2200);
    }
  }

  window.KineticGuides = {
    onBoot() {
      bindGuideEvents();
      syncDraftIndicator();
      loadGuidesSwr(false);
      scheduleDeferredGuidesFetch();
    },
    onLogout() {
      clearIdleGuideFetch();
      try { localStorage.removeItem(guidesSwrKey()); } catch {}
      try { localStorage.removeItem("kr-guides-swr-v2"); } catch {}
      cleanupGuidePlayer();
      closeImageLightbox();
      releaseScrubVideo();
      loaded = false;
      loading = false;
      guides = [];
      currentGuide = null;
      replyTarget = null;
      composerOpen = false;
      deepLinkHandled = false;
      importedDraft = null;
      importBusy = false;
      gridDirty = false;
      shownNoteIds.clear();
      warmedVideoIds.clear();
      likeInFlight.clear();
      pinInFlight.clear();
      wakeLockDesired = false;
      const grid = $("kr-guides-grid");
      if (grid) grid.innerHTML = "";
      updateGuideNavCount();
    },
    cleanupGuidePlayer,
    cleanupPublisher: releaseScrubVideo,
    requestClosePublisher,
    closeDrawer,
    closeImageLightbox,
    navigateLightbox,
    closePreviewOverlay() {
      if ($("kr-xhs-preview-overlay")) $("kr-xhs-preview-overlay").hidden = true;
    },
    closeExitSheet() {
      if ($("kr-xhs-exit-sheet")) $("kr-xhs-exit-sheet").hidden = true;
    },
    render() {
      bindGuideEvents();
      clearIdleGuideFetch();
      if (gridDirty) renderGuidesGrid();
      fetchGuides(false);
    },
    renderTodayShowcase() {
      bindGuideEvents();
    },
    openShareWorkoutNote,
    openCreateGuideModal,
    onTabChange(tab) {
      if (tab === "guides") {
        bindGuideEvents();
        clearIdleGuideFetch();
        if (gridDirty) renderGuidesGrid();
        fetchGuides(false);
      } else {
        if (tab === "today") renderTodayNotesRail();
        releaseWakeLock();
      }
    }
  };
  if (KR()?.getState?.()?.authenticated) {
    window.KineticGuides.onBoot();
  }
})();
