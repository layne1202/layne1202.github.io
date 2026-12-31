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

  // 1. Unauthenticated barrier (1-RTT boot metadata returned directly on 401!)
  const unauthBoot = await api("/api/journal/withnana/bootstrap");
  assert.equal(unauthBoot.status, 401);
  const unauthMeta = await unauthBoot.json();
  assert.equal(unauthMeta.authenticated, false);
  assert.equal(unauthMeta.sessionDays, 30);
  assert.equal(unauthMeta.siteTitle, "千里暖居 · 栖光");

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
  assert.equal(ownerBoot.profile.siteTitle, "千里暖居 · 栖光");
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
  const photoCreateData = await photoRes.json();
  const photoId = photoCreateData.photo.id;
  // Payload-cap invariant: POST /photos NEVER echoes back full imageData, and returns updatedReunion/updatedWish for O(1) client patch!
  assert.equal(photoCreateData.photo.imageData, "");
  assert.equal(photoCreateData.updatedReunion?.coverPhotoId, photoId);
  assert.equal(photoCreateData.updatedWish?.status, "done");

  // Nana tries to spoof Him's back-note field -> ignored AND MUST NOT award warmth!
  const beforeSpoofWarmth = (await (await api("/api/journal/withnana/pulse", { headers: { Cookie: nanaCookie } })).json()).warmth;
  const spoofNoteRes = await api(`/api/journal/withnana/photos/${photoId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ backNoteHim: "Unauthorized spoofed note" })
  });
  assert.equal(spoofNoteRes.status, 200);
  const spoofData = await spoofNoteRes.json();
  assert.equal(spoofData.photo.backNoteHim, "你抢着帮我加醋的样子太可爱了");
  assert.equal(spoofData.photo.imageData, ""); // PUT /photos/:id NEVER echoes 780 KB full imageData!
  assert.equal(spoofData.home, undefined); // Zero warmth awarded on unauthorized field!
  const afterSpoofWarmth = (await (await api("/api/journal/withnana/pulse", { headers: { Cookie: nanaCookie } })).json()).warmth;
  assert.equal(afterSpoofWarmth, beforeSpoofWarmth);

  // Nana flips the photo and writes HER back-note!
  const nanaNoteRes = await api(`/api/journal/withnana/photos/${photoId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ backNoteHer: "其实那天提前半小时就在出站口紧张地等你啦！" })
  });
  assert.equal(nanaNoteRes.status, 200);
  const nanaNoteData = await nanaNoteRes.json();
  const updatedPhoto = nanaNoteData.photo;
  assert.equal(updatedPhoto.imageData, ""); // Lean response invariant!
  assert.equal(updatedPhoto.backNoteHim, "你抢着帮我加醋的样子太可爱了");
  assert.equal(updatedPhoto.backNoteHer, "其实那天提前半小时就在出站口紧张地等你啦！");
  assert.ok(nanaNoteData.home.warmth > beforeSpoofWarmth);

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

  // 10.5. Cozy Cottage & Twin-Pet Sanctuary (Dual-Care Relay Bonus, Cross-City Visit, Decor, Rituals & Souvenirs)
  const cottageBoot = await (await api("/api/journal/withnana/bootstrap", { headers: { Cookie: nanaCookie } })).json();
  assert.equal(cottageBoot.home.decor.wallpaper, "ivory_french");
  assert.equal(cottageBoot.pets.length, 2);
  assert.equal(cottageBoot.pets.some((p) => p.species === "cat" && p.name === "糯米"), true);
  assert.equal(cottageBoot.pets.some((p) => p.species === "dog" && p.name === "豆包"), true);
  // Taiyuan reunion automatically unlocked Taiyuan city souvenir on mantelpiece!
  assert.equal(cottageBoot.souvenirs.some((s) => s.city === "太原"), true);
  // Cross-module actions (reunion + photo + backnote + blind Q&A + letter) boosted warmth above initial 120
  assert.ok(cottageBoot.home.warmth > 200);

  // Dual-care relay bonus: Him feeds cat first -> no bonus yet; Her pets dog -> triggers Double Warmth Bonus!
  const himCareRes = await api("/api/journal/withnana/pets/pet_cat/interact", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ action: "feed" })
  });
  assert.equal(himCareRes.status, 200);
  const himCareData = await himCareRes.json();
  assert.equal(himCareData.bonusTriggered, false);

  const herCareRes = await api("/api/journal/withnana/pets/pet_dog/interact", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ action: "pet" })
  });
  assert.equal(herCareRes.status, 200);
  const herCareData = await herCareRes.json();
  assert.equal(herCareData.bonusTriggered, true);
  assert.equal(herCareData.home.coCareToday.doubleWarmthActive, true);

  // Customize cat breed, name & unlock accessory
  const customCatRes = await api("/api/journal/withnana/pets/pet_cat", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ name: "糯米团", breed: "ragdoll", accessory: "scarf_rose" })
  });
  assert.equal(customCatRes.status, 200);
  const customCat = (await customCatRes.json()).pet;
  assert.equal(customCat.name, "糯米团");
  assert.equal(customCat.breed, "ragdoll");
  assert.equal(customCat.accessory, "scarf_rose");

  // Cross-city pet visit: Him sends dog from Shanghai to Taiyuan -> Nana receives gift & postcard!
  const sendVisitRes = await api("/api/journal/withnana/pets/pet_dog/visit", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ gift: "刚出炉的上海蝴蝶酥", message: "豆包替我抱抱太原的你！" })
  });
  assert.equal(sendVisitRes.status, 200);
  const sentDog = (await sendVisitRes.json()).pet;
  assert.equal(sentDog.visit.active, true);
  assert.equal(sentDog.visit.toCity, "太原");

  // Sender CANNOT self-receive their own cross-city pet gift (403)!
  const selfRecvRes = await api("/api/journal/withnana/pets/pet_dog/visit/receive", {
    method: "POST",
    headers: { Cookie: ownerCookie }
  });
  assert.equal(selfRecvRes.status, 403);

  const recvVisitRes = await api("/api/journal/withnana/pets/pet_dog/visit/receive", {
    method: "POST",
    headers: { Cookie: nanaCookie }
  });
  assert.equal(recvVisitRes.status, 200);
  const recvData = await recvVisitRes.json();
  assert.equal(recvData.pet.visit.active, false);
  assert.equal(recvData.pet.postcards.length, 1);
  assert.equal(recvData.postcard.gift, "刚出炉的上海蝴蝶酥");

  // Unlock & equip cottage decor, goodnight lamp, focus presence, vinyl & fortune slip
  const decorRes = await api("/api/journal/withnana/home/decor", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ slot: "nest", itemId: "vintage_trunk" })
  });
  assert.equal(decorRes.status, 200);
  const decorData = await decorRes.json();
  assert.equal(decorData.home.decor.nest, "vintage_trunk");
  assert.equal(decorData.newlyUnlocked, true);

  const gnRes = await api("/api/journal/withnana/home/goodnight", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ active: true, note: "太原降温啦，盖好被子早点睡" })
  });
  assert.equal(gnRes.status, 200);
  assert.equal((await gnRes.json()).home.goodnight.active, true);

  const focusRes = await api("/api/journal/withnana/home/focus", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ active: true, label: "修改 FDU-BTR 讨论段", minutes: 30 })
  });
  assert.equal(focusRes.status, 200);
  assert.equal((await focusRes.json()).home.focus.him.active, true);

  const vinylRes = await api("/api/journal/withnana/home/vinyl", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ sound: "purr", trackTitle: "久石让 · Summer" })
  });
  assert.equal(vinylRes.status, 200);
  assert.equal((await vinylRes.json()).home.vinyl.trackTitle, "久石让 · Summer");

  await api("/api/journal/withnana/home/fortune/add", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ text: "下次见面一起去拍大头贴" })
  });
  const drawRes = await api("/api/journal/withnana/home/fortune/draw", {
    method: "POST",
    headers: { Cookie: nanaCookie }
  });
  assert.equal(drawRes.status, 200);
  assert.ok((await drawRes.json()).slip.text.length > 0);

  // Full export includes v2 cottage home & pets
  const exportRes = await api("/api/journal/withnana/export", { headers: { Cookie: ownerCookie } });
  assert.equal(exportRes.status, 200);
  const exported = await exportRes.json();
  assert.equal(exported.schema, "withnana-archive-v2");
  assert.equal(exported.pets.length, 2);

  // 10.6. Cottage 2.0 Rituals: Cloud Clink Cups, Corkboard Sticky Notes, Prefs & Live Pulse
  const himCupRes = await api("/api/journal/withnana/home/cup", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ drink: "桂花乌龙", emoji: "🍵" })
  });
  assert.equal(himCupRes.status, 200);
  assert.equal((await himCupRes.json()).clinked, false);

  const herCupRes = await api("/api/journal/withnana/home/cup", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ drink: "热芋泥奶茶", emoji: "🧋" })
  });
  assert.equal(herCupRes.status, 200);
  const herCupData = await herCupRes.json();
  assert.equal(herCupData.clinked, true);
  assert.equal(herCupData.cottageV2.cups.bothSteaming, true);

  const noteRes = await api("/api/journal/withnana/home/notes", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ text: "周五晚八点连麦看电影！", color: "blush" })
  });
  assert.equal(noteRes.status, 201);
  const noteId = (await noteRes.json()).note.id;

  const prefRes = await api("/api/journal/withnana/home/prefs", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ curtainsOpen: false, windowMode: "her", mixer: { fireplace: 0.6, rain: 0.2, purr: 0.3, piano: 0.4 } })
  });
  assert.equal(prefRes.status, 200);
  const prefData = await prefRes.json();
  assert.equal(prefData.cottageV2.prefs.curtainsOpen, false);
  assert.equal(prefData.cottageV2.prefs.windowMode, "her");

  const pulseRes = await api("/api/journal/withnana/pulse", { headers: { Cookie: nanaCookie } });
  assert.equal(pulseRes.status, 200);
  const pulse = await pulseRes.json();
  assert.equal(pulse.ok, true);
  assert.equal(pulse.cups.bothSteaming, true);
  assert.ok(pulse.notesCount >= 2);

  const delNoteRes = await api(`/api/journal/withnana/home/notes/${noteId}`, {
    method: "DELETE",
    headers: { Cookie: nanaCookie }
  });
  assert.equal(delNoteRes.status, 200);

  // 10.7. Dual-Role 4-Digit Couple Keyhole Token Login (Exact 15-day Path-Scoped Cookie + Strict Isolation)
  const testEnvWithCodes = { ...ctx.env, WITHNANA_HIM_CODE: "1111", WITHNANA_HER_CODE: "2222" };
  const fetchWithCodes = (path, init = {}) => {
    const headers = new Headers(init.headers || {});
    headers.set("Origin", "https://zhenguowang.dpdns.org");
    return worker.fetch(new Request(`https://zhenguowang.dpdns.org${path}`, { ...init, headers }), testEnvWithCodes);
  };

  // Him 4-digit token -> enters as "him" (王振国), Max-Age=2592000 (30 days), Path=/api/journal/withnana
  const himTokenRes = await fetchWithCodes("/api/journal/withnana/auth/token-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: "1111" })
  });
  assert.equal(himTokenRes.status, 200);
  const himSetCookie = himTokenRes.headers.get("set-cookie") || "";
  assert.ok(himSetCookie.includes("withnana_session="));
  assert.ok(himSetCookie.includes("Path=/api/journal/withnana"));
  assert.ok(himSetCookie.includes("Max-Age=2592000")); // Exact 30 days!
  const himTokenData = await himTokenRes.json();
  assert.equal(himTokenData.role, "him");
  assert.equal(himTokenData.displayName, "王振国");
  assert.equal(himTokenData.sessionDays, 30);
  const himTokenCookie = himSetCookie.split(";")[0];

  // Even Him's 4-digit /withnana/ cookie CANNOT bypass /journal/ main password barrier!
  const himToJournalRes = await fetchWithCodes("/api/journal/bootstrap", { headers: { Cookie: himTokenCookie } });
  assert.equal(himToJournalRes.status, 401);

  // Her 4-digit token -> enters as "her" (娜娜), strictly isolated!
  const herTokenRes = await fetchWithCodes("/api/journal/withnana/auth/token-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: "2222" })
  });
  assert.equal(herTokenRes.status, 200);
  const herSetCookie = herTokenRes.headers.get("set-cookie") || "";
  assert.ok(herSetCookie.includes("Max-Age=2592000"));
  const herTokenData = await herTokenRes.json();
  assert.equal(herTokenData.role, "her");
  assert.equal(herTokenData.isOwner, false);
  assert.equal(herTokenData.displayName, "娜娜");

  // 10.8. Flagship Hardening Regressions: Footprints, Daily Check-In, Letter Auth/Edit, Null Island Guard & Date Range
  // A. Real Geographic Footprints (Wishlist -> Lit -> Survives /home/prefs -> Delete)
  const fpWantRes = await api("/api/journal/withnana/footprints", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ action: "upsert", city: "大理", province: "云南省", lat: 25.6065, lon: 100.2676, status: "want", note: "想去洱海骑单车" })
  });
  assert.equal(fpWantRes.status, 200);
  const fpWantData = await fpWantRes.json();
  assert.equal(fpWantData.newlyLit, false);
  assert.equal(fpWantData.cottageV2.footprints.some((f) => f.city === "大理" && f.status === "want"), true);

  const fpLitRes = await api("/api/journal/withnana/footprints", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ action: "upsert", city: "大理", province: "云南省", lat: 25.6065, lon: 100.2676, status: "visited", note: "洱海日落太美了" })
  });
  assert.equal(fpLitRes.status, 200);
  const fpLitData = await fpLitRes.json();
  assert.equal(fpLitData.newlyLit, true);
  assert.ok(fpLitData.home.warmth > 0);

  // B. Daily Twin-City Mood Check-In Streak
  const ckHimRes = await api("/api/journal/withnana/home/checkin", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ mood: "☕", note: "在上海写代码也在想你" })
  });
  assert.equal(ckHimRes.status, 200);
  assert.equal((await ckHimRes.json()).justCompletedBoth, false);

  const ckHerRes = await api("/api/journal/withnana/home/checkin", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ mood: "🌷", note: "太原今天阳光好好" })
  });
  assert.equal(ckHerRes.status, 200);
  const ckHerData = await ckHerRes.json();
  assert.equal(ckHerData.justCompletedBoth, true);
  assert.equal(ckHerData.cottageV2.dailyCheckin.streak, 1);

  // C. PUT /home/prefs MUST preserve footprints & dailyCheckin (P0 data-loss regression!)
  const prefsPreserveRes = await api("/api/journal/withnana/home/prefs", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ curtainsOpen: true, windowMode: "split" })
  });
  assert.equal(prefsPreserveRes.status, 200);
  const prefsPreserve = (await prefsPreserveRes.json()).cottageV2;
  assert.equal(prefsPreserve.footprints.some((f) => f.city === "大理" && f.status === "visited"), true);
  assert.equal(prefsPreserve.dailyCheckin.streak, 1);

  // Cleanup footprint
  const fpDelRes = await api("/api/journal/withnana/footprints", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ action: "delete", city: "大理" })
  });
  assert.equal(fpDelRes.status, 200);
  assert.equal((await fpDelRes.json()).cottageV2.footprints.some((f) => f.city === "大理"), false);

  // D. Letters: Author open does NOT mark isOpened; Recipient open DOES; Edit & Delete Auth Guard
  const ltrRes = await api("/api/journal/withnana/letters", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ kind: "love_note", title: "一封温柔小情书", body: "原文正文", waxColor: "rose" })
  });
  assert.equal(ltrRes.status, 201);
  const ltrId = (await ltrRes.json()).letter.id;

  const authorOpenRes = await api(`/api/journal/withnana/letters/${ltrId}/open`, { method: "POST", headers: { Cookie: ownerCookie } });
  assert.equal((await authorOpenRes.json()).letter.isOpened, false);

  const nanaEditBlocked = await api(`/api/journal/withnana/letters/${ltrId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ title: "篡改标题" })
  });
  assert.equal(nanaEditBlocked.status, 403);

  const nanaDelBlocked = await api(`/api/journal/withnana/letters/${ltrId}`, {
    method: "DELETE",
    headers: { Cookie: nanaCookie }
  });
  assert.equal(nanaDelBlocked.status, 403);

  const authorEditRes = await api(`/api/journal/withnana/letters/${ltrId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ title: "修订后的温柔情书", body: "修订后的正文" })
  });
  assert.equal(authorEditRes.status, 200);
  assert.equal((await authorEditRes.json()).letter.title, "修订后的温柔情书");

  const recipientOpenRes = await api(`/api/journal/withnana/letters/${ltrId}/open`, { method: "POST", headers: { Cookie: nanaCookie } });
  assert.equal((await recipientOpenRes.json()).letter.isOpened, true);

  // E. Null Island (0,0) Coordinate Guard + Reversed Date Range Normalization
  const nullCoordReuRes = await api("/api/journal/withnana/reunions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({
      title: "未知小镇探险",
      status: "planned",
      startDate: "2026-12-20",
      endDate: "2026-12-10",
      city: "神秘小镇",
      cityLat: null,
      cityLon: null
    })
  });
  assert.equal(nullCoordReuRes.status, 201);
  const nullCoordReu = (await nullCoordReuRes.json()).reunion;
  assert.equal(nullCoordReu.cityLat, null);
  assert.equal(nullCoordReu.cityLon, null);
  assert.equal(nullCoordReu.endDate, "2026-12-20");

  // 11. Revoking all partner tokens immediately invalidates Nana's previous session cookie, WITHOUT kicking out Him's 4-digit PIN session!
  await api("/api/journal/withnana/partner-access", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ revokeAll: true })
  });
  const revokedCheck = await api("/api/journal/withnana/bootstrap", { headers: { Cookie: nanaCookie } });
  assert.equal(revokedCheck.status, 401);
  const himStillAlive = await fetchWithCodes("/api/journal/withnana/bootstrap", { headers: { Cookie: himTokenCookie } });
  assert.equal(himStillAlive.status, 200);
});

test("owner tri-space SSO issues journal_session & studySummary strictly for owner, zero leak for partner", async (t) => {
  const ctx = await startLocalServer({
    port: 0,
    dbPath: ":memory:",
    username: "layne",
    password: "SuperSecureTestPassword#2026"
  });
  t.after(async () => {
    await ctx.close();
  });
  const envWithPhones = {
    ...ctx.env,
    WITHNANA_HIM_PHONE: "13800001111",
    WITHNANA_HER_PHONE: "13800002222"
  };
  const call = (path, init = {}) => {
    const headers = new Headers(init.headers || {});
    headers.set("Origin", "https://zhenguowang.dpdns.org");
    return worker.fetch(new Request(`https://zhenguowang.dpdns.org${path}`, { ...init, headers }), envWithPhones);
  };

  // 1. Register & login owner via whitelisted phone + password
  const himReg = await call("/api/journal/withnana/auth/phone-register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "13800001111", password: "OwnerTestPass!2026" })
  });
  assert.equal(himReg.status, 200);
  const himCookies = typeof himReg.headers.getSetCookie === "function"
    ? himReg.headers.getSetCookie()
    : [himReg.headers.get("set-cookie") || ""];
  const himWnCookie = (himCookies.find((c) => c.startsWith("withnana_session=")) || "").split(";")[0];
  const himStudyCookie = (himCookies.find((c) => c.startsWith("journal_session=")) || "").split(";")[0];
  assert.ok(himWnCookie.startsWith("withnana_session="), "owner phone login must issue withnana_session");
  assert.ok(himStudyCookie.startsWith("journal_session="), "owner phone login must issue journal_session for zero-relogin Study SSO");

  // Owner can immediately open Study (/api/journal/bootstrap) without re-authenticating
  const himStudyRes = await call("/api/journal/bootstrap", { headers: { Cookie: himStudyCookie } });
  assert.equal(himStudyRes.status, 200);

  // Owner Cottage bootstrap includes live studySummary
  const himBootRes = await call("/api/journal/withnana/bootstrap", { headers: { Cookie: `${himWnCookie}; ${himStudyCookie}` } });
  assert.equal(himBootRes.status, 200);
  const himBoot = await himBootRes.json();
  assert.equal(himBoot.viewer.isOwner, true);
  assert.ok(himBoot.studySummary && typeof himBoot.studySummary.totalEntries === "number");

  // 2. Register & login partner via whitelisted phone + password -> STRICT ISOLATION!
  const herReg = await call("/api/journal/withnana/auth/phone-register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: "13800002222", password: "PartnerTestPass!2026" })
  });
  assert.equal(herReg.status, 200);
  const herCookies = typeof herReg.headers.getSetCookie === "function"
    ? herReg.headers.getSetCookie()
    : [herReg.headers.get("set-cookie") || ""];
  const herWnCookie = (herCookies.find((c) => c.startsWith("withnana_session=")) || "").split(";")[0];
  const herStudyCookie = herCookies.find((c) => c.startsWith("journal_session="));
  assert.ok(herWnCookie.startsWith("withnana_session="), "partner phone login must issue withnana_session");
  assert.equal(herStudyCookie, undefined, "partner MUST NEVER receive journal_session cookie");

  // Partner Cottage bootstrap MUST NOT return studySummary
  const herBootRes = await call("/api/journal/withnana/bootstrap", { headers: { Cookie: herWnCookie } });
  assert.equal(herBootRes.status, 200);
  const herBoot = await herBootRes.json();
  assert.equal(herBoot.viewer.isOwner, false);
  assert.equal(herBoot.studySummary, null);

  // Partner CANNOT access Study API
  const herStudyBlocked = await call("/api/journal/bootstrap", { headers: { Cookie: herWnCookie } });
  assert.equal(herStudyBlocked.status, 401);

  // 3. Real-time dual-partner table lamp cloud sync: Him sets lamp OFF (level 0) -> Her sees it in /pulse AND /bootstrap!
  const lampSetRes = await call("/api/journal/withnana/home/prefs", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: himWnCookie },
    body: JSON.stringify({ lampState: { cycle: "2026-12-07", level: 0 } })
  });
  assert.equal(lampSetRes.status, 200);
  const lampSetData = await lampSetRes.json();
  assert.equal(lampSetData.cottageV2.prefs.lampState.level, 0);
  assert.equal(lampSetData.cottageV2.prefs.lampState.by, "him");

  const herPulseRes = await call("/api/journal/withnana/pulse", { headers: { Cookie: herWnCookie } });
  assert.equal(herPulseRes.status, 200);
  const herPulse = await herPulseRes.json();
  assert.equal(herPulse.lampState.level, 0);
  assert.equal(herPulse.lampState.by, "him");
  assert.equal(herPulse.lampState.cycle, "2026-12-07");

  const herBoot2Res = await call("/api/journal/withnana/bootstrap", { headers: { Cookie: herWnCookie } });
  assert.equal(herBoot2Res.status, 200);
  const herBoot2 = await herBoot2Res.json();
  assert.equal(herBoot2.cottageV2.prefs.lampState.level, 0);

  // 4. Couple Visit Chronicle: tracks both him & her visits, debounces rapid refreshes, skips ?silent=1, survives PUT /home/prefs!
  assert.equal(herBoot2.cottageV2.visitBook.him.count, 1, "him bootstrap should record exactly 1 visit");
  assert.equal(herBoot2.cottageV2.visitBook.her.count, 1, "rapid repeat her bootstrap within 10 min must debounce to 1");
  assert.equal(herBoot2.cottageV2.visitBook.logs.length, 2, "both partner visits should be logged");
  assert.equal(herBoot2.cottageV2.visitBook.logs[0].role, "her");
  assert.equal(herBoot2.cottageV2.visitBook.logs[1].role, "him");
  assert.ok(herPulse.visitBook && herPulse.visitBook.him.count === 1 && herPulse.visitBook.her.count === 1, "/pulse must expose live visitBook");

  // Silent prefetch (?silent=1) must NOT inflate visit counts even if lastAt is stale
  const silentRes = await call("/api/journal/withnana/bootstrap?silent=1", { headers: { Cookie: himWnCookie } });
  assert.equal(silentRes.status, 200);
  const silentBoot = await silentRes.json();
  assert.equal(silentBoot.cottageV2.visitBook.him.count, 1);
  assert.equal(silentBoot.cottageV2.visitBook.her.count, 1);

  // Foreground resume within 60min must debounce; after >=60min records a new visit, and logs >3 days old are pruned!
  const quickPulseVisit = await call("/api/journal/withnana/pulse?visit=1", { headers: { Cookie: himWnCookie } });
  assert.equal(quickPulseVisit.status, 200);
  assert.equal((await quickPulseVisit.json()).visitBook.him.count, 1, "pulse?visit=1 within 60min must debounce");

  // Simulate 35 minutes elapsed -> STILL within 60-minute threshold, must NOT increment!
  const v2RawRow = await ctx.env.DB.prepare("SELECT prefs_json FROM wn_cottage_v2 WHERE id = 'cottage_v2_main'").first();
  const v2PrefsObj = JSON.parse(v2RawRow.prefs_json || "{}");
  v2PrefsObj.visitBook.him.lastAt = new Date(Date.now() - 35 * 60 * 1000).toISOString();
  v2PrefsObj.visitBook.logs.push({ role: "him", at: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(), city: "上海" });
  await ctx.env.DB.prepare("UPDATE wn_cottage_v2 SET prefs_json = ? WHERE id = 'cottage_v2_main'").bind(JSON.stringify(v2PrefsObj)).run();
  const midPulseVisit = await call("/api/journal/withnana/pulse?visit=1", { headers: { Cookie: himWnCookie } });
  assert.equal(midPulseVisit.status, 200);
  const midData = await midPulseVisit.json();
  assert.equal(midData.visitBook.him.count, 1, "35min away must still debounce under 60-minute threshold");
  assert.equal(midData.visitBook.logs.length, 2, "5-day-old visit log must be filtered out of 3-day timeline");

  // Simulate 65 minutes elapsed -> /pulse?visit=1 must increment count to 2!
  v2PrefsObj.visitBook.him.lastAt = new Date(Date.now() - 65 * 60 * 1000).toISOString();
  await ctx.env.DB.prepare("UPDATE wn_cottage_v2 SET prefs_json = ? WHERE id = 'cottage_v2_main'").bind(JSON.stringify(v2PrefsObj)).run();
  const resumePulseVisit = await call("/api/journal/withnana/pulse?visit=1", { headers: { Cookie: himWnCookie } });
  assert.equal(resumePulseVisit.status, 200);
  const resumeData = await resumePulseVisit.json();
  assert.equal(resumeData.visitBook.him.count, 2, "pulse?visit=1 after >=60min background must record a new visit");

  // Custom City Album Cover persistence via PUT /home/prefs
  const coverSetRes = await call("/api/journal/withnana/home/prefs", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: herWnCookie },
    body: JSON.stringify({ cityCovers: { "上海": "pho_custom_1" } })
  });
  assert.equal(coverSetRes.status, 200);
  assert.equal((await coverSetRes.json()).cottageV2.prefs.cityCovers["上海"], "pho_custom_1");

  // 5. Batch Thumbnails (1-RTT) & Batch Bind/Unbind Photos to Reunion
  const reuCreateRes = await call("/api/journal/withnana/reunions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himWnCookie },
    body: JSON.stringify({
      title: "上海秋日重逢",
      startDate: "2026-10-28",
      endDate: "2026-10-30",
      city: "上海",
      fromCity: "太原",
      toCity: "上海",
      status: "completed"
    })
  });
  assert.equal(reuCreateRes.status, 201);
  const createdReu = (await reuCreateRes.json()).reunion;
  assert.ok(createdReu?.id);

  const tinyPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
  const p1Res = await call("/api/journal/withnana/photos", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himWnCookie },
    body: JSON.stringify({ imageData: tinyPng, thumbData: tinyPng, city: "上海", takenDate: "2026-10-28" })
  });
  const p2Res = await call("/api/journal/withnana/photos", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herWnCookie },
    body: JSON.stringify({ imageData: tinyPng, thumbData: tinyPng, city: "上海", takenDate: "2026-10-29" })
  });
  assert.equal(p1Res.status, 201);
  assert.equal(p2Res.status, 201);
  const p1 = (await p1Res.json()).photo;
  const p2 = (await p2Res.json()).photo;

  // Batch thumbs endpoint returns both thumbnails in 1 RTT
  const thumbsRes = await call(
    `/api/journal/withnana/photos/thumbs?ids=${encodeURIComponent(`${p1.id},${p2.id}`)}`,
    { headers: { Cookie: herWnCookie } }
  );
  assert.equal(thumbsRes.status, 200);
  const thumbsJson = await thumbsRes.json();
  assert.equal(thumbsJson.ok, true);
  assert.equal(thumbsJson.thumbs[p1.id]?.data, tinyPng);
  assert.equal(thumbsJson.thumbs[p2.id]?.data, tinyPng);

  // Batch bind to non-existent reunion must return 404
  const badBindRes = await call("/api/journal/withnana/photos/batch-reunion", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: himWnCookie },
    body: JSON.stringify({ photoIds: [p1.id, p2.id], reunionId: "reu_nonexistent" })
  });
  assert.equal(badBindRes.status, 404);

  // Batch bind both photos to createdReu & auto-populate coverPhotoId
  const bindRes = await call("/api/journal/withnana/photos/batch-reunion", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: herWnCookie },
    body: JSON.stringify({ photoIds: [p1.id, p2.id], reunionId: createdReu.id })
  });
  assert.equal(bindRes.status, 200);
  const bindJson = await bindRes.json();
  assert.equal(bindJson.ok, true);
  assert.equal(bindJson.reunionId, createdReu.id);
  assert.ok(bindJson.updatedReunion?.coverPhotoId, "binding photos to a coverless reunion should set coverPhotoId");

  const verifyBoot = await (await call("/api/journal/withnana/bootstrap?silent=1", { headers: { Cookie: himWnCookie } })).json();
  const bp1 = verifyBoot.photos.find((x) => x.id === p1.id);
  const bp2 = verifyBoot.photos.find((x) => x.id === p2.id);
  assert.equal(bp1?.reunionId, createdReu.id);
  assert.equal(bp2?.reunionId, createdReu.id);

  // Batch unbind p1
  const unbindRes = await call("/api/journal/withnana/photos/batch-reunion", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: himWnCookie },
    body: JSON.stringify({ photoIds: [p1.id], reunionId: "" })
  });
  assert.equal(unbindRes.status, 200);
  const verifyBoot2 = await (await call("/api/journal/withnana/bootstrap?silent=1", { headers: { Cookie: himWnCookie } })).json();
  assert.equal(verifyBoot2.photos.find((x) => x.id === p1.id)?.reunionId, null);
  assert.equal(verifyBoot2.photos.find((x) => x.id === p2.id)?.reunionId, createdReu.id);

  // Music preferences (default low volume 0.28, backgroundPlay, autoPlayDaily) & Song Request Notes CRUD
  assert.equal(verifyBoot2.cottageV2?.prefs?.music?.volume, 0.28);
  assert.equal(verifyBoot2.cottageV2?.prefs?.music?.backgroundPlay, true);
  assert.equal(verifyBoot2.cottageV2?.prefs?.music?.autoPlayDaily, true);

  const prefMusicRes = await call("/api/journal/withnana/home/prefs", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: herWnCookie },
    body: JSON.stringify({ music: { volume: 0.34, backgroundPlay: false, autoPlayDaily: true, loopMode: "shuffle" } })
  });
  assert.equal(prefMusicRes.status, 200);
  const prefMusicJson = await prefMusicRes.json();
  assert.equal(prefMusicJson.cottageV2.prefs.music.volume, 0.34);
  assert.equal(prefMusicJson.cottageV2.prefs.music.backgroundPlay, false);

  const addNoteRes = await call("/api/journal/withnana/music/notes", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herWnCookie },
    body: JSON.stringify({ song: "2.35AM", artist: "郑润泽", message: "下雨天想和你一起听这首" })
  });
  assert.equal(addNoteRes.status, 201);
  const addedNote = (await addNoteRes.json()).note;
  assert.equal(addedNote.by, "her");
  assert.equal(addedNote.status, "wish");

  const markPlayedRes = await call(`/api/journal/withnana/music/notes/${encodeURIComponent(addedNote.id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: himWnCookie },
    body: JSON.stringify({ status: "played" })
  });
  assert.equal(markPlayedRes.status, 200);
  const playedList = (await markPlayedRes.json()).songNotes;
  assert.equal(playedList[0]?.status, "played");

  const delNoteRes = await call(`/api/journal/withnana/music/notes/${encodeURIComponent(addedNote.id)}`, {
    method: "DELETE",
    headers: { Cookie: himWnCookie }
  });
  assert.equal(delNoteRes.status, 200);
  assert.equal((await delNoteRes.json()).songNotes.length, 0);
});

test("tri-space real-time presence tracks cottage, gym & study safely without leaking owner study data", async (t) => {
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

  const loginRes = await api("/api/journal/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "layne", password: "SuperSecureTestPassword#2026", remember: true })
  });
  const ownerCookie = extractCookie(loginRes.headers.get("set-cookie"));

  const setPwRes = await api("/api/journal/withnana/security/partner-password", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ action: "set-partner", password: "NanaPresence2026!" })
  });
  assert.equal(setPwRes.status, 200);
  const nanaLogin = await api("/api/journal/withnana/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "nana", password: "NanaPresence2026!" })
  });
  assert.equal(nanaLogin.status, 200);
  const nanaCookie = extractCookie(nanaLogin.headers.get("set-cookie"));

  // 1. Owner enters Study (/journal/) using journal SSO cookie -> Nana enters Cottage & immediately sees him in "study"
  const himStudyRes = await api("/api/journal/withnana/presence", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ state: "enter", space: "study", sessionId: "st_sess_1" })
  });
  assert.equal(himStudyRes.status, 200);
  const himStudyJson = await himStudyRes.json();
  assert.equal(himStudyJson.presence.mySpace, "study");
  assert.equal(himStudyJson.presence.him.space, "study");

  const nanaBoot = await (await api("/api/journal/withnana/bootstrap?sid=cp_nana_1", {
    headers: { Cookie: nanaCookie }
  })).json();
  assert.equal(nanaBoot.presence.partnerOnline, true);
  assert.equal(nanaBoot.presence.partnerSpace, "study");
  assert.equal(nanaBoot.presence.mySpace, "cottage");
  assert.equal(nanaBoot.presence.bothOnline, true);
  assert.equal(nanaBoot.presence.bothInSameSpace, false);
  assert.equal(nanaBoot.studySummary, null);

  // 2. Owner moves to Gym (/gym/), then a delayed stale leave beacon from Study arrives -> MUST NOT clear Gym presence!
  const himGymRes = await (await api("/api/journal/withnana/presence", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ state: "enter", space: "gym", sessionId: "gy_sess_2" })
  })).json();
  assert.equal(himGymRes.presence.mySpace, "gym");
  assert.equal(himGymRes.presence.partnerSpace, "cottage");

  const staleLeaveRes = await (await api("/api/journal/withnana/presence", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ state: "leave", space: "study", sessionId: "st_sess_1" })
  })).json();
  assert.equal(staleLeaveRes.presence.him.online, true);
  assert.equal(staleLeaveRes.presence.him.space, "gym");

  // 3. Nana pulses Cottage -> sees him in "gym"; Nana waves from Cottage -> Owner sees waveFromSpace="cottage"
  const nanaPulse = await (await api("/api/journal/withnana/pulse?inCottage=1&sid=cp_nana_1", {
    headers: { Cookie: nanaCookie }
  })).json();
  assert.equal(nanaPulse.presence.partnerOnline, true);
  assert.equal(nanaPulse.presence.partnerSpace, "gym");

  const nanaWave = await (await api("/api/journal/withnana/presence", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ state: "wave", space: "cottage", sessionId: "cp_nana_1" })
  })).json();
  assert.equal(nanaWave.presence.her.waveFromSpace, "cottage");

  const himGet = await (await api("/api/journal/withnana/presence", {
    headers: { Cookie: ownerCookie }
  })).json();
  assert.equal(himGet.presence.partnerSpace, "cottage");
  assert.equal(himGet.presence.partnerWaveFromSpace, "cottage");
  assert.ok(himGet.presence.partnerWaveAtMs > 0);

  // 4. Partner CANNOT spoof "study" space
  const spoofRes = await (await api("/api/journal/withnana/presence", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: nanaCookie },
    body: JSON.stringify({ state: "enter", space: "study", sessionId: "spoof_1" })
  })).json();
  assert.equal(spoofRes.ignored, true);
  assert.equal(spoofRes.presence.her.space, "cottage");

  // 5. Matching leave cleanly marks Owner offline
  const realLeave = await (await api("/api/journal/withnana/presence", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ state: "leave", space: "gym", sessionId: "gy_sess_2" })
  })).json();
  assert.equal(realLeave.presence.him.online, false);
  assert.equal(realLeave.presence.him.space, "");
});
