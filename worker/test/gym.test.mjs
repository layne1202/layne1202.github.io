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

test("Kinetic Room (/gym/) — 1-RTT Boot, Dual-Role Privacy Isolation, Physique Timeline, Cheers & Cottage Sync", async (t) => {
  const ctx = await startLocalServer({
    port: 0,
    dbPath: ":memory:",
    username: "layne",
    password: "SuperSecureTestPassword#2026"
  });
  t.after(async () => {
    await ctx.close();
  });

  const api = (pathname, opts = {}) => fetch(`${ctx.baseUrl}${pathname}`, opts);

  // 1. 1-RTT Unauthenticated /gym/bootstrap returns 401 with gate discovery flags
  const unauthRes = await api("/api/journal/withnana/gym/bootstrap");
  assert.equal(unauthRes.status, 401);
  const unauthData = await unauthRes.json();
  assert.equal(unauthData.authenticated, false);
  assert.equal(unauthData.sessionDays, 15);
  assert.equal(unauthData.siteTitle, "栖光运动间 · Kinetic Room");

  // 2. Owner signs in -> zero-relogin access to /gym/bootstrap & configures Nana's partner passphrase
  const ownerLogin = await api("/api/journal/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "layne", password: "SuperSecureTestPassword#2026", remember: true })
  });
  assert.equal(ownerLogin.status, 200);
  const himCookie = extractCookie(ownerLogin.headers.get("set-cookie"));

  const setPass = await api("/api/journal/withnana/partner-access", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({ passphrase: "NanaGymPass2026!" })
  });
  assert.equal(setPass.status, 200);

  const herLogin = await api("/api/journal/withnana/auth/partner-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ passphrase: "NanaGymPass2026!" })
  });
  assert.equal(herLogin.status, 200);
  const herCookie = extractCookie(herLogin.headers.get("set-cookie"));

  // Strict Study Isolation invariant: Nana's cookie works on /gym/bootstrap, NEVER on Study /bootstrap
  const herStudy = await api("/api/journal/bootstrap", { headers: { Cookie: herCookie } });
  assert.equal(herStudy.status, 401);
  const herGymBoot = await api("/api/journal/withnana/gym/bootstrap", { headers: { Cookie: herCookie } });
  assert.equal(herGymBoot.status, 200);
  const herGymData = await herGymBoot.json();
  assert.equal(herGymData.viewer.role, "her");
  assert.equal(herGymData.goals.him.weeklyWorkouts, 4);
  assert.equal(herGymData.goals.her.weeklyWorkouts, 3);

  // 3. Workout Check-In CRUD, Ownership Guard, Partner Cheer & Live Cottage gymSummary sync
  const wkCreate = await api("/api/journal/withnana/gym/workouts", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({
      type: "run",
      durationMin: 45,
      distanceKm: 7.5,
      intensity: "moderate",
      title: "江湾操场夜跑",
      note: "配速稳步提升"
    })
  });
  assert.equal(wkCreate.status, 201);
  const { workout } = await wkCreate.json();
  assert.equal(workout.ownerRole, "him");
  assert.equal(workout.distanceKm, 7.5);
  assert.ok(workout.calories > 300);

  // Nana cannot edit or delete ZhenGuo's workout
  const herEdit = await api(`/api/journal/withnana/gym/workouts/${encodeURIComponent(workout.id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ durationMin: 99 })
  });
  assert.equal(herEdit.status, 403);
  const herDel = await api(`/api/journal/withnana/gym/workouts/${encodeURIComponent(workout.id)}`, {
    method: "DELETE",
    headers: { Cookie: herCookie }
  });
  assert.equal(herDel.status, 403);

  // Nana cheers ZhenGuo's workout
  const herCheer = await api(`/api/journal/withnana/gym/workouts/${encodeURIComponent(workout.id)}/cheer`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ cheerNote: "今天跑得超棒！" })
  });
  assert.equal(herCheer.status, 200);
  const cheeredData = await herCheer.json();
  assert.equal(cheeredData.workout.cheeredByPartner, true);
  assert.equal(cheeredData.workout.cheerNote, "今天跑得超棒！");

  // Cottage /withnana/bootstrap includes live gymSummary with 0 extra RTTs!
  const cottageBoot = await (await api("/api/journal/withnana/bootstrap", { headers: { Cookie: herCookie } })).json();
  assert.ok(cottageBoot.gymSummary);
  assert.equal(cottageBoot.gymSummary.him.weekWorkouts, 1);
  assert.equal(cottageBoot.gymSummary.coupleWeekMinutes, 45);

  // 4. Physique Progress Photos: Stored XSS SVG Rejection + Strict Private Isolation + Auto-Metrics Sync
  const badSvg = await api("/api/journal/withnana/gym/photos", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({
      imageData: "data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+",
      pose: "front"
    })
  });
  assert.equal(badSvg.status, 400);

  // Upload 1 PRIVATE photo and 1 SHARED photo by ZhenGuo
  const privUpload = await api("/api/journal/withnana/gym/photos", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({
      imageData: SAMPLE_TINY_WEBP,
      thumbData: SAMPLE_TINY_WEBP,
      takenDate: "2026-11-01",
      pose: "front",
      visibility: "private",
      weightKg: 74.2,
      waistCm: 82.0,
      note: "Day 1 初始基准"
    })
  });
  assert.equal(privUpload.status, 201);
  const privBody = await privUpload.json();
  assert.equal("imageData" in privBody.photo, false); // NEVER echoes full imageData!
  assert.equal(privBody.photo.visibility, "private");
  assert.equal(privBody.metric.weightKg, 74.2);

  const sharedUpload = await api("/api/journal/withnana/gym/photos", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({
      imageData: SAMPLE_TINY_WEBP,
      thumbData: SAMPLE_TINY_WEBP,
      takenDate: "2026-12-06",
      pose: "front",
      visibility: "shared",
      weightKg: 71.5,
      waistCm: 78.5,
      note: "第 36 天成果"
    })
  });
  assert.equal(sharedUpload.status, 201);
  const sharedPhotoId = (await sharedUpload.json()).photo.id;
  const privPhotoId = privBody.photo.id;

  // STRICT PRIVACY CHECK: Nana sees ONLY shared photo in /gym/bootstrap & gets 403 on private photo GET/cheer!
  const herBoot2 = await (await api("/api/journal/withnana/gym/bootstrap", { headers: { Cookie: herCookie } })).json();
  assert.equal(herBoot2.photos.length, 1);
  assert.equal(herBoot2.photos[0].id, sharedPhotoId);

  const herPrivGet = await api(`/api/journal/withnana/gym/photos/${encodeURIComponent(privPhotoId)}`, {
    headers: { Cookie: herCookie }
  });
  assert.equal(herPrivGet.status, 403);

  const herPrivCheer = await api(`/api/journal/withnana/gym/photos/${encodeURIComponent(privPhotoId)}/cheer`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({})
  });
  assert.equal(herPrivCheer.status, 403);

  // Shared photo GET returns 200 + private Cache-Control + full imageData
  const herSharedGet = await api(`/api/journal/withnana/gym/photos/${encodeURIComponent(sharedPhotoId)}`, {
    headers: { Cookie: herCookie }
  });
  assert.equal(herSharedGet.status, 200);
  assert.match(herSharedGet.headers.get("cache-control") || "", /private,\s*max-age=86400/);
  assert.equal((await herSharedGet.json()).photo.imageData, SAMPLE_TINY_WEBP);

  // ZhenGuo flips private photo to shared -> Nana can now view it
  const flipVis = await api(`/api/journal/withnana/gym/photos/${encodeURIComponent(privPhotoId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({ visibility: "shared" })
  });
  assert.equal(flipVis.status, 200);
  const herNowAllowed = await api(`/api/journal/withnana/gym/photos/${encodeURIComponent(privPhotoId)}`, {
    headers: { Cookie: herCookie }
  });
  assert.equal(herNowAllowed.status, 200);

  // 5. Goals, Cheers & Privacy-Safe Export
  const updGoals = await api("/api/journal/withnana/gym/goals", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ weeklyWorkouts: 5, weeklyMinutes: 210, targetWeightKg: 52.0 })
  });
  assert.equal(updGoals.status, 200);
  const gData = await updGoals.json();
  assert.equal(gData.goal.weeklyWorkouts, 5);
  assert.equal(gData.goal.targetWeightKg, 52.0);

  const sendCheer = await api("/api/journal/withnana/gym/cheers", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ kind: "nudge", emoji: "⚡", message: "今晚一起去出汗呀！" })
  });
  assert.equal(sendCheer.status, 201);

  const herExport = await (await api("/api/journal/withnana/gym/export", { headers: { Cookie: herCookie } })).json();
  assert.equal(herExport.ownerRole, "her");
  assert.equal(herExport.photos.length, 0); // Only viewer's own records!
  assert.equal(herExport.goal.weeklyWorkouts, 5);
});
