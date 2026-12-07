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
    const res = await fetch(`${API_BASE}${path}`, {
      credentials: "include",
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers || {})
      },
      ...init
    });
    let data = {};
    try {
      data = await res.json();
    } catch {}
    return { ok: res.ok, status: res.status, data };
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
          border-radius: 16px;
          border: none;
          background: linear-gradient(135deg, #D8772A, #B85D4B);
          color: #FFFDF9;
          font-size: 0.94rem;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 10px 26px rgba(184, 93, 75, 0.28);
          transition: transform 150ms ease, opacity 150ms ease;
        }
        .wn-faceid-hero-btn:active { transform: scale(0.97); }
        .wn-faceid-hero-btn:disabled { opacity: 0.65; cursor: wait; }
        .wn-faceid-hero-btn svg { width: 20px; height: 20px; flex-shrink: 0; }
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
    if (via === "invite") return "一次性授权";
    if (via === "passphrase") return "长密语";
    if (via === "sso") return "书房联动";
    return "数字快码";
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
      : `<small style="opacity:0.72;">暂未绑定面容 ID，绑定后 0.3 秒刷脸直达、无需输密码。</small>`;

    const sessRows = (d.sessions || []).length
      ? d.sessions
          .map(
            (s) => `
          <div class="wn-sec-row">
            <div class="wn-sec-row-info">
              <strong>
                <span>📱 ${esc(s.deviceLabel)}</span>
                <span class="wn-sec-tag">${esc(roleTag(s.role))}</span>
                ${s.isCurrent ? `<span class="wn-sec-tag is-green">当前本机</span>` : ""}
              </strong>
              <small>${esc(authViaLabel(s.authVia))}${s.ipCity ? ` · ${esc(s.ipCity)}` : ""} · 活跃于 ${relTimeZh(s.lastSeenAt)}</small>
            </div>
            ${s.isCurrent ? "" : `<button type="button" class="wn-sec-btn is-danger" data-sec-revoke-sess="${esc(s.id)}">下线</button>`}
          </div>`
          )
          .join("")
      : `<small style="opacity:0.72;">当前通过主理人书房联动会话访问（30 天免登）。</small>`;

    const ownerSection = d.isOwner
      ? `
        <div class="wn-sec-box">
          <div class="wn-sec-box-head">
            <strong>🔗 10 分钟一次性新设备授权链接</strong>
            <small>用完即毁 · 点开直接绑定面容 ID</small>
          </div>
          <div class="wn-sec-btn-row">
            <button type="button" class="wn-sec-btn is-primary" data-sec-gen-inv="her">给${esc(names.her || "娜娜")}的新 iPhone 生成</button>
            <button type="button" class="wn-sec-btn" data-sec-gen-inv="him">给我的新设备生成</button>
          </div>
          <div class="wn-sec-invite-box" id="wn-sec-inv-out" hidden>
            <input type="text" id="wn-sec-inv-url" readonly>
            <button type="button" class="wn-sec-btn is-primary" id="wn-sec-inv-copy">复制</button>
          </div>
        </div>

        <div class="wn-sec-box">
          <div class="wn-sec-switch-row">
            <div>
              <strong>🛡 关闭公网 4 位数字码（推荐）</strong>
              <small>${d.pinPublicDisabled ? "已开启高安全模式：仅允许面容 ID、长密语、主理人账号与一次性链接" : "当前允许 4 位快码（已开启全站 10 次防爆破冷却）；双方绑定面容 ID 后建议关闭"}</small>
            </div>
            <button type="button" class="wn-sec-btn ${d.pinPublicDisabled ? "is-primary" : ""}" id="wn-sec-toggle-pin">
              ${d.pinPublicDisabled ? "已关闭 4 位码 ✓" : "一键关闭 4 位码"}
            </button>
          </div>
        </div>
      `
      : "";

    containerEl.innerHTML = `
      <div class="wn-sec-center">
        ${wechat ? `<div class="wn-wechat-tip">💡 当前在微信内置浏览器打开：点右上角「···」选「在默认浏览器打开（Safari）」，即可绑定 iPhone 面容 ID 并稳定保持 30 天免登。</div>` : ""}

        <div class="wn-sec-box">
          <div class="wn-sec-box-head">
            <strong>✦ iPhone 面容 ID / 通行密钥</strong>
            <small>0.3 秒刷脸解锁 · 抗爆破</small>
          </div>
          <div class="wn-sec-list">${pkRows}</div>
          <div class="wn-sec-btn-row">
            <button type="button" class="wn-sec-btn is-primary" id="wn-sec-bind-pk" ${supported ? "" : "disabled"}>
              ${supported ? "+ 绑定当前手机面容 ID" : "当前环境暂不支持面容 ID"}
            </button>
          </div>
        </div>

        <div class="wn-sec-box">
          <div class="wn-sec-box-head">
            <strong>📱 已登录设备（${d.sessionDays || 30} 天滚动免登）</strong>
            <button type="button" class="wn-sec-btn is-danger" id="wn-sec-revoke-others">踢出其他设备</button>
          </div>
          <div class="wn-sec-list">${sessRows}</div>
        </div>

        <div class="wn-sec-box">
          <div class="wn-sec-switch-row">
            <div>
              <strong>🙈 切后台自动隐私封面</strong>
              <small>切到桌面或多任务卡片时自动盖上毛玻璃，防止旁人瞥见照片</small>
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
    initPrivacyCurtain,
    initNativeTouchGuard,
    renderSecurityCenterInto
  });
})();
