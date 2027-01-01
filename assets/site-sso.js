(function () {
  "use strict";

  const API_BASE = "/api/journal";
  const CHANNEL_NAME = "sanctuary-sso-v1";
  const STORAGE_KEY = "sanctuary-sso-event";
  const TAB_ID =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : "tab_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);

  const SPACES = [
    { id: "home", label: "学术主页", href: "/", short: "主页" },
    { id: "desk", label: "个人工作台", href: "/desk/", short: "工作台" },
    { id: "journal", label: "午后书房", href: "/journal/", short: "书房" },
    { id: "withnana", label: "千里暖居 · 栖光", href: "/withnana/", short: "暖居" },
    { id: "gym", label: "栖光运动间 · Kinetic Room", href: "/gym/", short: "运动间" },
    { id: "resume", label: "简历工坊", href: "/resume/", short: "简历" },
    { id: "stats", label: "访客观测台", href: "/stats/", short: "观测台" }
  ];

  const GOOGLE_ERROR_MESSAGES = {
    unauthorized: "该 Google 账号与已绑定的主人账号不一致，已拒绝登录。",
    cancelled: "已取消 Google 登录授权。",
    state_invalid: "Google 登录状态已过期，请重新点击登录。",
    token_failed: "Google 授权校验失败，请稍后重试。",
    profile_failed: "未能获取 Google 账号信息，请稍后重试。",
    error: "Google 登录未能完成，请重试或改用密码登录。"
  };

  const GOOGLE_G_SVG =
    '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" style="flex-shrink:0">' +
    '<path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>' +
    '<path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/>' +
    '<path fill="#FBBC05" d="M5.27 14.29A7.12 7.12 0 0 1 4.9 12c0-.79.14-1.56.37-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z"/>' +
    '<path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>' +
    "</svg>";

  function getGoogleLoginUrl(nextPath) {
    const safeNext =
      typeof nextPath === "string" &&
      nextPath.startsWith("/") &&
      !nextPath.startsWith("//") &&
      !nextPath.includes("\\")
        ? nextPath
        : "/";
    return `${API_BASE}/google/auth-start?intent=login&next=${encodeURIComponent(safeNext)}`;
  }

  function consumeGoogleAuthStatus(options) {
    const opts = options || {};
    const preserveConnected = opts.preserveConnected !== false;
    try {
      const url = new URL(window.location.href);
      const code = url.searchParams.get("google") || "";
      if (!code) return { code: "", errorMessage: "" };
      if (code === "connected" && preserveConnected) {
        return { code: "connected", errorMessage: "" };
      }
      url.searchParams.delete("google");
      const clean = url.pathname + (url.searchParams.toString() ? "?" + url.searchParams.toString() : "") + url.hash;
      window.history.replaceState({}, "", clean);
      return {
        code,
        errorMessage: GOOGLE_ERROR_MESSAGES[code] || ""
      };
    } catch {
      return { code: "", errorMessage: "" };
    }
  }

  function broadcast(type) {
    const payload = {
      type,
      tabId: TAB_ID,
      ts: Date.now(),
      r: Math.random().toString(36).slice(2, 10)
    };
    try {
      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel(CHANNEL_NAME);
        ch.postMessage(payload);
        ch.close();
      }
    } catch {}
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }

  function subscribe(handlers) {
    const h = handlers || {};
    let lastSig = "";
    const lastTypeTs = Object.create(null);

    function dispatch(msg) {
      if (!msg || typeof msg !== "object") return;
      if (msg.tabId && msg.tabId === TAB_ID) return;
      const sig = `${msg.type}:${msg.ts || 0}:${msg.r || ""}`;
      if (sig === lastSig) return;
      const now = Date.now();
      if (msg.type && lastTypeTs[msg.type] && now - lastTypeTs[msg.type] < 500) return;
      lastSig = sig;
      if (msg.type) lastTypeTs[msg.type] = now;
      if (msg.type === "logout" && typeof h.onLogout === "function") {
        try {
          h.onLogout(msg);
        } catch {}
      } else if (msg.type === "login" && typeof h.onLogin === "function") {
        try {
          h.onLogin(msg);
        } catch {}
      }
    }

    let channel = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = function (ev) {
          dispatch(ev && ev.data);
        };
      }
    } catch {
      channel = null;
    }

    function onStorage(ev) {
      if (!ev || ev.key !== STORAGE_KEY || !ev.newValue) return;
      try {
        dispatch(JSON.parse(ev.newValue));
      } catch {}
    }
    window.addEventListener("storage", onStorage);

    return function unsubscribe() {
      if (channel) {
        try {
          channel.close();
        } catch {}
      }
      window.removeEventListener("storage", onStorage);
    };
  }

  window.SanctuarySSO = {
    API_BASE,
    CHANNEL_NAME,
    STORAGE_KEY,
    SPACES,
    GOOGLE_G_SVG,
    getGoogleLoginUrl,
    consumeGoogleAuthStatus,
    broadcastLogin: function () {
      broadcast("login");
    },
    broadcastLogout: function () {
      broadcast("logout");
    },
    subscribe
  };
})();
