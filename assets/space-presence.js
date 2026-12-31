/**
 * Shared Tri-Space Real-Time Presence Client (cottage / gym / study)
 * - Reports foreground room presence to /api/journal/withnana/presence every 15s while visible
 * - Immediately fires beacon "leave" on hidden/pagehide (guarded server-side by sessionId + space)
 * - Zero privacy leak: only room enum ("cottage" | "gym" | "study") and wave timestamps are exchanged
 */
(function () {
  "use strict";

  const PRESENCE_URL = "/api/journal/withnana/presence";
  const HEARTBEAT_MS = 15000;

  const SPACE_META = Object.freeze({
    cottage: Object.freeze({
      key: "cottage",
      label: "小屋",
      icon: "🏡",
      shortText: "在小屋",
      presentText: "正在小屋里",
      fromText: "从小屋"
    }),
    gym: Object.freeze({
      key: "gym",
      label: "运动间",
      icon: "🏃",
      shortText: "在运动间",
      presentText: "正在运动间",
      fromText: "从运动间"
    }),
    study: Object.freeze({
      key: "study",
      label: "书房",
      icon: "📖",
      shortText: "在书房",
      presentText: "正在书房里",
      fromText: "从书房"
    })
  });

  function getMeta(space) {
    return SPACE_META[space] || SPACE_META.cottage;
  }

  let active = false;
  let currentSpace = "cottage";
  let sessionId = "";
  let heartbeatTimer = 0;
  let lastPresence = null;
  let lastSeenWaveAtMs = 0;
  let waveBooted = false;
  let waveCooldownUntil = 0;
  let listenersBound = false;
  let callbacks = { onPresence: null, onWave: null };

  function makeSessionId(space) {
    return `sp_${space}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function handlePresenceResponse(pres) {
    if (!pres || typeof pres !== "object") return;
    lastPresence = pres;
    const waveAt = Number(pres.partnerWaveAtMs || 0);
    if (!waveBooted) {
      waveBooted = true;
      lastSeenWaveAtMs = waveAt;
    } else if (waveAt > lastSeenWaveAtMs) {
      lastSeenWaveAtMs = waveAt;
      if (typeof callbacks.onWave === "function") {
        try {
          callbacks.onWave(pres, getMeta(pres.partnerWaveFromSpace || pres.partnerSpace || "cottage"));
        } catch {}
      }
    }
    if (typeof callbacks.onPresence === "function") {
      try {
        callbacks.onPresence(pres);
      } catch {}
    }
  }

  async function sendState(state) {
    if (!active && state !== "leave") return null;
    const reqSessionId = sessionId;
    const reqSpace = currentSpace;
    try {
      const res = await fetch(PRESENCE_URL, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state, space: reqSpace, sessionId: reqSessionId })
      });
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      if (state !== "leave" && (!active || sessionId !== reqSessionId)) return null;
      if (data?.ok && data.presence) {
        handlePresenceResponse(data.presence);
        return data.presence;
      }
    } catch {}
    return null;
  }

  function sendLeaveBeacon() {
    if (!sessionId) return;
    const body = JSON.stringify({ state: "leave", space: currentSpace, sessionId });
    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon(PRESENCE_URL, blob)) return;
      }
    } catch {}
    try {
      fetch(PRESENCE_URL, {
        method: "POST",
        credentials: "include",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body
      }).catch(() => {});
    } catch {}
  }

  function startTimer() {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = window.setInterval(() => {
      if (active && !document.hidden) {
        sendState("heartbeat");
      }
    }, HEARTBEAT_MS);
  }

  function stopTimer() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = 0;
    }
  }

  function bindGlobalListenersOnce() {
    if (listenersBound) return;
    listenersBound = true;

    document.addEventListener("visibilitychange", () => {
      if (!active) return;
      if (document.hidden) {
        stopTimer();
        sendLeaveBeacon();
      } else {
        sendState("enter");
        startTimer();
      }
    });

    window.addEventListener("pageshow", (ev) => {
      if (ev.persisted && active && !document.hidden) {
        sendState("enter");
        startTimer();
      }
    });

    window.addEventListener("pagehide", () => {
      if (active) {
        stopTimer();
        sendLeaveBeacon();
      }
    });
  }

  function start(opts = {}) {
    const nextSpace = SPACE_META[opts.space] ? opts.space : "cottage";
    callbacks = {
      onPresence: typeof opts.onPresence === "function" ? opts.onPresence : callbacks.onPresence,
      onWave: typeof opts.onWave === "function" ? opts.onWave : callbacks.onWave
    };

    if (active && currentSpace === nextSpace) {
      if (lastPresence && typeof callbacks.onPresence === "function") {
        try { callbacks.onPresence(lastPresence); } catch {}
      }
      return;
    }

    if (active && currentSpace !== nextSpace && sessionId) {
      stopTimer();
      sendLeaveBeacon();
    }

    currentSpace = nextSpace;
    sessionId = makeSessionId(currentSpace);
    active = true;
    waveBooted = false;
    bindGlobalListenersOnce();

    if (!document.hidden) {
      sendState("enter");
      startTimer();
    }
  }

  function stop() {
    if (!active) return;
    active = false;
    stopTimer();
    sendLeaveBeacon();
    sessionId = "";
    lastPresence = null;
    waveBooted = false;
  }

  async function wave() {
    if (!active) return null;
    const now = Date.now();
    if (now < waveCooldownUntil) return lastPresence;
    waveCooldownUntil = now + 2200;
    return sendState("wave");
  }

  window.SpacePresence = {
    SPACE_META,
    getMeta,
    start,
    stop,
    wave,
    getLatest: () => lastPresence,
    getCurrentSpace: () => (active ? currentSpace : "")
  };
})();
