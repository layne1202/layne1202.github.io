/**
 * Unified Private Access Gate for Personal Homepage
 * Reuses the existing Cloudflare Worker PBKDF2-SHA256 + HttpOnly Cookie SSO session
 * shared across /journal/, /stats/, and /resume/.
 */
(function () {
  "use strict";

  const SSO = window.SanctuarySSO || null;
  const API_BASE = (SSO && SSO.API_BASE) || "/api/journal";
  const DARK_KEY = "homepage-dark-mode";
  const SESSION_HINT_KEY = "study-session-hint";
  const FRAGMENT_URL = "assets/home-shell.fragment.json?v=20261201b";
  let isMounted = false;
  let isMounting = false;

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
    if (isMounted || isMounting) return;
    isMounting = true;
    try {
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
      isMounted = true;

      // Add Stats link + one-click Lock / Sign-out button inside .quick-actions for complete 4-space SSO navigation
      const quickActions = document.querySelector(".quick-actions");
      if (quickActions) {
        if (!quickActions.querySelector('a[href="stats/"]')) {
          const statsLink = document.createElement("a");
          statsLink.className = "tool-button tool-stats-link";
          statsLink.href = "stats/";
          statsLink.setAttribute("aria-label", "Visitor Analytics Observatory");
          statsLink.title = "Visitor Observatory / 访客观测台（私人登录）";
          statsLink.innerHTML =
            '<svg class="tool-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>' +
            "<span>Stats</span>";
          const darkToggle = quickActions.querySelector("[data-dark-toggle]");
          if (darkToggle) quickActions.insertBefore(statsLink, darkToggle);
          else quickActions.appendChild(statsLink);
        }

        const lockBtn = document.createElement("button");
        lockBtn.type = "button";
        lockBtn.className = "tool-button";
        lockBtn.id = "site-lock-logout-btn";
        lockBtn.title = "退出登录并锁定所有空间 / Lock All Spaces";
        lockBtn.textContent = "Lock";
        lockBtn.addEventListener("click", async () => {
          lockBtn.disabled = true;
          lockBtn.textContent = "...";
          try {
            await apiFetch("/auth/logout", { method: "POST" });
          } catch {}
          setSessionHint(false);
          SSO?.broadcastLogout();
          window.location.reload();
        });
        quickActions.appendChild(lockBtn);
      }

      // Sequentially execute visitor-map.js and script.js to initialize all homepage features
      for (const src of payload.scripts || []) {
        await loadScript(src);
      }
    } finally {
      isMounting = false;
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
      SSO?.broadcastLogin();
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

  function updateGoogleQuickLoginUi(enabled) {
    const wrap = $("gate-google-wrap");
    const btn = $("gate-google-btn");
    if (!wrap) return;
    wrap.hidden = !enabled;
    if (btn && SSO) {
      btn.href = SSO.getGoogleLoginUrl("/");
    }
  }

  async function bootGate() {
    initGateTheme();

    // Cross-tab SSO sync: logout in any other tab locks immediately; login in any other tab unlocks automatically
    SSO?.subscribe({
      onLogout: () => {
        setSessionHint(false);
        try { sessionStorage.setItem("site-remote-locked", "1"); } catch {}
        window.location.reload();
      },
      onLogin: async () => {
        if (isMounted || isMounting) return;
        try {
          const check = await apiFetch("/health");
          if (check.ok && check.data?.authenticated) {
            setSessionHint(true);
            await mountPrivateHomepage();
          }
        } catch {}
      }
    });

    let wasRemoteLocked = false;
    try {
      wasRemoteLocked = sessionStorage.getItem("site-remote-locked") === "1";
      if (wasRemoteLocked) sessionStorage.removeItem("site-remote-locked");
    } catch {}

    const googleStatus = SSO ? SSO.consumeGoogleAuthStatus() : { code: "", errorMessage: "" };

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

    // Single-RTT SSO health check: verifies session, applies sliding renewal, and reveals Google Quick Login if bound
    try {
      const health = await apiFetch("/health");
      if (health.ok && health.data) {
        updateGoogleQuickLoginUi(Boolean(health.data.googleQuickLoginEnabled));
        if (health.data.authenticated) {
          setSessionHint(true);
          await mountPrivateHomepage();
          return;
        }
        let hadHint = false;
        try { hadHint = localStorage.getItem(SESSION_HINT_KEY) === "1"; } catch {}
        setSessionHint(false);
        revealGate();
        if (googleStatus.errorMessage) {
          showGateBanner(googleStatus.errorMessage);
        } else if (wasRemoteLocked) {
          showGateBanner("已在其他空间退出登录，主页已同步锁定。", true);
        } else if (hadHint) {
          showGateBanner("上次登录凭证已过期，请重新验证身份。", true);
        }
        return;
      }
      revealGate();
      showGateBanner(googleStatus.errorMessage || "身份验证服务暂时不可用，请稍后重试。", !googleStatus.errorMessage);
    } catch {
      revealGate();
      showGateBanner(googleStatus.errorMessage || "无法连接身份验证服务，请检查网络后重试。", !googleStatus.errorMessage);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootGate);
  } else {
    bootGate();
  }
})();
