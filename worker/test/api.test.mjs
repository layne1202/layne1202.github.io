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

  await t.test("protects live-weather behind auth and resolves auto, gps, and manual city modes", async () => {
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

    const gpsRes = await api("/api/journal/live-weather?mode=gps&lat=30.2741&lon=120.1551", {
      headers: { Cookie: sessionCookie }
    });
    assert.equal(gpsRes.status, 200);
    const gpsData = await gpsRes.json();
    assert.equal(gpsData.source, "gps");
    assert.equal(gpsData.city, "杭州");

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
