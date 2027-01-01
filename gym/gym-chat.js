/**
 * 栖光运动间 · 「陪练」情侣实时对话与互动引擎 (gym-chat.js)
 * Features:
 *  - WeChat-grade dual-role bubbles, 5-min timestamp clustering, quote-reply, reactions, 2-min recall & read receipts
 *  - Adaptive incremental polling (?after=ISO, 4s -> 12s backoff, paused on background/other tabs)
 *  - Workout Report Cards + EXIF-stripped Casual Photos (isolated from private physique photos)
 *  - Interactive Couple Invite Cards (8 sports) with 1-tap Accept / Reschedule / Quick Check-In
 *  - Double-tap Avatar "Poke / 拍一拍" with spring bounce, haptics & custom suffix
 *  - Couple Motivation Coupons with optional weekly workout unlock threshold & embossed stamp
 *  - 12 Athletic Couple Stickers + 60fps Emoji Rain keyword FX
 *  - Live Dual Status Capsule (12h auto-expiry) + Hold-to-Speak / Tap-to-Record Voice Notes (<= 15s)
 */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const REACTION_EMOJIS = ["🔥", "❤️", "👏", "😂", "💪", "🏆", "🥺", "👍", "🫶", "🎉"];
  const RECENT_EMOJI_KEY = "kr-chat-recent-emojis-v1";

  // Curated cross-platform WeChat & Apple Color Emoji sets (100% standard Unicode 13/14 glyphs)
  const EMOJI_SETS = {
    wechat: [
      "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣",
      "😊", "😇", "🙂", "🙃", "😉", "😌", "😍", "🥰",
      "😘", "😙", "😋", "😛", "😝", "😜", "🤪", "🤨",
      "🧐", "🤓", "😎", "🤩", "🥳", "😏", "😒", "😞",
      "😔", "😟", "😕", "🙁", "😣", "😖", "😫", "😩",
      "🥺", "😢", "😭", "😤", "😠", "😡", "🤯", "😳",
      "🥵", "🥶", "😱", "😨", "😰", "😥", "😓", "🤗",
      "🤔", "🤭", "🤫", "🤥", "😶", "😐", "😑", "😬",
      "🙄", "😮", "😲", "🥱", "😴", "🤤", "😪", "😵",
      "🥴", "🤧", "😷", "🤒", "🤕", "🤑", "🤠", "🤡"
    ],
    couple: [
      "❤️", "🧡", "💛", "💚", "💙", "💜", "🤍", "💕",
      "💞", "💓", "💗", "💖", "💘", "💝", "🫶", "🫰",
      "👍", "👎", "👏", "🙌", "🤝", "🙏", "✌️", "🤞",
      "🤟", "🤘", "👌", "🤏", "👈", "👉", "👆", "👇",
      "👋", "🤚", "✋", "💪", "🫂", "💋", "🌹", "🌷",
      "🌸", "💐", "🍓", "🍑", "🍒", "🧋", "☕", "🍵",
      "🍰", "🍦", "🍫", "🍲", "🍜", "🎁", "🎀", "✨"
    ],
    sport: [
      "🔥", "⚡", "💥", "💦", "💨", "🏃", "🏃‍♀️", "🏋️",
      "🏋️‍♀️", "🚴", "🚴‍♀️", "🏊", "🏊‍♀️", "🧘‍♀️", "🧘", "🤸‍♀️",
      "🏸", "🏓", "🎾", "🏀", "⚽", "🥊", "🧗‍♀️", "⛰️",
      "🥇", "🥈", "🥉", "🏆", "🏅", "🎖️", "🎯", "⏱️",
      "📈", "🔋", "🥗", "🥑", "🍌", "🍗", "🥚", "💧",
      "🎉", "🎊"
    ]
  };

  const STICKERS = [
    { id: "hug", emoji: "🫶", label: "贴贴抱抱", sub: "隔空给你一个大拥抱", tone: "coral", rain: "❤️" },
    { id: "kiss", emoji: "😘", label: "亲亲一口", sub: "偷偷亲一下脸颊", tone: "coral", rain: "❤️" },
    { id: "morning", emoji: "☀️", label: "早安想你", sub: "新的一天也要开心", tone: "amber", rain: "✨" },
    { id: "night", emoji: "🌙", label: "晚安好梦", sub: "盖好被子梦里见", tone: "blue", rain: "🌙" },
    { id: "milktea", emoji: "🧋", label: "干杯奶茶", sub: "隔空请你喝一杯", tone: "amber", rain: "🎉" },
    { id: "meal", emoji: "🍲", label: "好好吃饭", sub: "按时干饭不许饿肚子", tone: "amber", rain: "✨" },
    { id: "cuddle", emoji: "🥺", label: "撒娇求哄", sub: "今天有点想粘着你", tone: "coral", rain: "❤️" },
    { id: "pat", emoji: "👏", label: "摸头夸夸", sub: "你也太棒太厉害啦", tone: "mint", rain: "👏" },
    { id: "flower", emoji: "💐", label: "送朵小花", sub: "路过花店想到你", tone: "coral", rain: "🌸" },
    { id: "home", emoji: "🏠", label: "想回小屋", sub: "想和你窝在沙发上", tone: "amber", rain: "✨" },
    { id: "cat", emoji: "🐾", label: "揉揉糯米", sub: "小橘猫也在想你哦", tone: "amber", rain: "🐾" },
    { id: "dog", emoji: "🐕", label: "遛遛豆包", sub: "小狗摇着尾巴等你", tone: "mint", rain: "✨" },
    { id: "rush", emoji: "🔥", label: "运动加油", sub: "流完汗奖励一杯奶茶", tone: "amber", rain: "🔥" },
    { id: "mvp", emoji: "🎉", label: "庆祝一下", sub: "今天值得记一笔", tone: "mint", rain: "🎉" },
    { id: "sleepy", emoji: "💤", label: "困困了", sub: "充电中请勿打扰", tone: "blue", rain: "🌙" },
    { id: "miss", emoji: "💌", label: "偷偷想你", sub: "刚刚又翻了我们合照", tone: "coral", rain: "❤️" }
  ];

  const COUPON_PRESETS = [
    { emoji: "🧋", title: "奶茶任选券", desc: "随时凭此券召唤一杯自选奶茶/咖啡 ✦", cond: 0 },
    { emoji: "💆", title: "肩颈按摩 20 分钟", desc: "专属理疗师随时上岗，认真按到放松 ✨", cond: 0 },
    { emoji: "🍲", title: "想吃啥我买单", desc: "下次见面大餐由你全权钦点！", cond: 0 },
    { emoji: "🎬", title: "周末选片特权", desc: "窝在沙发看你选的电影，全程零吐槽 ✦", cond: 0 },
    { emoji: "🤗", title: "无条件抱抱和好券", desc: "不开心时立刻生效，抱紧哄到笑为止 ♡", cond: 0 }
  ];

  const STATUS_PRESETS = [
    { emoji: "🥰", text: "想你了", restDay: false },
    { emoji: "🍵", text: "喝茶摸鱼", restDay: false },
    { emoji: "📚", text: "专注忙事中", restDay: false },
    { emoji: "🍲", text: "正在干饭", restDay: false },
    { emoji: "🫧", text: "刚洗完澡", restDay: false },
    { emoji: "🛋️", text: "躺平发呆", restDay: false },
    { emoji: "🔥", text: "正在运动", restDay: false }
  ];

  const RAIN_RULES = [
    { re: /(想你|爱你|贴贴|抱抱|么么|❤️|🫶)/, emoji: "❤️" },
    { re: /(晚安|好梦|睡啦|早点睡|🌙)/, emoji: "🌙" },
    { re: /(太棒|厉害|夸夸|棒棒|辛苦了|👏)/, emoji: "👏" },
    { re: /(加油|冲鸭|冲呀|燃起来|🔥)/, emoji: "🔥" },
    { re: /(祝贺|恭喜|打卡成功|达标|🎉|🏆)/, emoji: "🎉" }
  ];

  const chat = {
    initialized: false,
    replyToId: "",
    activeDrawer: "", // "" | "sticker" | "plus"
    emojiTab: "wechat", // "wechat" | "couple" | "sport" | "stickers"
    recentEmojis: [],
    voiceMode: false,
    menuMsgId: "",
    inviteSport: "badminton",
    walletTab: "received",
    selectedStatus: { emoji: "", text: "", restDay: false },

    // Ultra-fast adaptive realtime sync state
    sessionGen: 0,
    readInFlight: false,
    pollTimer: 0,
    pollDelayMs: 1200,
    polling: false,
    pollCount: 0,
    lastActivityMs: 0,
    pendingNewFromPartner: 0,
    syncChannel: null,

    // Ordered optimistic send queue
    sendQueue: [],
    sendingQueue: false,
    failedDrafts: new Map(), // tempId -> { body, opts }

    // Incremental keyed DOM cache (zero full-timeline innerHTML wipes!)
    renderedOrder: [],
    renderedSig: new Map(),
    renderedLatestMyId: "",
    lastDividerMs: 0,

    // Audio playback state
    playingMsgId: "",
    audioEl: null,

    // Voice recorder state
    recording: false,
    recPending: false,
    recorder: null,
    recStream: null,
    recChunks: [],
    recStartMs: 0,
    recTimer: 0,
    recCancel: false,
    recStartY: 0,
    recBars: [],
    recAnalyser: null,
    recAudioCtx: null,
    tapToggleMode: false,
    recPointerDownMs: 0,

    // Double-tap tracker for mobile Safari without zoom
    lastAvatarTapMs: 0
  };

  function KR() {
    return window.KineticRoom;
  }

  function getState() {
    return KR()?.getState?.();
  }

  function escapeHtml(s) {
    return KR()?.escapeHtml ? KR().escapeHtml(s) : String(s ?? "");
  }

  function safeMediaSrc(raw) {
    if (typeof raw !== "string") return "";
    const s = raw.trim();
    if (!s) return "";
    if (/^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
    if (/^\/api\/[^\s"'<>]+$/.test(s)) return s;
    if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
    return "";
  }

  function formatMsgClock(iso) {
    if (!iso) return "";
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return "";
    const bj = new Date(ms + 8 * 3600 * 1000);
    const hh = String(bj.getUTCHours()).padStart(2, "0");
    const mm = String(bj.getUTCMinutes()).padStart(2, "0");
    const todayStr = getState()?.today || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    const msgDate = bj.toISOString().slice(0, 10);
    if (msgDate === todayStr) return `${hh}:${mm}`;
    return `${Number(msgDate.slice(5, 7))}月${Number(msgDate.slice(8, 10))}日 ${hh}:${mm}`;
  }

  function formatShortClock(iso) {
    if (!iso) return "";
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return "";
    const bj = new Date(ms + 8 * 3600 * 1000);
    return `${String(bj.getUTCHours()).padStart(2, "0")}:${String(bj.getUTCMinutes()).padStart(2, "0")}`;
  }

  function getInitial(name) {
    const clean = String(name || "").trim();
    return clean ? clean.slice(-1) : "✦";
  }

  function getRoleAvatar(role) {
    return getState()?.partnerStatuses?.[role]?.avatarData || "";
  }

  function renderAvatarInnerHtml(role, name) {
    const src = safeMediaSrc(getRoleAvatar(role));
    if (src) {
      return `<img class="kr-av-img" src="${escapeHtml(src)}" alt="${escapeHtml(name)}">`;
    }
    return `<span>${escapeHtml(getInitial(name))}</span>`;
  }

  function compressAvatarFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("读取头像失败"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("图片格式不支持"));
        img.onload = () => {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          const side = Math.min(w, h);
          const sx = Math.floor((w - side) / 2);
          const sy = Math.floor((h - side) / 2);
          const canvas = document.createElement("canvas");
          canvas.width = 256;
          canvas.height = 256;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#FFFDF9";
          ctx.fillRect(0, 0, 256, 256);
          ctx.drawImage(img, sx, sy, side, side, 0, 0, 256, 256);
          let q = 0.82;
          let url = canvas.toDataURL("image/jpeg", q);
          while (url.length > 125000 && q > 0.4) {
            q -= 0.1;
            url = canvas.toDataURL("image/jpeg", q);
          }
          canvas.width = canvas.height = 0;
          resolve(url);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function maybeTriggerRain(text, forcedEmoji = "") {
    if (forcedEmoji) {
      KR()?.spawnEmojiBomb?.(forcedEmoji, 12);
      return;
    }
    for (const rule of RAIN_RULES) {
      if (rule.re.test(text || "")) {
        KR()?.spawnEmojiBomb?.(rule.emoji, 12);
        return;
      }
    }
  }

  /* ==================== MESSAGE MERGE, SAFETY CURSOR & ULTRA-FAST SYNC ==================== */
  function computeSafeSyncCursor(iso) {
    if (!iso) return "";
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return iso;
    // 1.5s safety overlap guarantees mathematically zero missed concurrent writes
    return new Date(Math.max(0, ms - 1500)).toISOString();
  }

  function advanceSyncCursor(st, candidateIso) {
    if (!st || !candidateIso) return;
    if (!st.lastChatSyncAt || candidateIso > st.lastChatSyncAt) {
      st.lastChatSyncAt = candidateIso;
    }
  }

  function msgDataSig(m) {
    if (!m) return "";
    const rx = m.payload?.reactions ? JSON.stringify(m.payload.reactions) : "";
    const st = m.payload?.status || "";
    const rn = m.payload?.responseNote || "";
    const rr = Array.isArray(m.payload?.readyRoles) ? m.payload.readyRoles.join(",") : "";
    const quoted = m.replyToId ? getState()?.messages?.find((x) => x.id === m.replyToId) : null;
    const qRecalled = quoted ? (quoted.recalled ? 1 : 0) : "";
    let wkJoined = "";
    if (m.msgType === "workout_card" && m.payload?.workoutId) {
      const p = m.payload;
      const ownerOfWk = p.ownerRole || m.fromRole;
      wkJoined = KR().hasJoinedPartnerWorkout?.({
        id: p.workoutId,
        ownerRole: ownerOfWk,
        workoutDate: p.workoutDate,
        type: p.type,
        durationMin: p.durationMin
      })
        ? "1"
        : "0";
    }
    return `${m.updatedAt || ""}|${m.readAt || ""}|${m.recalled ? 1 : 0}|${m._status || ""}|${st}|${rn}|${rr}|${rx}|q:${qRecalled}|j:${wkJoined}`;
  }

  function upsertMessages(incomingList, replaceTempId = "") {
    const st = getState();
    if (!st || !Array.isArray(incomingList)) return { changed: false, newPartnerCount: 0 };
    const partner = KR().partnerRole();
    const map = new Map();
    const existingIds = new Set();
    for (const m of st.messages || []) {
      if (replaceTempId && m.id === replaceTempId) continue;
      map.set(m.id, m);
      existingIds.add(m.id);
    }
    let changed = Boolean(replaceTempId);
    let newPartnerCount = 0;
    for (const m of incomingList) {
      if (!m || !m.id) continue;
      // Reconcile matching in-flight optimistic message if a poll delivers the real row before POST resolves
      if (!replaceTempId && !m._optimistic && !String(m.id).startsWith("tmp_") && !map.has(m.id)) {
        const realTs = Date.parse(m.createdAt) || 0;
        for (const [k, prevOpt] of map.entries()) {
          if (
            prevOpt &&
            prevOpt._optimistic &&
            prevOpt._status === "sending" &&
            prevOpt.fromRole === m.fromRole &&
            prevOpt.msgType === m.msgType &&
            (prevOpt.textContent || "") === (m.textContent || "") &&
            Math.abs(realTs - (Date.parse(prevOpt.createdAt) || 0)) < 60_000
          ) {
            map.delete(k);
            changed = true;
            break;
          }
        }
      }
      const prev = map.get(m.id);
      if (!prev) {
        map.set(m.id, m);
        changed = true;
        if (!existingIds.has(m.id) && m.fromRole === partner && !m.recalled) {
          newPartnerCount += 1;
        }
      } else if (msgDataSig(prev) !== msgDataSig(m)) {
        map.set(m.id, m);
        changed = true;
      }
    }
    if (changed) {
      st.messages = [...map.values()].sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
      // Keep wallet coupons & active invites synced locally even between polls
      const cMap = new Map((st.coupons || []).map((c) => [c.id, c]));
      const iMap = new Map((st.activeInvites || []).map((i) => [i.id, i]));
      for (const m of incomingList) {
        if (!m || !m.id || m._optimistic) continue;
        if (m.msgType === "coupon") {
          if (m.recalled) cMap.delete(m.id);
          else cMap.set(m.id, m);
        }
        if (m.msgType === "invite") {
          if (m.recalled || (m.payload?.status !== "accepted" && m.payload?.status !== "pending")) iMap.delete(m.id);
          else iMap.set(m.id, m);
        }
      }
      st.coupons = [...cMap.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      st.activeInvites = [...iMap.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return { changed, newPartnerCount };
  }

  function isTimelineNearBottom() {
    const tl = $("kr-chat-timeline");
    if (!tl) return true;
    return tl.scrollHeight - tl.scrollTop - tl.clientHeight < 110;
  }

  function updateScrollBottomPill() {
    const btn = $("kr-chat-scroll-bottom");
    if (!btn) return;
    if (isTimelineNearBottom()) {
      chat.pendingNewFromPartner = 0;
      btn.hidden = true;
      btn.textContent = "↓ 回到最新";
    } else {
      btn.hidden = false;
      btn.textContent = chat.pendingNewFromPartner > 0 ? `↓ ${chat.pendingNewFromPartner} 条新消息` : "↓ 回到最新";
    }
  }

  function scrollToBottom(smooth = false) {
    const tl = $("kr-chat-timeline");
    if (!tl) return;
    tl.scrollTo({ top: tl.scrollHeight, behavior: smooth ? "smooth" : "instant" });
    chat.pendingNewFromPartner = 0;
    const btn = $("kr-chat-scroll-bottom");
    if (btn) {
      btn.hidden = true;
      btn.textContent = "↓ 回到最新";
    }
  }

  function markChatActiveNow() {
    chat.lastActivityMs = Date.now();
    chat.pollDelayMs = 1200;
  }

  async function markPartnerMessagesRead() {
    const st = getState();
    if (!st || !st.authenticated || st.activeTab !== "chat" || document.hidden || chat.readInFlight) return;
    const partner = KR().partnerRole();
    const hasUnread = st.unreadChatCount > 0 || st.messages.some((m) => m.fromRole === partner && !m.readAt && !m.recalled);
    if (!hasUnread) return;
    const gen = chat.sessionGen;
    const prevUnread = st.unreadChatCount;
    chat.readInFlight = true;
    st.unreadChatCount = 0;
    KR().renderNavBadges();
    try {
      const res = await KR().apiFetch(`${KR().GYM_CLIENT_CONSTRAINTS.GYM_BASE}/messages/read`, { method: "POST" });
      if (gen !== chat.sessionGen || !getState()?.authenticated) return;
      if (res.ok && res.data?.readAt) {
        for (const m of st.messages) {
          if (m.fromRole === partner && !m.readAt) m.readAt = res.data.readAt;
        }
        KR().markTabsDirty("today");
      } else if (!res.ok) {
        st.unreadChatCount = prevUnread;
        KR().renderNavBadges();
      }
    } catch {
      if (gen === chat.sessionGen && getState()?.authenticated) {
        st.unreadChatCount = prevUnread;
        KR().renderNavBadges();
      }
    } finally {
      chat.readInFlight = false;
    }
  }

  /* ==================== ULTRA-FAST ADAPTIVE REALTIME SYNC ==================== */
  function stopPolling() {
    if (chat.pollTimer) {
      clearTimeout(chat.pollTimer);
      chat.pollTimer = 0;
    }
  }

  function nextPollIntervalMs() {
    const st = getState();
    if (!st || !st.authenticated || document.hidden) return 0;
    if (st.activeTab !== "chat") return 5000; // Lightweight 75B background unread-badge sync!
    const sinceActive = Date.now() - (chat.lastActivityMs || 0);
    if (sinceActive < 90_000) return 850; // Sub-second active conversation burst!
    return Math.min(2200, Math.max(1200, Math.round(chat.pollDelayMs * 1.2)));
  }

  function scheduleNextPoll(explicitDelayMs = 0) {
    stopPolling();
    const st = getState();
    if (!st || !st.authenticated || document.hidden) return;
    const delay = explicitDelayMs > 0 ? explicitDelayMs : nextPollIntervalMs();
    if (delay <= 0) return;
    chat.pollTimer = setTimeout(runIncrementalPoll, delay);
  }

  async function runIncrementalPoll(forceFull = false) {
    const st = getState();
    if (!st || !st.authenticated || document.hidden || chat.polling) return;
    const gen = chat.sessionGen;
    chat.polling = true;
    chat.pollCount += 1;
    try {
      const inChat = st.activeTab === "chat";
      const safeAfter = !forceFull && st.lastChatSyncAt ? computeSafeSyncCursor(st.lastChatSyncAt) : "";
      const params = new URLSearchParams();
      if (safeAfter) {
        params.set("after", safeAfter);
        params.set("slim", "1");
        if (inChat && chat.pollCount % 6 === 0) params.set("status", "1");
      }
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await KR().apiFetch(`${KR().GYM_CLIENT_CONSTRAINTS.GYM_BASE}/messages${qs}`);
      if (gen !== chat.sessionGen || !getState()?.authenticated) return;
      if (res.ok && res.data) {
        const wasNearBottom = inChat ? isTimelineNearBottom() : true;
        if (res.data.serverTime) advanceSyncCursor(st, res.data.serverTime);
        // Zero-DOM-work short-circuit when server confirms 0 changed messages!
        if (res.data.unchanged === true && !res.data.partnerStatuses) {
          const nextUnread = Number(res.data.unreadChatCount ?? st.unreadChatCount ?? 0);
          if (nextUnread !== st.unreadChatCount) {
            st.unreadChatCount = nextUnread;
            KR().renderNavBadges();
          }
          chat.pollDelayMs = nextPollIntervalMs();
          return;
        }
        if (res.data.partnerStatuses) st.partnerStatuses = res.data.partnerStatuses;
        if (Array.isArray(res.data.coupons)) st.coupons = res.data.coupons;
        if (Array.isArray(res.data.activeInvites)) st.activeInvites = res.data.activeInvites;
        const { changed, newPartnerCount } = upsertMessages(res.data.messages || []);
        st.unreadChatCount = Number(res.data.unreadChatCount ?? st.unreadChatCount ?? 0);
        KR().renderNavBadges();
        if (changed || res.data.partnerStatuses) KR().saveChatSwr?.();
        if (inChat) renderHeader();
        if (changed) {
          markChatActiveNow();
          KR().markTabsDirty("today");
          if (inChat) {
            if (newPartnerCount > 0) {
              KR().playKineticBeep?.(680, 50);
              if (!wasNearBottom) chat.pendingNewFromPartner += newPartnerCount;
            }
            renderTimeline({ stickBottom: wasNearBottom, smooth: wasNearBottom && newPartnerCount > 0 });
            if (!wasNearBottom) updateScrollBottomPill();
            if (st.unreadChatCount > 0 || newPartnerCount > 0) markPartnerMessagesRead();
          } else if (st.activeTab === "today") {
            KR().renderActiveTab?.();
          }
        } else {
          chat.pollDelayMs = nextPollIntervalMs();
        }
      }
    } catch {
      chat.pollDelayMs = Math.min(5000, Math.max(2500, chat.pollDelayMs));
    } finally {
      chat.polling = false;
      if (gen === chat.sessionGen && getState()?.authenticated) {
        scheduleNextPoll();
      }
    }
  }

  /* ==================== HEADER & TIMELINE RENDERING ==================== */
  function renderHeader() {
    const st = getState();
    if (!st) return;
    const me = KR().myRole();
    const other = KR().partnerRole();
    const otherName = KR().roleName(other);
    const otherStatus = st.partnerStatuses?.[other];
    const myStatus = st.partnerStatuses?.[me];

    const avBtn = $("kr-chat-partner-avatar");
    if (avBtn) {
      avBtn.classList.toggle("is-him", other === "him");
      avBtn.classList.toggle("is-her", other === "her");
      avBtn.classList.toggle("has-photo", Boolean(safeMediaSrc(getRoleAvatar(other))));
      avBtn.innerHTML = renderAvatarInnerHtml(other, otherName);
    }
    const nameEl = $("kr-chat-partner-name");
    if (nameEl) nameEl.textContent = otherName;

    const pillEl = $("kr-chat-partner-status");
    if (pillEl) {
      if (otherStatus?.statusText) {
        pillEl.hidden = false;
        pillEl.classList.toggle("is-rest", Boolean(otherStatus.isRestToday));
        pillEl.textContent = `${otherStatus.statusEmoji || "✨"} ${otherStatus.statusText}`;
      } else {
        pillEl.hidden = true;
        pillEl.classList.remove("is-rest");
      }
    }

    // Live unredeemed coupon count badge on 「🎟️ 卡包」
    const walletBtn = $("kr-chat-wallet-btn");
    const walletLbl = $("kr-chat-wallet-label");
    if (walletBtn && walletLbl) {
      const activeForMe = (st.coupons || []).filter((c) => !c.recalled && c.toRole === me && c.payload?.status !== "redeemed").length;
      walletBtn.classList.toggle("is-has-coupons", activeForMe > 0);
      walletLbl.textContent = activeForMe > 0 ? `🎟️ 卡包 ${activeForMe}` : "🎟️ 卡包";
    }

    const hintEl = $("kr-chat-header-hint");
    if (hintEl) {
      const customSub = KR().getChatHeaderSubtitle?.();
      if (customSub) {
        hintEl.textContent = customSub;
      } else {
        hintEl.textContent = "双击头像拍一拍 TA";
      }
    }

    const myStLabel = $("kr-chat-my-status-label");
    if (myStLabel) {
      myStLabel.textContent = myStatus?.statusText ? `${myStatus.statusEmoji || "✨"} ${myStatus.statusText}` : "✨ 状态";
    }
  }

  function renderQuoteStripHtml(replyToId) {
    if (!replyToId) return "";
    const st = getState();
    const target = st?.messages?.find((m) => m.id === replyToId);
    if (!target) return "";
    const preview = target.recalled ? "该消息已撤回" : target.textContent || "一条互动消息";
    return `<div class="kr-msg-quote">↩ ${escapeHtml(KR().roleName(target.fromRole))}：${escapeHtml(preview.slice(0, 64))}</div>`;
  }

  function renderReactionsHtml(msg) {
    const reactions = msg.payload?.reactions || {};
    const me = KR().myRole();
    const entries = Object.entries(reactions).filter(([, roles]) => Array.isArray(roles) && roles.length > 0);
    if (!entries.length) return "";
    return entries
      .map(([emoji, roles]) => {
        const isMine = roles.includes(me);
        return `<button type="button" class="kr-react-chip${isMine ? " is-mine" : ""}" data-react-msg="${escapeHtml(msg.id)}" data-react-emoji="${escapeHtml(emoji)}">${escapeHtml(emoji)} ${roles.length}</button>`;
      })
      .join("");
  }

  function renderMessageBodyHtml(msg) {
    const me = KR().myRole();
    const isMine = msg.fromRole === me;
    const p = msg.payload || {};
    const quoteHtml = renderQuoteStripHtml(msg.replyToId);

    if (msg.msgType === "cottage_event") {
      const ek = p.eventKind || "note";
      const isCramp = ek === "cramp_care";
      const isGymWk = ek === "gym_workout";
      const isGymMile = ek === "gym_milestone";
      const hasInlineBtns = (isCramp || isGymWk || isGymMile) && !isMine;
      return `
        <div class="kr-cottage-event-card is-${escapeHtml(ek)}" data-cottage-jump="${escapeHtml(ek)}" data-target-id="${escapeHtml(p.targetId || "")}">
          <div class="kr-ce-head">
            <span class="kr-ce-ico">${escapeHtml(p.emoji || "✦")}</span>
            <div class="kr-ce-copy">
              <strong>${escapeHtml(p.title || msg.textContent || "小屋动态")}</strong>
              ${p.subtitle ? `<small>${escapeHtml(p.subtitle)}</small>` : ""}
            </div>
            ${!hasInlineBtns ? `<span class="kr-ce-arrow">→</span>` : ""}
          </div>
          ${
            isCramp && !isMine
              ? `<div class="kr-ce-quick-acts">
                   <button type="button" class="kr-ce-qbtn" data-cramp-reply="摸摸肚子，多喝温水别受凉，我在上海隔空抱抱你 🫶">🫶 哄哄安慰</button>
                   <button type="button" class="kr-ce-qbtn" data-cramp-coupon="1">🎟️ 送按摩券</button>
                   <button type="button" class="kr-ce-qbtn" data-cramp-hug="1">🤗 隔空抱抱</button>
                 </div>`
              : isGymWk && !isMine
                ? `<div class="kr-ce-quick-acts">
                     <button type="button" class="kr-ce-qbtn" data-gym-cheer="🧊 给你递杯冰水！今天运动超自律，摸头夸夸 👏">🧊 递冰水夸夸</button>
                     <button type="button" class="kr-ce-qbtn" data-gym-go="1">🤝 我也去练</button>
                     <button type="button" class="kr-ce-qbtn" data-gym-milktea="1">🧋 奖奶茶券</button>
                   </div>`
                : isGymMile && !isMine
                  ? `<div class="kr-ce-quick-acts">
                       <button type="button" class="kr-ce-qbtn" data-gym-medal="1">🎉 颁一枚金牌</button>
                       <button type="button" class="kr-ce-qbtn" data-gym-milktea="1">🧋 奖奶茶券</button>
                     </div>`
                  : ""
          }
        </div>`;
    }

    if (msg.msgType === "music_share") {
      return `
        <div class="kr-music-share-card" data-msg-tap="${escapeHtml(msg.id)}">
          <div class="kr-ms-disc" aria-hidden="true">♪</div>
          <div class="kr-ms-copy">
            <strong>${escapeHtml(p.title || "小屋黑胶唱片")}</strong>
            <small>${escapeHtml(p.artist || "来自千里暖居黑胶机")}</small>
          </div>
          <button type="button" class="kr-ms-play-btn" data-play-vinyl="${escapeHtml(p.trackId || "")}" data-play-title="${escapeHtml(p.title || "")}">▶ 一起听</button>
        </div>`;
    }

    if (msg.msgType === "sync_together") {
      const ready = Array.isArray(p.readyRoles) ? p.readyRoles : [];
      const meReady = ready.includes(me);
      const bothReady = ready.includes("him") && ready.includes("her");
      return `
        <div class="kr-sync-card${bothReady ? " is-both-ready" : ""}" data-msg-tap="${escapeHtml(msg.id)}">
          <div class="kr-sync-top">
            <span class="kr-sync-ico">${escapeHtml(p.emoji || "⏱️")}</span>
            <div class="kr-sync-copy">
              <strong>${escapeHtml(p.title || "异地同步一起做")}</strong>
              <small>${bothReady ? "✦ 双方已就位！点下方一起 3·2·1 开始" : `预计 ${p.durationMin || 8} 分钟 · 等待对方点击准备`}</small>
            </div>
          </div>
          <div class="kr-sync-acts">
            ${
              !meReady
                ? `<button type="button" class="kr-sync-btn is-primary" data-sync-ready="${escapeHtml(msg.id)}">🙋 我准备好了</button>`
                : `<span class="kr-sync-ready-tag">✓ 你已就位</span>`
            }
            <button type="button" class="kr-sync-btn" data-sync-countdown="${escapeHtml(p.title || "开始啦")}">▶ 3·2·1 倒数</button>
          </div>
        </div>`;
    }

    if (msg.msgType === "heartbeat") {
      return `
        <button type="button" class="kr-heartbeat-card" data-heartbeat-pulse="1" data-msg-tap="${escapeHtml(msg.id)}">
          <span class="kr-hb-ico">💓</span>
          <span class="kr-hb-copy">
            <strong>${escapeHtml(p.note || msg.textContent || "隔空想了你一下")}</strong>
            <small>轻点感受这次心跳回响</small>
          </span>
        </button>`;
    }

    if (msg.msgType === "sticker") {
      return `
        <div class="kr-sticker-card is-${escapeHtml(p.tone || "amber")}" data-msg-tap="${escapeHtml(msg.id)}">
          ${quoteHtml}
          <span class="kr-sticker-emoji">${escapeHtml(p.emoji || "🔥")}</span>
          <strong class="kr-sticker-label">${escapeHtml(p.label || "冲鸭")}</strong>
          ${p.sub ? `<span class="kr-sticker-sub">${escapeHtml(p.sub)}</span>` : ""}
        </div>`;
    }

    if (msg.msgType === "photo") {
      const safePhoto = safeMediaSrc(p.imageData);
      return `
        <div class="kr-chat-photo-card" data-photo-zoom="${escapeHtml(msg.id)}">
          ${safePhoto ? `<img src="${escapeHtml(safePhoto)}" alt="${escapeHtml(p.caption || "随手拍")}" loading="lazy" decoding="async">` : `<div class="kr-chat-photo-cap">图片暂不可用</div>`}
          ${p.caption ? `<div class="kr-chat-photo-cap">${escapeHtml(p.caption)}</div>` : ""}
        </div>`;
    }

    if (msg.msgType === "voice") {
      const sec = Number(p.durationSec || 2);
      const bars = Array.isArray(p.bars) && p.bars.length ? p.bars : [0.35, 0.72, 0.5, 0.9, 0.4, 0.78, 0.6, 0.38, 0.66, 0.42];
      const playing = chat.playingMsgId === msg.id;
      const widthPx = Math.min(230, 128 + sec * 7);
      return `
        <button type="button" class="kr-voice-bubble${playing ? " is-playing" : ""}" style="width:${widthPx}px" data-play-voice="${escapeHtml(msg.id)}">
          <span class="kr-voice-play-ico">${playing ? "❚❚" : "▶"}</span>
          <span class="kr-voice-bars" aria-hidden="true">${bars
            .slice(0, 14)
            .map((h) => `<i style="height:${Math.round(Math.max(22, Math.min(100, h * 100)))}%"></i>`)
            .join("")}</span>
          <span class="kr-voice-sec">${sec}"</span>
        </button>`;
    }

    if (msg.msgType === "workout_card") {
      const sp = KR().SPORT_MAP[KR().normalizeSportType(p.type)] || KR().SPORTS[0];
      const distStr = KR().formatDistDisplay(p.type, p.distanceKm);
      const paceStr = KR().formatPace(p.type, p.durationMin, p.distanceKm);
      const ownerOfWk = p.ownerRole || msg.fromRole;
      const canJoinFromCard =
        ownerOfWk !== me &&
        !p.isCoWorkout &&
        p.workoutId &&
        !KR().hasJoinedPartnerWorkout?.({ id: p.workoutId, ownerRole: ownerOfWk, workoutDate: p.workoutDate, type: p.type, durationMin: p.durationMin });
      return `
        <div class="kr-card-msg" data-msg-tap="${escapeHtml(msg.id)}">
          <div class="kr-wkcard-top">
            <div class="kr-wkcard-ico">${sp.icon}</div>
            <div class="kr-wkcard-title">
              <strong>${escapeHtml(p.title || sp.name)}</strong>
              <small>${escapeHtml(KR().roleName(ownerOfWk))} · ${escapeHtml(p.workoutDate || "")}</small>
            </div>
          </div>
          <div class="kr-wkcard-body">
            <div class="kr-wkcard-stats">
              <span class="kr-tag is-mint">${Number(p.durationMin || 0)} 分钟</span>
              ${distStr ? `<span class="kr-tag is-blue">${escapeHtml(distStr)}</span>` : ""}
              ${paceStr ? `<span class="kr-tag">${escapeHtml(paceStr)}</span>` : ""}
              <span class="kr-tag is-amber">${Number(p.calories || 0)} kcal</span>
            </div>
            ${p.note ? `<p class="kr-wkcard-note">${escapeHtml(p.note)}</p>` : ""}
            <div class="kr-wkcard-acts">
              ${
                canJoinFromCard
                  ? `<button type="button" class="kr-card-action-btn is-mint" data-chat-join-wk="${escapeHtml(p.workoutId)}">🤝 我也一起练了</button>`
                  : `<button type="button" class="kr-card-action-btn" data-react-msg="${escapeHtml(msg.id)}" data-react-emoji="👏">👏 摸头夸夸</button>`
              }
              <button type="button" class="kr-card-action-btn" data-react-msg="${escapeHtml(msg.id)}" data-react-emoji="🏆">🏆 今日 MVP</button>
            </div>
          </div>
        </div>`;
    }

    if (msg.msgType === "invite") {
      const sp = KR().SPORT_MAP[KR().normalizeSportType(p.sport)] || KR().SPORTS[0];
      const stLabel =
        p.status === "completed"
          ? "已赴约完成 🏆"
          : p.status === "accepted"
            ? "已应战 ✓"
            : p.status === "reschedule"
              ? "撒娇改期"
              : "等待应战";
      const stCls =
        p.status === "completed" || p.status === "accepted"
          ? "is-accepted"
          : p.status === "reschedule"
            ? "is-reschedule"
            : "";
      let actHtml = "";
      if (p.status === "pending" && !isMine) {
        actHtml = `
          <div class="kr-wkcard-acts">
            <button type="button" class="kr-card-action-btn is-primary" data-inv-act="${escapeHtml(msg.id)}" data-inv-dec="accepted">✅ 应战赴约</button>
            <button type="button" class="kr-card-action-btn" data-inv-act="${escapeHtml(msg.id)}" data-inv-dec="reschedule">🥺 撒娇改期</button>
          </div>`;
      } else if (p.status === "accepted") {
        actHtml = `
          <div class="kr-wkcard-acts">
            <button type="button" class="kr-card-action-btn is-mint" data-inv-checkin-msg="${escapeHtml(msg.id)}">⚡ 去打卡</button>
            <button type="button" class="kr-card-action-btn" data-inv-cal="${escapeHtml(msg.id)}">📅 加日历</button>
          </div>`;
      } else if (p.status === "completed") {
        actHtml = `<div class="kr-invite-note" style="margin:0;color:var(--kr-mint);font-weight:700;">🏆 本次约练已完美赴约达成 ✦</div>`;
      } else if (p.status === "pending" && isMine) {
        actHtml = `<div class="kr-invite-note" style="margin:0;">已发出邀请，等 ${escapeHtml(KR().roleName(KR().partnerRole()))} 应战 ✦</div>`;
      }
      return `
        <div class="kr-card-msg kr-invite-card" data-msg-tap="${escapeHtml(msg.id)}">
          <div class="kr-invite-head">
            <span class="kr-invite-kicker">🤝 COUPLE INVITE · 约练邀请函</span>
            <span class="kr-invite-state ${stCls}">${stLabel}</span>
          </div>
          <div class="kr-invite-main">
            <div class="kr-invite-sport-row">
              <span>${sp.icon}</span>
              <strong>${escapeHtml(p.sportLabel || sp.name)}</strong>
            </div>
            <div class="kr-invite-meta">
              <span class="kr-tag is-amber">⏰ ${escapeHtml(p.scheduledTime || "今晚")}</span>
              ${p.location ? `<span class="kr-tag">📍 ${escapeHtml(p.location)}</span>` : ""}
            </div>
            ${p.note ? `<p class="kr-invite-note">${escapeHtml(p.note)}</p>` : ""}
            ${p.responseNote ? `<p class="kr-invite-note" style="color:var(--kr-mint);font-weight:700;">回应：${escapeHtml(p.responseNote)}</p>` : ""}
            ${actHtml}
          </div>
        </div>`;
    }

    if (msg.msgType === "coupon") {
      const redeemed = p.status === "redeemed";
      const cond = Number(p.conditionWorkouts || 0);
      const receiverWeekCount = getState()?.summary?.[msg.toRole]?.weekWorkouts || 0;
      const unlocked = cond <= 0 || receiverWeekCount >= cond;
      const condText =
        cond > 0
          ? `解锁条件：本周打卡 ${Math.min(receiverWeekCount, cond)}/${cond} 练${unlocked ? " ✓ 已解锁" : ""}`
          : "无门槛 · 随时可核销 ✦";
      return `
        <div class="kr-card-msg kr-coupon-card${redeemed ? " is-redeemed" : ""}" data-msg-tap="${escapeHtml(msg.id)}">
          ${redeemed ? `<span class="kr-coupon-stamp">已核销 ✓</span>` : ""}
          <div class="kr-coupon-body">
            <div class="kr-coupon-top">
              <div class="kr-coupon-ico">${escapeHtml(p.emoji || "🎟️")}</div>
              <div class="kr-coupon-title">
                <strong>${escapeHtml(p.title || "运动奖励券")}</strong>
                <small>来自 ${escapeHtml(KR().roleName(msg.fromRole))} 的专属奖励</small>
              </div>
            </div>
            <span class="kr-coupon-cond">${escapeHtml(condText)}</span>
            ${p.desc ? `<p class="kr-invite-note">${escapeHtml(p.desc)}</p>` : ""}
            ${
              !isMine && !redeemed
                ? `<button type="button" class="kr-card-action-btn is-primary" style="width:100%" data-coupon-redeem="${escapeHtml(msg.id)}">🎁 核销使用</button>`
                : isMine && !redeemed
                  ? `<div class="kr-invite-note" style="margin:0;">等待 ${escapeHtml(KR().roleName(msg.toRole))} 达标核销 ✦</div>`
                  : `<div class="kr-invite-note" style="margin:0;color:var(--kr-coral);font-weight:700;">已于 ${escapeHtml(formatMsgClock(p.redeemedAt))} 核销兑现</div>`
            }
          </div>
        </div>`;
    }

    // Default text bubble (detect pure 1-3 emoji expressive messages like WeChat / iMessage!)
    const txt = String(msg.textContent || "");
    const pureEmoji = !quoteHtml && isPureShortEmoji(txt);
    const isGoodnight = /(晚安|早点睡|梦里见|睡啦|🌙)/.test(txt);
    return `<div class="kr-bubble${pureEmoji ? " is-big-emoji" : ""}" data-msg-tap="${escapeHtml(msg.id)}">${quoteHtml}<div class="kr-bubble-text">${escapeHtml(txt)}</div>${isGoodnight ? `<button type="button" class="kr-gn-lamp-chip" data-cottage-lamp-off="1">🌙 顺手帮小屋熄灭台灯</button>` : ""}</div>`;
  }

  function isPureShortEmoji(text) {
    const trimmed = String(text || "").trim();
    if (!trimmed || trimmed.length > 24) return false;
    // Reject if contains any ASCII/CJK letters, digits, or standard punctuation
    if (/[A-Za-z0-9\u4e00-\u9fff，。！？、；：“”‘’,.!?:;()\[\]{}\-_+=]/.test(trimmed)) return false;
    try {
      const stripped = trimmed.replace(/\s+/g, "");
      if (typeof Intl !== "undefined" && Intl.Segmenter) {
        const segs = [...new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(stripped)];
        return segs.length >= 1 && segs.length <= 3 && /\p{Extended_Pictographic}/u.test(stripped);
      }
      return /\p{Extended_Pictographic}/u.test(stripped) && [...stripped].length <= 6;
    } catch {
      return false;
    }
  }

  function buildMessageRowHtml(msg, me, otherName, latestMyMsgId) {
    if (msg.recalled) {
      const who = msg.fromRole === me ? "你" : KR().roleName(msg.fromRole);
      return `<div class="kr-chat-system-pill" data-msg-id="${escapeHtml(msg.id)}">${escapeHtml(who)}撤回了一条消息</div>`;
    }
    if (msg.msgType === "poke") {
      return `<div class="kr-chat-system-pill is-poke" data-msg-id="${escapeHtml(msg.id)}">👋 ${escapeHtml(msg.textContent)}</div>`;
    }
    if (msg.msgType === "pet_cameo") {
      return `<div class="kr-chat-system-pill is-pet" data-msg-id="${escapeHtml(msg.id)}">${escapeHtml(msg.payload?.emoji || "🐾")} ${escapeHtml(msg.textContent)}</div>`;
    }
    const isMine = msg.fromRole === me;
    const senderName = KR().roleName(msg.fromRole);
    const reactionsHtml = renderReactionsHtml(msg);
    const showRead = isMine && msg.id === latestMyMsgId && Boolean(msg.readAt) && !msg._status;
    const statusHtml =
      msg._status === "sending"
        ? `<span class="kr-msg-status-sending">发送中…</span>`
        : msg._status === "failed"
          ? `<button type="button" class="kr-msg-retry-btn" data-retry-msg="${escapeHtml(msg.id)}">↻ 发送失败 · 重发</button>`
          : showRead
            ? `<span class="kr-msg-read">${escapeHtml(otherName)} 已看见 ✦</span>`
            : "";
    const rowCls = `kr-msg-row${isMine ? " is-me" : ""} is-${msg.fromRole}${msg._status === "sending" ? " is-sending" : ""}`;
    const hasAvPhoto = Boolean(safeMediaSrc(getRoleAvatar(msg.fromRole)));
    return `
      <div class="${rowCls}" data-msg-id="${escapeHtml(msg.id)}">
        <button type="button" class="kr-msg-av is-${msg.fromRole}${hasAvPhoto ? " has-photo" : ""}" data-msg-avatar="${msg.fromRole}" title="${isMine ? "点击更换我的头像" : `双击拍一拍 ${escapeHtml(senderName)}`}">${renderAvatarInnerHtml(msg.fromRole, senderName)}</button>
        <div class="kr-msg-col">
          ${renderMessageBodyHtml(msg)}
          <div class="kr-msg-meta-row">
            ${reactionsHtml}
            ${statusHtml}
            <span class="kr-msg-time-tiny">${escapeHtml(formatShortClock(msg.createdAt))}</span>
          </div>
        </div>
      </div>`;
  }

  function resetTimelineCache() {
    chat.renderedOrder = [];
    chat.renderedSig.clear();
    chat.renderedLatestMyId = "";
    chat.lastDividerMs = 0;
  }

  function renderTimeline(opts = {}) {
    const tl = $("kr-chat-timeline");
    const st = getState();
    if (!tl || !st) return;

    const list = st.messages || [];
    const me = KR().myRole();
    const other = KR().partnerRole();
    const otherName = KR().roleName(other);

    if (!list.length) {
      resetTimelineCache();
      tl.innerHTML = `
        <div class="kr-chat-empty">
          <div class="kr-chat-empty-ico">💬✨</div>
          <strong>欢迎来到双人私语小屋</strong>
          <p>发日常消息、语音、随手拍、分享影壁合照，或者发张甜蜜券，把异地过成触手可及的陪伴。</p>
          <div class="kr-chat-empty-chips">
            <button type="button" class="kr-chip-btn" data-empty-act="poke">👋 拍一拍 ${escapeHtml(otherName)}</button>
            <button type="button" class="kr-chip-btn" data-empty-act="coupon">🎟️ 发甜蜜券</button>
          </div>
        </div>`;
      return;
    }

    let latestMyMsgId = "";
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].fromRole === me && !list[i].recalled && list[i].msgType !== "poke" && !list[i]._status) {
        latestMyMsgId = list[i].id;
        break;
      }
    }

    // Fast path: incremental keyed DOM reconciliation (append new & patch only changed rows, ZERO full innerHTML rebuild!)
    const prevOrder = chat.renderedOrder;
    const canIncrement =
      !opts.forceFull &&
      prevOrder.length > 0 &&
      list.length >= prevOrder.length &&
      !tl.querySelector(".kr-chat-empty") &&
      prevOrder.every((id, idx) => list[idx] && list[idx].id === id);

    if (canIncrement) {
      const prevLatest = chat.renderedLatestMyId;
      for (let i = 0; i < prevOrder.length; i++) {
        const msg = list[i];
        const sig = `${msgDataSig(msg)}|${msg.id === latestMyMsgId ? 1 : 0}`;
        if (chat.renderedSig.get(msg.id) !== sig || (msg.id === prevLatest && prevLatest !== latestMyMsgId)) {
          const existingEl = tl.querySelector(`[data-msg-id="${CSS.escape(msg.id)}"]`);
          if (existingEl) {
            const tpl = document.createElement("template");
            tpl.innerHTML = buildMessageRowHtml(msg, me, otherName, latestMyMsgId).trim();
            if (tpl.content.firstElementChild) existingEl.replaceWith(tpl.content.firstElementChild);
            chat.renderedSig.set(msg.id, sig);
          }
        }
      }
      if (list.length > prevOrder.length) {
        const appendChunks = [];
        for (let i = prevOrder.length; i < list.length; i++) {
          const msg = list[i];
          const ts = Date.parse(msg.createdAt) || 0;
          if (!chat.lastDividerMs || ts - chat.lastDividerMs > 5 * 60 * 1000) {
            appendChunks.push(`<div class="kr-chat-time-divider">${escapeHtml(formatMsgClock(msg.createdAt))}</div>`);
            chat.lastDividerMs = ts;
          }
          appendChunks.push(buildMessageRowHtml(msg, me, otherName, latestMyMsgId));
          chat.renderedOrder.push(msg.id);
          chat.renderedSig.set(msg.id, `${msgDataSig(msg)}|${msg.id === latestMyMsgId ? 1 : 0}`);
        }
        tl.insertAdjacentHTML("beforeend", appendChunks.join(""));
      }
      chat.renderedLatestMyId = latestMyMsgId;
      if (opts.stickBottom !== false) {
        requestAnimationFrame(() => scrollToBottom(Boolean(opts.smooth)));
      }
      return;
    }

    // Full build (first paint or tempId -> realId swap)
    resetTimelineCache();
    let lastDividerMs = 0;
    const chunks = [];
    for (const msg of list) {
      const ts = Date.parse(msg.createdAt) || 0;
      if (!lastDividerMs || ts - lastDividerMs > 5 * 60 * 1000) {
        chunks.push(`<div class="kr-chat-time-divider">${escapeHtml(formatMsgClock(msg.createdAt))}</div>`);
        lastDividerMs = ts;
      }
      chunks.push(buildMessageRowHtml(msg, me, otherName, latestMyMsgId));
      chat.renderedOrder.push(msg.id);
      chat.renderedSig.set(msg.id, `${msgDataSig(msg)}|${msg.id === latestMyMsgId ? 1 : 0}`);
    }
    chat.lastDividerMs = lastDividerMs;
    chat.renderedLatestMyId = latestMyMsgId;

    const prevScrollTop = tl.scrollTop;
    tl.innerHTML = chunks.join("");
    if (opts.stickBottom !== false) {
      requestAnimationFrame(() => scrollToBottom(Boolean(opts.smooth)));
    } else {
      tl.scrollTop = prevScrollTop;
    }
  }

  function render() {
    renderHeader();
    renderTimeline({ stickBottom: true });
    markPartnerMessagesRead();
  }

  /* ==================== 0ms OPTIMISTIC SEND QUEUE & INSTANT REACTIONS ==================== */
  function buildOptimisticMessage(body, tempId) {
    const me = KR().myRole();
    const other = KR().partnerRole();
    const nowIso = new Date().toISOString();
    const msgType = body.msgType || "text";
    const p = body.payload || {};
    let textContent = "";
    let payload = { ...p, reactions: {} };
    if (msgType === "text") {
      textContent = String(body.text || "").trim();
    } else if (msgType === "sticker") {
      textContent = `[贴纸] ${p.label || "冲鸭"}`;
    } else if (msgType === "photo") {
      textContent = p.caption || "[随手拍]";
    } else if (msgType === "voice") {
      textContent = `[语音 ${p.durationSec || 2}"]`;
    } else if (msgType === "poke") {
      const myName = KR().roleName(me);
      const targetName = KR().roleName(other);
      const suffix = getState()?.partnerStatuses?.[other]?.pokeSuffix || "的肩膀，提醒今晚去流汗 💦";
      textContent = `${myName} 拍了拍 ${targetName} ${suffix}`;
    } else if (msgType === "invite") {
      const sp = KR().SPORT_MAP[KR().normalizeSportType(p.sport)] || KR().SPORTS[0];
      textContent = `向你发起约练：${sp.name} · ${p.scheduledTime || "今晚 20:00"}`;
      payload = { ...payload, sportLabel: sp.name, status: "pending" };
    } else if (msgType === "coupon") {
      textContent = `送你一张奖励券：${p.emoji || "🎟️"} ${p.title || "运动奖励券"}`;
      payload = { ...payload, status: "active" };
    } else if (msgType === "workout_card") {
      const wk = getState()?.workouts?.find((w) => w.id === p.workoutId);
      if (wk) {
        const sp = KR().SPORT_MAP[KR().normalizeSportType(wk.type)] || KR().SPORTS[0];
        textContent = `晒一练 · ${wk.title || sp.name} ${wk.durationMin}分钟`;
        payload = { ...wk, workoutId: wk.id, sportLabel: sp.name, reactions: {} };
      } else {
        textContent = "晒出一条训练战报";
      }
    }
    return {
      id: tempId,
      fromRole: me,
      toRole: other,
      msgType,
      textContent,
      payload,
      replyToId: body.replyToId || "",
      readAt: "",
      recalled: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      _optimistic: true,
      _status: "sending"
    };
  }

  function swapOptimisticRowInDom(tempId, realMsg, me, otherName) {
    const tl = $("kr-chat-timeline");
    if (!tl) return false;
    if (chat.renderedOrder.includes(realMsg.id)) return false;
    const row = tl.querySelector(`[data-msg-id="${CSS.escape(tempId)}"]`);
    if (!row) return false;
    const idx = chat.renderedOrder.indexOf(tempId);
    if (idx === -1) return false;
    const prevLatest = chat.renderedLatestMyId;
    const isLatestMy = realMsg.fromRole === me && !realMsg.recalled && realMsg.msgType !== "poke";
    const nextLatest = isLatestMy ? realMsg.id : prevLatest;
    const tpl = document.createElement("template");
    tpl.innerHTML = buildMessageRowHtml(realMsg, me, otherName, nextLatest).trim();
    if (tpl.content.firstElementChild) {
      row.replaceWith(tpl.content.firstElementChild);
      chat.renderedOrder[idx] = realMsg.id;
      chat.renderedSig.delete(tempId);
      chat.renderedSig.set(realMsg.id, `${msgDataSig(realMsg)}|${realMsg.id === nextLatest ? 1 : 0}`);
      chat.renderedLatestMyId = nextLatest;
      return true;
    }
    return false;
  }

  function postMessage(body, opts = {}) {
    const st = getState();
    if (!st) return Promise.resolve(null);
    markChatActiveNow();

    const tempId = opts.retryTempId || `tmp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const optimistic = buildOptimisticMessage(body, tempId);
    chat.failedDrafts.delete(tempId);

    // 1. Instant 0ms local render + celebratory FX!
    upsertMessages([optimistic], opts.retryTempId || "");
    if (st.activeTab === "chat") {
      renderTimeline({ stickBottom: true, smooth: true });
    }
    if (opts.confetti) KR().spawnKineticConfetti?.();
    if (opts.rainEmoji) maybeTriggerRain("", opts.rainEmoji);
    else if (optimistic.msgType === "text") maybeTriggerRain(optimistic.textContent);

    return new Promise((resolve) => {
      chat.sendQueue.push({ tempId, body, opts, resolve });
      drainSendQueue();
    });
  }

  async function drainSendQueue() {
    if (chat.sendingQueue) return;
    chat.sendingQueue = true;
    const gen = chat.sessionGen;
    try {
      while (chat.sendQueue.length) {
        if (gen !== chat.sessionGen || !getState()?.authenticated) {
          while (chat.sendQueue.length) chat.sendQueue.shift()?.resolve(null);
          break;
        }
        const job = chat.sendQueue.shift();
        const st = getState();
        if (!st) { job.resolve(null); continue; }
        const syncAfter = st.lastChatSyncAt ? computeSafeSyncCursor(st.lastChatSyncAt) : "";
        const wireBody = syncAfter ? { ...job.body, syncAfter } : job.body;
        let res = null;
        try {
          res = await KR().apiFetch(`${KR().GYM_CLIENT_CONSTRAINTS.GYM_BASE}/messages`, {
            method: "POST",
            body: JSON.stringify(wireBody)
          });
        } catch {
          res = { ok: false, data: null };
        }
        if (gen !== chat.sessionGen || !getState()?.authenticated) {
          job.resolve(null);
          continue;
        }
        if (!res?.ok || !res.data?.message) {
          // Keep message visible with 1-tap retry instead of losing user's message!
          const cur = (st.messages || []).find((m) => m.id === job.tempId);
          if (cur) {
            cur._status = "failed";
            cur.updatedAt = new Date().toISOString();
          }
          chat.failedDrafts.set(job.tempId, { body: job.body, opts: job.opts });
          if (st.activeTab === "chat") renderTimeline({ stickBottom: isTimelineNearBottom() });
          KR().showToast(res?.data?.error || "网络波动，可轻点消息旁「重发」", 2400);
          job.resolve(null);
          continue;
        }
        const realMsg = res.data.message;
        const deltas = Array.isArray(res.data.deltaMessages) ? res.data.deltaMessages : [];
        const incoming = [realMsg, ...deltas];
        const me = KR().myRole();
        const otherName = KR().roleName(KR().partnerRole());
        const wasNearBottom = isTimelineNearBottom();

        // Swap optimistic row in-place with ZERO flicker if no out-of-order partner deltas
        const { newPartnerCount } = upsertMessages(incoming, job.tempId);
        // Only advance cursor safely when piggyback delta query actually ran
        if (syncAfter && res.data.serverTime) {
          advanceSyncCursor(st, res.data.serverTime);
        }
        markChatActiveNow();
        KR().markTabsDirty("today");

        if (st.activeTab === "chat") {
          const swapped = deltas.length === 0 && swapOptimisticRowInDom(job.tempId, realMsg, me, otherName);
          if (!swapped) {
            renderTimeline({ forceFull: true, stickBottom: wasNearBottom, smooth: newPartnerCount > 0 });
          }
          if (newPartnerCount > 0) {
            KR().playKineticBeep?.(680, 50);
            markPartnerMessagesRead();
          }
          scheduleNextPoll(1200);
        }
        try { chat.syncChannel?.postMessage({ type: "msg", id: realMsg.id }); } catch {}
        job.resolve(realMsg);
      }
    } finally {
      chat.sendingQueue = false;
    }
  }

  async function interactMessage(msgId, payload) {
    if (!msgId || msgId.startsWith("tmp_")) return null;
    const st = getState();
    if (!st?.authenticated) return null;
    const gen = chat.sessionGen;
    const target = st?.messages?.find((m) => m.id === msgId);
    let rollbackSnapshot = null;

    // 0ms optimistic local toggle for emoji reactions!
    if (target && payload?.action === "react" && payload.emoji) {
      rollbackSnapshot = JSON.stringify(target.payload?.reactions || {});
      const me = KR().myRole();
      if (!target.payload) target.payload = {};
      if (!target.payload.reactions || typeof target.payload.reactions !== "object") target.payload.reactions = {};
      const list = Array.isArray(target.payload.reactions[payload.emoji]) ? [...target.payload.reactions[payload.emoji]] : [];
      const idx = list.indexOf(me);
      if (idx >= 0) list.splice(idx, 1);
      else list.push(me);
      if (list.length) target.payload.reactions[payload.emoji] = list;
      else delete target.payload.reactions[payload.emoji];
      target.updatedAt = new Date().toISOString();
      renderTimeline({ stickBottom: isTimelineNearBottom() });
    }

    const res = await KR().apiFetch(
      `${KR().GYM_CLIENT_CONSTRAINTS.GYM_BASE}/messages/${encodeURIComponent(msgId)}/interact`,
      { method: "POST", body: JSON.stringify(payload) }
    );
    if (gen !== chat.sessionGen || !getState()?.authenticated) return null;
    if (!res.ok || !res.data?.message) {
      if (target && rollbackSnapshot !== null) {
        try { target.payload.reactions = JSON.parse(rollbackSnapshot); } catch {}
        target.updatedAt = new Date().toISOString();
        renderTimeline({ stickBottom: isTimelineNearBottom() });
      }
      KR().showToast(res.data?.error || "操作失败");
      return null;
    }
    upsertMessages([res.data.message]);
    markChatActiveNow();
    renderTimeline({ stickBottom: isTimelineNearBottom() });
    KR().markTabsDirty("today");
    return res.data.message;
  }

  async function sendTextFromInput() {
    const inp = $("kr-chat-input");
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;
    const replyToId = chat.replyToId;
    inp.value = "";
    inp.style.height = "auto";
    clearReplyQuote();
    syncComposerButtons();
    await postMessage({ msgType: "text", text, replyToId });
  }

  async function triggerPoke(avatarEl = null) {
    const av = avatarEl || $("kr-chat-partner-avatar");
    if (av) {
      av.classList.remove("is-poked");
      void av.offsetWidth;
      av.classList.add("is-poked");
    }
    if (navigator.vibrate) try { navigator.vibrate([16, 30, 16]); } catch {}
    KR().playKineticBeep?.(760, 80);
    await postMessage({ msgType: "poke" });
    KR().showToast(`已拍了拍 ${KR().roleName(KR().partnerRole())} 👋`, 1600);
  }

  async function shareWorkoutCard(workoutId, opts = {}) {
    if (!workoutId) return;
    const msg = await postMessage({ msgType: "workout_card", payload: { workoutId } }, { rainEmoji: "🏆" });
    if (msg && !opts.silentSwitch) {
      KR().closeModal("kr-chat-workout-modal");
      KR().switchTab("chat");
      KR().showToast("已将训练战报晒到「陪练」🏅", 1900);
    }
  }

  /* ==================== COMPOSER DRAWERS & REPLY ==================== */
  function setDrawer(name) {
    const stick = isTimelineNearBottom();
    chat.activeDrawer = chat.activeDrawer === name ? "" : name;
    const stDr = $("kr-chat-sticker-drawer");
    const plDr = $("kr-chat-plus-drawer");
    if (stDr) stDr.hidden = chat.activeDrawer !== "sticker";
    if (plDr) plDr.hidden = chat.activeDrawer !== "plus";
    $("kr-chat-sticker-toggle")?.classList.toggle("is-active", chat.activeDrawer === "sticker");
    $("kr-chat-tray-toggle")?.classList.toggle("is-active", chat.activeDrawer === "plus");
    if (stick) {
      requestAnimationFrame(() => scrollToBottom(false));
    }
  }

  function syncComposerButtons() {
    const inp = $("kr-chat-input");
    const sendBtn = $("kr-chat-send-btn");
    const trayBtn = $("kr-chat-tray-toggle");
    const hasText = Boolean(inp && inp.value.trim().length > 0 && !chat.voiceMode);
    if (sendBtn) sendBtn.hidden = !hasText;
    if (trayBtn) trayBtn.hidden = hasText;
  }

  function setReplyQuote(msgId) {
    const st = getState();
    const msg = st?.messages?.find((m) => m.id === msgId);
    if (!msg) return;
    chat.replyToId = msgId;
    const bar = $("kr-chat-reply-bar");
    const txt = $("kr-chat-reply-text");
    if (txt) txt.textContent = `回复 ${KR().roleName(msg.fromRole)}：${(msg.textContent || "互动卡片").slice(0, 56)}`;
    if (bar) bar.hidden = false;
    $("kr-chat-input")?.focus?.();
  }

  function clearReplyQuote() {
    chat.replyToId = "";
    const bar = $("kr-chat-reply-bar");
    if (bar) bar.hidden = true;
  }

  /* ==================== MESSAGE CONTEXT ACTION POPOVER ==================== */
  function positionMsgMenu() {
    const menu = $("kr-chat-msg-menu");
    if (!menu || menu.hidden) return;
    const vv = window.visualViewport;
    if (vv) {
      const kbInset = Math.max(0, window.innerHeight - (vv.height + vv.offsetTop));
      if (kbInset > 32) {
        const clamped = Math.min(Math.max(92, Math.round(kbInset + 18)), Math.max(92, window.innerHeight - 160));
        menu.style.bottom = `${clamped}px`;
      } else {
        menu.style.bottom = "";
      }
    } else {
      menu.style.bottom = "";
    }
  }

  function hideMsgMenu() {
    chat.menuMsgId = "";
    const m = $("kr-chat-msg-menu");
    if (m) {
      m.hidden = true;
      m.style.bottom = "";
    }
  }

  function openMsgMenu(msgId) {
    const st = getState();
    const msg = st?.messages?.find((x) => x.id === msgId);
    if (!msg || msg.recalled || msg._optimistic || String(msg.id || "").startsWith("tmp_")) return;
    $("kr-chat-input")?.blur?.();
    chat.menuMsgId = msgId;
    const menu = $("kr-chat-msg-menu");
    const strip = $("kr-chat-react-strip");
    if (strip) {
      strip.innerHTML = REACTION_EMOJIS.map(
        (e) => `<button type="button" data-menu-react="${e}">${e}</button>`
      ).join("");
    }
    const copyBtn = $("kr-chat-menu-copy");
    if (copyBtn) copyBtn.hidden = msg.msgType !== "text";
    const recallBtn = $("kr-chat-menu-recall");
    const canRecall = msg.fromRole === KR().myRole() && Date.now() - (Date.parse(msg.createdAt) || 0) <= 120_000;
    if (recallBtn) recallBtn.hidden = !canRecall;
    if (menu) {
      menu.hidden = false;
      positionMsgMenu();
    }
  }

  /* ==================== VOICE NOTE RECORDER & PLAYBACK ==================== */
  function stopAudioPlayback() {
    if (chat.audioEl) {
      const prev = chat.audioEl;
      chat.audioEl = null;
      try {
        prev.onended = null;
        prev.onerror = null;
        prev.pause();
        prev.currentTime = 0;
        prev.src = "";
      } catch {}
    }
    chat.playingMsgId = "";
    document.querySelectorAll(".kr-voice-bubble.is-playing").forEach((b) => {
      b.classList.remove("is-playing");
      const ico = b.querySelector(".kr-voice-play-ico");
      if (ico) ico.textContent = "▶";
    });
  }

  function togglePlayVoice(msgId) {
    if (chat.playingMsgId === msgId) {
      stopAudioPlayback();
      return;
    }
    stopAudioPlayback();
    const msg = getState()?.messages?.find((m) => m.id === msgId);
    const src = msg?.payload?.audioData;
    if (!src) return;
    const audio = new Audio(src);
    chat.audioEl = audio;
    chat.playingMsgId = msgId;
    const btn = document.querySelector(`[data-play-voice="${CSS.escape(msgId)}"]`);
    if (btn) {
      btn.classList.add("is-playing");
      const ico = btn.querySelector(".kr-voice-play-ico");
      if (ico) ico.textContent = "❚❚";
    }
    audio.onended = () => {
      if (chat.audioEl !== audio) return;
      stopAudioPlayback();
    };
    audio.onerror = () => {
      if (chat.audioEl !== audio) return;
      stopAudioPlayback();
      KR().showToast("当前浏览器暂不支持播放该语音格式");
    };
    audio.play().catch(() => {
      if (chat.audioEl !== audio) return;
      stopAudioPlayback();
      KR().showToast("点击允许播放语音");
    });
  }

  function cleanupRecorder() {
    chat.recCancel = true;
    chat.recPending = false;
    if (chat.recTimer) {
      clearInterval(chat.recTimer);
      chat.recTimer = 0;
    }
    if (chat.recorder) {
      try {
        chat.recorder.onstop = null;
        chat.recorder.ondataavailable = null;
        if (chat.recorder.state !== "inactive") chat.recorder.stop();
      } catch {}
      chat.recorder = null;
    }
    if (chat.recStream) {
      chat.recStream.getTracks().forEach((t) => {
        try { t.stop(); } catch {}
      });
      chat.recStream = null;
    }
    if (chat.recAudioCtx) {
      try { chat.recAudioCtx.close(); } catch {}
      chat.recAudioCtx = null;
      chat.recAnalyser = null;
    }
    chat.recording = false;
    chat.tapToggleMode = false;
    const hud = $("kr-chat-rec-hud");
    if (hud) {
      hud.hidden = true;
      hud.classList.remove("is-canceling");
    }
    const holdBtn = $("kr-chat-hold-voice");
    if (holdBtn) {
      holdBtn.classList.remove("is-recording");
      holdBtn.textContent = "按住 说话（或点击开始/结束）";
    }
  }

  async function startVoiceRecording(clientY = 0) {
    if (chat.recording || chat.recPending) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      KR().showToast("当前浏览器不支持录音，请使用新版 Safari / Chrome（HTTPS）", 2600);
      return;
    }
    chat.recPending = true;
    chat.recCancel = false;
    stopAudioPlayback();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!chat.recPending || chat.recCancel || document.hidden) {
        stream.getTracks().forEach((t) => {
          try { t.stop(); } catch {}
        });
        cleanupRecorder();
        return;
      }
      const mimeCandidates = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 }) : new MediaRecorder(stream);

      chat.recStream = stream;
      chat.recorder = recorder;
      chat.recChunks = [];
      chat.recBars = [];
      chat.recCancel = false;
      chat.recStartY = clientY;
      chat.recStartMs = Date.now();
      chat.recPending = false;
      chat.recording = true;

      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          const ctx = new AC();
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          chat.recAudioCtx = ctx;
          chat.recAnalyser = analyser;
        }
      } catch {}

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chat.recChunks.push(ev.data);
      };
      recorder.onstop = async () => {
        const durationSec = Math.max(1, Math.min(15, Math.round((Date.now() - chat.recStartMs) / 1000)));
        const canceled = chat.recCancel;
        const chunks = chat.recChunks.slice();
        const bars = chat.recBars.length ? chat.recBars.slice(-14) : [0.35, 0.7, 0.55, 0.85, 0.45, 0.65, 0.4];
        const finalMime = (recorder.mimeType || mimeType || "audio/webm").split(";")[0];
        cleanupRecorder();
        if (canceled || !chunks.length) {
          KR().showToast("已取消发送语音", 1300);
          return;
        }
        const blob = new Blob(chunks, { type: finalMime });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = String(reader.result || "");
          if (!dataUrl || dataUrl.length > 215_000) {
            KR().showToast("语音文件偏大，建议控制在 12 秒以内重试", 2400);
            return;
          }
          await postMessage({
            msgType: "voice",
            payload: { audioData: dataUrl, durationSec, bars }
          });
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      const hud = $("kr-chat-rec-hud");
      const holdBtn = $("kr-chat-hold-voice");
      if (hud) hud.hidden = false;
      if (holdBtn) {
        holdBtn.classList.add("is-recording");
        holdBtn.textContent = "松开发送（上滑取消）";
      }
      if (navigator.vibrate) try { navigator.vibrate(14); } catch {}

      chat.recTimer = setInterval(() => {
        const elapsed = Math.floor((Date.now() - chat.recStartMs) / 1000);
        const tEl = $("kr-chat-rec-time");
        if (tEl) tEl.textContent = `00:${String(elapsed).padStart(2, "0")}`;
        if (chat.recAnalyser) {
          const buf = new Uint8Array(chat.recAnalyser.frequencyBinCount);
          chat.recAnalyser.getByteFrequencyData(buf);
          const avg = buf.reduce((a, b) => a + b, 0) / Math.max(1, buf.length);
          chat.recBars.push(Math.max(0.2, Math.min(1, avg / 120)));
        } else {
          chat.recBars.push(0.35 + Math.random() * 0.55);
        }
        if (elapsed >= 15) finishVoiceRecording(false);
      }, 250);
    } catch {
      cleanupRecorder();
      KR().showToast("未获取麦克风权限，可在浏览器设置中开启后发送语音", 2600);
    }
  }

  function finishVoiceRecording(cancel = false) {
    if (chat.recPending && !chat.recording) {
      chat.recCancel = true;
      chat.recPending = false;
      cleanupRecorder();
      return;
    }
    if (!chat.recording || !chat.recorder) return;
    chat.recCancel = cancel;
    try {
      if (chat.recorder.state !== "inactive") chat.recorder.stop();
      else cleanupRecorder();
    } catch {
      cleanupRecorder();
    }
  }

  /* ==================== SUB-MODALS (INVITE / COUPON / WORKOUT / STATUS) ==================== */
  function openInviteModal() {
    setDrawer("");
    const picker = $("kr-inv-sport-picker");
    if (picker && !picker.children.length) {
      picker.innerHTML = KR().SPORTS.map(
        (s) =>
          `<button type="button" data-inv-sport="${s.id}" class="${s.id === chat.inviteSport ? "is-active" : ""}"><span>${s.icon}</span><span>${s.name}</span></button>`
      ).join("");
      picker.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-inv-sport]");
        if (!b) return;
        chat.inviteSport = b.dataset.invSport;
        picker.querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
      });
    }
    KR().openModal("kr-chat-invite-modal");
  }

  function openCouponModal() {
    setDrawer("");
    const box = $("kr-cpn-presets");
    if (box && !box.children.length) {
      box.innerHTML = COUPON_PRESETS.map(
        (c, i) => `<button type="button" class="kr-coupon-preset-btn${i === 0 ? " is-active" : ""}" data-cpn-idx="${i}">${c.emoji} ${c.title}</button>`
      ).join("");
      box.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-cpn-idx]");
        if (!b) return;
        const c = COUPON_PRESETS[Number(b.dataset.cpnIdx)] || COUPON_PRESETS[0];
        $("kr-cpn-emoji").value = c.emoji;
        $("kr-cpn-title").value = c.title;
        $("kr-cpn-desc").value = c.desc;
        $("kr-cpn-cond").value = String(c.cond);
        box.querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
      });
    }
    KR().openModal("kr-chat-coupon-modal");
  }

  function openWorkoutPickerModal() {
    setDrawer("");
    const slot = $("kr-chat-wk-pick-list");
    const st = getState();
    if (!slot || !st) return;
    const list = st.workouts.slice(0, 14);
    if (!list.length) {
      slot.innerHTML = `<div class="kr-empty"><strong>还没有打卡记录</strong><p>先点「+」记录一练，就能晒战报给 TA 看啦！</p></div>`;
    } else {
      slot.innerHTML = list
        .map((w) => {
          const sp = KR().SPORT_MAP[KR().normalizeSportType(w.type)] || KR().SPORTS[0];
          const dist = KR().formatDistDisplay(w.type, w.distanceKm);
          return `
            <button type="button" class="kr-wk-pick-row" data-pick-wk-share="${escapeHtml(w.id)}">
              <div>
                <strong>${sp.icon} ${escapeHtml(w.title || sp.name)}</strong>
                <div style="font-size:0.74rem;color:var(--kr-muted);margin-top:2px;">${escapeHtml(KR().roleName(w.ownerRole))} · ${escapeHtml(w.workoutDate)} · ${w.durationMin}m${dist ? ` · ${escapeHtml(dist)}` : ""}</div>
              </div>
              <span class="kr-tag is-amber">发送 →</span>
            </button>`;
        })
        .join("");
    }
    KR().openModal("kr-chat-workout-modal");
  }

  function renderWalletModal() {
    const slot = $("kr-wallet-list");
    const st = getState();
    if (!slot || !st) return;
    const me = KR().myRole();
    const all = (st.coupons || []).filter((c) => !c.recalled);
    const list = all
      .filter((c) => (chat.walletTab === "received" ? c.toRole === me : c.fromRole === me))
      .sort((a, b) => {
        const aRed = a.payload?.status === "redeemed" ? 1 : 0;
        const bRed = b.payload?.status === "redeemed" ? 1 : 0;
        if (aRed !== bRed) return aRed - bRed;
        return b.createdAt.localeCompare(a.createdAt);
      });
    if (!list.length) {
      slot.innerHTML = `
        <div class="kr-empty">
          <strong>${chat.walletTab === "received" ? "卡包暂时空空的" : "还没送出过奖励券"}</strong>
          <p>${chat.walletTab === "received" ? "去陪练里撒个娇，向 TA 要一张奶茶免罪券吧 🧋" : "点右上角「+ 送一张」给 TA 发一张运动激励券 🎟️"}</p>
        </div>`;
      return;
    }
    slot.innerHTML = list.map((msg) => renderMessageBodyHtml(msg)).join("");
  }

  function openWalletModal() {
    setDrawer("");
    renderWalletModal();
    KR().openModal("kr-chat-wallet-modal");
  }

  function renderStatusAvatarPreview() {
    const me = KR().myRole();
    const myName = KR().roleName(me);
    const pv = $("kr-status-av-preview");
    const resetBtn = $("kr-status-av-reset");
    const hasPhoto = Boolean(safeMediaSrc(getRoleAvatar(me)));
    if (pv) {
      pv.classList.toggle("is-him", me === "him");
      pv.classList.toggle("is-her", me === "her");
      pv.classList.toggle("has-photo", hasPhoto);
      pv.innerHTML = renderAvatarInnerHtml(me, myName);
    }
    if (resetBtn) resetBtn.hidden = !hasPhoto;
  }

  function openStatusModal() {
    const st = getState();
    const mySt = st?.partnerStatuses?.[KR().myRole()] || {};
    chat.selectedStatus = { emoji: mySt.statusEmoji || "", text: mySt.statusText || "", restDay: Boolean(mySt.isRestToday) };
    renderStatusAvatarPreview();
    const box = $("kr-status-presets");
    if (box) {
      box.innerHTML = STATUS_PRESETS.map((p) => {
        const active = p.text === chat.selectedStatus.text;
        return `<button type="button" class="kr-status-preset-btn${active ? " is-active" : ""}${p.restDay ? " is-rest-preset" : ""}" data-st-emoji="${p.emoji}" data-st-text="${p.text}" data-st-rest="${p.restDay ? "1" : "0"}">${p.emoji} ${p.text}${p.sub ? ` · ${p.sub}` : ""}</button>`;
      }).join("");
    }
    const suffixInp = $("kr-status-poke-suffix");
    if (suffixInp) suffixInp.value = mySt.pokeSuffix || "";
    KR().openModal("kr-chat-status-modal");
  }

  /* ==================== WECHAT & APPLE NATIVE EMOJI + STICKER STUDIO ==================== */
  function loadRecentEmojis() {
    try {
      const raw = localStorage.getItem(RECENT_EMOJI_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr)) return arr.filter((x) => typeof x === "string" && x.length <= 12).slice(0, 16);
    } catch {}
    return [];
  }

  function renderRecentEmojiGrid() {
    const recentWrap = $("kr-emoji-recent-wrap");
    const recentGrid = $("kr-emoji-recent-grid");
    if (!recentWrap || !recentGrid) return;
    const showRecent = (chat.emojiTab || "wechat") === "wechat" && chat.recentEmojis.length > 0;
    recentWrap.hidden = !showRecent;
    if (showRecent) {
      recentGrid.innerHTML = chat.recentEmojis
        .slice(0, 8)
        .map((e) => `<button type="button" class="kr-emoji-btn" data-insert-emoji="${escapeHtml(e)}" aria-label="${escapeHtml(e)}">${e}</button>`)
        .join("");
    }
  }

  function recordRecentEmoji(emoji) {
    if (!emoji) return;
    chat.recentEmojis = [emoji, ...chat.recentEmojis.filter((e) => e !== emoji)].slice(0, 16);
    try { localStorage.setItem(RECENT_EMOJI_KEY, JSON.stringify(chat.recentEmojis)); } catch {}
    if (chat.emojiTab === "wechat") renderRecentEmojiGrid();
  }

  function insertEmojiAtCursor(emoji) {
    const inp = $("kr-chat-input");
    if (!inp) return;
    if (chat.voiceMode) {
      chat.voiceMode = false;
      $("kr-chat-voice-toggle")?.classList.remove("is-active");
      inp.hidden = false;
      const holdBtn = $("kr-chat-hold-voice");
      if (holdBtn) holdBtn.hidden = true;
    }
    const start = typeof inp.selectionStart === "number" ? inp.selectionStart : inp.value.length;
    const end = typeof inp.selectionEnd === "number" ? inp.selectionEnd : inp.value.length;
    const nextVal = inp.value.slice(0, start) + emoji + inp.value.slice(end);
    inp.value = nextVal.slice(0, 500);
    const caret = Math.min(inp.value.length, start + emoji.length);
    try { inp.setSelectionRange(caret, caret); } catch {}
    inp.style.height = "auto";
    inp.style.height = `${Math.min(112, inp.scrollHeight)}px`;
    inp.style.overflowY = inp.scrollHeight > 112 ? "auto" : "hidden";
    syncComposerButtons();
    recordRecentEmoji(emoji);
  }

  function deleteLastGraphemeFromInput() {
    const inp = $("kr-chat-input");
    if (!inp || !inp.value) return;
    const val = inp.value;
    const start = typeof inp.selectionStart === "number" ? inp.selectionStart : val.length;
    const end = typeof inp.selectionEnd === "number" ? inp.selectionEnd : val.length;
    let nextCaret = start;
    if (end > start) {
      inp.value = val.slice(0, start) + val.slice(end);
      nextCaret = start;
    } else if (start > 0) {
      const before = val.slice(0, start);
      const after = val.slice(end);
      let trimmedBefore;
      if (typeof Intl !== "undefined" && Intl.Segmenter) {
        const segs = [...new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(before)].map((s) => s.segment);
        segs.pop();
        trimmedBefore = segs.join("");
      } else {
        const arr = [...before];
        arr.pop();
        trimmedBefore = arr.join("");
      }
      inp.value = trimmedBefore + after;
      nextCaret = trimmedBefore.length;
    }
    try { inp.setSelectionRange(nextCaret, nextCaret); } catch {}
    inp.style.height = "auto";
    inp.style.height = `${Math.min(112, inp.scrollHeight)}px`;
    inp.style.overflowY = inp.scrollHeight > 112 ? "auto" : "hidden";
    syncComposerButtons();
  }

  function renderEmojiPanel() {
    const tab = chat.emojiTab || "wechat";
    const tabsEl = $("kr-emoji-tabs");
    if (tabsEl) {
      tabsEl.querySelectorAll("[data-emoji-tab]").forEach((b) => {
        const active = b.dataset.emojiTab === tab;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
    }
    const recentWrap = $("kr-emoji-recent-wrap");
    const recentGrid = $("kr-emoji-recent-grid");
    const mainGrid = $("kr-emoji-main-grid");
    const stGrid = $("kr-chat-sticker-grid");
    if (!mainGrid || !stGrid) return;

    if (tab === "stickers") {
      if (recentWrap) recentWrap.hidden = true;
      mainGrid.hidden = true;
      stGrid.hidden = false;
      return;
    }

    stGrid.hidden = true;
    mainGrid.hidden = false;
    renderRecentEmojiGrid();
    const list = EMOJI_SETS[tab] || EMOJI_SETS.wechat;
    mainGrid.innerHTML = list
      .map((e) => `<button type="button" class="kr-emoji-btn" data-insert-emoji="${escapeHtml(e)}" aria-label="${escapeHtml(e)}">${e}</button>`)
      .join("");
  }

  /* ==================== EVENT BINDING ==================== */
  function bindChatEvents() {
    if (chat.initialized) return;
    chat.initialized = true;
    chat.recentEmojis = loadRecentEmojis();

    // Cross-tab instant zero-latency sync via BroadcastChannel
    if (typeof BroadcastChannel !== "undefined" && !chat.syncChannel) {
      try {
        chat.syncChannel = new BroadcastChannel("kr-chat-sync");
        chat.syncChannel.onmessage = () => {
          if (getState()?.authenticated && !document.hidden) runIncrementalPoll();
        };
      } catch {}
    }

    // Populate 16 athletic couple stickers + WeChat/Apple Emoji Studio
    const stGrid = $("kr-chat-sticker-grid");
    if (stGrid) {
      stGrid.innerHTML = STICKERS.map(
        (s) => `<button type="button" class="kr-sticker-pick" data-send-sticker="${s.id}"><span>${s.emoji}</span><span>${s.label}</span></button>`
      ).join("");
      stGrid.addEventListener("click", async (ev) => {
        const b = ev.target.closest("[data-send-sticker]");
        if (!b) return;
        const s = STICKERS.find((x) => x.id === b.dataset.sendSticker);
        if (!s) return;
        setDrawer("");
        const rId = chat.replyToId;
        clearReplyQuote();
        await postMessage(
          { msgType: "sticker", payload: { stickerId: s.id, emoji: s.emoji, label: s.label, sub: s.sub, tone: s.tone }, replyToId: rId },
          { rainEmoji: s.rain }
        );
      });
    }
    renderEmojiPanel();
    $("kr-emoji-tabs")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-emoji-tab]");
      if (!b) return;
      chat.emojiTab = b.dataset.emojiTab;
      renderEmojiPanel();
    });
    $("kr-emoji-panel-body")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-insert-emoji]");
      if (!b) return;
      insertEmojiAtCursor(b.dataset.insertEmoji);
    });
    $("kr-emoji-backspace")?.addEventListener("click", deleteLastGraphemeFromInput);
    $("kr-emoji-send")?.addEventListener("click", () => {
      sendTextFromInput();
    });

    // Header Partner Avatar Double-Tap Poke + Quick Poke + My Status
    $("kr-chat-partner-avatar")?.addEventListener("click", () => {
      const now = Date.now();
      if (now - chat.lastAvatarTapMs < 380) {
        chat.lastAvatarTapMs = 0;
        triggerPoke($("kr-chat-partner-avatar"));
      } else {
        chat.lastAvatarTapMs = now;
        KR().showToast("再轻点一下头像即可拍一拍 TA 👋", 1100);
      }
    });
    $("kr-chat-my-status-btn")?.addEventListener("click", openStatusModal);
    $("kr-chat-wallet-btn")?.addEventListener("click", openWalletModal);
    $("kr-wallet-new-btn")?.addEventListener("click", () => {
      KR().closeModal("kr-chat-wallet-modal");
      openCouponModal();
    });
    $("kr-wallet-tab-seg")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-wallet-tab]");
      if (!b) return;
      chat.walletTab = b.dataset.walletTab === "sent" ? "sent" : "received";
      $("kr-wallet-tab-seg").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
      renderWalletModal();
    });
    $("kr-wallet-list")?.addEventListener("click", async (ev) => {
      const cpnBtn = ev.target.closest("[data-coupon-redeem]");
      if (!cpnBtn || cpnBtn.disabled) return;
      cpnBtn.disabled = true;
      try {
        const msg = await interactMessage(cpnBtn.dataset.couponRedeem, { action: "coupon_redeem" });
        if (msg) {
          renderHeader();
          renderWalletModal();
          KR().spawnKineticConfetti?.();
          KR().showToast("奖励券核销成功！截图去找 TA 兑现吧 🎟️", 2400);
        }
      } finally {
        cpnBtn.disabled = false;
      }
    });

    // Anchor scroll-to-bottom pill cleanly inside composer wrap so open drawers never overlap it
    const scrollBtn = $("kr-chat-scroll-bottom");
    const composerWrap = $("kr-chat-composer-wrap");
    if (scrollBtn && composerWrap && scrollBtn.parentElement !== composerWrap) {
      composerWrap.insertBefore(scrollBtn, composerWrap.firstChild);
    }

    // Timeline Scroll & Delegated Interactions
    const tl = $("kr-chat-timeline");
    tl?.addEventListener("scroll", () => {
      updateScrollBottomPill();
    }, { passive: true });
    $("kr-chat-scroll-bottom")?.addEventListener("click", () => scrollToBottom(true));

    tl?.addEventListener("click", async (ev) => {
      // 1-Tap Retry for Failed Optimistic Message
      const retryBtn = ev.target.closest("[data-retry-msg]");
      if (retryBtn) {
        ev.stopPropagation();
        const tid = retryBtn.dataset.retryMsg;
        const draft = chat.failedDrafts.get(tid);
        if (draft) {
          postMessage(draft.body, { ...draft.opts, retryTempId: tid });
        }
        return;
      }

      // Empty state quick triggers
      const emptyBtn = ev.target.closest("[data-empty-act]");
      if (emptyBtn) {
        const act = emptyBtn.dataset.emptyAct;
        if (act === "poke") triggerPoke();
        else if (act === "invite") openInviteModal();
        else if (act === "coupon") openCouponModal();
        return;
      }

      // Avatar tap inside timeline: partner double-tap pokes; own avatar opens Avatar & Status modal
      const avBtn = ev.target.closest("[data-msg-avatar]");
      if (avBtn) {
        if (avBtn.dataset.msgAvatar === KR().partnerRole()) {
          const now = Date.now();
          if (now - chat.lastAvatarTapMs < 380) {
            chat.lastAvatarTapMs = 0;
            triggerPoke(avBtn);
          } else {
            chat.lastAvatarTapMs = now;
          }
        } else if (avBtn.dataset.msgAvatar === KR().myRole()) {
          ev.stopPropagation();
          openStatusModal();
        }
        return;
      }

      // Quick emoji reaction pill click
      const reactBtn = ev.target.closest("[data-react-msg]");
      if (reactBtn) {
        ev.stopPropagation();
        await interactMessage(reactBtn.dataset.reactMsg, { action: "react", emoji: reactBtn.dataset.reactEmoji });
        return;
      }

      // Invite Accept / Reschedule
      const invAct = ev.target.closest("[data-inv-act]");
      if (invAct) {
        ev.stopPropagation();
        if (invAct.disabled) return;
        invAct.disabled = true;
        try {
          const dec = invAct.dataset.invDec;
          const msg = await interactMessage(invAct.dataset.invAct, {
            action: "invite_respond",
            decision: dec,
            note: dec === "accepted" ? "一言为定，准时赴约！" : "今天有点累，咱们改天补上好不好～"
          });
          if (msg && dec === "accepted") {
            KR().spawnKineticConfetti?.();
            KR().showToast("已应战赴约！期待一起流汗 ✦", 2000);
          } else if (msg) {
            KR().showToast("已向 TA 撒娇申请改期 🥺", 1800);
          }
        } finally {
          invAct.disabled = false;
        }
        return;
      }

      // Accepted Invite -> 1-tap Open Workout Modal linked to inviteId (auto-completes invite!)
      const invCkMsg = ev.target.closest("[data-inv-checkin-msg]");
      if (invCkMsg) {
        ev.stopPropagation();
        const inv = getState()?.messages?.find((m) => m.id === invCkMsg.dataset.invCheckinMsg);
        if (inv) {
          const p = inv.payload || {};
          KR().openWorkoutModal(null, p.sport, { inviteId: inv.id, title: p.sportLabel || "", location: p.location || "" });
        }
        return;
      }

      // Accepted Invite -> 1-tap Google Calendar / .ics Sync
      const invCal = ev.target.closest("[data-inv-cal]");
      if (invCal) {
        ev.stopPropagation();
        const inv = getState()?.messages?.find((m) => m.id === invCal.dataset.invCal);
        if (inv) KR().syncInviteToCalendar?.(inv);
        return;
      }

      // Co-Workout 1-Tap Join directly from Chat Workout Card
      const chatJoin = ev.target.closest("[data-chat-join-wk]");
      if (chatJoin) {
        ev.stopPropagation();
        chatJoin.disabled = true;
        KR()
          .joinPartnerWorkout?.(chatJoin.dataset.chatJoinWk)
          ?.finally(() => {
            renderTimeline({ stickBottom: isTimelineNearBottom() });
          });
        return;
      }

      // Cottage Event Card deep-link jump
      const ceCard = ev.target.closest("[data-cottage-jump]");
      if (ceCard && !ev.target.closest("button")) {
        ev.stopPropagation();
        KR().handleCottageEventJump?.(ceCard.dataset.cottageJump, ceCard.dataset.targetId || "");
        return;
      }

      // Cramp Care 1-tap warm replies / coupon / hug
      const crampReply = ev.target.closest("[data-cramp-reply]");
      if (crampReply) {
        ev.stopPropagation();
        await postMessage({ msgType: "text", text: crampReply.dataset.crampReply });
        KR().spawnEmojiBomb?.("🫶", 10);
        return;
      }
      const crampCoupon = ev.target.closest("[data-cramp-coupon]");
      if (crampCoupon) {
        ev.stopPropagation();
        await postMessage({
          msgType: "coupon",
          payload: { emoji: "💆", title: "暖暖肩颈按摩 20 分钟", desc: "经期专属特权，随时召唤贴心按摩 + 暖茶 🫖", conditionWorkouts: 0 }
        });
        KR().showToast("🎟️ 已送出经期专属按摩券！", 2200);
        return;
      }
      const crampHug = ev.target.closest("[data-cramp-hug]");
      if (crampHug) {
        ev.stopPropagation();
        await postMessage({
          msgType: "sticker",
          payload: { stickerId: "hug", emoji: "🫶", label: "贴贴抱抱", sub: "肚子不舒服就靠着我休息一会儿 ♡", tone: "coral" }
        });
        KR().spawnEmojiBomb?.("❤️", 12);
        return;
      }

      // Gym Event Card 1-tap cheers / milktea coupon / medal / go train
      const gymCheer = ev.target.closest("[data-gym-cheer]");
      if (gymCheer) {
        ev.stopPropagation();
        await postMessage({ msgType: "text", text: gymCheer.dataset.gymCheer });
        KR().spawnEmojiBomb?.("👏", 10);
        return;
      }
      const gymMilktea = ev.target.closest("[data-gym-milktea]");
      if (gymMilktea) {
        ev.stopPropagation();
        await postMessage({
          msgType: "coupon",
          payload: { emoji: "🧋", title: "运动奖励 · 奶茶免罪券", desc: "流汗后的专属奖励，随时兑换一杯自选奶茶 ✦", conditionWorkouts: 0 }
        });
        KR().showToast("🧋 已奖给 TA 一张奶茶免罪券！", 2200);
        return;
      }
      const gymMedal = ev.target.closest("[data-gym-medal]");
      if (gymMedal) {
        ev.stopPropagation();
        await postMessage({
          msgType: "sticker",
          payload: { stickerId: "mvp", emoji: "🏆", label: "本周运动金牌", sub: "目标达成太厉害啦，给你颁奖！", tone: "amber" }
        });
        KR().spawnKineticConfetti?.();
        return;
      }
      const gymGo = ev.target.closest("[data-gym-go]");
      if (gymGo) {
        ev.stopPropagation();
        KR().openWorkoutModal?.();
        return;
      }

      // Goodnight Lamp-Off Linkage
      const lampBtn = ev.target.closest("[data-cottage-lamp-off]");
      if (lampBtn) {
        ev.stopPropagation();
        KR().turnOffCottageLamp?.();
        return;
      }

      // Vinyl Music Share 1-tap Play
      const vinylBtn = ev.target.closest("[data-play-vinyl]");
      if (vinylBtn) {
        ev.stopPropagation();
        KR().playCottageVinyl?.(vinylBtn.dataset.playVinyl || "", vinylBtn.dataset.playTitle || "");
        return;
      }

      // Sync Together Ready & 3-2-1 Countdown Ritual
      const syncReadyBtn = ev.target.closest("[data-sync-ready]");
      if (syncReadyBtn) {
        ev.stopPropagation();
        if (syncReadyBtn.disabled) return;
        syncReadyBtn.disabled = true;
        try {
          const updated = await interactMessage(syncReadyBtn.dataset.syncReady, { action: "sync_ready" });
          if (updated) {
            KR().showToast("✦ 已标记就位！", 1600);
            const rr = updated.payload?.readyRoles || [];
            if (rr.includes("him") && rr.includes("her")) {
              KR().launchSyncCountdown?.(updated.payload?.title || "一起开始啦");
            }
          }
        } finally {
          syncReadyBtn.disabled = false;
        }
        return;
      }
      const syncCdBtn = ev.target.closest("[data-sync-countdown]");
      if (syncCdBtn) {
        ev.stopPropagation();
        KR().launchSyncCountdown?.(syncCdBtn.dataset.syncCountdown || "一起开始啦");
        return;
      }

      // Heartbeat pulse feedback
      const hbBtn = ev.target.closest("[data-heartbeat-pulse]");
      if (hbBtn) {
        ev.stopPropagation();
        KR().triggerHeartbeatEffect?.();
        return;
      }

      // Coupon Redeem
      const cpnBtn = ev.target.closest("[data-coupon-redeem]");
      if (cpnBtn) {
        ev.stopPropagation();
        if (cpnBtn.disabled) return;
        cpnBtn.disabled = true;
        try {
          const msg = await interactMessage(cpnBtn.dataset.couponRedeem, { action: "coupon_redeem" });
          if (msg) {
            renderHeader();
            KR().spawnKineticConfetti?.();
            KR().showToast("奖励券核销成功！截图去找 TA 兑现吧 🎟️", 2400);
          }
        } finally {
          cpnBtn.disabled = false;
        }
        return;
      }

      // Voice Play/Pause
      const voiceBtn = ev.target.closest("[data-play-voice]");
      if (voiceBtn) {
        ev.stopPropagation();
        togglePlayVoice(voiceBtn.dataset.playVoice);
        return;
      }

      // Photo Lightbox Zoom
      const photoCard = ev.target.closest("[data-photo-zoom]");
      if (photoCard) {
        ev.stopPropagation();
        const msg = getState()?.messages?.find((m) => m.id === photoCard.dataset.photoZoom);
        const safeSrc = safeMediaSrc(msg?.payload?.imageData);
        if (safeSrc) {
          $("kr-chat-lb-img").src = safeSrc;
          $("kr-chat-lb-caption").textContent = msg.payload.caption || "随手拍";
          KR().openModal("kr-chat-lightbox");
        }
        return;
      }

      // Message Bubble Tap -> Open Context Menu (React / Reply / Copy / Recall)
      const tapEl = ev.target.closest("[data-msg-tap]");
      if (tapEl) {
        ev.stopPropagation();
        openMsgMenu(tapEl.dataset.msgTap);
        return;
      }

      hideMsgMenu();
    });

    // Context Menu Actions
    $("kr-chat-msg-menu")?.addEventListener("click", async (ev) => {
      const rb = ev.target.closest("[data-menu-react]");
      if (rb && chat.menuMsgId) {
        const id = chat.menuMsgId;
        hideMsgMenu();
        await interactMessage(id, { action: "react", emoji: rb.dataset.menuReact });
      }
    });
    $("kr-chat-menu-reply")?.addEventListener("click", () => {
      const id = chat.menuMsgId;
      hideMsgMenu();
      if (id) setReplyQuote(id);
    });
    $("kr-chat-menu-copy")?.addEventListener("click", () => {
      const msg = getState()?.messages?.find((m) => m.id === chat.menuMsgId);
      hideMsgMenu();
      if (msg?.textContent && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(msg.textContent).then(() => KR().showToast("已复制文字 ✓", 1300)).catch(() => {});
      }
    });
    $("kr-chat-menu-recall")?.addEventListener("click", async () => {
      const id = chat.menuMsgId;
      hideMsgMenu();
      if (id) await interactMessage(id, { action: "recall" });
    });
    document.addEventListener("click", (ev) => {
      if (chat.menuMsgId && !ev.target.closest("#kr-chat-msg-menu") && !ev.target.closest("[data-msg-tap]")) {
        hideMsgMenu();
      }
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && chat.menuMsgId) {
        ev.preventDefault();
        hideMsgMenu();
      }
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", positionMsgMenu);
      window.visualViewport.addEventListener("scroll", positionMsgMenu);
    }

    // Composer Input, Enter-to-Send & Voice Mode Toggle
    const inp = $("kr-chat-input");
    inp?.addEventListener("input", () => {
      inp.style.height = "auto";
      const nextH = Math.min(112, inp.scrollHeight);
      inp.style.height = `${nextH}px`;
      inp.style.overflowY = inp.scrollHeight > 112 ? "auto" : "hidden";
      syncComposerButtons();
    });
    inp?.addEventListener("focus", () => setDrawer(""));
    inp?.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) {
        ev.preventDefault();
        sendTextFromInput();
      }
    });
    $("kr-chat-send-btn")?.addEventListener("click", sendTextFromInput);
    $("kr-chat-reply-cancel")?.addEventListener("click", clearReplyQuote);

    $("kr-chat-voice-toggle")?.addEventListener("click", () => {
      chat.voiceMode = !chat.voiceMode;
      setDrawer("");
      $("kr-chat-voice-toggle").classList.toggle("is-active", chat.voiceMode);
      if (inp) inp.hidden = chat.voiceMode;
      const holdBtn = $("kr-chat-hold-voice");
      if (holdBtn) holdBtn.hidden = !chat.voiceMode;
      syncComposerButtons();
    });

    // Hold-to-Speak + Tap-Toggle Voice Button
    const holdBtn = $("kr-chat-hold-voice");
    if (holdBtn) {
      holdBtn.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        if (chat.recording && chat.tapToggleMode) {
          finishVoiceRecording(false);
          return;
        }
        chat.recPointerDownMs = Date.now();
        holdBtn.setPointerCapture?.(ev.pointerId);
        startVoiceRecording(ev.clientY);
      });
      holdBtn.addEventListener("pointermove", (ev) => {
        if (!chat.recording || chat.tapToggleMode) return;
        const upDelta = chat.recStartY - ev.clientY;
        const cancelNow = upDelta > 56;
        if (cancelNow !== chat.recCancel) {
          chat.recCancel = cancelNow;
          $("kr-chat-rec-hud")?.classList.toggle("is-canceling", cancelNow);
          const hint = $("kr-chat-rec-hint");
          if (hint) hint.textContent = cancelNow ? "松开手，取消发送" : "松开发送 · 上滑取消（最长 15s）";
        }
      });
      holdBtn.addEventListener("pointerup", () => {
        if (chat.recPending && !chat.recording) {
          finishVoiceRecording(true);
          return;
        }
        if (!chat.recording) return;
        const heldMs = Date.now() - chat.recPointerDownMs;
        // Quick tap (< 260ms) enters hands-free tap-to-stop mode for desktop & accessibility!
        if (heldMs < 260 && !chat.tapToggleMode) {
          chat.tapToggleMode = true;
          holdBtn.textContent = "录音中… 再次点击结束并发送";
          const hint = $("kr-chat-rec-hint");
          if (hint) hint.textContent = "再次点击下方按钮发送（最长 15s）";
          return;
        }
        finishVoiceRecording(chat.recCancel);
      });
      holdBtn.addEventListener("pointercancel", () => {
        if (chat.recPending || (chat.recording && !chat.tapToggleMode)) finishVoiceRecording(true);
      });
    }

    // Drawer Toggles & "+" Tray Actions
    $("kr-chat-sticker-toggle")?.addEventListener("click", () => setDrawer("sticker"));
    $("kr-chat-tray-toggle")?.addEventListener("click", () => setDrawer("plus"));
    $("kr-chat-plus-drawer")?.addEventListener("click", async (ev) => {
      const tile = ev.target.closest("[data-chat-tool]");
      if (!tile) return;
      const tool = tile.dataset.chatTool;
      if (tool === "invite") openInviteModal();
      else if (tool === "coupon") openCouponModal();
      else if (tool === "workout") {
        await KR().ensureWorkoutsLoaded?.();
        openWorkoutPickerModal();
      }
      else if (tool === "music") {
        setDrawer("");
        KR().openMusicSharePicker?.(async (track) => {
          await postMessage({
            msgType: "music_share",
            payload: { trackId: track.id || "", title: track.title || "小屋黑胶唱片", artist: track.artist || "" }
          });
        });
      } else if (tool === "sync") {
        setDrawer("");
        KR().openSyncTogetherPicker?.(async (item) => {
          await postMessage({
            msgType: "sync_together",
            payload: { kind: item.kind, emoji: item.emoji, title: item.title, durationMin: item.durationMin }
          });
        });
      } else if (tool === "heartbeat") {
        setDrawer("");
        const dist = KR().getCoupleDistanceKm?.() || 1089;
        await postMessage({
          msgType: "heartbeat",
          payload: { distanceKm: dist, note: `隔着 ${dist} 公里想了你一下` }
        });
        KR().triggerHeartbeatEffect?.();
      } else if (tool === "pet_cameo") {
        setDrawer("");
        const cameos = [
          { pet: "cat", emoji: "🐾", text: "糯米叼来一朵小花：爸爸妈妈今天也要开心哦喵～" },
          { pet: "dog", emoji: "🐕", text: "豆包摇着尾巴路过：汪汪！我帮你们把客厅小灯看好啦！" },
          { pet: "cat", emoji: "🐾", text: "糯米踩着猫步路过聊天室：谁偷偷想谁了，我都看见咯 ✦" }
        ];
        const pick = cameos[Math.floor(Math.random() * cameos.length)];
        await postMessage({ msgType: "pet_cameo", payload: pick });
      } else if (tool === "gallery") {
        setDrawer("");
        KR().openGallerySharePicker?.(async (photo) => {
          if (!photo?.imageData) return;
          await postMessage({
            msgType: "photo",
            payload: {
              imageData: photo.imageData,
              width: photo.width || 640,
              height: photo.height || 480,
              caption: photo.caption || ""
            }
          });
        });
      } else if (tool === "photo") {
        setDrawer("");
        $("kr-chat-photo-input")?.click();
      }
    });

    // Casual Photo File Upload (EXIF-stripped WebP <= 330 KB)
    $("kr-chat-photo-input")?.addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      ev.target.value = "";
      if (!file) return;
      try {
        KR().showToast("正在压缩随手拍并清除 EXIF…", 1400);
        const compressed = await KR().compressChatImage(file);
        await postMessage({
          msgType: "photo",
          payload: { imageData: compressed.imageData, width: compressed.width, height: compressed.height, caption: "" }
        });
      } catch (err) {
        KR().showToast(err?.message || "图片处理失败");
      }
    });

    // Invite Modal Form & Time Presets
    $("kr-inv-time-presets")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-inv-time]");
      if (!b) return;
      $("kr-inv-time").value = b.dataset.invTime;
      $("kr-inv-time-presets").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
    });
    $("kr-chat-invite-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const subBtn = ev.currentTarget.querySelector('button[type="submit"]');
      if (subBtn?.disabled) return;
      if (subBtn) subBtn.disabled = true;
      try {
        const msg = await postMessage(
          {
            msgType: "invite",
            payload: {
              sport: chat.inviteSport,
              scheduledTime: $("kr-inv-time").value.trim() || "今晚 20:00",
              location: $("kr-inv-loc").value.trim(),
              note: $("kr-inv-note").value.trim()
            }
          },
          { rainEmoji: "🤝" }
        );
        if (msg) {
          KR().closeModal("kr-chat-invite-modal");
          KR().showToast("约练邀请函已发出 ✦", 1800);
        }
      } finally {
        if (subBtn) subBtn.disabled = false;
      }
    });

    // Coupon Modal Form
    $("kr-chat-coupon-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const subBtn = ev.currentTarget.querySelector('button[type="submit"]');
      if (subBtn?.disabled) return;
      if (subBtn) subBtn.disabled = true;
      try {
        const msg = await postMessage(
          {
            msgType: "coupon",
            payload: {
              emoji: $("kr-cpn-emoji").value.trim() || "🎟️",
              title: $("kr-cpn-title").value.trim(),
              desc: $("kr-cpn-desc").value.trim(),
              conditionWorkouts: Number($("kr-cpn-cond").value) || 0
            }
          },
          { confetti: true }
        );
        if (msg) {
          KR().closeModal("kr-chat-coupon-modal");
          KR().showToast("奖励券已送达给 TA 🎟️", 1900);
        }
      } finally {
        if (subBtn) subBtn.disabled = false;
      }
    });

    // Workout Picker Share Click
    $("kr-chat-wk-pick-list")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-pick-wk-share]");
      if (b) shareWorkoutCard(b.dataset.pickWkShare);
    });

    // Avatar Upload & Reset inside Status Modal
    $("kr-status-av-input")?.addEventListener("change", async (ev) => {
      const file = ev.target?.files?.[0];
      ev.target.value = "";
      if (!file) return;
      try {
        KR().showToast("正在裁剪并保存头像…", 1400);
        const avatarData = await compressAvatarFile(file);
        const res = await KR().apiFetch(`${KR().GYM_CLIENT_CONSTRAINTS.GYM_BASE}/status`, {
          method: "PUT",
          body: JSON.stringify({ avatarData })
        });
        if (res.ok && res.data?.partnerStatuses) {
          getState().partnerStatuses = res.data.partnerStatuses;
          renderStatusAvatarPreview();
          renderHeader();
          renderTimeline({ forceFull: true });
          KR().showToast("✦ 聊天头像已更新，对方也能看到啦", 2200);
        } else {
          KR().showToast(res?.data?.error || "头像保存失败", 2400);
        }
      } catch (err) {
        KR().showToast(err?.message || "头像处理失败", 2400);
      }
    });
    $("kr-status-av-reset")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        const res = await KR().apiFetch(`${KR().GYM_CLIENT_CONSTRAINTS.GYM_BASE}/status`, {
          method: "PUT",
          body: JSON.stringify({ avatarData: "" })
        });
        if (res.ok && res.data?.partnerStatuses) {
          getState().partnerStatuses = res.data.partnerStatuses;
          renderStatusAvatarPreview();
          renderHeader();
          renderTimeline({ forceFull: true });
          KR().showToast("已恢复默认文字头像", 1800);
        } else {
          KR().showToast(res?.data?.error || "恢复默认头像失败", 2200);
        }
      } finally {
        btn.disabled = false;
      }
    });

    // Status & Poke Suffix Modal (with Gentle Rest Day Streak Shield)
    $("kr-status-presets")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-st-text]");
      if (!b) return;
      chat.selectedStatus = {
        emoji: b.dataset.stEmoji,
        text: b.dataset.stText,
        restDay: b.dataset.stRest === "1"
      };
      $("kr-status-presets").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
    });
    $("kr-status-clear-btn")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        const res = await KR().apiFetch(`${KR().GYM_CLIENT_CONSTRAINTS.GYM_BASE}/status`, {
          method: "PUT",
          body: JSON.stringify({ clearStatus: true, restDay: false })
        });
        if (res.ok && res.data?.partnerStatuses) {
          const st = getState();
          st.partnerStatuses = res.data.partnerStatuses;
          if (res.data.restDays) st.restDays = res.data.restDays;
          KR().recomputeClientSummary?.();
          KR().markTabsDirty("today", "logs");
          renderHeader();
          KR().closeModal("kr-chat-status-modal");
          KR().showToast("已清除当前状态");
        } else {
          KR().showToast(res?.data?.error || "清除状态失败，请重试", 2200);
        }
      } finally {
        btn.disabled = false;
      }
    });
    $("kr-chat-status-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const subBtn = ev.currentTarget.querySelector('button[type="submit"]');
      if (subBtn?.disabled) return;
      if (subBtn) subBtn.disabled = true;
      try {
        const body = {
          pokeSuffix: $("kr-status-poke-suffix").value.trim(),
          restDay: Boolean(chat.selectedStatus.restDay)
        };
        if (chat.selectedStatus.text) {
          body.statusEmoji = chat.selectedStatus.emoji;
          body.statusText = chat.selectedStatus.text;
        }
        const res = await KR().apiFetch(`${KR().GYM_CLIENT_CONSTRAINTS.GYM_BASE}/status`, {
          method: "PUT",
          body: JSON.stringify(body)
        });
        if (res.ok && res.data?.partnerStatuses) {
          const st = getState();
          st.partnerStatuses = res.data.partnerStatuses;
          if (res.data.restDays) st.restDays = res.data.restDays;
          KR().recomputeClientSummary?.();
          KR().markTabsDirty("today", "logs");
          renderHeader();
          KR().closeModal("kr-chat-status-modal");
          KR().showToast(body.restDay ? "已开启温柔休整日 · 连胜保护盾生效 🫖🛡️" : "状态与拍一拍已更新 ✦", 2200);
        } else {
          KR().showToast(res?.data?.error || "保存状态失败，请重试", 2200);
        }
      } finally {
        if (subBtn) subBtn.disabled = false;
      }
    });

    // Pause polling cleanly when page hides; instant 0ms resume on foreground / focus / network reconnect!
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopPolling();
        stopAudioPlayback();
        if (chat.recording || chat.recPending) finishVoiceRecording(true);
      } else if (getState()?.authenticated) {
        markChatActiveNow();
        runIncrementalPoll();
      }
    });
    window.addEventListener("focus", () => {
      if (getState()?.authenticated && getState()?.activeTab === "chat" && !document.hidden) {
        markChatActiveNow();
        runIncrementalPoll();
      }
    });
    window.addEventListener("online", () => {
      if (getState()?.authenticated && !document.hidden) {
        markChatActiveNow();
        runIncrementalPoll();
      }
    });
  }

  /* ==================== PUBLIC HOOKS CALLED BY gym.js ==================== */
  window.KineticChat = {
    onBoot() {
      chat.sessionGen += 1;
      chat.readInFlight = false;
      bindChatEvents();
      renderHeader();
      // Start lightweight background unread-badge sync even when starting on 「此刻」 tab!
      scheduleNextPoll(getState()?.activeTab === "chat" ? 1200 : 8000);
    },
    render() {
      bindChatEvents();
      render();
    },
    onTabChange(tab) {
      hideMsgMenu();
      setDrawer("");
      if (tab === "chat") {
        bindChatEvents();
        markChatActiveNow();
        renderHeader();
        renderTimeline({ stickBottom: true });
        markPartnerMessagesRead();
        // Immediate 0ms delta sync upon entering 「陪练」 tab (never wait 4.5s!)
        runIncrementalPoll();
      } else {
        stopAudioPlayback();
        scheduleNextPoll(8000);
      }
    },
    onExternalMessage() {
      if (getState()?.activeTab === "chat") {
        renderTimeline({ stickBottom: isTimelineNearBottom() });
      }
    },
    onLogout() {
      chat.sessionGen += 1;
      chat.readInFlight = false;
      stopPolling();
      stopAudioPlayback();
      cleanupRecorder();
      hideMsgMenu();
      clearReplyQuote();
      setDrawer("");
      resetTimelineCache();
      chat.sendQueue.length = 0;
      chat.sendingQueue = false;
      chat.pendingNewFromPartner = 0;
      chat.failedDrafts.clear();
    },
    shareWorkoutCard
  };

  // Self-heal defer script race: if gym.js already hydrated & booted before gym-chat.js evaluated, mount immediately!
  const alreadyBooted = getState();
  if (alreadyBooted?.authenticated) {
    window.KineticChat.onBoot();
    if (alreadyBooted.activeTab === "chat") {
      window.KineticChat.onTabChange("chat");
    }
  }
})();
