/**
 * Shared iPhone Face ID (WebAuthn Passkey), 30-Day Device Security Center & Background Privacy Veil
 * Powers both 《千里暖居 · 栖光》(/withnana/) and 《栖光运动间 · Kinetic Room》(/gym/).
 */
(function () {
  "use strict";

  const API_BASE = "/api/journal/withnana";
  const CURTAIN_KEY = "wn-privacy-curtain-v1";
  const PASSKEY_BOUND_KEY = "wn-passkey-bound-v1";

  function toB64Url(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromB64Url(str) {
    if (typeof str !== "string" || !str) return new Uint8Array(0);
    const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
    const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + pad;
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isPasskeySupported() {
    return Boolean(
      window.isSecureContext &&
        typeof window.PublicKeyCredential !== "undefined" &&
        navigator.credentials &&
        typeof navigator.credentials.create === "function" &&
        typeof navigator.credentials.get === "function"
    );
  }

  function isWeChatBrowser() {
    return /MicroMessenger/i.test(navigator.userAgent || "");
  }

  function isIosDevice() {
    return /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
  }

  function isStandalonePwa() {
    return Boolean(
      window.navigator.standalone === true ||
        (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)
    );
  }

  function detectFriendlyDeviceName() {
    const ua = navigator.userAgent || "";
    if (/iPhone/i.test(ua)) {
      return isStandalonePwa() ? "iPhone 主屏幕 · 面容 ID" : "iPhone Safari · 面容 ID";
    }
    if (/iPad/i.test(ua)) return "iPad · 面容/触控 ID";
    if (/Macintosh|Mac OS X/i.test(ua)) return "Mac · 触控 ID";
    if (/Android/i.test(ua)) return "Android · 指纹解锁";
    if (/Windows/i.test(ua)) return "Windows Hello";
    return "常用设备 · 通行密钥";
  }

  function hasLocalPasskeyHint() {
    try {
      return localStorage.getItem(PASSKEY_BOUND_KEY) === "1";
    } catch {
      return false;
    }
  }

  function setLocalPasskeyHint(val) {
    try {
      if (val) localStorage.setItem(PASSKEY_BOUND_KEY, "1");
      else localStorage.removeItem(PASSKEY_BOUND_KEY);
    } catch {}
  }

  function isPrivacyCurtainEnabled() {
    try {
      return localStorage.getItem(CURTAIN_KEY) !== "0";
    } catch {
      return true;
    }
  }

  function setPrivacyCurtainEnabled(enabled) {
    try {
      localStorage.setItem(CURTAIN_KEY, enabled ? "1" : "0");
    } catch {}
  }

  async function apiJson(path, init = {}) {
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 15000) : null;
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        credentials: "include",
        headers: {
          ...(init.body ? { "Content-Type": "application/json" } : {}),
          ...(init.headers || {})
        },
        ...init,
        signal: ctrl?.signal
      });
      let data = {};
      try {
        data = await res.json();
      } catch {}
      return { ok: res.ok, status: res.status, data };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        data: { error: err?.name === "AbortError" ? "请求超时，请检查网络后重试" : "网络连接波动，请稍后重试" }
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function friendlyWebAuthnError(err) {
    const name = err?.name || "";
    if (name === "NotAllowedError" || name === "AbortError") {
      return "已取消面容 ID 验证，轻点按钮可随时重试";
    }
    if (name === "InvalidStateError") {
      return "这台设备已经绑定过面容 ID 啦";
    }
    if (name === "SecurityError") {
      return "请在 Safari 浏览器打开本网址以使用面容 ID";
    }
    return err?.message || "面容 ID 验证未完成，请重试";
  }

  async function registerPasskey(customDeviceName) {
    if (!isPasskeySupported()) {
      return {
        ok: false,
        error: isWeChatBrowser()
          ? "微信内置浏览器暂不支持面容 ID，请点右上角「···」在 Safari 打开"
          : "当前浏览器不支持面容 ID / 通行密钥"
      };
    }
    const optRes = await apiJson("/auth/passkey/register/options", { method: "POST" });
    if (!optRes.ok || !optRes.data?.challenge) {
      return { ok: false, error: optRes.data?.error || "获取面容绑定参数失败" };
    }
    const o = optRes.data;
    const publicKey = {
      challenge: fromB64Url(o.challenge),
      rp: o.rp,
      user: {
        id: fromB64Url(o.user.id),
        name: o.user.name,
        displayName: o.user.displayName
      },
      pubKeyCredParams: o.pubKeyCredParams || [{ type: "public-key", alg: -7 }],
      timeout: o.timeout || 60000,
      attestation: "none",
      authenticatorSelection: o.authenticatorSelection || {
        authenticatorAttachment: "platform",
        residentKey: "required",
        requireResidentKey: true,
        userVerification: "required"
      },
      excludeCredentials: (o.excludeCredentials || []).map((c) => ({
        id: fromB64Url(c.id),
        type: "public-key"
      }))
    };

    let cred;
    try {
      cred = await navigator.credentials.create({ publicKey });
    } catch (err) {
      return { ok: false, error: friendlyWebAuthnError(err) };
    }
    if (!cred || !cred.response) {
      return { ok: false, error: "未获取到设备面容凭证" };
    }

    const resp = cred.response;
    const payload = {
      challengeId: o.challengeId,
      credentialId: cred.id || toB64Url(cred.rawId),
      clientDataJSON: toB64Url(resp.clientDataJSON),
      attestationObject: resp.attestationObject ? toB64Url(resp.attestationObject) : "",
      authenticatorData: typeof resp.getAuthenticatorData === "function" ? toB64Url(resp.getAuthenticatorData()) : "",
      publicKeySpki: typeof resp.getPublicKey === "function" && resp.getPublicKey() ? toB64Url(resp.getPublicKey()) : "",
      transports: typeof resp.getTransports === "function" ? resp.getTransports() : ["internal"],
      deviceName: customDeviceName || detectFriendlyDeviceName()
    };

    const verRes = await apiJson("/auth/passkey/register/verify", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    if (verRes.ok) setLocalPasskeyHint(true);
    return verRes;
  }

  async function loginWithPasskey() {
    if (!isPasskeySupported()) {
      return {
        ok: false,
        error: isWeChatBrowser()
          ? "微信内置浏览器暂不支持面容 ID，请点右上角「···」在 Safari 打开"
          : "当前浏览器不支持面容 ID / 通行密钥"
      };
    }
    const optRes = await apiJson("/auth/passkey/login/options", { method: "POST" });
    if (!optRes.ok || !optRes.data?.challenge) {
      return { ok: false, error: optRes.data?.error || "获取面容解锁参数失败" };
    }
    const o = optRes.data;
    const publicKey = {
      challenge: fromB64Url(o.challenge),
      rpId: o.rpId,
      timeout: o.timeout || 60000,
      userVerification: "required"
    };

    let assertion;
    try {
      assertion = await navigator.credentials.get({ publicKey });
    } catch (err) {
      return { ok: false, error: friendlyWebAuthnError(err) };
    }
    if (!assertion || !assertion.response) {
      return { ok: false, error: "未获取到面容解锁响应" };
    }
    const resp = assertion.response;
    const verRes = await apiJson("/auth/passkey/login/verify", {
      method: "POST",
      body: JSON.stringify({
        challengeId: o.challengeId,
        credentialId: assertion.id || toB64Url(assertion.rawId),
        clientDataJSON: toB64Url(resp.clientDataJSON),
        authenticatorData: toB64Url(resp.authenticatorData),
        signature: toB64Url(resp.signature)
      })
    });
    if (verRes.ok) setLocalPasskeyHint(true);
    return verRes;
  }

  /* ==================== BACKGROUND APP-SWITCHER PRIVACY VEIL ==================== */
  function initPrivacyCurtain({ getAuthenticated, brandTitle = "千里暖居 · 栖光", brandSub = "隐私保护中", onHidden } = {}) {
    if (document.getElementById("wn-privacy-veil")) return;
    const veil = document.createElement("div");
    veil.id = "wn-privacy-veil";
    veil.className = "wn-privacy-veil";
    veil.hidden = true;
    veil.setAttribute("aria-hidden", "true");
    veil.innerHTML = `
      <div class="wn-privacy-veil-card">
        <div class="wn-privacy-veil-mark">✦</div>
        <strong>${esc(brandTitle)}</strong>
        <span>${esc(brandSub)}</span>
      </div>
    `;
    document.body.appendChild(veil);

    // Inject self-contained styling so it works identically on /withnana/ and /gym/
    if (!document.getElementById("wn-privacy-veil-style")) {
      const st = document.createElement("style");
      st.id = "wn-privacy-veil-style";
      st.textContent = `
        .wn-privacy-veil {
          position: fixed;
          inset: 0;
          z-index: 99998;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(15, 16, 20, 0.84);
          backdrop-filter: blur(32px) saturate(1.1);
          -webkit-backdrop-filter: blur(32px) saturate(1.1);
          color: #FAF6EE;
          opacity: 1;
          transition: opacity 180ms ease;
        }
        .wn-privacy-veil[hidden] { display: none !important; }
        .wn-privacy-veil-card {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          padding: 26px 36px;
          border-radius: 24px;
          background: rgba(255, 250, 242, 0.08);
          border: 1px solid rgba(255, 240, 214, 0.16);
          text-align: center;
        }
        .wn-privacy-veil-mark { font-size: 1.7rem; color: #E8A653; }
        .wn-privacy-veil-card strong { font-size: 1.08rem; letter-spacing: 0.04em; }
        .wn-privacy-veil-card span { font-size: 0.78rem; opacity: 0.68; }
        .wn-sec-center { display: flex; flex-direction: column; gap: 14px; }
        .wn-sec-box {
          padding: 13px 14px;
          border-radius: 16px;
          border: 1px solid rgba(182, 130, 67, 0.24);
          background: rgba(182, 130, 67, 0.06);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .wn-sec-box-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .wn-sec-box-head strong { font-size: 0.9rem; }
        .wn-sec-box-head small { font-size: 0.72rem; opacity: 0.72; }
        .wn-sec-list { display: flex; flex-direction: column; gap: 7px; }
        .wn-sec-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 9px 11px;
          border-radius: 12px;
          background: rgba(128, 128, 128, 0.08);
          border: 1px solid rgba(128, 128, 128, 0.14);
        }
        .wn-sec-row-info { min-width: 0; flex: 1; }
        .wn-sec-row-info strong {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.82rem;
          flex-wrap: wrap;
        }
        .wn-sec-row-info small { display: block; font-size: 0.7rem; opacity: 0.7; margin-top: 2px; }
        .wn-sec-tag {
          padding: 1px 6px;
          border-radius: 999px;
          font-size: 0.64rem;
          font-weight: 700;
          background: rgba(216, 119, 42, 0.18);
          color: #D8772A;
        }
        .wn-sec-tag.is-green { background: rgba(21, 154, 115, 0.16); color: #159A73; }
        .wn-sec-btn {
          padding: 7px 12px;
          border-radius: 999px;
          border: 1px solid rgba(182, 130, 67, 0.34);
          background: transparent;
          color: inherit;
          font-size: 0.76rem;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        .wn-sec-btn.is-primary {
          border: none;
          background: linear-gradient(135deg, #D8772A, #B85D4B);
          color: #FFFDF9;
        }
        .wn-sec-btn.is-danger { color: #C94A3F; border-color: rgba(201, 74, 63, 0.35); }
        .wn-sec-btn-row { display: flex; flex-wrap: wrap; gap: 7px; }
        .wn-sec-invite-box {
          display: flex;
          gap: 6px;
          align-items: center;
        }
        .wn-sec-invite-box input {
          flex: 1;
          min-width: 0;
          padding: 8px 10px;
          border-radius: 10px;
          border: 1px solid rgba(182, 130, 67, 0.3);
          background: rgba(255, 255, 255, 0.08);
          color: inherit;
          font-size: 13px;
        }
        .wn-sec-switch-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          font-size: 0.82rem;
        }
        .wn-sec-switch-row small { display: block; font-size: 0.7rem; opacity: 0.7; margin-top: 2px; }
        .wn-wechat-tip {
          margin: 0 0 12px;
          padding: 9px 12px;
          border-radius: 14px;
          background: rgba(216, 119, 42, 0.14);
          border: 1px solid rgba(216, 119, 42, 0.34);
          font-size: 0.76rem;
          line-height: 1.45;
          text-align: left;
        }
        .wn-faceid-hero-btn {
          width: 100%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          padding: 13px 18px;
          border-radius: 15px;
          border: 1px solid rgba(255, 226, 188, 0.24);
          background: linear-gradient(135deg, #DC7B30, #B85947);
          color: #FFFDF9;
          font-size: 0.94rem;
          font-weight: 700;
          letter-spacing: 0.02em;
          cursor: pointer;
          box-shadow: 0 12px 28px -8px rgba(184, 89, 71, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.22);
          transition: transform 150ms ease, opacity 150ms ease, box-shadow 180ms ease;
        }
        .wn-faceid-hero-btn:hover {
          box-shadow: 0 14px 32px -6px rgba(184, 89, 71, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.28);
        }
        .wn-faceid-hero-btn:active { transform: scale(0.975); }
        .wn-faceid-hero-btn:disabled { opacity: 0.65; cursor: wait; }
        .wn-faceid-hero-btn svg { width: 20px; height: 20px; flex-shrink: 0; }
        .wn-phone-or-sep {
          display: flex;
          align-items: center;
          gap: 10px;
          margin: 2px 0 4px;
          font-size: 0.72rem;
          letter-spacing: 0.08em;
          color: rgba(122, 102, 82, 0.78);
        }
        .wn-phone-or-sep::before,
        .wn-phone-or-sep::after {
          content: "";
          flex: 1;
          height: 1px;
          background: rgba(154, 120, 82, 0.2);
        }
        body.is-candlelight .wn-phone-or-sep,
        html.is-candlelight-init .wn-phone-or-sep,
        html.is-kinetic-dark .wn-phone-or-sep {
          color: rgba(226, 212, 194, 0.52);
        }
        body.is-candlelight .wn-phone-or-sep::before,
        body.is-candlelight .wn-phone-or-sep::after,
        html.is-candlelight-init .wn-phone-or-sep::before,
        html.is-candlelight-init .wn-phone-or-sep::after,
        html.is-kinetic-dark .wn-phone-or-sep::before,
        html.is-kinetic-dark .wn-phone-or-sep::after {
          background: rgba(255, 240, 218, 0.12);
        }
        .wn-phone-auth {
          display: flex;
          flex-direction: column;
          gap: 10px;
          text-align: left;
          margin: 2px 0 8px;
        }
        .wn-phone-pill-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 9px 12px;
          border-radius: 13px;
          background: rgba(176, 134, 75, 0.11);
          border: 1px solid rgba(176, 134, 75, 0.24);
          font-size: 0.82rem;
        }
        .wn-phone-pill-head strong { font-weight: 700; }
        .wn-phone-back-btn {
          border: none;
          background: none;
          color: #C49558;
          font-size: 0.78rem;
          font-weight: 600;
          cursor: pointer;
          padding: 2px 4px;
          white-space: nowrap;
        }
        .wn-phone-input-wrap {
          position: relative;
          display: flex;
          align-items: center;
        }
        .wn-phone-prefix {
          position: absolute;
          left: 14px;
          padding-right: 10px;
          border-right: 1px solid rgba(154, 120, 82, 0.26);
          font-size: 0.86rem;
          font-weight: 700;
          color: #6B5642;
          pointer-events: none;
          line-height: 1;
        }
        body.is-candlelight .wn-phone-prefix,
        html.is-candlelight-init .wn-phone-prefix {
          color: rgba(242, 224, 198, 0.82);
          border-right-color: rgba(236, 204, 158, 0.22);
        }
        html.is-kinetic-dark .wn-phone-prefix {
          color: rgba(226, 232, 240, 0.82);
          border-right-color: rgba(255, 255, 255, 0.16);
        }
        .wn-phone-input {
          width: 100%;
          box-sizing: border-box;
          height: 46px;
          padding: 0 14px;
          border-radius: 14px;
          border: 1px solid rgba(154, 120, 82, 0.3);
          background: rgba(255, 253, 249, 0.94);
          color: #1F1711;
          font-size: 16px;
          letter-spacing: 0.04em;
          outline: none;
          transition: border-color 180ms ease, box-shadow 180ms ease, background 180ms ease;
        }
        .wn-phone-input::placeholder {
          color: rgba(112, 94, 76, 0.62);
          letter-spacing: 0.02em;
        }
        .wn-phone-input.has-prefix { padding-left: 60px; }
        .wn-phone-input:focus {
          border-color: #C4914F;
          box-shadow: 0 0 0 3px rgba(196, 145, 79, 0.2);
        }
        body.is-candlelight .wn-phone-input,
        html.is-candlelight-init .wn-phone-input,
        [data-theme="dark"] .wn-phone-input {
          background: rgba(34, 28, 24, 0.92);
          color: #FAF2E6;
          border-color: rgba(236, 204, 158, 0.24);
        }
        body.is-candlelight .wn-phone-input::placeholder,
        html.is-candlelight-init .wn-phone-input::placeholder {
          color: rgba(226, 206, 182, 0.48);
        }
        html.is-kinetic-dark .wn-phone-input {
          background: rgba(24, 28, 36, 0.94);
          color: #F4F6FA;
          border-color: rgba(255, 255, 255, 0.16);
        }
        html.is-kinetic-dark .wn-phone-input::placeholder {
          color: rgba(186, 196, 214, 0.52);
        }
        html.is-kinetic-dark .wn-phone-input:focus {
          border-color: rgba(232, 166, 83, 0.72);
          box-shadow: 0 0 0 3px rgba(232, 166, 83, 0.18);
        }
        .wn-phone-submit {
          width: 100%;
          height: 46px;
          border: 1px solid rgba(196, 145, 79, 0.34);
          border-radius: 14px;
          background: linear-gradient(135deg, #2D241E, #3E3026);
          color: #FBF4EA;
          font-size: 0.92rem;
          font-weight: 700;
          letter-spacing: 0.04em;
          cursor: pointer;
          box-shadow: 0 8px 20px -10px rgba(24, 16, 10, 0.45);
          transition: transform 150ms ease, opacity 150ms ease, border-color 180ms ease, background 180ms ease;
        }
        .wn-phone-submit:hover {
          border-color: rgba(232, 166, 83, 0.58);
          background: linear-gradient(135deg, #3A2E25, #4B392C);
        }
        body.is-candlelight .wn-phone-submit,
        html.is-candlelight-init .wn-phone-submit {
          background: rgba(255, 240, 218, 0.09);
          border-color: rgba(236, 194, 138, 0.32);
          color: #FAF2E6;
        }
        body.is-candlelight .wn-phone-submit:hover,
        html.is-candlelight-init .wn-phone-submit:hover {
          background: rgba(255, 240, 218, 0.15);
          border-color: rgba(236, 194, 138, 0.5);
        }
        html.is-kinetic-dark .wn-phone-submit {
          background: rgba(255, 255, 255, 0.08);
          border-color: rgba(232, 166, 83, 0.34);
          color: #F4F6FA;
        }
        html.is-kinetic-dark .wn-phone-submit:hover {
          background: rgba(255, 255, 255, 0.13);
          border-color: rgba(232, 166, 83, 0.56);
        }
        .wn-phone-submit:active { transform: scale(0.975); }
        .wn-phone-submit:disabled { opacity: 0.6; cursor: wait; }
        .wn-phone-tip {
          margin: 2px 0 0;
          text-align: center;
          font-size: 0.74rem;
          opacity: 0.68;
        }
        .wn-passkey-nudge {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 11px 13px;
          border-radius: 16px;
          background: linear-gradient(135deg, rgba(216, 119, 42, 0.12), rgba(21, 154, 115, 0.1));
          border: 1px solid rgba(216, 119, 42, 0.3);
          margin: 0 0 10px;
        }
        .wn-passkey-nudge-copy { min-width: 0; flex: 1; }
        .wn-passkey-nudge-copy strong { display: block; font-size: 0.84rem; }
        .wn-passkey-nudge-copy small { display: block; font-size: 0.71rem; opacity: 0.74; margin-top: 2px; }
        .wn-passkey-nudge-acts { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
      `;
      document.head.appendChild(st);
    }

    const syncVisibility = () => {
      const authed = typeof getAuthenticated === "function" ? Boolean(getAuthenticated()) : false;
      if (document.hidden && authed) {
        if (typeof onHidden === "function") {
          try { onHidden(); } catch {}
        }
        if (isPrivacyCurtainEnabled()) {
          veil.hidden = false;
        }
      } else {
        veil.hidden = true;
      }
    };
    document.addEventListener("visibilitychange", syncVisibility);
    window.addEventListener("pageshow", () => { veil.hidden = true; });
  }

  function relTimeZh(iso) {
    if (!iso) return "刚刚";
    const diffSec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
    if (diffSec < 60) return "刚刚";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
    return `${Math.floor(diffSec / 86400)} 天前`;
  }

  function authViaLabel(via) {
    if (via === "passkey") return "面容 ID";
    if (via === "phone") return "手机号密码";
    if (via === "invite") return "一次性授权";
    if (via === "passphrase") return "长密语";
    if (via === "sso") return "书房联动";
    return "数字快码";
  }

  /* ==================== SHARED WHITELISTED PHONE REGISTER & LOGIN WIDGET ==================== */
  function maskPhone(p) {
    const d = String(p || "").replace(/[^\d]/g, "");
    return d.length === 11 ? `${d.slice(0, 3)}****${d.slice(7)}` : d;
  }

  function mountPhoneAuthWidget(containerEl, { onSuccess, onError, onClearError } = {}) {
    if (!containerEl) return null;
    const st = { step: "phone", phone: "", mode: "login", displayName: "" };

    const reportErr = (msg) => (typeof onError === "function" ? onError(msg) : null);
    const clearErr = () => (typeof onClearError === "function" ? onClearError() : null);

    function render() {
      clearErr();
      if (st.step === "phone") {
        const prevSib = containerEl.previousElementSibling;
        const hasVisibleFaceId = Boolean(prevSib && !prevSib.hidden && /passkey-login-wrap/.test(prevSib.id || ""));
        containerEl.innerHTML = `
          ${hasVisibleFaceId ? `<div class="wn-phone-or-sep" aria-hidden="true">或使用受邀手机号</div>` : ""}
          <form class="wn-phone-auth" id="wn-pa-step1-form" novalidate>
            <div class="wn-phone-input-wrap">
              <span class="wn-phone-prefix">+86</span>
              <input
                class="wn-phone-input has-prefix"
                id="wn-pa-phone"
                type="tel"
                inputmode="numeric"
                autocomplete="username"
                maxlength="13"
                placeholder="输入受邀手机号"
                value="${esc(st.phone)}"
                required
              >
            </div>
            <button type="submit" class="wn-phone-submit" id="wn-pa-next-btn">手机号登录 / 首次激活</button>
            <p class="wn-phone-tip">仅限受邀双人手机号 · 登录后 30 天免登</p>
          </form>
        `;
        const form = containerEl.querySelector("#wn-pa-step1-form");
        const inp = containerEl.querySelector("#wn-pa-phone");
        const btn = containerEl.querySelector("#wn-pa-next-btn");
        form.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          clearErr();
          const digits = String(inp.value || "").replace(/[^\d]/g, "");
          if (!/^1[3-9]\d{9}$/.test(digits)) {
            reportErr("请输入正确的 11 位手机号");
            inp.focus();
            return;
          }
          btn.disabled = true;
          btn.textContent = "验证受邀身份…";
          const res = await apiJson("/auth/phone-check", {
            method: "POST",
            body: JSON.stringify({ phone: digits })
          });
          btn.disabled = false;
          btn.textContent = "手机号登录 / 首次激活";
          if (!res.ok || !res.data?.ok) {
            reportErr(res.data?.error || "仅限受邀双人手机号访问");
            return;
          }
          st.phone = digits;
          st.mode = res.data.mode === "register" ? "register" : "login";
          st.displayName = res.data.displayName || (res.data.role === "him" ? "振国" : "娜娜");
          st.step = st.mode;
          render();
        });
      } else if (st.step === "register") {
        containerEl.innerHTML = `
          <form class="wn-phone-auth" id="wn-pa-reg-form">
            <div class="wn-phone-pill-head">
              <strong>✦ 欢迎${esc(st.displayName)}初次回家 · ${esc(maskPhone(st.phone))}</strong>
              <button type="button" class="wn-phone-back-btn" id="wn-pa-back">更换号码</button>
            </div>
            <input type="text" autocomplete="username" value="${esc(st.phone)}" hidden readonly>
            <input
              class="wn-phone-input"
              id="wn-pa-reg-pw"
              type="password"
              autocomplete="new-password"
              minlength="6"
              maxlength="64"
              placeholder="设置你的专属登录密码（至少 6 位）"
              required
            >
            <input
              class="wn-phone-input"
              id="wn-pa-reg-pw2"
              type="password"
              autocomplete="new-password"
              minlength="6"
              maxlength="64"
              placeholder="再次确认专属密码"
              required
            >
            <button type="submit" class="wn-phone-submit" id="wn-pa-reg-btn">完成注册并进入（30 天免登）</button>
            <p class="wn-phone-tip">注册后支持绑定 iPhone 面容 ID 刷脸秒进</p>
          </form>
        `;
        const form = containerEl.querySelector("#wn-pa-reg-form");
        const pw1 = containerEl.querySelector("#wn-pa-reg-pw");
        const pw2 = containerEl.querySelector("#wn-pa-reg-pw2");
        const btn = containerEl.querySelector("#wn-pa-reg-btn");
        containerEl.querySelector("#wn-pa-back").addEventListener("click", () => {
          st.step = "phone";
          render();
        });
        setTimeout(() => pw1?.focus(), 60);
        form.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          clearErr();
          const p1 = pw1.value.trim();
          const p2 = pw2.value.trim();
          if (p1.length < 6) {
            reportErr("专属密码至少需要 6 位字符");
            pw1.focus();
            return;
          }
          if (p1 !== p2) {
            reportErr("两次输入的密码不一致，请重新确认");
            pw2.focus();
            return;
          }
          btn.disabled = true;
          btn.textContent = "正在激活专属身份…";
          const res = await apiJson("/auth/phone-register", {
            method: "POST",
            body: JSON.stringify({ phone: st.phone, password: p1 })
          });
          btn.disabled = false;
          btn.textContent = "完成注册并进入（30 天免登）";
          if (!res.ok || !res.data?.ok) {
            reportErr(res.data?.error || "注册失败，请稍后重试");
            return;
          }
          if (typeof onSuccess === "function") onSuccess(res.data);
        });
      } else {
        containerEl.innerHTML = `
          <form class="wn-phone-auth" id="wn-pa-login-form">
            <div class="wn-phone-pill-head">
              <strong>✦ 欢迎回来，${esc(st.displayName)} · ${esc(maskPhone(st.phone))}</strong>
              <button type="button" class="wn-phone-back-btn" id="wn-pa-back">更换号码</button>
            </div>
            <input type="text" autocomplete="username" value="${esc(st.phone)}" hidden readonly>
            <input
              class="wn-phone-input"
              id="wn-pa-login-pw"
              type="password"
              autocomplete="current-password"
              maxlength="64"
              placeholder="输入你的专属密码"
              required
            >
            <button type="submit" class="wn-phone-submit" id="wn-pa-login-btn">登录（30 天免登）</button>
          </form>
        `;
        const form = containerEl.querySelector("#wn-pa-login-form");
        const pw = containerEl.querySelector("#wn-pa-login-pw");
        const btn = containerEl.querySelector("#wn-pa-login-btn");
        containerEl.querySelector("#wn-pa-back").addEventListener("click", () => {
          st.step = "phone";
          render();
        });
        setTimeout(() => pw?.focus(), 60);
        form.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          clearErr();
          const pass = pw.value.trim();
          if (!pass) {
            reportErr("请输入你的专属密码");
            pw.focus();
            return;
          }
          btn.disabled = true;
          btn.textContent = "正在验证身份…";
          const res = await apiJson("/auth/phone-login", {
            method: "POST",
            body: JSON.stringify({ phone: st.phone, password: pass })
          });
          btn.disabled = false;
          btn.textContent = "登录（30 天免登）";
          if (!res.ok || !res.data?.ok) {
            if (res.data?.needsRegister) {
              st.step = "register";
              render();
              return;
            }
            reportErr(res.data?.error || "手机号或密码不正确");
            return;
          }
          if (typeof onSuccess === "function") onSuccess(res.data);
        });
      }
    }

    render();
    return {
      reset() {
        st.step = "phone";
        render();
      }
    };
  }

  /* ==================== SHARED SECURITY & DEVICE CENTER RENDERER ==================== */
  async function renderSecurityCenterInto(containerEl, { onToast, onPolicyChanged, onPasskeyChanged, names = { him: "振国", her: "娜娜" } } = {}) {
    if (!containerEl) return;
    containerEl.innerHTML = `<div class="wn-sec-box"><small>正在加载面容密钥与设备状态…</small></div>`;
    const res = await apiJson("/security/overview", { method: "GET" });
    if (!res.ok || !res.data?.ok) {
      containerEl.innerHTML = `<div class="wn-sec-box"><small>${esc(res.data?.error || "暂时无法加载安全状态")}</small></div>`;
      return;
    }
    const d = res.data;
    const roleTag = (r) => (r === "him" ? names.him || "振国" : names.her || "娜娜");
    const supported = isPasskeySupported();
    const wechat = isWeChatBrowser();
    const curtainOn = isPrivacyCurtainEnabled();

    const pkRows = (d.passkeys || []).length
      ? d.passkeys
          .map(
            (pk) => `
          <div class="wn-sec-row">
            <div class="wn-sec-row-info">
              <strong>
                <span>🔐 ${esc(pk.deviceName)}</span>
                <span class="wn-sec-tag">${esc(roleTag(pk.role))}</span>
              </strong>
              <small>${pk.lastUsedAt ? `上次面容解锁：${relTimeZh(pk.lastUsedAt)}` : `绑定于 ${relTimeZh(pk.createdAt)}`}</small>
            </div>
            <button type="button" class="wn-sec-btn is-danger" data-sec-del-pk="${esc(pk.id)}">移除</button>
          </div>`
          )
          .join("")
      : `<small style="opacity:0.7;">未绑定</small>`;

    const sessRows = (d.sessions || []).length
      ? d.sessions
          .map(
            (s) => `
          <div class="wn-sec-row">
            <div class="wn-sec-row-info">
              <strong>
                <span>📱 ${esc(s.deviceLabel)}</span>
                <span class="wn-sec-tag">${esc(roleTag(s.role))}</span>
                ${s.isCurrent ? `<span class="wn-sec-tag is-green">本机</span>` : ""}
              </strong>
              <small>${esc(authViaLabel(s.authVia))}${s.ipCity ? ` · ${esc(s.ipCity)}` : ""} · ${relTimeZh(s.lastSeenAt)}</small>
            </div>
            ${s.isCurrent ? "" : `<button type="button" class="wn-sec-btn is-danger" data-sec-revoke-sess="${esc(s.id)}">下线</button>`}
          </div>`
          )
          .join("")
      : `<small style="opacity:0.7;">书房联动（30天）</small>`;

    const pa = d.phoneAuth || {};
    const ownerSection = d.isOwner
      ? `
        <div class="wn-sec-box">
          <div class="wn-sec-switch-row">
            <div>
              <strong>📞 手机号账号状态</strong>
              <small>${esc(names.him || "振国")}：${pa.himRegistered ? "已注册 ✓" : "待首次激活"} · ${esc(names.her || "娜娜")}：${pa.herRegistered ? "已注册 ✓" : "待首次激活"}</small>
            </div>
            ${pa.herRegistered ? `<button type="button" class="wn-sec-btn is-danger" id="wn-sec-reset-partner-pw">重置${esc(names.her || "娜娜")}密码</button>` : ""}
          </div>
        </div>

        <div class="wn-sec-box">
          <div class="wn-sec-box-head">
            <strong>🔗 一次性设备链接</strong>
            <small>10 分钟 · 单次</small>
          </div>
          <div class="wn-sec-btn-row">
            <button type="button" class="wn-sec-btn is-primary" data-sec-gen-inv="her">给${esc(names.her || "娜娜")}</button>
            <button type="button" class="wn-sec-btn" data-sec-gen-inv="him">给自己</button>
          </div>
          <div class="wn-sec-invite-box" id="wn-sec-inv-out" hidden>
            <input type="text" id="wn-sec-inv-url" readonly>
            <button type="button" class="wn-sec-btn is-primary" id="wn-sec-inv-copy">复制</button>
          </div>
        </div>

        <div class="wn-sec-box">
          <div class="wn-sec-switch-row">
            <div>
              <strong>🛡 关闭 4 位数字码</strong>
              <small>${d.pinPublicDisabled ? "已关闭 · 仅面容/密语" : "已开防爆破"}</small>
            </div>
            <button type="button" class="wn-sec-btn ${d.pinPublicDisabled ? "is-primary" : ""}" id="wn-sec-toggle-pin">
              ${d.pinPublicDisabled ? "已关闭 ✓" : "关闭"}
            </button>
          </div>
        </div>
      `
      : "";

    containerEl.innerHTML = `
      <div class="wn-sec-center">
        ${wechat ? `<div class="wn-wechat-tip">💡 点右上角「···」在 Safari 打开即可绑定面容 ID</div>` : ""}

        <div class="wn-sec-box">
          <div class="wn-sec-box-head">
            <strong>✦ 面容 ID</strong>
            <small>刷脸秒进</small>
          </div>
          <div class="wn-sec-list">${pkRows}</div>
          <div class="wn-sec-btn-row">
            <button type="button" class="wn-sec-btn is-primary" id="wn-sec-bind-pk" ${supported ? "" : "disabled"}>
              ${supported ? "+ 绑定本机" : "暂不支持"}
            </button>
          </div>
        </div>

        <div class="wn-sec-box">
          <div class="wn-sec-box-head">
            <strong>📱 已登录设备（${d.sessionDays || 30}天）</strong>
            <button type="button" class="wn-sec-btn is-danger" id="wn-sec-revoke-others">全下线</button>
          </div>
          <div class="wn-sec-list">${sessRows}</div>
        </div>

        <div class="wn-sec-box">
          <div class="wn-sec-switch-row">
            <div>
              <strong>🙈 切后台隐私封面</strong>
            </div>
            <button type="button" class="wn-sec-btn ${curtainOn ? "is-primary" : ""}" id="wn-sec-toggle-curtain">
              ${curtainOn ? "已开启" : "已关闭"}
            </button>
          </div>
        </div>

        ${ownerSection}
      </div>
    `;

    const toast = (msg) => (typeof onToast === "function" ? onToast(msg) : null);

    containerEl.querySelector("#wn-sec-bind-pk")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      btn.textContent = "等待面容 ID 验证…";
      const r = await registerPasskey();
      if (r.ok) {
        toast("✦ 面容 ID 绑定成功！下次刷脸 0.3 秒直达");
        if (typeof onPasskeyChanged === "function") onPasskeyChanged(r.data);
        await renderSecurityCenterInto(containerEl, { onToast, onPolicyChanged, onPasskeyChanged, names });
      } else {
        btn.disabled = false;
        btn.textContent = "+ 绑定当前手机面容 ID";
        toast(r.error || "绑定失败，请重试");
      }
    });

    containerEl.querySelectorAll("[data-sec-del-pk]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.confirm("移除后该设备将无法使用此面容密钥，确认移除吗？")) return;
        const r = await apiJson(`/security/passkeys/${encodeURIComponent(btn.dataset.secDelPk)}`, { method: "DELETE" });
        if (r.ok) {
          toast("已移除该通行密钥");
          await renderSecurityCenterInto(containerEl, { onToast, onPolicyChanged, onPasskeyChanged, names });
        } else {
          toast(r.data?.error || "移除失败");
        }
      });
    });

    containerEl.querySelectorAll("[data-sec-revoke-sess]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const r = await apiJson(`/security/sessions/${encodeURIComponent(btn.dataset.secRevokeSess)}`, { method: "DELETE" });
        if (r.ok) {
          toast("已将该设备强制下线 ✓");
          await renderSecurityCenterInto(containerEl, { onToast, onPolicyChanged, onPasskeyChanged, names });
        } else {
          toast(r.data?.error || "操作失败");
        }
      });
    });

    containerEl.querySelector("#wn-sec-revoke-others")?.addEventListener("click", async () => {
      if (!window.confirm("确定让除当前手机外的其他设备全部退出登录吗？")) return;
      const r = await apiJson("/security/sessions/revoke-others", {
        method: "POST",
        body: JSON.stringify({ scope: d.isOwner ? "all" : "self" })
      });
      if (r.ok) {
        toast("已踢出所有其他设备 ✓");
        await renderSecurityCenterInto(containerEl, { onToast, onPolicyChanged, onPasskeyChanged, names });
      }
    });

    containerEl.querySelector("#wn-sec-toggle-curtain")?.addEventListener("click", async () => {
      const next = !isPrivacyCurtainEnabled();
      setPrivacyCurtainEnabled(next);
      toast(next ? "已开启切后台自动隐私封面" : "已关闭切后台隐私封面");
      await renderSecurityCenterInto(containerEl, { onToast, onPolicyChanged, onPasskeyChanged, names });
    });

    containerEl.querySelectorAll("[data-sec-gen-inv]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const targetRole = btn.dataset.secGenInv === "him" ? "him" : "her";
        const r = await apiJson("/security/invites", {
          method: "POST",
          body: JSON.stringify({ targetRole })
        });
        if (!r.ok || !r.data?.inviteToken) {
          toast(r.data?.error || "生成授权链接失败");
          return;
        }
        const url = `${window.location.origin}/withnana/?invite=${encodeURIComponent(r.data.inviteToken)}`;
        const out = containerEl.querySelector("#wn-sec-inv-out");
        const inp = containerEl.querySelector("#wn-sec-inv-url");
        if (out && inp) {
          inp.value = url;
          out.hidden = false;
        }
        try {
          await navigator.clipboard.writeText(url);
          toast("✦ 10 分钟一次性链接已复制到剪贴板，发给对方在 Safari 打开即可！");
        } catch {
          toast("✦ 10 分钟一次性链接已生成，请点击右侧复制");
        }
      });
    });

    containerEl.querySelector("#wn-sec-inv-copy")?.addEventListener("click", async () => {
      const inp = containerEl.querySelector("#wn-sec-inv-url");
      if (!inp || !inp.value) return;
      try {
        await navigator.clipboard.writeText(inp.value);
        toast("已复制一次性授权链接 ✓");
      } catch {
        inp.select();
        toast("请长按输入框复制链接");
      }
    });

    containerEl.querySelector("#wn-sec-reset-partner-pw")?.addEventListener("click", async () => {
      if (!window.confirm(`确定重置${names.her || "娜娜"}的手机号密码吗？重置后她下次输入手机号即可重新设置新密码。`)) return;
      const r = await apiJson("/security/phone-password", {
        method: "POST",
        body: JSON.stringify({ action: "reset-partner" })
      });
      if (r.ok) {
        toast(`✦ 已重置${names.her || "娜娜"}的手机号密码，下次输入手机号即可重设`);
        await renderSecurityCenterInto(containerEl, { onToast, onPolicyChanged, onPasskeyChanged, names });
      } else {
        toast(r.data?.error || "重置失败");
      }
    });

    containerEl.querySelector("#wn-sec-toggle-pin")?.addEventListener("click", async () => {
      const nextDisabled = !d.pinPublicDisabled;
      if (nextDisabled && !(d.passkeys || []).length && !d.hasPartnerPassphrase) {
        if (!window.confirm("你们尚未绑定面容 ID 或长密语，关闭 4 位码后仍可用主理人账号与 10 分钟一次性链接登录。确定关闭吗？")) {
          return;
        }
      }
      const r = await apiJson("/security/policy", {
        method: "PUT",
        body: JSON.stringify({ pinPublicDisabled: nextDisabled })
      });
      if (r.ok) {
        toast(nextDisabled ? "🛡 已关闭公网 4 位数字码（高安全模式生效）" : "已重新允许 4 位数字快码");
        if (typeof onPolicyChanged === "function") onPolicyChanged(nextDisabled);
        await renderSecurityCenterInto(containerEl, { onToast, onPolicyChanged, onPasskeyChanged, names });
      }
    });
  }

  /* ==================== NATIVE iOS APP TOUCH GUARD (ZERO DOUBLE-TAP / GESTURE ZOOM) ==================== */
  let touchGuardInitialized = false;
  function initNativeTouchGuard() {
    if (touchGuardInitialized) return;
    touchGuardInitialized = true;

    // 1. Block Safari proprietary two-finger pinch-zoom on app UI (keep Leaflet map pinch-zoom intact!)
    const blockGesture = (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest(".leaflet-container")) return;
      ev.preventDefault();
    };
    document.addEventListener("gesturestart", blockGesture, { passive: false });
    document.addEventListener("gesturechange", blockGesture, { passive: false });

    // 2. Block synthetic double-click zoom outside text editing controls
    document.addEventListener(
      "dblclick",
      (ev) => {
        if (ev.target && ev.target.closest && ev.target.closest("input, textarea, [contenteditable='true'], .leaflet-container")) {
          return;
        }
        ev.preventDefault();
      },
      { passive: false }
    );

    // 3. Block rapid double-tap zoom on non-interactive chrome WITHOUT ever dropping rapid button/PIN taps!
    let lastBgTouchEnd = 0;
    const interactiveSel =
      "button, a, input, textarea, select, label, summary, [role='button'], .leaflet-container, .wn-pet-actor, .wn-hotspot, .kr-cmp-slider-stage";
    document.addEventListener(
      "touchend",
      (ev) => {
        if (ev.touches && ev.touches.length > 0) return;
        const target = ev.target;
        if (target && target.closest && target.closest(interactiveSel)) {
          lastBgTouchEnd = 0;
          return;
        }
        const now = Date.now();
        if (now - lastBgTouchEnd > 0 && now - lastBgTouchEnd <= 320) {
          ev.preventDefault();
        }
        lastBgTouchEnd = now;
      },
      { passive: false }
    );
  }

  initNativeTouchGuard();

  window.WithNanaSecurity = Object.freeze({
    isPasskeySupported,
    isWeChatBrowser,
    isIosDevice,
    isStandalonePwa,
    detectFriendlyDeviceName,
    hasLocalPasskeyHint,
    setLocalPasskeyHint,
    isPrivacyCurtainEnabled,
    setPrivacyCurtainEnabled,
    registerPasskey,
    loginWithPasskey,
    mountPhoneAuthWidget,
    initPrivacyCurtain,
    initNativeTouchGuard,
    renderSecurityCenterInto
  });
})();
