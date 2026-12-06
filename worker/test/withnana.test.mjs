import test from "node:test";
import assert from "node:assert/strict";
import { startLocalServer } from "../dev-server.mjs";
import worker from "../src/index.js";

const SAMPLE_TINY_WEBP =
  "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";

function extractCookie(setCookieHeader) {
  if (!setCookieHeader) return "";
  const raw = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  return raw.split(";")[0];
}

test("With Nana (/withnana/) — Dual-Role Isolation, Reunions, Gallery 3D Notes, Letters, Blind Q&A & Wishes", async (t) => {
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

  // 1. Unauthenticated barrier
  const unauthBoot = await api("/api/journal/withnana/bootstrap");
  assert.equal(unauthBoot.status, 401);

  // 2. Owner signs into main SSO -> seamlessly gets role = "him", isOwner = true on /withnana/*
  const loginRes = await api("/api/journal/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "layne", password: "SuperSecureTestPassword#2026", remember: true })
  });
  assert.equal(loginRes.status, 200);
  const ownerCookie = extractCookie(loginRes.headers.get("set-cookie"));

  const ownerBootRes = await api("/api/journal/withnana/bootstrap", {
    headers: { Cookie: ownerCookie }
  });
  assert.equal(ownerBootRes.status, 200);
  const ownerBoot = await ownerBootRes.json();
  assert.equal(ownerBoot.viewer.role, "him");
  assert.equal(ownerBoot.viewer.isOwner, true);
  assert.equal(ownerBoot.profile.him.city, "上海");
  assert.equal(ownerBoot.profile.her.city, "太原");
  assert.ok(ownerBoot.profile.distanceKm >= 1050 && ownerBoot.profile.distanceKm <= 1130);
  assert.ok(ownerBoot.wishes.length >= 8);
  assert.ok(ownerBoot.prompts.length >= 3);

  // 3. Owner sets Nana's couple passphrase AND generates revocable invite token
  const setPassRes = await api("/api/journal/withnana/partner-access", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ passphrase: "NanaLove2026!", generateInvite: true })
  });
  assert.equal(setPassRes.status, 200);
  const setPassData = await setPassRes.json();
  assert.equal(setPassData.profile.hasPartnerPassphrase, true);
  assert.ok(typeof setPassData.inviteToken === "string" && setPassData.inviteToken.length >= 20);

  // 4. Nana logs in with couple passphrase -> receives Path-scoped `withnana_session` cookie
  const nanaLoginRes = await api("/api/journal/withnana/auth/partner-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ passphrase: "NanaLove2026!" })
  });
  assert.equal(nanaLoginRes.status, 200);
  const rawSetCookie = nanaLoginRes.headers.get("set-cookie") || "";
  assert.match(rawSetCookie, /withnana_session=/);
  assert.match(rawSetCookie, /Path=\/api\/journal\/withnana/i);
  assert.match(rawSetCookie, /HttpOnly/i);
  const nanaCookie = extractCookie(rawSetCookie);

  // 5. STRICT ISOLATION CHECK: Nana's cookie MUST get 401 on journal, diaries, resume, analytics, and 403 on partner-access!
  for (const forbiddenPath of [
    "/api/journal/bootstrap",
    "/api/journal/diaries",
    "/api/journal/resume-workspace",
    "/api/journal/analytics/overview"
  ]) {
    const blocked = await api(forbiddenPath, { headers: { Cookie: nanaCookie } });
    assert.equal(blocked.status, 401, `Nana cookie must be rejected on ${forbiddenPath}`);
  }
  const forbiddenAdmin = await api("/api/journal/withnana/partner-access", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ passphrase: "HackAttempt" })
  });
  assert.equal(forbiddenAdmin.status, 403);

  // 6. Invite token exchange works for Nana too
  const invRes = await api("/api/journal/withnana/auth/invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: setPassData.inviteToken })
  });
  assert.equal(invRes.status, 200);
  assert.equal((await invRes.json()).role, "her");

  // 7. Create a Reunion (Shanghai -> Taiyuan) + upload a Photo linked to both Reunion & a starter Wish
  const reuRes = await api("/api/journal/withnana/reunions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({
      title: "十月太原重逢 · 刀削面与迎泽晚风",
      status: "completed",
      startDate: "2026-10-01",
      endDate: "2026-10-05",
      city: "太原",
      cityLat: 37.8706,
      cityLon: 112.5489,
      fromCity: "上海",
      toCity: "太原",
      traveler: "him",
      transport: "train",
      ticketNo: "G1952",
      distanceKm: 1089,
      noteHim: "出站一眼看到你在等我，风里都是甜的。"
    })
  });
  assert.equal(reuRes.status, 201);
  const reuId = (await reuRes.json()).reunion.id;

  const targetWishId = ownerBoot.wishes[0].id;
  const photoRes = await api("/api/journal/withnana/photos", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({
      reunionId: reuId,
      wishId: targetWishId,
      thumbData: SAMPLE_TINY_WEBP,
      imageData: SAMPLE_TINY_WEBP,
      width: 800,
      height: 600,
      dominantColor: "#D9925B",
      takenDate: "2026-10-02",
      city: "太原",
      cityLat: 37.8706,
      cityLon: 112.5489,
      title: "第一碗太原刀削面",
      caption: "刚出站就直奔面馆",
      tags: ["好吃的店", "太原"],
      frameStyle: "polaroid",
      filterStyle: "kodak",
      backNote: "你抢着帮我加醋的样子太可爱了"
    })
  });
  assert.equal(photoRes.status, 201);
  const photoId = (await photoRes.json()).photo.id;

  // Nana flips the photo and writes HER back-note!
  const nanaNoteRes = await api(`/api/journal/withnana/photos/${photoId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ backNoteHer: "其实那天提前半小时就在出站口紧张地等你啦！" })
  });
  assert.equal(nanaNoteRes.status, 200);
  const updatedPhoto = (await nanaNoteRes.json()).photo;
  assert.equal(updatedPhoto.backNoteHim, "你抢着帮我加醋的样子太可爱了");
  assert.equal(updatedPhoto.backNoteHer, "其实那天提前半小时就在出站口紧张地等你啦！");

  // Verify Reunion auto-got coverPhotoId & Wish auto-completed with photoId!
  const checkBoot = await (await api("/api/journal/withnana/bootstrap", { headers: { Cookie: nanaCookie } })).json();
  assert.equal(checkBoot.viewer.role, "her");
  assert.equal(checkBoot.reunions.find((r) => r.id === reuId).coverPhotoId, photoId);
  const linkedWish = checkBoot.wishes.find((w) => w.id === targetWishId);
  assert.equal(linkedWish.status, "done");
  assert.equal(linkedWish.photoId, photoId);

  // 8. Blind Q&A Mutual-Reveal Gate: Him answers first -> Nana CANNOT see his answer until she submits hers!
  const promptId = ownerBoot.prompts[0].id;
  await api(`/api/journal/withnana/prompts/${promptId}/answer`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ answer: "记得你笑起来眼角弯弯的。" })
  });
  const beforeNanaBoot = await (await api("/api/journal/withnana/bootstrap", { headers: { Cookie: nanaCookie } })).json();
  const maskedPrompt = beforeNanaBoot.prompts.find((p) => p.id === promptId);
  assert.equal(maskedPrompt.himAnswered, true);
  assert.equal(maskedPrompt.herAnswered, false);
  assert.equal(maskedPrompt.bothAnswered, false);
  assert.equal(maskedPrompt.answerHim, ""); // Strictly hidden until Nana answers!

  const revealRes = await api(`/api/journal/withnana/prompts/${promptId}/answer`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ answer: "记得你帮我拎箱子时手心很暖。" })
  });
  assert.equal(revealRes.status, 200);
  const revealed = (await revealRes.json()).prompt;
  assert.equal(revealed.bothAnswered, true);
  assert.equal(revealed.answerHim, "记得你笑起来眼角弯弯的。");
  assert.equal(revealed.answerHer, "记得你帮我拎箱子时手心很暖。");

  // 9. Sealed Future Time Capsule Letter masks body for recipient until unlock_date
  const capRes = await api("/api/journal/withnana/letters", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({
      kind: "capsule",
      title: "给三年后不再异地的我们",
      body: "秘密情书正文，三年后见！",
      unlockDate: "2099-12-31",
      waxColor: "champagne"
    })
  });
  assert.equal(capRes.status, 201);
  const capId = (await capRes.json()).letter.id;

  const nanaCapBoot = await (await api("/api/journal/withnana/bootstrap", { headers: { Cookie: nanaCookie } })).json();
  const lockedCap = nanaCapBoot.letters.find((l) => l.id === capId);
  assert.equal(lockedCap.isLocked, true);
  assert.equal(lockedCap.body, "");
  const earlyOpen = await api(`/api/journal/withnana/letters/${capId}/open`, {
    method: "POST",
    headers: { Cookie: nanaCookie }
  });
  assert.equal(earlyOpen.status, 403);

  // 10. Twin-city weather (test mode deterministic) works for Nana too!
  const twReq = new Request("https://zhenguowang.dpdns.org/api/journal/withnana/twin-weather", {
    headers: { Cookie: nanaCookie }
  });
  const twRes = await worker.fetch(twReq, { ...ctx.env, RUNTIME_MODE: "test" });
  assert.equal(twRes.status, 200);
  const twData = await twRes.json();
  assert.equal(twData.him.city, "上海");
  assert.equal(twData.her.city, "太原");

  // 11. Revoking all partner tokens immediately invalidates Nana's previous session cookie!
  await api("/api/journal/withnana/partner-access", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ revokeAll: true })
  });
  const revokedCheck = await api("/api/journal/withnana/bootstrap", { headers: { Cookie: nanaCookie } });
  assert.equal(revokedCheck.status, 401);
});
