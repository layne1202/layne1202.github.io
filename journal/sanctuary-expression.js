/* ============================================================================
   SANCTUARY EXPRESSION ATELIER — 午后书房 · 独立一级「表达日课」交互引擎 (v2)
   - Strict 1-to-1 Question -> Immediate Collapsible Answer pairing across ALL drills
   - Per-subtask independent quiet countdown timers (no scrolling back to card header)
   - Synced frosted-glass article veil ("遮住原文") accessible from both reading & 练01
   - Tactile fill-in-the-blank slots + 2x read-aloud micro-counter
   - Local-only IndexedDB voice recorder + Day 1 baseline side-by-side player
   - 1-click save to Knowledge & Principles Vault (insights) + habit stamp sync
   ============================================================================ */
(function () {
  "use strict";

  const AUDIO_DB_NAME = "study-expression-audio-v1";
  const AUDIO_STORE_NAME = "clips";
  const DISMISS_KEY = "study-expr-banner-dismissed-date";

  let issues = [];
  let summary = null;
  let loaded = false;
  let loadingPromise = null;
  let activeIssueNum = null;
  let veiledArticles = new Set();

  let timerInterval = null;
  let activeTimerKey = null;

  let mediaRecorder = null;
  let activeStream = null;
  let recordedChunks = [];
  let recTimer = null;
  let recSeconds = 0;
  let activeObjectUrls = [];
  let noteSaveTimer = null;
  let pendingNoteIssueNum = null;
  let pendingNoteVal = null;
  let isStartingRecorder = false;
  let audioDeckSeq = 0;
  let isOpeningStudio = false;
  const issuePatchQueues = new Map();

  function flushPendingNote() {
    if (noteSaveTimer) {
      window.clearTimeout(noteSaveTimer);
      noteSaveTimer = null;
    }
    if (pendingNoteIssueNum !== null && pendingNoteVal !== null) {
      const targetNum = pendingNoteIssueNum;
      const targetVal = pendingNoteVal;
      pendingNoteIssueNum = null;
      pendingNoteVal = null;
      patchIssueProgress(targetNum, { checklist: { reflection_note: targetVal } });
    }
  }

  function clearPendingNote() {
    if (noteSaveTimer) {
      window.clearTimeout(noteSaveTimer);
      noteSaveTimer = null;
    }
    pendingNoteIssueNum = null;
    pendingNoteVal = null;
  }

  function bridge() {
    return window.StudyDiaryBridge || null;
  }

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatScaffoldText(raw) {
    const escaped = escapeHtml(raw || "");
    return escaped
      .replace(/\[___\]/g, '<span class="expr-blank" aria-label="填空">&nbsp;</span>')
      .replace(/\[([^\]]{1,18})\]/g, '<span class="expr-blank">$1</span>')
      .replace(/_{3,}/g, '<span class="expr-blank" aria-label="填空">&nbsp;</span>');
  }

  function formatDetail4Text(raw) {
    return escapeHtml(raw || "")
      .replace(/\[(场景|神态|神态\/动作|原话|内心)\]/g, '<span class="expr-lens-chip">$1</span>')
      .replace(/“([^”]{2,40})”/g, '<span class="expr-quote-inline">“$1”</span>');
  }

  function safeUrl(raw) {
    if (typeof raw !== "string") return "";
    const trimmed = raw.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return "";
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m > 0 ? `${m}:${String(r).padStart(2, "0")}` : `${r}s`;
  }

  function splitDualPrompt(promptText) {
    const txt = String(promptText || "").trim();
    if (!txt) return ["", ""];
    const match = txt.match(/([\s\S]+?[。？?!！；;])\s*(再用[\s\S]+|再把[\s\S]+|再试着用[\s\S]+)/);
    if (match) {
      const first = match[1].trim().replace(/[；;]$/, "。");
      const second = match[2].trim().replace(/^再/, "");
      return [first, second];
    }
    return [txt, ""];
  }

  /* ======================== LOCAL INDEXEDDB AUDIO VAULT ======================== */
  function openAudioDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error("浏览器不支持本地音频存储"));
        return;
      }
      const req = window.indexedDB.open(AUDIO_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
          db.createObjectStore(AUDIO_STORE_NAME, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("IndexedDB 打开失败"));
    });
  }

  async function saveAudioClip(key, blob, meta = {}) {
    const db = await openAudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE_NAME, "readwrite");
      tx.objectStore(AUDIO_STORE_NAME).put({
        key,
        blob,
        mimeType: blob.type || "audio/webm",
        durationSec: meta.durationSec || 0,
        issueNum: meta.issueNum || 0,
        issueDate: meta.issueDate || "",
        savedAt: new Date().toISOString()
      });
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  async function getAudioClip(key) {
    try {
      const db = await openAudioDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(AUDIO_STORE_NAME, "readonly");
        const req = tx.objectStore(AUDIO_STORE_NAME).get(key);
        req.onsuccess = () => { db.close(); resolve(req.result || null); };
        req.onerror = () => { db.close(); resolve(null); };
      });
    } catch {
      return null;
    }
  }

  async function deleteAudioClip(key) {
    try {
      const db = await openAudioDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(AUDIO_STORE_NAME, "readwrite");
        tx.objectStore(AUDIO_STORE_NAME).delete(key);
        tx.oncomplete = () => { db.close(); resolve(true); };
        tx.onerror = () => { db.close(); resolve(false); };
      });
    } catch {
      return false;
    }
  }

  function revokeAudioUrls() {
    while (activeObjectUrls.length) {
      try { URL.revokeObjectURL(activeObjectUrls.pop()); } catch {}
    }
  }

  /* ======================== SOFT WEBAUDIO CHIME ======================== */
  function playSoftChime(freq = 587.33, duration = 0.22) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration + 0.03);
      window.setTimeout(() => { ctx.close().catch(() => {}); }, 500);
    } catch {}
  }

  /* ======================== TIMER & RECORDER CLEANUP ======================== */
  function stopActiveTimer() {
    if (timerInterval) {
      window.clearInterval(timerInterval);
      timerInterval = null;
    }
    activeTimerKey = null;
  }

  function stopActiveRecorder(discard = false) {
    if (recTimer) {
      window.clearInterval(recTimer);
      recTimer = null;
    }
    const rec = mediaRecorder;
    if (discard && rec) {
      rec.ondataavailable = null;
      rec.onstop = null;
    }
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
        if (!discard) return;
      } catch {
        // Fallback cleanup if MediaRecorder.stop() throws
      }
    }
    if (activeStream) {
      activeStream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
      activeStream = null;
    }
    if (mediaRecorder === rec) mediaRecorder = null;
    recordedChunks = [];
  }

  /* ======================== TODAY VIEW REMINDER CAPSULE ======================== */
  function renderTodayBanner() {
    const banner = $("expression-today-banner");
    if (!banner) return;
    const latest = summary?.latestIssue || (issues.length ? issues[0] : null);
    const todayStr = bridge()?.getTodayStr?.() || "";
    const dismissedDate = (() => {
      try { return localStorage.getItem(DISMISS_KEY) || ""; } catch { return ""; }
    })();

    if (!latest || latest.completed || (todayStr && dismissedDate === todayStr)) {
      banner.hidden = true;
      banner.innerHTML = "";
      return;
    }

    const numLabel = String(latest.issueNum).padStart(2, "0");
    banner.hidden = false;
    banner.innerHTML = `
      <div class="expr-today-banner-main">
        <span class="expr-today-seal" aria-hidden="true">言</span>
        <div class="expr-today-copy">
          <strong>表达日课 第 ${escapeHtml(numLabel)} 期待开口 · ${escapeHtml(latest.title)}</strong>
          <span>${escapeHtml(latest.stageLabel || "15 分钟脚手架闭环")} · 遮住原文练复述，卡壳跟读 2 遍也达标</span>
        </div>
      </div>
      <div class="expr-today-actions">
        <button type="button" class="btn-primary btn-sm" id="expr-banner-open-btn">进入表达日课</button>
        <button type="button" class="text-btn" id="expr-banner-dismiss-btn">今日暂隐</button>
      </div>
    `;

    $("expr-banner-open-btn")?.addEventListener("click", () => {
      openExpressionStudio(latest.issueNum);
    });
    $("expr-banner-dismiss-btn")?.addEventListener("click", () => {
      try {
        if (todayStr) localStorage.setItem(DISMISS_KEY, todayStr);
      } catch {}
      banner.hidden = true;
    });
  }

  function updateBadges() {
    const navBadge = $("nav-badge-expression");
    const headerStat = $("expr-header-stat");
    const total = loaded ? issues.length : (summary?.totalIssues ?? 0);
    const completed = loaded ? issues.filter((i) => i.completed).length : (summary?.completedIssues ?? 0);
    const latest = summary?.latestIssue || (issues.length ? issues[0] : null);

    if (navBadge) {
      if (latest && !latest.completed) {
        navBadge.textContent = "待练";
      } else {
        navBadge.textContent = total > 0 ? `${total}期` : "0期";
      }
    }
    if (headerStat) {
      if (total > 0) {
        headerStat.hidden = false;
        headerStat.textContent = `已落印 ${completed} / ${total} 期`;
      } else {
        headerStat.hidden = true;
      }
    }
  }

  /* ======================== API FETCHING & PERSISTENCE ======================== */
  async function loadIssues(force = false) {
    const b = bridge();
    if (!b || !b.state?.authenticated) return;
    if (loaded && !force) return;
    if (loadingPromise && !force) return loadingPromise;

    loadingPromise = (async () => {
      const res = await b.apiFetch("/expression/issues");
      if (!res.ok) {
        b.showToast(res.data?.error || "加载表达日课失败");
        return;
      }
      issues = Array.isArray(res.data?.issues) ? res.data.issues : [];
      loaded = true;
      if (issues.length) {
        const latest = issues[0];
        summary = {
          totalIssues: issues.length,
          completedIssues: issues.filter((i) => i.completed).length,
          todayDate: res.data?.todayDate || b.getTodayStr(),
          latestIssue: {
            issueNum: latest.issueNum,
            issueDate: latest.issueDate,
            title: latest.title,
            themeCategory: latest.themeCategory,
            stageLabel: latest.stageLabel,
            dailyPattern: latest.dailyPattern,
            completed: latest.completed,
            completedAt: latest.completedAt
          }
        };
        if (!activeIssueNum || !issues.some((i) => i.issueNum === activeIssueNum)) {
          activeIssueNum = latest.issueNum;
        }
      } else {
        summary = { totalIssues: 0, completedIssues: 0, latestIssue: null };
        activeIssueNum = null;
      }
      updateBadges();
      renderTodayBanner();
    })().finally(() => {
      loadingPromise = null;
    });

    return loadingPromise;
  }

  async function patchIssueProgress(issueNum, patch) {
    const key = Number(issueNum);
    const prev = issuePatchQueues.get(key) || Promise.resolve();
    const run = async () => {
      const b = bridge();
      if (!b || !b.state?.authenticated) return null;
      const res = await b.apiFetch(`/expression/issues/${encodeURIComponent(issueNum)}/progress`, {
        method: "PATCH",
        body: JSON.stringify(patch)
      });
      if (!res.ok) {
        b.showToast(res.data?.error || "保存练习进度失败");
        return null;
      }
      const updated = res.data?.issue;
      if (updated) {
        const idx = issues.findIndex((x) => x.issueNum === updated.issueNum);
        if (idx !== -1) issues[idx] = updated;
      }
      if (res.data?.summary) {
        summary = res.data.summary;
      }

      if (res.data?.habit) {
        const h = res.data.habit;
        const hIdx = b.state.habits.findIndex((x) => x.id === h.id);
        if (hIdx === -1) b.state.habits.push(h);
        else b.state.habits[hIdx] = h;
      }
      if (res.data?.habitLog) {
        const log = res.data.habitLog;
        const lIdx = b.state.habitLogs.findIndex((x) => x.habitId === log.habitId && x.logDate === log.logDate);
        if (lIdx === -1) b.state.habitLogs.push(log);
        else b.state.habitLogs[lIdx] = log;
        b.renderHabitStrip?.();
        b.renderStatsView?.();
      }

      updateBadges();
      renderTodayBanner();
      return res.data;
    };

    const next = prev.catch(() => null).then(run);
    issuePatchQueues.set(key, next);
    next.finally(() => {
      if (issuePatchQueues.get(key) === next) {
        issuePatchQueues.delete(key);
      }
    });
    return next;
  }

  async function saveItemToInsights({ saveKey, title, content, category, tags, issue, btnEl }) {
    const b = bridge();
    if (!b || !issue) return;
    if (issue.savedKeys.includes(saveKey)) return;

    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = "存入中…";
    }

    const res = await b.apiFetch("/insights", {
      method: "POST",
      body: JSON.stringify({
        title,
        content,
        category: category || "principle",
        mastery: "seed",
        sourceDate: issue.issueDate,
        sourceLabel: `表达日课 #${String(issue.issueNum).padStart(2, "0")}`,
        tags: ["表达日课", ...(tags || [])]
      })
    });

    if (!res.ok || !res.data?.insight) {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = "✦ 入原则库";
      }
      b.showToast(res.data?.error || "存入原则库失败");
      return;
    }

    b.state.insights.unshift(res.data.insight);
    b.renderVaultView?.();
    await patchIssueProgress(issue.issueNum, { addSavedKey: saveKey });

    if (btnEl) {
      btnEl.classList.add("is-saved");
      btnEl.disabled = true;
      btnEl.textContent = "已入原则库 ✓";
    }
    b.showToast("已存入书架「个人知识与原则库」，可随时温故练习");
  }

  /* ======================== NORMALIZE DRILLS INTO 1:1 QUESTION->ANSWER SUBTASKS ======================== */
  function buildSubtasksForDrill(drill) {
    // 1. Native structured subtasks (v3.1+ issues)
    if (Array.isArray(drill.subtasks) && drill.subtasks.length) {
      return drill.subtasks.map((st, idx) => ({
        subKey: st.id || `${drill.id}_sub_${idx}`,
        badge: st.badge || `小题 ${idx + 1}`,
        question: st.question || "",
        scaffoldLabel: st.scaffoldLabel || "",
        scaffoldText: st.scaffoldText || "",
        starter: st.starter || "",
        timer: st.timer || { label: "5秒想+30秒答", thinkSec: 5, speakSec: 30 },
        answerLabel: st.answerLabel || "揭晓本题口语示范（先开口再点）",
        bad: st.bad || "",
        good: st.good || st.answer || "",
        subtext: st.subtext || "",
        readAloudTip: st.readAloudTip || ""
      }));
    }

    // 2. Quick-answer drill (练06): each item is already a paired subtask, now with its own timer!
    if (Array.isArray(drill.items) && drill.items.length) {
      const baseTimer = Array.isArray(drill.timerPresets) && drill.timerPresets[0]
        ? drill.timerPresets[0]
        : { label: "5秒想+30秒快答", thinkSec: 5, speakSec: 30 };
      return drill.items.map((item, idx) => ({
        subKey: `${drill.id}_q_${idx}`,
        badge: item.badge || `快答 ${idx + 1}`,
        question: `${idx + 1}. ${item.question || ""}`,
        starter: item.starter || "",
        timer: item.timer || baseTimer,
        answerLabel: "揭晓本题 30 秒口语示范（先开口再点）",
        subtext: item.subtext || "",
        good: item.answer || "",
        readAloudTip: "卡壳别停，先念顺救场首句，再大声把示范念 2 遍。"
      }));
    }

    const scaffolds = Array.isArray(drill.scaffolds) ? drill.scaffolds : [];
    const demo = drill.demo || {};
    const blocks = Array.isArray(demo.blocks) ? demo.blocks : [];

    // 3. Dual Retell drill (练01): pair each scaffold[i] directly with demo.blocks[i]
    if (scaffolds.length >= 2 && blocks.length === scaffolds.length) {
      return scaffolds.map((sc, idx) => {
        const blk = blocks[idx];
        const shortName = (sc.label || `篇目 ${idx === 0 ? "A" : "B"}`).replace(/填空$/, "").trim();
        return {
          subKey: `${drill.id}_pair_${idx}`,
          badge: `${shortName} 复述`,
          scaffoldLabel: sc.label || "",
          scaffoldText: sc.text || "",
          timer: { label: "5秒想+45秒复述", thinkSec: 5, speakSec: 45 },
          answerLabel: `揭晓${shortName}口语示范（先开口再点）`,
          good: blk.text || "",
          goodPrefix: blk.label ? `${blk.label}：` : "",
          readAloudTip: "合上原文试讲一遍；若卡壳，把这段示范大声念顺嘴 2 遍即达标。"
        };
      });
    }

    // 4. Dual Report + Metaphor drill (练03+05): split into Report subtask + Metaphor subtask!
    if (scaffolds.length === 2 && (demo.good || demo.bad) && demo.extra) {
      const [q1, q2] = splitDualPrompt(drill.prompt || "");
      const reportTimer = Array.isArray(drill.timerPresets) && drill.timerPresets[0]
        ? drill.timerPresets[0]
        : { label: "5秒想+30秒汇报", thinkSec: 5, speakSec: 30 };
      return [
        {
          subKey: `${drill.id}_report`,
          badge: "练 03 · 30 秒结论先行",
          question: q1,
          scaffoldLabel: scaffolds[0].label || "30 秒汇报填空",
          scaffoldText: scaffolds[0].text || "",
          timer: reportTimer,
          answerLabel: "揭晓 30 秒反面 vs 正面示范（先开口再点）",
          bad: demo.bad || "",
          good: demo.good || "",
          readAloudTip: "先说结论再给原因和做法，照着正面版大声念 2 遍找节奏。"
        },
        {
          subKey: `${drill.id}_metaphor`,
          badge: "练 05 · 大白话比喻",
          question: q2 || "试着用生活中的常见例子，把今天的核心概念讲给外行听：",
          scaffoldLabel: scaffolds[1].label || "大白话比喻填空",
          scaffoldText: scaffolds[1].text || "",
          timer: { label: "5秒想+30秒比喻", thinkSec: 5, speakSec: 30 },
          answerLabel: `揭晓${(demo.extra.label || "生活比喻").replace(/^💡\s*/, "")}示范（先开口再点）`,
          good: demo.extra.text || "",
          readAloudTip: "不堆术语，用菜市场或生活例子讲明白，顺口跟读 2 遍即可。"
        }
      ];
    }

    return null; // Single-question drill (e.g. 练02+04 impromptu with recorder) renders inline
  }

  /* ======================== RENDER STUDIO ======================== */
  function getActiveIssue() {
    if (!issues.length) return null;
    return issues.find((x) => x.issueNum === activeIssueNum) || issues[0];
  }

  function renderSaveButtonHtml(saveKey, savedKeys, label = "✦ 入原则库") {
    const isSaved = Array.isArray(savedKeys) && savedKeys.includes(saveKey);
    return `<button type="button" class="expr-save-btn${isSaved ? " is-saved" : ""}" data-expr-save-key="${escapeHtml(saveKey)}"${isSaved ? " disabled" : ""}>${isSaved ? "已入原则库 ✓" : escapeHtml(label)}</button>`;
  }

  function renderReadAloudCounterHtml(readKey, checklist) {
    const count = Math.max(0, Math.min(2, Number(checklist?.[readKey] || 0)));
    const done = count >= 2;
    const text = done ? "✓ 已跟读 2 遍达标" : count === 1 ? "再出声跟读 1 遍（1/2）" : "出声跟读打卡（0/2）";
    return `<button type="button" class="expr-read-btn${done ? " is-done" : ""}" data-read-key="${escapeHtml(readKey)}" data-read-count="${count}">${text}</button>`;
  }

  function syncStepMeter(issue) {
    const drills = Array.isArray(issue?.payload?.drills) ? issue.payload.drills : [];
    const checklist = issue?.checklist || {};
    const done = drills.filter((d) => Boolean(checklist[d.id])).length;
    const total = drills.length || 1;
    const pct = Math.round((done / total) * 100);
    const fill = $("expr-step-fill");
    const txt = $("expr-step-text");
    if (fill) fill.style.width = `${pct}%`;
    if (txt) txt.textContent = `${done}/${drills.length}`;
  }

  function renderStudio() {
    const panel = $("expression-studio-root");
    if (!panel) return;

    stopActiveTimer();
    stopActiveRecorder(true);
    revokeAudioUrls();

    if (!loaded) {
      panel.innerHTML = `<div class="expr-empty"><strong>正在轻拂书案，加载表达日课……</strong><p>从云端书房同步最新期数与练习进度。</p></div>`;
      return;
    }

    const issue = getActiveIssue();
    if (!issue) {
      panel.innerHTML = `
        <div class="expr-empty">
          <strong>表达日课书案暂空</strong>
          <p>每个工作日（周一至周五）上午 9:00 自动化任务会推送新一期训练到这里，届时打开书房即可直接开口练习。</p>
        </div>
      `;
      return;
    }

    const p = issue.payload || {};
    const savedKeys = issue.savedKeys || [];
    const checklist = issue.checklist || {};
    const numStr = String(issue.issueNum).padStart(2, "0");
    const completedCount = issues.filter((i) => i.completed).length;
    const drills = Array.isArray(p.drills) ? p.drills : [];
    const checkedDrills = drills.filter((d) => Boolean(checklist[d.id])).length;
    const stepPct = drills.length ? Math.round((checkedDrills / drills.length) * 100) : 0;

    const pillsHtml = issues
      .map((it) => {
        const active = it.issueNum === issue.issueNum;
        const n = String(it.issueNum).padStart(2, "0");
        const shortDate = (it.issueDate || "").slice(5);
        return `
          <button type="button" class="expr-issue-pill${active ? " is-active" : ""}" data-select-issue="${it.issueNum}">
            <span>#${n} · ${escapeHtml(shortDate)}</span>
            ${it.completed ? `<span class="expr-pill-check" aria-label="已落印">✓</span>` : ""}
          </button>
        `;
      })
      .join("");

    let relayHtml = "";
    if (p.yesterdayRelay) {
      const r = p.yesterdayRelay;
      const fromNum = r.fromIssueNum ? `接棒第 ${String(r.fromIssueNum).padStart(2, "0")} 期` : "上期接力启发";
      const insightKey = `relay_insight_${issue.issueNum}`;
      const storyKey = `relay_story_${issue.issueNum}`;
      relayHtml = `
        <section class="expr-card expr-relay-card" aria-label="昨日表达启发卡">
          <div class="expr-card-head">
            <div>
              <span class="expr-card-kicker">⓪ 30 秒 · 昨日回响笺（${escapeHtml(fromNum)}）</span>
              <h3 class="expr-card-title">先花半分钟热机，把昨天练的武器带进今天</h3>
            </div>
          </div>
          <div class="expr-relay-list">
            ${r.oneLineInsight ? `
              <div class="expr-relay-item">
                <div class="expr-relay-item-head">
                  <span class="expr-relay-label">沟通心法</span>
                  ${renderSaveButtonHtml(insightKey, savedKeys)}
                </div>
                <div>${escapeHtml(r.oneLineInsight)}</div>
              </div>` : ""}
            ${r.pattern ? `
              <div class="expr-relay-item">
                <div class="expr-relay-item-head"><span class="expr-relay-label">昨日句型（随口造 1 句）</span></div>
                <div><strong>${escapeHtml(r.pattern)}</strong></div>
              </div>` : ""}
            ${r.bestUpgrade ? `
              <div class="expr-relay-item">
                <div class="expr-relay-item-head"><span class="expr-relay-label">昨日高光换词</span></div>
                <div>${escapeHtml(r.bestUpgrade)}</div>
              </div>` : ""}
            ${r.storyHook ? `
              <div class="expr-relay-item">
                <div class="expr-relay-item-head">
                  <span class="expr-relay-label">昨日故事口诀</span>
                  ${renderSaveButtonHtml(storyKey, savedKeys)}
                </div>
                <div>${escapeHtml(r.storyHook)}</div>
              </div>` : ""}
          </div>
        </section>
      `;
    }

    let weeklySheetHtml = "";
    if (p.weeklyCheatSheet && typeof p.weeklyCheatSheet === "object") {
      const ws = p.weeklyCheatSheet;
      const items = Array.isArray(ws.lines) ? ws.lines : [];
      weeklySheetHtml = `
        <section class="expr-card expr-relay-card" aria-label="本周弹药库小抄">
          <div class="expr-card-head">
            <div>
              <span class="expr-card-kicker">✦ 每周弹药库小抄</span>
              <h3 class="expr-card-title">${escapeHtml(ws.title || "这周最顺手的表达装备")}</h3>
            </div>
          </div>
          ${items.map((line) => `<p class="expr-para">${escapeHtml(line)}</p>`).join("")}
          ${ws.reviewTip ? `<div class="expr-minimal-strip">${escapeHtml(ws.reviewTip)}</div>` : ""}
        </section>
      `;
    }

    const articles = Array.isArray(p.articles) ? p.articles : [];
    const allVeiled = articles.length > 0 && articles.every((_, idx) => veiledArticles.has(`${issue.issueNum}_${idx}`));
    const articlesHtml = articles.length
      ? `
        <section class="expr-card" aria-label="案头双篇素材">
          <div class="expr-card-head">
            <div>
              <span class="expr-card-kicker">① 案头双篇（2 分钟 · 顺着标签快读，别抠字眼）</span>
              <h3 class="expr-card-title">读完点右侧「遮住原文」，直接靠记忆开口复述</h3>
            </div>
            <button type="button" class="btn-ghost-sm" data-veil-all-trigger>
              ${allVeiled ? "掀开全部原文" : "遮住原文 · 开始复述"}
            </button>
          </div>
          <div class="expr-articles-grid">
            ${articles
              .map((art, idx) => {
                const vKey = `${issue.issueNum}_${idx}`;
                const isVeiled = veiledArticles.has(vKey);
                const href = safeUrl(art.url);
                const storySaveKey = art.kind === "story" ? `story_${issue.issueNum}` : "";
                const paras = Array.isArray(art.paragraphs) ? art.paragraphs : [];
                return `
                  <article class="expr-card expr-article-card">
                    <div class="expr-card-head" style="margin-bottom:0.2rem;">
                      <div>
                        <span class="expr-card-kicker">${escapeHtml(art.badge || (art.kind === "story" ? "篇目 B · 故事弹药库" : "篇目 A · 新闻评论"))}</span>
                        <h4 class="expr-card-title">${escapeHtml(art.title || "")}</h4>
                      </div>
                      <div style="display:flex;gap:0.35rem;align-items:center;">
                        ${storySaveKey ? renderSaveButtonHtml(storySaveKey, savedKeys, "✦ 存故事弹药") : ""}
                        <button type="button" class="text-btn" data-toggle-veil="${escapeHtml(vKey)}">${isVeiled ? "掀开" : "遮住"}</button>
                      </div>
                    </div>
                    <div class="expr-article-source">
                      <span>${escapeHtml(art.source || "")}</span>
                      ${href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">查看原文 ↗</a>` : ""}
                    </div>
                    <div class="expr-article-body-wrap${isVeiled ? " is-veiled" : ""}" data-veil-wrap="${escapeHtml(vKey)}">
                      <div class="expr-article-body">
                        ${paras
                          .map(
                            (pr) => `
                              <p class="expr-para">
                                ${pr.tag ? `<span class="expr-para-tag">${escapeHtml(pr.tag)}</span>` : ""}
                                ${escapeHtml(pr.text || "")}
                              </p>
                            `
                          )
                          .join("")}
                      </div>
                      <div class="expr-veil-overlay" ${isVeiled ? "" : "hidden"}>
                        <p>原文已轻遮 · 试着用自己的话说出主干</p>
                        <button type="button" class="btn-ghost-sm" data-toggle-veil="${escapeHtml(vKey)}">掀开原文对照</button>
                      </div>
                    </div>
                  </article>
                `;
              })
              .join("")}
          </div>
        </section>
      `
      : "";

    let weaponHtml = "";
    if (p.dailyWeapon) {
      const w = p.dailyWeapon;
      const patternKey = `pattern_${issue.issueNum}`;
      const upgrades = Array.isArray(w.upgrades) ? w.upgrades : [];
      weaponHtml = `
        <section class="expr-card" aria-label="今日唯一武器">
          <div class="expr-card-head">
            <div>
              <span class="expr-card-kicker">② 今日唯一武器（1 分钟 · 专治词穷，后面答题故意用上它）</span>
              <h3 class="expr-card-title">每天只死磕 1 个万能句型 + 3 组日常换词</h3>
            </div>
          </div>
          ${w.pattern ? `
            <div class="expr-pattern-box">
              <div>
                <div class="expr-pattern-text">${escapeHtml(w.pattern)}</div>
                ${w.patternTip ? `<div style="font-size:0.79rem;color:var(--muted);margin-top:0.22rem;">${escapeHtml(w.patternTip)}</div>` : ""}
              </div>
              ${renderSaveButtonHtml(patternKey, savedKeys, "✦ 句型入原则库")}
            </div>
          ` : ""}
          <div class="expr-upgrades-list">
            ${upgrades
              .map((u, idx) => {
                const uKey = `upgrade_${issue.issueNum}_${idx}`;
                if (u.kind === "detail4") {
                  return `
                    <div class="expr-upgrade-row is-detail4">
                      <div class="expr-detail4-head">
                        <span class="expr-relay-label">4 镜头白描专练 · 删空洞形容词 → 补场景 / 神态 / 原话 / 内心</span>
                        ${renderSaveButtonHtml(uKey, savedKeys)}
                      </div>
                      <div class="expr-upgrade-before">原话：${escapeHtml(u.before || "")}</div>
                      <div class="expr-upgrade-after">白描：${formatDetail4Text(u.after || "")}</div>
                    </div>
                  `;
                }
                return `
                  <div class="expr-upgrade-row">
                    <div class="expr-upgrade-before">卡壳常说：${escapeHtml(u.before || "")}</div>
                    <div class="expr-upgrade-arrow" aria-hidden="true">→</div>
                    <div class="expr-upgrade-after">${escapeHtml(u.after || "")}</div>
                    <div>${renderSaveButtonHtml(uKey, savedKeys)}</div>
                  </div>
                `;
              })
              .join("")}
          </div>
        </section>
      `;
    }

    const drillsHtml = drills
      .map((drill) => {
        const isDone = Boolean(checklist[drill.id]);
        const subtasks = buildSubtasksForDrill(drill);
        const isRetell = drill.id === "d_retell";

        // Card-level header controls: for multi-subtask drills, timers live right on EACH subtask!
        // For 练01, place a synced veil toggle button right on the header so users don't scroll back up!
        let headerControlsHtml = "";
        if (isRetell && articles.length) {
          headerControlsHtml = `
            <button type="button" class="btn-ghost-sm" data-veil-all-trigger>
              ${allVeiled ? "掀开上方原文" : "一键遮住上方原文"}
            </button>
          `;
        } else if (!subtasks) {
          const presets = Array.isArray(drill.timerPresets) ? drill.timerPresets : [];
          headerControlsHtml = presets
            .map(
              (pr, pIdx) => `
                <button
                  type="button"
                  class="expr-timer-pill"
                  data-timer-key="${escapeHtml(`${drill.id}_${pIdx}`)}"
                  data-think-sec="${Number(pr.thinkSec || 0)}"
                  data-speak-sec="${Number(pr.speakSec || 30)}"
                  data-default-label="⏱ ${escapeHtml(pr.label || `${pr.speakSec || 30}秒`)}"
                >⏱ ${escapeHtml(pr.label || `${pr.speakSec || 30}秒`)}</button>
              `
            )
            .join("");
        }

        // Case A: Multi-subtask paired blocks (练01, 练03+05, 练06) — EACH question immediately followed by ITS OWN answer!
        if (subtasks && subtasks.length) {
          const showTopPrompt = isRetell && drill.prompt;
          const subtasksHtml = subtasks
            .map((st) => {
              const timerHtml = st.timer
                ? `
                  <button
                    type="button"
                    class="expr-timer-pill expr-timer-sm"
                    data-timer-key="${escapeHtml(st.subKey)}"
                    data-think-sec="${Number(st.timer.thinkSec || 0)}"
                    data-speak-sec="${Number(st.timer.speakSec || 30)}"
                    data-default-label="⏱ ${escapeHtml(st.timer.label || `${st.timer.speakSec || 30}秒`)}"
                  >⏱ ${escapeHtml(st.timer.label || `${st.timer.speakSec || 30}秒`)}</button>
                `
                : "";

              const readKey = `read_${st.subKey}`;
              return `
                <div class="expr-subtask" data-subtask="${escapeHtml(st.subKey)}">
                  <div class="expr-subtask-head">
                    <span class="expr-subtask-badge">${escapeHtml(st.badge)}</span>
                    ${timerHtml}
                  </div>
                  ${st.question ? `<p class="expr-subtask-q">${escapeHtml(st.question)}</p>` : ""}
                  ${st.scaffoldText ? `
                    <div class="expr-scaffold-box">
                      ${st.scaffoldLabel ? `<span class="expr-scaffold-label">${escapeHtml(st.scaffoldLabel)}</span>` : ""}
                      <div>${formatScaffoldText(st.scaffoldText)}</div>
                    </div>
                  ` : ""}
                  ${st.starter ? `<div class="expr-qa-starter"><strong>救场首句：</strong>${formatScaffoldText(st.starter)}</div>` : ""}
                  <details class="expr-disclosure">
                    <summary>${escapeHtml(st.answerLabel || "揭晓本题口语示范（先开口再点）")}</summary>
                    <div class="expr-disclosure-body">
                      ${st.subtext ? `<div class="expr-demo-subtext"><strong>要点拆解：</strong>${escapeHtml(st.subtext)}</div>` : ""}
                      ${st.bad ? `<div class="expr-demo-bad"><strong>反面拖沓版：</strong>${escapeHtml(st.bad)}</div>` : ""}
                      ${st.good ? `<div class="expr-demo-good">${st.goodPrefix ? `<strong>${escapeHtml(st.goodPrefix)}</strong>` : ""}${escapeHtml(st.good)}</div>` : ""}
                      <div class="expr-demo-foot">
                        <span class="expr-read-tip">${escapeHtml(st.readAloudTip || "卡壳说不顺完全正常，把示范大声念顺嘴 2 遍即达标。")}</span>
                        ${renderReadAloudCounterHtml(readKey, checklist)}
                      </div>
                    </div>
                  </details>
                </div>
              `;
            })
            .join("");

          return `
            <section class="expr-card expr-drill-card${isDone ? " is-done" : ""}" data-drill-card="${escapeHtml(drill.id)}">
              <div class="expr-drill-head">
                <label class="expr-drill-check-label">
                  <input type="checkbox" data-drill-check="${escapeHtml(drill.id)}"${isDone ? " checked" : ""}>
                  <div>
                    <span class="expr-card-kicker">${escapeHtml(drill.step || "练习")}</span>
                    <h4 class="expr-card-title">${escapeHtml(drill.title || "")}</h4>
                  </div>
                </label>
                <div class="expr-drill-controls">${headerControlsHtml}</div>
              </div>
              ${showTopPrompt ? `<p class="expr-drill-prompt">${escapeHtml(drill.prompt)}</p>` : ""}
              <div class="expr-subtasks-list">${subtasksHtml}</div>
            </section>
          `;
        }

        // Case B: Single-question drill (练02+04 impromptu + local voice recorder)
        const scaffoldsHtml = (Array.isArray(drill.scaffolds) ? drill.scaffolds : [])
          .map(
            (sc) => `
              <div class="expr-scaffold-box">
                ${sc.label ? `<span class="expr-scaffold-label">${escapeHtml(sc.label)}</span>` : ""}
                <div>${formatScaffoldText(sc.text || "")}</div>
              </div>
            `
          )
          .join("");

        let recorderHtml = "";
        if (drill.hasRecorder) {
          const weeklyChecked = Boolean(checklist.weekly_focus_done);
          const noteVal = typeof checklist.reflection_note === "string" ? checklist.reflection_note : "";
          recorderHtml = `
            <div class="expr-recorder-box" id="expr-recorder-box">
              <div class="expr-rec-top">
                <button type="button" class="expr-rec-btn" id="expr-rec-toggle-btn">
                  <span class="expr-rec-dot" aria-hidden="true"></span>
                  <span id="expr-rec-btn-label">开始原地录音</span>
                </button>
                <span class="expr-rec-privacy">音频仅存本机浏览器 · 不上传云端</span>
              </div>
              <div id="expr-rec-status" class="expr-rec-privacy" hidden></div>
              <div class="expr-audio-deck" id="expr-audio-deck"></div>
              <label class="expr-weekly-check">
                <input type="checkbox" id="expr-weekly-focus-cb"${weeklyChecked ? " checked" : ""}>
                <span><strong>本周回听唯一焦点：</strong>${escapeHtml(issue.weeklyFocus || "少说“嗯、啊、然后、就是、那个”（想词时大方停顿 1 秒）")}</span>
              </label>
              <textarea
                id="expr-reflection-note"
                class="expr-note-input"
                placeholder="可选：把手机语音转文字贴这里扫一眼逻辑断层，或随手记一句今天最顺口的表达……"
                maxlength="1200"
              >${escapeHtml(noteVal)}</textarea>
            </div>
          `;
        }

        let demoHtml = "";
        if (drill.demo) {
          const d = drill.demo;
          const readKey = `read_${drill.id}`;
          demoHtml = `
            <details class="expr-disclosure">
              <summary>揭晓 1 分钟口语示范与跟读参考（先录音再点）</summary>
              <div class="expr-disclosure-body">
                ${d.bad ? `<div class="expr-demo-bad"><strong>反面拖沓版：</strong>${escapeHtml(d.bad)}</div>` : ""}
                ${d.good ? `<div class="expr-demo-good"><strong>正面利落版：</strong>${escapeHtml(d.good)}</div>` : ""}
                <div class="expr-demo-foot">
                  <span class="expr-read-tip">${escapeHtml(d.readAloudTip || "卡壳说不顺完全正常，把上面示范大声念顺嘴 2 遍即达标。")}</span>
                  ${renderReadAloudCounterHtml(readKey, checklist)}
                </div>
              </div>
            </details>
          `;
        }

        return `
          <section class="expr-card expr-drill-card${isDone ? " is-done" : ""}" data-drill-card="${escapeHtml(drill.id)}">
            <div class="expr-drill-head">
              <label class="expr-drill-check-label">
                <input type="checkbox" data-drill-check="${escapeHtml(drill.id)}"${isDone ? " checked" : ""}>
                <div>
                  <span class="expr-card-kicker">${escapeHtml(drill.step || "练习")}</span>
                  <h4 class="expr-card-title">${escapeHtml(drill.title || "")}</h4>
                </div>
              </label>
              <div class="expr-drill-controls">${headerControlsHtml}</div>
            </div>
            ${drill.prompt ? `<p class="expr-drill-prompt">${escapeHtml(drill.prompt)}</p>` : ""}
            ${scaffoldsHtml}
            ${recorderHtml}
            ${demoHtml}
          </section>
        `;
      })
      .join("");

    const stampBarHtml = `
      <div class="expr-stamp-bar">
        <div class="expr-stamp-copy">
          <strong>${issue.completed ? `第 ${numStr} 期已完成落印` : `练完（或跟读完 2 遍示范）即可今日落印`}</strong>
          <span>本期进度 ${checkedDrills}/${drills.length} · 累计落印 ${completedCount}/${issues.length} 期 · 落印后自动点亮书房「表达日课」印章</span>
        </div>
        <button type="button" class="expr-stamp-btn${issue.completed ? " is-stamped" : ""}" id="expr-stamp-btn">
          <span>${issue.completed ? "✓ 已落表达印章（可撤销）" : "印 · 今日表达落印"}</span>
        </button>
      </div>
    `;

    panel.innerHTML = `
      <div class="expr-studio">
        <div class="expr-switcher-bar">
          <div class="expr-issue-pills" role="tablist" aria-label="往期表达日课切换">${pillsHtml}</div>
          <div class="expr-progress-meta">
            ${issue.stageLabel ? `<span class="expr-stage-badge">${escapeHtml(issue.stageLabel)}</span>` : ""}
            <span class="expr-step-meter" title="本期练习步进">
              <span class="expr-step-track"><span class="expr-step-fill" id="expr-step-fill" style="width:${stepPct}%"></span></span>
              <span id="expr-step-text">${checkedDrills}/${drills.length}</span>
            </span>
          </div>
        </div>

        <header class="expr-hero">
          <div class="expr-hero-kicker">第 ${numStr} 期 · ${escapeHtml(issue.issueDate)}</div>
          <h3 class="expr-hero-title">${escapeHtml(issue.title)}</h3>
          <div class="expr-hero-meta">
            ${issue.themeCategory ? `<span>主题：${escapeHtml(issue.themeCategory)}</span>` : ""}
            <span>全程 12–15 分钟</span>
            ${issue.weeklyFocus ? `<span>${escapeHtml(issue.weeklyFocus)}</span>` : ""}
          </div>
          ${p.minimalPlan ? `<div class="expr-minimal-strip"><strong>5 分钟保底方案：</strong>${escapeHtml(p.minimalPlan)}</div>` : ""}
        </header>

        ${weeklySheetHtml}
        ${relayHtml}
        ${articlesHtml}
        ${weaponHtml}
        <div class="expr-drills-stack">${drillsHtml}</div>
        ${stampBarHtml}
      </div>
    `;

    bindStudioEvents(issue);
    hydrateLocalAudioDeck(issue);
  }

  /* ======================== EVENT WIRING ======================== */
  function bindStudioEvents(issue) {
    const panel = $("expression-studio-root");
    if (!panel) return;
    const p = issue.payload || {};

    panel.querySelectorAll("[data-select-issue]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const num = Number(btn.dataset.selectIssue);
        if (num && num !== activeIssueNum) {
          flushPendingNote();
          activeIssueNum = num;
          renderStudio();
        }
      });
    });

    // Synced veil-all triggers (both in 案头双篇 header and 练01 header)
    panel.querySelectorAll("[data-veil-all-trigger]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const arts = Array.isArray(p.articles) ? p.articles : [];
        const allVeiled = arts.every((_, idx) => veiledArticles.has(`${issue.issueNum}_${idx}`));
        arts.forEach((_, idx) => {
          const key = `${issue.issueNum}_${idx}`;
          if (allVeiled) veiledArticles.delete(key);
          else veiledArticles.add(key);
        });
        syncVeilDom(issue);
      });
    });

    panel.querySelectorAll("[data-toggle-veil]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.toggleVeil;
        if (veiledArticles.has(key)) veiledArticles.delete(key);
        else veiledArticles.add(key);
        syncVeilDom(issue);
      });
    });

    panel.querySelectorAll("[data-expr-save-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.exprSaveKey;
        const spec = resolveInsightPayload(key, issue);
        if (spec) saveItemToInsights({ ...spec, saveKey: key, issue, btnEl: btn });
      });
    });

    panel.querySelectorAll("[data-timer-key]").forEach((btn) => {
      btn.addEventListener("click", () => handleTimerToggle(btn));
    });

    // Read-aloud 2x counter pills
    panel.querySelectorAll("[data-read-key]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const key = btn.dataset.readKey;
        const prev = Number(btn.dataset.readCount || 0);
        const next = prev >= 2 ? 0 : prev + 1;
        btn.dataset.readCount = String(next);
        btn.classList.toggle("is-done", next >= 2);
        btn.textContent = next >= 2 ? "✓ 已跟读 2 遍达标" : next === 1 ? "再出声跟读 1 遍（1/2）" : "出声跟读打卡（0/2）";
        if (next === 2) playSoftChime(659.25, 0.16);
        issue.checklist = { ...(issue.checklist || {}), [key]: next };
        await patchIssueProgress(issue.issueNum, { checklist: { [key]: next } });
      });
    });

    panel.querySelectorAll("[data-drill-check]").forEach((cb) => {
      cb.addEventListener("change", async () => {
        const drillId = cb.dataset.drillCheck;
        const done = cb.checked;
        const card = cb.closest("[data-drill-card]");
        card?.classList.toggle("is-done", done);
        issue.checklist = { ...(issue.checklist || {}), [drillId]: done };
        syncStepMeter(issue);
        await patchIssueProgress(issue.issueNum, { checklist: { [drillId]: done } });
      });
    });

    $("expr-weekly-focus-cb")?.addEventListener("change", async (ev) => {
      await patchIssueProgress(issue.issueNum, { checklist: { weekly_focus_done: Boolean(ev.target.checked) } });
    });

    $("expr-reflection-note")?.addEventListener("input", (ev) => {
      const val = ev.target.value;
      pendingNoteIssueNum = issue.issueNum;
      pendingNoteVal = val;
      issue.checklist = { ...(issue.checklist || {}), reflection_note: val };
      if (noteSaveTimer) window.clearTimeout(noteSaveTimer);
      noteSaveTimer = window.setTimeout(() => {
        noteSaveTimer = null;
        if (pendingNoteIssueNum === issue.issueNum) {
          pendingNoteIssueNum = null;
          pendingNoteVal = null;
        }
        patchIssueProgress(issue.issueNum, { checklist: { reflection_note: val } });
      }, 900);
    });

    $("expr-rec-toggle-btn")?.addEventListener("click", () => toggleLocalRecorder(issue));

    $("expr-stamp-btn")?.addEventListener("click", async () => {
      const btn = $("expr-stamp-btn");
      if (!btn) return;
      btn.disabled = true;
      const nextCompleted = !issue.completed;
      const res = await patchIssueProgress(issue.issueNum, {
        completed: nextCompleted,
        logDate: bridge()?.getTodayStr?.()
      });
      if (res) {
        if (nextCompleted) {
          playSoftChime(659.25, 0.25);
          bridge()?.showToast?.("表达日课已落印，已同步点亮今日「表达日课」印章");
        } else {
          bridge()?.showToast?.("已取消本期落印状态");
        }
        renderStudio();
      } else {
        btn.disabled = false;
      }
    });
  }

  function syncVeilDom(issue) {
    const panel = $("expression-studio-root");
    if (!panel) return;
    const arts = Array.isArray(issue.payload?.articles) ? issue.payload.articles : [];
    const allVeiled = arts.length > 0 && arts.every((_, idx) => veiledArticles.has(`${issue.issueNum}_${idx}`));

    panel.querySelectorAll("[data-veil-all-trigger]").forEach((btn, idx) => {
      if (idx === 0) btn.textContent = allVeiled ? "掀开全部原文" : "遮住原文 · 开始复述";
      else btn.textContent = allVeiled ? "掀开上方原文" : "一键遮住上方原文";
    });

    arts.forEach((_, idx) => {
      const key = `${issue.issueNum}_${idx}`;
      const isVeiled = veiledArticles.has(key);
      const wrap = panel.querySelector(`[data-veil-wrap="${CSS.escape(key)}"]`);
      if (wrap) {
        wrap.classList.toggle("is-veiled", isVeiled);
        const overlay = wrap.querySelector(".expr-veil-overlay");
        if (overlay) overlay.hidden = !isVeiled;
      }
      panel.querySelectorAll(`button.text-btn[data-toggle-veil="${CSS.escape(key)}"]`).forEach((b) => {
        b.textContent = isVeiled ? "掀开" : "遮住";
      });
    });
  }

  function resolveInsightPayload(key, issue) {
    const p = issue.payload || {};
    if (key === `pattern_${issue.issueNum}` && p.dailyWeapon?.pattern) {
      return {
        title: `表达句型：${p.dailyWeapon.pattern}`,
        content: `万能口语胶水句型：${p.dailyWeapon.pattern}\n\n适用场景：${issue.themeCategory || "日常与职场表达"}\n当期例题：${issue.title}`,
        category: "principle",
        tags: ["万能句型"]
      };
    }
    if (key === `story_${issue.issueNum}`) {
      const storyArt = (p.articles || []).find((a) => a.kind === "story");
      if (storyArt) {
        const hook = p.takeawayForNext?.storyHook || "";
        const summaryText = (storyArt.paragraphs || []).map((x) => (x.tag ? `【${x.tag}】${x.text}` : x.text)).join("\n");
        return {
          title: `故事弹药：${storyArt.title}`,
          content: `${hook ? `调用口诀：${hook}\n\n` : ""}${summaryText}`,
          category: "mental_model",
          tags: ["故事弹药"]
        };
      }
    }
    if (key === `relay_insight_${issue.issueNum}` && p.yesterdayRelay?.oneLineInsight) {
      return {
        title: "沟通心法 · 表达启发",
        content: p.yesterdayRelay.oneLineInsight,
        category: "principle",
        tags: ["沟通心法"]
      };
    }
    if (key === `relay_story_${issue.issueNum}` && p.yesterdayRelay?.storyHook) {
      return {
        title: "故事调用口诀",
        content: p.yesterdayRelay.storyHook,
        category: "mental_model",
        tags: ["故事弹药"]
      };
    }
    const upgMatch = key.match(/^upgrade_\d+_(\d+)$/);
    if (upgMatch && Array.isArray(p.dailyWeapon?.upgrades)) {
      const item = p.dailyWeapon.upgrades[Number(upgMatch[1])];
      if (item) {
        return {
          title: item.kind === "detail4" ? "4 镜头白描示范" : "词穷替换 · 更利落表达",
          content: `原话（易卡壳）：${item.before}\n\n升级表达：${item.after}`,
          category: "principle",
          tags: [item.kind === "detail4" ? "白描细节" : "词穷替换"]
        };
      }
    }
    return null;
  }

  /* ======================== QUIET COUNTDOWN TIMER ======================== */
  function resetAllTimerButtons() {
    const panel = $("expression-studio-root");
    if (!panel) return;
    panel.querySelectorAll("[data-timer-key]").forEach((btn) => {
      btn.classList.remove("is-thinking", "is-speaking", "is-finished");
      btn.textContent = btn.dataset.defaultLabel || "⏱ 计时";
    });
  }

  function handleTimerToggle(btn) {
    const key = btn.dataset.timerKey;
    if (activeTimerKey === key) {
      stopActiveTimer();
      resetAllTimerButtons();
      return;
    }

    stopActiveTimer();
    resetAllTimerButtons();
    activeTimerKey = key;

    let thinkLeft = Math.max(0, Number(btn.dataset.thinkSec || 0));
    let speakLeft = Math.max(5, Number(btn.dataset.speakSec || 30));

    const tickRender = () => {
      if (thinkLeft > 0) {
        btn.classList.add("is-thinking");
        btn.classList.remove("is-speaking", "is-finished");
        btn.textContent = `思考 ${thinkLeft}s · 点此停`;
      } else if (speakLeft > 0) {
        btn.classList.remove("is-thinking", "is-finished");
        btn.classList.add("is-speaking");
        btn.textContent = `开口 ${formatSec(speakLeft)} · 点此停`;
      } else {
        btn.classList.remove("is-thinking", "is-speaking");
        btn.classList.add("is-finished");
        btn.textContent = "✓ 时间到 · 点此重来";
      }
    };

    tickRender();
    timerInterval = window.setInterval(() => {
      if (thinkLeft > 0) {
        thinkLeft -= 1;
        if (thinkLeft === 0) playSoftChime(523.25, 0.16);
        tickRender();
      } else if (speakLeft > 0) {
        speakLeft -= 1;
        if (speakLeft === 0) {
          playSoftChime(783.99, 0.28);
          tickRender();
          stopActiveTimer();
          return;
        }
        tickRender();
      }
    }, 1000);
  }

  /* ======================== LOCAL VOICE RECORDER + DAY 1 DECK ======================== */
  function pickSupportedMimeType() {
    if (typeof window.MediaRecorder !== "function") return "";
    const candidates = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4",
      "audio/ogg;codecs=opus"
    ];
    for (const mime of candidates) {
      try {
        if (window.MediaRecorder.isTypeSupported(mime)) return mime;
      } catch {}
    }
    return "";
  }

  async function toggleLocalRecorder(issue) {
    const btn = $("expr-rec-toggle-btn");
    const label = $("expr-rec-btn-label");
    const status = $("expr-rec-status");
    if (!btn || !label) return;

    if (mediaRecorder && mediaRecorder.state === "recording") {
      stopActiveRecorder(false);
      btn.classList.remove("is-recording");
      label.textContent = "重新录音";
      return;
    }

    if (isStartingRecorder) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof window.MediaRecorder !== "function") {
      if (status) {
        status.hidden = false;
        status.textContent = "当前浏览器暂不支持网页直录，可直接用手机系统录音机录完回听。";
      }
      return;
    }

    isStartingRecorder = true;
    btn.disabled = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Abort cleanly if user left Expression view or logged out while permission prompt was open
      if (!bridge()?.state?.authenticated || bridge()?.state?.activeView !== "expression") {
        stream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
        return;
      }
      activeStream = stream;
      const mimeType = pickSupportedMimeType();
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const chunks = [];
      let sessionSec = 0;
      mediaRecorder = rec;
      recordedChunks = chunks;
      recSeconds = 0;

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      rec.onstop = async () => {
        const finalSec = sessionSec;
        const blobType = rec.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunks, { type: blobType });
        chunks.length = 0;
        if (recordedChunks === chunks) recordedChunks = [];
        stream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
        if (activeStream === stream) activeStream = null;
        if (mediaRecorder === rec) mediaRecorder = null;
        if (blob.size > 0) {
          try {
            await saveAudioClip(`issue_${issue.issueNum}`, blob, {
              durationSec: finalSec,
              issueNum: issue.issueNum,
              issueDate: issue.issueDate
            });
            const existingDay1 = await getAudioClip("day1_baseline");
            if (!existingDay1) {
              await saveAudioClip("day1_baseline", blob, {
                durationSec: finalSec,
                issueNum: issue.issueNum,
                issueDate: issue.issueDate
              });
              bridge()?.showToast?.("首条录音已自动留作「Day 1 原始对照档」，7 天后回来对比听进步！");
            } else {
              bridge()?.showToast?.("录音已存于本机，点下方播放器回听自检");
            }
          } catch {
            bridge()?.showToast?.("本地音频保存失败（浏览器隐私模式可能限制存储）");
          }
          await hydrateLocalAudioDeck(issue);
        }
      };

      rec.start(250);
      btn.classList.add("is-recording");
      label.textContent = "正在录音 0s（点此停止）";
      if (status) status.hidden = true;

      recTimer = window.setInterval(() => {
        sessionSec += 1;
        recSeconds = sessionSec;
        if (label) label.textContent = `正在录音 ${formatSec(sessionSec)}（点此停止）`;
        if (sessionSec >= 180) {
          stopActiveRecorder(false);
          btn.classList.remove("is-recording");
          label.textContent = "重新录音";
        }
      }, 1000);
    } catch {
      stopActiveRecorder(true);
      if (status) {
        status.hidden = false;
        status.textContent = "未能获取麦克风权限（请在浏览器地址栏允许麦克风，或先用手机系统录音机练习）。";
      }
    } finally {
      isStartingRecorder = false;
      btn.disabled = false;
    }
  }

  async function hydrateLocalAudioDeck(issue) {
    const deck = $("expr-audio-deck");
    if (!deck) return;
    const mySeq = ++audioDeckSeq;
    revokeAudioUrls();

    const [currentClip, day1Clip] = await Promise.all([
      getAudioClip(`issue_${issue.issueNum}`),
      getAudioClip("day1_baseline")
    ]);
    if (mySeq !== audioDeckSeq || activeIssueNum !== issue.issueNum) return;

    if (!currentClip && !day1Clip) {
      deck.innerHTML = "";
      return;
    }

    const parts = [];
    if (currentClip?.blob) {
      const url = URL.createObjectURL(currentClip.blob);
      activeObjectUrls.push(url);
      parts.push(`
        <div class="expr-audio-slot">
          <div class="expr-audio-slot-head">
            <span>本期录音（${formatSec(currentClip.durationSec)}）</span>
            <div style="display:flex;gap:0.4rem;">
              <button type="button" class="text-btn" id="expr-pin-day1-btn">设为 Day 1 对照</button>
              <button type="button" class="text-btn" id="expr-del-cur-audio-btn">删除</button>
            </div>
          </div>
          <audio controls preload="metadata" src="${url}"></audio>
        </div>
      `);
    }

    if (day1Clip?.blob) {
      const url1 = URL.createObjectURL(day1Clip.blob);
      activeObjectUrls.push(url1);
      const dayLabel = day1Clip.issueNum ? `第 ${String(day1Clip.issueNum).padStart(2, "0")} 期` : "最初档";
      parts.push(`
        <div class="expr-audio-slot is-day1">
          <div class="expr-audio-slot-head">
            <span>Day 1 原始对照档（${escapeHtml(dayLabel)} · ${formatSec(day1Clip.durationSec)}）</span>
            <button type="button" class="text-btn" id="expr-del-day1-audio-btn">移除</button>
          </div>
          <audio controls preload="metadata" src="${url1}"></audio>
        </div>
      `);
    }

    deck.innerHTML = parts.join("");

    $("expr-pin-day1-btn")?.addEventListener("click", async () => {
      if (!currentClip?.blob) return;
      await saveAudioClip("day1_baseline", currentClip.blob, {
        durationSec: currentClip.durationSec,
        issueNum: issue.issueNum,
        issueDate: issue.issueDate
      });
      bridge()?.showToast?.("已更新为「Day 1 原始对照档」");
      await hydrateLocalAudioDeck(issue);
    });

    $("expr-del-cur-audio-btn")?.addEventListener("click", async () => {
      await deleteAudioClip(`issue_${issue.issueNum}`);
      await hydrateLocalAudioDeck(issue);
    });

    $("expr-del-day1-audio-btn")?.addEventListener("click", async () => {
      await deleteAudioClip("day1_baseline");
      await hydrateLocalAudioDeck(issue);
    });
  }

  /* ======================== PUBLIC NAVIGATION & LIFECYCLE ======================== */
  async function openExpressionStudio(targetIssueNum = null) {
    const b = bridge();
    if (!b) return;
    flushPendingNote();
    if (targetIssueNum) activeIssueNum = Number(targetIssueNum);
    isOpeningStudio = true;
    try {
      b.switchView("expression");
      if (!loaded) {
        renderStudio();
        await loadIssues(false);
      }
      if (targetIssueNum && issues.some((x) => x.issueNum === Number(targetIssueNum))) {
        activeIssueNum = Number(targetIssueNum);
      }
      if (b.state?.activeView === "expression") {
        renderStudio();
      }
    } finally {
      isOpeningStudio = false;
    }
  }

  function handleDeepLinkHash() {
    const hash = window.location.hash || "";
    const match = hash.match(/^#(?:vault\/)?expression(?:\/(\d+))?$/i);
    if (!match) return false;
    const issueNum = match[1] ? Number(match[1]) : null;
    openExpressionStudio(issueNum);
    return true;
  }

  function bindGlobalButtons() {
    $("expr-refresh-btn")?.addEventListener("click", async () => {
      const btn = $("expr-refresh-btn");
      if (btn) btn.disabled = true;
      await loadIssues(true);
      renderStudio();
      if (btn) btn.disabled = false;
      bridge()?.showToast?.("表达日课已同步最新期数");
    });

    window.addEventListener("hashchange", () => {
      if (bridge()?.state?.authenticated) handleDeepLinkHash();
    });
  }

  document.addEventListener("DOMContentLoaded", bindGlobalButtons);

  window.StudyExpression = {
    onBootstrap(bootSummary) {
      summary = bootSummary || null;
      updateBadges();
      renderTodayBanner();
      if (!handleDeepLinkHash() && bridge()?.state?.activeView === "expression") {
        loadIssues(false).then(renderStudio);
      }
    },
    onViewChange(viewName) {
      if (viewName === "expression") {
        if (isOpeningStudio) return;
        if (loaded) {
          renderStudio();
          return;
        }
        renderStudio();
        loadIssues(false).then(() => {
          if (bridge()?.state?.activeView === "expression") renderStudio();
        });
      } else {
        flushPendingNote();
        stopActiveTimer();
        stopActiveRecorder(true);
      }
    },
    openStudio: openExpressionStudio,
    resetSession() {
      clearPendingNote();
      audioDeckSeq += 1;
      isStartingRecorder = false;
      isOpeningStudio = false;
      issuePatchQueues.clear();
      stopActiveTimer();
      stopActiveRecorder(true);
      revokeAudioUrls();
      issues = [];
      summary = null;
      loaded = false;
      loadingPromise = null;
      activeIssueNum = null;
      veiledArticles.clear();
      const banner = $("expression-today-banner");
      if (banner) {
        banner.hidden = true;
        banner.innerHTML = "";
      }
      const panel = $("expression-studio-root");
      if (panel) panel.innerHTML = "";
      updateBadges();
    }
  };
})();
