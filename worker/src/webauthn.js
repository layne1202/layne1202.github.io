/**
 * Pure Web Crypto WebAuthn (Passkey / iPhone Face ID / Touch ID) Engine for Cloudflare Workers.
 * Zero external dependencies — supports ES256 (ECDSA P-256 + SHA-256), iCloud Keychain synced passkeys,
 * SPKI public key import (WebAuthn L2 getPublicKey), CBOR/COSE EC2 fallback, and DER->P1363 ECDSA verification.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function toB64Url(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (let i = 0; i < arr.length; i += 1) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64Url(str) {
  if (typeof str !== "string" || !str) return new Uint8Array(0);
  const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomB64Url(numBytes = 32) {
  const buf = new Uint8Array(numBytes);
  crypto.getRandomValues(buf);
  return toB64Url(buf);
}

export async function sha256Bytes(data) {
  const input = typeof data === "string" ? textEncoder.encode(data) : data;
  const digest = await crypto.subtle.digest("SHA-256", input);
  return new Uint8Array(digest);
}

export function timingSafeEqualBytes(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array) || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * Convert ASN.1 DER-encoded ECDSA P-256 signature to 64-byte IEEE P1363 (r || s)
 * required by Web Crypto `crypto.subtle.verify({ name: "ECDSA" })`.
 */
export function derToP1363(der, coordSize = 32) {
  const bytes = der instanceof Uint8Array ? der : new Uint8Array(der);
  if (bytes.length < 8 || bytes[0] !== 0x30) return null;
  let offset = 1;
  let seqLen = bytes[offset++];
  if (seqLen & 0x80) {
    const lenBytes = seqLen & 0x7f;
    if (lenBytes === 0 || lenBytes > 2 || offset + lenBytes > bytes.length) return null;
    seqLen = 0;
    for (let i = 0; i < lenBytes; i += 1) seqLen = (seqLen << 8) | bytes[offset++];
  }
  if (offset + seqLen > bytes.length) return null;

  const readInt = () => {
    if (offset >= bytes.length || bytes[offset++] !== 0x02) return null;
    if (offset >= bytes.length) return null;
    const len = bytes[offset++];
    if (len <= 0 || offset + len > bytes.length) return null;
    let slice = bytes.subarray(offset, offset + len);
    offset += len;
    // Strip leading sign zero byte if present
    while (slice.length > coordSize && slice[0] === 0x00) {
      slice = slice.subarray(1);
    }
    if (slice.length > coordSize) return null;
    const padded = new Uint8Array(coordSize);
    padded.set(slice, coordSize - slice.length);
    return padded;
  };

  const r = readInt();
  const s = readInt();
  if (!r || !s) return null;
  const out = new Uint8Array(coordSize * 2);
  out.set(r, 0);
  out.set(s, coordSize);
  return out;
}

/**
 * Minimal RFC 8949 CBOR decoder covering WebAuthn attestationObject & COSE EC2 public keys.
 */
function decodeCborAt(bytes, startOffset) {
  let pos = startOffset;
  const readUint = (ai) => {
    if (ai < 24) return ai;
    if (ai === 24) {
      if (pos + 1 > bytes.length) throw new Error("Unexpected end of CBOR");
      return bytes[pos++];
    }
    if (ai === 25) {
      if (pos + 2 > bytes.length) throw new Error("Unexpected end of CBOR");
      const v = (bytes[pos] << 8) | bytes[pos + 1];
      pos += 2;
      return v;
    }
    if (ai === 26) {
      if (pos + 4 > bytes.length) throw new Error("Unexpected end of CBOR");
      const v = ((bytes[pos] << 24) >>> 0) + (bytes[pos + 1] << 16) + (bytes[pos + 2] << 8) + bytes[pos + 3];
      pos += 4;
      return v;
    }
    throw new Error("Unsupported CBOR integer length");
  };

  const decode = (depth = 0) => {
    if (depth > 16) throw new Error("CBOR nesting depth exceeded");
    if (pos >= bytes.length) throw new Error("Unexpected end of CBOR");
    const initial = bytes[pos++];
    const major = initial >> 5;
    const ai = initial & 0x1f;
    if (major === 0) return readUint(ai);
    if (major === 1) return -1 - readUint(ai);
    if (major === 2) {
      const len = readUint(ai);
      if (len < 0 || pos + len > bytes.length) throw new Error("CBOR byte string out of bounds");
      const out = bytes.subarray(pos, pos + len);
      pos += len;
      return out;
    }
    if (major === 3) {
      const len = readUint(ai);
      if (len < 0 || pos + len > bytes.length) throw new Error("CBOR text string out of bounds");
      const out = textDecoder.decode(bytes.subarray(pos, pos + len));
      pos += len;
      return out;
    }
    if (major === 4) {
      const len = readUint(ai);
      if (len < 0 || len > 256) throw new Error("CBOR array too large");
      const arr = [];
      for (let i = 0; i < len; i += 1) arr.push(decode(depth + 1));
      return arr;
    }
    if (major === 5) {
      const len = readUint(ai);
      if (len < 0 || len > 256) throw new Error("CBOR map too large");
      const map = new Map();
      for (let i = 0; i < len; i += 1) {
        const k = decode(depth + 1);
        const v = decode(depth + 1);
        map.set(k, v);
      }
      return map;
    }
    if (major === 6) {
      readUint(ai); // ignore tag
      return decode(depth + 1);
    }
    if (major === 7) {
      if (ai === 20) return false;
      if (ai === 21) return true;
      if (ai === 22) return null;
      if (ai === 23) return undefined;
      throw new Error("Unsupported CBOR simple value");
    }
    throw new Error("Unsupported CBOR major type");
  };

  const value = decode(0);
  return { value, nextOffset: pos };
}

/**
 * Parse WebAuthn authenticatorData (works for both registration & authentication).
 */
export function parseAuthenticatorData(authDataBytes) {
  const bytes = authDataBytes instanceof Uint8Array ? authDataBytes : new Uint8Array(authDataBytes);
  if (bytes.length < 37) return null;
  const rpIdHash = bytes.subarray(0, 32);
  const flags = bytes[32];
  const signCount =
    ((bytes[33] << 24) >>> 0) + (bytes[34] << 16) + (bytes[35] << 8) + bytes[36];
  const userPresent = Boolean(flags & 0x01);
  const userVerified = Boolean(flags & 0x04);
  const attestedCredDataIncluded = Boolean(flags & 0x40);

  let credentialId = null;
  let cosePublicKeyJwk = null;

  if (attestedCredDataIncluded && bytes.length > 55) {
    // 16-byte AAGUID at 37..52, 2-byte credIdLen at 53..54
    const credIdLen = (bytes[53] << 8) | bytes[54];
    const credEnd = 55 + credIdLen;
    if (credEnd <= bytes.length) {
      credentialId = toB64Url(bytes.subarray(55, credEnd));
      if (credEnd < bytes.length) {
        try {
          const { value: coseMap } = decodeCborAt(bytes, credEnd);
          if (coseMap instanceof Map) {
            const kty = coseMap.get(1);
            const alg = coseMap.get(3);
            const crv = coseMap.get(-1);
            const x = coseMap.get(-2);
            const y = coseMap.get(-3);
            if (kty === 2 && alg === -7 && crv === 1 && x instanceof Uint8Array && y instanceof Uint8Array && x.length === 32 && y.length === 32) {
              cosePublicKeyJwk = {
                kty: "EC",
                crv: "P-256",
                x: toB64Url(x),
                y: toB64Url(y)
              };
            }
          }
        } catch {
          // Fallback to SPKI if provided by client
        }
      }
    }
  }

  return {
    rpIdHash,
    flags,
    userPresent,
    userVerified,
    attestedCredDataIncluded,
    signCount,
    credentialId,
    cosePublicKeyJwk
  };
}

/**
 * Verify a WebAuthn registration response and return normalized credentialId + P-256 JWK.
 */
export async function verifyRegistrationResponse({
  credentialId,
  clientDataJSON,
  authenticatorData,
  attestationObject,
  publicKeySpki,
  expectedChallenge,
  expectedOrigins,
  expectedRpId
}) {
  if (!clientDataJSON) return { ok: false, error: "缺少客户端校验数据" };
  const clientDataBytes = fromB64Url(clientDataJSON);
  let clientData;
  try {
    clientData = JSON.parse(textDecoder.decode(clientDataBytes));
  } catch {
    return { ok: false, error: "客户端校验数据格式无效" };
  }

  if (clientData.type !== "webauthn.create") {
    return { ok: false, error: "Passkey 注册类型不匹配" };
  }
  if (clientData.crossOrigin === true) {
    return { ok: false, error: "不允许跨源调用面容注册" };
  }
  if (
    typeof clientData.challenge !== "string" ||
    !timingSafeEqualBytes(textEncoder.encode(clientData.challenge), textEncoder.encode(String(expectedChallenge || "")))
  ) {
    return { ok: false, error: "验证挑战已过期或无效，请重试" };
  }
  if (!expectedOrigins.includes(clientData.origin)) {
    return { ok: false, error: "来源域名校验未通过" };
  }

  // Extract authenticatorData directly or from CBOR attestationObject
  let authDataBytes = authenticatorData ? fromB64Url(authenticatorData) : null;
  if ((!authDataBytes || authDataBytes.length < 37) && attestationObject) {
    try {
      const { value: attMap } = decodeCborAt(fromB64Url(attestationObject), 0);
      if (attMap instanceof Map && attMap.get("authData") instanceof Uint8Array) {
        authDataBytes = attMap.get("authData");
      }
    } catch {
      return { ok: false, error: "无法解析设备认证数据" };
    }
  }
  if (!authDataBytes || authDataBytes.length < 37) {
    return { ok: false, error: "设备认证数据不完整" };
  }

  const parsedAuth = parseAuthenticatorData(authDataBytes);
  if (!parsedAuth) return { ok: false, error: "设备认证数据格式异常" };

  const expectedRpHash = await sha256Bytes(expectedRpId);
  if (!timingSafeEqualBytes(parsedAuth.rpIdHash, expectedRpHash)) {
    return { ok: false, error: "域名绑定校验失败" };
  }
  if (!parsedAuth.userPresent) {
    return { ok: false, error: "未检测到本人触碰确认" };
  }
  if (!parsedAuth.userVerified) {
    return { ok: false, error: "未通过面容 ID / 生物识别验证" };
  }

  const resolvedCredId = parsedAuth.credentialId || String(credentialId || "").trim();
  if (!resolvedCredId || resolvedCredId.length > 512) {
    return { ok: false, error: "凭证标识无效" };
  }

  // Prefer COSE key extracted from authData; fallback to SPKI from WebAuthn L2 getPublicKey()
  let jwk = parsedAuth.cosePublicKeyJwk;
  if (!jwk && publicKeySpki) {
    try {
      const spkiBytes = fromB64Url(publicKeySpki);
      const cryptoKey = await crypto.subtle.importKey(
        "spki",
        spkiBytes,
        { name: "ECDSA", namedCurve: "P-256" },
        true,
        ["verify"]
      );
      const exported = await crypto.subtle.exportKey("jwk", cryptoKey);
      if (exported.kty === "EC" && exported.crv === "P-256" && exported.x && exported.y) {
        jwk = { kty: "EC", crv: "P-256", x: exported.x, y: exported.y };
      }
    } catch {
      jwk = null;
    }
  }

  if (!jwk) {
    return { ok: false, error: "仅支持 ES256 (P-256) 硬件生物识别密钥" };
  }

  // Validate that the JWK imports cleanly into Web Crypto
  try {
    await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
  } catch {
    return { ok: false, error: "公钥校验无效" };
  }

  return {
    ok: true,
    credentialId: resolvedCredId,
    publicKeyJwk: jwk,
    signCount: parsedAuth.signCount
  };
}

/**
 * Verify a WebAuthn authentication assertion against a stored P-256 JWK.
 */
export async function verifyAuthenticationResponse({
  clientDataJSON,
  authenticatorData,
  signature,
  publicKeyJwk,
  storedSignCount,
  expectedChallenge,
  expectedOrigins,
  expectedRpId
}) {
  if (!clientDataJSON || !authenticatorData || !signature || !publicKeyJwk) {
    return { ok: false, error: "缺少面容验证参数" };
  }

  const clientDataBytes = fromB64Url(clientDataJSON);
  let clientData;
  try {
    clientData = JSON.parse(textDecoder.decode(clientDataBytes));
  } catch {
    return { ok: false, error: "客户端验证数据格式无效" };
  }

  if (clientData.type !== "webauthn.get") {
    return { ok: false, error: "验证类型不匹配" };
  }
  if (clientData.crossOrigin === true) {
    return { ok: false, error: "不允许跨源调用面容验证" };
  }
  if (
    typeof clientData.challenge !== "string" ||
    !timingSafeEqualBytes(textEncoder.encode(clientData.challenge), textEncoder.encode(String(expectedChallenge || "")))
  ) {
    return { ok: false, error: "验证挑战已过期，请再点一次面容解锁" };
  }
  if (!expectedOrigins.includes(clientData.origin)) {
    return { ok: false, error: "来源域名校验未通过" };
  }

  const authDataBytes = fromB64Url(authenticatorData);
  const parsedAuth = parseAuthenticatorData(authDataBytes);
  if (!parsedAuth) return { ok: false, error: "设备认证数据无效" };

  const expectedRpHash = await sha256Bytes(expectedRpId);
  if (!timingSafeEqualBytes(parsedAuth.rpIdHash, expectedRpHash)) {
    return { ok: false, error: "域名绑定校验失败" };
  }
  if (!parsedAuth.userPresent || !parsedAuth.userVerified) {
    return { ok: false, error: "未完成本人面容/指纹校验" };
  }

  // Note: iCloud Keychain synced Passkeys legitimately emit signCount === 0 on every assertion.
  // Only skip monotonicity enforcement when both stored and reported counters are 0.
  const prevCount = Number(storedSignCount || 0);
  if (prevCount > 0 && parsedAuth.signCount <= prevCount) {
    return { ok: false, error: "检测到异常密钥计数器，已拒绝本次登录" };
  }

  const rawSig = derToP1363(fromB64Url(signature), 32);
  if (!rawSig) {
    return { ok: false, error: "签名格式异常" };
  }

  const clientDataHash = await sha256Bytes(clientDataBytes);
  const signedPayload = new Uint8Array(authDataBytes.length + clientDataHash.length);
  signedPayload.set(authDataBytes, 0);
  signedPayload.set(clientDataHash, authDataBytes.length);

  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      typeof publicKeyJwk === "string" ? JSON.parse(publicKeyJwk) : publicKeyJwk,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    const verified = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      rawSig,
      signedPayload
    );
    if (!verified) {
      return { ok: false, error: "面容密钥验签失败" };
    }
  } catch {
    return { ok: false, error: "面容密钥校验出错" };
  }

  return {
    ok: true,
    newSignCount: parsedAuth.signCount
  };
}
