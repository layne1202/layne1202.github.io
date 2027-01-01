/**
 * 千里暖居 · 栖光 — 娜娜姨妈日温暖呵护模块 (Warm Period Sanctuary)
 * - 平时完全隐藏（零打扰），仅在经期（尤其是第 1 天）温柔开启全屋暖光氛围与贴心陪伴卡
 * - 娜娜端：真诚口语暖心问候 + 15分钟暖宝宝热敷计时与慢呼吸引导 + 一键叫振国/想喝热的/今日躺平
 * - 振国端：姨妈第 1 天体贴提醒 + 一键递热红糖姜茶（直落客厅茶杯）+ 一键复制热饮外卖备注 + 直达聊天
 */
(function () {
  "use strict";

  const HOT_TEA_DELIVERY_NOTE =
    "女生生理期喝的，麻烦一定做滚烫热的、去冰全糖，姜味暖一点，辛苦商家多套一个保温袋，谢谢！";

  const DAY1_HIM_MESSAGES = [
    "今天第一天最容易难受，别硬撑也别碰凉的。先喝口热水贴好暖宝宝，想聊天或安静歇着都行，我一直都在。",
    "乖乖先捂好暖宝宝，今天什么烦心事都往后放。想喝什么热的告诉我，晚上我早点空出时间陪你说话。"
  ];

  const ESC = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  let heatTimerId = 0;
  let heatRemainingSec = 0;
  let heatEndAtMs = 0;
  let heatRunning = false;
  let hostRef = null;
  let lastRenderSig = "";
  let greetedDay1Key = "";

  function getPeriodState(state) {
    try {
      return window.WithNanaCottageController?.computePeriodCareState?.(state?.cottageV2?.prefs?.periodCare) || null;
    } catch {
      return null;
    }
  }

  function formatMmSs(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function syncHeatDom() {
    const box = document.getElementById("wn-ps-heat-box");
    const clockEl = document.getElementById("wn-ps-heat-clock");
    const breathEl = document.getElementById("wn-ps-heat-breath");
    const btnEl = document.getElementById("wn-ps-btn-heat");
    if (box) box.hidden = !heatRunning && heatRemainingSec <= 0;
    if (clockEl) clockEl.textContent = formatMmSs(heatRemainingSec || 15 * 60);
    if (btnEl) {
      btnEl.classList.toggle("is-active", heatRunning);
      btnEl.textContent = heatRunning ? `🔥 热敷中 ${formatMmSs(heatRemainingSec)}` : "🔥 陪你热敷 15 分钟";
    }
    if (breathEl && heatRunning) {
      // Gentle 10s calm breathing rhythm: 4s inhale -> 6s slow warm exhale
      const phase = (15 * 60 - heatRemainingSec) % 10;
      breathEl.textContent = phase < 4 ? "慢慢吸气，让小腹放松一点…" : "轻轻呼气，感受暖意散开…";
    }
  }

  function syncHeatFromWallClock() {
    if (!heatRunning || !heatEndAtMs) return;
    const rem = Math.max(0, Math.ceil((heatEndAtMs - Date.now()) / 1000));
    heatRemainingSec = rem;
    if (rem <= 0) {
      stopHeatTimer(true);
      return;
    }
    syncHeatDom();
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && heatRunning) {
      syncHeatFromWallClock();
    }
  });

  function stopHeatTimer(finished = false) {
    if (heatTimerId) {
      clearInterval(heatTimerId);
      heatTimerId = 0;
    }
    heatRunning = false;
    heatEndAtMs = 0;
    heatRemainingSec = 0;
    if (finished) {
      try { window.WithNanaCottageData?.CottageAudio?.playFoley?.("chime"); } catch {}
      hostRef?.showToast?.("🫖 15 分钟热敷完成啦，喝两口温水慢慢歇会儿 ♡", 3800);
    }
    syncHeatDom();
  }

  function toggleHeatTimer() {
    if (heatRunning) {
      if (heatEndAtMs) {
        heatRemainingSec = Math.max(1, Math.ceil((heatEndAtMs - Date.now()) / 1000));
      }
      if (heatTimerId) {
        clearInterval(heatTimerId);
        heatTimerId = 0;
      }
      heatRunning = false;
      heatEndAtMs = 0;
      syncHeatDom();
      return;
    }
    if (heatRemainingSec <= 0) heatRemainingSec = 15 * 60;
    heatRunning = true;
    heatEndAtMs = Date.now() + heatRemainingSec * 1000;
    try { window.WithNanaCottageData?.CottageAudio?.playFoley?.("chime"); } catch {}
    hostRef?.showToast?.("🔥 已开启 15 分钟暖宝宝热敷陪伴，乖乖盖好小毯子 ♡", 3000);
    syncHeatDom();
    heatTimerId = window.setInterval(syncHeatFromWallClock, 1000);
  }

  function getLatestWarmCareNote(pcState) {
    if (!pcState) return null;
    if (pcState.sosRespondedFresh && pcState.sos?.responseText) {
      return {
        emoji: pcState.sos.responseEmoji || "🫖",
        drink: pcState.sos.responseDrink || "红糖姜茶",
        text: pcState.sos.responseText
      };
    }
    const latest = (pcState.careHistory || [])[0];
    if (latest && latest.at && Date.now() - Date.parse(latest.at) < 24 * 3600 * 1000) {
      return {
        emoji: latest.emoji || "🫖",
        drink: latest.drink || "红糖姜茶",
        text: latest.message || ""
      };
    }
    return null;
  }

  function buildHerCopy(day, herName) {
    if (day <= 1) {
      return {
        badge: "姨妈第 1 天 · 暖窝模式",
        title: `${herName}，今天第一天，好好照顾自己`,
        note: DAY1_HIM_MESSAGES[0]
      };
    }
    if (day === 2) {
      return {
        badge: "经期第 2 天 · 温和呵护",
        title: `${herName}，第二天也别大意`,
        note: "今天继续少碰凉的，中午记得吃点热乎的。要是腰酸或者犯困就早点歇着，晚上我陪你说话。"
      };
    }
    return {
      badge: `经期第 ${day} 天 · 慢慢回暖`,
      title: `${herName}，这几天辛苦啦`,
      note: "应该比前两天舒服一点了吧，还是别喝冰饮、晚上盖好肚子早点睡。"
    };
  }

  function buildHimCopy(day, herName) {
    if (day <= 1) {
      return {
        badge: "姨妈第 1 天 · 重点呵护",
        title: `${herName}今天姨妈来了（第 1 天）`,
        note: "第一天最容易肚子疼、手脚冰凉和委屈——别讲大道理，先问她想喝什么热的，今晚早点空出时间打语音陪她。"
      };
    }
    return {
      badge: `经期第 ${day} 天 · 持续体贴`,
      title: `${herName}正在经期第 ${day} 天`,
      note: "这两天她精力会弱一些，多主动问候、多顺着她一点，记得提醒她喝热水、别着凉。"
    };
  }

  let quickSignalInFlight = false;

  async function sendQuickSignal(emoji, text, okToast, btn = null) {
    if (!hostRef?.apiFetch || quickSignalInFlight) return;
    quickSignalInFlight = true;
    if (btn) btn.disabled = true;
    try {
      const res = await hostRef.apiFetch("/signals", {
        method: "POST",
        body: JSON.stringify({ kind: "note", emoji, text })
      });
      if (res?.ok) {
        try { window.WithNanaCottageData?.CottageAudio?.playFoley?.("chime"); } catch {}
        hostRef.showToast?.(okToast, 3200);
      } else {
        hostRef.showToast?.(res?.data?.error || "发送稍慢，请重试", 2200);
      }
    } catch {
      hostRef.showToast?.("网络有点慢，请稍后再试", 2200);
    } finally {
      quickSignalInFlight = false;
      if (btn && btn.isConnected) btn.disabled = false;
    }
  }

  async function sendWarmTeaToHer(btn) {
    if (!hostRef?.apiFetch) return;
    const orig = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "温茶中…";
    }
    try {
      const res = await hostRef.apiFetch("/home/prefs", {
        method: "PUT",
        body: JSON.stringify({
          periodCare: {
            action: "send_tea_card",
            drink: "红糖姜茶",
            emoji: "🫖",
            type: "tea_card",
            message: "给你泡好一杯滚烫的红糖姜茶放客厅茶几啦，乖乖捂好暖宝宝，别硬撑，我一直陪着你 ♡"
          }
        })
      });
      if (res?.ok && res.data?.cottageV2) {
        const st = hostRef.getState?.();
        if (st) st.cottageV2 = res.data.cottageV2;
        try { window.WithNanaCottageData?.CottageAudio?.playFoley?.("chime"); } catch {}
        hostRef.showToast?.("🫖 已给娜娜递上一杯热红糖姜茶，她的客厅茶杯已亮起暖光 ♡", 3400);
        hostRef.onUpdated?.();
      } else {
        hostRef.showToast?.(res?.data?.error || "发送失败，请稍后重试", 2400);
      }
    } catch {
      hostRef.showToast?.("网络波动，请稍后再试", 2400);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = orig;
      }
    }
  }

  async function copyTakeoutNote() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(HOT_TEA_DELIVERY_NOTE);
        hostRef?.showToast?.("📋 已复制热饮外卖备注，直接去下单吧 ♡", 2800);
        return;
      }
    } catch {}
    hostRef?.showToast?.(`备注：${HOT_TEA_DELIVERY_NOTE}`, 4500);
  }

  function maybeGreetNanaOnDay1(state, pcState) {
    if (!state || !pcState || state.viewer?.role !== "her") return;
    if (!pcState.isOnPeriod || pcState.periodDay !== 1) return;
    const key = `wn-day1-greet:${pcState.activeCycle?.startDate || pcState.today}`;
    if (greetedDay1Key === key) return;
    try {
      if (localStorage.getItem(key) === "1") {
        greetedDay1Key = key;
        return;
      }
      localStorage.setItem(key, "1");
    } catch {}
    greetedDay1Key = key;
    window.setTimeout(() => {
      try { window.__wnCottageCtrl?.showPeriodDay1Embrace?.(); } catch {}
    }, 650);
  }

  function sync(state, host) {
    if (host) hostRef = host;
    const card = document.getElementById("wn-period-care-card");
    const shell = document.getElementById("wn-cottage-shell");
    const pcState = getPeriodState(state);
    const active = Boolean(pcState?.isOnPeriod);
    const isDay1 = Boolean(active && pcState.periodDay === 1);
    const myRole = state?.viewer?.role || "him";
    const isHer = myRole === "her";
    const himName = state?.profile?.him?.name || "振国";
    const herName = state?.profile?.her?.name || "娜娜";

    // Soften & warm the whole living room atmosphere during Nana's period (strongest on Day 1)
    document.body.classList.toggle("is-period-sanctuary", active);
    document.body.classList.toggle("is-period-day1", isDay1);
    if (shell) {
      shell.classList.toggle("is-period-warm", active);
      shell.classList.toggle("is-period-day1", isDay1);
    }

    if (!card) return;
    if (!active) {
      if (heatRunning) stopHeatTimer(false);
      card.hidden = true;
      lastRenderSig = "";
      return;
    }

    const warmNote = getLatestWarmCareNote(pcState);
    const sig = [
      myRole,
      pcState.periodDay,
      pcState.activeCycle?.startDate || "",
      pcState.sosActive ? "1" : "0",
      warmNote?.text || "",
      himName,
      herName
    ].join("|");

    card.hidden = false;
    card.classList.toggle("is-day1", isDay1);
    card.classList.toggle("is-her-view", isHer);
    card.classList.toggle("is-him-view", !isHer);

    if (sig !== lastRenderSig) {
      lastRenderSig = sig;
      const copy = isHer ? buildHerCopy(pcState.periodDay, herName) : buildHimCopy(pcState.periodDay, herName);
      card.innerHTML = `
        <div class="wn-ps-head">
          <div class="wn-ps-title-wrap">
            <span class="wn-ps-badge">${ESC(copy.badge)}</span>
            <strong class="wn-ps-title">${ESC(copy.title)}</strong>
          </div>
          <button type="button" class="wn-ps-cal-btn" id="wn-ps-open-cal">暖茶日历 →</button>
        </div>
        <p class="wn-ps-note">${ESC(copy.note)}</p>
        ${
          isHer && warmNote?.text
            ? `<div class="wn-ps-him-quote">
                 <span class="wn-ps-hq-ico" aria-hidden="true">${ESC(warmNote.emoji)}</span>
                 <div>
                   <small>${ESC(himName)}刚给你留了暖心话 · ${ESC(warmNote.drink)}</small>
                   <p>“${ESC(warmNote.text)}”</p>
                 </div>
               </div>`
            : ""
        }
        ${
          isHer
            ? `<div class="wn-ps-heat-box" id="wn-ps-heat-box" hidden>
                 <div class="wn-ps-heat-orb" aria-hidden="true">🔥</div>
                 <div class="wn-ps-heat-meta">
                   <strong id="wn-ps-heat-clock">15:00</strong>
                   <span id="wn-ps-heat-breath">慢慢吸气，让小腹放松一点…</span>
                 </div>
                 <button type="button" class="wn-ps-heat-stop" id="wn-ps-heat-stop">结束</button>
               </div>
               <div class="wn-ps-acts is-her">
                 <button type="button" class="wn-ps-btn is-primary" id="wn-ps-btn-heat">🔥 陪你热敷 15 分钟</button>
                 <button type="button" class="wn-ps-btn is-sos" id="wn-ps-btn-sos">${pcState.sosActive ? "❤️‍🩹 已亮暖红灯 · 查看" : `❤️‍🩹 有点难受叫${ESC(himName)}`}</button>
                 <button type="button" class="wn-ps-btn" id="wn-ps-btn-tea">🍵 想喝热乎乎的</button>
                 <button type="button" class="wn-ps-btn" id="wn-ps-btn-rest">🛌 今天只想躺平</button>
               </div>`
            : `<div class="wn-ps-acts is-him">
                 <button type="button" class="wn-ps-btn is-primary" id="wn-ps-btn-send-tea">🫖 递一杯红糖姜茶</button>
                 <button type="button" class="wn-ps-btn" id="wn-ps-btn-copy-note">📋 复制热饮外卖备注</button>
                 <button type="button" class="wn-ps-btn" id="wn-ps-btn-chat">💬 去聊天室哄哄她</button>
               </div>`
        }
      `;

      card.querySelector("#wn-ps-open-cal")?.addEventListener("click", () => {
        window.__wnCottageCtrl?.openCupsModal?.();
      });
      if (isHer) {
        card.querySelector("#wn-ps-btn-heat")?.addEventListener("click", toggleHeatTimer);
        card.querySelector("#wn-ps-heat-stop")?.addEventListener("click", () => stopHeatTimer(false));
        card.querySelector("#wn-ps-btn-sos")?.addEventListener("click", () => {
          window.__wnCottageCtrl?.openCupsModal?.();
        });
        card.querySelector("#wn-ps-btn-tea")?.addEventListener("click", (ev) => {
          sendQuickSignal("🍵", "姨妈来了想喝杯热乎乎的红糖姜茶或热饮啦～", `🍵 已经悄悄告诉${himName}你想喝热饮啦 ♡`, ev.currentTarget);
        });
        card.querySelector("#wn-ps-btn-rest")?.addEventListener("click", (ev) => {
          sendQuickSignal("🛌", `姨妈第 ${pcState.periodDay} 天今天想乖乖躺平休息，晚上抱抱我～`, `🛌 已开启今日躺平模式并告诉${himName}啦，安心歇着 ♡`, ev.currentTarget);
        });
      } else {
        card.querySelector("#wn-ps-btn-send-tea")?.addEventListener("click", (ev) => sendWarmTeaToHer(ev.currentTarget));
        card.querySelector("#wn-ps-btn-copy-note")?.addEventListener("click", copyTakeoutNote);
        card.querySelector("#wn-ps-btn-chat")?.addEventListener("click", () => hostRef?.switchTab?.("chat"));
      }
      syncHeatDom();
    }

    maybeGreetNanaOnDay1(state, pcState);
  }

  window.WithNanaPeriodSanctuary = {
    sync,
    toggleHeatTimer,
    stopHeatTimer: () => stopHeatTimer(false)
  };
})();
