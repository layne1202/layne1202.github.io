/**
 * Sanctuary Google Ecosystem Engine — Account Binding · Google Calendar · Google Drive & E-Book Vault
 * Clean modular layer atop window.StudyDiaryBridge, StudyDiary & StudyReader.
 */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const bridge = () => window.StudyDiaryBridge;
  const diaryApi = () => window.StudyDiary;

  const COLLAPSE_PREF_KEY = "study-gcal-strip-collapsed-v1";

  const gState = {
    initialized: false,
    loaded: false,
    configured: false,
    connected: false,
    account: null,
    settings: {
      autoDriveSync: true,
      syncEncryptedDiaries: "skip",
      autoSyncBooks: true,
      calendarWriteFocus: false,
      allowGoogleQuickLogin: true
    },
    callbackUrl: "",
    lastDriveSyncAt: null,
    lastCalendarSyncAt: null,
    currentDate: "",
    dayEvents: [],
    monthDensityCache: new Map(), // "YYYY-MM" -> { countsByDate, totalEvents, busyDays }
    quickAddKind: "custom",
    countdownTimer: null,
    isCollapsed: false,
    agendaSeq: 0,
    monthDensitySeq: 0,
    activeCalMonth: ""
  };

  function clearGoogleDomArtifacts() {
    document.querySelectorAll(".cal-gcal-badge").forEach((el) => el.remove());
    document.querySelectorAll(".gcal-insight-item").forEach((el) => el.remove());
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getApiBase() {
    if (typeof bridge()?.getApiBase === "function") return bridge().getApiBase();
    return (window.SanctuarySSO && window.SanctuarySSO.API_BASE) || "/api/journal";
  }

  function formatSyncTimestamp(iso) {
    if (!iso) return "尚未同步";
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return "已同步";
    const bj = new Date(ms + 8 * 3600 * 1000);
    const mm = String(bj.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(bj.getUTCDate()).padStart(2, "0");
    const hh = String(bj.getUTCHours()).padStart(2, "0");
    const mi = String(bj.getUTCMinutes()).padStart(2, "0");
    return `${mm}-${dd} ${hh}:${mi}`;
  }

  function getTodayStr() {
    if (typeof bridge()?.getTodayStr === "function") return bridge().getTodayStr();
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function addDays(dateStr, delta) {
    const ms = Date.parse(`${dateStr}T00:00:00Z`);
    if (!Number.isFinite(ms)) return getTodayStr();
    return new Date(ms + delta * 86400 * 1000).toISOString().slice(0, 10);
  }

  function loadCollapsePref() {
    try {
      gState.isCollapsed = localStorage.getItem(COLLAPSE_PREF_KEY) === "1";
    } catch {
      gState.isCollapsed = false;
    }
  }

  function saveCollapsePref(val) {
    gState.isCollapsed = Boolean(val);
    try {
      localStorage.setItem(COLLAPSE_PREF_KEY, gState.isCollapsed ? "1" : "0");
    } catch {}
  }

  /* ============================================================================
     1. OAUTH CALLBACK QUERY HANDLER
     ============================================================================ */
  function handleOAuthReturnParams() {
    try {
      const url = new URL(window.location.href);
      const status = url.searchParams.get("google");
      if (!status) return null;

      url.searchParams.delete("google");
      const clean = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, "", clean);
      return status;
    } catch {
      return null;
    }
  }

  let pendingOAuthStatus = handleOAuthReturnParams();

  function consumePendingOAuthToast(isAuthenticated) {
    if (!pendingOAuthStatus) return;
    const status = pendingOAuthStatus;
    pendingOAuthStatus = null;

    if (!isAuthenticated) {
      if (status === "unauthorized") {
        bridge()?.showAuthBanner?.(
          "该 Google 账号与书房主账号不匹配，或尚未在书房内开启 Google 快捷登录，已安全拦截。",
          true
        );
      } else if (status === "state_invalid") {
        bridge()?.showAuthBanner?.("Google 授权校验已过期，请重试登录。", true);
      } else if (status === "cancelled") {
        bridge()?.showAuthBanner?.("已取消 Google 账号授权。", false);
      } else if (status === "token_failed") {
        bridge()?.showAuthBanner?.("换取 Google 登录凭证失败，请检查 OAuth 配置或稍后重试。", true);
      } else if (status === "profile_failed") {
        bridge()?.showAuthBanner?.("读取 Google 账号资料失败，请稍后重试登录。", true);
      } else if (status === "error") {
        bridge()?.showAuthBanner?.("Google 登录过程出现异常，请稍后重试。", true);
      }
      return;
    }

    const msgMap = {
      connected: "Google 账号已绑定成功！日历与云盘联动已就绪 ✦",
      cancelled: "已取消 Google 账号授权",
      state_invalid: "Google 授权会话已过期，请点击按钮重新发起绑定",
      token_failed: "换取 Google 凭证失败，请检查 OAuth 密钥与回调地址",
      profile_failed: "读取 Google 个人资料失败，请稍后重试",
      error: "Google 绑定过程出现异常，请重试"
    };
    bridge()?.showToast?.(msgMap[status] || "Google 授权流程已结束", status === "connected" ? 3200 : 2600);
    if (status === "connected") {
      bridge()?.openModal?.("settings-modal");
    }
  }

  /* ============================================================================
     2. STATUS FETCH & SETTINGS MODAL RENDERING
     ============================================================================ */
  async function refreshStatus() {
    const br = bridge();
    if (!br?.apiFetch) return;
    const res = await br.apiFetch("/google/status");
    if (!res.ok || !res.data) return;

    gState.loaded = true;
    gState.configured = Boolean(res.data.configured);
    gState.connected = Boolean(res.data.connected);
    gState.account = res.data.account || null;
    gState.settings = { ...gState.settings, ...(res.data.settings || {}) };
    gState.callbackUrl = res.data.callbackUrl || `${window.location.origin}/api/journal/google/callback`;
    gState.lastDriveSyncAt = res.data.lastDriveSyncAt || null;
    gState.lastCalendarSyncAt = res.data.lastCalendarSyncAt || null;

    renderSettingsPanel();
    syncConnectedUiVisibility();

    if (gState.connected) {
      const targetDate = br.getSelectedDate?.() || gState.currentDate || getTodayStr();
      await loadDayAgenda(targetDate, false);
    } else {
      clearGoogleDomArtifacts();
      const strip = $("gcal-agenda-strip");
      if (strip) strip.hidden = true;
    }
  }

  function syncConnectedUiVisibility() {
    // MIT Calendar Push Button on Today Grid
    document.querySelectorAll("[data-gcal-mit]").forEach((btn) => {
      btn.hidden = !gState.connected;
    });
    // Time Capsule Calendar Reminder Checkbox
    const capWrap = $("capsule-gcal-wrap");
    if (capWrap) capWrap.hidden = !gState.connected;
    // Refresh Book Dossier strip if currently open
    if (!$("book-dossier-modal")?.hidden && typeof bridge()?.renderBookDossier === "function") {
      bridge().renderBookDossier();
    }
  }

  function renderSettingsPanel() {
    const badge = $("gsync-status-badge");
    const setupArea = $("gsync-unconfigured-area");
    const connectArea = $("gsync-disconnected-area");
    const connectedArea = $("gsync-connected-area");
    const callbackText = $("gsync-callback-uri");
    const connectBtn = $("gsync-connect-btn");

    if (callbackText) callbackText.textContent = gState.callbackUrl || "https://zhenguowang.dpdns.org/api/journal/google/callback";
    if (connectBtn) connectBtn.href = `${getApiBase()}/google/auth-start?intent=bind`;

    if (!gState.configured) {
      if (badge) {
        badge.textContent = "待配置 OAuth 密钥";
        badge.className = "gsync-status-badge is-pending";
      }
      if (setupArea) setupArea.hidden = false;
      if (connectArea) connectArea.hidden = true;
      if (connectedArea) connectedArea.hidden = true;
      return;
    }

    if (!gState.connected || !gState.account) {
      if (badge) {
        badge.textContent = "未绑定";
        badge.className = "gsync-status-badge";
      }
      if (setupArea) setupArea.hidden = true;
      if (connectArea) connectArea.hidden = false;
      if (connectedArea) connectedArea.hidden = true;
      return;
    }

    if (badge) {
      badge.textContent = "已绑定 · 边缘加密代理";
      badge.className = "gsync-status-badge is-connected";
    }
    if (setupArea) setupArea.hidden = true;
    if (connectArea) connectArea.hidden = true;
    if (connectedArea) connectedArea.hidden = false;

    const avatarSlot = $("gsync-account-avatar");
    if (avatarSlot) {
      if (gState.account.avatarUrl) {
        avatarSlot.innerHTML = `<img class="gsync-avatar" src="${escapeHtml(gState.account.avatarUrl)}" alt="Google 头像" referrerpolicy="no-referrer">`;
      } else {
        const initial = (gState.account.displayName || gState.account.email || "G").slice(0, 1).toUpperCase();
        avatarSlot.innerHTML = `<span class="gsync-avatar">${escapeHtml(initial)}</span>`;
      }
    }
    if ($("gsync-account-name")) $("gsync-account-name").textContent = gState.account.displayName || "已绑定的 Google 账号";
    if ($("gsync-account-email")) $("gsync-account-email").textContent = gState.account.email || "";

    if ($("gsync-auto-drive")) $("gsync-auto-drive").checked = Boolean(gState.settings.autoDriveSync);
    if ($("gsync-e2ee-policy")) $("gsync-e2ee-policy").value = gState.settings.syncEncryptedDiaries || "skip";
    if ($("gsync-auto-books")) $("gsync-auto-books").checked = Boolean(gState.settings.autoSyncBooks);
    if ($("gsync-cal-focus")) $("gsync-cal-focus").checked = Boolean(gState.settings.calendarWriteFocus);
    if ($("gsync-quick-login")) $("gsync-quick-login").checked = Boolean(gState.settings.allowGoogleQuickLogin);

    const meta = $("gsync-status-meta");
    if (meta) {
      meta.textContent = `云盘目录：WarmStudySanctuary/ · 最近云盘镜像：${formatSyncTimestamp(gState.lastDriveSyncAt)} · 最近日历同步：${formatSyncTimestamp(gState.lastCalendarSyncAt)}`;
    }
  }

  async function saveSettingsPatch(patch) {
    const br = bridge();
    if (!br?.apiFetch || !gState.connected) return;
    const res = await br.apiFetch("/google/settings", {
      method: "PUT",
      body: JSON.stringify(patch)
    });
    if (res.ok && res.data?.settings) {
      gState.settings = { ...gState.settings, ...res.data.settings };
      renderSettingsPanel();
      br.showToast?.("Google 生态同步策略已保存 ✓", 1500);
    } else {
      br.showToast?.(res.data?.error || "保存 Google 设置失败", 2200);
      renderSettingsPanel();
    }
  }

  async function handleFullDriveSync() {
    const btn = $("gsync-now-btn");
    const br = bridge();
    if (!btn || !br?.apiFetch) return;
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = "正在归档至 Google 云盘…";
    try {
      const res = await br.apiFetch("/google/drive/sync-all", { method: "POST" });
      if (!res.ok || !res.data) {
        br.showToast?.(res.data?.error || "云盘全量归档失败", 2600);
        return;
      }
      gState.lastDriveSyncAt = res.data.syncedAt || new Date().toISOString();
      renderSettingsPanel();
      const d = res.data;
      let booksUploaded = 0;
      if (gState.settings.autoSyncBooks && window.StudyReader?.backupAllLocalBooksToDrive) {
        const bookRes = await window.StudyReader.backupAllLocalBooksToDrive({
          onProgress: (cur, total, title) => {
            btn.textContent = `正在备份原书 (${cur}/${total})…`;
          }
        });
        booksUploaded = bookRes?.uploaded || 0;
      }
      const lockedNote = d.skippedLockedDiaries ? `（已自动跳过 ${d.skippedLockedDiaries} 篇火漆加密日记）` : "";
      const bookNote = booksUploaded ? `、${booksUploaded} 册本机电子书原文件` : "";
      br.showToast?.(
        `云盘归档完成：${d.syncedEntries} 篇手札、${d.syncedDiaries} 篇日记、${d.syncedInsights} 张原则卡、${d.syncedBookNotes} 册书摘${bookNote}${lockedNote} ✦`,
        4000
      );
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  }

  async function handlePullDiariesFromDrive() {
    const btn = $("gsync-pull-diaries-btn");
    const br = bridge();
    if (!btn || !br?.apiFetch) return;
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = "正在扫描云盘日记…";
    try {
      const res = await br.apiFetch("/google/drive/pull-diaries", { method: "POST" });
      if (!res.ok || !res.data) {
        br.showToast?.(res.data?.error || "从云盘拉取日记失败", 2600);
        return;
      }
      if (Array.isArray(res.data.diaries) && br.state) {
        br.state.diaries = res.data.diaries;
        diaryApi()?.onBootstrap?.();
      }
      const { updatedCount = 0, importedCount = 0 } = res.data;
      if (updatedCount || importedCount) {
        br.showToast?.(`已从 Google 云盘同步日记：更新 ${updatedCount} 篇、导入 ${importedCount} 篇 ✦`, 3000);
      } else {
        br.showToast?.("Google 云盘中的日记已是最新，无需更新", 2200);
      }
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  }

  async function handleDisconnect() {
    const br = bridge();
    const btn = $("gsync-disconnect-btn");
    if (!br?.apiFetch || btn?.disabled) return;
    const ok = window.confirm("确定解除当前 Google 账号绑定吗？（你在 Google 云盘和日历里已生成的文件不会被删除）");
    if (!ok) return;
    const orig = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "正在解绑…";
    }
    try {
      const res = await br.apiFetch("/google/disconnect", { method: "POST" });
      if (res.ok) {
        gState.agendaSeq += 1;
        gState.monthDensitySeq += 1;
        gState.activeCalMonth = "";
        gState.connected = false;
        gState.account = null;
        gState.dayEvents = [];
        gState.monthDensityCache.clear();
        clearGoogleDomArtifacts();
        renderSettingsPanel();
        syncConnectedUiVisibility();
        const strip = $("gcal-agenda-strip");
        if (strip) strip.hidden = true;
        br.showToast?.("已解除 Google 账号绑定并撤销令牌", 2200);
      } else {
        br.showToast?.(res.data?.error || "解绑失败，请稍后重试", 2200);
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = orig;
      }
    }
  }

  /* ============================================================================
     3. TODAY VIEW: GOOGLE CALENDAR DAY AGENDA STRIP
     ============================================================================ */
  async function loadDayAgenda(dateStr, forceRefresh = false) {
    const strip = $("gcal-agenda-strip");
    if (!strip || !gState.connected) {
      if (strip) strip.hidden = true;
      return;
    }
    const targetDate = dateStr || getTodayStr();
    gState.currentDate = targetDate;
    const reqSeq = ++gState.agendaSeq;
    strip.hidden = false;
    strip.classList.toggle("is-collapsed", gState.isCollapsed);
    updateCollapseButtonLabel();

    const kicker = $("gcal-agenda-kicker");
    if (kicker) {
      const isToday = targetDate === getTodayStr();
      kicker.textContent = isToday ? "今日日程 · GOOGLE CALENDAR" : `${targetDate} 日程 · GOOGLE CALENDAR`;
    }

    const res = await bridge()?.apiFetch?.(
      `/google/calendar/events?date=${encodeURIComponent(targetDate)}${forceRefresh ? "&refresh=1" : ""}`
    );
    if (reqSeq !== gState.agendaSeq || gState.currentDate !== targetDate || !gState.connected) {
      return;
    }
    if (!res?.ok || !res.data) {
      gState.dayEvents = [];
      const countEl = $("gcal-count-pill");
      if (countEl) countEl.textContent = "加载失败";
      const cdEl = $("gcal-next-countdown");
      if (cdEl) {
        cdEl.classList.remove("is-live");
        cdEl.textContent = res?.data?.needsReauth
          ? "Google 日历授权已失效，请重新绑定"
          : "日程同步遇到异常，可稍后重试";
      }
      const list = $("gcal-agenda-list");
      if (list) {
        if (res?.data?.needsReauth) {
          list.innerHTML = `<p class="gcal-empty-note">Google 日历授权已失效，请前往「设置」重新绑定账号。</p>`;
        } else {
          const errMsg = escapeHtml(res?.data?.error || "暂时无法读取当日 Google 日历日程，请稍后重试。");
          list.innerHTML = `<p class="gcal-empty-note">${errMsg} <button type="button" class="text-btn" data-gcal-retry="1">重试</button></p>`;
          list.querySelector("[data-gcal-retry]")?.addEventListener("click", () => {
            loadDayAgenda(targetDate, true);
          });
        }
      }
      return;
    }
    if (!res.data.connected) {
      strip.hidden = true;
      return;
    }
    gState.dayEvents = Array.isArray(res.data.events) ? res.data.events : [];
    renderDayAgenda();
  }

  function updateCollapseButtonLabel() {
    const strip = $("gcal-agenda-strip");
    const isCollapsed = strip ? strip.classList.contains("is-collapsed") : gState.isCollapsed;
    const btn = $("gcal-toggle-btn");
    const trigger = $("gcal-agenda-trigger");
    if (btn) btn.textContent = isCollapsed ? "展开" : "收起";
    if (trigger) trigger.setAttribute("aria-expanded", String(!isCollapsed));
  }

  function updateNextEventCountdown() {
    const el = $("gcal-next-countdown");
    if (!el || !gState.connected) return;
    if (gState.currentDate !== getTodayStr()) {
      el.classList.remove("is-live");
      el.textContent = gState.dayEvents.length ? `当日共 ${gState.dayEvents.length} 项日程，可随时映入微光补记` : "当日日程留白";
      return;
    }
    const now = Date.now();
    const timed = gState.dayEvents
      .filter((ev) => !ev.allDay && ev.start)
      .map((ev) => ({
        ev,
        startMs: Date.parse(ev.start),
        endMs: ev.end ? Date.parse(ev.end) : Date.parse(ev.start) + 3600000
      }))
      .filter((x) => Number.isFinite(x.startMs));

    const ongoing = timed.find((x) => x.startMs <= now && x.endMs > now);
    if (ongoing) {
      const leftMin = Math.max(1, Math.round((ongoing.endMs - now) / 60000));
      el.classList.add("is-live");
      el.textContent = `进行中：${ongoing.ev.summary}（余 ${leftMin} 分钟）`;
      return;
    }
    const upcoming = timed.find((x) => x.startMs > now);
    el.classList.remove("is-live");
    if (upcoming) {
      const diffMin = Math.max(1, Math.round((upcoming.startMs - now) / 60000));
      const span =
        diffMin >= 60
          ? `${Math.floor(diffMin / 60)} 小时 ${diffMin % 60 ? `${diffMin % 60} 分钟` : ""}`.trim()
          : `${diffMin} 分钟`;
      el.textContent = `距「${upcoming.ev.summary}」还有 ${span}`;
      return;
    }
    if (gState.dayEvents.length) {
      el.textContent = "今日定时日程均已圆满结束，适合晚间复盘 ✦";
    } else {
      el.textContent = "今日无日程打扰，适合大段深度专注";
    }
  }

  function renderDayAgenda() {
    const strip = $("gcal-agenda-strip");
    const countEl = $("gcal-count-pill");
    const listEl = $("gcal-agenda-list");
    const form = $("gcal-quick-add-form");
    if (!listEl) return;

    if (countEl) {
      countEl.textContent = gState.dayEvents.length ? `${gState.dayEvents.length} 项日程` : "留白日";
    }
    updateNextEventCountdown();

    if (!gState.dayEvents.length) {
      listEl.innerHTML = `<p class="gcal-empty-note">当日在 Google 日历暂无安排。可点击右上角「+ 排入日程」为专注事项预留时间块。</p>`;
      // On calm blank days, collapse to a slim 1-line ribbon so the writing canvas sits immediately above the fold!
      if (strip && (!form || form.hidden)) {
        strip.classList.add("is-collapsed");
        updateCollapseButtonLabel();
      }
      return;
    }

    if (strip && !gState.isCollapsed) {
      strip.classList.remove("is-collapsed");
      updateCollapseButtonLabel();
    }

    const now = Date.now();
    const isToday = gState.currentDate === getTodayStr();

    listEl.innerHTML = gState.dayEvents
      .map((ev, idx) => {
        const startMs = !ev.allDay && ev.start ? Date.parse(ev.start) : NaN;
        const endMs = !ev.allDay && ev.end ? Date.parse(ev.end) : NaN;
        const isOngoing = isToday && Number.isFinite(startMs) && Number.isFinite(endMs) && startMs <= now && endMs > now;
        const isPast = isToday && Number.isFinite(endMs) && endMs <= now;
        const timeStr = ev.allDay
          ? "全天"
          : ev.endTimeLabel
          ? `${ev.startTimeLabel}–${ev.endTimeLabel}`
          : ev.startTimeLabel || "日程";

        return `
          <div class="gcal-event-row${isOngoing ? " is-ongoing" : ""}${isPast ? " is-past" : ""}" data-ev-idx="${idx}">
            <div class="gcal-event-main">
              <span class="gcal-event-time">${escapeHtml(timeStr)}</span>
              <span class="gcal-event-title">${escapeHtml(ev.summary)}</span>
              ${ev.location ? `<span class="gcal-event-loc">· ${escapeHtml(ev.location)}</span>` : ""}
            </div>
            <div class="gcal-event-tools">
              <button type="button" class="gcal-mini-btn" data-gcal-glimmer="${idx}" title="将此日程映入今日「01 今日微光」">→ 映入微光</button>
              <button type="button" class="gcal-mini-btn is-focus" data-gcal-incense="${idx}" title="以此日程时长点亮一炷香专注计时">点香专注</button>
            </div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-gcal-glimmer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ev = gState.dayEvents[Number(btn.dataset.gcalGlimmer)];
        if (!ev) return;
        const timeTag = ev.allDay ? "全天" : ev.endTimeLabel ? `${ev.startTimeLabel}–${ev.endTimeLabel}` : ev.startTimeLabel;
        const line = `[${timeTag}] ${ev.summary}${ev.location ? `（${ev.location}）` : ""}`;
        bridge()?.appendToTodayGlimmer?.(line);
      });
    });

    listEl.querySelectorAll("[data-gcal-incense]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ev = gState.dayEvents[Number(btn.dataset.gcalIncense)];
        if (!ev) return;
        const rawMins = Number(ev.durationMinutes) || 25;
        const clamped = Math.max(15, Math.min(90, rawMins));
        bridge()?.startIncenseForMinutes?.(clamped, ev.summary);
      });
    });
  }

  function openQuickSchedule(opts = {}) {
    const strip = $("gcal-agenda-strip");
    const form = $("gcal-quick-add-form");
    if (!strip || !form) return;
    if (!gState.connected) {
      bridge()?.showToast?.("请先在设置中绑定 Google 账号后再排入日程", 2200);
      bridge()?.openModal?.("settings-modal");
      return;
    }

    strip.hidden = false;
    saveCollapsePref(false);
    strip.classList.remove("is-collapsed");
    updateCollapseButtonLabel();
    form.hidden = false;

    gState.quickAddKind = opts.kind || "custom";
    if ($("gcal-add-title")) $("gcal-add-title").value = opts.summary || "";
    if ($("gcal-add-date")) $("gcal-add-date").value = opts.date || gState.currentDate || getTodayStr();
    if ($("gcal-add-time")) $("gcal-add-time").value = opts.startTime || "09:30";
    if ($("gcal-add-duration")) $("gcal-add-duration").value = String(opts.durationMinutes || 60);
    if ($("gcal-quick-hint")) {
      $("gcal-quick-hint").textContent =
        opts.kind === "mit"
          ? "将明日最关键事项写入 Google 日历（琥珀金时间块）"
          : "直接写入你的主 Google 日历并即时刷新今日日程条";
    }

    strip.scrollIntoView({ behavior: "smooth", block: "nearest" });
    window.setTimeout(() => $("gcal-add-title")?.focus(), 80);
  }

  async function handleQuickAddSubmit(ev) {
    ev.preventDefault();
    const br = bridge();
    const summary = $("gcal-add-title")?.value?.trim() || "";
    const date = $("gcal-add-date")?.value || gState.currentDate || getTodayStr();
    const startTime = $("gcal-add-time")?.value || "09:30";
    const durVal = $("gcal-add-duration")?.value || "60";
    const allDay = durVal === "allday";

    if (!summary) {
      br?.showToast?.("请先输入日程名称", 1800);
      return;
    }

    const submitBtn = $("gcal-add-submit-btn");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "写入中…";
    }
    try {
      const res = await br.apiFetch("/google/calendar/events", {
        method: "POST",
        body: JSON.stringify({
          summary,
          date,
          allDay,
          startTime: allDay ? undefined : startTime,
          durationMinutes: allDay ? undefined : Number(durVal) || 60,
          kind: gState.quickAddKind || "custom",
          description: "由午后书房 · Warm Study Sanctuary 排入"
        })
      });
      if (!res.ok) {
        br.showToast?.(res.data?.error || "写入 Google 日历失败", 2400);
        return;
      }
      $("gcal-quick-add-form").hidden = true;
      $("gcal-add-title").value = "";
      gState.monthDensityCache.delete(date.slice(0, 7));
      br.showToast?.(`已排入 Google 日历：${date} ${allDay ? "全天" : startTime}「${summary}」✦`, 2600);
      if (date === gState.currentDate) {
        await loadDayAgenda(gState.currentDate, true);
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "写入日历";
      }
    }
  }

  /* ============================================================================
     4. REVIEW MONTH CALENDAR DENSITY & STATS CORRELATION INSIGHT
     ============================================================================ */
  async function fetchMonthDensity(monthStr) {
    if (!gState.connected || !monthStr) return null;
    if (gState.monthDensityCache.has(monthStr)) return gState.monthDensityCache.get(monthStr);
    const res = await bridge()?.apiFetch?.(`/google/calendar/month-density?month=${encodeURIComponent(monthStr)}`);
    if (!res?.ok || !res.data?.connected) return null;
    const payload = {
      countsByDate: res.data.countsByDate || {},
      totalEvents: Number(res.data.totalEvents) || 0,
      busyDays: Number(res.data.busyDays) || 0
    };
    if (gState.monthDensityCache.size >= 18) {
      const oldestKey = gState.monthDensityCache.keys().next().value;
      if (oldestKey !== undefined) gState.monthDensityCache.delete(oldestKey);
    }
    gState.monthDensityCache.set(monthStr, payload);
    return payload;
  }

  async function decorateCalendarMonth(year, monthZeroIndexed) {
    if (!gState.connected) return;
    const monthStr = `${year}-${String(monthZeroIndexed + 1).padStart(2, "0")}`;
    gState.activeCalMonth = monthStr;
    const reqSeq = ++gState.monthDensitySeq;
    const data = await fetchMonthDensity(monthStr);
    if (!data || reqSeq !== gState.monthDensitySeq || gState.activeCalMonth !== monthStr || !gState.connected) {
      return;
    }

    const grid = $("calendar-days-grid");
    if (!grid) return;

    grid.querySelectorAll(".cal-day[data-date]").forEach((btn) => {
      const dateStr = btn.dataset.date;
      const count = Number(data.countsByDate[dateStr]) || 0;
      const existing = btn.querySelector(".cal-gcal-badge");
      if (existing) existing.remove();
      if (!count) return;

      const top = btn.querySelector(".cal-day-top");
      if (!top) return;
      const badge = document.createElement("span");
      badge.className = "cal-gcal-badge";
      badge.title = `Google 日历：${count} 项日程`;
      badge.setAttribute("aria-label", `Google 日历 ${count} 项日程`);
      const dotCount = Math.min(3, count);
      badge.innerHTML = Array.from({ length: dotCount }, () => `<i class="cal-gcal-dot"></i>`).join("");
      const num = top.querySelector(".cal-day-num");
      if (num) num.insertAdjacentElement("afterend", badge);
      else top.prepend(badge);
    });
  }

  async function renderCalendarEnergyInsight() {
    if (!gState.connected) return;
    const list = $("auto-insights-list");
    if (!list) return;

    const monthStr = getTodayStr().slice(0, 7);
    const data = await fetchMonthDensity(monthStr);
    if (!data || !data.totalEvents) return;

    list.querySelector(".gcal-insight-item")?.remove();

    const entries = (bridge()?.state?.entries || []).filter(
      (e) => e.entryDate && e.entryDate.startsWith(monthStr) && Number(e.energy) > 0
    );
    let text = `本月 Google 日历共排入 ${data.totalEvents} 项日程（其中 ${data.busyDays} 天日程 ≥ 3 项）。`;

    if (entries.length >= 2) {
      const busyEntries = entries.filter((e) => (data.countsByDate[e.entryDate] || 0) >= 3);
      const calmEntries = entries.filter((e) => (data.countsByDate[e.entryDate] || 0) < 3);
      if (busyEntries.length >= 1 && calmEntries.length >= 1) {
        const avgBusy = (busyEntries.reduce((s, e) => s + Number(e.energy), 0) / busyEntries.length).toFixed(1);
        const avgCalm = (calmEntries.reduce((s, e) => s + Number(e.energy), 0) / calmEntries.length).toFixed(1);
        text = `日程负载 × 精力相关性：本月 Google 日历共 ${data.totalEvents} 项日程；密集日（≥3 项）平均精力 ${avgBusy}/5，留白日平均精力 ${avgCalm}/5。`;
      }
    }

    const li = document.createElement("li");
    li.className = "gcal-insight-item";
    li.textContent = text;
    list.appendChild(li);
  }

  /* ============================================================================
     5. INCENSE FOCUS AUTO-LOG & TIME CAPSULE REMINDER HOOKS
     ============================================================================ */
  async function onIncenseCompleted(minutes, topic = "") {
    if (!gState.connected || !gState.settings.calendarWriteFocus) return;
    const now = Date.now();
    const startMs = now - Math.max(15, Number(minutes) || 25) * 60 * 1000;
    const bjStart = new Date(startMs + 8 * 3600 * 1000);
    const dateStr = bjStart.toISOString().slice(0, 10);
    const startTime = `${String(bjStart.getUTCHours()).padStart(2, "0")}:${String(bjStart.getUTCMinutes()).padStart(2, "0")}`;

    const summary = topic ? `🔥 一炷香专注：${topic}` : `🔥 午后书房·一炷香深度专注 (${minutes}分钟)`;
    const res = await bridge()?.apiFetch?.("/google/calendar/events", {
      method: "POST",
      body: JSON.stringify({
        summary,
        date: dateStr,
        startTime,
        durationMinutes: Math.max(15, Number(minutes) || 25),
        kind: "focus",
        description: "在午后书房完成一次深度专注计时。"
      })
    });
    if (res?.ok) {
      gState.monthDensityCache.delete(dateStr.slice(0, 7));
      if (dateStr === gState.currentDate) loadDayAgenda(gState.currentDate, true);
      bridge()?.showToast?.("本次一炷香专注已记入 Google 日历 ✦", 2400);
    }
  }

  async function onCapsuleCreated(capsule) {
    if (!gState.connected || !capsule?.unlockDate) return;
    const checkbox = $("capsule-gcal-remind");
    if (checkbox && !checkbox.checked) return;

    const res = await bridge()?.apiFetch?.("/google/calendar/events", {
      method: "POST",
      body: JSON.stringify({
        summary: `📮 午后书房·时光胶囊启封：${capsule.title || "致未来的自己"}`,
        date: capsule.unlockDate,
        allDay: true,
        kind: "capsule",
        description: "回到午后书房（https://zhenguowang.dpdns.org/journal/）开启这封封缄给未来的信。"
      })
    });
    if (res?.ok) {
      gState.monthDensityCache.delete(capsule.unlockDate.slice(0, 7));
      bridge()?.showToast?.(`已同步在 Google 日历 ${capsule.unlockDate} 设好启封提醒 ✦`, 2600);
    }
  }

  /* ============================================================================
     6. PHASE 2: E-BOOK GOOGLE DRIVE CLOUD VAULT TRANSPORT
     ============================================================================ */
  async function uploadBookToDrive(bookKey, fileOrBlob, fileName = "") {
    if (!gState.connected) return { ok: false, error: "未绑定 Google 账号" };
    const name = fileName || fileOrBlob?.name || `${bookKey}.epub`;
    const url = `${getApiBase()}/google/drive/books/${encodeURIComponent(bookKey)}?fileName=${encodeURIComponent(name)}`;
    try {
      const res = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": fileOrBlob.type || "application/octet-stream"
        },
        body: fileOrBlob
      });
      let data = null;
      try {
        data = await res.json();
      } catch {}
      if (!res.ok) {
        return { ok: false, error: data?.error || `上传失败 (${res.status})` };
      }
      gState.lastDriveSyncAt = data?.syncedAt || new Date().toISOString();
      renderSettingsPanel();
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: `网络或跨域请求受阻（${err?.message || "fetch error"}）` };
    }
  }

  async function downloadBookFromDrive(bookKey) {
    const url = `${getApiBase()}/google/drive/books/${encodeURIComponent(bookKey)}`;
    try {
      const res = await fetch(url, {
        method: "GET",
        credentials: "include"
      });
      if (!res.ok) {
        let msg = "从 Google 云盘拉取电子书失败";
        try {
          const err = await res.json();
          if (err?.error) msg = err.error;
        } catch {}
        return { ok: false, error: msg };
      }
      const blob = await res.blob();
      const rawName = res.headers.get("x-book-filename") || "";
      let fileName = `${bookKey}.epub`;
      if (rawName) {
        try {
          fileName = decodeURIComponent(rawName);
        } catch {
          fileName = rawName;
        }
      }
      return { ok: true, blob, fileName, mime: blob.type || "application/octet-stream" };
    } catch (err) {
      return { ok: false, error: `拉取云盘原书遇到网络异常（${err?.message || "fetch error"}）` };
    }
  }

  /* ============================================================================
     7. EVENT BINDINGS & LIFECYCLE
     ============================================================================ */
  function bindEvents() {
    if (gState.initialized) return;
    gState.initialized = true;
    loadCollapsePref();

    // Agenda Strip toggle & controls
    const toggleCollapse = () => {
      const strip = $("gcal-agenda-strip");
      const currentlyCollapsed = strip ? strip.classList.contains("is-collapsed") : gState.isCollapsed;
      const nextCollapsed = !currentlyCollapsed;
      if (gState.dayEvents.length > 0) saveCollapsePref(nextCollapsed);
      if (strip) strip.classList.toggle("is-collapsed", nextCollapsed);
      updateCollapseButtonLabel();
    };
    $("gcal-agenda-trigger")?.addEventListener("click", toggleCollapse);
    $("gcal-toggle-btn")?.addEventListener("click", toggleCollapse);
    $("gcal-refresh-btn")?.addEventListener("click", async () => {
      await loadDayAgenda(gState.currentDate || getTodayStr(), true);
      bridge()?.showToast?.("已刷新当日 Google 日历日程", 1500);
    });
    $("gcal-open-add-btn")?.addEventListener("click", () => {
      const form = $("gcal-quick-add-form");
      if (form && !form.hidden) {
        form.hidden = true;
        return;
      }
      openQuickSchedule({ date: gState.currentDate || getTodayStr(), kind: "custom" });
    });
    $("gcal-add-cancel-btn")?.addEventListener("click", () => {
      const form = $("gcal-quick-add-form");
      if (form) form.hidden = true;
    });
    $("gcal-quick-add-form")?.addEventListener("submit", handleQuickAddSubmit);

    // Settings Modal Google Controls
    $("gsync-copy-callback-btn")?.addEventListener("click", async () => {
      const uri = $("gsync-callback-uri")?.textContent?.trim() || "";
      if (!uri) return;
      try {
        await navigator.clipboard.writeText(uri);
        bridge()?.showToast?.("已复制 OAuth 回调地址 ✓", 1800);
      } catch {
        bridge()?.showToast?.("请手动选中上方地址复制", 1800);
      }
    });
    $("gsync-auto-drive")?.addEventListener("change", (ev) => saveSettingsPatch({ autoDriveSync: ev.target.checked }));
    $("gsync-e2ee-policy")?.addEventListener("change", (ev) => saveSettingsPatch({ syncEncryptedDiaries: ev.target.value }));
    $("gsync-auto-books")?.addEventListener("change", (ev) => saveSettingsPatch({ autoSyncBooks: ev.target.checked }));
    $("gsync-cal-focus")?.addEventListener("change", (ev) => saveSettingsPatch({ calendarWriteFocus: ev.target.checked }));
    $("gsync-quick-login")?.addEventListener("change", (ev) =>
      saveSettingsPatch({ allowGoogleQuickLogin: ev.target.checked })
    );
    $("gsync-now-btn")?.addEventListener("click", handleFullDriveSync);
    $("gsync-pull-diaries-btn")?.addEventListener("click", handlePullDiariesFromDrive);
    $("gsync-disconnect-btn")?.addEventListener("click", handleDisconnect);

    // Keep next-event countdown live every 30s (skips hidden tabs / disconnected state)
    if (!gState.countdownTimer) {
      gState.countdownTimer = window.setInterval(() => {
        if (document.hidden || !gState.connected || !gState.dayEvents.length) return;
        updateNextEventCountdown();
      }, 30000);
    }
  }

  function resetSession() {
    gState.agendaSeq += 1;
    gState.monthDensitySeq += 1;
    gState.activeCalMonth = "";
    if (gState.countdownTimer) {
      window.clearInterval(gState.countdownTimer);
      gState.countdownTimer = null;
    }
    gState.loaded = false;
    gState.connected = false;
    gState.account = null;
    gState.dayEvents = [];
    gState.currentDate = "";
    gState.monthDensityCache.clear();
    clearGoogleDomArtifacts();
    const strip = $("gcal-agenda-strip");
    if (strip) strip.hidden = true;
    const listEl = $("gcal-agenda-list");
    if (listEl) listEl.innerHTML = "";
    const form = $("gcal-quick-add-form");
    if (form) form.hidden = true;
  }

  function syncQuickLoginGate(healthData) {
    const wrap = $("google-quick-login-wrap");
    const btn = $("google-quick-login-btn");
    if (btn) btn.href = `${getApiBase()}/google/auth-start?intent=login&next=%2Fjournal%2F`;
    if (wrap) wrap.hidden = !Boolean(healthData?.googleQuickLoginEnabled);
    consumePendingOAuthToast(false);
  }

  async function onBootstrap() {
    bindEvents();
    if (!gState.countdownTimer) {
      gState.countdownTimer = window.setInterval(() => {
        if (document.hidden || !gState.connected || !gState.dayEvents.length) return;
        updateNextEventCountdown();
      }, 30000);
    }
    consumePendingOAuthToast(true);
    await refreshStatus();
  }

  async function onDateChange(dateStr) {
    gState.currentDate = dateStr || getTodayStr();
    if (gState.connected) {
      await loadDayAgenda(gState.currentDate, false);
    }
  }

  window.StudyGoogle = {
    init: bindEvents,
    onBootstrap,
    onDateChange,
    refreshStatus,
    resetSession,
    syncQuickLoginGate,
    isConnected: () => Boolean(gState.connected),
    isConfigured: () => Boolean(gState.configured),
    getSettings: () => ({ ...gState.settings }),
    shouldAutoSyncBooks: () => Boolean(gState.connected && gState.settings.autoSyncBooks),
    openQuickSchedule,
    addDays,
    decorateCalendarMonth,
    renderCalendarEnergyInsight,
    onIncenseCompleted,
    onCapsuleCreated,
    uploadBookToDrive,
    downloadBookFromDrive
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindEvents);
  } else {
    bindEvents();
  }
})();
