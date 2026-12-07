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
  assert.equal(unauthData.sessionDays, 30);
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

  // 3. Workout Check-In CRUD (8 canonical sports + legacy alias normalization), Ownership Guard, Partner Cheer & Live Cottage Sync
  const wkCreate = await api("/api/journal/withnana/gym/workouts", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({
      type: "incline",
      durationMin: 45,
      distanceKm: 3.5,
      intensity: "moderate",
      title: "12%爬坡燃脂",
      note: "坡度稳步拉满"
    })
  });
  assert.equal(wkCreate.status, 201);
  const { workout } = await wkCreate.json();
  assert.equal(workout.ownerRole, "him");
  assert.equal(workout.type, "incline");
  assert.equal(workout.distanceKm, 3.5);
  assert.ok(workout.calories > 300);

  // Legacy alias normalization check (run -> walk, ball -> badminton, yoga -> posture, strength -> fitness, hike -> incline)
  const legacyWk = await api("/api/journal/withnana/gym/workouts", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({ type: "ball", durationMin: 60, title: "旧类型兼容测试" })
  });
  assert.equal(legacyWk.status, 201);
  const legacyBody = await legacyWk.json();
  assert.equal(legacyBody.workout.type, "badminton");
  await api(`/api/journal/withnana/gym/workouts/${encodeURIComponent(legacyBody.workout.id)}`, {
    method: "DELETE",
    headers: { Cookie: himCookie }
  });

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

  // 6. Couple Companion Chat（「陪练」）: Text, Photo XSS Guard, Voice, Workout Card, Invite, Conditional Coupon, Poke, Status, Read & Recall
  // Cheer above also mirrored cleanly into chat messages!
  const himBootChat = await (await api("/api/journal/withnana/gym/bootstrap", { headers: { Cookie: himCookie } })).json();
  assert.ok(Array.isArray(himBootChat.messages));
  assert.equal(himBootChat.messages.length, 1);
  assert.equal(himBootChat.unreadChatCount, 1);

  // Mark read -> unread drops to 0 and partner sees readAt
  const markReadRes = await api("/api/journal/withnana/gym/messages/read", {
    method: "POST",
    headers: { Cookie: himCookie }
  });
  assert.equal(markReadRes.status, 200);
  const afterReadPoll = await (await api("/api/journal/withnana/gym/messages", { headers: { Cookie: himCookie } })).json();
  assert.equal(afterReadPoll.unreadChatCount, 0);
  assert.ok(afterReadPoll.messages[0].readAt);

  // Update partner live status & custom poke suffix
  const setStatusRes = await api("/api/journal/withnana/gym/status", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ statusEmoji: "🏸", statusText: "球馆等你", pokeSuffix: "的小臂，提醒别偷懒 💪" })
  });
  assert.equal(setStatusRes.status, 200);
  const statusData = await setStatusRes.json();
  assert.equal(statusData.status.statusText, "球馆等你");

  // ZhenGuo pokes Nana -> uses Nana's custom pokeSuffix
  const pokeRes = await api("/api/journal/withnana/gym/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({ msgType: "poke" })
  });
  assert.equal(pokeRes.status, 201);
  const pokeMsg = (await pokeRes.json()).message;
  assert.match(pokeMsg.textContent, /提醒别偷懒/);

  // Chat photo rejects SVG XSS, accepts WebP
  const badChatSvg = await api("/api/journal/withnana/gym/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({
      msgType: "photo",
      payload: { imageData: "data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+" }
    })
  });
  assert.equal(badChatSvg.status, 400);

  const okChatPhoto = await api("/api/journal/withnana/gym/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({ msgType: "photo", payload: { imageData: SAMPLE_TINY_WEBP, caption: "球馆刚到！" } })
  });
  assert.equal(okChatPhoto.status, 201);

  // Voice note rejects invalid MIME, accepts audio/webm
  const badVoice = await api("/api/journal/withnana/gym/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ msgType: "voice", payload: { audioData: "data:text/html;base64,PGI+eDwvYj4=", durationSec: 3 } })
  });
  assert.equal(badVoice.status, 400);

  const okVoice = await api("/api/journal/withnana/gym/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({
      msgType: "voice",
      payload: { audioData: "data:audio/webm;codecs=opus;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/////////", durationSec: 4, bars: [0.3, 0.8, 0.5] }
    })
  });
  assert.equal(okVoice.status, 201);
  assert.equal((await okVoice.json()).message.payload.durationSec, 4);

  // Workout Card share + Emoji reaction toggle
  const shareWkRes = await api("/api/journal/withnana/gym/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({ msgType: "workout_card", payload: { workoutId: workout.id } })
  });
  assert.equal(shareWkRes.status, 201);
  const wkCardMsg = (await shareWkRes.json()).message;
  assert.equal(wkCardMsg.payload.type, "incline");

  const reactRes = await api(`/api/journal/withnana/gym/messages/${encodeURIComponent(wkCardMsg.id)}/interact`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ action: "react", emoji: "🏆" })
  });
  assert.equal(reactRes.status, 200);
  assert.deepEqual((await reactRes.json()).message.payload.reactions["🏆"], ["her"]);

  // Couple Invite Card: ZhenGuo invites Nana -> ZhenGuo cannot self-accept (403) -> Nana accepts (200)
  const invRes = await api("/api/journal/withnana/gym/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({
      msgType: "invite",
      payload: { sport: "badminton", scheduledTime: "今晚 20:00", location: "体育馆", note: "双打走起" }
    })
  });
  assert.equal(invRes.status, 201);
  const invMsg = (await invRes.json()).message;
  const selfAccept = await api(`/api/journal/withnana/gym/messages/${encodeURIComponent(invMsg.id)}/interact`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({ action: "invite_respond", decision: "accepted" })
  });
  assert.equal(selfAccept.status, 403);
  const herAccept = await api(`/api/journal/withnana/gym/messages/${encodeURIComponent(invMsg.id)}/interact`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ action: "invite_respond", decision: "accepted", note: "准时赴约！" })
  });
  assert.equal(herAccept.status, 200);
  assert.equal((await herAccept.json()).message.payload.status, "accepted");

  // Couple Motivation Coupon with Weekly Condition: locked until Nana completes 1 workout this week -> unlocks -> redeems!
  const cpnRes = await api("/api/journal/withnana/gym/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({
      msgType: "coupon",
      payload: { emoji: "🧋", title: "奶茶免罪券", conditionWorkouts: 1 }
    })
  });
  assert.equal(cpnRes.status, 201);
  const cpnMsg = (await cpnRes.json()).message;

  const earlyRedeem = await api(`/api/journal/withnana/gym/messages/${encodeURIComponent(cpnMsg.id)}/interact`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ action: "coupon_redeem" })
  });
  assert.equal(earlyRedeem.status, 400);

  // Nana completes 1 posture workout -> now coupon redeems!
  const herWk = await api("/api/journal/withnana/gym/workouts", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ type: "posture", durationMin: 30, title: "肩颈体态改善" })
  });
  assert.equal(herWk.status, 201);

  const okRedeem = await api(`/api/journal/withnana/gym/messages/${encodeURIComponent(cpnMsg.id)}/interact`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ action: "coupon_redeem" })
  });
  assert.equal(okRedeem.status, 200);
  assert.equal((await okRedeem.json()).message.payload.status, "redeemed");

  // Recall within 2 min: sender succeeds, partner gets 403
  const txtRes = await api("/api/journal/withnana/gym/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ msgType: "text", text: "打错字啦" })
  });
  const txtMsg = (await txtRes.json()).message;
  const himRecallHer = await api(`/api/journal/withnana/gym/messages/${encodeURIComponent(txtMsg.id)}/interact`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({ action: "recall" })
  });
  assert.equal(himRecallHer.status, 403);
  const herRecall = await api(`/api/journal/withnana/gym/messages/${encodeURIComponent(txtMsg.id)}/interact`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ action: "recall" })
  });
  assert.equal(herRecall.status, 200);
  const recalledBody = await herRecall.json();
  assert.equal(recalledBody.message.recalled, true);
  assert.equal(recalledBody.message.textContent, "");

  // 7. Ecosystem Synergy Features: Co-Workout Join, Gentle Rest Shield, Study Exercise Habit Auto-Sync, Invite Auto-Complete & Cottage Live Summary
  // Seed Study default habits first by bootstrapping Study as owner, then verify owner workout auto-checks habit_exercise!
  const studyBoot1 = await (await api("/api/journal/bootstrap", { headers: { Cookie: himCookie } })).json();
  assert.ok(studyBoot1.habits.some((h) => h.id === "habit_exercise"));

  const himInvCreate = await api("/api/journal/withnana/gym/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ msgType: "invite", payload: { sport: "badminton", scheduledTime: "今晚 20:30", location: "江湾球馆" } })
  });
  const pendingInv = (await himInvCreate.json()).message;

  // Cottage live summary for ZhenGuo shows pendingInviteCount >= 1 & unreadChatCount >= 1!
  const cottageHim = await (await api("/api/journal/withnana/bootstrap", { headers: { Cookie: himCookie } })).json();
  assert.ok(cottageHim.gymSummary.unreadChatCount >= 1);
  assert.ok(cottageHim.gymSummary.pendingInviteCount >= 1);
  assert.equal(cottageHim.gymSummary.partnerStatus.statusText, "球馆等你");

  // Partner cannot call owner-only Google Calendar sync endpoint
  const herCalTry = await api(`/api/journal/withnana/gym/invites/${encodeURIComponent(pendingInv.id)}/calendar`, {
    method: "POST",
    headers: { Cookie: herCookie }
  });
  assert.equal(herCalTry.status, 403);

  // ZhenGuo checks in linked to that invite -> completes invite + auto-checks Study habit_exercise!
  const linkedWkRes = await api("/api/journal/withnana/gym/workouts", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: himCookie },
    body: JSON.stringify({
      type: "badminton",
      durationMin: 55,
      title: "赴约双打",
      location: "江湾球馆",
      inviteMessageId: pendingInv.id
    })
  });
  assert.equal(linkedWkRes.status, 201);
  const linkedWkBody = await linkedWkRes.json();
  assert.equal(linkedWkBody.studyHabitSynced, true);
  assert.equal(linkedWkBody.completedInvite.payload.status, "completed");

  const studyBoot2 = await (await api("/api/journal/bootstrap", { headers: { Cookie: himCookie } })).json();
  const todayStr = linkedWkBody.workout.workoutDate;
  assert.ok(
    studyBoot2.habitLogs.some((l) => l.habitId === "habit_exercise" && l.logDate === todayStr && l.completed),
    "Owner gym workout should silently auto-check Study habit_exercise"
  );

  // Nana 1-tap joins ZhenGuo's badminton workout ("🤝 我也一起练了") -> clones workout + posts co-workout card + idempotent on 2nd tap!
  const joinRes1 = await api(`/api/journal/withnana/gym/workouts/${encodeURIComponent(linkedWkBody.workout.id)}/join`, {
    method: "POST",
    headers: { Cookie: herCookie }
  });
  assert.equal(joinRes1.status, 201);
  const joinBody1 = await joinRes1.json();
  assert.equal(joinBody1.workout.ownerRole, "her");
  assert.equal(joinBody1.workout.type, "badminton");
  assert.equal(joinBody1.workout.joinedFromId, linkedWkBody.workout.id);
  assert.equal(joinBody1.message.payload.isCoWorkout, true);

  const joinRes2 = await api(`/api/journal/withnana/gym/workouts/${encodeURIComponent(linkedWkBody.workout.id)}/join`, {
    method: "POST",
    headers: { Cookie: herCookie }
  });
  assert.equal(joinRes2.status, 200);
  assert.equal((await joinRes2.json()).alreadyJoined, true);

  // Gentle Rest Day Shield ("🫖 温柔休整日"): activates isRestToday & preserves streak!
  const restRes = await api("/api/journal/withnana/gym/status", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: herCookie },
    body: JSON.stringify({ statusEmoji: "🫖", statusText: "温柔休整日", restDay: true })
  });
  assert.equal(restRes.status, 200);
  const restData = await restRes.json();
  assert.equal(restData.status.isRestToday, true);

  const himBoot3 = await (await api("/api/journal/withnana/gym/bootstrap", { headers: { Cookie: himCookie } })).json();
  assert.equal(himBoot3.partnerStatuses.her.isRestToday, true);
  assert.ok(himBoot3.summary.coWorkoutDaysWeek >= 1);
  assert.ok(Array.isArray(himBoot3.coupons) && himBoot3.coupons.length >= 1);
});
