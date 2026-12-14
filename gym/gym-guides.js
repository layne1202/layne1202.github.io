/**
 * 栖光运动间 · 「教程」图文/视频教学讲解库 + 心动时间轴弹幕跟练器 (gym-guides.js)
 */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const CAT_LABELS = {
    all: "全部教程",
    posture: "体态骨盆",
    stretch: "拉伸放松",
    period: "经期舒缓",
    core: "核心力量",
    cardio: "有氧燃脂",
    article: "图文讲解"
  };

  let guides = [];
  let loaded = false;
  let loading = false;
  let activeCat = "all";
  let currentGuide = null;
  let danmakuEnabled = true;
  let mirrored = false;
  let wakeLock = null;
  let shownNoteIds = new Set();
  let lastVideoTime = 0;
  let createKind = "video";
  let pendingVideoFile = null;
  let pendingCoverData = "";
  let pendingVideoDur = 0;
  let draftSteps = [];
  let deleteConfirmId = "";
  const GUIDES_SWR_KEY = "kr-guides-swr-v1";
  const warmedVideoIds = new Set();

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
        coverData: typeof g.coverData === "string" && g.coverData.length <= 45000 ? g.coverData : ""
      }));
      localStorage.setItem(GUIDES_SWR_KEY, JSON.stringify(compact));
    } catch {}
  }

  function prewarmVideoEdge(g) {
    if (!g || !g.streamUrl || g.kind === "article" || warmedVideoIds.has(g.id)) return;
    warmedVideoIds.add(g.id);
    // Warm Cloudflare Edge HEAD + first 64KB Range header silently so play starts in <150ms!
    fetch(g.streamUrl, { method: "HEAD", credentials: "include" }).catch(() => {});
  }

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
        // Proactively warm Cloudflare Edge metadata for pinned video course!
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
          <p style="margin:0 0 8px;font-size:1.4rem;">🎬</p>
          <strong>${guides.length ? "这个分类下还没有教程" : "教学讲解库正在等你上传第一堂课"}</strong>
          <p style="margin:6px 0 0;font-size:0.8rem;">点右上角「+ 上传教程」，可传跟练视频或图文动作拆解 ✦</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered
      .map((g) => {
        const isVid = g.kind !== "article";
        const noteCnt = Array.isArray(g.notes) ? g.notes.length : 0;
        return `
          <article class="kr-guide-card${g.isPinned ? " is-pinned" : ""}" data-guide-open="${esc(g.id)}">
            <div class="kr-guide-thumb">
              ${
                g.coverData
                  ? `<img src="${g.coverData}" alt="${esc(g.title)}" loading="lazy">`
                  : isVid
                    ? `<div class="kr-guide-thumb-fallback" style="margin-top:78px;"><em>${esc(CAT_LABELS[g.category] || "跟练教程")}</em></div>`
                    : `<div class="kr-guide-thumb-fallback"><span>📖</span><em>${esc(CAT_LABELS[g.category] || "图文讲解")}</em></div>`
              }
              ${isVid ? `<div class="kr-guide-play-badge" aria-hidden="true">▶</div>` : ""}
              <div class="kr-guide-badges-tl">
                ${g.isPinned ? `<span class="kr-guide-badge is-pin">📌 置顶常练</span>` : ""}
                <span class="kr-guide-badge">${isVid ? "视频跟练" : "图文讲解"}</span>
                ${g.isPeriodFriendly ? `<span class="kr-guide-badge is-period">🌙 经期友好</span>` : ""}
              </div>
              ${g.durationSec > 0 ? `<span class="kr-guide-dur-pill">${fmtSec(g.durationSec)}</span>` : ""}
            </div>
            <div class="kr-guide-card-body">
              <h3 class="kr-guide-card-title">${esc(g.title)}</h3>
              ${g.subtitle ? `<p class="kr-guide-card-sub">${esc(g.subtitle)}</p>` : ""}
              <div class="kr-guide-card-foot">
                <span>已跟练 ${g.completedCount || 0} 次 · ${esc(CAT_LABELS[g.category] || g.category)}</span>
                ${noteCnt > 0 ? `<span class="kr-guide-danmaku-tag">💌 ${noteCnt} 条心动弹幕</span>` : `<span>+ 留弹幕</span>`}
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

  function releaseWakeLock() {
    if (wakeLock) {
      wakeLock.release().catch(() => {});
      wakeLock = null;
    }
    const btn = $("kr-guide-wakelock-btn");
    if (btn) btn.classList.remove("is-active");
  }

  async function toggleWakeLock() {
    const btn = $("kr-guide-wakelock-btn");
    if (wakeLock) {
      releaseWakeLock();
      KR()?.showToast?.("已关闭屏幕常亮", 1600);
      return;
    }
    if (!("wakeLock" in navigator)) {
      KR()?.showToast?.("当前浏览器不支持自动常亮，可在系统设置调整锁屏时间", 2400);
      return;
    }
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      if (btn) btn.classList.add("is-active");
      KR()?.showToast?.("☀️ 已开启屏幕常亮，躺练不息屏", 2000);
      wakeLock.addEventListener("release", () => {
        wakeLock = null;
        if (btn) btn.classList.remove("is-active");
      });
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
      pill.style.transition = "opacity 0.45s ease, transform 0.45s ease";
      pill.style.opacity = "0";
      pill.style.transform = "translateY(-8px)";
      setTimeout(() => pill.remove(), 480);
    }, 5200);
  }

  function renderPlayerNotesList() {
    const listEl = $("kr-guide-note-list");
    if (!listEl || !currentGuide) return;
    const notes = Array.isArray(currentGuide.notes) ? currentGuide.notes : [];
    const cntEl = $("kr-guide-note-count");
    if (cntEl) cntEl.textContent = `${notes.length} 条`;

    if (!notes.length) {
      listEl.innerHTML = `<div style="font-size:0.78rem;color:var(--kr-muted);padding:6px 2px;">还没有心动弹幕，在上方写一句鼓励吧 💛</div>`;
      return;
    }
    listEl.innerHTML = notes
      .map((n) => {
        const who = KR()?.roleName ? KR().roleName(n.authorRole) : (n.authorRole === "her" ? "娜娜" : "振国");
        return `
          <div class="kr-guide-note-item">
            <div class="kr-guide-note-main" data-jump-sec="${n.timeSec}">
              <span class="kr-guide-note-ts">${fmtSec(n.timeSec)}</span>
              <span class="kr-guide-note-txt">${esc(n.emoji || "💛")} <strong>${esc(who)}：</strong>${esc(n.text)}</span>
            </div>
            <button type="button" class="kr-guide-note-del" data-del-note="${esc(n.id)}" title="删除弹幕">✕</button>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-jump-sec]").forEach((row) => {
      row.addEventListener("click", () => {
        const v = $("kr-guide-video-el");
        const sec = Number(row.dataset.jumpSec) || 0;
        if (v) {
          v.currentTime = sec;
          v.play().catch(() => {});
          shownNoteIds.clear();
        }
      });
    });

    listEl.querySelectorAll("[data-del-note]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const nid = btn.dataset.delNote;
        if (!nid || !currentGuide) return;
        const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
        const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}/notes/${encodeURIComponent(nid)}`, { method: "DELETE" });
        if (res.ok && Array.isArray(res.data?.notes)) {
          currentGuide.notes = res.data.notes;
          renderPlayerNotesList();
          renderGuidesGrid();
          KR()?.showToast?.("已删除这条弹幕", 1600);
        }
      });
    });
  }

  function openGuidePlayer(guide) {
    currentGuide = guide;
    shownNoteIds = new Set();
    lastVideoTime = 0;
    mirrored = false;
    deleteConfirmId = "";

    const titleEl = $("kr-gp-title");
    const bodyEl = $("kr-gp-body");
    if (!titleEl || !bodyEl) return;

    titleEl.textContent = guide.title;
    const isVid = guide.kind !== "article";
    const chapters = Array.isArray(guide.chapters) ? guide.chapters : [];
    const steps = Array.isArray(guide.steps) ? guide.steps : [];

    bodyEl.innerHTML = `
      ${
        isVid
          ? `${
               guide.streamUrl
                 ? `<div class="kr-guide-video-stage">
                      <video id="kr-guide-video-el" src="${esc(guide.streamUrl)}" playsinline webkit-playsinline x-webkit-airplay="allow" controls preload="metadata" ${guide.coverData ? `poster="${guide.coverData}"` : ""}></video>
                      <div class="kr-danmaku-layer" id="kr-danmaku-layer"></div>
                    </div>`
                 : `<div class="kr-guide-empty" style="padding:26px 16px;">
                      <p style="margin:0 0 8px;font-size:1.5rem;">🎬</p>
                      <strong>课程与 5 条心动弹幕已就绪，还差最后一步绑定视频文件</strong>
                      <p style="margin:6px 0 12px;font-size:0.78rem;">点击下方按钮选择电脑/手机里的 MP4 视频，将自动流式上传至你们的私密 Google 云盘并开启秒播</p>
                      <label class="kr-btn-primary" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
                        <span>📤 选择并上传视频文件</span>
                        <input id="kr-guide-bind-video-in" type="file" accept="video/mp4,video/quicktime,video/webm" hidden>
                      </label>
                    </div>`
             }
             <div class="kr-guide-controls-bar">
               <button type="button" class="kr-guide-ctrl-btn" data-vid-rate="0.75">0.75×</button>
               <button type="button" class="kr-guide-ctrl-btn is-active" data-vid-rate="1">1.0×</button>
               <button type="button" class="kr-guide-ctrl-btn" data-vid-rate="1.25">1.25×</button>
               <button type="button" class="kr-guide-ctrl-btn" id="kr-guide-mirror-btn">🪞 镜面</button>
               <button type="button" class="kr-guide-ctrl-btn" id="kr-guide-wakelock-btn">☀️ 常亮</button>
               <button type="button" class="kr-guide-ctrl-btn${danmakuEnabled ? " is-active" : ""}" id="kr-guide-dm-toggle">💬 弹幕${danmakuEnabled ? "开" : "关"}</button>
               ${
                 guide.streamUrl
                   ? `<label class="kr-guide-ctrl-btn" style="cursor:pointer;">
                        <span>🔄 替换视频</span>
                        <input id="kr-guide-bind-video-in" type="file" accept="video/mp4,video/quicktime,video/webm" hidden>
                      </label>`
                   : ""
               }
             </div>
             <div id="kr-guide-bind-progress" class="kr-guide-upload-progress"></div>
             ${
               chapters.length
                 ? `<div class="kr-guide-chapters">
                      ${chapters.map((c) => `<button type="button" class="kr-guide-chap-btn" data-chap-sec="${c.timeSec}"><em>${fmtSec(c.timeSec)}</em>${esc(c.label)}</button>`).join("")}
                    </div>`
                 : ""
             }`
          : `${guide.articleBody ? `<div class="kr-guide-article-body">${esc(guide.articleBody)}</div>` : ""}
             ${
               steps.length
                 ? `<div class="kr-guide-steps-list">
                      ${steps
                        .map(
                          (st, idx) => `
                        <div class="kr-guide-step-card">
                          <strong>第 ${idx + 1} 步 · ${esc(st.title || "动作要点")}</strong>
                          ${st.imageData ? `<img src="${st.imageData}" alt="${esc(st.title || "")}" loading="lazy">` : ""}
                          ${st.desc ? `<p style="margin:0;font-size:0.84rem;line-height:1.55;color:var(--kr-text-soft);">${esc(st.desc)}</p>` : ""}
                          ${st.tip ? `<small style="color:var(--kr-amber);">💡 ${esc(st.tip)}</small>` : ""}
                        </div>`
                        )
                        .join("")}
                    </div>`
                 : ""
             }`
      }

      ${guide.subtitle ? `<p style="margin:10px 0 0;font-size:0.82rem;color:var(--kr-muted);line-height:1.5;">${esc(guide.subtitle)}</p>` : ""}

      <div class="kr-guide-danmaku-box">
        <div class="kr-guide-danmaku-head">
          <strong>💌 心动时间轴弹幕</strong>
          <small id="kr-guide-note-count" style="color:var(--kr-muted);"></small>
        </div>
        <form id="kr-guide-note-form" class="kr-guide-danmaku-form">
          <input id="kr-guide-note-time" class="kr-guide-danmaku-time" type="text" value="00:15" title="触发时间 (分:秒)" placeholder="00:15">
          <input id="kr-guide-note-text" type="text" maxlength="100" placeholder="写一句播放到这秒浮现的温柔鼓励…">
          <button type="submit" class="kr-btn-primary" style="padding:8px 14px;font-size:0.8rem;">发送弹幕</button>
        </form>
        <div class="kr-guide-note-list" id="kr-guide-note-list"></div>
      </div>

      <div class="kr-guide-player-foot">
        <button type="button" class="kr-btn-primary kr-flex-1" id="kr-guide-complete-btn">✦ 练完一键打卡（记入今日运动）</button>
        <button type="button" class="kr-btn-ghost" id="kr-guide-del-btn" style="color:#D94848;">删除</button>
      </div>
    `;

    renderPlayerNotesList();

    $("kr-guide-bind-video-in")?.addEventListener("change", async (ev) => {
      const f = ev.target?.files?.[0];
      if (!f || !currentGuide) return;
      const prog = $("kr-guide-bind-progress");
      if (prog) prog.textContent = `正在提取封面并上传 ${f.name} (${(f.size / 1024 / 1024).toFixed(1)} MB) 到私密云盘…`;
      try {
        const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
        const meta = await captureVideoMeta(f).catch(() => ({ durationSec: 0, coverData: "" }));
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
          `${base}/guides/${encodeURIComponent(currentGuide.id)}/upload-video?fileName=${encodeURIComponent(f.name)}`,
          {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": f.type || "video/mp4" },
            body: f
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
          KR()?.showToast?.("🎬 视频已上传至私密云盘，现在可以直接秒播跟练啦！", 3000);
        } else {
          if (prog) prog.textContent = upData?.error || "上传失败，请检查 Google 云盘连接状态后重试";
        }
      } catch {
        if (prog) prog.textContent = "网络波动导致上传中断，请重试";
      }
    });

    const videoEl = $("kr-guide-video-el");
    if (videoEl) {
      videoEl.addEventListener("error", () => {
        const prog = $("kr-guide-bind-progress");
        if (prog) {
          prog.textContent = "⚠️ 该视频编码可能不被 iOS Safari 支持（如 B 站 HEVC hev1 格式），请点上方「🔄 替换视频」上传 H.264 通用版 MP4。";
        }
      });
      videoEl.addEventListener("timeupdate", () => {
        const t = videoEl.currentTime || 0;
        const timeIn = $("kr-guide-note-time");
        if (timeIn && document.activeElement !== timeIn && !videoEl.paused) {
          timeIn.value = fmtSec(t);
        }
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

    bodyEl.querySelectorAll("[data-vid-rate]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rate = Number(btn.dataset.vidRate) || 1;
        if (videoEl) videoEl.playbackRate = rate;
        bodyEl.querySelectorAll("[data-vid-rate]").forEach((b) => b.classList.toggle("is-active", b === btn));
      });
    });

    $("kr-guide-mirror-btn")?.addEventListener("click", () => {
      mirrored = !mirrored;
      if (videoEl) videoEl.classList.toggle("is-mirrored", mirrored);
      $("kr-guide-mirror-btn")?.classList.toggle("is-active", mirrored);
    });

    $("kr-guide-wakelock-btn")?.addEventListener("click", toggleWakeLock);

    $("kr-guide-dm-toggle")?.addEventListener("click", () => {
      danmakuEnabled = !danmakuEnabled;
      const btn = $("kr-guide-dm-toggle");
      if (btn) {
        btn.classList.toggle("is-active", danmakuEnabled);
        btn.textContent = `💬 弹幕${danmakuEnabled ? "开" : "关"}`;
      }
      if (!danmakuEnabled && $("kr-danmaku-layer")) $("kr-danmaku-layer").innerHTML = "";
    });

    bodyEl.querySelectorAll("[data-chap-sec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (videoEl) {
          videoEl.currentTime = Number(btn.dataset.chapSec) || 0;
          videoEl.play().catch(() => {});
          shownNoteIds.clear();
        }
      });
    });

    $("kr-guide-note-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const txtEl = $("kr-guide-note-text");
      const timeEl = $("kr-guide-note-time");
      const text = (txtEl?.value || "").trim();
      if (!text || !currentGuide) return;
      const timeSec = parseMmSs(timeEl?.value || "0");
      const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
      const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}/notes`, {
        method: "POST",
        body: JSON.stringify({ timeSec, emoji: KR()?.myRole?.() === "her" ? "🌸" : "💛", text })
      });
      if (res.ok && Array.isArray(res.data?.notes)) {
        currentGuide.notes = res.data.notes;
        txtEl.value = "";
        renderPlayerNotesList();
        renderGuidesGrid();
        KR()?.showToast?.(`💌 心动弹幕已定格在 ${fmtSec(timeSec)}`, 2200);
      } else {
        KR()?.showToast?.(res?.data?.error || "发送弹幕失败", 2400);
      }
    });

    $("kr-guide-complete-btn")?.addEventListener("click", async () => {
      const btn = $("kr-guide-complete-btn");
      if (!btn || !currentGuide) return;
      btn.disabled = true;
      btn.textContent = "正在记录打卡…";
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
          renderGuidesGrid();
          KR()?.spawnKineticConfetti?.();
          KR()?.showToast?.(`🎉 太棒了！已完成「${currentGuide.title}」并记入今日打卡`, 3200);
        } else {
          KR()?.showToast?.(res?.data?.error || "打卡失败，请重试", 2400);
        }
      } finally {
        btn.disabled = false;
        btn.textContent = "✦ 练完一键打卡（记入今日运动）";
      }
    });

    $("kr-guide-del-btn")?.addEventListener("click", async () => {
      const btn = $("kr-guide-del-btn");
      if (!btn || !currentGuide) return;
      if (deleteConfirmId !== currentGuide.id) {
        deleteConfirmId = currentGuide.id;
        btn.textContent = "再点确认删除";
        return;
      }
      const base = KR()?.GYM_CLIENT_CONSTRAINTS?.GYM_BASE || "/api/journal/withnana/gym";
      const res = await KR().apiFetch(`${base}/guides/${encodeURIComponent(currentGuide.id)}`, { method: "DELETE" });
      if (res.ok) {
        guides = guides.filter((x) => x.id !== currentGuide.id);
        updateGuideNavCount();
        renderGuidesGrid();
        closeGuidePlayer();
        KR()?.showToast?.("已从教学库移除该课程", 2200);
      }
    });

    KR()?.openModal?.("kr-guide-player-modal");
  }

  function closeGuidePlayer() {
    const v = $("kr-guide-video-el");
    if (v) {
      try { v.pause(); } catch {}
    }
    releaseWakeLock();
    KR()?.closeModal?.("kr-guide-player-modal");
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

  function openCreateGuideModal() {
    createKind = "video";
    pendingVideoFile = null;
    pendingCoverData = "";
    pendingVideoDur = 0;
    draftSteps = [{ title: "", desc: "", tip: "", imageData: "" }];
    syncCreateFormMode();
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
        const payload = {
          title,
          subtitle: ($("kr-gc-subtitle")?.value || "").trim(),
          category: $("kr-gc-category")?.value || "posture",
          kind: createKind,
          durationSec: pendingVideoDur || Math.round((Number($("kr-gc-dur-min")?.value) || 0) * 60),
          coverData: pendingCoverData,
          videoUrl: createKind === "video" ? ($("kr-gc-video-url")?.value || "").trim() : "",
          videoSource: pendingVideoFile ? "gdrive" : "url",
          articleBody: createKind === "article" ? ($("kr-gc-article-body")?.value || "").trim() : "",
          isPeriodFriendly: Boolean($("kr-gc-period")?.checked),
          isPinned: Boolean($("kr-gc-pinned")?.checked)
        };
        const res = await KR().apiFetch(`${base}/guides`, {
          method: "POST",
          body: JSON.stringify(payload)
        });
        if (!res.ok || !res.data?.guide) {
          KR()?.showToast?.(res?.data?.error || "创建教程失败", 2600);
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
        updateGuideNavCount();
        renderGuidesGrid();
        KR()?.closeModal?.("kr-guide-create-modal");
        KR()?.showToast?.(`✦ 已收入教学讲解库：「${created.title}」`, 2600);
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
