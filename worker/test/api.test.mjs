import test from "node:test";
import assert from "node:assert/strict";
import { startLocalServer } from "../dev-server.mjs";
import worker from "../src/index.js";

function extractCookie(setCookieHeader) {
  if (!setCookieHeader) return "";
  const raw = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  return raw.split(";")[0];
}

test("Private Journal Worker API — Full Security & CRUD Suite", async (t) => {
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

  await t.test("blocks unauthenticated access and sends strict security headers", async () => {
    const res = await api("/api/journal/bootstrap");
    assert.equal(res.status, 401);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("referrer-policy"), "no-referrer");
    assert.match(res.headers.get("cache-control") || "", /no-store/);

    const health = await api("/api/journal/health");
    assert.equal(health.status, 200);
    const body = await health.json();
    assert.equal(body.ok, true);
    assert.equal(body.authenticated, false);
    assert.equal(body.configured, true);
  });

  await t.test("blocks cross-origin POST requests (CSRF protection)", async () => {
    const res = await api("/api/journal/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil-attacker.example"
      },
      body: JSON.stringify({ username: "layne", password: "SuperSecureTestPassword#2026" })
    });
    assert.equal(res.status, 403);
  });

  await t.test("blocks direct static access to worker internals", async () => {
    const res = await api("/worker/src/index.js");
    assert.equal(res.status, 404);
  });

  await t.test("enforces brute-force lockout after 5 wrong attempts", async () => {
    const attackerHeaders = {
      "Content-Type": "application/json",
      "X-Real-IP": "203.0.113.99"
    };
    for (let i = 1; i <= 4; i++) {
      const r = await api("/api/journal/auth/login", {
        method: "POST",
        headers: attackerHeaders,
        body: JSON.stringify({ username: "layne", password: "wrong-password" })
      });
      assert.equal(r.status, 401);
    }
    const fifth = await api("/api/journal/auth/login", {
      method: "POST",
      headers: attackerHeaders,
      body: JSON.stringify({ username: "layne", password: "wrong-password" })
    });
    assert.equal(fifth.status, 429);

    // Even valid password from locked IP must be rejected while locked
    const blockedValid = await api("/api/journal/auth/login", {
      method: "POST",
      headers: attackerHeaders,
      body: JSON.stringify({ username: "layne", password: "SuperSecureTestPassword#2026" })
    });
    assert.equal(blockedValid.status, 429);
    assert.ok(Number(blockedValid.headers.get("retry-after")) > 0);
  });

  let sessionCookie = "";

  await t.test("authenticates valid user with HttpOnly SameSite=Strict cookie", async () => {
    const res = await api("/api/journal/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Real-IP": "198.51.100.12"
      },
      body: JSON.stringify({
        username: "layne",
        password: "SuperSecureTestPassword#2026",
        remember: true
      })
    });
    assert.equal(res.status, 200);
    const setCookie = res.headers.get("set-cookie") || "";
    assert.match(setCookie, /journal_session=/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Strict/i);
    sessionCookie = extractCookie(setCookie);

    const me = await api("/api/journal/auth/me", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(me.status, 200);
    const meData = await me.json();
    assert.equal(meData.authenticated, true);
    assert.equal(meData.user.username, "layne");
  });

  await t.test("bootstrap seeds 5 default habits and returns full initial payload", async () => {
    const res = await api("/api/journal/bootstrap", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.habits.length, 5);
    assert.equal(data.entries.length, 0);
    assert.equal(data.insights.length, 0);
    assert.equal(data.preferences.reminderTime, "22:00");
  });

  let createdEntryId = "";

  await t.test("creates daily entry, auto-checks reflect habit, and supports quick capture", async () => {
    const res = await api("/api/journal/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({
        entryDate: "2026-11-30",
        templateType: "daily",
        title: "初雪后的深夜思考",
        mood: 4,
        energy: 5,
        tags: ["科研", "#反思", "科研"],
        isStarred: true,
        grids: [
          { id: "g1", prompt: "今日微光 · 关键推进", content: "完成了 FDU-BTR 模型验证。" },
          { id: "g2", prompt: "核心新知 · 能力增量", content: "理解了 PBKDF2 迭代与常量时间比对。" }
        ]
      })
    });
    assert.equal(res.status, 201);
    const { entry } = await res.json();
    createdEntryId = entry.id;
    assert.deepEqual(entry.tags, ["科研", "反思"]);
    assert.equal(entry.isStarred, true);
    assert.ok(entry.wordCount > 20);

    // Quick capture appends to same day's daily grid
    const qc = await api("/api/journal/entries/quick", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({
        entryDate: "2026-11-30",
        prompt: "今日微光 · 关键推进",
        timeLabel: "22:40",
        text: "睡前补充一条闪念灵感。",
        tag: "闪念"
      })
    });
    assert.equal(qc.status, 200);
    const qcData = await qc.json();
    assert.equal(qcData.entry.id, createdEntryId);
    assert.match(qcData.entry.grids[0].content, /22:40.*闪念灵感/);
    assert.ok(qcData.entry.tags.includes("闪念"));

    // Verify habit_reflect auto-checked
    const boot = await (await api("/api/journal/bootstrap", { headers: { Cookie: sessionCookie } })).json();
    assert.ok(boot.habitLogs.some((l) => l.habitId === "habit_reflect" && l.logDate === "2026-11-30"));
  });

  await t.test("creates reading note, toggles habit, distills insight, exports and re-imports", async () => {
    const readingRes = await api("/api/journal/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({
        entryDate: "2026-11-30",
        templateType: "reading",
        title: "卓有成效的管理者笔记",
        mood: 5,
        energy: 4,
        tags: ["读书"],
        bookMeta: {
          bookTitle: "卓有成效的管理者",
          author: "Peter F. Drucker",
          status: "finished",
          rating: 5,
          progress: "100%",
          quote: "Efficiency is doing things right; effectiveness is doing the right things."
        },
        grids: [
          { id: "r1", prompt: "核心命题", content: "先问贡献，再安排时间。" }
        ]
      })
    });
    assert.equal(readingRes.status, 201);

    const toggleRes = await api("/api/journal/habit-logs/toggle", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ habitId: "habit_exercise", logDate: "2026-11-30", completed: true })
    });
    assert.equal(toggleRes.status, 200);

    const insRes = await api("/api/journal/insights", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({
        title: "把时间投入到产出最大贡献的事情上",
        content: "每天先确认最关键的一件事（MIT），避免在低价值细节中空转。",
        category: "principle",
        mastery: "seed",
        sourceEntryId: createdEntryId,
        sourceDate: "2026-11-30",
        tags: ["效率", "原则"]
      })
    });
    assert.equal(insRes.status, 201);
    const { insight } = await insRes.json();

    const updIns = await api(`/api/journal/insights/${insight.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ mastery: "mastered", isPinned: true, incrementReview: true })
    });
    assert.equal(updIns.status, 200);
    const updData = await updIns.json();
    assert.equal(updData.insight.mastery, "mastered");
    assert.equal(updData.insight.reviewCount, 1);

    const mdRes = await api("/api/journal/export?format=markdown", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(mdRes.status, 200);
    const mdText = await mdRes.text();
    assert.match(mdText, /卓有成效的管理者/);
    assert.match(mdText, /把时间投入到产出最大贡献的事情上/);

    const jsonRes = await api("/api/journal/export?format=json", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(jsonRes.status, 200);
    const backup = await jsonRes.json();
    assert.equal(backup.entries.length, 2);
    assert.equal(backup.insights.length, 1);

    const impRes = await api("/api/journal/import", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify(backup)
    });
    assert.equal(impRes.status, 200);
    const impData = await impRes.json();
    assert.equal(impData.imported.entries, 2);
  });

  await t.test("supports red-ink annotations, server-sealed time capsules, metadata validation, and scholar letter", async () => {
    const annRes = await api("/api/journal/annotations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ entryId: "entry_test_1", content: "三个月后回头看，这一步非常关键。" })
    });
    assert.equal(annRes.status, 201);
    const annData = await annRes.json();
    assert.equal(annData.annotation.content, "三个月后回头看，这一步非常关键。");

    // Future sealed capsule must redact body and refuse early open
    const lockedCapRes = await api("/api/journal/capsules", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ title: "给未来", body: "绝密未来内容", unlockDate: "2099-12-31" })
    });
    assert.equal(lockedCapRes.status, 201);
    const lockedCap = (await lockedCapRes.json()).capsule;
    assert.equal(lockedCap.isLocked, true);
    assert.equal(lockedCap.body, "");

    const earlyOpen = await api(`/api/journal/capsules/${encodeURIComponent(lockedCap.id)}/open`, {
      method: "POST",
      headers: { Cookie: sessionCookie }
    });
    assert.equal(earlyOpen.status, 403);

    // Past/today unlocked capsule can be unsealed
    const openCapRes = await api("/api/journal/capsules", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ title: "今日启封", body: "欢迎回到此刻", unlockDate: "2020-01-01" })
    });
    assert.equal(openCapRes.status, 201);
    const openCap = (await openCapRes.json()).capsule;
    assert.equal(openCap.isLocked, false);
    assert.equal(openCap.body, "欢迎回到此刻");

    const unsealRes = await api(`/api/journal/capsules/${encodeURIComponent(openCap.id)}/open`, {
      method: "POST",
      headers: { Cookie: sessionCookie }
    });
    assert.equal(unsealRes.status, 200);
    assert.ok((await unsealRes.json()).capsule.openedAt);

    // Metadata endpoint validates invalid inputs safely (SSRF protection)
    const badMeta = await api("/api/journal/metadata?q=http://127.0.0.1:8080/secret", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(badMeta.status, 400);

    // Scholar letter synthesizes cleanly from D1 records
    const letterRes = await api("/api/journal/scholar-letter", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ days: 7 })
    });
    assert.equal(letterRes.status, 200);
    const letterData = await letterRes.json();
    assert.equal(letterData.ok, true);
    assert.match(letterData.letter, /展信安好/);
  });

  await t.test("first-party homepage analytics collects visits/events, excludes bots & owners, and protects dashboard", async () => {
    // Unauthenticated analytics dashboard must be blocked
    const unauthDash = await api("/api/journal/analytics?range=30d");
    assert.equal(unauthDash.status, 401);

    // Bot user agent is ignored
    const botRes = await api("/api/site/collect", {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=UTF-8",
        "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
      },
      body: JSON.stringify({ type: "pageview", sessionId: "ses_bot_1" })
    });
    assert.equal(botRes.status, 202);
    assert.equal((await botRes.json()).skipped, "bot");

    // Authenticated site owner is automatically excluded
    const ownerRes = await api("/api/site/collect", {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=UTF-8",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0",
        Cookie: sessionCookie
      },
      body: JSON.stringify({ type: "pageview", sessionId: "ses_owner_1" })
    });
    assert.equal(ownerRes.status, 202);
    assert.equal((await ownerRes.json()).skipped, "owner");

    // Legitimate external visitor pageview + engagement + academic events
    const visitorHeaders = {
      "Content-Type": "text/plain;charset=UTF-8",
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
      "x-real-ip": "203.0.113.42",
      "x-test-country": "DE",
      "x-test-region": "Schleswig-Holstein",
      "x-test-city": "Kiel",
      "x-test-lat": "54.32",
      "x-test-lon": "10.14",
      "x-test-org": "GEOMAR Helmholtz Centre for Ocean Research"
    };

    const pvRes = await api("/api/site/collect", {
      method: "POST",
      headers: visitorHeaders,
      body: JSON.stringify({
        type: "pageview",
        sessionId: "ses_geomar_1",
        path: "/",
        referrer: "https://scholar.google.com/citations?user=sPnBKkMAAAAJ",
        sourceTag: "egu2026",
        lang: "en",
        theme: "dark"
      })
    });
    assert.equal(pvRes.status, 201);
    assert.equal((await pvRes.json()).isNewVisitor, true);

    const engRes = await api("/api/site/collect", {
      method: "POST",
      headers: visitorHeaders,
      body: JSON.stringify({
        type: "engagement",
        sessionId: "ses_geomar_1",
        maxSection: "publications",
        maxDepth: 68,
        durationSec: 145
      })
    });
    assert.equal(engRes.status, 200);

    const doiRes = await api("/api/site/collect", {
      method: "POST",
      headers: visitorHeaders,
      body: JSON.stringify({
        type: "event",
        sessionId: "ses_geomar_1",
        eventType: "pub_doi",
        targetKey: "essd-2026",
        targetLabel: "GEOXYGEN (ESSD 2026) · DOI"
      })
    });
    assert.equal(doiRes.status, 201);

    // Feedback Yes deduplicates within the same session
    const fb1 = await api("/api/site/collect", {
      method: "POST",
      headers: visitorHeaders,
      body: JSON.stringify({
        type: "event",
        sessionId: "ses_geomar_1",
        eventType: "feedback_yes",
        targetKey: "homepage_useful",
        targetLabel: "Homepage Useful (Yes)"
      })
    });
    assert.equal(fb1.status, 201);
    assert.equal((await fb1.json()).feedbackYes, 1);

    const fb2 = await api("/api/site/collect", {
      method: "POST",
      headers: visitorHeaders,
      body: JSON.stringify({
        type: "event",
        sessionId: "ses_geomar_1",
        eventType: "feedback_yes",
        targetKey: "homepage_useful",
        targetLabel: "Homepage Useful (Yes)"
      })
    });
    assert.equal(fb2.status, 200);
    assert.equal((await fb2.json()).deduped, true);

    // Public summary returns anonymized aggregates & city points (zero private fields)
    const sumRes = await api("/api/site/summary");
    assert.equal(sumRes.status, 200);
    const sumData = await sumRes.json();
    assert.equal(sumData.totals.pv, 1);
    assert.equal(sumData.totals.uv, 1);
    assert.equal(sumData.totals.countriesCount, 1);
    assert.equal(sumData.totals.feedbackYes, 1);
    assert.equal(sumData.points.length, 1);
    assert.equal(sumData.points[0].city, "Kiel");
    assert.equal(sumData.points[0].org, undefined);

    // Authenticated dashboard returns full telemetry intelligence
    const dashRes = await api("/api/journal/analytics?range=30d", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.equal(dash.kpis.pv, 1);
    assert.equal(dash.kpis.avgDurationSec, 145);
    assert.equal(dash.topOrgs[0].org, "GEOMAR Helmholtz Centre for Ocean Research");
    assert.equal(dash.topOrgs[0].isAcademic, true);
    assert.equal(dash.topSources[0].source, "egu2026");
    assert.equal(dash.topReferrers[0].host, "scholar.google.com");
    assert.equal(dash.academicEvents.byType.pub_doi, 1);
    assert.equal(dash.recentVisits[0].events.length, 2);

    // Config toggle hides public map points cleanly
    const cfgRes = await api("/api/journal/analytics/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ showPublicMap: false, showPublicCounter: true })
    });
    assert.equal(cfgRes.status, 200);
    const sumHidden = await (await api("/api/site/summary")).json();
    assert.equal(sumHidden.config.showPublicMap, false);
    assert.equal(sumHidden.points.length, 0);

    // CSV export includes UTF-8 BOM & recorded org
    const csvRes = await api("/api/journal/analytics/export?format=csv", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.match(csvText, /GEOMAR Helmholtz Centre/);

    // Clear all analytics cleanly
    const clearRes = await api("/api/journal/analytics/clear", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ confirm: true, scope: "all" })
    });
    assert.equal(clearRes.status, 200);
    assert.equal((await clearRes.json()).deletedVisits, 1);
  });

  await t.test("supports freeform diaries CRUD, Polaroid WebP validation, and zero-knowledge E2EE wax-seal lock", async () => {
    const sampleImg = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";
    // Create plaintext diary with Polaroid photo
    const createRes = await api("/api/journal/diaries", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({
        diaryDate: "2026-12-01",
        title: "初冬江湾晚霞",
        content: "〔18:30 · 江湾〕\n打完球走出体育馆看到一片橘粉色云霞。",
        paperStyle: "lined",
        moodColor: "tianqing",
        moodLabel: "澄明",
        weather: "晴 · 16°C",
        location: "复旦江湾",
        bgm: "坂本龙一 - Aqua",
        tags: ["生活", "晚霞"],
        photos: [{ id: "ph_1", dataUrl: sampleImg, caption: "晚霞", angle: -1.5 }]
      })
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()).diary;
    assert.equal(created.title, "初冬江湾晚霞");
    assert.equal(created.photos.length, 1);
    assert.equal(created.isLocked, false);

    // Lock diary via E2EE payload -> server must wipe plaintext & store ciphertext only
    const lockRes = await api(`/api/journal/diaries/${encodeURIComponent(created.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({
        isLocked: true,
        wordCount: 28,
        encryptedBlob: { v: 1, salt: "c2FsdA==", iv: "aXY=", ct: "Y2lwaGVydGV4dA==" }
      })
    });
    assert.equal(lockRes.status, 200);
    const locked = (await lockRes.json()).diary;
    assert.equal(locked.isLocked, true);
    assert.equal(locked.title, "");
    assert.equal(locked.content, "");
    assert.equal(locked.photos.length, 0);
    assert.equal(locked.encryptedBlob.ct, "Y2lwaGVydGV4dA==");

    // Bootstrap includes diaries array
    const bootRes = await api("/api/journal/bootstrap", { headers: { Cookie: sessionCookie } });
    const boot = await bootRes.json();
    assert.ok(Array.isArray(boot.diaries));
    assert.ok(boot.diaries.some((d) => d.id === created.id && d.isLocked === true));

    // Delete diary cleanly
    const delRes = await api(`/api/journal/diaries/${encodeURIComponent(created.id)}`, {
      method: "DELETE",
      headers: { Cookie: sessionCookie }
    });
    assert.equal(delRes.status, 200);
  });

  await t.test("protects private resume-workspace behind auth and supports cloud sync round-trip", async () => {
    // Unauthenticated GET & PUT must be rejected with 401
    const unauthGet = await api("/api/journal/resume-workspace");
    assert.equal(unauthGet.status, 401);

    const unauthPut = await api("/api/journal/resume-workspace", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ masterLibrary: {}, versions: [{}], activeVersionId: "v1" })
    });
    assert.equal(unauthPut.status, 401);

    // Authenticated empty GET returns null workspace cleanly
    const initialGet = await api("/api/journal/resume-workspace", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(initialGet.status, 200);
    const initialBody = await initialGet.json();
    assert.equal(initialBody.workspace, null);

    // Authenticated invalid payload returns 400
    const badPut = await api("/api/journal/resume-workspace", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ versions: [] })
    });
    assert.equal(badPut.status, 400);

    // Authenticated valid PUT persists and GET reads back identically
    const sampleWorkspace = {
      masterLibrary: { basics: { name: "王振国" }, items: [{ id: "m1", title: "PhD" }], updatedAt: "2026-12-01T00:00:00Z" },
      versions: [{ id: "ver-1", title: "综合版", basics: { name: "王振国" }, sections: [] }],
      activeVersionId: "ver-1"
    };
    const saveRes = await api("/api/journal/resume-workspace", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify(sampleWorkspace)
    });
    assert.equal(saveRes.status, 200);
    const saveBody = await saveRes.json();
    assert.equal(saveBody.ok, true);
    assert.ok(saveBody.updatedAt);

    const loadedRes = await api("/api/journal/resume-workspace", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(loadedRes.status, 200);
    const loadedBody = await loadedRes.json();
    assert.equal(loadedBody.workspace.activeVersionId, "ver-1");
    assert.equal(loadedBody.workspace.masterLibrary.basics.name, "王振国");
  });

  await t.test("protects live-weather behind auth and resolves auto, gps, scene, edge-cf, and manual city modes", async () => {
    const unauth = await api("/api/journal/live-weather?mode=auto");
    assert.equal(unauth.status, 401);

    const autoRes = await api("/api/journal/live-weather?mode=auto", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(autoRes.status, 200);
    const autoData = await autoRes.json();
    assert.equal(autoData.ok, true);
    assert.equal(autoData.mode, "auto");
    assert.ok(["clear", "cloudy", "rain", "snow"].includes(autoData.fx));
    assert.equal(typeof autoData.detail, "string");
    assert.equal(typeof autoData.intensity, "number");

    const gpsRes = await api("/api/journal/live-weather?mode=gps&lat=30.2741&lon=120.1551", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(gpsRes.status, 200);
    const gpsData = await gpsRes.json();
    assert.equal(gpsData.source, "gps");
    assert.equal(gpsData.city, "杭州");

    const kyotoGpsRes = await api("/api/journal/live-weather?mode=gps&lat=35.0116&lon=135.7681", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(kyotoGpsRes.status, 200);
    const kyotoData = await kyotoGpsRes.json();
    assert.equal(kyotoData.source, "gps");
    assert.equal(kyotoData.city, "京都");

    const sceneRes = await api("/api/journal/live-weather?mode=scene&lat=46.0207&lon=7.7491&city=%E9%87%87%E5%B0%94%E9%A9%AC%E7%89%B9", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(sceneRes.status, 200);
    const sceneData = await sceneRes.json();
    assert.equal(sceneData.mode, "scene");
    assert.equal(sceneData.source, "scene");
    assert.equal(sceneData.city, "采尔马特");

    const clientIpAutoRes = await api("/api/journal/live-weather?mode=auto&lat=45.8038&lon=126.5349", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(clientIpAutoRes.status, 200);
    const clientIpAutoData = await clientIpAutoRes.json();
    assert.equal(clientIpAutoData.source, "client-ip-auto");
    assert.equal(clientIpAutoData.city, "哈尔滨");

    // Simulate Cloudflare Edge request.cf auto-location (Tokyo)
    const cfReq = new Request("https://zhenguowang.dpdns.org/api/journal/live-weather?mode=auto", {
      headers: { Cookie: sessionCookie }
    });
    Object.defineProperty(cfReq, "cf", {
      value: { latitude: "35.6762", longitude: "139.6503", city: "Tokyo", region: "Tokyo" }
    });
    const cfRes = await worker.fetch(cfReq, { ...ctx.env, RUNTIME_MODE: "test" });
    assert.equal(cfRes.status, 200);
    const cfData = await cfRes.json();
    assert.equal(cfData.source, "edge-auto");
    assert.equal(cfData.city, "东京");
    assert.equal(cfData.latitude, 35.6762);

    const prefRes = await api("/api/journal/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ weatherEnabled: true, weatherMode: "city", weatherCity: "北京", weatherLat: 39.9042, weatherLon: 116.4074 })
    });
    assert.equal(prefRes.status, 200);
    const prefData = await prefRes.json();
    assert.equal(prefData.preferences.weatherMode, "city");
    assert.equal(prefData.preferences.weatherCity, "北京");
  });

  await t.test("protects reader state behind auth and syncs e-book progress, bookmarks, and 4-color highlights", async () => {
    const unauth = await api("/api/journal/reader/state");
    assert.equal(unauth.status, 401);

    const bookKey = "原则";
    const upsertBook = await api(`/api/journal/reader/books/${encodeURIComponent(bookKey)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({
        bookTitle: "原则",
        author: "Ray Dalio",
        category: "思维模型",
        format: "epub",
        fileName: "principles.epub",
        fileSize: 2048000,
        locator: {
          cfi: "epubcfi(/6/8!/4/2/1:0)",
          fraction: 0.42,
          chapterLabel: "第二章 拥抱现实",
          pageLabel: "42%"
        },
        progressPct: 42.3,
        readingSeconds: 720,
        bookmarks: [
          {
            id: "bm-1",
            locator: "epubcfi(/6/8!/4/2/1:0)",
            chapter: "第二章 拥抱现实",
            pageLabel: "42%",
            excerpt: "痛苦+反思=进步"
          }
        ]
      })
    });
    assert.equal(upsertBook.status, 200);
    const savedBookData = await upsertBook.json();
    assert.equal(savedBookData.book.bookTitle, "原则");
    assert.equal(savedBookData.book.progressPct, 42.3);
    assert.equal(savedBookData.book.bookmarks.length, 1);

    const createHl = await api("/api/journal/reader/highlights", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({
        bookKey,
        locator: "epubcfi(/6/8!/4/2,/1:0,/1:12)",
        chapter: "第二章 拥抱现实",
        pageLabel: "42%",
        quote: "痛苦+反思=进步。",
        note: "每次科研实验失败后的复盘都能沉淀系统规律。",
        color: "cinnabar",
        style: "squiggly"
      })
    });
    assert.equal(createHl.status, 201);
    const { highlight } = await createHl.json();
    assert.equal(highlight.color, "cinnabar");
    assert.equal(highlight.style, "squiggly");

    const updateHl = await api(`/api/journal/reader/highlights/${encodeURIComponent(highlight.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({
        note: "更新后的阅读批注：结合海洋碳通量误差诊断实践。",
        color: "indigo",
        style: "highlight"
      })
    });
    assert.equal(updateHl.status, 200);
    const updatedHlData = await updateHl.json();
    assert.equal(updatedHlData.highlight.color, "indigo");
    assert.match(updatedHlData.highlight.note, /海洋碳通量/);

    const stateRes = await api("/api/journal/reader/state", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(stateRes.status, 200);
    const stateData = await stateRes.json();
    assert.equal(stateData.books.length, 1);
    assert.equal(stateData.highlights.length, 1);
    assert.equal(stateData.books[0].locator.chapterLabel, "第二章 拥抱现实");

    const delHl = await api(`/api/journal/reader/highlights/${encodeURIComponent(highlight.id)}`, {
      method: "DELETE",
      headers: { Cookie: sessionCookie }
    });
    assert.equal(delHl.status, 200);

    const finishBook = await api(`/api/journal/reader/books/${encodeURIComponent(bookKey)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ progressPct: 100 })
    });
    assert.equal(finishBook.status, 200);
    const finishedData = await finishBook.json();
    assert.equal(finishedData.book.status, "finished");
  });

  await t.test("enforces 1-RTT bootstrap contract, XSS photo filter, E2EE wipe guard, body size cap, cover omission, cascade delete & malformed URI 400", async () => {
    // 1. 1-RTT unauthenticated bootstrap returns gate discovery flags
    const unauthBoot = await api("/api/journal/bootstrap");
    assert.equal(unauthBoot.status, 401);
    const unauthData = await unauthBoot.json();
    assert.equal(unauthData.authenticated, false);
    assert.equal(unauthData.configured, true);
    assert.equal(typeof unauthData.googleQuickLoginEnabled, "boolean");

    // 2. 1-RTT authenticated bootstrap returns user + expiresAt + hides internal keys
    const authBoot = await api("/api/journal/bootstrap", { headers: { Cookie: sessionCookie } });
    assert.equal(authBoot.status, 200);
    const authData = await authBoot.json();
    assert.equal(authData.authenticated, true);
    assert.equal(authData.user.username, "layne");
    assert.ok(authData.expiresAt);
    assert.equal("siteAnalyticsConfig" in (authData.preferences || {}), false);

    // 3. Stored XSS filter blocks data:image/svg+xml in diary photos while keeping safe webp
    const xssDiaryRes = await api("/api/journal/diaries", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({
        diaryDate: "2026-12-07",
        title: "XSS Photo Filter Test",
        content: "Testing safe image filter",
        photos: [
          { id: "bad", dataUrl: "data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+", caption: "svg" },
          { id: "good", dataUrl: "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=", caption: "webp" }
        ]
      })
    });
    assert.equal(xssDiaryRes.status, 201);
    const xssDiary = (await xssDiaryRes.json()).diary;
    assert.equal(xssDiary.photos.length, 1);
    assert.equal(xssDiary.photos[0].id, "good");

    // 4. E2EE partial unlock wipe guard rejects { isLocked: false } without decrypted payload
    const lockedRes = await api("/api/journal/diaries", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({
        diaryDate: "2026-12-07",
        isLocked: true,
        encryptedBlob: { v: 1, salt: "c2FsdA==", iv: "aXY=", ct: "Y2lwaGVy" },
        wordCount: 42
      })
    });
    assert.equal(lockedRes.status, 201);
    const lockedId = (await lockedRes.json()).diary.id;
    const partialUnlock = await api(`/api/journal/diaries/${encodeURIComponent(lockedId)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ isLocked: false })
    });
    assert.equal(partialUnlock.status, 400);

    // 5. Decoded body size limit rejects >2 MB payloads even without Content-Length header
    const hugeRes = await api("/api/journal/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ entryDate: "2026-12-07", title: "A".repeat(2_100_000) })
    });
    assert.equal(hugeRes.status, 413);

    // 6. PUT /reader/books/:key omits coverDataUrl echo when cover wasn't modified
    const coverDataUrl = "data:image/jpeg;base64," + "A".repeat(8000);
    const bookCreate = await api("/api/journal/reader/books/cover-test", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ bookTitle: "Cover Test Book", coverDataUrl, progressPct: 10 })
    });
    assert.equal(bookCreate.status, 200);
    const bookTurn = await api("/api/journal/reader/books/cover-test", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ progressPct: 55 })
    });
    assert.equal(bookTurn.status, 200);
    const turnBody = await bookTurn.json();
    assert.equal("coverDataUrl" in turnBody.book, false);
    assert.equal(turnBody.book.progressPct, 55);
    // Verify coverDataUrl is still preserved in D1 on GET /reader/state
    const rState = await (await api("/api/journal/reader/state", { headers: { Cookie: sessionCookie } })).json();
    const persistedCover = rState.books.find((b) => b.bookKey === "cover-test")?.coverDataUrl;
    assert.equal(persistedCover, coverDataUrl);

    // 7. DELETE /entries/:id cascades child annotations
    const entRes = await api("/api/journal/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ entryDate: "2026-12-07", templateType: "daily", title: "Cascade Parent", grids: [{ id: "g1", prompt: "P", content: "Hello world" }] })
    });
    assert.equal(entRes.status, 201);
    const entId = (await entRes.json()).entry.id;
    const annRes = await api("/api/journal/annotations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionCookie },
      body: JSON.stringify({ entryId: entId, content: "Child note" })
    });
    assert.equal(annRes.status, 201);
    const delEnt = await api(`/api/journal/entries/${encodeURIComponent(entId)}`, {
      method: "DELETE",
      headers: { Cookie: sessionCookie }
    });
    assert.equal(delEnt.status, 200);
    const afterBoot = await (await api("/api/journal/bootstrap", { headers: { Cookie: sessionCookie } })).json();
    assert.equal(afterBoot.annotations.filter((a) => a.entryId === entId).length, 0);

    // 8. Malformed percent-encoding returns graceful 400 instead of 500
    const badUri = await api("/api/journal/entries/%ZZ", {
      method: "DELETE",
      headers: { Cookie: sessionCookie }
    });
    assert.equal(badUri.status, 400);
  });

  await t.test("logout clears session cookie cleanly", async () => {
    const logout = await api("/api/journal/auth/logout", {
      method: "POST",
      headers: { Cookie: sessionCookie }
    });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get("set-cookie") || "", /Max-Age=0/);
  });

  await t.test("strict single-origin CORS allows configured origin and blocks untrusted origins", async () => {
    const env = { ALLOWED_ORIGIN: "https://zhenguowang.dpdns.org", RUNTIME_MODE: "cloudflare-d1" };
    const allowedPreflight = await worker.fetch(
      new Request("https://journal-api.zhenguowang.dpdns.org/api/journal/health", {
        method: "OPTIONS",
        headers: { Origin: "https://zhenguowang.dpdns.org" }
      }),
      env
    );
    assert.equal(allowedPreflight.status, 204);
    assert.equal(allowedPreflight.headers.get("access-control-allow-origin"), "https://zhenguowang.dpdns.org");
    assert.equal(allowedPreflight.headers.get("access-control-allow-credentials"), "true");
    assert.match(allowedPreflight.headers.get("access-control-allow-headers") || "", /X-Book-Filename/i);
    assert.match(allowedPreflight.headers.get("access-control-expose-headers") || "", /X-Book-Filename/i);

    const blockedPreflight = await worker.fetch(
      new Request("https://journal-api.zhenguowang.dpdns.org/api/journal/health", {
        method: "OPTIONS",
        headers: { Origin: "https://evil-attacker.example" }
      }),
      env
    );
    assert.equal(blockedPreflight.status, 403);
    assert.equal(blockedPreflight.headers.get("access-control-allow-origin"), null);

    const allowedGet = await worker.fetch(
      new Request("https://journal-api.zhenguowang.dpdns.org/api/journal/health", {
        method: "GET",
        headers: { Origin: "https://zhenguowang.dpdns.org" }
      }),
      env
    );
    assert.equal(allowedGet.status, 200);
    assert.equal(allowedGet.headers.get("access-control-allow-origin"), "https://zhenguowang.dpdns.org");
    assert.equal(allowedGet.headers.get("access-control-allow-credentials"), "true");
  });
});

test("Google OAuth, Calendar, Drive Mirror, Two-Way Diary Pull & E-Book Vault Suite", async (t) => {
  const driveFiles = new Map();
  let nextId = 1;
  let mockProfile = {
    sub: "google-owner-sub-001",
    email: "owner@example.com",
    name: "Zhenguo Wang",
    picture: "https://lh3.googleusercontent.com/a/avatar"
  };
  const createdCalEvents = [];

  const mockGoogleFetch = async (urlStr, opts = {}) => {
    const url = new URL(urlStr);
    const method = (opts.method || "GET").toUpperCase();

    if (url.hostname === "oauth2.googleapis.com" && url.pathname === "/token") {
      return new Response(
        JSON.stringify({
          access_token: "mock-access-token-v1",
          refresh_token: "mock-refresh-token-v1",
          expires_in: 3600,
          scope: "openid email profile https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/drive.file"
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.hostname === "oauth2.googleapis.com" && url.pathname === "/revoke") {
      return new Response("", { status: 200 });
    }
    if (url.hostname === "www.googleapis.com" && url.pathname === "/oauth2/v3/userinfo") {
      return new Response(JSON.stringify(mockProfile), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "www.googleapis.com" && url.pathname.startsWith("/calendar/v3/calendars/primary/events")) {
      if (method === "POST") {
        const body = JSON.parse(opts.body);
        const created = { id: `gcal_${nextId++}`, status: "confirmed", htmlLink: "https://calendar.google.com/event", ...body };
        createdCalEvents.push(created);
        return new Response(JSON.stringify(created), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response(
        JSON.stringify({
          items: [
            {
              id: "ev-1",
              summary: "海洋碳汇组会汇报",
              location: "复旦江湾环境楼",
              status: "confirmed",
              start: { dateTime: "2026-12-02T14:00:00+08:00" },
              end: { dateTime: "2026-12-02T15:30:00+08:00" },
              colorId: "9"
            },
            ...createdCalEvents
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.hostname === "www.googleapis.com" && url.pathname === "/drive/v3/files") {
      if (method === "GET") {
        const q = url.searchParams.get("q") || "";
        const files = [...driveFiles.values()].filter((f) => {
          if (q.includes("application/vnd.google-apps.folder")) {
            const nm = q.match(/name = '([^']+)'/)?.[1];
            return f.mimeType === "application/vnd.google-apps.folder" && (!nm || f.name === nm);
          }
          const parentId = q.match(/'([^']+)' in parents/)?.[1];
          return parentId ? (f.parents || []).includes(parentId) : true;
        });
        return new Response(JSON.stringify({ files }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (method === "POST") {
        const meta = JSON.parse(opts.body);
        const id = `gd_${nextId++}`;
        const rec = { id, ...meta, modifiedTime: new Date().toISOString() };
        driveFiles.set(id, rec);
        return new Response(JSON.stringify(rec), { status: 200, headers: { "Content-Type": "application/json" } });
      }
    }
    if (url.hostname === "www.googleapis.com" && url.pathname.startsWith("/upload/drive/v3/files")) {
      const existingId = url.pathname.match(/^\/upload\/drive\/v3\/files\/([^/]+)$/)?.[1] || null;
      const id = existingId || `gd_${nextId++}`;
      const rawBytes = opts.body instanceof Uint8Array ? opts.body : new Uint8Array(await new Response(opts.body).arrayBuffer());
      const rawStr = new TextDecoder().decode(rawBytes);
      const boundary = (opts.headers["Content-Type"] || "").match(/boundary=([^\s;]+)/)?.[1] || "";
      const parts = rawStr.split(`--${boundary}`);
      const metaRaw = (parts[1] || "").split("\r\n\r\n")[1] || "{}";
      const meta = JSON.parse(metaRaw.trim());
      // Extract exact binary slice between second part header end and closing boundary
      const marker = new TextEncoder().encode("\r\n\r\n");
      let hits = 0;
      let binStart = 0;
      for (let i = 0; i < rawBytes.length - 3; i++) {
        if (rawBytes[i] === 13 && rawBytes[i + 1] === 10 && rawBytes[i + 2] === 13 && rawBytes[i + 3] === 10) {
          hits++;
          if (hits === 2) {
            binStart = i + 4;
            break;
          }
        }
      }
      const tailLen = new TextEncoder().encode(`\r\n--${boundary}--`).length;
      const contentBytes = rawBytes.slice(binStart, Math.max(binStart, rawBytes.length - tailLen));
      const prev = driveFiles.get(id) || {};
      const rec = {
        ...prev,
        id,
        name: meta.name || prev.name,
        mimeType: meta.mimeType || prev.mimeType,
        parents: meta.parents || prev.parents || [],
        modifiedTime: new Date().toISOString(),
        _bytes: contentBytes
      };
      driveFiles.set(id, rec);
      return new Response(JSON.stringify({ id: rec.id, name: rec.name, modifiedTime: rec.modifiedTime }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.hostname === "www.googleapis.com" && url.pathname.startsWith("/drive/v3/files/") && url.searchParams.get("alt") === "media") {
      const id = url.pathname.split("/").pop();
      const rec = driveFiles.get(id);
      if (!rec) return new Response("Not Found", { status: 404 });
      return new Response(rec._bytes, { status: 200, headers: { "Content-Type": rec.mimeType || "application/octet-stream" } });
    }
    return new Response("Mock route not found: " + urlStr, { status: 404 });
  };

  const ctx = await startLocalServer({
    port: 0,
    dbPath: ":memory:",
    username: "layne",
    password: "SuperSecureTestPassword#2026",
    googleClientId: "mock-google-client-id.apps.googleusercontent.com",
    googleClientSecret: "mock-google-client-secret-xyz",
    googleFetch: mockGoogleFetch
  });
  t.after(async () => ctx.close());

  const api = (pathname, opts = {}) => fetch(`${ctx.baseUrl}${pathname}`, { redirect: "manual", ...opts });

  // Unauthenticated endpoints blocked
  const unauthStatus = await api("/api/journal/google/status");
  assert.equal(unauthStatus.status, 401);

  // Sign in as owner
  const loginRes = await api("/api/journal/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Real-IP": "198.51.100.77" },
    body: JSON.stringify({ username: "layne", password: "SuperSecureTestPassword#2026" })
  });
  assert.equal(loginRes.status, 200);
  const sessionCookie = extractCookie(loginRes.headers.get("set-cookie"));

  // OAuth bind flow with double-submit state + nonce cookie
  const startRes = await api("/api/journal/google/auth-start?intent=bind", {
    headers: { Cookie: sessionCookie }
  });
  assert.equal(startRes.status, 302);
  const locUrl = new URL(startRes.headers.get("location"));
  const stateParam = locUrl.searchParams.get("state");
  const nonceCookie = extractCookie(startRes.headers.get("set-cookie"));
  assert.ok(stateParam && nonceCookie.startsWith("google_oauth_nonce="));

  // Forged callback without matching nonce cookie must fail cleanly
  const badCb = await api(`/api/journal/google/callback?code=fake&state=${stateParam}`);
  assert.match(await badCb.text(), /google=state_invalid/);

  // Re-initiate valid bind & complete callback
  const startRes2 = await api("/api/journal/google/auth-start?intent=bind", {
    headers: { Cookie: sessionCookie }
  });
  const state2 = new URL(startRes2.headers.get("location")).searchParams.get("state");
  const nonce2 = extractCookie(startRes2.headers.get("set-cookie"));
  const okCb = await api(`/api/journal/google/callback?code=valid_code&state=${state2}`, {
    headers: { Cookie: `${sessionCookie}; ${nonce2}` }
  });
  assert.equal(okCb.status, 200);
  assert.match(await okCb.text(), /google=connected/);

  // Status returns connected account and NEVER leaks raw tokens
  const stRes = await api("/api/journal/google/status", { headers: { Cookie: sessionCookie } });
  const stData = await stRes.json();
  assert.equal(stData.connected, true);
  assert.equal(stData.account.email, "owner@example.com");
  assert.equal(JSON.stringify(stData).includes("mock-access-token"), false);

  // Calendar: read day events + create MIT event + read month density
  const evRes = await api("/api/journal/google/calendar/events?date=2026-12-02", {
    headers: { Cookie: sessionCookie }
  });
  assert.equal(evRes.status, 200);
  const evData = await evRes.json();
  assert.equal(evData.events.length, 1);
  assert.equal(evData.events[0].summary, "海洋碳汇组会汇报");
  assert.equal(evData.events[0].startTimeLabel, "14:00");

  const createEv = await api("/api/journal/google/calendar/events", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
    body: JSON.stringify({
      summary: "明日 MIT · 核对南大洋通量残差",
      date: "2026-12-03",
      startTime: "09:30",
      durationMinutes: 90,
      kind: "mit"
    })
  });
  assert.equal(createEv.status, 201);

  const densityRes = await api("/api/journal/google/calendar/month-density?month=2026-12", {
    headers: { Cookie: sessionCookie }
  });
  const densityData = await densityRes.json();
  assert.equal(densityData.countsByDate["2026-12-02"], 1);
  assert.equal(densityData.countsByDate["2026-12-03"], 1);

  // Create plain diary + wax-sealed E2EE diary -> Drive sync-all skips locked diary
  await api("/api/journal/diaries", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
    body: JSON.stringify({
      diaryDate: "2026-12-02",
      title: "冬日书房夜读",
      content: "今晚细雨微凉，读完《活着》第六章。",
      moodColor: "tianqing"
    })
  });
  await api("/api/journal/diaries", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
    body: JSON.stringify({
      diaryDate: "2026-12-02",
      isLocked: true,
      encryptedBlob: { v: 1, salt: "abc", iv: "def", ct: "CIPHER_SECRET_TEXT" },
      wordCount: 40
    })
  });

  const syncAllRes = await api("/api/journal/google/drive/sync-all", {
    method: "POST",
    headers: { Cookie: sessionCookie }
  });
  assert.equal(syncAllRes.status, 200);
  const syncAllData = await syncAllRes.json();
  assert.equal(syncAllData.syncedDiaries, 1);
  assert.equal(syncAllData.skippedLockedDiaries, 1);

  // Two-way Diary Pull from Google Drive imports a Markdown diary edited externally
  const diaryFolder = [...driveFiles.values()].find((f) => f.name === "Diary");
  assert.ok(diaryFolder);
  const extId = "gd_ext_diary_99";
  driveFiles.set(extId, {
    id: extId,
    name: "2026-12-02-obsidian-note.md",
    mimeType: "text/markdown",
    parents: [diaryFolder.id],
    modifiedTime: new Date(Date.now() + 5000).toISOString(),
    _bytes: new TextEncoder().encode("---\ndate: \"2026-12-02\"\ntitle: \"云盘双向随笔\"\ntags: [\"云盘\"]\n---\n\n# 云盘双向随笔\n\n在手机 Google Drive 中直接写下的一段思考。\n")
  });
  const pullRes = await api("/api/journal/google/drive/pull-diaries", {
    method: "POST",
    headers: { Cookie: sessionCookie }
  });
  const pullData = await pullRes.json();
  assert.equal(pullData.importedCount, 1);
  assert.ok(pullData.diaries.some((d) => d.title === "云盘双向随笔"));

  // Phase 2 E-Book Cloud Vault: Upload binary EPUB -> reader/state exposes driveFileId -> Download exact bytes
  await api("/api/journal/reader/books/huozhe", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
    body: JSON.stringify({ bookTitle: "活着", author: "余华", format: "epub", fileName: "huozhe.epub" })
  });
  const bookPayload = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x11, 0x22, 0x33, 0x44]);
  const upBook = await api("/api/journal/google/drive/books/huozhe?fileName=huozhe.epub", {
    method: "POST",
    headers: { "Content-Type": "application/epub+zip", Cookie: sessionCookie },
    body: bookPayload
  });
  assert.equal(upBook.status, 200);
  const upBookData = await upBook.json();
  assert.ok(upBookData.driveFileId);

  const readerState = await (await api("/api/journal/reader/state", { headers: { Cookie: sessionCookie } })).json();
  assert.equal(readerState.books[0].driveFileId, upBookData.driveFileId);

  const dlBook = await api("/api/journal/google/drive/books/huozhe", {
    headers: { Cookie: sessionCookie }
  });
  assert.equal(dlBook.status, 200);
  const dlBytes = new Uint8Array(await dlBook.arrayBuffer());
  assert.deepEqual(Array.from(dlBytes), Array.from(bookPayload));

  // Google Quick Login is automatically enabled as soon as a Google account is bound!
  const healthAfterBind = await (await api("/api/journal/health")).json();
  assert.equal(healthAfterBind.googleQuickLoginEnabled, true);
  assert.equal("email" in healthAfterBind, false); // Zero PII leak on unauthenticated /health

  // Multi-space next redirect: Resume Studio (/resume/) + unauthorized rejection returns to /resume/?google=unauthorized
  const qStart = await api("/api/journal/google/auth-start?intent=login&next=%2Fresume%2F");
  assert.equal(qStart.status, 302);
  const qState = new URL(qStart.headers.get("location")).searchParams.get("state");
  const qNonce = extractCookie(qStart.headers.get("set-cookie"));

  // Unauthorized Google user must be rejected back to /resume/?google=unauthorized
  mockProfile = { sub: "stranger-sub-999", email: "stranger@evil.example", name: "Stranger" };
  const rejectLogin = await api(`/api/journal/google/callback?code=c&state=${qState}`, {
    headers: { Cookie: qNonce }
  });
  const rejectHtml = await rejectLogin.text();
  assert.match(rejectHtml, /\/resume\/\?google=unauthorized/);

  // Cancelled OAuth from Homepage (/) redirects back to /?google=cancelled
  const qStartHomeCancel = await api("/api/journal/google/auth-start?intent=login&next=%2F");
  const qStateHomeCancel = new URL(qStartHomeCancel.headers.get("location")).searchParams.get("state");
  const qNonceHomeCancel = extractCookie(qStartHomeCancel.headers.get("set-cookie"));
  const cancelRes = await api(`/api/journal/google/callback?error=access_denied&state=${qStateHomeCancel}`, {
    headers: { Cookie: qNonceHomeCancel }
  });
  assert.match(await cancelRes.text(), /\/\?google=cancelled/);

  // Open-redirect attack in `next` parameter is strictly sanitized back to /journal/
  mockProfile = { sub: "google-owner-sub-001", email: "owner@example.com", name: "Zhenguo Wang" };
  const qStartEvil = await api("/api/journal/google/auth-start?intent=login&next=https%3A%2F%2Fevil.example%2Fphish");
  const qStateEvil = new URL(qStartEvil.headers.get("location")).searchParams.get("state");
  const qNonceEvil = extractCookie(qStartEvil.headers.get("set-cookie"));
  const evilCb = await api(`/api/journal/google/callback?code=c&state=${qStateEvil}`, {
    headers: { Cookie: qNonceEvil }
  });
  const evilHtml = await evilCb.text();
  assert.equal(evilHtml.includes("evil.example"), false);
  assert.match(evilHtml, /\/journal\//);

  // Bound owner Google account logging in from /resume/ gets valid session cookie & redirects to /resume/
  const qStart2 = await api("/api/journal/google/auth-start?intent=login&next=%2Fresume%2F");
  const qState2 = new URL(qStart2.headers.get("location")).searchParams.get("state");
  const qNonce2 = extractCookie(qStart2.headers.get("set-cookie"));
  const okLogin = await api(`/api/journal/google/callback?code=c&state=${qState2}`, {
    headers: { Cookie: qNonce2 }
  });
  assert.equal(okLogin.status, 200);
  const okLoginHtml = await okLogin.text();
  assert.match(okLoginHtml, /\/resume\//);
  const setCookies = okLogin.headers.getSetCookie ? okLogin.headers.getSetCookie().join(";") : (okLogin.headers.get("set-cookie") || "");
  assert.match(setCookies, /journal_session=/);

  // Explicit opt-out disables Google Quick Login cleanly
  await api("/api/journal/google/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
    body: JSON.stringify({ allowGoogleQuickLogin: false })
  });
  const healthDisabled = await (await api("/api/journal/health")).json();
  assert.equal(healthDisabled.googleQuickLoginEnabled, false);
  const blockedStart = await api("/api/journal/google/auth-start?intent=login&next=%2F");
  assert.equal(blockedStart.status, 403);

  // Re-enable cleanly
  await api("/api/journal/google/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
    body: JSON.stringify({ allowGoogleQuickLogin: true })
  });
  const healthReenabled = await (await api("/api/journal/health")).json();
  assert.equal(healthReenabled.googleQuickLoginEnabled, true);

  // Disconnect cleans up cleanly
  const discRes = await api("/api/journal/google/disconnect", {
    method: "POST",
    headers: { Cookie: sessionCookie }
  });
  assert.equal(discRes.status, 200);
  const stAfter = await (await api("/api/journal/google/status", { headers: { Cookie: sessionCookie } })).json();
  assert.equal(stAfter.connected, false);
  const healthAfterDisc = await (await api("/api/journal/health")).json();
  assert.equal(healthAfterDisc.googleQuickLoginEnabled, false);
});

test("Sliding 14-day session renewal refreshes remembered tokens with <7d left, leaves 24h tokens untouched", async () => {
  const secret = "sliding-session-test-secret-0123456789abcdef";
  const env = {
    DB: {
      prepare() {
        return {
          bind() { return this; },
          async first() { return null; },
          async all() { return { results: [] }; },
          async run() { return { success: true }; }
        };
      }
    },
    JOURNAL_USERNAME: "layne",
    JOURNAL_PASSWORD_HASH: "a".repeat(64),
    JOURNAL_PASSWORD_SALT: "0123456789abcdef0123456789abcdef",
    SESSION_SECRET: secret,
    RUNTIME_MODE: "test"
  };

  async function mintToken(iatOffsetSec, ttlSec) {
    const now = Math.floor(Date.now() / 1000);
    const payload = { sub: "layne", iat: now + iatOffsetSec, exp: now + iatOffsetSec + ttlSec, v: 1 };
    const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(encoded)));
    return `${encoded}.${Buffer.from(sig).toString("base64url")}`;
  }

  // Case 1: 14-day remembered token that is 10 days old (4 days left < 7d threshold) -> MUST slide/renew!
  const agingRemembered = await mintToken(-10 * 86400, 14 * 86400);
  const resRenew = await worker.fetch(
    new Request("http://127.0.0.1:8788/api/journal/health", {
      headers: { Cookie: `journal_session=${agingRemembered}` }
    }),
    env
  );
  assert.equal(resRenew.status, 200);
  assert.equal((await resRenew.json()).authenticated, true);
  assert.match(resRenew.headers.get("set-cookie") || "", /journal_session=/);
  assert.match(resRenew.headers.get("set-cookie") || "", /Max-Age=1209600/);

  // Case 2: Fresh 14-day remembered token (13 days left) -> NO redundant Set-Cookie
  const freshRemembered = await mintToken(-1 * 86400, 14 * 86400);
  const resFresh = await worker.fetch(
    new Request("http://127.0.0.1:8788/api/journal/health", {
      headers: { Cookie: `journal_session=${freshRemembered}` }
    }),
    env
  );
  assert.equal(resFresh.headers.get("set-cookie"), null);

  // Case 3: Short 24h non-remembered token (6 hours left) -> MUST NOT silently extend!
  const shortSession = await mintToken(-18 * 3600, 24 * 3600);
  const resShort = await worker.fetch(
    new Request("http://127.0.0.1:8788/api/journal/health", {
      headers: { Cookie: `journal_session=${shortSession}` }
    }),
    env
  );
  assert.equal(resShort.status, 200);
  assert.equal((await resShort.json()).authenticated, true);
  assert.equal(resShort.headers.get("set-cookie"), null);
});

test("Daily Expression Studio — Bearer Ingest, Auth Isolation, Progress & Habit Stamp", async (t) => {
  const ingestToken = "test-expression-ingest-token-0123456789abcdef";
  const ctx = await startLocalServer({
    port: 0,
    dbPath: ":memory:",
    username: "layne",
    password: "SuperSecureTestPassword#2026",
    extraEnv: { EXPRESSION_INGEST_TOKEN: ingestToken }
  });
  t.after(async () => {
    await ctx.close();
  });

  const api = (pathname, opts = {}) => fetch(`${ctx.baseUrl}${pathname}`, opts);

  // 1. Unauthenticated browser fetch is blocked
  const unauthGet = await api("/api/journal/expression/issues");
  assert.equal(unauthGet.status, 401);

  // 2. Wrong Bearer token is rejected on /ingest
  const badIngest = await api("/api/journal/expression/ingest", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer wrong-token-value"
    },
    body: JSON.stringify({ issueNum: 1, issueDate: "2026-12-23", title: "测试期" })
  });
  assert.equal(badIngest.status, 401);

  // 3. Valid Bearer token ingests an issue cleanly
  const okIngest = await api("/api/journal/expression/ingest", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ingestToken}`
    },
    body: JSON.stringify({
      issueNum: 1,
      issueDate: "2026-12-23",
      title: "管理不是盯人",
      themeCategory: "职场管理",
      stageLabel: "脚手架模仿期（第 1/14 天）",
      weeklyFocus: "少说口头禅",
      dailyPattern: "表面看是……但真正的问题在于……",
      articles: [{ kind: "commentary", title: "示例评论", paragraphs: [{ tag: "发生了啥", text: "测试段落" }] }],
      drills: [{ id: "d_retell", step: "练 01", title: "三句话复述" }]
    })
  });
  assert.equal(okIngest.status, 200);
  const ingData = await okIngest.json();
  assert.equal(ingData.ok, true);
  assert.equal(ingData.summary.totalIssues, 1);
  assert.equal(ingData.summary.latestIssue.completed, false);

  // 4. Login as owner and verify bootstrap carries expressionSummary + issues list loads
  const loginRes = await api("/api/journal/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "layne", password: "SuperSecureTestPassword#2026" })
  });
  assert.equal(loginRes.status, 200);
  const cookie = extractCookie(loginRes.headers.get("set-cookie"));

  const boot = await (await api("/api/journal/bootstrap", { headers: { Cookie: cookie } })).json();
  assert.equal(boot.expressionSummary.totalIssues, 1);
  assert.equal(boot.expressionSummary.latestIssue.issueNum, 1);

  const listRes = await (await api("/api/journal/expression/issues", { headers: { Cookie: cookie } })).json();
  assert.equal(listRes.issues.length, 1);
  assert.equal(listRes.issues[0].title, "管理不是盯人");

  // 5. Patch progress + stamp completion auto-creates habit_expression and logs today
  const progRes = await api("/api/journal/expression/issues/1/progress", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      checklist: { d_retell: true, weekly_focus_done: true },
      addSavedKey: "pattern_1",
      completed: true,
      logDate: "2026-12-27"
    })
  });
  assert.equal(progRes.status, 200);
  const progData = await progRes.json();
  assert.equal(progData.issue.completed, true);
  assert.equal(progData.issue.checklist.d_retell, true);
  assert.deepEqual(progData.issue.savedKeys, ["pattern_1"]);
  assert.equal(progData.habit.id, "habit_expression");
  assert.equal(progData.habitLog.logDate, "2026-12-27");
  assert.equal(progData.habitLog.completed, true);

  // 6. Re-ingesting the same issueNum updates content WITHOUT wiping user progress/completion
  const reIngest = await api("/api/journal/expression/ingest", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ingestToken}`
    },
    body: JSON.stringify({
      issueNum: 1,
      issueDate: "2026-12-23",
      title: "管理不是盯人（修订版）",
      dailyPattern: "表面看是……但真正的问题在于……"
    })
  });
  assert.equal(reIngest.status, 200);
  const afterList = await (await api("/api/journal/expression/issues", { headers: { Cookie: cookie } })).json();
  assert.equal(afterList.issues[0].title, "管理不是盯人（修订版）");
  assert.equal(afterList.issues[0].completed, true);
  assert.equal(afterList.issues[0].checklist.d_retell, true);
  assert.deepEqual(afterList.issues[0].savedKeys, ["pattern_1"]);
});
