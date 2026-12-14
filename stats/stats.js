(function () {
  "use strict";

  const SSO = window.SanctuarySSO || null;
  const API_BASE = (SSO && SSO.API_BASE) || "/api/journal";
  const DARK_STORAGE_KEY = "homepage-dark-mode";
  const IGNORE_KEY = "site-analytics-ignore";

  const SECTION_LABELS = {
    about: "简介 About",
    education: "教育背景",
    research: "研究方向",
    news: "最新动态",
    publications: "代表论文",
    projects: "科研项目",
    skills: "专业技能",
    awards: "荣誉奖项",
    activities: "学术活动",
    interests: "科研之外",
    contact: "联系方式"
  };

  const EVENT_LABELS = {
    pub_doi: "论文 DOI",
    pub_dataset: "数据集下载",
    pub_copy: "引用复制",
    email_copy: "邮箱复制",
    social_click: "学术外链",
    feedback_yes: "觉得有帮助",
    lightbox: "图表放大",
    outbound: "外部链接"
  };

  const state = {
    range: "30d",
    geoTab: "countries",
    countryFilter: "",
    searchQuery: "",
    data: null
  };

  const $ = (id) => document.getElementById(id);

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatNum(n) {
    return Number(n || 0).toLocaleString("en-US");
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}m ${String(r).padStart(2, "0")}s`;
  }

  function formatBeijingTime(iso) {
    if (!iso) return "--";
    try {
      const d = new Date(iso);
      const bj = new Date(d.getTime() + 8 * 3600 * 1000);
      return bj.toISOString().slice(5, 16).replace("T", " ");
    } catch (_) {
      return String(iso).slice(5, 16).replace("T", " ");
    }
  }

  function countryName(code) {
    if (window.VisitorMap && typeof window.VisitorMap.getCountryName === "function") {
      return window.VisitorMap.getCountryName(code, "zh");
    }
    return code || "未知";
  }

  let toastTimer = null;
  function showToast(msg, ms = 2200) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      el.hidden = true;
    }, ms);
  }

  async function apiFetch(path, options = {}) {
    const res = await fetch(API_BASE + path, {
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      },
      ...options
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (_) {}
    return { ok: res.ok, status: res.status, data };
  }

  function showAuthGate() {
    $("auth-gate").hidden = false;
    $("dashboard-shell").hidden = true;
  }

  function showDashboard() {
    $("auth-gate").hidden = true;
    $("dashboard-shell").hidden = false;
  }

  async function loadDashboard() {
    const res = await apiFetch(`/analytics?range=${encodeURIComponent(state.range)}`);
    if (res.status === 401) {
      showAuthGate();
      return;
    }
    if (!res.ok || !res.data) {
      showToast(res.data?.error || "加载统计数据失败");
      return;
    }
    state.data = res.data;
    renderAll();
  }

  function renderAll() {
    const d = state.data;
    if (!d) return;

    // 1. KPIs
    const k = d.kpis || {};
    $("kpi-pv").textContent = formatNum(k.pv);
    $("kpi-pv-sub").textContent = `今日 +${formatNum(k.todayPv)} · 历史累计 ${formatNum(k.totalAllTimePv)}`;
    $("kpi-uv").textContent = formatNum(k.uv);
    $("kpi-uv-sub").textContent = `新访客占比 ${k.newVisitorRate || 0}% · 今日 ${formatNum(k.todayUv)}`;
    $("kpi-geo").textContent = `${formatNum(k.countriesCount)} 国/区`;
    $("kpi-geo-sub").textContent = `覆盖 ${formatNum(k.citiesCount)} 座城市`;
    $("kpi-dur").textContent = formatDuration(k.avgDurationSec);
    $("kpi-dur-sub").textContent = `平均阅读深度 ${k.avgDepth || 0}%`;
    $("kpi-events").textContent = formatNum(k.totalEvents);
    $("kpi-events-sub").textContent = `${formatNum(k.feedbackYes)} 位访客点击「有帮助」`;

    // 2. Global Map
    if (window.VisitorMap && typeof window.VisitorMap.render === "function") {
      window.VisitorMap.render($("dash-map"), {
        points: d.mapPoints || [],
        lang: "zh",
        mode: "dashboard",
        showHome: true,
        onSelectCountry: (code) => {
          state.countryFilter = state.countryFilter === code ? "" : code;
          renderCountryFilterChip();
          renderRecentVisits();
        }
      });
    }
    renderCountryFilterChip();

    // 3. Trend chart + 24h distribution
    renderTrendChart(d.dailySeries || []);
    renderHourlyBars(d.hourlyDistribution || []);

    // 4. Geo rank + ASN Orgs + Sources & Referrers
    renderGeoRank();
    renderOrgRank(d.topOrgs || []);
    renderSourcesAndReferrers(d.topSources || [], d.topReferrers || []);

    // 5. Academic events + Reading Funnel + Tech
    renderAcademicEvents(d.academicEvents || { byType: {}, topItems: [] });
    renderFunnelAndTech(d.sectionFunnel || [], d.techBreakdown || {});

    // 6. Recent visits table
    renderRecentVisits();

    // 7. Config checkboxes & ignore status
    const cfg = d.config || {};
    $("cfg-public-counter").checked = cfg.showPublicCounter !== false;
    $("cfg-public-map").checked = cfg.showPublicMap !== false;
    $("cfg-track-org").checked = cfg.trackOrg !== false;
    renderIgnoreStatus();
  }

  function renderCountryFilterChip() {
    const chip = $("map-filter-chip");
    const label = $("map-filter-label");
    if (!state.countryFilter) {
      chip.hidden = true;
      return;
    }
    label.textContent = `筛选：${countryName(state.countryFilter)} (${state.countryFilter})`;
    chip.hidden = false;
  }

  function renderTrendChart(series) {
    const el = $("trend-chart");
    if (!series.length) {
      el.innerHTML = `<div class="empty-note">当前时间范围暂无访问趋势数据</div>`;
      return;
    }
    const w = 460;
    const h = 175;
    const padL = 32;
    const padR = 12;
    const padT = 18;
    const padB = 26;
    const innerW = w - padL - padR;
    const innerH = h - padT - padB;
    const maxVal = Math.max(4, ...series.map((s) => Math.max(s.pv, s.uv)));
    const stepX = series.length > 1 ? innerW / (series.length - 1) : innerW;

    const coordsPv = series.map((s, i) => [
      padL + (series.length > 1 ? i * stepX : innerW / 2),
      padT + innerH - (s.pv / maxVal) * innerH
    ]);
    const coordsUv = series.map((s, i) => [
      padL + (series.length > 1 ? i * stepX : innerW / 2),
      padT + innerH - (s.uv / maxVal) * innerH
    ]);

    const pvLine = coordsPv.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    const uvLine = coordsUv.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    const areaPath =
      `${pvLine} L${coordsPv[coordsPv.length - 1][0].toFixed(1)},${(padT + innerH).toFixed(1)} ` +
      `L${coordsPv[0][0].toFixed(1)},${(padT + innerH).toFixed(1)} Z`;

    const gridLines = [0, 0.5, 1]
      .map((frac) => {
        const y = padT + innerH * (1 - frac);
        const label = Math.round(maxVal * frac);
        return `<line class="trend-grid" x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}"></line>
                <text class="trend-axis-label" x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end">${label}</text>`;
      })
      .join("");

    const xTicks = [0, Math.floor((series.length - 1) / 2), series.length - 1]
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .map((idx) => {
        const x = coordsPv[idx][0];
        return `<text class="trend-axis-label" x="${x.toFixed(1)}" y="${h - 6}" text-anchor="middle">${series[idx].date.slice(5)}</text>`;
      })
      .join("");

    const dots = coordsPv
      .map((p, idx) => `<circle class="trend-dot" data-idx="${idx}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${series.length > 35 ? 2.1 : 3.1}"></circle>`)
      .join("");

    const last = series[series.length - 1];
    el.innerHTML = `
      <div class="trend-tooltip" id="trend-tip">${last.date} · PV ${last.pv} · UV ${last.uv}</div>
      <svg class="trend-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="trendAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.28"></stop>
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.01"></stop>
          </linearGradient>
        </defs>
        ${gridLines}
        <path class="trend-area" d="${areaPath}"></path>
        <path class="trend-pv" d="${pvLine}"></path>
        <path class="trend-uv" d="${uvLine}"></path>
        ${dots}
        ${xTicks}
      </svg>
    `;

    const tip = $("trend-tip");
    el.querySelectorAll(".trend-dot").forEach((dot) => {
      const idx = Number(dot.getAttribute("data-idx"));
      const item = series[idx];
      if (!item) return;
      dot.addEventListener("mouseenter", () => {
        tip.textContent = `${item.date} · PV ${item.pv} · UV ${item.uv}`;
      });
    });
  }

  function renderHourlyBars(hourly) {
    const el = $("hourly-bars");
    const maxVal = Math.max(1, ...hourly);
    let peakHour = 0;
    let peakCount = 0;
    hourly.forEach((v, h) => {
      if (v > peakCount) {
        peakCount = v;
        peakHour = h;
      }
    });
    $("peak-hour-label").textContent = peakCount > 0
      ? `高峰 ${String(peakHour).padStart(2, "0")}:00 (${peakCount})`
      : "";

    el.innerHTML = hourly
      .map((val, h) => {
        const pct = Math.max(6, Math.round((val / maxVal) * 100));
        const isHot = val > 0 && val >= maxVal * 0.72;
        return `<div class="hour-bar${isHot ? " is-hot" : ""}" style="height:${pct}%" title="${String(h).padStart(2, "0")}:00 - ${val} 次访问"></div>`;
      })
      .join("");
  }

  function renderGeoRank() {
    const d = state.data;
    const el = $("geo-rank-list");
    if (!d) return;
    const rows = state.geoTab === "cities" ? (d.topCities || []) : (d.topCountries || []);
    if (!rows.length) {
      el.innerHTML = `<div class="empty-note">暂无地理分布记录</div>`;
      return;
    }
    const maxV = Math.max(1, rows[0].visits);
    el.innerHTML = rows
      .slice(0, 10)
      .map((r) => {
        const pct = Math.round((r.visits / maxV) * 100);
        const label = state.geoTab === "cities"
          ? `${escapeHtml(r.city)} · ${escapeHtml(countryName(r.country))}`
          : `${escapeHtml(countryName(r.country))} <span class="muted-note">(${escapeHtml(r.country)})</span>`;
        return `
          <div class="rank-item">
            <span class="rank-bar" style="width:${pct}%"></span>
            <span class="rank-label">${label}</span>
            <span class="rank-val">${formatNum(r.visits)} PV / ${formatNum(r.uv)} UV</span>
          </div>`;
      })
      .join("");
  }

  function renderOrgRank(orgs) {
    const el = $("org-rank-list");
    if (!orgs.length) {
      el.innerHTML = `<div class="empty-note">暂无机构网络记录（Cloudflare 部署后将自动识别高校与科研院所 ASN）</div>`;
      return;
    }
    const maxV = Math.max(1, orgs[0].visits);
    el.innerHTML = orgs
      .slice(0, 10)
      .map((o) => {
        const pct = Math.round((o.visits / maxV) * 100);
        const badge = o.isAcademic ? `<span class="acad-badge">科研/高校</span>` : "";
        return `
          <div class="rank-item" title="${escapeHtml(o.org)}">
            <span class="rank-bar" style="width:${pct}%"></span>
            <span class="rank-label">${badge}<span>${escapeHtml(o.org)}</span></span>
            <span class="rank-val">${formatNum(o.visits)}</span>
          </div>`;
      })
      .join("");
  }

  function renderSourcesAndReferrers(sources, referrers) {
    const srcWrap = $("source-tags-wrap");
    if (sources.length) {
      srcWrap.innerHTML = sources
        .map((s) => `<span class="source-chip">?src=${escapeHtml(s.source)} · ${formatNum(s.visits)}</span>`)
        .join("");
    } else {
      srcWrap.innerHTML = `<span class="muted-note" style="font-size:0.78rem;">尚无 ?src= 渠道访问，可在下方生成简历/会议追踪链接</span>`;
    }

    const refEl = $("referrer-rank-list");
    if (!referrers.length) {
      refEl.innerHTML = `<div class="empty-note">暂无来源记录</div>`;
      return;
    }
    const maxV = Math.max(1, referrers[0].visits);
    refEl.innerHTML = referrers
      .slice(0, 7)
      .map((r) => {
        const pct = Math.round((r.visits / maxV) * 100);
        const label = r.host === "direct" ? "直接打开 / 邮件 / 书签" : r.host;
        return `
          <div class="rank-item">
            <span class="rank-bar" style="width:${pct}%"></span>
            <span class="rank-label">${escapeHtml(label)}</span>
            <span class="rank-val">${formatNum(r.visits)}</span>
          </div>`;
      })
      .join("");
  }

  function renderAcademicEvents(evData) {
    const byType = evData.byType || {};
    const chipTypes = ["pub_doi", "pub_dataset", "pub_copy", "email_copy", "social_click", "feedback_yes"];
    $("event-summary-chips").innerHTML = chipTypes
      .map((t) => `<span class="event-chip">${EVENT_LABELS[t] || t} <strong>${formatNum(byType[t] || 0)}</strong></span>`)
      .join("");

    const items = evData.topItems || [];
    const listEl = $("event-rank-list");
    if (!items.length) {
      listEl.innerHTML = `<div class="empty-note">当前时间范围尚无点击或互动记录</div>`;
      return;
    }
    const maxV = Math.max(1, items[0].count);
    listEl.innerHTML = items
      .slice(0, 10)
      .map((it) => {
        const pct = Math.round((it.count / maxV) * 100);
        const typeLabel = EVENT_LABELS[it.eventType] || it.eventType;
        return `
          <div class="rank-item" title="${escapeHtml(it.targetLabel)}">
            <span class="rank-bar" style="width:${pct}%"></span>
            <span class="rank-label"><span class="acad-badge">${escapeHtml(typeLabel)}</span><span>${escapeHtml(it.targetLabel)}</span></span>
            <span class="rank-val">${formatNum(it.count)}</span>
          </div>`;
      })
      .join("");
  }

  function renderFunnelAndTech(funnel, tech) {
    const fEl = $("funnel-list");
    fEl.innerHTML = funnel
      .map((f) => `
        <div class="funnel-row">
          <span class="funnel-name">${escapeHtml(SECTION_LABELS[f.section] || f.section)}</span>
          <div class="funnel-track"><div class="funnel-fill" style="width:${f.rate}%"></div></div>
          <span class="funnel-pct">${f.rate}%</span>
        </div>`)
      .join("");

    const total = Math.max(1, state.data?.kpis?.pv || 1);
    const renderBox = (title, arr, mapName) => {
      const lines = (arr || [])
        .slice(0, 4)
        .map((x) => {
          const pct = Math.round((x.count / total) * 100);
          return `<div class="tech-line"><span>${escapeHtml(mapName ? mapName(x.name) : x.name)}</span><span>${pct}%</span></div>`;
        })
        .join("") || `<div class="muted-note">--</div>`;
      return `<div class="tech-box"><h4>${title}</h4>${lines}</div>`;
    };

    $("tech-strips").innerHTML =
      renderBox("设备形态", tech.devices, (n) => ({ desktop: "桌面端", mobile: "移动端", tablet: "平板" }[n] || n)) +
      renderBox("主页语言", tech.langs, (n) => (n === "zh" ? "中文" : "English")) +
      renderBox("浏览模式", tech.themes, (n) => (n === "dark" ? "暗黑模式" : "浅色模式"));
  }

  function renderRecentVisits() {
    const tbody = $("visits-tbody");
    const visits = state.data?.recentVisits || [];
    const q = state.searchQuery.trim().toLowerCase();

    const filtered = visits.filter((v) => {
      if (state.countryFilter && v.country !== state.countryFilter) return false;
      if (!q) return true;
      const hay = [
        v.country,
        countryName(v.country),
        v.city,
        v.region,
        v.org,
        v.referrerHost,
        v.sourceTag,
        v.browser,
        v.os
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-note">没有符合筛选条件的来访记录</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((v) => {
        const place = v.city ? `${escapeHtml(v.city)}, ${escapeHtml(countryName(v.country))}` : escapeHtml(countryName(v.country));
        const orgHtml = v.org ? escapeHtml(v.org) : `<span class="muted-note">--</span>`;
        const refParts = [];
        if (v.sourceTag) refParts.push(`<span class="ev-pill">?src=${escapeHtml(v.sourceTag)}</span>`);
        if (v.referrerHost) refParts.push(`<span>${escapeHtml(v.referrerHost)}</span>`);
        if (!refParts.length) refParts.push(`<span class="muted-note">直接访问</span>`);

        const evBadges = (v.events || [])
          .map((e) => `<span class="ev-pill${e.type === "feedback_yes" ? " is-yes" : ""}" title="${escapeHtml(e.label)}">${escapeHtml(EVENT_LABELS[e.type] || e.type)}</span>`)
          .join("") || `<span class="muted-note">—</span>`;

        return `
          <tr>
            <td class="cell-mono">${formatBeijingTime(v.createdAt)}${v.isDemo ? '<span class="cell-sub">演示样本</span>' : ""}</td>
            <td><strong>${place}</strong><span class="cell-sub">${v.isNewVisitor ? "首次来访" : "回访"}</span></td>
            <td>${orgHtml}</td>
            <td>${refParts.join(" ")}</td>
            <td>${escapeHtml(v.device)} · ${escapeHtml(v.browser)}<span class="cell-sub">${escapeHtml(v.os)} · ${v.lang === "zh" ? "中文" : "EN"} · ${v.theme === "dark" ? "暗黑" : "浅色"}</span></td>
            <td class="cell-mono">${v.maxDepth}% · ${formatDuration(v.durationSec)}<span class="cell-sub">至 ${escapeHtml(SECTION_LABELS[v.maxSection] || v.maxSection)}</span></td>
            <td>${evBadges}</td>
          </tr>`;
      })
      .join("");
  }

  function renderIgnoreStatus() {
    let ignored = false;
    try {
      ignored = localStorage.getItem(IGNORE_KEY) === "1";
    } catch (_) {}
    $("ignore-status-text").textContent = ignored
      ? "当前浏览器状态：已开启屏蔽（你访问主页不会被计入访客数）"
      : "当前浏览器状态：未写入本地屏蔽（登录后仍会由服务端自动排除）";
    $("btn-toggle-ignore").textContent = ignored ? "取消本机屏蔽" : "开启本机屏蔽";
  }

  async function saveConfig() {
    const payload = {
      showPublicCounter: $("cfg-public-counter").checked,
      showPublicMap: $("cfg-public-map").checked,
      trackOrg: $("cfg-track-org").checked
    };
    const res = await apiFetch("/analytics/config", {
      method: "PUT",
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      showToast("展示与隐私配置已保存并同步至主页");
    } else {
      showToast(res.data?.error || "保存配置失败");
    }
  }

  function updateSrcPreview() {
    const raw = ($("src-tag-input").value || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
    const url = raw ? `https://zhenguowang.dpdns.org/?src=${raw}` : "https://zhenguowang.dpdns.org/";
    $("src-preview-url").textContent = url;
    return url;
  }

  function bindEvents() {
    // Login form
    $("login-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const errEl = $("login-error");
      const btn = $("login-submit");
      errEl.hidden = true;
      btn.disabled = true;
      btn.textContent = "验证中…";
      try {
        const res = await apiFetch("/auth/login", {
          method: "POST",
          body: JSON.stringify({
            username: $("login-username").value.trim(),
            password: $("login-password").value,
            remember: $("login-remember").checked
          })
        });
        if (!res.ok) {
          errEl.textContent = res.data?.error || "登录失败，请检查账号或密码。";
          errEl.hidden = false;
          return;
        }
        $("login-password").value = "";
        SSO?.broadcastLogin();
        showDashboard();
        await loadDashboard();
      } catch (_) {
        errEl.textContent = "网络异常，无法连接观测台接口。";
        errEl.hidden = false;
      } finally {
        btn.disabled = false;
        btn.textContent = "验证进入观测台";
      }
    });

    // Range switcher
    document.querySelectorAll(".range-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.range = btn.dataset.range || "30d";
        document.querySelectorAll(".range-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        loadDashboard();
      });
    });

    // Geo tabs
    document.querySelectorAll("[data-geo-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.geoTab = btn.dataset.geoTab || "countries";
        document.querySelectorAll("[data-geo-tab]").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderGeoRank();
      });
    });

    // Map country filter clear
    $("map-filter-clear").addEventListener("click", () => {
      state.countryFilter = "";
      renderCountryFilterChip();
      renderRecentVisits();
    });

    // Search
    $("visit-search").addEventListener("input", (ev) => {
      state.searchQuery = ev.target.value || "";
      renderRecentVisits();
    });

    // Refresh / Theme / Logout
    $("btn-refresh").addEventListener("click", () => {
      loadDashboard().then(() => showToast("数据已刷新", 1400));
    });

    $("btn-theme").addEventListener("click", () => {
      const dark = document.documentElement.classList.toggle("dark-mode");
      try {
        localStorage.setItem(DARK_STORAGE_KEY, dark ? "1" : "0");
      } catch (_) {}
    });

    $("btn-logout").addEventListener("click", async () => {
      try {
        await apiFetch("/auth/logout", { method: "POST" });
      } catch (_) {}
      state.data = null;
      SSO?.broadcastLogout();
      showAuthGate();
      refreshGoogleLoginUi();
      showToast("已安全退出并锁定全部空间");
    });

    // UTM / ?src= Builder
    $("src-tag-input").addEventListener("input", updateSrcPreview);
    document.querySelectorAll("[data-src-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("src-tag-input").value = btn.dataset.srcPreset || "";
        updateSrcPreview();
      });
    });
    $("btn-copy-src").addEventListener("click", async () => {
      const url = updateSrcPreview();
      try {
        await navigator.clipboard.writeText(url);
        showToast("已复制带渠道标记的主页链接");
      } catch (_) {
        showToast(url);
      }
    });

    // Config switches
    ["cfg-public-counter", "cfg-public-map", "cfg-track-org"].forEach((id) => {
      $(id).addEventListener("change", saveConfig);
    });

    // Local ignore toggle
    $("btn-toggle-ignore").addEventListener("click", () => {
      try {
        const next = localStorage.getItem(IGNORE_KEY) !== "1";
        if (next) localStorage.setItem(IGNORE_KEY, "1");
        else localStorage.removeItem(IGNORE_KEY);
        renderIgnoreStatus();
        showToast(next ? "已开启本机访问屏蔽" : "已取消本机访问屏蔽");
      } catch (_) {}
    });

    // Exports (fetch + Blob ensures cross-subdomain cookies & clean filename)
    const downloadExport = async (format) => {
      try {
        const res = await fetch(`${API_BASE}/analytics/export?format=${format}`, {
          credentials: "include"
        });
        if (!res.ok) {
          showToast("导出失败，请重新登录后再试");
          return;
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
        a.href = url;
        a.download = format === "csv" ? `homepage-visits-${today}.csv` : `homepage-analytics-${today}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        showToast(`已导出 ${format.toUpperCase()} 文件`);
      } catch (_) {
        showToast("导出失败，请检查网络连接");
      }
    };
    $("btn-export-csv").addEventListener("click", () => downloadExport("csv"));
    $("btn-export-json").addEventListener("click", () => downloadExport("json"));

    // Clear controls
    const clearAction = async (scope, label) => {
      if (!window.confirm(`确认执行「${label}」吗？此操作不可撤销。`)) return;
      const res = await apiFetch("/analytics/clear", {
        method: "POST",
        body: JSON.stringify({ confirm: true, scope })
      });
      if (res.ok) {
        showToast(`已完成${label}（清理 ${res.data?.deletedVisits || 0} 条访问）`);
        await loadDashboard();
      } else {
        showToast(res.data?.error || "清理失败");
      }
    };
    $("btn-clear-demo").addEventListener("click", () => clearAction("demo", "清理演示样本"));
    $("btn-clear-today").addEventListener("click", () => clearAction("today", "清理今日访问记录"));
    $("btn-clear-all").addEventListener("click", () => clearAction("all", "清空全部统计数据"));

    // Unified 4-Space SSO Dropdown Switcher
    const spaceBtn = $("stats-space-btn");
    const spaceMenu = $("stats-space-menu");
    const setSpaceOpen = (open) => {
      if (!spaceBtn || !spaceMenu) return;
      const isOpen = Boolean(open);
      spaceMenu.hidden = !isOpen;
      spaceBtn.setAttribute("aria-expanded", String(isOpen));
    };
    if (spaceBtn && spaceMenu) {
      spaceBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        setSpaceOpen(spaceMenu.hidden);
      });
      document.addEventListener("click", (ev) => {
        if (!spaceMenu.hidden && !spaceMenu.contains(ev.target) && !spaceBtn.contains(ev.target)) {
          setSpaceOpen(false);
        }
      });
      document.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape" && !spaceMenu.hidden) setSpaceOpen(false);
      });
    }
  }

  function applyGoogleLoginUi(enabled, passkeyEnabled = false) {
    const wrap = $("stats-google-wrap");
    const btn = $("stats-google-btn");
    if (btn && SSO) btn.href = SSO.getGoogleLoginUrl("/stats/");
    if (wrap) wrap.hidden = !Boolean(enabled);
    const pkWrap = $("stats-passkey-wrap");
    const pkBtn = $("stats-passkey-btn");
    const sec = window.WithNanaSecurity;
    if (pkWrap && sec) {
      const canPk = Boolean(sec.isPasskeySupported?.() && !sec.isWeChatBrowser?.() && (passkeyEnabled || sec.hasLocalPasskeyHint?.()));
      pkWrap.hidden = !canPk;
      if (canPk && pkBtn && !pkBtn.dataset.pkBound) {
        pkBtn.dataset.pkBound = "1";
        pkBtn.addEventListener("click", async () => {
          const errEl = $("login-error");
          if (errEl) errEl.hidden = true;
          const orig = pkBtn.innerHTML;
          pkBtn.disabled = true;
          pkBtn.textContent = "等待面容 ID / 通行密钥验证…";
          const r = await sec.loginWithPasskey();
          if (r.ok && r.data?.ok) {
            if (!r.data.isOwner) {
              pkBtn.disabled = false;
              pkBtn.innerHTML = orig;
              if (errEl) {
                errEl.textContent = "该通行密钥仅限千里暖居与运动间使用。";
                errEl.hidden = false;
              }
              return;
            }
            SSO?.broadcastLogin?.();
            showDashboard();
            await loadDashboard();
            return;
          }
          pkBtn.disabled = false;
          pkBtn.innerHTML = orig;
          if (errEl) {
            errEl.textContent = r.error || "通行密钥验证未完成，请重试。";
            errEl.hidden = false;
          }
        });
      }
    }
  }

  function refreshGoogleLoginUi() {
    apiFetch("/health")
      .then((h) => {
        if (h.ok && h.data) applyGoogleLoginUi(h.data.googleQuickLoginEnabled, h.data.passkeyEnabled);
      })
      .catch(() => {});
  }

  async function init() {
    bindEvents();
    updateSrcPreview();

    SSO?.subscribe({
      onLogout: () => {
        state.data = null;
        showAuthGate();
        const errEl = $("login-error");
        if (errEl) {
          errEl.textContent = "已在其他空间退出登录，观测台已同步锁定。";
          errEl.hidden = false;
        }
        refreshGoogleLoginUi();
      },
      onLogin: async () => {
        if (!$("dashboard-shell").hidden) return;
        try {
          const h = await apiFetch("/health");
          if (h.ok && h.data?.authenticated) {
            showDashboard();
            await loadDashboard();
          }
        } catch (_) {}
      }
    });

    const googleStatus = SSO ? SSO.consumeGoogleAuthStatus() : { code: "", errorMessage: "" };

    try {
      const h = await apiFetch("/health");
      if (h.ok && h.data) {
        applyGoogleLoginUi(h.data.googleQuickLoginEnabled, h.data.passkeyEnabled);
      }
      if (h.ok && h.data?.authenticated) {
        showDashboard();
        await loadDashboard();
        return;
      }
    } catch (_) {}
    showAuthGate();
    if (googleStatus.errorMessage) {
      const errEl = $("login-error");
      if (errEl) {
        errEl.textContent = googleStatus.errorMessage;
        errEl.hidden = false;
      }
    }
  }

  init();
})();
