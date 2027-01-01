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

  let activeWebAuthnAbort = null;

  function beginWebAuthnAbort() {
    if (activeWebAuthnAbort) {
      try { activeWebAuthnAbort.abort(); } catch {}
    }
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    activeWebAuthnAbort = ctrl;
    return ctrl;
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
    const abortCtrl = beginWebAuthnAbort();
    try {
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
        cred = await navigator.credentials.create({
          publicKey,
          ...(abortCtrl ? { signal: abortCtrl.signal } : {})
        });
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
      if (verRes.ok) {
        setLocalPasskeyHint(true);
        return verRes;
      }
      return { ...verRes, error: verRes.error || verRes.data?.error || "面容绑定验证失败，请重试" };
    } finally {
      if (activeWebAuthnAbort === abortCtrl) activeWebAuthnAbort = null;
    }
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
    const abortCtrl = beginWebAuthnAbort();
    try {
      const optRes = await apiJson("/auth/passkey/login/options", { method: "POST" });
      if (!optRes.ok || !optRes.data?.challenge) {
        if (optRes.status === 401 || optRes.status === 404) setLocalPasskeyHint(false);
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
        assertion = await navigator.credentials.get({
          publicKey,
          ...(abortCtrl ? { signal: abortCtrl.signal } : {})
        });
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
      if (verRes.ok) {
        setLocalPasskeyHint(true);
        return verRes;
      }
      if (verRes.status === 401 || verRes.status === 404) {
        setLocalPasskeyHint(false);
      }
      return { ...verRes, error: verRes.error || verRes.data?.error || "面容验证失败，请重试" };
    } finally {
      if (activeWebAuthnAbort === abortCtrl) activeWebAuthnAbort = null;
    }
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

    const hideVeil = () => {
      veil.hidden = true;
    };
    const showVeilIfAuthed = () => {
      const authed = typeof getAuthenticated === "function" ? Boolean(getAuthenticated()) : false;
      if (!authed) {
        veil.hidden = true;
        return;
      }
      if (typeof onHidden === "function") {
        try { onHidden(); } catch {}
      }
      if (isPrivacyCurtainEnabled()) {
        veil.hidden = false;
      }
    };
    const syncVisibility = () => {
      if (document.hidden) showVeilIfAuthed();
      else hideVeil();
    };
    document.addEventListener("visibilitychange", syncVisibility);
    window.addEventListener("pagehide", showVeilIfAuthed);
    window.addEventListener("pageshow", () => {
      if (!document.hidden) hideVeil();
    });
    if (isStandalonePwa()) {
      window.addEventListener("blur", showVeilIfAuthed);
      window.addEventListener("focus", () => {
        if (!document.hidden) hideVeil();
      });
    }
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
    if (via === "passkey") return "通行密钥 / 面容 ID";
    if (via === "password") return "账号密码";
    if (via === "invite") return "一次性授权";
    if (via === "sso") return "单点登录";
    if (via === "phone") return "历史登录";
    return "密码登录";
  }

  /* ==================== UNIFIED BIG-TECH AUTH GATE WIDGET (PASSKEY + ACCOUNT/PASSWORD + GOOGLE) ==================== */
  const GOOGLE_G_ICON = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" style="flex-shrink:0"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29A7.12 7.12 0 0 1 4.9 12c0-.79.14-1.56.37-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>`;
  const FACEID_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2"/><path d="M4 16v2a2 2 0 0 0 2 2h2"/><path d="M16 4h2a2 2 0 0 1 2 2v2"/><path d="M16 20h2a2 2 0 0 0 2-2v-2"/><path d="M9 10v1"/><path d="M15 10v1"/><path d="M12 10v3h-1"/><path d="M9.5 15.5a3.5 3.5 0 0 0 5 0"/></svg>`;

  function ensureUnifiedAuthStyles() {
    if (document.getElementById("wn-ua-style")) return;
    const st = document.createElement("style");
    st.id = "wn-ua-style";
    st.textContent = `
      .wn-ua-stack { display: flex; flex-direction: column; gap: 12px; width: 100%; text-align: left; }
      .wn-ua-passkey-btn {
        width: 100%; min-height: 46px; border-radius: 14px; border: none; cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center; gap: 8px;
        font-size: 0.94rem; font-weight: 700; letter-spacing: 0.01em; color: #fff;
        background: linear-gradient(135deg, #c8703b 0%, #a54e28 100%);
        box-shadow: 0 8px 20px -8px rgba(165, 78, 40, 0.55);
        transition: transform 0.16s ease, opacity 0.16s ease, box-shadow 0.16s ease;
      }
      .wn-ua-passkey-btn:active { transform: scale(0.985); }
      .wn-ua-passkey-btn:disabled { opacity: 0.62; cursor: wait; }
      .wn-ua-sep {
        display: flex; align-items: center; gap: 10px; font-size: 0.75rem;
        opacity: 0.58; margin: 2px 0; user-select: none;
      }
      .wn-ua-sep::before, .wn-ua-sep::after {
        content: ""; flex: 1; height: 1px; background: currentColor; opacity: 0.25;
      }
      .wn-ua-form { display: flex; flex-direction: column; gap: 10px; }
      .wn-ua-field { display: flex; flex-direction: column; gap: 5px; }
      .wn-ua-field label { font-size: 0.78rem; font-weight: 600; opacity: 0.78; padding-left: 2px; }
      .wn-ua-input-wrap { position: relative; display: flex; align-items: center; }
      .wn-ua-input {
        width: 100%; min-height: 44px; padding: 10px 14px; border-radius: 12px;
        border: 1px solid rgba(128, 112, 96, 0.28);
        background: rgba(255, 255, 255, 0.78); color: inherit;
        font-size: 0.94rem; outline: none; box-sizing: border-box;
        transition: border-color 0.16s ease, box-shadow 0.16s ease;
      }
      .wn-ua-input.has-eye { padding-right: 54px; }
      .wn-ua-input:focus {
        border-color: #c8703b;
        box-shadow: 0 0 0 3px rgba(200, 112, 59, 0.16);
      }
      [data-theme="dark"] .wn-ua-input,
      .is-candlelight .wn-ua-input,
      html.is-candlelight-init .wn-ua-input,
      html.is-kinetic-dark .wn-ua-input,
      body.kr-dark .wn-ua-input {
        background: rgba(24, 22, 20, 0.78); border-color: rgba(255, 238, 218, 0.22); color: #f6efe6;
      }
      html.is-kinetic-dark .wn-ua-input::placeholder,
      .is-candlelight .wn-ua-input::placeholder,
      html.is-candlelight-init .wn-ua-input::placeholder {
        color: rgba(232, 220, 206, 0.52);
      }
      .wn-ua-eye {
        position: absolute; right: 8px; border: none; background: transparent; cursor: pointer;
        font-size: 0.76rem; font-weight: 600; opacity: 0.68; padding: 6px 8px; color: inherit;
      }
      .wn-ua-submit {
        width: 100%; min-height: 44px; margin-top: 2px; border-radius: 12px; border: none; cursor: pointer;
        font-size: 0.92rem; font-weight: 700; color: #fff;
        background: linear-gradient(135deg, #2d3138 0%, #1c1f24 100%);
        transition: transform 0.16s ease, opacity 0.16s ease;
      }
      .wn-ua-submit:active { transform: scale(0.985); }
      .wn-ua-submit:disabled { opacity: 0.6; cursor: wait; }
      .wn-ua-google-btn {
        width: 100%; min-height: 42px; border-radius: 12px;
        border: 1px solid rgba(128, 112, 96, 0.26);
        background: rgba(255, 255, 255, 0.76); color: inherit; text-decoration: none;
        display: inline-flex; align-items: center; justify-content: center; gap: 8px;
        font-size: 0.85rem; font-weight: 600; transition: background 0.16s ease, border-color 0.16s ease;
      }
      .wn-ua-google-btn:hover { border-color: rgba(128, 112, 96, 0.48); background: rgba(255, 255, 255, 0.95); }
      [data-theme="dark"] .wn-ua-google-btn,
      .is-candlelight .wn-ua-google-btn,
      html.is-candlelight-init .wn-ua-google-btn,
      html.is-kinetic-dark .wn-ua-google-btn,
      body.kr-dark .wn-ua-google-btn {
        background: rgba(34, 30, 27, 0.78); border-color: rgba(255, 238, 218, 0.22); color: #f6efe6;
      }
      .wn-ua-meta { margin: 2px 0 0; text-align: center; font-size: 0.73rem; opacity: 0.62; }
    `;
    document.head.appendChild(st);
  }

  function mountUnifiedAuthGate(containerEl, opts = {}) {
    if (!containerEl) return null;
    ensureUnifiedAuthStyles();
    const state = {
      passkeyEnabled: Boolean(opts.passkeyEnabled),
      googleEnabled: Boolean(opts.googleEnabled),
      nextPath: opts.nextPath || window.location.pathname || "/withnana/",
      sessionDays: Number(opts.sessionDays) || 30
    };
    const reportErr = (msg) => (typeof opts.onError === "function" ? opts.onError(msg) : null);
    const clearErr = () => (typeof opts.onClearError === "function" ? opts.onClearError() : null);

    function render() {
      const prevAccEl = containerEl.querySelector("#wn-ua-account");
      const prevPwEl = containerEl.querySelector("#wn-ua-password");
      const prevAccVal = prevAccEl ? prevAccEl.value : "";
      const prevPwVal = prevPwEl ? prevPwEl.value : "";
      const prevPwVisible = prevPwEl ? prevPwEl.type === "text" : false;
      const activeEl = document.activeElement;
      const focusedId = activeEl && containerEl.contains(activeEl) ? activeEl.id : "";
      let selStart = null;
      let selEnd = null;
      if (focusedId && (activeEl === prevAccEl || activeEl === prevPwEl)) {
        try {
          selStart = activeEl.selectionStart;
          selEnd = activeEl.selectionEnd;
        } catch {}
      }

      const showPasskey = isPasskeySupported() && !isWeChatBrowser() && (state.passkeyEnabled || hasLocalPasskeyHint());
      const googleHref = `/api/journal/google/auth-start?intent=login&next=${encodeURIComponent(state.nextPath)}`;
      containerEl.innerHTML = `
        <div class="wn-ua-stack">
          ${
            showPasskey
              ? `<button type="button" class="wn-ua-passkey-btn" id="wn-ua-passkey-btn">
                   ${FACEID_ICON}
                   <span>使用 面容 ID / 通行密钥 登录</span>
                 </button>
                 <div class="wn-ua-sep" aria-hidden="true">或使用账号密码</div>`
              : ""
          }
          <form class="wn-ua-form" id="wn-ua-form" autocomplete="on" novalidate>
            <div class="wn-ua-field">
              <label for="wn-ua-account">账号</label>
              <input
                class="wn-ua-input"
                id="wn-ua-account"
                name="username"
                type="text"
                autocomplete="username webauthn"
                autocapitalize="none"
                spellcheck="false"
                placeholder="输入用户名（如 nana / 主理人账号）"
                required
              >
            </div>
            <div class="wn-ua-field">
              <label for="wn-ua-password">密码</label>
              <div class="wn-ua-input-wrap">
                <input
                  class="wn-ua-input has-eye"
                  id="wn-ua-password"
                  name="password"
                  type="${prevPwVisible ? "text" : "password"}"
                  autocomplete="current-password"
                  placeholder="输入登录密码"
                  required
                >
                <button type="button" class="wn-ua-eye" id="wn-ua-eye" aria-label="显示或隐藏密码">${prevPwVisible ? "隐藏" : "显示"}</button>
              </div>
            </div>
            <button type="submit" class="wn-ua-submit" id="wn-ua-submit">登 录（${state.sessionDays} 天免登）</button>
          </form>
          ${
            state.googleEnabled
              ? `<div class="wn-ua-sep" aria-hidden="true">主理人快捷方式</div>
                 <a class="wn-ua-google-btn" href="${esc(googleHref)}">
                   ${GOOGLE_G_ICON}
                   <span>使用 Google 账号继续（主理人）</span>
                 </a>`
              : ""
          }
          <p class="wn-ua-meta">PBKDF2-SHA256 · WebAuthn 通行密钥 · 角色权限严格隔离</p>
        </div>
      `;

      const pkBtn = containerEl.querySelector("#wn-ua-passkey-btn");
      pkBtn?.addEventListener("click", async () => {
        clearErr();
        const origHtml = pkBtn.innerHTML;
        pkBtn.disabled = true;
        pkBtn.innerHTML = `<span>正在唤起面容 ID / 通行密钥…</span>`;
        const res = await loginWithPasskey();
        if (res.ok && res.data) {
          try {
            window.SanctuarySSO?.broadcastLogin?.();
            if (typeof opts.onSuccess === "function") await opts.onSuccess(res.data);
            return;
          } catch (err) {
            pkBtn.disabled = false;
            pkBtn.innerHTML = origHtml;
            reportErr(err?.message || "登录后加载页面失败，请重试");
            return;
          }
        }
        pkBtn.disabled = false;
        pkBtn.innerHTML = origHtml;
        reportErr(res.error || "面容验证未完成，请重试或改用账号密码登录");
      });

      const eyeBtn = containerEl.querySelector("#wn-ua-eye");
      const pwIn = containerEl.querySelector("#wn-ua-password");
      eyeBtn?.addEventListener("click", () => {
        if (!pwIn) return;
        const show = pwIn.type === "password";
        pwIn.type = show ? "text" : "password";
        eyeBtn.textContent = show ? "隐藏" : "显示";
      });

      const form = containerEl.querySelector("#wn-ua-form");
      const accIn = containerEl.querySelector("#wn-ua-account");
      const subBtn = containerEl.querySelector("#wn-ua-submit");
      if (accIn && prevAccVal) accIn.value = prevAccVal;
      if (pwIn && prevPwVal) pwIn.value = prevPwVal;
      if (focusedId) {
        const nextFocusEl = containerEl.querySelector(`#${focusedId}`);
        if (nextFocusEl && typeof nextFocusEl.focus === "function") {
          nextFocusEl.focus();
          if (selStart !== null && typeof nextFocusEl.setSelectionRange === "function") {
            try { nextFocusEl.setSelectionRange(selStart, selEnd); } catch {}
          }
        }
      }

      form?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        clearErr();
        const account = String(accIn?.value || "").trim();
        const password = String(pwIn?.value || "");
        if (!account || !password) {
          reportErr("请输入账号和密码");
          (!account ? accIn : pwIn)?.focus();
          return;
        }
        subBtn.disabled = true;
        subBtn.textContent = "正在验证身份…";
        const res = await apiJson("/auth/login", {
          method: "POST",
          body: JSON.stringify({ account, password })
        });
        if (res.ok && res.data?.ok) {
          try {
            window.SanctuarySSO?.broadcastLogin?.();
            if (typeof opts.onSuccess === "function") await opts.onSuccess(res.data);
            return;
          } catch (err) {
            subBtn.disabled = false;
            subBtn.textContent = `登 录（${state.sessionDays} 天免登）`;
            reportErr(err?.message || "登录后加载页面失败，请重试");
            return;
          }
        }
        subBtn.disabled = false;
        subBtn.textContent = `登 录（${state.sessionDays} 天免登）`;
        reportErr(res.data?.error || "账号或密码不正确");
      });
    }

    render();
    return {
      update(next = {}) {
        let changed = false;
        if (typeof next.passkeyEnabled === "boolean" && next.passkeyEnabled !== state.passkeyEnabled) {
          state.passkeyEnabled = next.passkeyEnabled;
          changed = true;
        }
        if (typeof next.googleEnabled === "boolean" && next.googleEnabled !== state.googleEnabled) {
          state.googleEnabled = next.googleEnabled;
          changed = true;
        }
        if (next.sessionDays && Number(next.sessionDays) !== state.sessionDays) {
          state.sessionDays = Number(next.sessionDays);
          changed = true;
        }
        if (changed) render();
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
    if (!(d.passkeys || []).length) setLocalPasskeyHint(false);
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
              <strong>🔑 ${esc(names.her || "娜娜")}账号密码（账号：nana）</strong>
              <small>${pa.herRegistered ? "已设置登录密码 ✓ · 可随时修改" : "尚未设置密码 · 点击立即设置"}</small>
            </div>
            <button type="button" class="wn-sec-btn is-primary" id="wn-sec-set-partner-pw">设置密码</button>
          </div>
        </div>

        <div class="wn-sec-box">
          <div class="wn-sec-box-head">
            <strong>🔗 一次性新设备登录链接</strong>
            <small>10 分钟 · 单次免密</small>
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
          if ((d.passkeys || []).length <= 1) setLocalPasskeyHint(false);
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
      } else {
        toast(r.data?.error || "下线操作失败，请重试");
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

    containerEl.querySelector("#wn-sec-set-partner-pw")?.addEventListener("click", async () => {
      const nextPw = window.prompt(`为 ${names.her || "娜娜"}（登录账号：nana）设置新的登录密码（至少 6 位）：`);
      if (nextPw === null) return;
      const clean = nextPw.trim();
      if (clean.length < 6 || clean.length > 64) {
        toast("密码需为 6–64 位字符");
        return;
      }
      const r = await apiJson("/security/partner-password", {
        method: "POST",
        body: JSON.stringify({ action: "set-partner", password: clean })
      });
      if (r.ok) {
        toast(`✦ 已更新 ${names.her || "娜娜"} 的登录密码（账号：nana）`);
        await renderSecurityCenterInto(containerEl, { onToast, onPolicyChanged, onPasskeyChanged, names });
      } else {
        toast(r.data?.error || "设置失败");
      }
    });
  }

  /* ==================== NATIVE iOS APP TOUCH GUARD (ZERO DOUBLE-TAP / GESTURE ZOOM) ==================== */
  let touchGuardInitialized = false;
  function initNativeTouchGuard() {
    if (touchGuardInitialized) return;
    touchGuardInitialized = true;

    // 1. CSS touch-action: manipulation prevents mobile double-tap zoom with zero non-passive scroll jank
    if (!document.getElementById("wn-touch-action-style")) {
      const st = document.createElement("style");
      st.id = "wn-touch-action-style";
      st.textContent = "html, body { touch-action: manipulation; } .leaflet-container { touch-action: none; }";
      document.head.appendChild(st);
    }

    // 2. Block Safari proprietary two-finger pinch-zoom on app UI (keep Leaflet map pinch-zoom intact!)
    const blockGesture = (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest(".leaflet-container")) return;
      ev.preventDefault();
    };
    document.addEventListener("gesturestart", blockGesture, { passive: false });
    document.addEventListener("gesturechange", blockGesture, { passive: false });

    // 3. Block synthetic double-click zoom outside text editing controls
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
    mountUnifiedAuthGate,
    initPrivacyCurtain,
    initNativeTouchGuard,
    renderSecurityCenterInto
  });
})();
