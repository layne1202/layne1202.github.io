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

  const REACTION_EMOJIS = ["🔥", "❤️", "👏", "😂", "💪", "🏆"];

  const STICKERS = [
    { id: "rush", emoji: "🔥", label: "冲鸭流汗", sub: "今天也要燃起来", tone: "amber", rain: "🔥" },
    { id: "pat", emoji: "👏", label: "摸头夸夸", sub: "你也太自律啦", tone: "mint", rain: "👏" },
    { id: "mvp", emoji: "🏆", label: "今日 MVP", sub: "给你颁一枚金牌", tone: "amber", rain: "🏆" },
    { id: "hug", emoji: "🫶", label: "贴贴充能", sub: "运动完抱一个", tone: "coral", rain: "❤️" },
    { id: "badminton", emoji: "🏸", label: "球馆等你", sub: "来场双打切磋", tone: "blue", rain: "🏸" },
    { id: "incline", emoji: "⛰️", label: "爬坡王者", sub: "12% 坡度拿捏", tone: "amber", rain: "🔥" },
    { id: "posture", emoji: "🧘‍♀️", label: "体态挺拔", sub: "肩颈舒展超轻松", tone: "mint", rain: "✨" },
    { id: "swim", emoji: "🏊", label: "泳池飞鱼", sub: "水里划出漂亮浪花", tone: "blue", rain: "💧" },
    { id: "nudge", emoji: "⚡", label: "别躺啦快动", sub: "起来活动十分钟", tone: "coral", rain: "⚡" },
    { id: "milktea", emoji: "🧋", label: "奶茶免罪", sub: "流完汗奖励一杯", tone: "amber", rain: "🎉" },
    { id: "full", emoji: "🔋", label: "能量满格", sub: "状态在线直接冲", tone: "mint", rain: "💪" },
    { id: "night", emoji: "🌙", label: "晚安拉伸", sub: "放松肌肉好梦", tone: "blue", rain: "✨" }
  ];

  const COUPON_PRESETS = [
    { emoji: "🧋", title: "奶茶免罪券", desc: "挥汗后凭此券无罪享受一杯自选饮品 ✦", cond: 0 },
    { emoji: "💆", title: "肩颈按摩 20 分钟", desc: "专属理疗师随时上岗，认真按到放松 ✨", cond: 2 },
    { emoji: "🍲", title: "想吃啥我买单", desc: "本周目标达成，大餐由你全权钦点！", cond: 3 },
    { emoji: "🎬", title: "周末选片特权", desc: "窝在沙发看你选的电影，全程零吐槽 ✦", cond: 0 },
    { emoji: "🍽️", title: "免洗碗金牌一次", desc: "今天厨房我全包，你只管歇着～", cond: 1 }
  ];

  const STATUS_PRESETS = [
    { emoji: "🔥", text: "正在流汗", restDay: false },
    { emoji: "🫧", text: "刚洗完澡", restDay: false },
    { emoji: "🛋️", text: "葛优躺求督促", restDay: false },
    { emoji: "🏸", text: "球馆等你", restDay: false },
    { emoji: "⛰️", text: "爬坡刷脂中", restDay: false },
    { emoji: "🔋", text: "能量满格", restDay: false },
    { emoji: "🫖", text: "温柔休整日", restDay: true, sub: "护连胜" }
  ];

  const RAIN_RULES = [
    { re: /(加油|冲鸭|冲呀|燃起来|🔥)/, emoji: "🔥" },
    { re: /(太棒|厉害|夸夸|棒棒|👏)/, emoji: "👏" },
    { re: /(贴贴|爱你|抱抱|么么|❤️|🫶)/, emoji: "❤️" },
    { re: /(祝贺|恭喜|打卡成功|达标|🎉|🏆)/, emoji: "🎉" }
  ];

  const chat = {
    initialized: false,
    replyToId: "",
    activeDrawer: "", // "" | "sticker" | "plus"
    voiceMode: false,
    menuMsgId: "",
    inviteSport: "badminton",
    walletTab: "received",
    selectedStatus: { emoji: "", text: "", restDay: false },

    // Adaptive polling state
    pollTimer: 0,
    pollDelayMs: 4500,
    polling: false,

    // Audio playback state
    playingMsgId: "",
    audioEl: null,

    // Voice recorder state
    recording: false,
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

  /* ==================== MESSAGE MERGE & SYNC ==================== */
  function upsertMessages(incomingList) {
    const st = getState();
    if (!st || !Array.isArray(incomingList) || !incomingList.length) return false;
    const map = new Map(st.messages.map((m) => [m.id, m]));
    let changed = false;
    for (const m of incomingList) {
      const prev = map.get(m.id);
      if (!prev || prev.updatedAt !== m.updatedAt || prev.readAt !== m.readAt || prev.recalled !== m.recalled) {
        map.set(m.id, m);
        changed = true;
      }
    }
    if (changed) {
      st.messages = [...map.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      // Keep wallet coupons & active invites synced locally even between polls
      const cMap = new Map((st.coupons || []).map((c) => [c.id, c]));
      const iMap = new Map((st.activeInvites || []).map((i) => [i.id, i]));
      for (const m of incomingList) {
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
    return changed;
  }

  function isTimelineNearBottom() {
    const tl = $("kr-chat-timeline");
    if (!tl) return true;
    return tl.scrollHeight - tl.scrollTop - tl.clientHeight < 96;
  }

  function scrollToBottom(smooth = false) {
    const tl = $("kr-chat-timeline");
    if (!tl) return;
    tl.scrollTo({ top: tl.scrollHeight, behavior: smooth ? "smooth" : "instant" });
    const btn = $("kr-chat-scroll-bottom");
    if (btn) btn.hidden = true;
  }

  async function markPartnerMessagesRead() {
    const st = getState();
    if (!st || !st.authenticated || st.activeTab !== "chat" || document.hidden) return;
    const partner = KR().partnerRole();
    const hasUnread = st.unreadChatCount > 0 || st.messages.some((m) => m.fromRole === partner && !m.readAt && !m.recalled);
    if (!hasUnread) return;
    st.unreadChatCount = 0;
    KR().renderNavBadges();
    const res = await KR().apiFetch(`${KR().GYM_CLIENT_CONSTRAINTS.GYM_BASE}/messages/read`, { method: "POST" });
    if (res.ok && res.data?.readAt) {
      for (const m of st.messages) {
        if (m.fromRole === partner && !m.readAt) m.readAt = res.data.readAt;
      }
      KR().markTabsDirty("today");
    }
  }

  /* ==================== ADAPTIVE ZERO-BATTERY POLLING ==================== */
  function stopPolling() {
    if (chat.pollTimer) {
      clearTimeout(chat.pollTimer);
      chat.pollTimer = 0;
    }
  }

  function scheduleNextPoll(delayMs) {
    stopPolling();
    const st = getState();
    if (!st || !st.authenticated || st.activeTab !== "chat" || document.hidden) return;
    chat.pollTimer = setTimeout(runIncrementalPoll, delayMs);
  }

  async function runIncrementalPoll() {
    const st = getState();
    if (!st || !st.authenticated || st.activeTab !== "chat" || document.hidden || chat.polling) return;
    chat.polling = true;
    try {
      const after = st.lastChatSyncAt ? `?after=${encodeURIComponent(st.lastChatSyncAt)}` : "";
      const res = await KR().apiFetch(`${KR().GYM_CLIENT_CONSTRAINTS.GYM_BASE}/messages${after}`);
      if (res.ok && res.data) {
        const wasNearBottom = isTimelineNearBottom();
        if (res.data.serverTime) st.lastChatSyncAt = res.data.serverTime;
        if (res.data.partnerStatuses) st.partnerStatuses = res.data.partnerStatuses;
        if (Array.isArray(res.data.coupons)) st.coupons = res.data.coupons;
        if (Array.isArray(res.data.activeInvites)) st.activeInvites = res.data.activeInvites;
        const hadChanges = upsertMessages(res.data.messages || []);
        st.unreadChatCount = Number(res.data.unreadChatCount || 0);
        KR().renderNavBadges();
        renderHeader();
        if (hadChanges) {
          chat.pollDelayMs = 4500;
          renderTimeline({ stickBottom: wasNearBottom });
          KR().markTabsDirty("today");
          if (st.unreadChatCount > 0) markPartnerMessagesRead();
        } else {
          chat.pollDelayMs = Math.min(12000, Math.round(chat.pollDelayMs * 1.35));
        }
      }
    } catch {
      chat.pollDelayMs = 12000;
    } finally {
      chat.polling = false;
      scheduleNextPoll(chat.pollDelayMs);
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
    }
    const initEl = $("kr-chat-partner-initial");
    if (initEl) initEl.textContent = getInitial(otherName);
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
      const partnerWeek = st.summary?.[other];
      hintEl.textContent = partnerWeek
        ? `本周 ${partnerWeek.weekWorkouts} 练 · ${partnerWeek.weekMinutes}m · 双击头像拍一拍`
        : "双击头像拍一拍 TA";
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
      return `
        <div class="kr-chat-photo-card" data-photo-zoom="${escapeHtml(msg.id)}">
          <img src="${p.imageData || ""}" alt="${escapeHtml(p.caption || "随手拍")}" loading="lazy" decoding="async">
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

    // Default text bubble (keep zero stray whitespace inside .kr-bubble-text)
    return `<div class="kr-bubble" data-msg-tap="${escapeHtml(msg.id)}">${quoteHtml}<div class="kr-bubble-text">${escapeHtml(msg.textContent)}</div></div>`;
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
      tl.innerHTML = `
        <div class="kr-chat-empty">
          <div class="kr-chat-empty-ico">🏸✨</div>
          <strong>欢迎来到「陪练」</strong>
          <p>在这里约打羽毛球、晒出汗战报、发奶茶奖励券、拍一拍督促彼此，把自律过成甜甜的日常。</p>
          <div class="kr-chat-empty-chips">
            <button type="button" class="kr-chip-btn" data-empty-act="poke">👋 拍一拍 ${escapeHtml(otherName)}</button>
            <button type="button" class="kr-chip-btn" data-empty-act="invite">🤝 发起约练</button>
            <button type="button" class="kr-chip-btn" data-empty-act="coupon">🎟️ 发奖励券</button>
          </div>
        </div>`;
      return;
    }

    // Find latest sent message by me for clean WeChat-style read receipt
    let latestMyMsgId = "";
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].fromRole === me && !list[i].recalled && list[i].msgType !== "poke") {
        latestMyMsgId = list[i].id;
        break;
      }
    }

    let lastDividerMs = 0;
    const chunks = [];
    for (const msg of list) {
      const ts = Date.parse(msg.createdAt) || 0;
      if (!lastDividerMs || ts - lastDividerMs > 5 * 60 * 1000) {
        chunks.push(`<div class="kr-chat-time-divider">${escapeHtml(formatMsgClock(msg.createdAt))}</div>`);
        lastDividerMs = ts;
      }

      if (msg.recalled) {
        const who = msg.fromRole === me ? "你" : KR().roleName(msg.fromRole);
        chunks.push(`<div class="kr-chat-system-pill">${escapeHtml(who)}撤回了一条消息</div>`);
        continue;
      }

      if (msg.msgType === "poke") {
        chunks.push(`<div class="kr-chat-system-pill is-poke">👋 ${escapeHtml(msg.textContent)}</div>`);
        continue;
      }

      const isMine = msg.fromRole === me;
      const senderName = KR().roleName(msg.fromRole);
      const reactionsHtml = renderReactionsHtml(msg);
      const showRead = isMine && msg.id === latestMyMsgId && Boolean(msg.readAt);
      chunks.push(`
        <div class="kr-msg-row${isMine ? " is-me" : ""} is-${msg.fromRole}" data-msg-id="${escapeHtml(msg.id)}">
          <button type="button" class="kr-msg-av is-${msg.fromRole}" data-msg-avatar="${msg.fromRole}" title="${isMine ? escapeHtml(senderName) : `双击拍一拍 ${escapeHtml(senderName)}`}">${escapeHtml(getInitial(senderName))}</button>
          <div class="kr-msg-col">
            ${renderMessageBodyHtml(msg)}
            <div class="kr-msg-meta-row">
              ${reactionsHtml}
              ${showRead ? `<span class="kr-msg-read">${escapeHtml(otherName)} 已看见 ✦</span>` : ""}
              <span class="kr-msg-time-tiny">${escapeHtml(formatShortClock(msg.createdAt))}</span>
            </div>
          </div>
        </div>`);
    }

    tl.innerHTML = chunks.join("");
    if (opts.stickBottom !== false) {
      requestAnimationFrame(() => scrollToBottom(Boolean(opts.smooth)));
    }
  }

  function render() {
    renderHeader();
    renderTimeline({ stickBottom: true });
    markPartnerMessagesRead();
  }

  /* ==================== SEND & INTERACTION ACTIONS ==================== */
  async function postMessage(body, opts = {}) {
    const res = await KR().apiFetch(`${KR().GYM_CLIENT_CONSTRAINTS.GYM_BASE}/messages`, {
      method: "POST",
      body: JSON.stringify(body)
    });
    if (!res.ok || !res.data?.message) {
      KR().showToast(res.data?.error || "发送失败，请重试");
      return null;
    }
    const msg = res.data.message;
    const st = getState();
    if (res.data.serverTime) st.lastChatSyncAt = res.data.serverTime;
    upsertMessages([msg]);
    chat.pollDelayMs = 4500;
    KR().markTabsDirty("today");
    if (st.activeTab === "chat") {
      renderTimeline({ stickBottom: true, smooth: true });
      scheduleNextPoll(chat.pollDelayMs);
    }
    if (opts.confetti) KR().spawnKineticConfetti?.();
    if (opts.rainEmoji) maybeTriggerRain("", opts.rainEmoji);
    else if (msg.msgType === "text") maybeTriggerRain(msg.textContent);
    return msg;
  }

  async function interactMessage(msgId, payload) {
    const res = await KR().apiFetch(
      `${KR().GYM_CLIENT_CONSTRAINTS.GYM_BASE}/messages/${encodeURIComponent(msgId)}/interact`,
      { method: "POST", body: JSON.stringify(payload) }
    );
    if (!res.ok || !res.data?.message) {
      KR().showToast(res.data?.error || "操作失败");
      return null;
    }
    const st = getState();
    if (res.data.serverTime) st.lastChatSyncAt = res.data.serverTime;
    upsertMessages([res.data.message]);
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
    chat.activeDrawer = chat.activeDrawer === name ? "" : name;
    const stDr = $("kr-chat-sticker-drawer");
    const plDr = $("kr-chat-plus-drawer");
    if (stDr) stDr.hidden = chat.activeDrawer !== "sticker";
    if (plDr) plDr.hidden = chat.activeDrawer !== "plus";
    $("kr-chat-sticker-toggle")?.classList.toggle("is-active", chat.activeDrawer === "sticker");
    $("kr-chat-tray-toggle")?.classList.toggle("is-active", chat.activeDrawer === "plus");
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
  function hideMsgMenu() {
    chat.menuMsgId = "";
    const m = $("kr-chat-msg-menu");
    if (m) m.hidden = true;
  }

  function openMsgMenu(msgId) {
    const st = getState();
    const msg = st?.messages?.find((x) => x.id === msgId);
    if (!msg || msg.recalled) return;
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
    if (menu) menu.hidden = false;
  }

  /* ==================== VOICE NOTE RECORDER & PLAYBACK ==================== */
  function stopAudioPlayback() {
    if (chat.audioEl) {
      try {
        chat.audioEl.pause();
        chat.audioEl.currentTime = 0;
      } catch {}
      chat.audioEl = null;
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
    audio.onended = stopAudioPlayback;
    audio.onerror = () => {
      stopAudioPlayback();
      KR().showToast("当前浏览器暂不支持播放该语音格式");
    };
    audio.play().catch(() => {
      stopAudioPlayback();
      KR().showToast("点击允许播放语音");
    });
  }

  function cleanupRecorder() {
    if (chat.recTimer) {
      clearInterval(chat.recTimer);
      chat.recTimer = 0;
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
    if (chat.recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      KR().showToast("当前浏览器不支持录音，请使用新版 Safari / Chrome（HTTPS）", 2600);
      return;
    }
    stopAudioPlayback();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeCandidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 }) : new MediaRecorder(stream);

      chat.recStream = stream;
      chat.recorder = recorder;
      chat.recChunks = [];
      chat.recBars = [];
      chat.recCancel = false;
      chat.recStartY = clientY;
      chat.recStartMs = Date.now();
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

  function openStatusModal() {
    const st = getState();
    const mySt = st?.partnerStatuses?.[KR().myRole()] || {};
    chat.selectedStatus = { emoji: mySt.statusEmoji || "", text: mySt.statusText || "", restDay: Boolean(mySt.isRestToday) };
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

  /* ==================== EVENT BINDING ==================== */
  function bindChatEvents() {
    if (chat.initialized) return;
    chat.initialized = true;

    // Populate 12 athletic stickers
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
        await postMessage(
          { msgType: "sticker", payload: { stickerId: s.id, emoji: s.emoji, label: s.label, sub: s.sub, tone: s.tone }, replyToId: chat.replyToId },
          { rainEmoji: s.rain }
        );
        clearReplyQuote();
      });
    }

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
    $("kr-chat-quick-poke-btn")?.addEventListener("click", () => triggerPoke());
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
      if (!cpnBtn) return;
      const msg = await interactMessage(cpnBtn.dataset.couponRedeem, { action: "coupon_redeem" });
      if (msg) {
        renderHeader();
        renderWalletModal();
        KR().spawnKineticConfetti?.();
        KR().showToast("奖励券核销成功！截图去找 TA 兑现吧 🎟️", 2400);
      }
    });

    // Timeline Scroll & Delegated Interactions
    const tl = $("kr-chat-timeline");
    tl?.addEventListener("scroll", () => {
      const btn = $("kr-chat-scroll-bottom");
      if (btn) btn.hidden = isTimelineNearBottom();
    });
    $("kr-chat-scroll-bottom")?.addEventListener("click", () => scrollToBottom(true));

    tl?.addEventListener("click", async (ev) => {
      // Empty state quick triggers
      const emptyBtn = ev.target.closest("[data-empty-act]");
      if (emptyBtn) {
        const act = emptyBtn.dataset.emptyAct;
        if (act === "poke") triggerPoke();
        else if (act === "invite") openInviteModal();
        else if (act === "coupon") openCouponModal();
        return;
      }

      // Partner avatar double-tap inside timeline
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
            renderTimeline({ stickBottom: true, smooth: true });
          });
        return;
      }

      // Coupon Redeem
      const cpnBtn = ev.target.closest("[data-coupon-redeem]");
      if (cpnBtn) {
        ev.stopPropagation();
        const msg = await interactMessage(cpnBtn.dataset.couponRedeem, { action: "coupon_redeem" });
        if (msg) {
          renderHeader();
          KR().spawnKineticConfetti?.();
          KR().showToast("奖励券核销成功！截图去找 TA 兑现吧 🎟️", 2400);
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
        if (msg?.payload?.imageData) {
          $("kr-chat-lb-img").src = msg.payload.imageData;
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
        if (chat.recording && !chat.tapToggleMode) finishVoiceRecording(true);
      });
    }

    // Drawer Toggles & "+" Tray Actions
    $("kr-chat-sticker-toggle")?.addEventListener("click", () => setDrawer("sticker"));
    $("kr-chat-tray-toggle")?.addEventListener("click", () => setDrawer("plus"));
    $("kr-chat-plus-drawer")?.addEventListener("click", (ev) => {
      const tile = ev.target.closest("[data-chat-tool]");
      if (!tile) return;
      const tool = tile.dataset.chatTool;
      if (tool === "invite") openInviteModal();
      else if (tool === "coupon") openCouponModal();
      else if (tool === "workout") openWorkoutPickerModal();
      else if (tool === "photo") {
        setDrawer("");
        $("kr-chat-photo-input")?.click();
      } else if (tool === "poke") {
        setDrawer("");
        triggerPoke();
      } else if (tool === "postcard") {
        setDrawer("");
        KR().openPostcardModal?.();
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
    });

    // Coupon Modal Form
    $("kr-chat-coupon-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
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
    });

    // Workout Picker Share Click
    $("kr-chat-wk-pick-list")?.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-pick-wk-share]");
      if (b) shareWorkoutCard(b.dataset.pickWkShare);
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
    $("kr-status-clear-btn")?.addEventListener("click", async () => {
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
      }
    });
    $("kr-chat-status-form")?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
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
      }
    });

    // Pause polling cleanly when page hides; resume on foreground
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopPolling();
        stopAudioPlayback();
      } else if (getState()?.authenticated && getState()?.activeTab === "chat") {
        chat.pollDelayMs = 4500;
        runIncrementalPoll();
      }
    });
  }

  /* ==================== PUBLIC HOOKS CALLED BY gym.js ==================== */
  window.KineticChat = {
    onBoot() {
      bindChatEvents();
      renderHeader();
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
        renderHeader();
        renderTimeline({ stickBottom: true });
        markPartnerMessagesRead();
        chat.pollDelayMs = 4500;
        scheduleNextPoll(chat.pollDelayMs);
      } else {
        stopPolling();
        stopAudioPlayback();
      }
    },
    onExternalMessage() {
      if (getState()?.activeTab === "chat") {
        renderTimeline({ stickBottom: isTimelineNearBottom() });
      }
    },
    onLogout() {
      stopPolling();
      stopAudioPlayback();
      cleanupRecorder();
      hideMsgMenu();
      clearReplyQuote();
      setDrawer("");
    },
    shareWorkoutCard
  };
})();
