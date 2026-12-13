/**
 * 千里暖居 · 双人聊天桥接层 (withnana-chat-bridge.js)
 * 无缝复用 ../gym/gym-chat.js 的全套微信级双人实时聊天引擎（气泡、语音、贴纸、引用、撤回、拍一拍、随手拍、奖励券、约练邀请），
 * 与小屋共享登录态、共享后端 /api/journal/withnana/gym/* 数据，历史消息零迁移、零丢失。
 */
(function () {
  "use strict";

  const GYM_BASE = "/api/journal/withnana/gym";

  const SPORTS = [
    { id: "badminton", label: "羽毛球", icon: "🏸", hasDist: false },
    { id: "incline", label: "爬坡走", icon: "⛰️", hasDist: true },
    { id: "posture", label: "体态改善", icon: "🧘‍♀️", hasDist: false },
    { id: "run", label: "跑步", icon: "🏃", hasDist: true },
    { id: "swim", label: "游泳", icon: "🏊", hasDist: true },
    { id: "strength", label: "力量训练", icon: "🏋️", hasDist: false },
    { id: "cycling", label: "骑行", icon: "🚴", hasDist: true },
    { id: "stretch", label: "拉伸放松", icon: "✨", hasDist: false }
  ];
  const SPORT_MAP = Object.fromEntries(SPORTS.map((s) => [s.id, s]));

  let hostRef = null;
  let booted = false;
  let hydrating = false;
  let hydrated = false;

  const chatState = {
    authenticated: false,
    activeTab: "now",
    viewer: { role: "him", isOwner: false },
    profile: { him: { name: "振国" }, her: { name: "娜娜" } },
    today: new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10),
    messages: [],
    unreadChatCount: 0,
    partnerStatuses: { him: null, her: null },
    coupons: [],
    activeInvites: [],
    workouts: []
  };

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

  function formatDistDisplay(km) {
    const n = Number(km);
    if (!Number.isFinite(n) || n <= 0) return "";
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

  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = false;
    document.body.classList.add("wn-modal-open");
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = true;
    const anyOpen = document.querySelector(".wn-modal:not([hidden]), .kr-modal:not([hidden])");
    if (!anyOpen) document.body.classList.remove("wn-modal-open");
  }

  function compressChatImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("读取图片失败"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("图片解析失败"));
        img.onload = () => {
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
          resolve({ imageData: dataUrl, dataUrl, width: w, height: h });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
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

  function playKineticBeep() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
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
      setTimeout(() => ctx.close().catch(() => {}), 260);
    } catch {}
  }

  function bindModalCloseHandlers() {
    document.querySelectorAll(".kr-modal [data-close-modal]").forEach((btn) => {
      if (btn.dataset.wnChatCloseBound) return;
      btn.dataset.wnChatCloseBound = "1";
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
  }

  async function hydrateChatData(force = false) {
    if (!chatState.authenticated) return;
    if (hydrating) return;
    if (hydrated && !force) return;
    hydrating = true;
    try {
      const [msgRes, bootRes] = await Promise.all([
        apiFetch(`${GYM_BASE}/messages?limit=80`),
        apiFetch(`${GYM_BASE}/bootstrap`)
      ]);
      if (msgRes.ok && msgRes.data) {
        if (Array.isArray(msgRes.data.messages)) chatState.messages = msgRes.data.messages;
        if (Number.isFinite(Number(msgRes.data.unreadChatCount))) {
          chatState.unreadChatCount = Number(msgRes.data.unreadChatCount);
        }
        if (msgRes.data.partnerStatuses) chatState.partnerStatuses = msgRes.data.partnerStatuses;
        if (Array.isArray(msgRes.data.coupons)) chatState.coupons = msgRes.data.coupons;
        if (Array.isArray(msgRes.data.activeInvites)) chatState.activeInvites = msgRes.data.activeInvites;
      }
      if (bootRes.ok && bootRes.data) {
        if (bootRes.data.today) chatState.today = bootRes.data.today;
        if (Array.isArray(bootRes.data.workouts)) chatState.workouts = bootRes.data.workouts;
        if (bootRes.data.chat) {
          if (!chatState.messages.length && Array.isArray(bootRes.data.chat.messages)) {
            chatState.messages = bootRes.data.chat.messages;
          }
          if (bootRes.data.chat.partnerStatuses) chatState.partnerStatuses = bootRes.data.chat.partnerStatuses;
          if (Array.isArray(bootRes.data.chat.coupons)) chatState.coupons = bootRes.data.chat.coupons;
          if (Array.isArray(bootRes.data.chat.activeInvites)) chatState.activeInvites = bootRes.data.chat.activeInvites;
          if (Number.isFinite(Number(bootRes.data.chat.unreadChatCount))) {
            chatState.unreadChatCount = Number(bootRes.data.chat.unreadChatCount);
          }
        }
      }
      hydrated = true;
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
    if (weatherObj && Number.isFinite(Number(weatherObj.temp))) {
      parts.push(`${city} ${Math.round(Number(weatherObj.temp))}°C ${weatherObj.desc || ""}`.trim());
    } else {
      parts.push(`${city} · 双城私语`);
    }
    // Gentle Cottage Period Care linkage (soft, non-intrusive hint for him when Nana is on period/cramp day)
    if (myRole() === "him") {
      const pc = wnStateRef?.cottageV2?.prefs?.periodCare;
      const today = chatState.today;
      const activeCycle = (pc?.cycles || []).find((c) => c?.start && today >= c.start && (!c.end || today <= c.end));
      const todayCramp = (pc?.crampLogs || []).includes(today);
      if (activeCycle || todayCramp) {
        parts.push("🫖 暖茶关怀期");
      }
    }
    return parts.join(" · ");
  }

  function openGallerySharePicker(onPick) {
    const photos = (wnStateRef?.photos || []).filter((ph) => ph && !ph.isSealed && ph.thumbData).slice(0, 24);
    const listEl = document.getElementById("kr-chat-wk-pick-list");
    const titleEl = document.querySelector("#kr-chat-workout-modal .kr-modal-head h3");
    if (!listEl) return;
    if (titleEl) titleEl.textContent = "🖼️ 从影壁挑选合照发进聊天";
    if (!photos.length) {
      listEl.innerHTML = `<div style="padding:24px;text-align:center;color:var(--kr-muted);font-size:0.84rem;">影壁还没有照片，先去影壁上传合影吧 ✦</div>`;
      openModal("kr-chat-workout-modal");
      return;
    }
    listEl.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;">
        ${photos
          .map(
            (ph) => `
          <button type="button" data-pick-gal-ph="${escapeHtml(ph.id)}" style="padding:0;border:1px solid var(--kr-border);border-radius:12px;overflow:hidden;background:var(--kr-surface-2);cursor:pointer;text-align:left;">
            <img src="${ph.thumbData}" alt="${escapeHtml(ph.caption || ph.city || "合照")}" style="width:100%;aspect-ratio:1/1;object-fit:cover;display:block;">
            <div style="padding:4px 6px;font-size:0.7rem;color:var(--kr-text-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(ph.city || ph.takenDate || "影壁")}</div>
          </button>`
          )
          .join("")}
      </div>`;
    listEl.querySelectorAll("[data-pick-gal-ph]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const ph = photos.find((x) => x.id === btn.dataset.pickGalPh);
        if (!ph) return;
        closeModal("kr-chat-workout-modal");
        const capParts = [ph.city ? `📍${ph.city}` : "", ph.takenDate || "", ph.caption || ph.title || ""].filter(Boolean);
        await onPick({
          imageData: ph.thumbData,
          width: ph.width || 640,
          height: ph.height || 480,
          caption: capParts.join(" · ").slice(0, 120)
        });
      });
    });
    openModal("kr-chat-workout-modal");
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
    openGallerySharePicker,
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
        window.KineticChat?.onBoot?.();
        hydrateChatData(false);
      }
    },
    onTabChange(tab) {
      chatState.activeTab = tab;
      document.body.classList.toggle("is-wn-chat-tab", tab === "chat");
      if (tab === "chat") {
        bindModalCloseHandlers();
        hydrateChatData(!hydrated).then(() => {
          window.KineticChat?.onTabChange?.("chat");
        });
      } else {
        window.KineticChat?.onTabChange?.(tab);
      }
    },
    onLogout() {
      chatState.authenticated = false;
      chatState.messages = [];
      chatState.unreadChatCount = 0;
      hydrated = false;
      booted = false;
      renderNavBadges();
      window.KineticChat?.onLogout?.();
    }
  };
})();
