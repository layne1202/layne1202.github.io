import test from "node:test";
import assert from "node:assert/strict";
import { startLocalServer } from "../dev-server.mjs";

const SAMPLE_TINY_WEBP =
  "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";

function extractCookie(setCookieHeader) {
  if (!setCookieHeader) return "";
  const raw = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  return raw.split(";")[0];
}

function createMockGoogleDrive() {
  let seq = 1;
  const folders = new Map();
  const files = new Map(); // id -> { name, mimeType, parents, bytes, trashed }

  const mockFetch = async (url, init = {}) => {
    const u = new URL(url);
    const method = (init.method || "GET").toUpperCase();

    // OAuth token exchange
    if (u.hostname === "oauth2.googleapis.com" && u.pathname === "/token") {
      return new Response(
        JSON.stringify({
          access_token: "mock-access-token",
          refresh_token: "mock-refresh-token",
          expires_in: 3600,
          scope: "openid email profile https://www.googleapis.com/auth/drive.file"
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (u.hostname === "www.googleapis.com" && u.pathname === "/oauth2/v3/userinfo") {
      return new Response(
        JSON.stringify({ sub: "sub_layne", email: "layne12021@gmail.com", name: "王振国" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    // Drive file list / folder lookup
    if (u.hostname === "www.googleapis.com" && u.pathname === "/drive/v3/files" && method === "GET") {
      return new Response(JSON.stringify({ files: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    // Drive folder create
    if (u.hostname === "www.googleapis.com" && u.pathname === "/drive/v3/files" && method === "POST") {
      const body = JSON.parse(String(init.body || "{}"));
      const id = `gd_folder_${seq++}`;
      folders.set(id, { id, name: body.name, parents: body.parents || [] });
      return new Response(JSON.stringify({ id, name: body.name }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Drive multipart upload (create or patch)
    if (u.hostname === "www.googleapis.com" && u.pathname.startsWith("/upload/drive/v3/files")) {
      const patchMatch = u.pathname.match(/\/upload\/drive\/v3\/files\/([^/]+)$/);
      const existingId = patchMatch ? decodeURIComponent(patchMatch[1]) : null;
      const rawBytes = init.body instanceof Uint8Array ? init.body : new Uint8Array(init.body);
      const text = new TextDecoder().decode(rawBytes);
      const parts = text.split("\r\n\r\n");
      const metaRaw = (parts[1] || "").split("\r\n--")[0];
      const meta = JSON.parse(metaRaw);
      // Extract raw binary segment after second header block
      const sep1 = rawBytes.indexOf(13);
      const ctHeader = String(init.headers?.["Content-Type"] || "");
      const bMatch = ctHeader.match(/boundary=([^\s;]+)/);
      const boundary = bMatch ? bMatch[1] : "";
      const marker = new TextEncoder().encode(`\r\n--${boundary}--`);
      const firstHeaderEnd = text.indexOf("\r\n\r\n") + 4;
      const secondPartStart = text.indexOf(`--${boundary}`, firstHeaderEnd);
      const secondHeaderEnd = text.indexOf("\r\n\r\n", secondPartStart) + 4;
      const binStart = new TextEncoder().encode(text.slice(0, secondHeaderEnd)).length;
      const binEnd = rawBytes.length - marker.length;
      const payloadBytes = rawBytes.slice(binStart, Math.max(binStart, binEnd));

      const id = existingId || `gd_file_${seq++}`;
      files.set(id, {
        id,
        name: meta.name,
        mimeType: meta.mimeType,
        parents: meta.parents || files.get(id)?.parents || [],
        bytes: payloadBytes,
        trashed: false
      });
      return new Response(
        JSON.stringify({ id, name: meta.name, modifiedTime: new Date().toISOString() }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    // Drive trash or media download
    const fileMatch = u.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
    if (u.hostname === "www.googleapis.com" && fileMatch) {
      const id = decodeURIComponent(fileMatch[1]);
      const rec = files.get(id);
      if (method === "PATCH") {
        const body = JSON.parse(String(init.body || "{}"));
        if (rec && body.trashed) rec.trashed = true;
        return new Response(JSON.stringify({ id, trashed: true }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (method === "GET" && u.searchParams.get("alt") === "media") {
        if (!rec || rec.trashed) return new Response("not found", { status: 404 });
        return new Response(rec.bytes, { status: 200, headers: { "Content-Type": rec.mimeType || "application/octet-stream" } });
      }
    }

    return new Response(JSON.stringify({ error: "unhandled mock url", url }), { status: 404 });
  };

  return { mockFetch, folders, files };
}

test("Unified Google Drive Vault (Cottage + Gym, Owner + Partner) & Binary Immutable Photo Acceleration", async (t) => {
  const drive = createMockGoogleDrive();
  const ctx = await startLocalServer({
    port: 0,
    dbPath: ":memory:",
    username: "layne",
    password: "SuperSecureTestPassword#2026",
    googleClientId: "mock-client-id-123456.apps.googleusercontent.com",
    googleClientSecret: "mock-client-secret-123456",
    googleFetch: drive.mockFetch
  });
  t.after(async () => {
    await ctx.close();
  });

  const api = (pathname, opts = {}) => fetch(`${ctx.baseUrl}${pathname}`, opts);

  // 1. Owner logs in & binds Google Drive (layne12021@gmail.com) via OAuth callback
  const loginRes = await api("/api/journal/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "layne", password: "SuperSecureTestPassword#2026", remember: true })
  });
  assert.equal(loginRes.status, 200);
  const ownerCookie = extractCookie(loginRes.headers.get("set-cookie"));

  const startRes = await api("/api/journal/google/auth-start?intent=bind", {
    headers: { Cookie: ownerCookie },
    redirect: "manual"
  });
  assert.equal(startRes.status, 302);
  const stateParam = new URL(startRes.headers.get("location")).searchParams.get("state");
  const nonceCookie = extractCookie(startRes.headers.get("set-cookie"));

  const cbRes = await api(`/api/journal/google/callback?code=mock_code&state=${encodeURIComponent(stateParam)}`, {
    headers: { Cookie: `${ownerCookie}; ${nonceCookie}` }
  });
  assert.equal(cbRes.status, 200);

  // 2. Owner enables partner passphrase & partner (Nana) logs in with isolated partner cookie
  await api("/api/journal/withnana/partner-access", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ passphrase: "NanaDriveTest#2026" })
  });
  const herLogin = await api("/api/journal/withnana/auth/partner-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ passphrase: "NanaDriveTest#2026" })
  });
  assert.equal(herLogin.status, 200);
  const herCookie = extractCookie(herLogin.headers.get("set-cookie"));

  // 3. Partner (Nana) uploads a Cottage photo -> auto-mirrors to OWNER'S Google Drive!
  const herWnPhotoRes = await api("/api/journal/withnana/photos", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({
      thumbData: SAMPLE_TINY_WEBP,
      imageData: SAMPLE_TINY_WEBP,
      city: "太原",
      title: "夕阳晚餐",
      caption: "和你视频的晚风",
      takenDate: "2026-12-07"
    })
  });
  assert.equal(herWnPhotoRes.status, 201);
  const herWnPhoto = (await herWnPhotoRes.json()).photo;

  // 4. Partner (Nana) uploads a PRIVATE gym physique photo & a chat photo -> both auto-mirror to OWNER'S Google Drive!
  const herGymPhotoRes = await api("/api/journal/withnana/gym/photos", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({
      thumbData: SAMPLE_TINY_WEBP,
      imageData: SAMPLE_TINY_WEBP,
      pose: "front",
      visibility: "private",
      takenDate: "2026-12-07",
      note: "训练后打卡"
    })
  });
  assert.equal(herGymPhotoRes.status, 201);
  const herGymPhoto = (await herGymPhotoRes.json()).photo;

  const herChatRes = await api("/api/journal/withnana/gym/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({
      msgType: "photo",
      payload: { imageData: SAMPLE_TINY_WEBP, caption: "球馆打卡！" }
    })
  });
  assert.equal(herChatRes.status, 201);

  // Give non-blocking background mirror tasks a brief moment to settle
  await new Promise((r) => setTimeout(r, 150));

  // Verify genuine binary files & Markdown archives landed in Owner's Google Drive!
  const driveNames = [...drive.files.values()].map((f) => f.name);
  assert.ok(driveNames.some((n) => n.includes("夕阳晚餐") && n.endsWith(".webp")), `Expected Cottage photo in Drive, got: ${driveNames.join(", ")}`);
  assert.ok(driveNames.some((n) => n.includes("娜娜-front-private") && n.endsWith(".webp")), `Expected Gym physique photo in Drive, got: ${driveNames.join(", ")}`);
  assert.ok(driveNames.some((n) => n.includes("娜娜-photo-") && n.endsWith(".webp")), `Expected Gym chat photo in Drive, got: ${driveNames.join(", ")}`);
  assert.ok(driveNames.includes("photos-index.json"), "Expected photos-index.json in Drive");
  assert.ok(driveNames.includes("companion-chat.md"), "Expected companion-chat.md in Drive");

  // 5. Verify Lean /bootstrap returns ultra-compact binary /thumb URLs & immutable caching + 304 ETag!
  const bootRes = await api("/api/journal/withnana/bootstrap", { headers: { Cookie: ownerCookie } });
  assert.equal(bootRes.status, 200);
  const bootData = await bootRes.json();
  const bootPhoto = bootData.photos.find((p) => p.id === herWnPhoto.id);
  assert.ok(bootPhoto.thumbData.startsWith(`/api/journal/withnana/photos/${herWnPhoto.id}/thumb?v=`), `Expected binary thumb URL, got: ${bootPhoto.thumbData}`);

  const thumbRes = await api(bootPhoto.thumbData, { headers: { Cookie: ownerCookie } });
  assert.equal(thumbRes.status, 200);
  assert.equal(thumbRes.headers.get("content-type"), "image/webp");
  assert.ok((thumbRes.headers.get("cache-control") || "").includes("immutable"));
  const etag = thumbRes.headers.get("etag");
  assert.ok(etag);
  const thumb304 = await api(bootPhoto.thumbData, { headers: { Cookie: ownerCookie, "If-None-Match": etag } });
  assert.equal(thumb304.status, 304);

  // 6. Verify strict privacy guard on Gym binary /thumb endpoint (owner CANNOT read partner's private gym photo!)
  const ownerDeniedThumb = await api(`/api/journal/withnana/gym/photos/${herGymPhoto.id}/thumb`, {
    headers: { Cookie: ownerCookie }
  });
  assert.equal(ownerDeniedThumb.status, 403);
  const herAllowedThumb = await api(`/api/journal/withnana/gym/photos/${herGymPhoto.id}/thumb`, {
    headers: { Cookie: herCookie }
  });
  assert.equal(herAllowedThumb.status, 200);
  assert.equal(herAllowedThumb.headers.get("content-type"), "image/webp");

  // 7. Verify transparent Google Drive read-through when D1 image_data is offloaded!
  await ctx.env.DB.prepare("UPDATE wn_photos SET image_data = '__gdrive__' WHERE id = ?").bind(herWnPhoto.id).run();
  const driveReadRes = await api(`/api/journal/withnana/photos/${herWnPhoto.id}`, { headers: { Cookie: ownerCookie } });
  assert.equal(driveReadRes.status, 200);
  const driveReadJson = await driveReadRes.json();
  assert.ok(driveReadJson.photo.imageData.startsWith("data:image/webp;base64,"), "Expected transparent Drive read-through data URL");

  // 8. Verify incremental batch sync endpoint (/api/journal/google/drive/sync-couple)
  const syncRes = await api("/api/journal/google/drive/sync-couple?limit=15", {
    method: "POST",
    headers: { Cookie: ownerCookie }
  });
  assert.equal(syncRes.status, 200);
  const syncData = await syncRes.json();
  assert.equal(syncData.ok, true);
  assert.equal(syncData.account, "layne12021@gmail.com");
  assert.equal(syncData.done, true);
  assert.equal(syncData.syncedArchives, true);

  // 9. Verify Cottage Vinyl Turntable Cloud MP3 API (upload -> list -> stream -> delete)
  const fakeMp3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xfb, 0x90, 0x64]);
  const upMusicRes = await api(`/api/journal/withnana/music/upload?fileName=${encodeURIComponent("坂本龙一 - Aqua.mp3")}`, {
    method: "POST",
    headers: { Cookie: ownerCookie, "Content-Type": "audio/mpeg" },
    body: fakeMp3
  });
  assert.equal(upMusicRes.status, 200);
  const upMusic = await upMusicRes.json();
  assert.equal(upMusic.ok, true);
  assert.equal(upMusic.track.artist, "坂本龙一");
  assert.equal(upMusic.track.title, "Aqua");
  assert.ok(upMusic.track.streamUrl.includes("/stream"));

  const listMusicRes = await api("/api/journal/withnana/music", { headers: { Cookie: herCookie } });
  assert.equal(listMusicRes.status, 200);
  const listMusic = await listMusicRes.json();
  assert.equal(listMusic.ok, true);
  assert.ok(listMusic.tracks.some((tr) => tr.id === upMusic.track.id));

  const streamRes = await api(upMusic.track.streamUrl, { headers: { Cookie: herCookie } });
  assert.equal(streamRes.status, 200);
  assert.equal(streamRes.headers.get("accept-ranges"), "bytes");
  const streamedBytes = new Uint8Array(await streamRes.arrayBuffer());
  assert.equal(streamedBytes.byteLength, fakeMp3.byteLength);

  // Strict isolation check: partner MUST NOT be able to stream or delete non-music Drive files via /music/:id!
  const forbiddenStream = await api("/api/journal/withnana/music/study_secret_file_id/stream", { headers: { Cookie: herCookie } });
  assert.equal(forbiddenStream.status, 403, "Non-music Drive file ID must be rejected with 403");
  const forbiddenDel = await api("/api/journal/withnana/music/study_secret_file_id", { method: "DELETE", headers: { Cookie: herCookie } });
  assert.equal(forbiddenDel.status, 403, "Non-music Drive file ID delete must be rejected with 403");

  const delMusicRes = await api(`/api/journal/withnana/music/${encodeURIComponent(upMusic.track.id)}`, {
    method: "DELETE",
    headers: { Cookie: ownerCookie }
  });
  assert.equal(delMusicRes.status, 200);
});
