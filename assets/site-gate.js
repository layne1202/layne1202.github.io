/**
 * Minimalist Access-Key Gate for Pure Academic Homepage (/)
 * - Strictly isolated from all private sub-spaces (/withnana/, /gym/, /journal/, /resume/, /stats/).
 * - Verifies access key server-side via PBKDF2-SHA256 + HttpOnly cookie (/api/site/unlock).
 */
(function () {
  "use strict";

  const SITE_API = "/api/journal/site";
  const DARK_KEY = "homepage-dark-mode";
  const FRAGMENT_URL = "assets/home-shell.fragment.json?v=20261214m";
  let isMounted = false;
  let isMounting = false;

  const $ = (id) => document.getElementById(id);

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
    window.setTimeout(() => $("gate-access-key")?.focus(), 80);
  }

  async function apiFetch(path, options = {}) {
    const resp = await fetch(`${SITE_API}${path}`, {
      credentials: "include",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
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

  async function mountPureHomepage() {
    if (isMounted || isMounting) return;
    isMounting = true;
    try {
      const resp = await fetch(FRAGMENT_URL, { cache: "no-store" });
      if (!resp.ok) throw new Error("Failed to load homepage content");
      const payload = await resp.json();

      if (payload.stylesheet) {
        await loadStylesheet(payload.stylesheet);
      }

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

      document.body.innerHTML = payload.bodyHtml;
      isMounted = true;

      // Defensive guard: ensure zero private sub-space portals exist on the academic homepage
      document.getElementById("home-space-switcher")?.remove();
      document.querySelectorAll(".footer-private-group").forEach((el) => el.remove());

      const quickActions = document.querySelector(".quick-actions");
      if (quickActions && !document.getElementById("site-lock-logout-btn")) {
        const lockBtn = document.createElement("button");
        lockBtn.type = "button";
        lockBtn.className = "tool-button";
        lockBtn.id = "site-lock-logout-btn";
        lockBtn.title = "锁定主页 / Lock Homepage";
        lockBtn.textContent = "Lock";
        lockBtn.addEventListener("click", async () => {
          lockBtn.disabled = true;
          try {
            await apiFetch("/lock", { method: "POST" });
          } catch {}
          window.location.reload();
        });
        quickActions.appendChild(lockBtn);
      }

      for (const src of payload.scripts || []) {
        await loadScript(src);
      }
    } finally {
      isMounting = false;
    }
  }

  async function handleUnlockSubmit(ev) {
    ev.preventDefault();
    showGateBanner("");
    const keyInput = $("gate-access-key");
    const key = (keyInput?.value || "").trim();
    const btn = $("gate-submit");

    if (!key) {
      showGateBanner("请输入访问密钥。");
      keyInput?.focus();
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = "正在验证……";
    }

    try {
      const res = await apiFetch("/unlock", {
        method: "POST",
        body: JSON.stringify({ key })
      });
      if (!res.ok || !res.data?.ok) {
        showGateBanner(res.data?.error || "访问密钥不正确，请重试。");
        if (btn) {
          btn.disabled = false;
          btn.textContent = "进入主页";
        }
        keyInput?.select();
        return;
      }
      if (btn) btn.textContent = "正在展开主页……";
      await mountPureHomepage();
    } catch {
      showGateBanner("无法连接验证服务，请检查网络后重试。");
      if (btn) {
        btn.disabled = false;
        btn.textContent = "进入主页";
      }
    }
  }

  async function bootGate() {
    initGateTheme();

    $("gate-form")?.addEventListener("submit", handleUnlockSubmit);
    $("gate-pwd-eye")?.addEventListener("click", () => {
      const input = $("gate-access-key");
      const btn = $("gate-pwd-eye");
      if (!input || !btn) return;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.textContent = show ? "隐藏" : "显示";
    });
    $("gate-badge-wrap")?.addEventListener("click", (ev) => {
      ev.currentTarget.classList.toggle("is-open");
    });

    try {
      const check = await apiFetch("/access");
      if (check.ok && check.data?.unlocked) {
        await mountPureHomepage();
        return;
      }
      revealGate();
    } catch {
      revealGate();
      showGateBanner("验证服务暂时不可用，请稍后重试。", true);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootGate);
  } else {
    bootGate();
  }
})();
