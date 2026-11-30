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
