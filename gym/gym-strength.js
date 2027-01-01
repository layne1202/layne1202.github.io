/**
 * 栖光运动间 · OpenGym 力量训练、计划室 & Google Drive 云盘镜像引擎
 * - 双人角色独立训练计划与动作 PR（振国偏自由重量力量；娜娜偏体态改善/自重/轻塑形）
 * - 自动预填上次训练重量/次数、热身/递减/力竭组、组间休息倒计时、Wake Lock 屏幕常亮、实时 PR 检测
 * - D1 实时读写 + 完赛自动联动运动间打卡与小屋聊天 + 后台异步镜像到 Google 云盘 (/KineticWorkouts/opengym-strength.json)
 */
(function () {
  "use strict";

  const API_BASE = "/api/journal/withnana/gym/strength";
  const CACHE_PREFIX = "kr-og-strength-v1:";
  const DRAFT_PREFIX = "kr-og-active-draft-v1:";

  const MUSCLE_LABELS = {
    chest: "胸肌",
    back: "背部",
    legs: "臀腿",
    shoulders: "肩部",
    arms: "手臂",
    core: "核心",
    posture: "体态拉伸"
  };

  const MODE_LABELS = {
    weight: "负重 (kg×次)",
    reps: "自重 (次)",
    timed: "计时 (秒)"
  };

  const SET_CYCLE = ["N", "W", "D", "F"];
  const SET_LABEL = { N: "", W: "W", D: "D", F: "F" };
  function normalizeSetType(raw) {
    return SET_CYCLE.includes(raw) ? raw : "N";
  }

  // Built-in bilingual exercise catalog tailored for both gym strength & posture/home sculpting
  const BUILTIN_EXERCISES = [
    { id: "ex_bench_barbell", name: "杠铃平板卧推", en: "Barbell Bench Press", muscle: "chest", mode: "weight" },
    { id: "ex_incline_db", name: "上斜哑铃卧推", en: "Incline Dumbbell Press", muscle: "chest", mode: "weight" },
    { id: "ex_cable_fly", name: "龙门架夹胸", en: "Cable Chest Fly", muscle: "chest", mode: "weight" },
    { id: "ex_pushup", name: "俯卧撑", en: "Push-Up", muscle: "chest", mode: "reps" },
    { id: "ex_pullup", name: "引体向上 / 高位下拉", en: "Pull-Up / Lat Pulldown", muscle: "back", mode: "weight" },
    { id: "ex_barbell_row", name: "杠铃划船", en: "Barbell Row", muscle: "back", mode: "weight" },
    { id: "ex_seated_row", name: "坐姿划船", en: "Seated Cable Row", muscle: "back", mode: "weight" },
    { id: "ex_db_row", name: "单臂哑铃划船", en: "One-Arm Dumbbell Row", muscle: "back", mode: "weight" },
    { id: "ex_squat_barbell", name: "杠铃深蹲", en: "Barbell Squat", muscle: "legs", mode: "weight" },
    { id: "ex_goblet_squat", name: "高脚杯深蹲", en: "Goblet Squat", muscle: "legs", mode: "weight" },
    { id: "ex_rdl_barbell", name: "罗马尼亚硬拉", en: "Romanian Deadlift", muscle: "legs", mode: "weight" },
    { id: "ex_rdl_db", name: "哑铃罗马尼亚硬拉", en: "Dumbbell RDL", muscle: "legs", mode: "weight" },
    { id: "ex_leg_press", name: "器械倒蹬", en: "Leg Press", muscle: "legs", mode: "weight" },
    { id: "ex_hip_thrust", name: "臀推", en: "Hip Thrust", muscle: "legs", mode: "weight" },
    { id: "ex_glute_bridge", name: "仰卧臀桥（骨盆中立）", en: "Glute Bridge", muscle: "legs", mode: "reps" },
    { id: "ex_lunge", name: "箭步蹲", en: "Walking Lunge", muscle: "legs", mode: "reps" },
    { id: "ex_ohp_db", name: "坐姿哑铃推举", en: "Seated Dumbbell OHP", muscle: "shoulders", mode: "weight" },
    { id: "ex_lat_raise", name: "哑铃侧平举", en: "Lateral Raise", muscle: "shoulders", mode: "weight" },
    { id: "ex_face_pull", name: "面拉（后束与体态）", en: "Face Pull", muscle: "shoulders", mode: "weight" },
    { id: "ex_bicep_curl", name: "哑铃弯举", en: "Dumbbell Curl", muscle: "arms", mode: "weight" },
    { id: "ex_hammer_curl", name: "锤式弯举", en: "Hammer Curl", muscle: "arms", mode: "weight" },
    { id: "ex_tricep_pushdown", name: "绳索下压", en: "Tricep Pushdown", muscle: "arms", mode: "weight" },
    { id: "ex_plank", name: "平板支撑", en: "Plank", muscle: "core", mode: "timed" },
    { id: "ex_deadbug", name: "死虫式核心控制", en: "Dead Bug", muscle: "core", mode: "reps" },
    { id: "ex_hanging_leg_raise", name: "悬垂举腿", en: "Hanging Leg Raise", muscle: "core", mode: "reps" },
    { id: "ex_bird_dog", name: "鸟狗式核心稳定", en: "Bird Dog", muscle: "core", mode: "reps" },
    { id: "ex_wall_angel", name: "靠墙天使（改善圆肩）", en: "Wall Angels", muscle: "posture", mode: "reps" },
    { id: "ex_hip_flexor", name: "弓步髂腰肌拉伸", en: "Hip Flexor Stretch", muscle: "posture", mode: "timed" },
    { id: "ex_cat_cow", name: "猫牛式脊柱灵活", en: "Cat-Cow Mobility", muscle: "posture", mode: "timed" },
    { id: "ex_child_pose", name: "婴儿式背部放松", en: "Child's Pose", muscle: "posture", mode: "timed" },
    { id: "ex_neck_stretch", name: "斜方肌轻柔拉伸", en: "Neck & Trap Stretch", muscle: "posture", mode: "timed" },
    { id: "ex_thoracic_open", name: "胸椎旋转打开", en: "Thoracic Open Book", muscle: "posture", mode: "reps" }
  ];

  const $ = (id) => document.getElementById(id);

  let myState = null;
  let partnerSummary = null;
  let driveConnected = false;
  let activeWorkout = null;
  let elapsedTimer = null;
  let restTimer = null;
  let restLeftSec = 0;
  let restEndMs = 0;
  let wakeLock = null;
  let wakeLockWanted = true;
  let pickerCallback = null;
  let pickerMuscle = "all";
  let modalsMounted = false;
  let loadedForRole = "";
  let activeHistoryCache = null;

  function kr() {
    return window.KineticRoom;
  }

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function uid(p) {
    return `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function todayStr() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());
    const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${m.year}-${m.month}-${m.day}`;
  }

  function allExercises() {
    return [...BUILTIN_EXERCISES, ...(myState?.customExercises || [])];
  }

  function calc1RM(w, r) {
    const wt = Number(w) || 0;
    const rp = Number(r) || 0;
    if (wt <= 0 || rp <= 0) return 0;
    return rp === 1 ? wt : wt * (1 + rp / 30);
  }

  function buildHistoryIndex() {
    const prevByEx = {};
    const prByEx = {};
    const sessions = myState?.sessions || [];
    for (const s of sessions) {
      for (const ex of s.exercises || []) {
        const key = ex.exerciseId || ex.name;
        const doneSets = (ex.sets || []).filter((st) => st.done);
        if (!doneSets.length) continue;
        if (!prevByEx[key]) prevByEx[key] = doneSets;
        for (const st of doneSets) {
          const cur = prByEx[key] || { name: ex.name, muscle: ex.muscle, mode: ex.mode || "weight", best1RM: 0, bestWeight: 0, bestReps: 0, bestSec: 0, date: s.date };
          if ((ex.mode || "weight") === "timed") {
            const sec = Number(st.sec) || 0;
            if (sec > cur.bestSec) {
              cur.bestSec = sec;
              cur.date = s.date;
            }
          } else if (ex.mode === "reps") {
            const rp = Number(st.reps) || 0;
            if (rp > cur.bestReps) {
              cur.bestReps = rp;
              cur.date = s.date;
            }
          } else {
            const wt = Number(st.weight) || 0;
            const rp = Number(st.reps) || 0;
            const e1 = calc1RM(wt, rp);
            if (e1 > cur.best1RM) {
              cur.best1RM = e1;
              cur.bestWeight = wt;
              cur.bestReps = rp;
              cur.date = s.date;
            }
          }
          prByEx[key] = cur;
        }
      }
    }
    // Exclude zero-value PRs so 0kg/0reps/0s entries never pollute PR board or false-trigger PR badges
    for (const k of Object.keys(prByEx)) {
      const p = prByEx[k];
      if (!(p.best1RM > 0 || p.bestReps > 0 || p.bestSec > 0)) {
        delete prByEx[k];
      }
    }
    return { prevByEx, prByEx };
  }

  function saveLocalDraft() {
    const role = kr()?.myRole?.() || "him";
    try {
      if (activeWorkout) localStorage.setItem(DRAFT_PREFIX + role, JSON.stringify(activeWorkout));
      else localStorage.removeItem(DRAFT_PREFIX + role);
    } catch {}
  }

  function loadLocalDraft() {
    const role = kr()?.myRole?.() || "him";
    try {
      const raw = localStorage.getItem(DRAFT_PREFIX + role);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async function syncStateToServer() {
    if (!myState) return false;
    const role = kr()?.myRole?.() || "him";
    try { localStorage.setItem(CACHE_PREFIX + role, JSON.stringify(myState)); } catch {}
    try {
      const res = await kr().apiFetch(API_BASE, {
        method: "PUT",
        body: JSON.stringify({ state: myState })
      });
      if (!res?.ok) {
        kr()?.showToast?.(res?.data?.error || "⚠️ 力量训练云端同步失败，已暂存本地", 2600);
        return false;
      }
      return true;
    } catch {
      kr()?.showToast?.("⚠️ 网络波动导致同步失败，已暂存本地", 2600);
      return false;
    }
  }

  async function fetchStrengthData() {
    const role = kr()?.myRole?.() || "him";
    loadedForRole = role;
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_PREFIX + role) || "null");
      if (cached && !myState) myState = cached;
    } catch {}
    if (!activeWorkout) activeWorkout = loadLocalDraft();
    renderAll();
    if (activeWorkout) ensureElapsedTicker();

    try {
      const res = await kr().apiFetch(API_BASE);
      if (res?.ok && res.data?.myState) {
        myState = res.data.myState;
        partnerSummary = res.data.partnerSummary || null;
        driveConnected = Boolean(res.data.driveConnected);
        try { localStorage.setItem(CACHE_PREFIX + role, JSON.stringify(myState)); } catch {}
        renderAll();
      }
    } catch {}
  }

  /* ==================== WAKE LOCK & TIMERS ==================== */
  async function syncWakeLock(wantOn) {
    if (!("wakeLock" in navigator)) return;
    try {
      if (wantOn && activeWorkout) {
        if (!wakeLock) {
          wakeLock = await navigator.wakeLock.request("screen");
          wakeLock.addEventListener("release", () => {
            wakeLock = null;
          });
        }
      } else if (wakeLock) {
        await wakeLock.release();
        wakeLock = null;
      }
    } catch {}
  }

  function updateLiveElapsedDisplays() {
    if (!activeWorkout) return;
    const elapsedText = formatElapsed(activeWorkout.startedAt);
    const el = $("kr-og-elapsed");
    if (el) el.textContent = elapsedText;
    const resumeMeta = $("kr-og-resume-meta");
    if (resumeMeta) {
      const doneSets = (activeWorkout.exercises || []).reduce((acc, ex) => acc + (ex.sets || []).filter((s) => s.done).length, 0);
      const restPart =
        restLeftSec > 0
          ? ` · 休息 ${String(Math.floor(restLeftSec / 60)).padStart(2, "0")}:${String(restLeftSec % 60).padStart(2, "0")}`
          : "";
      resumeMeta.textContent = `已用时 ${elapsedText} · 已完成 ${doneSets} 组${restPart}`;
    }
  }

  function ensureElapsedTicker() {
    if (!activeWorkout) {
      clearInterval(elapsedTimer);
      elapsedTimer = null;
      return;
    }
    updateLiveElapsedDisplays();
    if (!elapsedTimer) {
      elapsedTimer = setInterval(() => {
        if (!activeWorkout) {
          clearInterval(elapsedTimer);
          elapsedTimer = null;
          return;
        }
        updateLiveElapsedDisplays();
      }, 1000);
    }
  }

  function syncRestFromClock(notifyOnExpire = true) {
    if (!restEndMs) {
      restLeftSec = 0;
      renderRestBar();
      updateLiveElapsedDisplays();
      return;
    }
    restLeftSec = Math.max(0, Math.ceil((restEndMs - Date.now()) / 1000));
    renderRestBar();
    updateLiveElapsedDisplays();
    if (restLeftSec <= 0) {
      restEndMs = 0;
      clearInterval(restTimer);
      restTimer = null;
      if (notifyOnExpire) {
        kr()?.playKineticBeep?.();
        if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
        kr()?.showToast?.("⏰ 组间休息结束，下一组走起！");
      }
    }
  }

  function startRestTimer(seconds) {
    const sec = Math.max(10, Math.round(Number(seconds) || 60));
    restEndMs = Date.now() + sec * 1000;
    clearInterval(restTimer);
    syncRestFromClock(false);
    restTimer = setInterval(() => syncRestFromClock(true), 500);
  }

  function adjustRestTimer(deltaSec) {
    if (!restEndMs) return;
    const now = Date.now();
    const curRemaining = Math.max(0, Math.ceil((restEndMs - now) / 1000));
    const clamped = Math.max(5, Math.min(300, curRemaining + deltaSec));
    restEndMs = now + clamped * 1000;
    syncRestFromClock(false);
  }

  function stopRestTimer() {
    clearInterval(restTimer);
    restTimer = null;
    restEndMs = 0;
    restLeftSec = 0;
    renderRestBar();
    updateLiveElapsedDisplays();
  }

  function renderRestBar() {
    const bar = $("kr-og-rest-bar");
    if (!bar) return;
    bar.hidden = restLeftSec <= 0;
    if (restLeftSec > 0) {
      const m = String(Math.floor(restLeftSec / 60)).padStart(2, "0");
      const s = String(restLeftSec % 60).padStart(2, "0");
      $("kr-og-rest-time").textContent = `${m}:${s}`;
    }
  }

  function formatElapsed(startedAt) {
    const sec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  /* ==================== MODALS DOM MOUNTING ==================== */
  function mountModalsOnce() {
    if (modalsMounted) return;
    const root = $("kr-og-modals-root");
    if (!root) return;
    modalsMounted = true;
    root.innerHTML = `
      <!-- Active Workout Modal -->
      <div id="kr-og-active-modal" class="kr-modal" hidden>
        <div class="kr-modal-backdrop" id="kr-og-active-backdrop"></div>
        <div class="kr-modal-sheet kr-og-active-sheet" role="dialog" aria-modal="true" aria-label="力量训练进行中">
          <div class="kr-og-active-top">
            <div class="kr-og-active-title">
              <input id="kr-og-act-title" type="text" maxlength="50" value="力量训练" aria-label="训练名称">
              <div class="kr-og-timer-row">
                <span id="kr-og-elapsed">00:00</span>
                <span>·</span>
                <span id="kr-og-live-vol">0 组</span>
                <button type="button" id="kr-og-wake-btn" class="kr-og-wake-pill is-on">☀️ 常亮</button>
              </div>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="kr-btn-ghost" id="kr-og-min-btn">收起</button>
              <button type="button" class="kr-btn-primary" id="kr-og-finish-btn">完成同步</button>
            </div>
          </div>
          <div id="kr-og-active-body" class="kr-og-active-body"></div>
          <div id="kr-og-rest-bar" class="kr-og-rest-bar" hidden>
            <div>
              <small style="color:var(--kr-muted);display:block;font-size:11px;">组间休息倒计时</small>
              <span id="kr-og-rest-time" class="kr-og-rest-time">01:00</span>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="kr-btn-ghost" id="kr-og-rest-minus">-15s</button>
              <button type="button" class="kr-btn-ghost" id="kr-og-rest-plus">+15s</button>
              <button type="button" class="kr-btn-primary" id="kr-og-rest-skip">跳过</button>
            </div>
          </div>
          <div class="kr-og-active-foot">
            <button type="button" class="kr-og-mini-btn is-danger" id="kr-og-discard-btn">🗑 放弃/删除本次</button>
            <button type="button" class="kr-btn-ghost" id="kr-og-add-ex-btn">+ 添加动作</button>
          </div>
        </div>
      </div>

      <!-- Routine Editor Modal -->
      <div id="kr-og-routine-modal" class="kr-modal" hidden>
        <div class="kr-modal-backdrop" data-og-close="kr-og-routine-modal"></div>
        <div class="kr-modal-sheet" role="dialog" aria-modal="true" aria-label="编辑训练计划">
          <div class="kr-modal-head">
            <h3 id="kr-og-rt-modal-title">编辑训练计划</h3>
            <button type="button" class="kr-modal-close" data-og-close="kr-og-routine-modal">×</button>
          </div>
          <div class="kr-modal-body" id="kr-og-rt-body"></div>
        </div>
      </div>

      <!-- Google Drive & OpenGym JSON Sync Modal -->
      <div id="kr-og-drive-modal" class="kr-modal" hidden>
        <div class="kr-modal-backdrop" data-og-close="kr-og-drive-modal"></div>
        <div class="kr-modal-sheet" role="dialog" aria-modal="true" aria-label="Google 云盘备份与 OpenGym 数据互通">
          <div class="kr-modal-head">
            <h3>☁️ Google 云盘 & OpenGym 数据互通</h3>
            <button type="button" class="kr-modal-close" data-og-close="kr-og-drive-modal">×</button>
          </div>
          <div class="kr-modal-body kr-og-drive-box">
            <div class="kr-og-drive-card">
              <strong>Google Drive 自动镜像（KineticWorkouts/opengym-strength.json）</strong>
              <p id="kr-og-drive-desc">每次完成训练后，后台自动异步镜像双人力量档案与计划到 Google 云盘；日常训练由 D1 毫秒级实时读写，断网不丢数据。</p>
              <div class="kr-og-drive-btns">
                <button type="button" class="kr-btn-primary" id="kr-og-drive-push-btn">☁️ 立即同步到云盘</button>
                <button type="button" class="kr-btn-ghost" id="kr-og-drive-pull-btn">⬇️ 从云盘恢复我的档案</button>
              </div>
            </div>
            <div class="kr-og-drive-card">
              <strong>OpenGym / 标准 JSON 导入与导出</strong>
              <p>兼容导入 GitHub OpenGym 导出的 JSON 训练记录，或将你的计划与历史导出为便携 JSON。</p>
              <div class="kr-og-drive-btns">
                <button type="button" class="kr-btn-ghost" id="kr-og-json-export-btn">📤 导出 JSON</button>
                <label class="kr-btn-ghost" style="cursor:pointer;">
                  <input type="file" id="kr-og-json-import-inp" accept="application/json" hidden>
                  <span>📥 导入 OpenGym JSON</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Exercise Picker Modal (Mounted LAST so it always stacks above Routine Editor & Active Workout) -->
      <div id="kr-og-picker-modal" class="kr-modal" hidden>
        <div class="kr-modal-backdrop" data-og-close="kr-og-picker-modal"></div>
        <div class="kr-modal-sheet" role="dialog" aria-modal="true" aria-label="动作库选择">
          <div class="kr-modal-head">
            <h3>动作库（支持自定义）</h3>
            <button type="button" class="kr-modal-close" data-og-close="kr-og-picker-modal">×</button>
          </div>
          <div class="kr-modal-body">
            <input id="kr-og-picker-q" type="search" class="kr-input" placeholder="搜索中文或英文动作名（如 深蹲 / 骨盆 / Bench）…">
            <div id="kr-og-picker-chips" class="kr-og-picker-chips"></div>
            <div id="kr-og-picker-list" class="kr-og-picker-list"></div>
            <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--kr-border);display:flex;gap:6px;flex-wrap:wrap;">
              <input id="kr-og-custom-name" type="text" class="kr-input" style="flex:1;min-width:140px;" placeholder="自定义动作名…">
              <select id="kr-og-custom-muscle" class="kr-input" style="width:94px;">
                <option value="chest">胸肌</option><option value="back">背部</option><option value="legs">臀腿</option>
                <option value="shoulders">肩部</option><option value="arms">手臂</option><option value="core">核心</option><option value="posture">体态</option>
              </select>
              <select id="kr-og-custom-mode" class="kr-input" style="width:96px;">
                <option value="weight">负重</option><option value="reps">自重</option><option value="timed">计时</option>
              </select>
              <button type="button" id="kr-og-custom-add-btn" class="kr-btn-primary">添加</button>
            </div>
          </div>
        </div>
      </div>
    `;
    bindModalEvents();
  }

  /* ==================== RENDER TODAY CARD ==================== */
  function renderTodayCard() {
    const card = $("kr-og-card");
    if (!card || !myState) return;
    card.hidden = false;
    const role = kr()?.myRole?.() || "him";
    const partnerNm = kr()?.roleName?.(kr()?.partnerRole?.()) || (role === "him" ? "娜娜" : "振国");
    const routines = myState.routines || [];
    const ps = partnerSummary;
    const partnerLine = ps && ps.weekSessions > 0
      ? `<span>🤝 <strong>${esc(partnerNm)}</strong> 近 7 天已完成 <strong>${ps.weekSessions}</strong> 次力量/计划训练${ps.weekPrs > 0 ? ` · 🏆 突破 ${ps.weekPrs} 项 PR` : ""}</span>`
      : `<span>🤝 <strong>${esc(partnerNm)}</strong> 也在同一训练室 · 完成训练自动同步打卡并提醒 TA</span>`;

    const activeDoneSets = activeWorkout
      ? (activeWorkout.exercises || []).reduce((acc, ex) => acc + (ex.sets || []).filter((s) => s.done).length, 0)
      : 0;
    const restPart =
      restLeftSec > 0
        ? ` · 休息 ${String(Math.floor(restLeftSec / 60)).padStart(2, "0")}:${String(restLeftSec % 60).padStart(2, "0")}`
        : "";
    const resumeHtml = activeWorkout
      ? `<div class="kr-og-resume-bar" id="kr-og-resume-bar">
          <div>
            <strong>🔥 训练进行中：${esc(activeWorkout.title)}</strong>
            <small id="kr-og-resume-meta">已用时 ${formatElapsed(activeWorkout.startedAt)} · 已完成 ${activeDoneSets} 组${restPart}</small>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <button type="button" class="kr-og-mini-btn is-danger" id="kr-og-resume-discard-btn">删除</button>
            <span class="kr-og-start-btn">继续 ▶</span>
          </div>
        </div>`
      : "";

    card.innerHTML = `
      <div class="kr-card-head kr-wrap-head">
        <div>
          <span class="kr-kicker">OPENGYM STRENGTH · 计划与开练</span>
          <h2>${role === "her" ? "体态与塑形计划" : "力量训练计划"}</h2>
        </div>
        <div class="kr-og-head-acts">
          <button type="button" class="kr-og-drive-pill ${driveConnected ? "is-connected" : ""}" id="kr-og-open-drive-btn" title="Google 云盘镜像与 OpenGym 导入">
            <span class="kr-og-drive-dot"></span>
            <span>${driveConnected ? "云盘镜像" : "云盘/导入"}</span>
          </button>
          <button type="button" class="kr-text-btn" id="kr-og-new-rt-btn">+ 新建计划</button>
        </div>
      </div>
      ${resumeHtml}
      <div class="kr-og-partner-strip">
        ${partnerLine}
        <button type="button" class="kr-og-mini-btn" id="kr-og-jump-pr-btn">肌群与 PR →</button>
      </div>
      <div class="kr-og-routine-grid">
        ${routines
          .map((rt) => {
            const exNames = (rt.exercises || []).map((e) => e.name).join(" · ") || "暂无动作，点编辑添加";
            const tagCls = rt.accent === "mint" ? "is-mint" : rt.accent === "violet" ? "is-violet" : "";
            return `
            <div class="kr-og-routine">
              <div>
                <div class="kr-og-routine-top">
                  <span class="kr-og-routine-tag ${tagCls}">${rt.category === "posture" ? "体态/拉伸" : "力量计划"} · ${(rt.exercises || []).length} 动作</span>
                </div>
                <h3>${esc(rt.name)}</h3>
                <p class="kr-og-routine-list">${esc(exNames)}</p>
              </div>
              <div class="kr-og-routine-acts">
                <button type="button" class="kr-og-start-btn" data-og-start="${esc(rt.id)}">▶ 开练</button>
                <div>
                  <button type="button" class="kr-og-mini-btn" data-og-edit-rt="${esc(rt.id)}">编辑</button>
                  <button type="button" class="kr-og-mini-btn is-danger" data-og-del-rt="${esc(rt.id)}">删</button>
                </div>
              </div>
            </div>`;
          })
          .join("")}
        <div class="kr-og-routine kr-og-quick-card">
          <h3 style="margin-top:0;">⚡ 自由开练</h3>
          <p class="kr-og-routine-list">不套模板，现场自由添加动作与记组，同样支持自动预填上次重量与组间倒计时。</p>
          <button type="button" class="kr-og-start-btn" id="kr-og-start-empty-btn" style="margin-top:6px;">立即开始 ▶</button>
        </div>
      </div>`;
  }

  /* ==================== RENDER LOGS MUSCLE HEATMAP & PR BOARD ==================== */
  function compute7DayMuscles() {
    const counts = { chest: 0, back: 0, legs: 0, shoulders: 0, arms: 0, core: 0, posture: 0 };
    const cutoff = new Date(Date.now() + 8 * 3600 * 1000 - 7 * 86400000).toISOString().slice(0, 10);
    for (const s of myState?.sessions || []) {
      if ((s.date || "") < cutoff) continue;
      for (const ex of s.exercises || []) {
        const m = ex.muscle || "core";
        const doneCnt = (ex.sets || []).filter((st) => st.done).length;
        if (counts[m] !== undefined) counts[m] += doneCnt;
      }
    }
    return counts;
  }

  function lvlClass(n) {
    if (n >= 10) return "lvl-3";
    if (n >= 4) return "lvl-2";
    if (n >= 1) return "lvl-1";
    return "";
  }

  function renderLogsStatsCard() {
    const card = $("kr-og-stats-card");
    if (!card || !myState) return;
    card.hidden = false;
    const mc = compute7DayMuscles();
    const { prByEx } = buildHistoryIndex();
    const prArr = Object.values(prByEx)
      .sort((a, b) => (b.best1RM || b.bestReps || b.bestSec) - (a.best1RM || a.bestReps || a.bestSec))
      .slice(0, 6);
    const sessions = myState.sessions || [];

    card.innerHTML = `
      <div class="kr-card-head kr-wrap-head">
        <div>
          <span class="kr-kicker">OPENGYM ANALYTICS · 7 日肌群热力与 PR</span>
          <h2>肌群热力图 & 个人纪录</h2>
        </div>
        <button type="button" class="kr-og-drive-pill ${driveConnected ? "is-connected" : ""}" data-og-open-drive="1">
          <span class="kr-og-drive-dot"></span>
          <span>☁️ Google 云盘备份</span>
        </button>
      </div>
      <div class="kr-og-stats-grid">
        <div class="kr-og-body-box">
          <div class="kr-og-body-svgs" aria-label="近7日肌群热力图">
            <!-- Front -->
            <svg class="kr-og-body-svg" viewBox="0 0 100 180">
              <circle class="og-m-base" cx="50" cy="18" r="11"/>
              <rect class="og-m-zone ${lvlClass(mc.shoulders)}" x="24" y="34" width="14" height="16" rx="6"/>
              <rect class="og-m-zone ${lvlClass(mc.shoulders)}" x="62" y="34" width="14" height="16" rx="6"/>
              <rect class="og-m-zone ${lvlClass(mc.chest)}" x="37" y="36" width="26" height="22" rx="6"/>
              <rect class="og-m-zone ${lvlClass(mc.arms)}" x="18" y="51" width="12" height="36" rx="5"/>
              <rect class="og-m-zone ${lvlClass(mc.arms)}" x="70" y="51" width="12" height="36" rx="5"/>
              <rect class="og-m-zone ${lvlClass(mc.core)}" x="38" y="61" width="24" height="30" rx="6"/>
              <rect class="og-m-zone ${lvlClass(mc.legs)}" x="34" y="95" width="14" height="66" rx="6"/>
              <rect class="og-m-zone ${lvlClass(mc.legs)}" x="52" y="95" width="14" height="66" rx="6"/>
            </svg>
            <!-- Back -->
            <svg class="kr-og-body-svg" viewBox="0 0 100 180">
              <circle class="og-m-base" cx="50" cy="18" r="11"/>
              <rect class="og-m-zone ${lvlClass(mc.posture)}" x="38" y="29" width="24" height="12" rx="5"/>
              <rect class="og-m-zone ${lvlClass(mc.back)}" x="34" y="42" width="32" height="36" rx="8"/>
              <rect class="og-m-zone ${lvlClass(mc.arms)}" x="18" y="48" width="12" height="36" rx="5"/>
              <rect class="og-m-zone ${lvlClass(mc.arms)}" x="70" y="48" width="12" height="36" rx="5"/>
              <rect class="og-m-zone ${lvlClass(mc.legs)}" x="35" y="82" width="30" height="22" rx="9"/>
              <rect class="og-m-zone ${lvlClass(mc.legs)}" x="34" y="106" width="14" height="55" rx="6"/>
              <rect class="og-m-zone ${lvlClass(mc.legs)}" x="52" y="106" width="14" height="55" rx="6"/>
            </svg>
          </div>
          <div class="kr-og-muscle-legend">
            ${Object.entries(MUSCLE_LABELS)
              .map(([k, lbl]) => `<span class="kr-og-m-pill ${mc[k] > 0 ? "is-hot" : ""}">${lbl} ${mc[k]}组</span>`)
              .join("")}
          </div>
        </div>
        <div>
          <div class="kr-og-pr-list">
            ${
              prArr.length
                ? prArr
                    .map((p) => {
                      const val =
                        p.mode === "timed"
                          ? `${p.bestSec} 秒`
                          : p.mode === "reps"
                            ? `${p.bestReps} 次`
                            : `${p.bestWeight} kg × ${p.bestReps}`;
                      const sub = p.mode === "weight" ? `估算 1RM ${Math.round(p.best1RM)} kg · ${p.date}` : `${MUSCLE_LABELS[p.muscle] || ""} · ${p.date}`;
                      return `<div class="kr-og-pr-item"><strong>🏆 ${esc(p.name)}</strong><div class="kr-og-pr-val">${val}</div><div class="kr-og-pr-sub">${esc(sub)}</div></div>`;
                    })
                    .join("")
                : `<div class="kr-og-pr-item" style="grid-column:1/-1;"><strong>暂无动作 PR 纪录</strong><div class="kr-og-pr-sub" style="margin-top:4px;">去「此刻」点任意训练计划开始记组，完成首次训练后自动生成个人最佳榜单。</div></div>`
            }
          </div>
          ${
            sessions.length
              ? `<div class="kr-og-sessions-wrap">
                  <span class="kr-kicker">RECENT STRENGTH SESSIONS (${sessions.length})</span>
                  <div class="kr-og-sess-list">
                    ${sessions
                      .slice(0, 6)
                      .map(
                        (s) => `
                      <div class="kr-og-sess-row">
                        <div class="kr-og-sess-head">
                          <strong>${esc(s.title)} ${s.prCount ? `<span class="kr-og-pr-tag">🏆 ${s.prCount} PR</span>` : ""}</strong>
                          <button type="button" class="kr-og-mini-btn is-danger" data-og-del-sess="${esc(s.id)}">删除</button>
                        </div>
                        <div class="kr-og-sess-meta">${esc(s.date)} · ${s.durationMin || 0} 分钟 · ${s.totalSets || 0} 组${s.totalVolumeKg ? ` · 容量 ${Number(s.totalVolumeKg).toLocaleString("zh-CN")} kg` : ""}</div>
                      </div>`
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }
        </div>
      </div>`;
  }

  /* ==================== ACTIVE WORKOUT FLOW ==================== */
  function armTwoTapConfirm(btn, armedText, resetText) {
    if (!btn) return true;
    if (btn.dataset.armed === "1") {
      btn.dataset.armed = "";
      if (btn._armTimer) { clearTimeout(btn._armTimer); btn._armTimer = 0; }
      return true;
    }
    btn.dataset.armed = "1";
    const orig = resetText || btn.textContent;
    btn.textContent = armedText;
    btn._armTimer = window.setTimeout(() => {
      if (btn.dataset.armed === "1") {
        btn.dataset.armed = "";
        btn.textContent = orig;
      }
      btn._armTimer = 0;
    }, 3500);
    return false;
  }

  function startWorkoutFromRoutine(rt, triggerBtn = null) {
    if (activeWorkout) {
      const doneCnt = (activeWorkout.exercises || []).reduce((acc, ex) => acc + (ex.sets || []).filter((s) => s.done).length, 0);
      if (doneCnt > 0 && !armTwoTapConfirm(triggerBtn, "确认覆盖？", triggerBtn?.textContent)) {
        kr()?.showToast?.("当前有一场已记组的训练，再点一次覆盖开练", 2600);
        return;
      }
    }
    activeHistoryCache = buildHistoryIndex();
    const { prevByEx } = activeHistoryCache;
    const exercises = (rt?.exercises || []).map((ex) => {
      const prevSets = prevByEx[ex.exerciseId || ex.name] || [];
      const count = Math.max(1, Number(ex.defaultSets) || prevSets.length || 3);
      const sets = [];
      for (let i = 0; i < count; i++) {
        const ps = prevSets[i] || prevSets[prevSets.length - 1] || null;
        sets.push({
          id: uid("st"),
          type: "N",
          weight: ps?.weight ?? "",
          reps: ps?.reps ?? (ex.targetReps || ""),
          sec: ps?.sec ?? (ex.targetSec || ""),
          prevText: ps
            ? ex.mode === "timed"
              ? `${ps.sec}s`
              : ex.mode === "reps"
                ? `${ps.reps}次`
                : `${ps.weight}×${ps.reps}`
            : "—",
          done: false,
          isPr: false
        });
      }
      return {
        uid: uid("ax"),
        exerciseId: ex.exerciseId || ex.id || uid("ex"),
        name: ex.name,
        muscle: ex.muscle || "core",
        mode: ex.mode || "weight",
        restSec: Number(ex.restSec) || myState?.defaultRestSec || 60,
        sets
      };
    });

    activeWorkout = {
      id: uid("ogs"),
      routineId: rt?.id || "",
      title: rt?.name || "自由力量训练",
      category: rt?.category === "posture" ? "posture" : "fitness",
      startedAt: Date.now(),
      exercises
    };
    saveLocalDraft();
    openActiveModal();
  }

  function openActiveModal() {
    mountModalsOnce();
    if (!activeWorkout) return;
    activeHistoryCache = buildHistoryIndex();
    if (kr()?.openModal) kr().openModal("kr-og-active-modal");
    else $("kr-og-active-modal").hidden = false;
    $("kr-og-act-title").value = activeWorkout.title || "力量训练";
    $("kr-og-wake-btn").classList.toggle("is-on", wakeLockWanted);
    syncWakeLock(wakeLockWanted);
    renderActiveExercises();
    if (restEndMs) syncRestFromClock(false);
    ensureElapsedTicker();
  }

  function cleanupActiveModal(keepDraft = true) {
    syncWakeLock(false);
    if (!keepDraft) {
      clearInterval(elapsedTimer);
      elapsedTimer = null;
      activeWorkout = null;
      activeHistoryCache = null;
      stopRestTimer();
    } else {
      ensureElapsedTicker();
    }
    saveLocalDraft();
    renderTodayCard();
  }

  function closeActiveModal(keepDraft = true) {
    const m = $("kr-og-active-modal");
    if (m) m.hidden = true;
    cleanupActiveModal(keepDraft);
    kr()?.closeModal?.("kr-og-active-modal");
  }

  function computeActiveSummary() {
    if (!activeWorkout) return { totalSets: 0, totalVolumeKg: 0, prCount: 0, prNames: [], muscles: [] };
    let totalSets = 0;
    let totalVolumeKg = 0;
    const prNames = new Set();
    const muscles = new Set();
    for (const ex of activeWorkout.exercises || []) {
      for (const st of ex.sets || []) {
        if (!st.done) continue;
        totalSets++;
        muscles.add(ex.muscle || "core");
        if (ex.mode === "weight") {
          totalVolumeKg += (Number(st.weight) || 0) * (Number(st.reps) || 0);
        }
        if (st.isPr) prNames.add(ex.name);
      }
    }
    return { totalSets, totalVolumeKg: Math.round(totalVolumeKg), prCount: prNames.size, prNames: [...prNames], muscles: [...muscles] };
  }

  function checkSetPr(ex, st) {
    const { prByEx } = activeHistoryCache || (activeHistoryCache = buildHistoryIndex());
    const hist = prByEx[ex.exerciseId || ex.name];
    if (!hist) return false; // First time doing exercise sets baseline rather than noisy PR
    if (ex.mode === "timed") {
      const sec = Math.max(0, Number(st.sec) || 0);
      return sec > 0 && sec > (hist.bestSec || 0);
    }
    if (ex.mode === "reps") {
      const rp = Math.max(0, Number(st.reps) || 0);
      return rp > 0 && rp > (hist.bestReps || 0);
    }
    const e1 = calc1RM(Math.max(0, Number(st.weight) || 0), Math.max(0, Number(st.reps) || 0));
    return e1 > 0 && e1 > (hist.best1RM || 0) + 0.1;
  }

  function renderActiveExercises() {
    const body = $("kr-og-active-body");
    if (!body || !activeWorkout) return;
    const prevScrollTop = body.scrollTop;
    const sum = computeActiveSummary();
    $("kr-og-live-vol").textContent = `${sum.totalSets} 组${sum.totalVolumeKg ? ` · ${sum.totalVolumeKg.toLocaleString("zh-CN")} kg` : ""}${sum.prCount ? ` · 🏆${sum.prCount}` : ""}`;
    $("kr-og-elapsed").textContent = formatElapsed(activeWorkout.startedAt);

    if (!activeWorkout.exercises.length) {
      body.innerHTML = `<div class="kr-og-drive-card" style="text-align:center;"><strong>还没添加动作</strong><p>点右下角「+ 添加动作」，从动作库选动作或自定义动作。</p></div>`;
      return;
    }

    body.innerHTML = activeWorkout.exercises
      .map((ex) => {
        const isWeight = ex.mode === "weight";
        const isTimed = ex.mode === "timed";
        const singleCls = isWeight ? "" : "is-single";
        return `
        <div class="kr-og-ex-block" data-ex-uid="${esc(ex.uid)}">
          <div class="kr-og-ex-head">
            <div>
              <div class="kr-og-ex-title">${esc(ex.name)}</div>
              <div class="kr-og-ex-sub">${MUSCLE_LABELS[ex.muscle] || "训练"} · 组间休息 ${ex.restSec}s</div>
            </div>
            <button type="button" class="kr-og-mini-btn is-danger" data-ax-remove="${esc(ex.uid)}">移除</button>
          </div>
          <div class="kr-og-set-grid">
            <div class="kr-og-set-row is-head ${singleCls}">
              <span>组</span><span>上次</span>${isWeight ? `<span>kg</span><span>次</span>` : `<span>${isTimed ? "秒" : "次"}</span>`}<span>✓</span>
            </div>
            ${ex.sets
              .map((st, idx) => {
                const safeType = normalizeSetType(st.type);
                return `
              <div class="kr-og-set-row ${singleCls} ${st.done ? "is-done" : ""}" data-st-id="${esc(st.id)}">
                <button type="button" class="kr-og-set-badge is-${safeType}" data-st-cycle="${esc(ex.uid)}:${esc(st.id)}" title="切换普通/热身/递减/力竭">${SET_LABEL[safeType] || idx + 1}</button>
                <span class="kr-og-prev">${esc(st.prevText || "—")}${st.isPr ? `<span class="kr-og-pr-tag">PR</span>` : ""}</span>
                ${
                  isWeight
                    ? `<input class="kr-og-num-inp" type="number" inputmode="decimal" step="0.5" min="0" data-st-field="weight" data-ex="${esc(ex.uid)}" data-st="${esc(st.id)}" value="${esc(st.weight)}" placeholder="0">
                       <input class="kr-og-num-inp" type="number" inputmode="numeric" min="0" data-st-field="reps" data-ex="${esc(ex.uid)}" data-st="${esc(st.id)}" value="${esc(st.reps)}" placeholder="0">`
                    : `<input class="kr-og-num-inp" type="number" inputmode="numeric" min="0" data-st-field="${isTimed ? "sec" : "reps"}" data-ex="${esc(ex.uid)}" data-st="${esc(st.id)}" value="${esc(isTimed ? st.sec : st.reps)}" placeholder="0">`
                }
                <button type="button" class="kr-og-check-btn ${st.done ? "is-checked" : ""}" data-st-done="${esc(ex.uid)}:${esc(st.id)}" aria-label="完成本组">✓</button>
              </div>`;
              })
              .join("")}
          </div>
          <div class="kr-og-ex-foot">
            <button type="button" class="kr-og-mini-btn" data-ax-add-set="${esc(ex.uid)}">+ 加一组</button>
            <button type="button" class="kr-og-mini-btn" data-ax-rest="${esc(ex.uid)}">⏱ 休息 ${ex.restSec}s</button>
          </div>
        </div>`;
      })
      .join("");
    body.scrollTop = prevScrollTop;
  }

  async function finishActiveWorkout() {
    if (!activeWorkout) return;
    const btn = $("kr-og-finish-btn");
    if (btn?.disabled) return;
    const sum = computeActiveSummary();
    if (sum.totalSets === 0) {
      kr()?.showToast?.("请至少勾选 1 组已完成的动作再保存～");
      return;
    }
    btn.disabled = true;
    btn.textContent = "同步中…";
    const durationMin = Math.max(1, Math.round((Date.now() - activeWorkout.startedAt) / 60000));
    const session = {
      id: activeWorkout.id,
      routineId: activeWorkout.routineId,
      title: ($("kr-og-act-title")?.value || activeWorkout.title || "力量训练").trim(),
      category: activeWorkout.category,
      date: todayStr(),
      durationMin,
      totalSets: sum.totalSets,
      totalVolumeKg: sum.totalVolumeKg,
      prCount: sum.prCount,
      prNames: sum.prNames,
      muscles: sum.muscles,
      exercises: activeWorkout.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        name: e.name,
        muscle: e.muscle,
        mode: e.mode,
        sets: e.sets.filter((st) => st.done)
      })).filter((e) => e.sets.length > 0)
    };

    try {
      const res = await kr().apiFetch(`${API_BASE}/finish`, {
        method: "POST",
        body: JSON.stringify({ session, shareToChat: true })
      });
      if (!res?.ok) throw new Error(res?.data?.error || "保存失败");
      const savedSess = res.data.session || session;
      if (res.data.workout?.id && !savedSess.linkedWorkoutId) {
        savedSess.linkedWorkoutId = res.data.workout.id;
      }
      myState.sessions = [savedSess, ...(myState.sessions || [])];
      activeHistoryCache = null;
      if (res.data.workout) {
        if (kr()?.upsertWorkoutLocal) {
          kr().upsertWorkoutLocal(res.data.workout);
        } else if (kr()?.getState) {
          const st = kr().getState();
          st.workouts = [res.data.workout, ...(st.workouts || [])];
          kr().recomputeClientSummary?.();
          kr().markTabsDirty?.("today", "logs");
          kr().renderNavBadges?.();
          kr().renderActiveTab?.();
        }
      }
      closeActiveModal(false);
      renderAll();
      kr()?.spawnKineticConfetti?.();
      kr()?.showToast?.(sum.prCount > 0 ? `🏆 完赛！突破 ${sum.prCount} 项新 PR，已自动同步云盘与打卡！` : "🔥 训练完成！已写入打卡并后台镜像到 Google 云盘");
    } catch (err) {
      kr()?.showToast?.(err?.message || "保存失败，请重试");
    } finally {
      btn.disabled = false;
      btn.textContent = "完成同步";
    }
  }

  /* ==================== EXERCISE PICKER & ROUTINE EDITOR ==================== */
  function openExercisePicker(onPick) {
    mountModalsOnce();
    pickerCallback = onPick;
    pickerMuscle = "all";
    $("kr-og-picker-q").value = "";
    renderPicker();
    if (kr()?.openModal) kr().openModal("kr-og-picker-modal");
    else $("kr-og-picker-modal").hidden = false;
  }

  function renderPicker() {
    const q = ($("kr-og-picker-q")?.value || "").trim().toLowerCase();
    const chips = $("kr-og-picker-chips");
    chips.innerHTML = [["all", "全部"], ...Object.entries(MUSCLE_LABELS)]
      .map(([k, lbl]) => `<button type="button" class="kr-og-picker-chip ${pickerMuscle === k ? "is-active" : ""}" data-pk-muscle="${k}">${lbl}</button>`)
      .join("");
    const filtered = allExercises().filter((ex) => {
      if (pickerMuscle !== "all" && ex.muscle !== pickerMuscle) return false;
      if (!q) return true;
      return `${ex.name} ${ex.en || ""} ${MUSCLE_LABELS[ex.muscle] || ""}`.toLowerCase().includes(q);
    });
    $("kr-og-picker-list").innerHTML = filtered.length
      ? filtered
          .map(
            (ex) => `
          <button type="button" class="kr-og-picker-row" data-pk-pick="${esc(ex.id)}">
            <div><strong style="display:block;font-size:13.5px;">${esc(ex.name)}</strong><small style="color:var(--kr-muted);font-size:11.5px;">${esc(ex.en || MUSCLE_LABELS[ex.muscle] || "")} · ${MODE_LABELS[ex.mode] || "负重"}</small></div>
            <span style="color:var(--kr-amber);font-weight:700;">+</span>
          </button>`
          )
          .join("")
      : `<div style="text-align:center;color:var(--kr-muted);padding:16px;font-size:12.5px;">没找到该动作，可在下方直接自定义添加。</div>`;
  }

  let editingRoutine = null;

  function openRoutineEditor(existing = null) {
    mountModalsOnce();
    editingRoutine = existing
      ? JSON.parse(JSON.stringify(existing))
      : { id: uid("rt"), name: "", category: kr()?.myRole?.() === "her" ? "posture" : "fitness", accent: "amber", exercises: [] };
    $("kr-og-rt-modal-title").textContent = existing ? "编辑训练计划" : "新建训练计划";
    renderRoutineEditorBody();
    if (kr()?.openModal) kr().openModal("kr-og-routine-modal");
    else $("kr-og-routine-modal").hidden = false;
  }

  function renderRoutineEditorBody() {
    const body = $("kr-og-rt-body");
    if (!body || !editingRoutine) return;
    body.innerHTML = `
      <div style="display:grid;gap:10px;">
        <input id="kr-og-rt-name" type="text" class="kr-input" maxlength="36" value="${esc(editingRoutine.name)}" placeholder="计划名称（如：推日 / 骨盆体态改善）">
        <select id="kr-og-rt-cat" class="kr-input">
          <option value="fitness" ${editingRoutine.category !== "posture" ? "selected" : ""}>力量与塑形</option>
          <option value="posture" ${editingRoutine.category === "posture" ? "selected" : ""}>体态与舒展拉伸</option>
        </select>
        <div style="display:grid;gap:6px;">
          ${(editingRoutine.exercises || [])
            .map(
              (ex, i) => `
            <div class="kr-og-sess-row" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div><strong>${esc(ex.name)}</strong><div class="kr-og-sess-meta">${MUSCLE_LABELS[ex.muscle] || ""} · ${ex.defaultSets || 3} 组 · ${MODE_LABELS[ex.mode] || "负重"}</div></div>
              <button type="button" class="kr-og-mini-btn is-danger" data-rt-rem-ex="${i}">移除</button>
            </div>`
            )
            .join("") || `<div style="color:var(--kr-muted);font-size:12px;text-align:center;padding:10px;">点下方「+ 添加动作」编排本计划</div>`}
        </div>
        <div style="display:flex;justify-content:space-between;gap:8px;margin-top:6px;">
          <button type="button" class="kr-btn-ghost" id="kr-og-rt-add-ex-btn">+ 添加动作</button>
          <button type="button" class="kr-btn-primary" id="kr-og-rt-save-btn">保存计划</button>
        </div>
      </div>`;
  }

  /* ==================== OPENGYM JSON IMPORT / EXPORT ==================== */
  function parseImportedOpenGymJson(rawText) {
    const parsed = JSON.parse(rawText);
    const role = kr()?.myRole?.() || "him";
    // Case 1: Our own export or Drive archive
    const profile = parsed?.profiles?.[role] || (Array.isArray(parsed?.routines) || Array.isArray(parsed?.sessions) ? parsed : null);
    if (profile) {
      let addedR = 0, addedS = 0;
      const existR = new Set((myState.routines || []).map((r) => r.id));
      for (const r of profile.routines || []) {
        if (!existR.has(r.id)) { myState.routines.push(r); addedR++; }
      }
      const existS = new Set((myState.sessions || []).map((s) => s.id));
      for (const s of profile.sessions || []) {
        if (!existS.has(s.id)) {
          const cleanSess = {
            ...s,
            exercises: (s.exercises || []).map((ex) => ({
              ...ex,
              sets: (ex.sets || []).map((st) => ({ ...st, type: normalizeSetType(st?.type) }))
            }))
          };
          myState.sessions.push(cleanSess);
          addedS++;
        }
      }
      myState.sessions.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      activeHistoryCache = null;
      return { addedR, addedS };
    }
    // Case 2: Generic OpenGym / Strong / Hevy workouts array
    const list = Array.isArray(parsed?.workouts) ? parsed.workouts : Array.isArray(parsed) ? parsed : [];
    if (!list.length) throw new Error("未识别到可导入的训练记录");
    const safeNonNeg = (v) => {
      const n = parseFloat(v);
      return Number.isFinite(n) ? Math.max(0, n) : 0;
    };
    let addedS = 0;
    for (const w of list.slice(0, 120)) {
      const exList = (w.exercises || []).map((ex) => ({
        exerciseId: ex.exerciseId || ex.id || uid("ex"),
        name: ex.name || ex.title || "导入动作",
        muscle: ex.muscle || "core",
        mode: ex.mode || "weight",
        sets: (ex.sets || []).map((st) => ({
          type: normalizeSetType(st?.type),
          weight: safeNonNeg(st?.weight ?? st?.weightKg),
          reps: Math.round(safeNonNeg(st?.reps)),
          sec: Math.round(safeNonNeg(st?.duration ?? st?.sec)),
          done: true
        }))
      }));
      const totalSets = exList.reduce((s, e) => s + e.sets.length, 0);
      const totalVol = exList.reduce((s, e) => s + e.sets.reduce((sv, st) => sv + (st.weight || 0) * (st.reps || 0), 0), 0);
      const durMinRaw = w.durationMin != null ? safeNonNeg(w.durationMin) : w.durationSec != null ? safeNonNeg(w.durationSec) / 60 : 40;
      myState.sessions.push({
        id: uid("ogi"),
        title: w.name || w.title || "导入力量训练",
        category: "fitness",
        date: String(w.date || w.startedAt || todayStr()).slice(0, 10),
        durationMin: Math.max(1, Math.round(durMinRaw || 40)),
        totalSets,
        totalVolumeKg: Math.round(totalVol),
        prCount: 0,
        exercises: exList
      });
      addedS++;
    }
    myState.sessions.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    activeHistoryCache = null;
    return { addedR: 0, addedS };
  }

  /* ==================== EVENTS ==================== */
  function bindModalEvents() {
    $("kr-og-active-backdrop").addEventListener("click", () => closeActiveModal(true));
    $("kr-og-min-btn").addEventListener("click", () => closeActiveModal(true));
    $("kr-og-discard-btn").addEventListener("click", (ev) => {
      const btn = ev.currentTarget;
      const doneCnt = (activeWorkout?.exercises || []).reduce((acc, ex) => acc + (ex.sets || []).filter((s) => s.done).length, 0);
      // Zero-friction 1-tap cancel when user tapped by mistake & completed 0 sets; 2-tap confirm otherwise (never window.confirm!)
      if (doneCnt > 0 && !armTwoTapConfirm(btn, "确认放弃？", "🗑 放弃/删除本次")) return;
      closeActiveModal(false);
      kr()?.showToast?.(doneCnt > 0 ? "已放弃并删除本次训练" : "已取消本次未开始的训练 ✓", 2000);
    });
    $("kr-og-finish-btn").addEventListener("click", finishActiveWorkout);
    $("kr-og-act-title").addEventListener("input", (e) => {
      if (activeWorkout) { activeWorkout.title = e.target.value; saveLocalDraft(); }
    });
    $("kr-og-wake-btn").addEventListener("click", () => {
      wakeLockWanted = !wakeLockWanted;
      $("kr-og-wake-btn").classList.toggle("is-on", wakeLockWanted);
      syncWakeLock(wakeLockWanted);
    });
    $("kr-og-add-ex-btn").addEventListener("click", () => {
      openExercisePicker((ex) => {
        if (!activeWorkout) return;
        const { prevByEx } = activeHistoryCache || (activeHistoryCache = buildHistoryIndex());
        const prev = prevByEx[ex.id] || [];
        activeWorkout.exercises.push({
          uid: uid("ax"),
          exerciseId: ex.id,
          name: ex.name,
          muscle: ex.muscle,
          mode: ex.mode,
          restSec: myState?.defaultRestSec || 60,
          sets: [0, 1, 2].map((i) => ({
            id: uid("st"),
            type: "N",
            weight: prev[i]?.weight ?? "",
            reps: prev[i]?.reps ?? (ex.mode === "reps" ? 12 : 10),
            sec: prev[i]?.sec ?? (ex.mode === "timed" ? 45 : ""),
            prevText: prev[i] ? (ex.mode === "timed" ? `${prev[i].sec}s` : ex.mode === "reps" ? `${prev[i].reps}次` : `${prev[i].weight}×${prev[i].reps}`) : "—",
            done: false,
            isPr: false
          }))
        });
        saveLocalDraft();
        renderActiveExercises();
      });
    });

    $("kr-og-rest-minus").addEventListener("click", () => adjustRestTimer(-15));
    $("kr-og-rest-plus").addEventListener("click", () => adjustRestTimer(15));
    $("kr-og-rest-skip").addEventListener("click", stopRestTimer);

    $("kr-og-picker-q").addEventListener("input", renderPicker);
    $("kr-og-custom-add-btn").addEventListener("click", () => {
      const name = ($("kr-og-custom-name").value || "").trim();
      if (!name) return kr()?.showToast?.("请填写自定义动作名");
      const ex = {
        id: uid("cex"),
        name,
        en: "Custom",
        muscle: $("kr-og-custom-muscle").value,
        mode: $("kr-og-custom-mode").value
      };
      myState.customExercises = [...(myState.customExercises || []), ex];
      $("kr-og-custom-name").value = "";
      syncStateToServer();
      if (pickerCallback) {
        if (kr()?.closeModal) kr().closeModal("kr-og-picker-modal");
        else $("kr-og-picker-modal").hidden = true;
        pickerCallback(ex);
      } else renderPicker();
    });

    // Google Drive sync & restore + JSON import/export
    $("kr-og-drive-push-btn").addEventListener("click", async () => {
      const btn = $("kr-og-drive-push-btn");
      btn.disabled = true; btn.textContent = "同步中…";
      try {
        await syncStateToServer();
        const res = await kr().apiFetch(`${API_BASE}/drive-sync`, { method: "POST" });
        if (!res?.ok) throw new Error(res?.data?.error || "同步失败");
        driveConnected = true;
        renderAll();
        kr()?.showToast?.("☁️ 已成功同步至 Google 云盘 (opengym-strength.json)");
      } catch (e) {
        kr()?.showToast?.(e?.message || "云盘同步失败");
      } finally {
        btn.disabled = false; btn.textContent = "☁️ 立即同步到云盘";
      }
    });

    $("kr-og-drive-pull-btn").addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      if (!armTwoTapConfirm(btn, "再点确认从云盘恢复", "⬇️ 从云盘恢复我的档案")) return;
      btn.disabled = true; btn.textContent = "恢复中…";
      try {
        const res = await kr().apiFetch(`${API_BASE}/drive-restore`, { method: "POST" });
        if (!res?.ok) throw new Error(res?.data?.error || "恢复失败");
        myState = res.data.myState;
        const role = kr()?.myRole?.() || "him";
        try { localStorage.setItem(CACHE_PREFIX + role, JSON.stringify(myState)); } catch {}
        activeHistoryCache = null;
        renderAll();
        kr()?.showToast?.("✅ 已从 Google 云盘成功恢复档案！");
      } catch (e) {
        kr()?.showToast?.(e?.message || "恢复失败");
      } finally {
        btn.disabled = false; btn.textContent = "⬇️ 从云盘恢复我的档案";
      }
    });

    $("kr-og-json-export-btn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify({ format: "opengym-kinetic-v1", exportedAt: new Date().toISOString(), ...myState }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `opengym-${kr()?.myRole?.() || "me"}-${todayStr()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    $("kr-og-json-import-inp").addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const { addedR, addedS } = parseImportedOpenGymJson(await f.text());
        await syncStateToServer();
        renderAll();
        kr()?.showToast?.(`📥 导入成功：+${addedR} 个计划，+${addedS} 次记录`);
      } catch (err) {
        kr()?.showToast?.(err?.message || "JSON 格式无法识别");
      }
      e.target.value = "";
    });
  }

  document.addEventListener("click", (e) => {
    const closeId = e.target.closest("[data-og-close]")?.dataset?.ogClose;
    if (closeId) {
      if (kr()?.closeModal) kr().closeModal(closeId);
      else if ($(closeId)) $(closeId).hidden = true;
      return;
    }

    const resumeDiscardBtn = e.target.closest("#kr-og-resume-discard-btn");
    if (resumeDiscardBtn) {
      e.stopPropagation();
      const doneCnt = (activeWorkout?.exercises || []).reduce((acc, ex) => acc + (ex.sets || []).filter((s) => s.done).length, 0);
      if (doneCnt > 0 && !armTwoTapConfirm(resumeDiscardBtn, "确认删？", "删除")) return;
      closeActiveModal(false);
      kr()?.showToast?.(doneCnt > 0 ? "已删除未完成的训练 ✓" : "已取消本次误触训练 ✓", 2000);
      return;
    }

    if (e.target.closest("#kr-og-resume-bar")) { openActiveModal(); return; }
    if (e.target.closest("#kr-og-start-empty-btn")) { startWorkoutFromRoutine(null, e.target.closest("#kr-og-start-empty-btn")); return; }
    if (e.target.closest("#kr-og-new-rt-btn")) { openRoutineEditor(null); return; }
    if (e.target.closest("#kr-og-open-drive-btn") || e.target.closest("[data-og-open-drive]")) {
      mountModalsOnce();
      if (kr()?.openModal) kr().openModal("kr-og-drive-modal");
      else $("kr-og-drive-modal").hidden = false;
      return;
    }
    if (e.target.closest("#kr-og-jump-pr-btn")) { kr()?.switchTab?.("logs"); return; }

    const startBtn = e.target.closest("[data-og-start]");
    const startId = startBtn?.dataset?.ogStart;
    if (startId) {
      const rt = (myState?.routines || []).find((x) => x.id === startId);
      if (rt) startWorkoutFromRoutine(rt, startBtn);
      return;
    }

    const editRtId = e.target.closest("[data-og-edit-rt]")?.dataset?.ogEditRt;
    if (editRtId) {
      const rt = (myState?.routines || []).find((x) => x.id === editRtId);
      if (rt) openRoutineEditor(rt);
      return;
    }

    const delRtBtn = e.target.closest("[data-og-del-rt]");
    const delRtId = delRtBtn?.dataset?.ogDelRt;
    if (delRtId) {
      if (!armTwoTapConfirm(delRtBtn, "确认？", "删")) return;
      myState.routines = (myState.routines || []).filter((x) => x.id !== delRtId);
      renderTodayCard();
      syncStateToServer();
      kr()?.showToast?.("已删除训练计划 ✓");
      return;
    }

    const delSessBtn = e.target.closest("[data-og-del-sess]");
    const delSessId = delSessBtn?.dataset?.ogDelSess;
    if (delSessId) {
      if (!armTwoTapConfirm(delSessBtn, "确认删？", "删除")) return;
      const targetSess = (myState.sessions || []).find((x) => x.id === delSessId) || null;
      myState.sessions = (myState.sessions || []).filter((x) => x.id !== delSessId);
      activeHistoryCache = null;
      renderLogsStatsCard();
      syncStateToServer();
      // Also delete the linked gym_workouts check-in so Today feed, Weekly Rings & Heatmap stay 100% synced!
      if (targetSess && kr()?.getState) {
        const st = kr().getState();
        const me = kr().myRole?.() || "him";
        const linkedWk = (st.workouts || []).find((w) => {
          if (w.ownerRole !== me) return false;
          if (targetSess.linkedWorkoutId && w.id === targetSess.linkedWorkoutId) return true;
          return w.workoutDate === targetSess.date && w.title === targetSess.title && Number(w.durationMin) === Number(targetSess.durationMin);
        });
        if (linkedWk?.id) {
          kr().apiFetch(`${kr().GYM_CLIENT_CONSTRAINTS.GYM_BASE}/workouts/${encodeURIComponent(linkedWk.id)}`, { method: "DELETE" })
            .then((r) => {
              if (r?.ok) {
                st.workouts = (st.workouts || []).filter((w) => w.id !== linkedWk.id);
                kr().recomputeClientSummary?.();
                kr().saveCurrentSwrSnapshot?.();
                kr().markTabsDirty?.("today", "logs");
                kr().renderNavBadges?.();
                kr().renderActiveTab?.();
              }
            })
            .catch(() => {});
        }
      }
      kr()?.showToast?.("已删除这条力量训练记录 ✓");
      return;
    }

    // Active workout actions
    const cyclePair = e.target.closest("[data-st-cycle]")?.dataset?.stCycle;
    if (cyclePair && activeWorkout) {
      const [eu, sid] = cyclePair.split(":");
      const ex = activeWorkout.exercises.find((x) => x.uid === eu);
      const st = ex?.sets?.find((x) => x.id === sid);
      if (st) {
        st.type = SET_CYCLE[(SET_CYCLE.indexOf(st.type) + 1) % SET_CYCLE.length];
        saveLocalDraft();
        renderActiveExercises();
      }
      return;
    }

    const donePair = e.target.closest("[data-st-done]")?.dataset?.stDone;
    if (donePair && activeWorkout) {
      const [eu, sid] = donePair.split(":");
      const ex = activeWorkout.exercises.find((x) => x.uid === eu);
      const st = ex?.sets?.find((x) => x.id === sid);
      if (st) {
        st.done = !st.done;
        st.isPr = st.done ? checkSetPr(ex, st) : false;
        if (st.done) {
          startRestTimer(ex.restSec || 60);
          if (st.isPr) kr()?.showToast?.(`🏆 新纪录！${ex.name} 刷新个人 PR！`);
        }
        saveLocalDraft();
        renderActiveExercises();
      }
      return;
    }

    const addSetEx = e.target.closest("[data-ax-add-set]")?.dataset?.axAddSet;
    if (addSetEx && activeWorkout) {
      const ex = activeWorkout.exercises.find((x) => x.uid === addSetEx);
      if (ex) {
        const last = ex.sets[ex.sets.length - 1] || {};
        ex.sets.push({ id: uid("st"), type: "N", weight: last.weight ?? "", reps: last.reps ?? "", sec: last.sec ?? "", prevText: "—", done: false, isPr: false });
        saveLocalDraft();
        renderActiveExercises();
      }
      return;
    }

    const remEx = e.target.closest("[data-ax-remove]")?.dataset?.axRemove;
    if (remEx && activeWorkout) {
      activeWorkout.exercises = activeWorkout.exercises.filter((x) => x.uid !== remEx);
      saveLocalDraft();
      renderActiveExercises();
      return;
    }

    const restEx = e.target.closest("[data-ax-rest]")?.dataset?.axRest;
    if (restEx && activeWorkout) {
      const ex = activeWorkout.exercises.find((x) => x.uid === restEx);
      if (ex) startRestTimer(ex.restSec || 60);
      return;
    }

    // Picker actions
    const pkM = e.target.closest("[data-pk-muscle]")?.dataset?.pkMuscle;
    if (pkM) { pickerMuscle = pkM; renderPicker(); return; }

    const pkId = e.target.closest("[data-pk-pick]")?.dataset?.pkPick;
    if (pkId) {
      const ex = allExercises().find((x) => x.id === pkId);
      if (ex && pickerCallback) {
        if (kr()?.closeModal) kr().closeModal("kr-og-picker-modal");
        else $("kr-og-picker-modal").hidden = true;
        pickerCallback(ex);
      }
      return;
    }

    // Routine editor actions
    if (e.target.closest("#kr-og-rt-add-ex-btn") && editingRoutine) {
      editingRoutine.name = $("kr-og-rt-name")?.value || editingRoutine.name;
      editingRoutine.category = $("kr-og-rt-cat")?.value || editingRoutine.category;
      openExercisePicker((ex) => {
        editingRoutine.exercises.push({
          exerciseId: ex.id,
          name: ex.name,
          muscle: ex.muscle,
          mode: ex.mode,
          defaultSets: 3,
          targetReps: 10,
          targetSec: 45,
          restSec: myState?.defaultRestSec || 60
        });
        renderRoutineEditorBody();
      });
      return;
    }

    const remRtIdx = e.target.closest("[data-rt-rem-ex]")?.dataset?.rtRemEx;
    if (remRtIdx !== undefined && editingRoutine) {
      editingRoutine.exercises.splice(Number(remRtIdx), 1);
      renderRoutineEditorBody();
      return;
    }

    if (e.target.closest("#kr-og-rt-save-btn") && editingRoutine) {
      const name = ($("kr-og-rt-name")?.value || "").trim();
      if (!name) return kr()?.showToast?.("请填写计划名称");
      editingRoutine.name = name;
      editingRoutine.category = $("kr-og-rt-cat")?.value || "fitness";
      editingRoutine.accent = editingRoutine.category === "posture" ? "mint" : "amber";
      const idx = (myState.routines || []).findIndex((r) => r.id === editingRoutine.id);
      if (idx >= 0) myState.routines[idx] = editingRoutine;
      else myState.routines.push(editingRoutine);
      if (kr()?.closeModal) kr().closeModal("kr-og-routine-modal");
      else $("kr-og-routine-modal").hidden = true;
      editingRoutine = null;
      renderTodayCard();
      syncStateToServer();
      kr()?.showToast?.("已保存训练计划");
    }
  });

  document.addEventListener("input", (e) => {
    const field = e.target.dataset?.stField;
    if (!field || !activeWorkout) return;
    const ex = activeWorkout.exercises.find((x) => x.uid === e.target.dataset.ex);
    const st = ex?.sets?.find((x) => x.id === e.target.dataset.st);
    if (st) {
      let val = e.target.value;
      if (val !== "") {
        const num = Number(val);
        if (!Number.isFinite(num) || num < 0) {
          val = "0";
          e.target.value = "0";
        }
      }
      st[field] = val;
      if (st.done) {
        st.isPr = checkSetPr(ex, st);
        const sum = computeActiveSummary();
        const volEl = $("kr-og-live-vol");
        if (volEl) {
          volEl.textContent = `${sum.totalSets} 组${sum.totalVolumeKg ? ` · ${sum.totalVolumeKg.toLocaleString("zh-CN")} kg` : ""}${sum.prCount ? ` · 🏆${sum.prCount}` : ""}`;
        }
        const rowEl = e.target.closest(".kr-og-set-row");
        const prevEl = rowEl?.querySelector(".kr-og-prev");
        if (prevEl) {
          prevEl.innerHTML = `${esc(st.prevText || "—")}${st.isPr ? `<span class="kr-og-pr-tag">PR</span>` : ""}`;
        }
      }
      saveLocalDraft();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    if (restEndMs) syncRestFromClock(true);
    if (activeWorkout) {
      updateLiveElapsedDisplays();
      const actModal = $("kr-og-active-modal");
      if (wakeLockWanted && actModal && !actModal.hidden) {
        syncWakeLock(true);
      }
    }
  });

  function renderAll() {
    renderTodayCard();
    renderLogsStatsCard();
  }

  window.KineticStrength = {
    onBoot() {
      const role = kr()?.myRole?.() || "him";
      if (loadedForRole !== role) {
        myState = null;
        activeWorkout = null;
        activeHistoryCache = null;
      }
      fetchStrengthData();
    },
    onLogout() {
      clearInterval(elapsedTimer);
      elapsedTimer = null;
      stopRestTimer();
      if (wakeLock) {
        wakeLock.release().catch(() => {});
        wakeLock = null;
      }
      ["kr-og-active-modal", "kr-og-picker-modal", "kr-og-routine-modal", "kr-og-drive-modal"].forEach((id) => {
        const el = $(id);
        if (el) el.hidden = true;
      });
      myState = null;
      partnerSummary = null;
      driveConnected = false;
      activeWorkout = null;
      editingRoutine = null;
      pickerCallback = null;
      loadedForRole = "";
      activeHistoryCache = null;
      const card = $("kr-og-card");
      if (card) { card.innerHTML = ""; card.hidden = true; }
      const stats = $("kr-og-stats-card");
      if (stats) { stats.innerHTML = ""; stats.hidden = true; }
    },
    cleanupActiveModal,
    onTabChange(tab) {
      if (tab === "today") renderTodayCard();
      else if (tab === "logs") renderLogsStatsCard();
    },
    removeLinkedSession(workout) {
      if (!workout || !myState?.sessions?.length) return;
      const before = myState.sessions.length;
      myState.sessions = myState.sessions.filter((s) => {
        if (s.linkedWorkoutId && s.linkedWorkoutId === workout.id) return false;
        if (s.date === workout.workoutDate && s.title === workout.title && Number(s.durationMin) === Number(workout.durationMin)) return false;
        return true;
      });
      if (myState.sessions.length !== before) {
        activeHistoryCache = null;
        renderLogsStatsCard();
        syncStateToServer();
      }
    },
    render: renderAll
  };

  if (window.KineticRoom?.getState?.()?.authenticated) {
    window.KineticStrength.onBoot();
  }
})();
