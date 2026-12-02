import test from "node:test";
import assert from "node:assert/strict";
import { startLocalServer } from "../dev-server.mjs";

function extractCookie(setCookieHeader) {
  if (!setCookieHeader) return "";
  const raw = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  return raw.split(";")[0];
}

const SAMPLE_VERSION = {
  id: "ver_test_1",
  title: "科研院所申请版",
  updatedAt: "2026-12-02T00:00:00.000Z",
  themeConfig: {
    templateId: "academic",
    primaryColor: "#1E3A5F",
    fontFamily: "sans",
    fontSize: 13,
    lineHeight: 1.45,
    pagePadding: 14,
    sectionGap: 14,
    locale: "zh"
  },
  basics: {
    name: "测试候选人",
    label: "海洋与大气科学",
    email: "candidate@example.edu.cn",
    phone: "138-0000-0000",
    location: "上海"
  },
  sections: [
    {
      id: "sec_1",
      type: "education",
      title: "教育背景",
      enabled: true,
      items: [
        {
          id: "item_1",
          title: "示例大学",
          subtitle: "博士研究生",
          dateRange: "2022 - 2026",
          description: ["研究方向：**海洋碳汇**与时空建模。"],
          enabled: true
        }
      ]
    }
  ]
};

test("Resume Controllable Share Links & Workspace Snapshots/Applications Suite", async (t) => {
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

  // 1. Owner share management endpoints require authentication
  const unauthList = await api("/api/journal/resume-shares");
  assert.equal(unauthList.status, 401);

  const unauthCreate = await api("/api/journal/resume-shares", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label: "x", version: SAMPLE_VERSION })
  });
  assert.equal(unauthCreate.status, 401);

  // 2. Login as owner
  const loginRes = await api("/api/journal/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "layne",
      password: "SuperSecureTestPassword#2026",
      remember: false
    })
  });
  assert.equal(loginRes.status, 200);
  const cookie = extractCookie(loginRes.headers.get("set-cookie"));
  assert.ok(cookie);

  // 3. Create public share link (no password)
  const createRes = await api("/api/journal/resume-shares", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      label: "导师审阅版",
      version: SAMPLE_VERSION,
      redacted: false,
      allowPrint: true,
      expiresInDays: 7
    })
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.ok, true);
  assert.ok(created.share.token.length >= 16);
  assert.equal(created.share.viewsCount, 0);

  // 4. Unauthenticated recipient views share link twice -> viewsCount increments to 2
  const pub1 = await api(`/api/journal/resume-share/${created.share.token}`);
  assert.equal(pub1.status, 200);
  const pub1Data = await pub1.json();
  assert.equal(pub1Data.requiresPassword, false);
  assert.equal(pub1Data.version.title, "科研院所申请版");
  assert.equal(pub1Data.viewsCount, 1);

  const pub2 = await api(`/api/journal/resume-share/${created.share.token}`);
  assert.equal(pub2.status, 200);
  const pub2Data = await pub2.json();
  assert.equal(pub2Data.viewsCount, 2);

  // 5. Create passcode-protected share link
  const lockedCreate = await api("/api/journal/resume-shares", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      label: "加密内推版",
      version: SAMPLE_VERSION,
      password: "fudan2026",
      redacted: true,
      allowPrint: false,
      expiresInDays: 3
    })
  });
  assert.equal(lockedCreate.status, 201);
  const locked = await lockedCreate.json();
  assert.equal(locked.share.hasPassword, true);

  // GET locked share returns metadata only, zero version leak
  const lockedMetaRes = await api(`/api/journal/resume-share/${locked.share.token}`);
  assert.equal(lockedMetaRes.status, 200);
  const lockedMeta = await lockedMetaRes.json();
  assert.equal(lockedMeta.requiresPassword, true);
  assert.equal(lockedMeta.version, undefined);

  // Wrong passcode -> 403
  const wrongUnlock = await api(`/api/journal/resume-share/${locked.share.token}/unlock`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "wrong-password" })
  });
  assert.equal(wrongUnlock.status, 403);

  // Correct passcode -> 200 + version payload
  const okUnlock = await api(`/api/journal/resume-share/${locked.share.token}/unlock`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "fudan2026" })
  });
  assert.equal(okUnlock.status, 200);
  const unlockedData = await okUnlock.json();
  assert.equal(unlockedData.requiresPassword, false);
  assert.equal(unlockedData.allowPrint, false);
  assert.equal(unlockedData.redacted, true);
  assert.equal(unlockedData.viewsCount, 1);
  assert.equal(unlockedData.version.basics.name, "测试候选人");

  // 6. Owner lists shares and sees accurate analytics
  const listRes = await api("/api/journal/resume-shares", {
    headers: { Cookie: cookie }
  });
  assert.equal(listRes.status, 200);
  const listData = await listRes.json();
  assert.equal(listData.shares.length, 2);
  const firstSummary = listData.shares.find((s) => s.token === created.share.token);
  assert.equal(firstSummary.viewsCount, 2);
  assert.ok(firstSummary.lastViewedAt);

  // 7. Revoke link -> public endpoint immediately returns 404
  const revokeRes = await api(`/api/journal/resume-shares/${created.share.token}`, {
    method: "DELETE",
    headers: { Cookie: cookie }
  });
  assert.equal(revokeRes.status, 200);

  const afterRevoke = await api(`/api/journal/resume-share/${created.share.token}`);
  assert.equal(afterRevoke.status, 404);

  // 8. Resume workspace round-trips snapshots & applications
  const saveWs = await api("/api/journal/resume-workspace", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      schemaVersion: 1,
      masterLibrary: { basics: SAMPLE_VERSION.basics, items: [], updatedAt: SAMPLE_VERSION.updatedAt },
      versions: [SAMPLE_VERSION],
      activeVersionId: SAMPLE_VERSION.id,
      snapshots: [
        {
          id: "snap_1",
          versionId: SAMPLE_VERSION.id,
          versionTitle: SAMPLE_VERSION.title,
          label: "初稿里程碑",
          createdAt: "2026-12-02T00:00:00.000Z",
          version: SAMPLE_VERSION
        }
      ],
      applications: [
        {
          id: "app_1",
          company: "中科院大气物理所",
          role: "助理研究员",
          status: "interview",
          versionId: SAMPLE_VERSION.id,
          versionTitle: SAMPLE_VERSION.title,
          matchScore: 86,
          updatedAt: "2026-12-02T00:00:00.000Z"
        }
      ]
    })
  });
  assert.equal(saveWs.status, 200);

  const getWs = await api("/api/journal/resume-workspace", {
    headers: { Cookie: cookie }
  });
  assert.equal(getWs.status, 200);
  const wsData = await getWs.json();
  assert.equal(wsData.workspace.snapshots.length, 1);
  assert.equal(wsData.workspace.snapshots[0].label, "初稿里程碑");
  assert.equal(wsData.workspace.applications.length, 1);
  assert.equal(wsData.workspace.applications[0].company, "中科院大气物理所");
});
