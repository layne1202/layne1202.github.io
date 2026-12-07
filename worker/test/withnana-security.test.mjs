import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";
import { toB64Url, sha256Bytes } from "../src/webauthn.js";

function createMockD1() {
  const sqlite = new DatabaseSync(":memory:");
  return {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      return {
        _params: [],
        bind(...params) {
          this._params = params;
          return this;
        },
        async first() {
          const row = stmt.get(...this._params);
          return row === undefined ? null : row;
        },
        async all() {
          const rows = stmt.all(...this._params);
          return { results: rows };
        },
        async run() {
          const res = stmt.run(...this._params);
          return { success: true, meta: { changes: res.changes } };
        }
      };
    }
  };
}

/**
 * Encode 64-byte IEEE P1363 ECDSA (r || s) into ASN.1 DER format (matches WebAuthn authenticator output).
 */
function p1363ToDer(rawSig) {
  const bytes = new Uint8Array(rawSig);
  const encodeInt = (part) => {
    let i = 0;
    while (i < part.length - 1 && part[i] === 0x00) i += 1;
    let slice = part.subarray(i);
    if (slice[0] & 0x80) {
      const pref = new Uint8Array(slice.length + 1);
      pref[0] = 0x00;
      pref.set(slice, 1);
      slice = pref;
    }
    const out = new Uint8Array(2 + slice.length);
    out[0] = 0x02;
    out[1] = slice.length;
    out.set(slice, 2);
    return out;
  };
  const r = encodeInt(bytes.subarray(0, 32));
  const s = encodeInt(bytes.subarray(32, 64));
  const seq = new Uint8Array(2 + r.length + s.length);
  seq[0] = 0x30;
  seq[1] = r.length + s.length;
  seq.set(r, 2);
  seq.set(s, 2 + r.length);
  return seq;
}

async function buildMockAuthData(rpId, flags = 0x05, signCount = 0) {
  const rpHash = await sha256Bytes(rpId);
  const buf = new Uint8Array(37);
  buf.set(rpHash, 0);
  buf[32] = flags; // 0x01 (UP) | 0x04 (UV) = 0x05
  buf[33] = (signCount >>> 24) & 0xff;
  buf[34] = (signCount >>> 16) & 0xff;
  buf[35] = (signCount >>> 8) & 0xff;
  buf[36] = signCount & 0xff;
  return buf;
}

test("WithNana & Kinetic Room Plan B Security — Passkey ES256, 30d Device Revocation, 10m Single-Use Invite, Global Anti-Brute-Force & PIN Kill-Switch", async () => {
  const db = createMockD1();
  const origin = "https://zhenguowang.dpdns.org";
  const rpId = "zhenguowang.dpdns.org";
  const env = {
    DB: db,
    ALLOWED_ORIGIN: origin,
    JOURNAL_USERNAME: "owner",
    JOURNAL_PASSWORD_SALT: "00112233445566778899aabbccddeeff",
    JOURNAL_PASSWORD_HASH: "",
    SESSION_SECRET: "test-session-secret-plan-b-32bytes!",
    PBKDF2_ITERATIONS: "10000",
    WITHNANA_HIM_CODE: "1111",
    WITHNANA_HER_CODE: "2222"
  };

  const api = (path, init = {}, ip = "198.51.100.10") => {
    const headers = new Headers(init.headers || {});
    headers.set("Origin", origin);
    headers.set("CF-Connecting-IP", ip);
    headers.set("User-Agent", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1");
    return worker.fetch(new Request(`${origin}${path}`, { ...init, headers }), env);
  };

  // 1. Login as Him via initial code -> issues 30-day tracked device cookie
  const loginHimRes = await api("/api/journal/withnana/auth/token-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: "1111" })
  });
  assert.equal(loginHimRes.status, 200);
  const himCookieHeader = loginHimRes.headers.get("set-cookie") || "";
  assert.ok(himCookieHeader.includes("Max-Age=2592000"));
  const himCookie = himCookieHeader.split(";")[0];

  // 2. Register a real ECDSA P-256 iPhone Face ID Passkey for Him
  const regOptRes = await api("/api/journal/withnana/auth/passkey/register/options", {
    method: "POST",
    headers: { Cookie: himCookie }
  });
  assert.equal(regOptRes.status, 200);
  const regOpts = await regOptRes.json();
  assert.equal(regOpts.rp.id, rpId);
  assert.ok(regOpts.challengeId && regOpts.challenge);

  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const spkiBytes = new Uint8Array(await crypto.subtle.exportKey("spki", kp.publicKey));
  const credId = toB64Url(crypto.getRandomValues(new Uint8Array(32)));
  const regClientData = toB64Url(
    new TextEncoder().encode(JSON.stringify({ type: "webauthn.create", challenge: regOpts.challenge, origin }))
  );
  const regAuthData = await buildMockAuthData(rpId, 0x05, 0);

  const regVerRes = await api("/api/journal/withnana/auth/passkey/register/verify", {
    method: "POST",
    headers: { Cookie: himCookie, "Content-Type": "application/json" },
    body: JSON.stringify({
      challengeId: regOpts.challengeId,
      credentialId: credId,
      clientDataJSON: regClientData,
      authenticatorData: toB64Url(regAuthData),
      publicKeySpki: toB64Url(spkiBytes),
      deviceName: "振国的 iPhone 16 Pro · 面容 ID"
    })
  });
  assert.equal(regVerRes.status, 200);
  const regVerData = await regVerRes.json();
  assert.equal(regVerData.myPasskeyCount, 1);

  // Replay of same registration challenge must fail!
  const replayRegRes = await api("/api/journal/withnana/auth/passkey/register/verify", {
    method: "POST",
    headers: { Cookie: himCookie, "Content-Type": "application/json" },
    body: JSON.stringify({
      challengeId: regOpts.challengeId,
      credentialId: credId,
      clientDataJSON: regClientData,
      authenticatorData: toB64Url(regAuthData),
      publicKeySpki: toB64Url(spkiBytes)
    })
  });
  assert.equal(replayRegRes.status, 400);

  // 3. Authenticate with Face ID Passkey (iCloud Keychain synced signCount = 0!)
  const authOptRes = await api("/api/journal/withnana/auth/passkey/login/options", { method: "POST" });
  assert.equal(authOptRes.status, 200);
  const authOpts = await authOptRes.json();

  const authClientDataBytes = new TextEncoder().encode(
    JSON.stringify({ type: "webauthn.get", challenge: authOpts.challenge, origin })
  );
  const authDataBytes = await buildMockAuthData(rpId, 0x05, 0);
  const clientHash = await sha256Bytes(authClientDataBytes);
  const signedBuf = new Uint8Array(authDataBytes.length + clientHash.length);
  signedBuf.set(authDataBytes, 0);
  signedBuf.set(clientHash, authDataBytes.length);
  const rawSig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kp.privateKey, signedBuf);
  const derSig = p1363ToDer(rawSig);

  const authVerRes = await api("/api/journal/withnana/auth/passkey/login/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      challengeId: authOpts.challengeId,
      credentialId: credId,
      clientDataJSON: toB64Url(authClientDataBytes),
      authenticatorData: toB64Url(authDataBytes),
      signature: toB64Url(derSig)
    })
  });
  assert.equal(authVerRes.status, 200);
  const authVerData = await authVerRes.json();
  assert.equal(authVerData.role, "him");
  assert.equal(authVerData.authVia, "passkey");
  assert.equal(authVerData.sessionDays, 30);
  const passkeyCookie = (authVerRes.headers.get("set-cookie") || "").split(";")[0];

  // Passkey cookie accesses BOTH /withnana/bootstrap AND /gym/bootstrap seamlessly!
  const [wnBoot, gymBoot] = await Promise.all([
    api("/api/journal/withnana/bootstrap", { headers: { Cookie: passkeyCookie } }),
    api("/api/journal/withnana/gym/bootstrap", { headers: { Cookie: passkeyCookie } })
  ]);
  assert.equal(wnBoot.status, 200);
  assert.equal(gymBoot.status, 200);
  const gymBootData = await gymBoot.json();
  assert.equal(gymBootData.viewer.myPasskeyCount, 1);
  assert.equal(gymBootData.viewer.sessionDays, 30);

  // 4. Tampered signature is rejected with 401
  const badOpt = await (await api("/api/journal/withnana/auth/passkey/login/options", { method: "POST" })).json();
  const badSig = new Uint8Array(derSig);
  badSig[badSig.length - 1] ^= 0xff;
  const badVerRes = await api("/api/journal/withnana/auth/passkey/login/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      challengeId: badOpt.challengeId,
      credentialId: credId,
      clientDataJSON: toB64Url(new TextEncoder().encode(JSON.stringify({ type: "webauthn.get", challenge: badOpt.challenge, origin }))),
      authenticatorData: toB64Url(authDataBytes),
      signature: toB64Url(badSig)
    })
  });
  assert.equal(badVerRes.status, 401);

  // 5. Generate 10-Minute Single-Use Device Invite Link for Nana -> works ONCE, replay fails!
  const invCreateRes = await api("/api/journal/withnana/security/invites", {
    method: "POST",
    headers: { Cookie: passkeyCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ targetRole: "her", label: "娜娜的 iPhone" })
  });
  assert.equal(invCreateRes.status, 200);
  const invData = await invCreateRes.json();
  assert.equal(invData.expiresInSeconds, 600);
  assert.ok(invData.inviteToken.length >= 20);

  // First redemption succeeds!
  const invUse1 = await api("/api/journal/withnana/auth/invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: invData.inviteToken })
  });
  assert.equal(invUse1.status, 200);
  const invUse1Json = await invUse1.json();
  assert.equal(invUse1Json.role, "her");
  assert.equal(invUse1Json.oneTimeConsumed, true);
  assert.equal(invUse1Json.promptBindPasskey, true);
  const nanaCookie = (invUse1.headers.get("set-cookie") || "").split(";")[0];

  // Second redemption of same one-time link MUST fail with 401!
  const invUse2 = await api("/api/journal/withnana/auth/invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: invData.inviteToken })
  });
  assert.equal(invUse2.status, 401);

  // 6. Security Overview & Per-Device Session Revocation + Strict Role Isolation
  const ovHim = await (await api("/api/journal/withnana/security/overview", { headers: { Cookie: passkeyCookie } })).json();
  assert.equal(ovHim.ok, true);
  assert.ok(ovHim.sessions.length >= 3); // him pin + him passkey + her invite
  const nanaSession = ovHim.sessions.find((s) => s.role === "her");
  assert.ok(nanaSession);

  // Nana CANNOT see Him's devices or revoke Him's session or toggle security policy!
  const ovHer = await (await api("/api/journal/withnana/security/overview", { headers: { Cookie: nanaCookie } })).json();
  assert.ok(ovHer.sessions.every((s) => s.role === "her"));
  const herKillHim = await api(`/api/journal/withnana/security/sessions/${encodeURIComponent(ovHim.currentSessionId)}`, {
    method: "DELETE",
    headers: { Cookie: nanaCookie }
  });
  assert.equal(herKillHim.status, 403);
  const herTogglePolicy = await api("/api/journal/withnana/security/policy", {
    method: "PUT",
    headers: { Cookie: nanaCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ pinPublicDisabled: true })
  });
  assert.equal(herTogglePolicy.status, 403);

  // Owner revokes Nana's specific device -> immediately blocks her cookie on BOTH /withnana and /gym!
  const revokeHer = await api(`/api/journal/withnana/security/sessions/${encodeURIComponent(nanaSession.id)}`, {
    method: "DELETE",
    headers: { Cookie: passkeyCookie }
  });
  assert.equal(revokeHer.status, 200);
  const herAfterRevoke = await api("/api/journal/withnana/gym/bootstrap", { headers: { Cookie: nanaCookie } });
  assert.equal(herAfterRevoke.status, 401);

  // 7. Global Anti-Brute-Force Shield across rotating IPs! (10 failures across 5 IPs -> global 429)
  await db.prepare("DELETE FROM login_attempts").run();
  for (let i = 0; i < 10; i += 1) {
    const rotatingIp = `203.0.113.${10 + Math.floor(i / 2)}`; // only 2 fails per IP, never hitting per-IP limit of 5!
    const failRes = await api(
      "/api/journal/withnana/auth/token-login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "9999" })
      },
      rotatingIp
    );
    if (i < 9) assert.equal(failRes.status, 401);
    else assert.equal(failRes.status, 429);
  }
  // Brand new 6th IP is STILL blocked by Global Anti-Brute-Force!
  const blocked6thIp = await api(
    "/api/journal/withnana/auth/token-login",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "1111" })
    },
    "203.0.113.250"
  );
  assert.equal(blocked6thIp.status, 429);

  // Yet registered Passkey Face ID login STILL works cleanly during a brute-force attack (Zero self-DoS!)
  const pkOptDuringAttack = await (await api("/api/journal/withnana/auth/passkey/login/options", { method: "POST" })).json();
  const cdAttack = new TextEncoder().encode(JSON.stringify({ type: "webauthn.get", challenge: pkOptDuringAttack.challenge, origin }));
  const adAttack = await buildMockAuthData(rpId, 0x05, 0);
  const hAttack = await sha256Bytes(cdAttack);
  const sbAttack = new Uint8Array(adAttack.length + hAttack.length);
  sbAttack.set(adAttack, 0);
  sbAttack.set(hAttack, adAttack.length);
  const sigAttack = p1363ToDer(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kp.privateKey, sbAttack));
  const pkLoginDuringAttack = await api("/api/journal/withnana/auth/passkey/login/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      challengeId: pkOptDuringAttack.challengeId,
      credentialId: credId,
      clientDataJSON: toB64Url(cdAttack),
      authenticatorData: toB64Url(adAttack),
      signature: toB64Url(sigAttack)
    })
  });
  assert.equal(pkLoginDuringAttack.status, 200);

  // 8. Owner disables Public 4-Digit PIN -> /bootstrap 401 reports tokenLoginEnabled=false & passkeyEnabled=true, /token-login returns 403!
  // Clear global lockout first to verify pure 403 policy block
  await db.prepare("DELETE FROM login_attempts").run();
  const policyRes = await api("/api/journal/withnana/security/policy", {
    method: "PUT",
    headers: { Cookie: passkeyCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ pinPublicDisabled: true })
  });
  assert.equal(policyRes.status, 200);

  const pinBlockedRes = await api("/api/journal/withnana/auth/token-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: "1111" })
  });
  assert.equal(pinBlockedRes.status, 403);

  const unauthDiscovery = await (await api("/api/journal/withnana/bootstrap")).json();
  assert.equal(unauthDiscovery.tokenLoginEnabled, false);
  assert.equal(unauthDiscovery.pinPublicDisabled, true);
  assert.equal(unauthDiscovery.passkeyEnabled, true);
});

test("Whitelisted Phone Register, Login, Duplicate Protection, Dual-Space Cookie & Owner Partner Reset (Plan A)", async () => {
  const db = createMockD1();
  const origin = "https://zhenguowang.dpdns.org";
  const env = {
    DB: db,
    RUNTIME_MODE: "test",
    ALLOWED_ORIGIN: origin,
    JOURNAL_USERNAME: "owner",
    JOURNAL_PASSWORD_SALT: "00112233445566778899aabbccddeeff",
    JOURNAL_PASSWORD_HASH: "",
    SESSION_SECRET: "test-session-secret-plan-a-phone-32b!",
    PBKDF2_ITERATIONS: "10000",
    WITHNANA_HIM_PHONE: "13800001111",
    WITHNANA_HER_PHONE: "13900002222"
  };

  async function api(path, init = {}) {
    const req = new Request(`${origin}${path}`, {
      ...init,
      headers: {
        Origin: origin,
        "CF-Connecting-IP": "198.51.100.42",
        ...(init.headers || {})
      }
    });
    return worker.fetch(req, env);
  }

  // 1. Unauthenticated discovery reports phoneAuthEnabled=true on BOTH /withnana and /gym
  const bootUnauth = await (await api("/api/journal/withnana/bootstrap")).json();
  assert.equal(bootUnauth.phoneAuthEnabled, true);
  const gymUnauth = await (await api("/api/journal/withnana/gym/bootstrap")).json();
  assert.equal(gymUnauth.phoneAuthEnabled, true);

  // 2. Non-whitelisted stranger phone is strictly rejected (403)
  const strangerCheck = await api("/api/journal/withnana/auth/phone-check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "13799998888" })
  });
  assert.equal(strangerCheck.status, 403);
  const strangerReg = await api("/api/journal/withnana/auth/phone-register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "13799998888", password: "Password123!" })
  });
  assert.equal(strangerReg.status, 403);

  // 3. Whitelisted Him & Her checks return mode='register' before activation
  const himCheck1 = await (await api("/api/journal/withnana/auth/phone-check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "+86 138-0000-1111" })
  })).json();
  assert.equal(himCheck1.ok, true);
  assert.equal(himCheck1.mode, "register");
  assert.equal(himCheck1.role, "him");

  // 4. First-time registration sets PBKDF2 password & issues 30-day cookie
  const himRegRes = await api("/api/journal/withnana/auth/phone-register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "13800001111", password: "HimSecret2026" })
  });
  assert.equal(himRegRes.status, 200);
  const himCookie = (himRegRes.headers.get("set-cookie") || "").split(";")[0];
  assert.ok(himCookie.startsWith("withnana_session="));

  // Duplicate registration on already-activated phone MUST be blocked (409)
  const dupReg = await api("/api/journal/withnana/auth/phone-register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "13800001111", password: "OverwriteAttempt99" })
  });
  assert.equal(dupReg.status, 409);

  // Register Nana ("her")
  const herRegRes = await api("/api/journal/withnana/auth/phone-register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "13900002222", password: "NanaSecret2026" })
  });
  assert.equal(herRegRes.status, 200);
  const herCookie = (herRegRes.headers.get("set-cookie") || "").split(";")[0];

  // Both cookies work seamlessly on BOTH /withnana and /gym with strict role isolation
  const gymHer = await (await api("/api/journal/withnana/gym/bootstrap", { headers: { Cookie: herCookie } })).json();
  assert.equal(gymHer.ok, true);
  assert.equal(gymHer.viewer.role, "her");
  assert.equal(gymHer.viewer.isOwner, false);

  // 5. Wrong password returns 401; correct password logs in cleanly
  const badLogin = await api("/api/journal/withnana/auth/phone-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "13900002222", password: "WrongPassword" })
  });
  assert.equal(badLogin.status, 401);

  const okLogin = await api("/api/journal/withnana/auth/phone-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "13900002222", password: "NanaSecret2026" })
  });
  assert.equal(okLogin.status, 200);

  // 6. Nana CANNOT reset partner password (403); Owner CAN reset Nana's password activation -> mode returns 'register'!
  const herReset = await api("/api/journal/withnana/security/phone-password", {
    method: "POST",
    headers: { Cookie: herCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "reset-partner" })
  });
  assert.equal(herReset.status, 403);

  const ownerReset = await api("/api/journal/withnana/security/phone-password", {
    method: "POST",
    headers: { Cookie: himCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "reset-partner" })
  });
  assert.equal(ownerReset.status, 200);

  const herCheckAfterReset = await (await api("/api/journal/withnana/auth/phone-check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "13900002222" })
  })).json();
  assert.equal(herCheckAfterReset.mode, "register");
});
