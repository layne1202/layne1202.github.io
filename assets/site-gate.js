/**
 * Unified Private Access Gate for Personal Homepage
 * Reuses the existing Cloudflare Worker PBKDF2-SHA256 + HttpOnly Cookie SSO session
 * shared across /journal/, /stats/, and /resume/.
 */
(function () {
  "use strict";

  const IS_LOCAL_HOST =
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "::1";
  const API_BASE = IS_LOCAL_HOST
    ? "/api/journal"
    : "https://journal-api.zhenguowang.dpdns.org/api/journal";
  const DARK_KEY = "homepage-dark-mode";
  const SESSION_HINT_KEY = "study-session-hint";
  const FRAGMENT_URL = "assets/home-shell.fragment.json?v=20261201b";

  const $ = (id) => document.getElementById(id);

  function setSessionHint(active) {
    try {
      if (active) localStorage.setItem(SESSION_HINT_KEY, "1");
      else localStorage.removeItem(SESSION_HINT_KEY);
    } catch {}
  }

  function applyGateDark(isDark) {
    document.body.classList.toggle("gate-dark", isDark);
    document.documentElement.classList.toggle("dark-mode-init", isDark);
    const btn = $("gate-theme-toggle");
    if (btn) {
      btn.setAttribute("aria-pressed", String(isDark));
      btn.textContent = isDark ? "暖光" : "深色";
    }
  }

  function initGateTheme() {
    let isDark = false;
    try {
      isDark = localStorage.getItem(DARK_KEY) === "1";
    } catch {}
    applyGateDark(isDark);
    $("gate-theme-toggle")?.addEventListener("click", () => {
      const next = !document.body.classList.contains("gate-dark");
      try {
        localStorage.setItem(DARK_KEY, next ? "1" : "0");
      } catch {}
      applyGateDark(next);
    });
  }

  function showGateBanner(msg, isInfo) {
    const el = $("gate-status-banner");
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = "";
      return;
    }
    el.hidden = false;
    el.classList.toggle("is-info", Boolean(isInfo));
    el.textContent = msg;
  }

  function dismissBootVeil() {
    const veil = $("site-boot-veil");
    if (!veil || veil.hidden) return;
    veil.classList.add("is-resolved");
    window.setTimeout(() => {
      veil.hidden = true;
    }, 240);
  }

  function revealGate() {
    const gate = $("site-lock-gate");
    if (gate) gate.hidden = false;
    dismissBootVeil();
    window.setTimeout(() => $("gate-username")?.focus(), 80);
  }

  async function apiFetch(path, options = {}) {
    const resp = await fetch(`${API_BASE}${path}`, {
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      },
      ...options
    });
    let data = null;
    try {
      data = await resp.json();
    } catch {}
    return { ok: resp.ok, status: resp.status, data };
  }

  function loadStylesheet(href) {
    return new Promise((resolve) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.onload = () => resolve();
      link.onerror = () => resolve();
      document.head.appendChild(link);
    });
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const sc = document.createElement("script");
      sc.src = src;
      sc.async = false;
      sc.onload = () => resolve();
      sc.onerror = (e) => reject(e);
      document.body.appendChild(sc);
    });
  }

  async function mountPrivateHomepage() {
    const resp = await fetch(FRAGMENT_URL, { cache: "no-store" });
    if (!resp.ok) throw new Error("Failed to load homepage content");
    const payload = await resp.json();

    // Load homepage stylesheet BEFORE swapping DOM to prevent any unstyled flash
    if (payload.stylesheet) {
      await loadStylesheet(payload.stylesheet);
    }

    // Update page title & remove gate-specific stylesheet and body class
    document.title = payload.title || "Zhenguo Wang | Academic Homepage";
    document.documentElement.lang = "en";
    document.body.classList.remove("is-site-locked", "gate-dark");
    try {
      const isDark = localStorage.getItem(DARK_KEY) === "1";
      document.body.classList.toggle("dark-mode", isDark);
      document.documentElement.classList.toggle("dark-mode-init", isDark);
    } catch {}
    document.body.id = "page-top";
    $("site-gate-css")?.remove();

    // Swap DOM cleanly with the authenticated homepage markup
    document.body.innerHTML = payload.bodyHtml;

    // Add a subtle one-click Lock / Sign-out button inside .quick-actions
    const quickActions = document.querySelector(".quick-actions");
    if (quickActions) {
      const lockBtn = document.createElement("button");
      lockBtn.type = "button";
      lockBtn.className = "tool-button";
      lockBtn.id = "site-lock-logout-btn";
      lockBtn.title = "退出登录并重新锁定主页 / Lock Homepage";
      lockBtn.textContent = "Lock";
      lockBtn.addEventListener("click", async () => {
        lockBtn.disabled = true;
        lockBtn.textContent = "...";
        try {
          await apiFetch("/auth/logout", { method: "POST" });
        } catch {}
        setSessionHint(false);
        window.location.reload();
      });
      quickActions.appendChild(lockBtn);
    }

    // Sequentially execute visitor-map.js and script.js to initialize all homepage features
    for (const src of payload.scripts || []) {
      await loadScript(src);
    }
  }

  async function handleLoginSubmit(ev) {
    ev.preventDefault();
    showGateBanner("");
    const username = ($("gate-username")?.value || "").trim();
    const password = $("gate-password")?.value || "";
    const remember = Boolean($("gate-remember")?.checked);
    const btn = $("gate-submit");

    if (!username || !password) {
      showGateBanner("请输入用户名和密码。");
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = "正在验证身份……";
    }

    try {
      const res = await apiFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password, remember })
      });
      if (!res.ok) {
        showGateBanner(res.data?.error || "用户名或密码不正确，请重试。");
        if (btn) {
          btn.disabled = false;
          btn.textContent = "验证身份并进入";
        }
        return;
      }
      setSessionHint(true);
      if (btn) btn.textContent = "正在展开主页……";
      await mountPrivateHomepage();
    } catch {
      showGateBanner("无法连接身份验证服务，请检查网络后重试。");
      if (btn) {
        btn.disabled = false;
        btn.textContent = "验证身份并进入";
      }
    }
  }

  async function bootGate() {
    initGateTheme();

    $("gate-form")?.addEventListener("submit", handleLoginSubmit);
    $("gate-pwd-eye")?.addEventListener("click", () => {
      const input = $("gate-password");
      const btn = $("gate-pwd-eye");
      if (!input || !btn) return;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.textContent = show ? "隐藏" : "显示";
    });
    $("gate-badge-wrap")?.addEventListener("click", (ev) => {
      ev.currentTarget.classList.toggle("is-open");
    });

    // Silent SSO verification: if already logged in on /journal/, /stats/, or /resume/, unlock with zero flash!
    try {
      const me = await apiFetch("/auth/me");
      if (me.ok && me.data?.authenticated) {
        setSessionHint(true);
        await mountPrivateHomepage();
        return;
      }
      if (me.status === 401) {
        let hadHint = false;
        try { hadHint = localStorage.getItem(SESSION_HINT_KEY) === "1"; } catch {}
        setSessionHint(false);
        revealGate();
        if (hadHint) {
          showGateBanner("上次登录凭证已过期，请重新验证身份。", true);
        }
        return;
      }
      revealGate();
      showGateBanner("身份验证服务暂时不可用，请稍后重试。", true);
    } catch {
      revealGate();
      showGateBanner("无法连接身份验证服务，请检查网络后重试。", true);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootGate);
  } else {
    bootGate();
  }
})();
