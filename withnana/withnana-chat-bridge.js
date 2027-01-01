/**
 * 千里暖居 · 双人聊天桥接层 (withnana-chat-bridge.js)
 * 无缝复用 ../gym/gym-chat.js 的全套微信级双人实时聊天引擎（气泡、语音、贴纸、引用、撤回、拍一拍、随手拍、奖励券、约练邀请），
 * 与小屋共享登录态、共享后端 /api/journal/withnana/gym/* 数据，历史消息零迁移、零丢失。
 */
(function () {
  "use strict";

  const GYM_BASE = "/api/journal/withnana/gym";
  const LAMP_STORAGE_KEY = "withnana-lamp-state-v2";

  function getBeijingToday() {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function getLampCycleKey() {
    // Shift Beijing time (UTC+8) back 6h (UTC+2) so hours 00:00..05:59 belong to yesterday's lamp cycle
    const d = new Date(Date.now() + 2 * 3600 * 1000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  }

  const SPORTS = [
    { id: "badminton", name: "羽毛球", label: "羽毛球", icon: "🏸", hasDist: false },
    { id: "incline", name: "爬坡走", label: "爬坡走", icon: "⛰️", hasDist: true },
    { id: "posture", name: "体态改善", label: "体态改善", icon: "🧘‍♀️", hasDist: false },
    { id: "run", name: "跑步", label: "跑步", icon: "🏃", hasDist: true },
    { id: "swim", name: "游泳", label: "游泳", icon: "🏊", hasDist: true },
    { id: "strength", name: "力量训练", label: "力量训练", icon: "🏋️", hasDist: false },
    { id: "cycling", name: "骑行", label: "骑行", icon: "🚴", hasDist: true },
    { id: "stretch", name: "拉伸放松", label: "拉伸放松", icon: "✨", hasDist: false }
  ];
  const SPORT_MAP = Object.fromEntries(SPORTS.map((s) => [s.id, s]));

  let hostRef = null;
  let booted = false;
  let hydrating = false;
  let hydrated = false;
  let workoutsLoaded = false;
  const CHAT_SWR_KEY = "wn-chat-swr-v1";

  const chatState = {
    authenticated: false,
    activeTab: "now",
    viewer: { role: "him", isOwner: false },
    profile: { him: { name: "振国" }, her: { name: "娜娜" } },
    today: getBeijingToday(),
    messages: [],
    unreadChatCount: 0,
    lastChatSyncAt: "",
    partnerStatuses: { him: null, her: null },
    coupons: [],
    activeInvites: [],
    workouts: []
  };

  function loadChatSwr() {
    try {
      const raw = localStorage.getItem(CHAT_SWR_KEY);
      if (!raw) return false;
      const snap = JSON.parse(raw);
      if (!snap || snap.role !== myRole()) return false;
      if (Array.isArray(snap.messages) && snap.messages.length && !chatState.messages.length) {
        chatState.messages = snap.messages;
      }
      if (snap.partnerStatuses) chatState.partnerStatuses = snap.partnerStatuses;
      if (Array.isArray(snap.coupons)) chatState.coupons = snap.coupons;
      if (snap.lastChatSyncAt) chatState.lastChatSyncAt = snap.lastChatSyncAt;
      if (Number.isFinite(Number(snap.unreadChatCount))) {
        chatState.unreadChatCount = Number(snap.unreadChatCount);
      }
      return true;
    } catch {
      return false;
    }
  }

  function saveChatSwr() {
    try {
      const compactMsgs = (chatState.messages || []).slice(-55).map((m) => {
        if (!m || !m.payload) return m;
        const p = { ...m.payload };
        if (typeof p.audioData === "string" && p.audioData.length > 40000) delete p.audioData;
        if (typeof p.imageData === "string" && p.imageData.length > 55000) delete p.imageData;
        return { ...m, payload: p };
      });
      localStorage.setItem(
        CHAT_SWR_KEY,
        JSON.stringify({
          role: myRole(),
          savedAt: Date.now(),
          lastChatSyncAt: chatState.lastChatSyncAt || "",
          unreadChatCount: chatState.unreadChatCount || 0,
          partnerStatuses: chatState.partnerStatuses || { him: null, her: null },
          coupons: (chatState.coupons || []).slice(0, 20),
          messages: compactMsgs
        })
      );
    } catch {}
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function myRole() {
    return chatState.viewer?.role === "her" ? "her" : "him";
  }

  function partnerRole() {
    return myRole() === "him" ? "her" : "him";
  }

  function roleName(role) {
    if (role === "her") return chatState.profile?.her?.name || "娜娜";
    return chatState.profile?.him?.name || "振国";
  }

  function normalizeSportType(raw) {
    const k = String(raw || "").trim().toLowerCase();
    return SPORT_MAP[k] ? k : "posture";
  }

  function formatDistDisplay(typeOrKm, maybeKm) {
    const hasType = maybeKm !== undefined;
    const type = hasType ? String(typeOrKm || "").trim().toLowerCase() : "";
    const n = Number(hasType ? maybeKm : typeOrKm);
    if (!Number.isFinite(n) || n <= 0) return "";
    if (type === "swim") return `${Math.round(n * 1000)} m`;
    return n >= 10 ? `${n.toFixed(1)} km` : `${n.toFixed(2)} km`;
  }

  function formatPace(durMin, distKm) {
    const d = Number(durMin);
    const k = Number(distKm);
    if (!Number.isFinite(d) || !Number.isFinite(k) || d <= 0 || k <= 0.1) return "";
    const pace = d / k;
    const m = Math.floor(pace);
    const s = Math.round((pace - m) * 60);
    return `${m}'${String(s).padStart(2, "0")}"/km`;
  }

  async function apiFetch(url, opts = {}) {
    try {
      const headers = { ...(opts.headers || {}) };
      if (opts.body && !(opts.body instanceof FormData) && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
      }
      const res = await fetch(url, {
        credentials: "include",
        cache: "no-store",
        ...opts,
        headers
      });
      const data = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, data };
    } catch (err) {
      return { ok: false, status: 0, data: { error: err?.message || "网络异常" } };
    }
  }

  function renderNavBadges() {
    const cnt = Math.max(0, Number(chatState.unreadChatCount) || 0);
    const txt = cnt > 99 ? "99+" : String(cnt);
    ["wn-mob-chat-unread", "wn-desk-chat-unread"].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.hidden = cnt <= 0;
      if (cnt > 0) el.textContent = txt;
    });
  }

  function openModal(id, customTitle) {
    const el = document.getElementById(id);
    if (!el) return;
    if (id === "kr-chat-workout-modal") {
      const titleEl = el.querySelector(".kr-modal-head h3");
      if (titleEl) titleEl.textContent = customTitle || "分享运动战绩";
    }
    el.hidden = false;
    document.body.classList.add("wn-modal-open");
    hostRef?.onOverlayToggle?.();
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = true;
    if (id === "kr-chat-workout-modal") {
      const titleEl = el.querySelector(".kr-modal-head h3");
      if (titleEl) titleEl.textContent = "分享运动战绩";
    }
    const anyOpen = document.querySelector(".wn-modal:not([hidden]), .kr-modal:not([hidden])");
    if (!anyOpen) document.body.classList.remove("wn-modal-open");
    hostRef?.onOverlayToggle?.();
  }

  function compressChatImage(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error("读取图片失败"));
        return;
      }
      const objectUrl = URL.createObjectURL(file);
      const cleanup = () => {
        try { URL.revokeObjectURL(objectUrl); } catch {}
      };
      const img = new Image();
      img.onerror = () => {
        cleanup();
        reject(new Error("图片解析失败"));
      };
      img.onload = () => {
        try {
          const maxSide = 1100;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxSide || h > maxSide) {
            const r = Math.min(maxSide / w, maxSide / h);
            w = Math.max(1, Math.round(w * r));
            h = Math.max(1, Math.round(h * r));
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          let q = 0.8;
          let dataUrl = canvas.toDataURL("image/jpeg", q);
          while (dataUrl.length > 340000 && q > 0.36) {
            q -= 0.1;
            dataUrl = canvas.toDataURL("image/jpeg", q);
          }
          cleanup();
          resolve({ imageData: dataUrl, dataUrl, width: w, height: h });
        } catch (err) {
          cleanup();
          reject(err || new Error("图片处理失败"));
        }
      };
      img.src = objectUrl;
    });
  }

  function spawnEmojiBomb(emoji = "✨", count = 12) {
    const layer = document.createElement("div");
    layer.className = "wn-chat-rain-layer";
    layer.setAttribute("aria-hidden", "true");
    const n = Math.min(18, Math.max(6, Number(count) || 10));
    for (let i = 0; i < n; i++) {
      const s = document.createElement("span");
      s.className = "wn-chat-rain-drop";
      s.textContent = emoji;
      s.style.left = `${6 + Math.random() * 88}%`;
      s.style.animationDelay = `${(Math.random() * 0.45).toFixed(2)}s`;
      s.style.animationDuration = `${(1.25 + Math.random() * 0.65).toFixed(2)}s`;
      s.style.fontSize = `${Math.round(18 + Math.random() * 12)}px`;
      layer.appendChild(s);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 2200);
  }

  let sharedBeepCtx = null;

  function playKineticBeep() {
    try {
      let ctx = null;
      try {
        ctx = window.WithNanaCottageData?.CottageAudio?.ensureCtx?.() || null;
      } catch {}
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!sharedBeepCtx || sharedBeepCtx.state === "closed") {
          sharedBeepCtx = new AC();
        }
        ctx = sharedBeepCtx;
      }
      if (ctx.state === "suspended" || ctx.state === "interrupted") {
        ctx.resume().catch(() => {});
      }
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
      g.gain.setValueAtTime(0.04, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch {}
  }

  let vpBound = false;
  function syncMobileChatViewport() {
    const view = document.getElementById("wn-view-chat");
    if (!view || chatState.activeTab !== "chat" || window.innerWidth > 768) {
      document.body.classList.remove("is-wn-kb-open");
      if (view) {
        view.style.top = "";
        view.style.height = "";
        view.style.bottom = "";
      }
      return;
    }
    const vv = window.visualViewport;
    const hdr = document.querySelector(".wn-header");
    const hdrH = hdr ? Math.round(hdr.getBoundingClientRect().height) : 54;
    const kbOpen = Boolean(vv && window.innerHeight - vv.height > 110);
    document.body.classList.toggle("is-wn-kb-open", kbOpen);
    if (kbOpen && vv) {
      const topPx = Math.max(0, Math.round(vv.offsetTop + hdrH));
      const hPx = Math.max(200, Math.round(vv.height - hdrH));
      view.style.top = `${topPx}px`;
      view.style.height = `${hPx}px`;
      view.style.bottom = "auto";
      const tl = document.getElementById("kr-chat-timeline");
      if (tl) tl.scrollTop = tl.scrollHeight;
    } else {
      view.style.top = `${hdrH}px`;
      view.style.height = "";
      view.style.bottom = "";
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    }
  }

  function bindViewportSync() {
    if (vpBound) return;
    vpBound = true;
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener("resize", syncMobileChatViewport);
      vv.addEventListener("scroll", syncMobileChatViewport);
    }
    window.addEventListener("resize", syncMobileChatViewport);
    document.getElementById("kr-chat-input")?.addEventListener("focus", () => {
      setTimeout(syncMobileChatViewport, 120);
      setTimeout(syncMobileChatViewport, 360);
    });
    document.getElementById("kr-chat-input")?.addEventListener("blur", () => {
      setTimeout(syncMobileChatViewport, 160);
    });
  }

  function bindModalCloseHandlers() {
    bindViewportSync();
    document.querySelectorAll(".kr-modal [data-close-modal]").forEach((btn) => {
      if (btn.dataset.wnChatCloseBound) return;
      btn.dataset.wnChatCloseBound = "1";
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
  }

  async function ensureWorkoutsLoaded() {
    const titleEl = document.querySelector("#kr-chat-workout-modal .kr-modal-head h3");
    if (titleEl) titleEl.textContent = "分享运动战绩";
    if (workoutsLoaded || !chatState.authenticated) return;
    workoutsLoaded = true;
    const res = await apiFetch(`${GYM_BASE}/bootstrap`);
    if (res.ok && res.data) {
      if (res.data.today) chatState.today = res.data.today;
      if (Array.isArray(res.data.workouts)) chatState.workouts = res.data.workouts;
    }
  }

  async function hydrateChatData(force = false) {
    if (!chatState.authenticated) return;
    if (hydrating) return;
    if (hydrated && !force) return;
    hydrating = true;
    try {
      // Single ultra-fast RTT: fetch ONLY /messages?limit=60 (eliminates redundant /gym/bootstrap on Cottage boot!)
      const msgRes = await apiFetch(`${GYM_BASE}/messages?limit=60`);
      if (msgRes.ok && msgRes.data) {
        if (Array.isArray(msgRes.data.messages)) chatState.messages = msgRes.data.messages;
        if (Number.isFinite(Number(msgRes.data.unreadChatCount))) {
          chatState.unreadChatCount = Number(msgRes.data.unreadChatCount);
        }
        if (msgRes.data.serverTime) chatState.lastChatSyncAt = msgRes.data.serverTime;
        if (msgRes.data.partnerStatuses) chatState.partnerStatuses = msgRes.data.partnerStatuses;
        if (Array.isArray(msgRes.data.coupons)) chatState.coupons = msgRes.data.coupons;
        if (Array.isArray(msgRes.data.activeInvites)) chatState.activeInvites = msgRes.data.activeInvites;
      }
      hydrated = true;
      saveChatSwr();
      renderNavBadges();
      window.KineticChat?.render?.();
    } finally {
      hydrating = false;
    }
  }

  let wnStateRef = null;

  function getChatHeaderSubtitle() {
    const p = wnStateRef?.profile || chatState.profile;
    const other = partnerRole();
    const city = other === "her" ? (p?.her?.city || "太原") : (p?.him?.city || "上海");
    const weatherObj = other === "her" ? wnStateRef?.twinWeather?.her : wnStateRef?.twinWeather?.him;
    const parts = [];
    const tempVal = weatherObj ? (weatherObj.tempC ?? weatherObj.temp) : null;
    const descVal = weatherObj ? (weatherObj.label || weatherObj.desc || "") : "";
    if (weatherObj && tempVal !== null && tempVal !== undefined && Number.isFinite(Number(tempVal))) {
      parts.push(`${city} ${Math.round(Number(tempVal))}°C ${descVal}`.trim());
    } else {
      parts.push(`${city} · 双城私语`);
    }
    // Gentle Cottage Period Care linkage (soft, non-intrusive hint for him when Nana is on period/cramp day)
    if (myRole() === "him") {
      const pc = wnStateRef?.cottageV2?.prefs?.periodCare;
      const today = chatState.today || getBeijingToday();
      const activeCycle = (pc?.cycles || []).find((c) => {
        const start = c?.startDate || c?.start;
        const end = c?.endDate || c?.end;
        return Boolean(start && today >= start && (!end || today <= end));
      });
      const todayCramp = (pc?.crampLogs || []).some((x) => (typeof x === "string" ? x : x?.date) === today);
      if (activeCycle || todayCramp) {
        parts.push("🫖 暖茶关怀期");
      }
    }
    return parts.join(" · ");
  }

  function resolveGalleryThumbSrc(ph) {
    if (!ph || ph.isSealed) return "";
    if (typeof hostRef?.getPhotoThumbSrc === "function") {
      const src = hostRef.getPhotoThumbSrc(ph);
      if (src) return src;
    }
    return ph.thumbData || ph.imageData || "";
  }

  async function resolveAndCompressGalleryPhoto(ph) {
    const src = resolveGalleryThumbSrc(ph);
    if (!src) throw new Error("照片尚未就绪");
    if (src.startsWith("data:image/") && src.length <= 340000) {
      return { imageData: src, width: ph.width || 640, height: ph.height || 480 };
    }
    const resp = await fetch(src, { credentials: "include" });
    if (!resp.ok) throw new Error("获取照片失败");
    const blob = await resp.blob();
    return compressChatImage(blob);
  }

  function openGallerySharePicker(onPick) {
    const photos = (wnStateRef?.photos || []).filter((ph) => ph && !ph.isSealed && resolveGalleryThumbSrc(ph)).slice(0, 24);
    const listEl = document.getElementById("kr-chat-wk-pick-list");
    if (!listEl) return;
    const modalTitle = "🖼️ 从影壁挑选合照发进聊天";
    if (!photos.length) {
      listEl.innerHTML = `<div style="padding:24px;text-align:center;color:var(--kr-muted);font-size:0.84rem;">影壁还没有照片，先去影壁上传合影吧 ✦</div>`;
      openModal("kr-chat-workout-modal", modalTitle);
      return;
    }
    if (typeof hostRef?.warmPhotoThumbnails === "function") {
      hostRef.warmPhotoThumbnails(photos.map((p) => p.id), true).catch(() => {});
    }
    listEl.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;">
        ${photos
          .map((ph) => {
            const thumbSrc = resolveGalleryThumbSrc(ph);
            return `
          <button type="button" data-pick-gal-ph="${escapeHtml(ph.id)}" style="padding:0;border:1px solid var(--kr-border);border-radius:12px;overflow:hidden;background:var(--kr-surface-2);cursor:pointer;text-align:left;">
            <img data-thumb-pid="${escapeHtml(ph.id)}" src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(ph.caption || ph.city || "合照")}" style="width:100%;aspect-ratio:1/1;object-fit:cover;display:block;">
            <div style="padding:4px 6px;font-size:0.7rem;color:var(--kr-text-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(ph.city || ph.takenDate || "影壁")}</div>
          </button>`;
          })
          .join("")}
      </div>`;
    listEl.querySelectorAll("[data-pick-gal-ph]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const ph = photos.find((x) => x.id === btn.dataset.pickGalPh);
        if (!ph) return;
        closeModal("kr-chat-workout-modal");
        const capParts = [ph.city ? `📍${ph.city}` : "", ph.takenDate || "", ph.caption || ph.title || ""].filter(Boolean);
        try {
          const compressed = await resolveAndCompressGalleryPhoto(ph);
          await onPick({
            imageData: compressed.imageData,
            width: compressed.width || ph.width || 640,
            height: compressed.height || ph.height || 480,
            caption: capParts.join(" · ").slice(0, 120)
          });
        } catch {
          hostRef?.showToast?.("照片加载失败，请稍后重试", 2200);
        }
      });
    });
    openModal("kr-chat-workout-modal", modalTitle);
  }

  function renderSilentCareStrip() {
    const strip = document.getElementById("kr-chat-care-strip");
    if (!strip) return;
    if (myRole() !== "him") {
      strip.hidden = true;
      return;
    }
    const today = chatState.today || getBeijingToday();
    try {
      if (localStorage.getItem("wn-care-strip-dismissed") === today) {
        strip.hidden = true;
        return;
      }
    } catch {}
    const pc = wnStateRef?.cottageV2?.prefs?.periodCare;
    const cycles = Array.isArray(pc?.cycles) ? pc.cycles : [];
    const isOnPeriod = cycles.some((c) => {
      const start = c?.startDate || c?.start;
      const end = c?.endDate || c?.end;
      return Boolean(start && today >= start && (!end || today <= end));
    });
    if (isOnPeriod) {
      strip.hidden = true;
      return;
    }
    const cramps = Array.isArray(pc?.crampLogs) ? pc.crampLogs : [];
    const latestCramp = cramps
      .map((c) => (typeof c === "string" ? c : c?.date))
      .filter(Boolean)
      .sort()
      .pop();
    if (!latestCramp) {
      strip.hidden = true;
      return;
    }
    const cycleStartedAfterCramp = cycles.some((c) => {
      const start = c?.startDate || c?.start;
      return Boolean(start && start >= latestCramp);
    });
    if (cycleStartedAfterCramp) {
      strip.hidden = true;
      return;
    }
    const diffDays = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${latestCramp}T00:00:00Z`)) / 86400000);
    if (diffDays >= 6 && diffDays <= 10) {
      const left = Math.max(0, 8 - diffDays);
      const msg = left === 0
        ? "🫖 贴心提示：今天大约是娜娜预计经期日，记得多哄哄她、备好暖意～"
        : `🫖 贴心提示：距娜娜预计经期还有约 ${left} 天，这几天记得多顺着她、别惹生气～`;
      strip.innerHTML = `<span>${escapeHtml(msg)}</span><button type="button" id="kr-care-strip-close" aria-label="今日不再提示">×</button>`;
      strip.hidden = false;
      strip.querySelector("#kr-care-strip-close")?.addEventListener("click", () => {
        strip.hidden = true;
        try { localStorage.setItem("wn-care-strip-dismissed", today); } catch {}
      });
    } else {
      strip.hidden = true;
    }
  }

  function triggerHeartbeatEffect() {
    try { navigator.vibrate?.([40, 60, 90]); } catch {}
    const glow = document.createElement("div");
    glow.className = "wn-heartbeat-glow";
    document.body.appendChild(glow);
    setTimeout(() => glow.remove(), 1100);
    spawnEmojiBomb("💓", 10);
  }

  function launchSyncCountdown(title = "一起开始啦") {
    const ov = document.createElement("div");
    ov.className = "wn-sync-countdown-overlay";
    ov.innerHTML = `<div class="wn-sync-cd-card"><small>${escapeHtml(title)}</small><strong id="wn-sync-cd-num">3</strong></div>`;
    document.body.appendChild(ov);
    const numEl = ov.querySelector("#wn-sync-cd-num");
    let step = 3;
    const tick = () => {
      if (step > 0) {
        if (numEl) numEl.textContent = String(step);
        playKineticBeep();
        try { navigator.vibrate?.(35); } catch {}
        step--;
        setTimeout(tick, 900);
      } else {
        if (numEl) numEl.textContent = "开始 ✦";
        try { navigator.vibrate?.([50, 40, 80]); } catch {}
        spawnEmojiBomb("✨", 14);
        setTimeout(() => ov.remove(), 1100);
      }
    };
    tick();
  }

  function openMusicSharePicker(onPick) {
    const listEl = document.getElementById("kr-chat-wk-pick-list");
    if (!listEl) return;
    const builtIn = window.WithNanaCottageData?.VINYL_TRACKS || [
      { id: "vinyl_rain", title: "雨夜黑胶 · 暖灯慢摇", artist: "千里暖居精选" },
      { id: "vinyl_dawn", title: "清晨咖啡 · 轻爵士", artist: "千里暖居精选" },
      { id: "vinyl_stars", title: "双城星光 · 钢琴晚安曲", artist: "千里暖居精选" }
    ];
    const cloudTracks = Array.isArray(window.__wnCottageCtrl?.cloudTracks) ? window.__wnCottageCtrl.cloudTracks : [];
    const byId = new Map();
    [...cloudTracks, ...builtIn].forEach((t) => {
      if (t?.id) byId.set(String(t.id), t);
    });
    const rawFavs = Array.isArray(wnStateRef?.cottageV2?.prefs?.music?.favorites)
      ? wnStateRef.cottageV2.prefs.music.favorites
      : [];
    const seenIds = new Set();
    const favs = [];
    for (const f of rawFavs) {
      let item = null;
      if (typeof f === "string") {
        const hit = byId.get(f);
        if (hit) item = { id: hit.id, title: hit.title || "收藏曲目", artist: hit.artist || "云盘黑胶" };
      } else if (f && typeof f === "object") {
        const fid = String(f.id || f.trackId || "");
        const hit = fid ? byId.get(fid) : null;
        item = {
          id: fid || hit?.id || "",
          title: f.title || f.name || hit?.title || "收藏曲目",
          artist: f.artist || hit?.artist || "云盘歌单"
        };
      }
      if (item && (!item.id || !seenIds.has(String(item.id)))) {
        if (item.id) seenIds.add(String(item.id));
        favs.push(item);
      }
    }
    const restCloud = cloudTracks
      .filter((t) => t && t.id && !seenIds.has(String(t.id)))
      .map((t) => ({ id: t.id, title: t.title || "云盘黑胶", artist: t.artist || "云盘黑胶" }));
    const restBuiltIn = builtIn.filter((t) => !t?.id || !seenIds.has(String(t.id)));
    const tracks = [...favs, ...restCloud, ...restBuiltIn].slice(0, 16);
    listEl.innerHTML = tracks
      .map(
        (t, i) => `
        <button type="button" data-pick-track="${i}" style="display:flex;align-items:center;justify-content:space-between;width:100%;padding:11px 13px;margin-bottom:8px;border-radius:14px;border:1px solid var(--kr-border);background:var(--kr-surface-2);color:var(--kr-text);cursor:pointer;text-align:left;">
          <div>
            <strong style="display:block;font-size:0.88rem;">🎵 ${escapeHtml(t.title)}</strong>
            <small style="color:var(--kr-muted);font-size:0.74rem;">${escapeHtml(t.artist || "小屋黑胶")}</small>
          </div>
          <span style="color:var(--kr-amber);font-size:0.78rem;font-weight:600;">递给 TA →</span>
        </button>`
      )
      .join("");
    listEl.querySelectorAll("[data-pick-track]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const t = tracks[Number(btn.dataset.pickTrack)];
        closeModal("kr-chat-workout-modal");
        if (t) await onPick(t);
      });
    });
    openModal("kr-chat-workout-modal", "🎵 递给 TA 一首小屋黑胶");
  }

  function openSyncTogetherPicker(onPick) {
    const listEl = document.getElementById("kr-chat-wk-pick-list");
    if (!listEl) return;
    const presets = [
      { kind: "movie", emoji: "🎬", title: "3-2-1 一起点开同一部电影", durationMin: 90 },
      { kind: "pelvis", emoji: "🧘‍♀️", title: "一起做 8 分钟骨盆回正", durationMin: 8 },
      { kind: "focus", emoji: "📚", title: "一起静音专注 25 分钟", durationMin: 25 },
      { kind: "water", emoji: "🍵", title: "一起喝杯温水休息 5 分钟", durationMin: 5 }
    ];
    listEl.innerHTML = presets
      .map(
        (it, i) => `
        <button type="button" data-pick-sync="${i}" style="display:flex;align-items:center;gap:11px;width:100%;padding:12px 13px;margin-bottom:8px;border-radius:14px;border:1px solid var(--kr-border);background:var(--kr-surface-2);color:var(--kr-text);cursor:pointer;text-align:left;">
          <span style="font-size:1.35rem;">${it.emoji}</span>
          <div style="flex:1;">
            <strong style="display:block;font-size:0.88rem;">${escapeHtml(it.title)}</strong>
            <small style="color:var(--kr-muted);font-size:0.74rem;">预计 ${it.durationMin} 分钟 · 双方点就位后同步倒数</small>
          </div>
        </button>`
      )
      .join("");
    listEl.querySelectorAll("[data-pick-sync]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const it = presets[Number(btn.dataset.pickSync)];
        closeModal("kr-chat-workout-modal");
        if (it) await onPick(it);
      });
    });
    openModal("kr-chat-workout-modal", "⏱️ 邀 TA 异地同步做一件事");
  }

  function handleCottageEventJump(eventKind, targetId) {
    if (eventKind === "letter") {
      hostRef?.switchTab?.("letters");
    } else if (eventKind === "reunion") {
      hostRef?.switchTab?.("reunions");
    } else if (eventKind === "wish" || eventKind === "wish_done") {
      hostRef?.switchTab?.("footprints");
      hostRef?.showToast?.("已前往足迹与愿望口袋 ✦", 1800);
    } else if (eventKind === "back_note") {
      hostRef?.switchTab?.("gallery");
      if (targetId && typeof hostRef?.openLightboxById === "function") {
        setTimeout(() => hostRef.openLightboxById(targetId, true), 260);
      }
    } else if (
      eventKind === "gym_guide_new" ||
      eventKind === "gym_danmaku_new" ||
      eventKind === "gym_note_like" ||
      eventKind === "gym_note_comment"
    ) {
      window.location.href = targetId
        ? `../gym/?note=${encodeURIComponent(targetId)}#guides`
        : "../gym/#guides";
    } else if (eventKind === "gym_workout" || eventKind === "gym_milestone" || eventKind === "gym_rest_day") {
      window.location.href = "../gym/";
    } else {
      hostRef?.switchTab?.("now");
    }
  }

  async function turnOffCottageLamp() {
    const cycle = getLampCycleKey();
    const res = await apiFetch("/api/journal/withnana/home/prefs", {
      method: "PUT",
      body: JSON.stringify({ lampState: { cycle, level: 0 } })
    });
    if (res.ok) {
      const savedLamp = res.data?.cottageV2?.prefs?.lampState || {
        cycle,
        level: 0,
        by: myRole(),
        updatedAt: new Date().toISOString()
      };
      if (wnStateRef) {
        if (res.data?.cottageV2) {
          wnStateRef.cottageV2 = res.data.cottageV2;
        } else {
          wnStateRef.cottageV2 = wnStateRef.cottageV2 || {};
          wnStateRef.cottageV2.prefs = wnStateRef.cottageV2.prefs || {};
          wnStateRef.cottageV2.prefs.lampState = savedLamp;
        }
      }
      try { localStorage.setItem(LAMP_STORAGE_KEY, JSON.stringify(savedLamp)); } catch {}
      window.__wnCottageCtrl?.syncState?.(false);
      hostRef?.showToast?.("🌙 已顺手熄灭小屋台灯，晚安好梦 ✦", 2400);
      spawnEmojiBomb("🌙", 10);
    } else {
      hostRef?.showToast?.("熄灯同步稍慢，回小屋点台灯也能关闭哦", 2200);
    }
  }

  async function playCottageVinyl(trackId, title) {
    const ctrl = window.__wnCottageCtrl;
    const CD = window.WithNanaCottageData;
    if (ctrl && typeof ctrl.ensureCloudTracksLoaded === "function" && (!Array.isArray(ctrl.cloudTracks) || !ctrl.cloudTracks.length)) {
      await ctrl.ensureCloudTracksLoaded(false).catch(() => {});
    }
    const cloudTracks = Array.isArray(ctrl?.cloudTracks) ? ctrl.cloudTracks : [];
    const target =
      (trackId ? cloudTracks.find((t) => String(t?.id || "") === String(trackId)) : null) ||
      (title ? cloudTracks.find((t) => String(t?.title || "").trim() === String(title).trim()) : null);
    if (target && CD?.CottageAudio?.playCloudTrack) {
      if (CD.CottageAudio.localMuted) CD.CottageAudio.setLocalMute?.(false);
      if (ctrl) {
        ctrl.coListeningWith = "";
        ctrl.remoteLiveSync = null;
      }
      const ok = await CD.CottageAudio.playCloudTrack(target, { fadeIn: true });
      if (ok) {
        ctrl?.broadcastLiveSync?.({ playing: true, track: target, positionSec: 0 });
        ctrl?.syncTurntableVisual?.();
        ctrl?.syncState?.(false);
        hostRef?.showToast?.(`🎵 正在播放黑胶：《${target.title}》✦`, 2400);
        return;
      }
    }
    hostRef?.showToast?.(`🎵 正在为你打开小屋黑胶：《${title || "双城黑胶"}》`, 2400);
    hostRef?.switchTab?.("now");
    setTimeout(() => {
      document.getElementById("wn-table-turntable")?.click();
    }, 320);
  }

  // Expose window.KineticRoom adapter consumed by ../gym/gym-chat.js
  window.KineticRoom = {
    GYM_CLIENT_CONSTRAINTS: { GYM_BASE },
    SPORTS,
    SPORT_MAP,
    getState: () => chatState,
    apiFetch,
    escapeHtml,
    myRole,
    partnerRole,
    roleName,
    normalizeSportType,
    formatDistDisplay,
    formatPace,
    getChatHeaderSubtitle,
    getCoupleDistanceKm: () => Number(wnStateRef?.profile?.distanceKm) || 1089,
    openGallerySharePicker,
    openMusicSharePicker,
    openSyncTogetherPicker,
    handleCottageEventJump,
    turnOffCottageLamp,
    playCottageVinyl,
    triggerHeartbeatEffect,
    launchSyncCountdown,
    saveChatSwr,
    ensureWorkoutsLoaded,
    openModal,
    closeModal,
    compressChatImage,
    spawnEmojiBomb,
    spawnKineticConfetti: () => spawnEmojiBomb("🎉", 14),
    playKineticBeep,
    renderNavBadges,
    showToast: (msg, dur) => hostRef?.showToast?.(msg, dur),
    markTabsDirty: () => {},
    renderActiveTab: () => {},
    recomputeClientSummary: () => {},
    switchTab: (t) => hostRef?.switchTab?.(t),
    openWorkoutModal: () => {
      hostRef?.showToast?.("去栖光运动间记录这次打卡吧 ✦", 2400);
      setTimeout(() => { window.location.href = "../gym/"; }, 450);
    },
    joinPartnerWorkout: async () => {
      const res = await apiFetch(`${GYM_BASE}/messages`, {
        method: "POST",
        body: JSON.stringify({ msgType: "text", text: "🔥 看到你运动打卡啦，太自律了！给你递杯冰水夸夸 🧊" })
      });
      if (res.ok) hostRef?.showToast?.("🧊 已向 TA 发送加油夸夸！", 2000);
    },
    hasJoinedPartnerWorkout: () => false,
    syncInviteToCalendar: () => {}
  };

  window.WithNanaChatBridge = {
    onCottageBoot(wnState, hostHelpers) {
      wnStateRef = wnState || wnStateRef;
      hostRef = hostHelpers || hostRef;
      chatState.today = getBeijingToday();
      chatState.authenticated = Boolean(wnState?.authenticated);
      if (wnState?.viewer) chatState.viewer = { ...wnState.viewer };
      if (wnState?.profile) chatState.profile = wnState.profile;
      chatState.activeTab = wnState?.activeTab || "now";
      const quickUnread = Number(wnState?.gymSummary?.unreadChatCount);
      if (Number.isFinite(quickUnread)) {
        chatState.unreadChatCount = quickUnread;
        renderNavBadges();
      }
      bindModalCloseHandlers();
      if (!booted && chatState.authenticated) {
        booted = true;
        // 0ms Instant SWR Paint before network!
        if (loadChatSwr()) {
          renderNavBadges();
        }
        window.KineticChat?.onBoot?.();
        hydrateChatData(false);
      }
    },
    onTabChange(tab) {
      chatState.activeTab = tab;
      document.body.classList.toggle("is-wn-chat-tab", tab === "chat");
      if (tab === "chat") {
        chatState.today = getBeijingToday();
        bindModalCloseHandlers();
        renderSilentCareStrip();
        syncMobileChatViewport();
        hydrateChatData(!hydrated).then(() => {
          renderSilentCareStrip();
          window.KineticChat?.onTabChange?.("chat");
          syncMobileChatViewport();
        });
      } else {
        document.body.classList.remove("is-wn-kb-open");
        syncMobileChatViewport();
        window.KineticChat?.onTabChange?.(tab);
      }
    },
    onLogout() {
      chatState.authenticated = false;
      chatState.messages = [];
      chatState.coupons = [];
      chatState.activeInvites = [];
      chatState.workouts = [];
      chatState.partnerStatuses = { him: null, her: null };
      chatState.unreadChatCount = 0;
      chatState.lastChatSyncAt = "";
      hydrated = false;
      hydrating = false;
      booted = false;
      workoutsLoaded = false;
      wnStateRef = null;
      try { localStorage.removeItem(CHAT_SWR_KEY); } catch {}
      document.body.classList.remove("is-wn-chat-tab", "is-wn-kb-open");
      renderNavBadges();
      window.KineticChat?.onLogout?.();
    }
  };
})();
