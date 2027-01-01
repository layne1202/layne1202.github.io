/**
 * Sanctuary Craft — Curated 11-Feature Study Room Interactive Engine
 * Modular extension cleanly layered atop StudyDiaryBridge, StudyDiary & StudyAtelier.
 */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const bridge = () => window.StudyDiaryBridge;
  const diaryApi = () => window.StudyDiary;
  const atelier = () => window.StudyAtelier;

  function getBeijingTodayStr() {
    return bridge()?.getTodayStr?.() || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function isActiveDiaryEncrypted() {
    const api = diaryApi();
    const dState = api?.dState;
    if (!dState) return false;
    if (dState.isLocked) return true;
    if (dState.activeDiaryId && typeof api.getDiaries === "function") {
      const hit = api.getDiaries().find((d) => d.id === dState.activeDiaryId);
      if (hit?.isLocked) return true;
    }
    return false;
  }

  const lockedBookmarksMem = new Map();
  const lockedMarginNotesMem = new Map();
  let stopDiaryVoiceFn = null;

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  function formatInlineWikiLinks(text) {
    return escapeHtml(text).replace(
      /\[\[([^\]]+)\]\]/g,
      (_, target) => `<button class="wikilink-chip" type="button" data-wikilink="${target}">[[${target}]]</button>`
    );
  }

  /* ============================================================================
     1. LATE-NIGHT CLOSING RITUAL (深夜「休馆闭灯」晚安仪式)
     ============================================================================ */
  const GOODNIGHT_POEMS = [
    "「万籁归寂处，心灯留待晓风开。」",
    "「案头书卷已合，今夜且与月色同眠。」",
    "「未竟之事交给明日，此刻只管安然歇息。」",
    "「灯熄而意未散，明晨自会续写新章。」"
  ];

  function openGoodnightRitual() {
    const veil = $("goodnight-ritual-veil");
    if (!veil) return;

    // Close open corner popovers cleanly
    ["ambient-light-popover", "study-desk-popover", "vinyl-mixer-popover"].forEach((id) => {
      const el = $(id);
      if (el) el.hidden = true;
    });
    $("desk-lamp-fixture-dock")?.classList.remove("is-hud-open");

    // 1. Extinguish burning incense gently
    bridge()?.stopIncenseIfBurning?.();
    // 2. Dim desk lamp smoothly into moonlit twilight
    atelier()?.setLampPowerExternal?.(false);
    // 3. Soft singing-bowl whisper if audio active
    bridge()?.studySoundscape?.playSoftChime?.();

    const st = bridge()?.state || {};
    const todayStr = getBeijingTodayStr();
    const lunarInfo = diaryApi()?.getLunarAndSolar?.(todayStr);
    const lunarLabel = typeof lunarInfo === "string" ? lunarInfo : lunarInfo?.lunar || "";
    const lunarPhase = atelier()?.computeLunarPhase?.(new Date());

    const todayEntry = (st.entries || []).find((e) => e.entryDate === todayStr);
    const todayDiaries = (diaryApi()?.getDiaries?.() || []).filter((d) => d.diaryDate === todayStr);
    const totalWords =
      (todayEntry?.wordCount || 0) + todayDiaries.reduce((sum, d) => sum + (d.wordCount || 0), 0);

    const habits = (st.habits || []).filter((h) => !h.archived);
    const activeHabitIds = new Set(habits.map((h) => h.id));
    const doneToday = (st.habitLogs || []).filter(
      (l) => l.logDate === todayStr && l.completed && activeHabitIds.has(l.habitId)
    ).length;

    const mitGrid = (todayEntry?.grids || []).find((g) => /明日|锚点|MIT/i.test(g.prompt || ""));
    const mitText = (mitGrid?.content || "").trim();

    const dateLine = $("goodnight-date-line");
    if (dateLine) {
      dateLine.textContent = `${todayStr}${lunarLabel ? ` · ${lunarLabel}` : ""} · 深夜休馆封卷`;
    }
    const lunarLine = $("goodnight-lunar-line");
    if (lunarLine && lunarPhase) {
      lunarLine.textContent = `窗外今夜${lunarPhase.name}（光照 ${Math.round(lunarPhase.illumination * 100)}%），书房已归静谧`;
    }
    const statsRow = $("goodnight-stats-row");
    if (statsRow) {
      statsRow.innerHTML = `
        <span class="goodnight-stat-pill">今日落墨 ${totalWords.toLocaleString()} 字</span>
        <span class="goodnight-stat-pill">日课印章 ${doneToday}/${habits.length}</span>
        <span class="goodnight-stat-pill">台灯已熄 · 沉香已收</span>
      `;
    }
    const mitBox = $("goodnight-mit-box");
    if (mitBox) {
      if (mitText) {
        mitBox.hidden = false;
        mitBox.innerHTML = `<strong>明日锚点已置案头</strong>${escapeHtml(mitText.slice(0, 140))}`;
      } else {
        mitBox.hidden = true;
      }
    }
    const poemEl = $("goodnight-poem");
    if (poemEl) {
      const bjDay = bridge()?.getStudyClockNow?.().day || new Date(Date.now() + 8 * 3600 * 1000).getUTCDate();
      const idx = bjDay % GOODNIGHT_POEMS.length;
      poemEl.textContent = GOODNIGHT_POEMS[idx];
    }

    veil.hidden = false;
    window.StudySeal?.refreshAllLiveSeals?.();
    window.requestAnimationFrame(() => veil.classList.add("is-open"));
  }

  function closeGoodnightRitual(relightLamp = false) {
    const veil = $("goodnight-ritual-veil");
    if (!veil || veil.hidden) return;
    veil.classList.remove("is-open");
    if (relightLamp) {
      atelier()?.setLampPowerExternal?.(true);
      bridge()?.showToast?.("已轻启复古台灯，欢迎重返书房 ✦", 1600);
    }
    window.setTimeout(() => {
      veil.hidden = true;
    }, 520);
  }

  function initGoodnightRitual() {
    document.querySelectorAll("[data-goodnight-trigger]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openGoodnightRitual();
      });
    });
    $("goodnight-reopen-btn")?.addEventListener("click", () => closeGoodnightRitual(true));
    $("goodnight-dismiss-btn")?.addEventListener("click", () => closeGoodnightRitual(false));
    $("goodnight-ritual-veil")?.addEventListener("click", (ev) => {
      if (ev.target === $("goodnight-ritual-veil")) closeGoodnightRitual(false);
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && $("goodnight-ritual-veil") && !$("goodnight-ritual-veil").hidden) {
        closeGoodnightRitual(false);
      }
    });
  }

  /* ============================================================================
     2. SILK BOOKMARK RIBBON & DIRECT DIARY VOICE DICTATION (丝绸书签带 & 语音落墨)
     ============================================================================ */
  const BOOKMARKS_KEY = "study-silk-bookmarks-v1";

  function getActiveDiaryKey() {
    const dState = diaryApi()?.dState;
    if (dState?.activeDiaryId) return `id:${dState.activeDiaryId}`;
    const dt = dState?.selectedDate || $("diary-date-input")?.value || bridge()?.getTodayStr?.() || "today";
    return `date:${dt}`;
  }

  function syncSilkRibbonUi() {
    const ribbon = $("diary-silk-ribbon");
    const tip = $("diary-silk-ribbon-tip");
    if (!ribbon) return;
    const key = getActiveDiaryKey();
    const bm = isActiveDiaryEncrypted()
      ? lockedBookmarksMem.get(key)
      : loadJson(BOOKMARKS_KEY, {})[key];
    const pinned = Boolean(bm && typeof bm.offset === "number");
    ribbon.classList.toggle("is-pinned", pinned);
    ribbon.setAttribute("aria-pressed", String(pinned));
    if (tip) {
      tip.textContent = pinned
        ? `书签：${bm.snippet || "已夹段落"}（点此定位 · 右键摘下）`
        : "点击在此段落夹入丝绸书签";
    }
  }

  function initSilkBookmarkRibbon() {
    const ribbon = $("diary-silk-ribbon");
    if (!ribbon) return;

    const pinCurrentPosition = () => {
      const ta = $("diary-content-input");
      const val = ta?.value || "";
      const pos = ta ? (ta.selectionStart ?? val.length) : 0;
      const start = Math.max(0, pos - 6);
      const rawSnippet = val.slice(start, start + 20).replace(/\s+/g, " ").trim() || "正文起笔处";
      const key = getActiveDiaryKey();
      const entry = {
        offset: pos,
        snippet: rawSnippet.length > 14 ? `${rawSnippet.slice(0, 14)}…` : rawSnippet,
        pinnedAt: Date.now()
      };
      if (isActiveDiaryEncrypted()) {
        // Zero-knowledge invariant: NEVER write unlocked E2EE diary snippets to plaintext localStorage!
        lockedBookmarksMem.set(key, entry);
      } else {
        const map = loadJson(BOOKMARKS_KEY, {});
        map[key] = entry;
        saveJson(BOOKMARKS_KEY, map);
      }
      syncSilkRibbonUi();
      bridge()?.showToast?.(`已夹入丝绸书签「${entry.snippet}」✦`, 1700);
    };

    const unpinBookmark = () => {
      const key = getActiveDiaryKey();
      if (isActiveDiaryEncrypted()) {
        lockedBookmarksMem.delete(key);
      } else {
        const map = loadJson(BOOKMARKS_KEY, {});
        delete map[key];
        saveJson(BOOKMARKS_KEY, map);
      }
      syncSilkRibbonUi();
      bridge()?.showToast?.("已摘下丝绸书签", 1300);
    };

    ribbon.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const key = getActiveDiaryKey();
      const bm = isActiveDiaryEncrypted()
        ? lockedBookmarksMem.get(key)
        : loadJson(BOOKMARKS_KEY, {})[key];
      if (!bm || ev.shiftKey) {
        pinCurrentPosition();
        return;
      }
      const ta = $("diary-content-input");
      if (!ta) return;
      const curPos = ta.selectionStart ?? 0;
      const targetPos = Math.min(ta.value.length, Math.max(0, bm.offset));
      if (Math.abs(curPos - targetPos) <= 2 && document.activeElement === ta) {
        unpinBookmark();
        return;
      }
      ta.focus();
      ta.setSelectionRange(targetPos, targetPos);
      ta.scrollIntoView({ behavior: "smooth", block: "center" });
      bridge()?.showToast?.(`已滑回书签处「${bm.snippet}」（再点可摘下）`, 1800);
    });

    ribbon.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      unpinBookmark();
    });

    window.addEventListener("study:diary-loaded", syncSilkRibbonUi);
    syncSilkRibbonUi();
  }

  function initDiaryVoiceDictation() {
    const btn = $("diary-voice-btn");
    const label = $("diary-voice-label");
    if (!btn) return;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    let recognition = null;
    let isListening = false;

    const stopListening = () => {
      isListening = false;
      btn.classList.remove("is-listening");
      btn.setAttribute("aria-pressed", "false");
      if (label) label.textContent = "语音落墨";
      if (recognition) {
        try {
          recognition.abort?.();
          recognition.stop?.();
        } catch {}
        recognition = null;
      }
    };
    stopDiaryVoiceFn = stopListening;

    btn.addEventListener("click", () => {
      if (!SpeechRec) {
        bridge()?.showToast?.("当前浏览器暂不支持语音识别，建议使用 Chrome / Edge 体验语音落墨", 2400);
        return;
      }
      if (isListening) {
        stopListening();
        bridge()?.showToast?.("已暂停语音落墨", 1300);
        return;
      }
      try {
        recognition = new SpeechRec();
        recognition.lang = "zh-CN";
        recognition.continuous = true;
        recognition.interimResults = false;

        recognition.onstart = () => {
          isListening = true;
          btn.classList.add("is-listening");
          btn.setAttribute("aria-pressed", "true");
          if (label) label.textContent = "正在聆听…";
          bridge()?.showToast?.("已开启中文语音落墨，请轻声口述 ✦", 1700);
        };

        recognition.onresult = (ev) => {
          let finalChunk = "";
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            if (ev.results[i].isFinal) {
              finalChunk += ev.results[i][0].transcript;
            }
          }
          finalChunk = finalChunk.trim();
          if (!finalChunk) return;

          const activeEl = document.activeElement;
          const target =
            activeEl && activeEl.matches?.("#diary-tl-1, #diary-tl-2, #diary-tl-3, #diary-content-input")
              ? activeEl
              : $("diary-content-input");
          if (!target) return;

          const pos = target.selectionStart ?? target.value.length;
          const before = target.value.slice(0, pos);
          const after = target.value.slice(target.selectionEnd ?? pos);
          const sep = before && !/[\s\n，。！？、]$/.test(before) ? "，" : "";
          target.value = `${before}${sep}${finalChunk}${after}`;
          const nextPos = before.length + sep.length + finalChunk.length;
          target.setSelectionRange(nextPos, nextPos);
          target.dispatchEvent(new Event("input", { bubbles: true }));
        };

        recognition.onerror = () => {
          stopListening();
          bridge()?.showToast?.("语音识别暂未获取麦克风权限或已中断", 2000);
        };
        recognition.onend = () => {
          if (isListening) stopListening();
        };

        recognition.start();
      } catch {
        stopListening();
        bridge()?.showToast?.("语音识别启动失败，请检查麦克风权限", 2000);
      }
    });
  }

  /* ============================================================================
     3. DATED CINNABAR MARGIN NOTES (重读旧日记 · 隔年眉批 · 落朱砂印)
     ============================================================================ */
  const MARGIN_NOTES_KEY = "study-diary-margin-notes-v1";

  function renderDiaryMarginNotes(freshNoteId = null) {
    const listEl = $("diary-margin-list");
    const countEl = $("diary-margin-count");
    if (!listEl) return;

    const key = getActiveDiaryKey();
    const encrypted = isActiveDiaryEncrypted();
    const notes = encrypted
      ? (lockedMarginNotesMem.get(key) || [])
      : (Array.isArray(loadJson(MARGIN_NOTES_KEY, {})[key]) ? loadJson(MARGIN_NOTES_KEY, {})[key] : []);

    if (countEl) {
      countEl.textContent = notes.length
        ? `已留 ${notes.length} 笔隔年朱批 · 不改原文`
        : "不改原文 · 留存跨时间对话";
    }

    if (!notes.length) {
      listEl.innerHTML = "";
      return;
    }

    listEl.innerHTML = notes
      .map((n) => {
        const showSeal = n.sealed !== false;
        const sealHtml =
          showSeal && window.StudySeal?.renderSealHtml
            ? window.StudySeal.renderSealHtml({
                size: "sm",
                fresh: Boolean(freshNoteId && freshNoteId === n.id),
                className: "margin-note-seal"
              })
            : "";
        return `
        <div class="margin-note-item" data-margin-id="${escapeHtml(n.id)}">
          <div class="margin-note-body">
            <span class="margin-note-date">「${escapeHtml(n.date)} 眉批」</span>${formatInlineWikiLinks(n.text)}
          </div>
          <div class="margin-note-tail">
            ${sealHtml}
            <button type="button" class="margin-note-del" data-del-margin="${escapeHtml(n.id)}" title="移除此条眉批" aria-label="移除眉批">×</button>
          </div>
        </div>`;
      })
      .join("");

    listEl.querySelectorAll("[data-del-margin]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (encrypted) {
          const next = (lockedMarginNotesMem.get(key) || []).filter((x) => x.id !== btn.dataset.delMargin);
          if (next.length) lockedMarginNotesMem.set(key, next);
          else lockedMarginNotesMem.delete(key);
        } else {
          const curMap = loadJson(MARGIN_NOTES_KEY, {});
          curMap[key] = (curMap[key] || []).filter((x) => x.id !== btn.dataset.delMargin);
          if (!curMap[key].length) delete curMap[key];
          saveJson(MARGIN_NOTES_KEY, curMap);
        }
        renderDiaryMarginNotes();
        bridge()?.showToast?.("已撤去该条眉批", 1300);
      });
    });

    listEl.querySelectorAll("[data-wikilink]").forEach((chip) => {
      chip.addEventListener("click", () => bridge()?.navigateWikiLink?.(chip.dataset.wikilink));
    });
  }

  function initDiaryMarginNotes() {
    const toggleBtn = $("diary-margin-toggle-btn");
    const form = $("diary-margin-form");
    const input = $("diary-margin-input");
    if (!toggleBtn || !form || !input) return;

    document.querySelectorAll("[data-open-seal-settings]").forEach((btn) => {
      btn.addEventListener("click", () => {
        bridge()?.openModal?.("settings-modal");
        window.setTimeout(() => {
          $("seal-settings-block")?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 120);
      });
    });

    toggleBtn.addEventListener("click", () => {
      const nextOpen = form.hidden;
      form.hidden = !nextOpen;
      toggleBtn.setAttribute("aria-expanded", String(nextOpen));
      toggleBtn.textContent = nextOpen ? "收起批注框" : "+ 落一笔眉批";
      if (nextOpen) {
        window.StudySeal?.refreshAllLiveSeals?.();
        input.focus();
      }
    });

    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      const key = getActiveDiaryKey();
      const encrypted = isActiveDiaryEncrypted();
      const today = getBeijingTodayStr();
      const wantSeal = $("diary-margin-seal-check") ? Boolean($("diary-margin-seal-check").checked) : true;
      const newId = `mn_${Date.now().toString(36)}`;
      const noteObj = {
        id: newId,
        date: today,
        text: text.slice(0, 240),
        sealed: wantSeal
      };
      if (encrypted) {
        // Zero-knowledge invariant: keep E2EE diary margin notes in session memory only, never plaintext localStorage!
        const arr = lockedMarginNotesMem.get(key) || [];
        arr.push(noteObj);
        lockedMarginNotesMem.set(key, arr);
      } else {
        const map = loadJson(MARGIN_NOTES_KEY, {});
        if (!Array.isArray(map[key])) map[key] = [];
        map[key].push(noteObj);
        saveJson(MARGIN_NOTES_KEY, map);
      }
      input.value = "";
      form.hidden = true;
      toggleBtn.setAttribute("aria-expanded", "false");
      toggleBtn.textContent = "+ 落一笔眉批";
      renderDiaryMarginNotes(newId);
      const sealLabel = window.StudySeal?.getSealDisplayLabel?.() || "王振国印";
      const sealActive = wantSeal && window.StudySeal?.getSeal?.().enabled !== false;
      bridge()?.showToast?.(
        encrypted
          ? "已落朱砂眉批（火漆日记眉批仅暂存本次会话内存，不写入本地明文）✦"
          : sealActive
            ? `朱砂眉批已落印「${sealLabel}」✦`
            : "朱砂眉批已落定 ✦",
        encrypted ? 2600 : 1800
      );
    });

    window.addEventListener("study:diary-loaded", () => renderDiaryMarginNotes());
    window.addEventListener("study:seal-updated", () => renderDiaryMarginNotes());
    renderDiaryMarginNotes();
  }

  /* ============================================================================
     4. REVIEW PAGE TOPIC STORYLINE VERTICAL SCROLL (回顾页 · 主题脉络长卷)
     ============================================================================ */
  let activeThreadQuery = "";
  let currentThreadItems = [];

  const TEMPLATE_NAMES = {
    daily: "每日手札",
    research: "科研复盘",
    reading: "读书心得",
    review: "阶段复盘",
    diary: "案头日记"
  };

  function collectAllStorylineItems() {
    const entries = bridge()?.state?.entries || [];
    const diaries = diaryApi()?.getDiaries?.() || [];
    const list = [];

    for (const e of entries) {
      const gridsText = (e.grids || [])
        .map((g) => (g.content || "").trim())
        .filter(Boolean)
        .join("\n");
      const fullText = `${e.title || ""}\n${gridsText}\n${(e.tags || []).join(" ")}`;
      list.push({
        kind: "entry",
        id: e.id,
        date: e.entryDate,
        typeLabel: TEMPLATE_NAMES[e.templateType] || "手札",
        title: e.title || `${e.entryDate} 手札`,
        excerpt: gridsText || e.title || "（暂无正文）",
        tags: e.tags || [],
        wordCount: e.wordCount || 0,
        searchBlob: fullText.toLowerCase(),
        raw: e
      });
    }

    for (const d of diaries) {
      const r = diaryApi()?.resolveDiaryForDisplay?.(d) || d;
      if (d.isLocked && !r.isTemporarilyUnlocked) continue;
      const body = String(r.content || "").trim();
      const fullText = `${r.title || ""}\n${body}\n${(r.tags || []).join(" ")}\n${r.location || ""}`;
      list.push({
        kind: "diary",
        id: d.id,
        date: d.diaryDate,
        typeLabel: "案头日记",
        title: r.title || `${d.diaryDate} 案头随笔`,
        excerpt: body || r.title || "（暂无正文）",
        tags: r.tags || [],
        wordCount: d.wordCount || 0,
        searchBlob: fullText.toLowerCase(),
        raw: d
      });
    }

    return list.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  }

  function renderReviewThread() {
    const pillsEl = $("thread-topic-pills");
    const summaryEl = $("thread-summary-bar");
    const listEl = $("thread-timeline-list");
    if (!pillsEl || !listEl) return;

    const allItems = collectAllStorylineItems();

    // Extract top frequent tags across entries & diaries
    const tagFreq = new Map();
    for (const it of allItems) {
      for (const t of it.tags) {
        const clean = String(t || "").trim();
        if (clean) tagFreq.set(clean, (tagFreq.get(clean) || 0) + 1);
      }
    }
    const topTags = [...tagFreq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);

    pillsEl.innerHTML = [
      `<button type="button" class="filter-pill${!activeThreadQuery ? " is-active" : ""}" data-thread-pill="">全部脉络</button>`,
      ...topTags.map(
        ([tag, cnt]) =>
          `<button type="button" class="filter-pill${activeThreadQuery === tag ? " is-active" : ""}" data-thread-pill="${escapeHtml(tag)}">#${escapeHtml(tag)} (${cnt})</button>`
      )
    ].join("");

    pillsEl.querySelectorAll("[data-thread-pill]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeThreadQuery = btn.dataset.threadPill || "";
        const inp = $("thread-keyword-input");
        if (inp) inp.value = activeThreadQuery;
        renderReviewThread();
      });
    });

    const q = activeThreadQuery.trim().toLowerCase();
    const matched = q ? allItems.filter((it) => it.searchBlob.includes(q)) : allItems;
    currentThreadItems = matched;

    if (summaryEl) {
      const totalWords = matched.reduce((s, it) => s + (it.wordCount || 0), 0);
      const span =
        matched.length >= 2
          ? `${matched[matched.length - 1].date} → ${matched[0].date}`
          : matched[0]?.date || "暂无记录";
      summaryEl.textContent = q
        ? `主题「${activeThreadQuery}」共串联 ${matched.length} 篇记录（累计 ${totalWords.toLocaleString()} 字 · ${span}）`
        : `全书房共 ${matched.length} 篇手札与日记脉络（累计 ${totalWords.toLocaleString()} 字 · ${span}）`;
    }

    if (!matched.length) {
      listEl.innerHTML = `<div class="empty-state"><p>未找到与「${escapeHtml(activeThreadQuery)}」相关的记录，可换个关键词或点选上方高频主题。</p></div>`;
      return;
    }

    listEl.innerHTML = matched
      .slice(0, 60)
      .map((it, idx) => {
        const snippet = it.excerpt.replace(/\n+/g, " ").slice(0, 150);
        return `
          <article class="thread-node${it.kind === "diary" ? " is-diary" : ""}" data-thread-idx="${idx}" role="button" tabindex="0">
            <div class="thread-node-meta">
              <span>${escapeHtml(it.date)} · ${escapeHtml(it.typeLabel)}</span>
              <span>${it.wordCount} 字${it.tags.length ? ` · ${it.tags.slice(0, 3).map((t) => `#${escapeHtml(t)}`).join(" ")}` : ""}</span>
            </div>
            <h4 class="thread-node-title">${escapeHtml(it.title)}</h4>
            <p class="thread-node-excerpt">${formatInlineWikiLinks(snippet)}${it.excerpt.length > 150 ? "……" : ""}</p>
          </article>`;
      })
      .join("");

    const openThreadNode = (node) => {
      const item = matched[Number(node.dataset.threadIdx)];
      if (!item) return;
      if (item.kind === "entry") {
        const allEntries = bridge()?.state?.entries || [];
        const eIdx = allEntries.findIndex((e) => e.id === item.id);
        if (eIdx >= 0) bridge()?.openEntryModal?.(allEntries, eIdx);
      } else {
        bridge()?.switchView?.("diary");
        diaryApi()?.loadDiaryIntoEditor?.(item.raw);
      }
    };

    listEl.querySelectorAll("[data-thread-idx]").forEach((node) => {
      node.addEventListener("click", (ev) => {
        if (ev.target.closest?.("[data-wikilink]")) return;
        openThreadNode(node);
      });
      node.addEventListener("keydown", (ev) => {
        if (ev.key !== "Enter" && ev.key !== " ") return;
        if (ev.target.closest?.("[data-wikilink]")) return;
        ev.preventDefault();
        openThreadNode(node);
      });
    });

    listEl.querySelectorAll("[data-wikilink]").forEach((chip) => {
      chip.addEventListener("click", (ev) => {
        ev.stopPropagation();
        bridge()?.navigateWikiLink?.(chip.dataset.wikilink);
      });
    });
  }

  function initReviewThread() {
    const inp = $("thread-keyword-input");
    if (inp) {
      let threadSearchTimer = 0;
      inp.addEventListener("input", () => {
        activeThreadQuery = inp.value;
        if (threadSearchTimer) window.clearTimeout(threadSearchTimer);
        threadSearchTimer = window.setTimeout(() => {
          threadSearchTimer = 0;
          renderReviewThread();
        }, 160);
      });
    }
    $("thread-export-md-btn")?.addEventListener("click", () => {
      if (!currentThreadItems.length) {
        bridge()?.showToast?.("当前脉络为空，暂无可导出内容", 1600);
        return;
      }
      const topicTitle = activeThreadQuery.trim() || "全书房时光脉络";
      const lines = [
        `# 主题脉络长卷 · ${topicTitle}`,
        "",
        `> 共串联 ${currentThreadItems.length} 篇记录 · 导出于 ${bridge()?.getTodayStr?.() || ""}`,
        ""
      ];
      for (const it of [...currentThreadItems].reverse()) {
        lines.push(`## ${it.date} · ${it.title}（${it.typeLabel}）`, "", it.excerpt, "", "---", "");
      }
      const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `storyline-${topicTitle.replace(/[^\w\u4e00-\u9fa5-]+/g, "-")}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1200);
      bridge()?.showToast?.(`已导出「${topicTitle}」脉络长卷 Markdown ✦`, 1900);
    });
  }

  /* ============================================================================
     5. TIME CAPSULE WAX-SEAL CRACK UNFOLD & REPLY MECHANISM (时光慢递拆信与回信)
     ============================================================================ */
  const CAPSULE_REPLIES_KEY = "study-capsule-replies-v1";

  function enhanceCapsuleReader(cap, readerEl, wasNewlyOpened = false) {
    if (!cap || !readerEl) return;
    const paper = readerEl.querySelector(".capsule-letter-paper");
    if (paper) {
      paper.classList.add("is-unfolding");
    }

    if (wasNewlyOpened) {
      atelier()?.playWaxSealAnimation?.("unseal");
      bridge()?.studySoundscape?.playSingingBowl?.();
      const banner = document.createElement("div");
      banner.className = "capsule-unseal-banner";
      banner.textContent = `✦ 朱砂火漆已轻启 · 来自 ${cap.sealedAt} 的一封信如约而至`;
      readerEl.prepend(banner);
    }

    const section = document.createElement("section");
    section.className = "capsule-reply-section";
    section.innerHTML = `
      <div class="capsule-reply-head">
        <strong>给当年自己的回信</strong>
        <small style="font-size:0.72rem;color:var(--muted);">附存于信尾 · 留住跨越时光的对话</small>
      </div>
      <div class="capsule-reply-list" id="capsule-reply-list"></div>
      <form class="capsule-reply-form" id="capsule-reply-form">
        <textarea id="capsule-reply-input" rows="3" maxlength="1200" placeholder="读完这封来自 ${escapeHtml(cap.sealedAt)} 的信，此刻想对当时的自己说些什么……"></textarea>
        <div style="display:flex;justify-content:flex-end;">
          <button type="submit" class="btn-primary btn-sm">落笔附信</button>
        </div>
      </form>
    `;
    readerEl.appendChild(section);

    const renderReplies = () => {
      const listEl = section.querySelector("#capsule-reply-list");
      if (!listEl) return;
      const map = loadJson(CAPSULE_REPLIES_KEY, {});
      const replies = Array.isArray(map[cap.id]) ? map[cap.id] : [];
      if (!replies.length) {
        listEl.innerHTML = "";
        return;
      }
      listEl.innerHTML = replies
        .map(
          (r) => `
          <div class="capsule-reply-card">
            <div class="capsule-reply-card-meta">
              <span>${escapeHtml(r.date)} 回信给 ${escapeHtml(cap.sealedAt)} 的自己</span>
              <button type="button" class="text-btn" data-del-reply="${escapeHtml(r.id)}" style="color:var(--muted);font-size:0.7rem;">移除</button>
            </div>
            <div class="capsule-reply-text">${escapeHtml(r.text)}</div>
          </div>`
        )
        .join("");

      listEl.querySelectorAll("[data-del-reply]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const cur = loadJson(CAPSULE_REPLIES_KEY, {});
          cur[cap.id] = (cur[cap.id] || []).filter((x) => x.id !== btn.dataset.delReply);
          saveJson(CAPSULE_REPLIES_KEY, cur);
          renderReplies();
        });
      });
    };

    section.querySelector("#capsule-reply-form")?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const ta = section.querySelector("#capsule-reply-input");
      const text = (ta?.value || "").trim();
      if (!text) return;
      const cur = loadJson(CAPSULE_REPLIES_KEY, {});
      if (!Array.isArray(cur[cap.id])) cur[cap.id] = [];
      cur[cap.id].push({
        id: `cr_${Date.now().toString(36)}`,
        date: getBeijingTodayStr(),
        text
      });
      saveJson(CAPSULE_REPLIES_KEY, cur);
      if (ta) ta.value = "";
      renderReplies();
      bridge()?.showToast?.("回信已轻轻附存于信笺之尾 ✦", 1800);
    });

    renderReplies();
  }

  /* ============================================================================
     6. WALNUT PHYSICAL BOOKSHELF SPINE VIEW + COVER-ADAPTIVE & CUSTOM SPINE COLORS
     ============================================================================ */
  const SHELF_VIEW_KEY = "study-bookshelf-view-v2";
  const AUTO_COVER_SPINE_KEY = "study-shelf-auto-cover-spine-v1";
  const COVER_COLOR_CACHE_KEY = "study-cover-dominant-colors-v1";

  let shelfViewMode = loadJson(SHELF_VIEW_KEY, "spines") === "cards" ? "cards" : "spines";
  let autoCoverSpineEnabled = loadJson(AUTO_COVER_SPINE_KEY, true) !== false;

  const SPINE_PRESETS = [
    { name: "松烟青", hex: "#2B4742" },
    { name: "黛墨蓝", hex: "#2D3E58" },
    { name: "朱砂绛", hex: "#7A3E32" },
    { name: "胡桃棕", hex: "#5C4330" },
    { name: "石青", hex: "#2D5D6E" },
    { name: "赭石", hex: "#8B5434" },
    { name: "暮山紫", hex: "#58405C" },
    { name: "松苔绿", hex: "#475E43" },
    { name: "玄墨黑", hex: "#2E2D2B" },
    { name: "月白宣", hex: "#E6DEC8" }
  ];

  const coverColorMemCache = new Map();
  const coverColorPending = new Map();

  function normalizeHexColor(val) {
    const s = String(val || "").trim();
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : "";
  }

  function hexToRgb(hex) {
    const clean = normalizeHexColor(hex);
    if (!clean) return null;
    return {
      r: parseInt(clean.slice(1, 3), 16),
      g: parseInt(clean.slice(3, 5), 16),
      b: parseInt(clean.slice(5, 7), 16)
    };
  }

  function rgbToHex(r, g, b) {
    const c = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
    return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case rn: h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60; break;
        case gn: h = ((bn - rn) / d + 2) * 60; break;
        default: h = ((rn - gn) / d + 4) * 60; break;
      }
    }
    return { h, s, l };
  }

  function hslToRgb(h, s, l) {
    const hn = ((h % 360) + 360) % 360 / 360;
    if (s <= 0.0001) {
      const v = Math.round(l * 255);
      return { r: v, g: v, b: v };
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue2rgb = (t) => {
      let tn = t;
      if (tn < 0) tn += 1;
      if (tn > 1) tn -= 1;
      if (tn < 1 / 6) return p + (q - p) * 6 * tn;
      if (tn < 1 / 2) return q;
      if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
      return p;
    };
    return {
      r: Math.round(hue2rgb(hn + 1 / 3) * 255),
      g: Math.round(hue2rgb(hn) * 255),
      b: Math.round(hue2rgb(hn - 1 / 3) * 255)
    };
  }

  function relativeLuminance(r, g, b) {
    const lin = (v) => {
      const n = v / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  function buildSpineTheme(hexColor, isAutoCover = false) {
    const rgb = hexToRgb(hexColor);
    if (!rgb) return null;
    let { h, s, l } = rgbToHsl(rgb.r, rgb.g, rgb.b);
    if (isAutoCover) {
      // Harmonize extracted cover hue into refined cloth/leather bookbinding register
      s = Math.min(s, 0.56);
      if (l > 0.86) l = 0.86;
      if (l < 0.14) l = 0.14;
    }
    const baseRgb = hslToRgb(h, s, l);
    const topRgb = hslToRgb(h, s, Math.min(0.94, l + 0.055));
    const botRgb = hslToRgb(h, Math.min(0.86, s + 0.04), Math.max(0.06, l - 0.105));
    const topHex = rgbToHex(topRgb.r, topRgb.g, topRgb.b);
    const botHex = rgbToHex(botRgb.r, botRgb.g, botRgb.b);
    const baseHex = rgbToHex(baseRgb.r, baseRgb.g, baseRgb.b);
    const lum = relativeLuminance(baseRgb.r, baseRgb.g, baseRgb.b);
    return {
      hex: baseHex,
      topHex,
      botHex,
      bgCss: `linear-gradient(180deg, ${topHex}, ${botHex})`,
      isLight: lum > 0.42
    };
  }

  function getCoverSignature(dataUrl) {
    if (!dataUrl || typeof dataUrl !== "string") return "";
    return `${dataUrl.length}:${dataUrl.slice(0, 32)}:${dataUrl.slice(-32)}`;
  }

  const MAX_COVER_COLOR_MEM = 64;

  function setCoverColorMem(sig, hex) {
    if (coverColorMemCache.has(sig)) coverColorMemCache.delete(sig);
    coverColorMemCache.set(sig, hex);
    while (coverColorMemCache.size > MAX_COVER_COLOR_MEM) {
      const oldest = coverColorMemCache.keys().next().value;
      if (oldest === undefined) break;
      coverColorMemCache.delete(oldest);
    }
  }

  function getCachedCoverColor(coverDataUrl) {
    const sig = getCoverSignature(coverDataUrl);
    if (!sig) return "";
    if (coverColorMemCache.has(sig)) return coverColorMemCache.get(sig);
    const stored = loadJson(COVER_COLOR_CACHE_KEY, {});
    if (stored && typeof stored[sig] === "string" && normalizeHexColor(stored[sig])) {
      setCoverColorMem(sig, stored[sig]);
      return stored[sig];
    }
    return "";
  }

  function saveCachedCoverColor(sig, hex) {
    if (!sig || !hex) return;
    setCoverColorMem(sig, hex);
    const stored = loadJson(COVER_COLOR_CACHE_KEY, {});
    stored[sig] = hex;
    const keys = Object.keys(stored);
    if (keys.length > 120) {
      keys.slice(0, keys.length - 100).forEach((k) => delete stored[k]);
    }
    saveJson(COVER_COLOR_CACHE_KEY, stored);
  }

  function extractCoverDominantColor(coverDataUrl) {
    const sig = getCoverSignature(coverDataUrl);
    if (!sig) return Promise.resolve("");
    const cached = getCachedCoverColor(coverDataUrl);
    if (cached) return Promise.resolve(cached);
    if (coverColorPending.has(sig)) return coverColorPending.get(sig);

    const p = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const w = 36;
          const h = 48;
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) {
            resolve("");
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const data = ctx.getImageData(0, 0, w, h).data;

          // 36 chromatic hue buckets + neutral accumulator
          const buckets = Array.from({ length: 36 }, () => ({ score: 0, wSum: 0, r: 0, g: 0, b: 0 }));
          const neutral = { wSum: 0, r: 0, g: 0, b: 0 };
          let chromPixels = 0;
          let totalPixels = 0;

          for (let y = 3; y < h - 3; y++) {
            for (let x = 2; x < w - 2; x++) {
              const i = (y * w + x) * 4;
              if (data[i + 3] < 180) continue;
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];
              totalPixels++;

              const hsl = rgbToHsl(r, g, b);
              // Give gentle extra weight to left spine edge of the cover
              const edgeBoost = x < 12 ? 1.28 : 1.0;

              if (hsl.s >= 0.14 && hsl.l >= 0.08 && hsl.l <= 0.91) {
                chromPixels++;
                const bIdx = Math.floor(hsl.h / 10) % 36;
                const lFactor = hsl.l >= 0.16 && hsl.l <= 0.78 ? 1.35 : 0.7;
                const weight = (0.55 + hsl.s * 2.2) * lFactor * edgeBoost;
                const bucket = buckets[bIdx];
                bucket.score += weight;
                bucket.wSum += weight;
                bucket.r += r * weight;
                bucket.g += g * weight;
                bucket.b += b * weight;
              } else {
                const nw = edgeBoost * (hsl.l > 0.94 || hsl.l < 0.06 ? 0.5 : 1.1);
                neutral.wSum += nw;
                neutral.r += r * nw;
                neutral.g += g * nw;
                neutral.b += b * nw;
              }
            }
          }

          let outHex = "";
          if (totalPixels > 0 && chromPixels / totalPixels >= 0.08) {
            let best = null;
            for (const b of buckets) {
              if (!best || b.score > best.score) best = b;
            }
            if (best && best.wSum > 0) {
              outHex = rgbToHex(best.r / best.wSum, best.g / best.wSum, best.b / best.wSum);
            }
          }
          if (!outHex && neutral.wSum > 0) {
            outHex = rgbToHex(neutral.r / neutral.wSum, neutral.g / neutral.wSum, neutral.b / neutral.wSum);
          }

          if (outHex) saveCachedCoverColor(sig, outHex);
          resolve(outHex);
        } catch {
          resolve("");
        }
      };
      img.onerror = () => resolve("");
      img.src = coverDataUrl;
    }).finally(() => {
      coverColorPending.delete(sig);
    });

    coverColorPending.set(sig, p);
    return p;
  }

  function resolveBookSpineAppearance(book) {
    const mode = book?.spineColorMode || (book?.spineColor ? "custom" : "auto");
    const customHex = normalizeHexColor(book?.spineColor);
    const coverUrl = book?.readerBook?.coverDataUrl || "";

    if (mode === "custom" && customHex) {
      return { source: "custom", hex: customHex, theme: buildSpineTheme(customHex, false), needsExtract: false };
    }
    if (mode === "category") {
      return { source: "category", hex: "", theme: null, needsExtract: false };
    }
    if (autoCoverSpineEnabled && coverUrl) {
      const cached = getCachedCoverColor(coverUrl);
      if (cached) {
        return { source: "cover", hex: cached, theme: buildSpineTheme(cached, true), needsExtract: false };
      }
      return { source: "cover-pending", hex: "", theme: null, needsExtract: true, coverUrl };
    }
    return { source: "category", hex: "", theme: null, needsExtract: false };
  }

  function applyThemeToSpineEl(el, theme) {
    if (!el) return;
    if (theme) {
      el.style.setProperty("--spine-bg", theme.bgCss);
      el.classList.toggle("is-light-spine", Boolean(theme.isLight));
    } else {
      el.style.removeProperty("--spine-bg");
      el.classList.remove("is-light-spine");
    }
  }

  let activeColorPopoverBookKey = null;
  let activeColorPreviewSnapshot = null;
  let spinePopoverSeq = 0;

  function closeSpineColorPopover(revertPreview = true, instant = false) {
    spinePopoverSeq += 1;
    if (revertPreview && activeColorPreviewSnapshot) {
      const { bookKey, prevBg, prevIsLight } = activeColorPreviewSnapshot;
      const el = document.querySelector(`.walnut-book-spine[data-spine-book-key="${CSS.escape(bookKey)}"]`);
      if (el) {
        if (prevBg) el.style.setProperty("--spine-bg", prevBg);
        else el.style.removeProperty("--spine-bg");
        el.classList.toggle("is-light-spine", Boolean(prevIsLight));
      }
    }
    activeColorPreviewSnapshot = null;
    const pop = $("spine-color-popover");
    if (pop) {
      if (instant || !window.StudyMotion?.hideWithExit) {
        pop.classList.remove("is-exiting", "motion-will-change");
        pop.hidden = true;
      } else {
        window.StudyMotion.hideWithExit(pop);
      }
    }
    activeColorPopoverBookKey = null;
  }

  async function saveBookSpineStyle(bookKey, spineColorMode, spineColor = "") {
    activeColorPreviewSnapshot = null;
    const br = bridge();
    const books = br?.buildGroupedBooks?.() || [];
    const book = books.find((b) => b.key === bookKey);
    if (!book) return;
    const cleanHex = spineColorMode === "custom" ? normalizeHexColor(spineColor) : "";
    const finalMode = spineColorMode === "custom" && !cleanHex ? "auto" : spineColorMode;
    await br.upsertBookCatalogEntry({
      ...book,
      spineColorMode: finalMode,
      spineColor: cleanHex
    });
    br.renderVaultView?.();
    if (!$("book-dossier-modal")?.hidden && br.state?.activeDossierBookKey === bookKey) {
      br.renderBookDossier?.();
    }
  }

  async function openSpineColorPopover(bookKey, anchorEl, clientPt = null) {
    const pop = $("spine-color-popover");
    const br = bridge();
    if (!pop || !br) return;

    closeSpineColorPopover(true, true);
    br.closeAllPopovers?.("spine-color-popover");

    const books = br.buildGroupedBooks?.() || [];
    const book = books.find((b) => b.key === bookKey);
    if (!book) return;

    activeColorPopoverBookKey = bookKey;
    const myPopSeq = ++spinePopoverSeq;
    const liveSpineEl = document.querySelector(`.walnut-book-spine[data-spine-book-key="${CSS.escape(bookKey)}"]`);
    if (liveSpineEl) {
      activeColorPreviewSnapshot = {
        bookKey,
        prevBg: liveSpineEl.style.getPropertyValue("--spine-bg"),
        prevIsLight: liveSpineEl.classList.contains("is-light-spine")
      };
    }
    const coverUrl = book.readerBook?.coverDataUrl || "";
    const extractedHex = coverUrl ? (getCachedCoverColor(coverUrl) || (await extractCoverDominantColor(coverUrl))) : "";
    if (myPopSeq !== spinePopoverSeq || activeColorPopoverBookKey !== bookKey) return;
    const currentMode = book.spineColorMode || (book.spineColor ? "custom" : "auto");
    const currentHex = normalizeHexColor(book.spineColor) || extractedHex || "#2B4742";

    pop.innerHTML = `
      <div class="spine-pop-head">
        <span class="spine-pop-title" title="装帧书脊 ·《${escapeHtml(book.bookTitle)}》">装帧书脊 ·《${escapeHtml(book.bookTitle)}》</span>
        <button type="button" class="spine-pop-close" id="spine-pop-close-btn" aria-label="关闭">×</button>
      </div>
      <div class="spine-mode-row">
        <button type="button" class="spine-mode-btn${currentMode === "auto" ? " is-active" : ""}" data-pop-mode="auto" ${!coverUrl ? 'title="导入电子书封面后将自动提取主色"' : ""}>
          ${extractedHex ? `<span class="spine-mode-dot" style="background:${extractedHex};"></span>` : ""}
          <span>${coverUrl ? "随封面自适应" : "自动（随封面）"}</span>
        </button>
        <button type="button" class="spine-mode-btn${currentMode === "category" ? " is-active" : ""}" data-pop-mode="category">
          <span>按分类默认</span>
        </button>
      </div>
      <div class="spine-swatch-grid">
        ${SPINE_PRESETS.map(
          (p) => `
            <button
              type="button"
              class="spine-swatch-chip${currentMode === "custom" && normalizeHexColor(book.spineColor) === p.hex ? " is-active" : ""}"
              style="background:${p.hex};"
              data-pop-hex="${p.hex}"
              title="${p.name} (${p.hex})"
              aria-label="${p.name}"
            ></button>`
        ).join("")}
      </div>
      <div class="spine-custom-picker-row">
        <label class="spine-custom-label">
          <input type="color" id="spine-pop-color-input" class="spine-color-input" value="${currentHex}">
          <span>自由取色</span>
          <span class="spine-hex-code" id="spine-pop-hex-readout">${currentHex}</span>
        </label>
        <button type="button" class="btn-primary btn-sm" id="spine-pop-apply-custom">应用</button>
      </div>
      <div class="spine-custom-picker-row spine-pop-footer-row">
        <button type="button" class="text-btn" id="spine-pop-open-dossier">打开读书档案</button>
        ${
          book.readerBook
            ? book.readerBook.driveFileId
              ? `<span class="ebook-cloud-pill">☁ 已备云盘</span>`
              : book.hasLocalEbook && window.StudyGoogle?.isConnected?.()
              ? `<button type="button" class="btn-ghost-sm" id="spine-pop-backup-drive" style="padding:0.2rem 0.52rem;font-size:0.72rem;">☁ 备份云盘</button>`
              : book.hasLocalEbook
              ? `<button type="button" class="text-btn" id="spine-pop-bind-google">绑定云盘 →</button>`
              : ""
            : ""
        }
        <button type="button" class="text-btn is-danger" id="spine-pop-delete-book" style="margin-left:auto;" title="从书架永久下架并丢弃此书">下架丢弃</button>
      </div>
    `;

    if (window.StudyMotion?.showWithEnter) window.StudyMotion.showWithEnter(pop);
    else pop.hidden = false;

    // Position neatly within viewport bounds using actual rendered popover width/height
    const popW = pop.offsetWidth || 304;
    const popH = pop.offsetHeight || 220;
    let left = 24;
    let top = 80;
    if (clientPt && Number.isFinite(clientPt.x) && Number.isFinite(clientPt.y)) {
      left = clientPt.x + 10;
      top = clientPt.y + 8;
    } else if (anchorEl) {
      const rect = anchorEl.getBoundingClientRect();
      left = rect.right + 10;
      top = rect.top;
    }
    if (left + popW > window.innerWidth - 14) left = Math.max(12, (anchorEl ? anchorEl.getBoundingClientRect().left - popW - 10 : window.innerWidth - popW - 14));
    if (top + popH > window.innerHeight - 14) top = Math.max(12, window.innerHeight - popH - 14);
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;

    pop.querySelector("#spine-pop-close-btn")?.addEventListener("click", closeSpineColorPopover);

    let spineStyleSaving = false;
    pop.querySelectorAll("[data-pop-mode]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (spineStyleSaving) return;
        spineStyleSaving = true;
        btn.disabled = true;
        try {
          const mode = btn.dataset.popMode;
          if (mode === "auto" && !autoCoverSpineEnabled) {
            autoCoverSpineEnabled = true;
            saveJson(AUTO_COVER_SPINE_KEY, true);
            syncAutoCoverToggleUi();
          }
          await saveBookSpineStyle(bookKey, mode, "");
          closeSpineColorPopover();
          br.showToast?.(mode === "auto" ? "已切换为随封面自适应书脊色 ✦" : "已恢复为书架分类默认宋锦色", 1600);
        } finally {
          spineStyleSaving = false;
          btn.disabled = false;
        }
      });
    });

    pop.querySelectorAll("[data-pop-hex]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (spineStyleSaving) return;
        spineStyleSaving = true;
        btn.disabled = true;
        try {
          const hex = btn.dataset.popHex;
          await saveBookSpineStyle(bookKey, "custom", hex);
          closeSpineColorPopover();
          br.showToast?.(`《${book.bookTitle}》书脊已换装「${btn.getAttribute("aria-label") || hex}」✦`, 1700);
        } finally {
          spineStyleSaving = false;
          btn.disabled = false;
        }
      });
    });

    const picker = pop.querySelector("#spine-pop-color-input");
    const readout = pop.querySelector("#spine-pop-hex-readout");
    picker?.addEventListener("input", () => {
      const hex = normalizeHexColor(picker.value);
      if (!hex) return;
      if (readout) readout.textContent = hex;
      // Live instant preview on the shelf spine!
      const spineEl = document.querySelector(`.walnut-book-spine[data-spine-book-key="${CSS.escape(bookKey)}"]`);
      applyThemeToSpineEl(spineEl, buildSpineTheme(hex, false));
    });

    pop.querySelector("#spine-pop-apply-custom")?.addEventListener("click", async (ev) => {
      const applyBtn = ev.currentTarget;
      const hex = normalizeHexColor(picker?.value);
      if (!hex || spineStyleSaving || applyBtn?.disabled) return;
      spineStyleSaving = true;
      if (applyBtn) applyBtn.disabled = true;
      try {
        await saveBookSpineStyle(bookKey, "custom", hex);
        closeSpineColorPopover();
        br.showToast?.(`《${book.bookTitle}》已应用自选书脊色 ${hex} ✦`, 1700);
      } finally {
        spineStyleSaving = false;
        if (applyBtn) applyBtn.disabled = false;
      }
    });

    pop.querySelector("#spine-pop-open-dossier")?.addEventListener("click", () => {
      closeSpineColorPopover();
      br.openBookDossier?.(bookKey, false);
    });

    pop.querySelector("#spine-pop-backup-drive")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      btn.textContent = "备份中…";
      const ok = await window.StudyReader?.backupBookToGoogleDrive?.(bookKey, null, false);
      if (ok) {
        closeSpineColorPopover();
      } else {
        btn.disabled = false;
        btn.textContent = "☁ 备份原书至云盘";
      }
    });

    pop.querySelector("#spine-pop-bind-google")?.addEventListener("click", () => {
      closeSpineColorPopover();
      br.openModal?.("settings-modal");
    });

    pop.querySelector("#spine-pop-delete-book")?.addEventListener("click", () => {
      closeSpineColorPopover();
      br.openDeleteBookModal?.(bookKey);
    });
  }

  function syncAutoCoverToggleUi() {
    const btn = $("shelf-auto-cover-toggle");
    if (!btn) return;
    btn.classList.toggle("is-active", autoCoverSpineEnabled);
    btn.setAttribute("aria-pressed", String(autoCoverSpineEnabled));
    const label = btn.querySelector("[data-cover-toggle-label]");
    if (label) label.textContent = autoCoverSpineEnabled ? "封面自适应色" : "统一分类色";
  }

  function applyBookshelfViewMode(skipRerender = false) {
    const grid = $("bookshelf-grid");
    const spines = $("bookshelf-spine-stage");
    const isSpines = shelfViewMode === "spines";
    if (grid) grid.hidden = isSpines;
    if (spines) spines.hidden = !isSpines;
    document.querySelectorAll("#bookshelf-view-switch [data-shelf-view]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.shelfView === shelfViewMode);
    });
    syncAutoCoverToggleUi();
    if (isSpines && !skipRerender) renderBookshelfSpines();
    bridge()?.syncAllSliders?.();
  }

  function renderBookshelfSpines(overrideBooks) {
    const stage = $("bookshelf-spine-stage");
    if (!stage) return;

    const br = bridge();
    const allBooks = Array.isArray(overrideBooks)
      ? overrideBooks
      : (br?.buildGroupedBooks?.() || []);

    if (!allBooks.length) {
      stage.innerHTML = `<div class="empty-state"><p>书架暂空，拖入电子书文件或点击右上角「+ 导入电子书」「+ 上架新书」摆放第一册藏书。</p></div>`;
      return;
    }

    const catOrder = br?.BOOK_CATEGORY_ORDER || ["thinking", "humanities", "biography", "life", "science", "finance"];
    const catLabels = br?.BOOK_CATEGORY_LABELS || {};
    const statusLabels = br?.BOOK_STATUS_LABELS || {};
    const pendingExtractions = [];

    const tiers = [];
    function estimateSpineVisualLength(title) {
      let units = 0;
      for (const ch of String(title || "")) {
        units += /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(ch) ? 1.0 : 0.56;
      }
      return units;
    }

    function fitBookshelfSpineTitles(stageEl) {
      if (!stageEl || stageEl.offsetParent === null) return;
      const singleSteps = [
        { fs: 13.0, ls: "0.06em" },
        { fs: 12.2, ls: "0.05em" },
        { fs: 11.4, ls: "0.04em" },
        { fs: 10.6, ls: "0.03em" },
        { fs: 9.8, ls: "0.02em" },
        { fs: 9.0, ls: "0.01em" }
      ];
      const multiSteps = [
        { fs: 11.0, ls: "0.03em" },
        { fs: 10.2, ls: "0.02em" },
        { fs: 9.4, ls: "0.02em" },
        { fs: 8.8, ls: "0.01em" },
        { fs: 8.2, ls: "0.01em" },
        { fs: 7.6, ls: "0em" },
        { fs: 7.0, ls: "0em" },
        { fs: 6.4, ls: "0em" }
      ];

      // Phase 1: Batch geometry reads once to avoid read-after-write layout thrashing across all spines
      const items = [];
      stageEl.querySelectorAll(".walnut-book-spine").forEach((spineEl) => {
        const titleEl = spineEl.querySelector(".spine-title-vertical");
        if (!titleEl) return;
        const hasEbook = spineEl.classList.contains("has-ebook");
        const spineH = spineEl.clientHeight || parseFloat(spineEl.style.height) || 210;
        const spineW = spineEl.clientWidth || parseFloat(spineEl.style.width) || 44;
        const maxH = Math.max(110, spineH - (hasEbook ? 50 : 32));
        const maxW = Math.max(24, spineW - 8);
        const visUnits = Math.max(1, estimateSpineVisualLength(titleEl.textContent || ""));
        items.push({ titleEl, maxH, maxW, visUnits });
      });

      // Phase 2: Direct mathematical font-size estimate (cuts up to 14 reflows/book down to 1-2!)
      for (const it of items) {
        const { titleEl, maxH, maxW, visUnits } = it;
        titleEl.classList.remove("is-multiline-spine", "is-clamped-fallback");
        titleEl.style.maxHeight = `${maxH}px`;
        titleEl.style.maxWidth = `${maxW}px`;

        const estSingleFs = maxH / (visUnits * 1.07);
        if (estSingleFs >= 8.6) {
          titleEl.style.whiteSpace = "nowrap";
          titleEl.style.lineHeight = "1.08";
          let idx = singleSteps.findIndex((s) => s.fs <= estSingleFs + 0.45);
          if (idx < 0) idx = singleSteps.length - 1;
          let fitted = false;
          for (let i = idx; i < singleSteps.length; i++) {
            const step = singleSteps[i];
            titleEl.style.fontSize = `${step.fs}px`;
            titleEl.style.letterSpacing = step.ls;
            if (titleEl.scrollHeight <= maxH + 1 && titleEl.scrollWidth <= maxW + 1) {
              titleEl.dataset.spineFit = `1col-${step.fs}px`;
              fitted = true;
              break;
            }
          }
          if (fitted) continue;
        }

        // Stage 2: Multi-column vertical hardcover wrap with direct area-based start estimate
        titleEl.classList.add("is-multiline-spine");
        titleEl.style.whiteSpace = "normal";
        titleEl.style.lineHeight = "1.14";
        const colsGuess = Math.max(2, Math.floor(maxW / 10));
        const estMultiFs = Math.min(11.0, (maxH * colsGuess) / (visUnits * 1.18));
        let mIdx = multiSteps.findIndex((s) => s.fs <= estMultiFs + 0.5);
        if (mIdx < 0) mIdx = multiSteps.length - 1;
        let fitted = false;
        for (let i = mIdx; i < multiSteps.length; i++) {
          const step = multiSteps[i];
          titleEl.style.fontSize = `${step.fs}px`;
          titleEl.style.letterSpacing = step.ls;
          if (titleEl.scrollHeight <= maxH + 1 && titleEl.scrollWidth <= maxW + 1) {
            titleEl.dataset.spineFit = `multi-${step.fs}px`;
            fitted = true;
            break;
          }
        }
        if (!fitted) {
          titleEl.dataset.spineFit = "clamped-6.4px";
          titleEl.classList.add("is-clamped-fallback");
        }
      }
    }

    for (const cat of catOrder) {
      const catBooks = allBooks.filter((b) => b.category === cat);
      if (!catBooks.length) continue;

      const spinesHtml = catBooks
        .map((book) => {
          const titleStr = String(book.bookTitle || "book");
          const hash = [...titleStr].reduce((a, ch) => a + ch.charCodeAt(0), 0);
          const visLen = estimateSpineVisualLength(titleStr);
          const baseHeight = 194 + (hash % 32);
          const heightPx =
            visLen > 24
              ? Math.min(248, Math.max(baseHeight, 224 + (hash % 22)))
              : visLen > 13
                ? Math.min(238, Math.max(baseHeight, 212 + (hash % 22)))
                : baseHeight;
          const baseWidth = Math.min(64, Math.max(40, 40 + Math.min(book.notes.length + (book.highlightCount ? 2 : 0), 6) * 4));
          const widthPx = Math.min(
            68,
            visLen > 34 ? Math.max(baseWidth, 54) : visLen > 20 ? Math.max(baseWidth, 48) : baseWidth
          );
          const statusCls = `is-${book.status || "reading"}`;
          const statusText = statusLabels[book.status] || "在读中";
          const hasEbook = Boolean(book.readerBook);
          const fmt = hasEbook ? String(book.ebookFormat || "EPUB").slice(0, 4) : "";
          const pct = Math.max(0, Math.min(100, Math.round(Number(book.progressPct) || 0)));
          const hlCount = Number(book.highlightCount) || 0;

          const appearance = resolveBookSpineAppearance(book);
          if (appearance.needsExtract && appearance.coverUrl) {
            pendingExtractions.push({ bookKey: book.key, coverUrl: appearance.coverUrl });
          }
          const inlineBg = appearance.theme ? `--spine-bg:${appearance.theme.bgCss};` : "";
          const lightCls = appearance.theme?.isLight ? " is-light-spine" : "";
          const colorHint =
            appearance.source === "custom"
              ? ` · 自定装帧色`
              : appearance.source === "cover"
              ? ` · 随封面取色`
              : "";

          return `
            <div class="walnut-spine-slot">
              <button
                type="button"
                class="walnut-book-spine${hasEbook ? " has-ebook" : ""}${lightCls}"
                data-book-cat="${escapeHtml(book.category || "thinking")}"
                data-spine-book-key="${escapeHtml(book.key)}"
                data-has-ebook="${hasEbook ? "1" : "0"}"
                style="width:${widthPx}px;height:${heightPx}px;${inlineBg}"
                aria-label="${hasEbook ? `沉浸阅读《${escapeHtml(book.bookTitle)}》` : `打开《${escapeHtml(book.bookTitle)}》读书档案`}"
              >
                ${hasEbook ? `<span class="spine-format-tag" aria-hidden="true">${escapeHtml(fmt)}</span>` : ""}
                <span class="spine-title-vertical">${escapeHtml(book.bookTitle)}</span>
                <span class="spine-status-dot ${statusCls}" aria-hidden="true"></span>
                ${hasEbook && pct > 0 ? `<span class="spine-progress-rail" aria-hidden="true"><i style="width:${pct}%"></i></span>` : ""}
                <span class="spine-bookplate-tip" aria-hidden="true">
                  <strong>《${escapeHtml(book.bookTitle)}》</strong>
                  <small>${escapeHtml(book.author || "作者未填")} · ${escapeHtml(statusText)}${hasEbook ? ` · ${escapeHtml(fmt)}` : ""}${book.readerBook?.driveFileId ? " · ☁云盘" : ""}${colorHint}</small>
                  <small>共 ${book.notes.length} 篇心得${hlCount ? ` · ${hlCount} 条划线` : ""}${pct > 0 ? ` · 已读 ${pct}%` : book.progress ? ` · ${escapeHtml(book.progress)}` : ""}</small>
                  <small class="spine-tip-action">${hasEbook ? "点击展开沉浸阅读 · 右键换色/下架 ✦" : "点击打开读书档案 · 右键换色/下架 →"}</small>
                </span>
              </button>
              <button
                type="button"
                class="spine-palette-trigger"
                data-spine-color-btn="${escapeHtml(book.key)}"
                title="定制《${escapeHtml(book.bookTitle)}》书脊颜色"
                aria-label="定制《${escapeHtml(book.bookTitle)}》书脊颜色"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="9.5" cy="9.5" r="1.2" fill="currentColor"/><circle cx="14.5" cy="9.5" r="1.2" fill="currentColor"/><circle cx="9" cy="14" r="1.2" fill="currentColor"/><path d="M14.5 14.5a2 2 0 112 2"/></svg>
              </button>
            </div>`;
        })
        .join("");

      tiers.push(`
        <section class="walnut-shelf-tier">
          <div class="walnut-shelf-label">${escapeHtml(catLabels[cat] || cat)} · ${catBooks.length} 册</div>
          <div class="walnut-shelf-row">${spinesHtml}</div>
          <div class="walnut-shelf-plank" aria-hidden="true"></div>
        </section>
      `);
    }

    stage.innerHTML = tiers.join("");

    // Adaptively fit every book spine title once cleanly on next frame (avoiding 3-4x redundant synchronous reflow storms!)
    if (stage._spineFitRaf) cancelAnimationFrame(stage._spineFitRaf);
    stage._spineFitRaf = window.requestAnimationFrame(() => {
      stage._spineFitRaf = 0;
      fitBookshelfSpineTitles(stage);
    });
    if (!stage._spineFontsBound && document.fonts && document.fonts.status !== "loaded" && document.fonts.ready) {
      stage._spineFontsBound = true;
      document.fonts.ready.then(() => fitBookshelfSpineTitles(stage)).catch(() => {});
    }
    if (!stage._spineFitRo && typeof ResizeObserver === "function") {
      let roTimer = 0;
      stage._spineFitRo = new ResizeObserver(() => {
        if (stage.offsetParent === null) return;
        if (roTimer) window.clearTimeout(roTimer);
        roTimer = window.setTimeout(() => {
          roTimer = 0;
          if (stage.offsetParent !== null) fitBookshelfSpineTitles(stage);
        }, 120);
      });
      stage._spineFitRo.observe(stage);
    }

    stage.querySelectorAll("[data-spine-book-key]").forEach((btn) => {
      const updateTipSide = () => {
        const r = btn.getBoundingClientRect();
        btn.classList.toggle("is-tip-left", r.right + 250 > window.innerWidth);
      };
      btn.addEventListener("mouseenter", updateTipSide, { passive: true });
      btn.addEventListener("focus", updateTipSide, { passive: true });
      btn.addEventListener("click", () => {
        closeSpineColorPopover();
        const key = btn.dataset.spineBookKey;
        const hasEbook = btn.dataset.hasEbook === "1";
        if (hasEbook && window.StudyReader && typeof window.StudyReader.openBook === "function") {
          window.StudyReader.openBook(key, { sourceSpineEl: btn });
        } else {
          bridge()?.openBookDossier?.(key, false);
        }
      });
      btn.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        openSpineColorPopover(btn.dataset.spineBookKey, btn, { x: ev.clientX, y: ev.clientY });
      });
    });

    stage.querySelectorAll("[data-spine-color-btn]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const key = btn.dataset.spineColorBtn;
        if (activeColorPopoverBookKey === key && !$("spine-color-popover")?.hidden) {
          closeSpineColorPopover();
          return;
        }
        openSpineColorPopover(key, btn);
      });
    });

    // Asynchronously extract dominant colors for newly loaded book covers and apply seamlessly in-place
    for (const item of pendingExtractions) {
      extractCoverDominantColor(item.coverUrl).then((hex) => {
        if (!hex || !autoCoverSpineEnabled) return;
        const el = stage.querySelector(`.walnut-book-spine[data-spine-book-key="${CSS.escape(item.bookKey)}"]`);
        if (el) applyThemeToSpineEl(el, buildSpineTheme(hex, true));
      });
    }
  }

  function initBookshelfSpines() {
    document.querySelectorAll("#bookshelf-view-switch [data-shelf-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeSpineColorPopover();
        shelfViewMode = btn.dataset.shelfView === "spines" ? "spines" : "cards";
        saveJson(SHELF_VIEW_KEY, shelfViewMode);
        applyBookshelfViewMode();
      });
    });

    $("shelf-auto-cover-toggle")?.addEventListener("click", () => {
      autoCoverSpineEnabled = !autoCoverSpineEnabled;
      saveJson(AUTO_COVER_SPINE_KEY, autoCoverSpineEnabled);
      syncAutoCoverToggleUi();
      bridge()?.renderVaultView?.();
      bridge()?.showToast?.(
        autoCoverSpineEnabled ? "已开启封面主色自适应书脊 ✦" : "已切换为书架分类默认宋锦色（自定书脊色仍保留）",
        1900
      );
    });

    document.addEventListener("click", (ev) => {
      const pop = $("spine-color-popover");
      if (!pop || pop.hidden) return;
      if (pop.contains(ev.target) || ev.target.closest?.("[data-spine-color-btn]")) return;
      closeSpineColorPopover(true);
    });

    document.addEventListener("contextmenu", (ev) => {
      const pop = $("spine-color-popover");
      if (!pop || pop.hidden) return;
      if (pop.contains(ev.target) || ev.target.closest?.("[data-spine-book-key]")) return;
      closeSpineColorPopover(true);
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && $("spine-color-popover") && !$("spine-color-popover").hidden) {
        closeSpineColorPopover(true);
      }
    });

    applyBookshelfViewMode();
  }

  /* ============================================================================
     7. CONSTELLATION CLUSTER FILTERS & ISLAND INSIGHTS DISCOVERY (星群 & 孤岛灵感)
     ============================================================================ */
  function renderConstellationIslands() {
    const listEl = $("constellation-islands-list");
    if (!listEl) return;

    const st = bridge()?.state || {};
    const insights = st.insights || [];
    const entries = st.entries || [];
    const diaries = diaryApi()?.getDiaries?.() || [];

    // Known principle titles & tags already distilled into stars
    const covered = new Set();
    for (const ins of insights) {
      if (ins.title) covered.add(ins.title.toLowerCase());
      for (const t of ins.tags || []) covered.add(String(t || "").toLowerCase());
    }

    const stopWords = new Set([
      "今天", "自己", "一个", "没有", "可以", "还是", "觉得", "开始", "因为", "所以",
      "就是", "真的", "时候", "我们", "什么", "一些", "这样", "那么", "一下", "一点",
      "如果", "但是", "现在", "已经", "希望", "以及", "每日", "手札", "复盘", "记录"
    ]);

    const freq = new Map();
    const samples = new Map();

    const recordTerm = (term, weight, sample) => {
      const clean = String(term || "").trim();
      if (clean.length < 2 || stopWords.has(clean)) return;
      const lower = clean.toLowerCase();
      for (const cov of covered) {
        if (cov.includes(lower) || lower.includes(cov)) return;
      }
      freq.set(clean, (freq.get(clean) || 0) + weight);
      if (!samples.has(clean) && sample) samples.set(clean, sample);
    };

    for (const e of entries) {
      const snippet = (e.grids || []).map((g) => g.content).filter(Boolean).join(" ").slice(0, 110);
      for (const t of e.tags || []) recordTerm(t, 2, snippet);
      const words = String(`${e.title || ""} ${snippet}`).match(/[\u4e00-\u9fa5]{2,4}/g) || [];
      const seen = new Set();
      for (const w of words) {
        if (!seen.has(w)) {
          seen.add(w);
          recordTerm(w, 1, snippet);
        }
      }
    }

    for (const d of diaries) {
      const r = diaryApi()?.resolveDiaryForDisplay?.(d) || d;
      if (d.isLocked && !r.isTemporarilyUnlocked) continue;
      const snippet = String(r.content || "").slice(0, 110);
      for (const t of r.tags || []) recordTerm(t, 2, snippet);
    }

    const islands = [...freq.entries()]
      .filter(([, score]) => score >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    if (!islands.length) {
      listEl.innerHTML = `<p style="margin:0;font-size:0.78rem;color:var(--muted);">你近期高频思考的主题都已收入原则星轨，或再多记几篇手札后自动浮现 ✦</p>`;
      return;
    }

    listEl.innerHTML = islands
      .map(
        ([term, score]) => `
        <button type="button" class="island-chip" data-promote-island="${escapeHtml(term)}">
          <strong>#${escapeHtml(term)}</strong>
          <em>出现 ${score} 次</em>
          <span>+ 升格原则卡</span>
        </button>`
      )
      .join("");

    listEl.querySelectorAll("[data-promote-island]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const term = btn.dataset.promoteIsland;
        bridge()?.openInsightModal?.({
          title: `关于「${term}」的心得原则`,
          tags: [term],
          content: samples.get(term) ? `源自近期高频反思片段：\n> ${samples.get(term)}` : ""
        });
      });
    });
  }

  function initConstellationUpgrades() {
    document.querySelectorAll("#constellation-cat-filters [data-const-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cat = btn.dataset.constCat || "all";
        document.querySelectorAll("#constellation-cat-filters [data-const-cat]").forEach((b) => {
          b.classList.toggle("is-active", b === btn);
        });
        atelier()?.setConstellationCategoryFilter?.(cat);
      });
    });
  }

  /* ============================================================================
     8. STATS: 24-HOUR POLAR FLOW RHYTHM CLOCK (24 小时心流节律罗盘)
     ============================================================================ */
  function parseBeijingHour(isoStr, fallbackSeed = 0) {
    if (isoStr) {
      const d = new Date(isoStr);
      if (!Number.isNaN(d.getTime())) {
        // Convert UTC timestamp cleanly into UTC+8 Beijing hour
        const bjH = (d.getUTCHours() + 8) % 24;
        return bjH;
      }
    }
    return [9, 14, 16, 21, 22, 23][fallbackSeed % 6];
  }

  function renderPolarRhythmClock() {
    const svg = $("stats-polar-clock-svg");
    const peakBadge = $("stats-polar-peak-badge");
    const readout = $("stats-polar-readout");
    if (!svg) return;

    const entries = bridge()?.state?.entries || [];
    const diaries = diaryApi()?.getDiaries?.() || [];

    const buckets = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0, energySum: 0, energyN: 0 }));
    entries.forEach((e, i) => {
      const h = parseBeijingHour(e.updatedAt || e.createdAt, i);
      buckets[h].count += 1;
      if (e.energy > 0) {
        buckets[h].energySum += e.energy;
        buckets[h].energyN += 1;
      }
    });
    diaries.forEach((d, i) => {
      const h = parseBeijingHour(d.updatedAt || d.createdAt, i + 3);
      buckets[h].count += 1;
    });

    const maxCount = Math.max(1, ...buckets.map((b) => b.count));
    let peak = buckets[22];
    for (const b of buckets) {
      if (b.count > peak.count) peak = b;
    }

    const phaseOfHour = (h) => (h >= 6 && h < 12 ? "清晨" : h >= 12 && h < 17 ? "午后" : h >= 17 && h < 20 ? "黄昏" : "深夜");
    if (peakBadge) {
      peakBadge.textContent =
        peak.count > 0
          ? `黄金时段 · ${String(peak.hour).padStart(2, "0")}:00 (${phaseOfHour(peak.hour)})`
          : "黄金时段 · 待记录";
    }

    const cx = 140;
    const cy = 140;
    const innerR = 44;
    const maxR = 112;

    const arcPath = (r1, r2, a0, a1) => {
      const x1 = cx + r1 * Math.cos(a0);
      const y1 = cy + r1 * Math.sin(a0);
      const x2 = cx + r2 * Math.cos(a0);
      const y2 = cy + r2 * Math.sin(a0);
      const x3 = cx + r2 * Math.cos(a1);
      const y3 = cy + r2 * Math.sin(a1);
      const x4 = cx + r1 * Math.cos(a1);
      const y4 = cy + r1 * Math.sin(a1);
      return `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} A ${r2.toFixed(1)} ${r2.toFixed(1)} 0 0 1 ${x3.toFixed(1)} ${y3.toFixed(1)} L ${x4.toFixed(1)} ${y4.toFixed(1)} A ${r1.toFixed(1)} ${r1.toFixed(1)} 0 0 0 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;
    };

    const sectors = buckets
      .map((b) => {
        const a0 = ((b.hour / 24) * Math.PI * 2) - Math.PI / 2 + 0.025;
        const a1 = (((b.hour + 1) / 24) * Math.PI * 2) - Math.PI / 2 - 0.025;
        const frac = b.count / maxCount;
        const rOut = b.count > 0 ? innerR + 12 + frac * (maxR - innerR - 14) : innerR + 5;
        const fill =
          b.count === 0
            ? "rgba(154, 122, 92, 0.14)"
            : b.hour >= 20 || b.hour < 6
              ? `rgba(222, 164, 78, ${(0.38 + frac * 0.56).toFixed(2)})`
              : `rgba(116, 158, 146, ${(0.34 + frac * 0.58).toFixed(2)})`;
        const avgE = b.energyN ? (b.energySum / b.energyN).toFixed(1) : "--";
        return `<path class="polar-sector" d="${arcPath(innerR, rOut, a0, a1)}" fill="${fill}" data-hour="${b.hour}" data-count="${b.count}" data-energy="${avgE}"/>`;
      })
      .join("");

    const totalRecords = entries.length + diaries.length;
    svg.innerHTML = `
      <circle cx="${cx}" cy="${cy}" r="${maxR + 10}" fill="none" stroke="rgba(182, 146, 98, 0.28)" stroke-width="1"/>
      <circle cx="${cx}" cy="${cy}" r="${(innerR + maxR) / 2}" fill="none" stroke="rgba(182, 146, 98, 0.14)" stroke-dasharray="2.5 3.5"/>
      <circle cx="${cx}" cy="${cy}" r="${innerR}" fill="rgba(182, 146, 98, 0.06)" stroke="rgba(182, 146, 98, 0.34)" stroke-width="1"/>
      ${sectors}
      <text x="${cx}" y="14" text-anchor="middle" fill="var(--muted)" font-size="10" font-family="ui-monospace,monospace">00 深夜</text>
      <text x="${cx + maxR + 18}" y="${cy + 3}" text-anchor="start" fill="var(--muted)" font-size="10" font-family="ui-monospace,monospace">06</text>
      <text x="${cx}" y="274" text-anchor="middle" fill="var(--muted)" font-size="10" font-family="ui-monospace,monospace">12 午后</text>
      <text x="${cx - maxR - 18}" y="${cy + 3}" text-anchor="end" fill="var(--muted)" font-size="10" font-family="ui-monospace,monospace">18</text>
      <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="var(--text-strong)" font-size="15" font-weight="600" font-family="var(--font-serif)">${totalRecords} 篇</text>
      <text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="var(--muted)" font-size="9.5" font-family="var(--font-serif)">昼夜落墨轨迹</text>
    `;

    svg.querySelectorAll(".polar-sector").forEach((el) => {
      el.addEventListener("mouseenter", () => {
        if (!readout) return;
        const hr = Number(el.dataset.hour);
        const nextHr = (hr + 1) % 24;
        const cnt = Number(el.dataset.count);
        const en = el.dataset.energy;
        readout.textContent = `${String(hr).padStart(2, "0")}:00–${String(nextHr).padStart(2, "0")}:00（${phaseOfHour(hr)}）· 落墨 ${cnt} 篇 · 均精力 ${en}`;
      });
    });
  }

  /* ============================================================================
     9. STATS: WEATHER / SEASON × MOOD LIFE INSIGHTS (天象 / 季节 × 心境生活洞察)
     ============================================================================ */
  function renderWeatherSeasonInsights() {
    const body = $("stats-weather-mood-body");
    if (!body) return;

    const entries = bridge()?.state?.entries || [];
    const diaries = diaryApi()?.getDiaries?.() || [];

    // 1. Weekday vs Weekend Rhythm
    let wdCount = 0, wdWords = 0, wdEnergy = 0, wdEN = 0;
    let weCount = 0, weWords = 0, weEnergy = 0, weEN = 0;

    // 2. Weather buckets (parsed from diaries weather field & entry text)
    const wStats = {
      clear: { label: "晴朗微风", count: 0, words: 0 },
      rain: { label: "阴雨薄雾", count: 0, words: 0 },
      snow: { label: "冬雪清寒", count: 0, words: 0 }
    };

    // 3. Seasonal counts
    const sStats = {
      spring: { label: "春季", count: 0 },
      summer: { label: "夏季", count: 0 },
      autumn: { label: "秋季", count: 0 },
      winter: { label: "冬季", count: 0 }
    };

    const addDateStats = (dateStr, words, energy, weatherText) => {
      const d = new Date(`${dateStr}T12:00:00Z`);
      if (!Number.isNaN(d.getTime())) {
        const dow = d.getUTCDay();
        if (dow === 0 || dow === 6) {
          weCount++; weWords += words;
          if (energy > 0) { weEnergy += energy; weEN++; }
        } else {
          wdCount++; wdWords += words;
          if (energy > 0) { wdEnergy += energy; wdEN++; }
        }
        const m = d.getUTCMonth() + 1;
        if (m >= 3 && m <= 5) sStats.spring.count++;
        else if (m >= 6 && m <= 8) sStats.summer.count++;
        else if (m >= 9 && m <= 11) sStats.autumn.count++;
        else sStats.winter.count++;
      }
      const wt = String(weatherText || "");
      if (/雨|阴|雾|湿/.test(wt)) { wStats.rain.count++; wStats.rain.words += words; }
      else if (/雪|霜|寒/.test(wt)) { wStats.snow.count++; wStats.snow.words += words; }
      else if (/晴|阳|朗|风|云/.test(wt)) { wStats.clear.count++; wStats.clear.words += words; }
    };

    for (const e of entries) {
      const txt = `${e.title || ""} ${(e.tags || []).join(" ")}`;
      addDateStats(e.entryDate, e.wordCount || 0, e.energy || 0, txt);
    }
    for (const d of diaries) {
      const r = diaryApi()?.resolveDiaryForDisplay?.(d) || d;
      addDateStats(d.diaryDate, d.wordCount || 0, 0, r.weather || "");
    }

    const wdAvgW = wdCount ? Math.round(wdWords / wdCount) : 0;
    const weAvgW = weCount ? Math.round(weWords / weCount) : 0;
    const maxW = Math.max(1, wdAvgW, weAvgW);

    const weatherRows = Object.values(wStats);
    const maxWeatherCnt = Math.max(1, ...weatherRows.map((x) => x.count));

    const takeaways = [];
    if (wdCount && weCount) {
      takeaways.push(
        weAvgW >= wdAvgW
          ? `周末平均落墨 ${weAvgW} 字（高于周中 ${wdAvgW} 字），松弛时间更利于舒展深度思考。`
          : `周中平均落墨 ${wdAvgW} 字（精力均值 ${wdEN ? (wdEnergy / wdEN).toFixed(1) : "--"}），工作日的规律节奏最能托住产出。`
      );
    } else {
      takeaways.push("随着周中与周末记录逐渐丰盈，这里会自动浮现你的节律差值洞察。");
    }

    const topSeason = Object.values(sStats).sort((a, b) => b.count - a.count)[0];
    if (topSeason && topSeason.count > 0) {
      takeaways.push(`当前沉淀最丰厚的是「${topSeason.label}」（${topSeason.count} 篇）；写日记时顺手填入天象，晴雨心境对比会愈发精准。`);
    }

    body.innerHTML = `
      <div>
        <h4 class="wm-group-title">周中 vs 周末 · 篇均落墨深度</h4>
        <div class="wm-bars">
          <div class="wm-row">
            <span class="wm-label">周中科研日</span>
            <div class="wm-track"><div class="wm-fill" style="transform:scaleX(${(Math.max(8, Math.round((wdAvgW / maxW) * 100)) / 100).toFixed(3)})"></div></div>
            <span class="wm-val">${wdAvgW} 字/篇</span>
          </div>
          <div class="wm-row">
            <span class="wm-label">周末舒缓日</span>
            <div class="wm-track"><div class="wm-fill is-cool" style="transform:scaleX(${(Math.max(8, Math.round((weAvgW / maxW) * 100)) / 100).toFixed(3)})"></div></div>
            <span class="wm-val">${weAvgW} 字/篇</span>
          </div>
        </div>
      </div>

      <div>
        <h4 class="wm-group-title">天象记录分布（随日记天气与手札汇聚）</h4>
        <div class="wm-bars">
          ${weatherRows
            .map(
              (w) => `
            <div class="wm-row">
              <span class="wm-label">${escapeHtml(w.label)}</span>
              <div class="wm-track"><div class="wm-fill${w.label.includes("雨") || w.label.includes("雪") ? " is-cool" : ""}" style="transform:scaleX(${((w.count ? Math.max(12, Math.round((w.count / maxWeatherCnt) * 100)) : 4) / 100).toFixed(3)})"></div></div>
              <span class="wm-val">${w.count} 篇</span>
            </div>`
            )
            .join("")}
        </div>
      </div>

      <ul class="wm-takeaways">
        ${takeaways.map((t) => `<li>✦ ${escapeHtml(t)}</li>`).join("")}
      </ul>
    `;
  }

  function renderCraftStats() {
    renderPolarRhythmClock();
    renderWeatherSeasonInsights();
  }

  /* ============================================================================
     10. [[WIKI-LINK]] FLOATING XUAN-PAPER HOVER PREVIEW (双链悬停宣纸微预览)
     ============================================================================ */
  function resolveWikiLinkPreview(label) {
    const clean = String(label || "").trim();
    if (!clean) return null;
    const st = bridge()?.state || {};

    const ins = (st.insights || []).find((x) => x.title === clean || x.title.includes(clean));
    if (ins) {
      const mLabel = ins.mastery === "mastered" ? "已内化" : ins.mastery === "practicing" ? "实践中" : "初识";
      return {
        kind: `原则卡 · ${mLabel}`,
        date: ins.sourceDate || "个人认知库",
        title: ins.title,
        excerpt: ins.content || "长期可复用的个人认知原则卡。",
        label: ins.title
      };
    }

    const strippedBook = clean.replace(/^[《「]|[》」]$/g, "");
    const books = bridge()?.buildGroupedBooks?.() || [];
    const bk = books.find((b) => b.bookTitle === strippedBook || b.bookTitle.includes(strippedBook));
    if (bk) {
      const statusLabel = bridge()?.BOOK_STATUS_LABELS?.[bk.status] || "在读中";
      return {
        kind: `书架 · ${statusLabel}`,
        date: bk.author || "案头藏书",
        title: `《${bk.bookTitle}》`,
        excerpt: bk.quote || (bk.notes[0]?.grids?.[0]?.content) || `共收录 ${bk.notes.length} 篇读书心得。`,
        label: clean
      };
    }

    const entry = (st.entries || []).find((e) => e.title === clean || e.entryDate === clean || (e.title || "").includes(clean));
    if (entry) {
      const firstBody = (entry.grids || []).map((g) => g.content).filter(Boolean).join(" ").trim();
      return {
        kind: TEMPLATE_NAMES[entry.templateType] || "手札",
        date: entry.entryDate,
        title: entry.title || `${entry.entryDate} 手札`,
        excerpt: firstBody || "点击直达当日完整格志。",
        label: clean
      };
    }

    const diaries = diaryApi()?.getDiaries?.() || [];
    const dia = diaries.find((d) => {
      const r = diaryApi()?.resolveDiaryForDisplay?.(d) || d;
      return (!d.isLocked || r.isTemporarilyUnlocked) && (r.title === clean || d.diaryDate === clean || (r.title || "").includes(clean));
    });
    if (dia) {
      const r = diaryApi()?.resolveDiaryForDisplay?.(dia) || dia;
      return {
        kind: "案头日记",
        date: dia.diaryDate,
        title: r.title || `${dia.diaryDate} 随笔`,
        excerpt: String(r.content || "").trim() || "点击展阅此篇案头日记。",
        label: clean
      };
    }

    return {
      kind: "双链索引",
      date: "未归档词条",
      title: clean,
      excerpt: "暂未检索到同名手札或原则卡，点击可尝试检索跳转。",
      label: clean
    };
  }

  function initWikiLinkHoverPreview() {
    const card = $("wikilink-hover-card");
    if (!card) return;

    let hideTimer = null;
    let activeTargetLabel = "";

    const hideCard = () => {
      card.classList.remove("is-visible");
      window.setTimeout(() => {
        if (!card.classList.contains("is-visible")) card.hidden = true;
      }, 170);
    };

    const scheduleHide = () => {
      if (hideTimer) window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(hideCard, 210);
    };

    const showForChip = (chip) => {
      const label = chip.dataset.wikilink;
      if (!label) return;
      if (hideTimer) {
        window.clearTimeout(hideTimer);
        hideTimer = null;
      }
      const info = resolveWikiLinkPreview(label);
      if (!info) return;
      activeTargetLabel = info.label;

      card.innerHTML = `
        <div class="wl-card-top">
          <span class="wl-kind-badge">${escapeHtml(info.kind)}</span>
          <span class="wl-card-date">${escapeHtml(info.date)}</span>
        </div>
        <h4 class="wl-card-title">${escapeHtml(info.title)}</h4>
        <p class="wl-card-excerpt">${escapeHtml(info.excerpt.slice(0, 140))}</p>
        <div class="wl-card-foot">
          <span>[[${escapeHtml(label)}]]</span>
          <button type="button" class="wl-card-open-btn" id="wl-card-open-btn">直达原文 ↗</button>
        </div>
      `;

      card.querySelector("#wl-card-open-btn")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        hideCard();
        bridge()?.navigateWikiLink?.(activeTargetLabel);
      });

      card.hidden = false;
      const r = chip.getBoundingClientRect();
      const cw = Math.min(296, window.innerWidth - 24);
      const ch = card.offsetHeight || 156;
      const left = Math.max(12, Math.min(window.innerWidth - cw - 12, r.left));
      const preferAbove = r.bottom + ch + 14 > window.innerHeight && r.top > ch + 16;
      const top = preferAbove ? r.top - ch - 8 : r.bottom + 8;

      card.style.left = `${Math.round(left)}px`;
      card.style.top = `${Math.round(Math.max(12, top))}px`;
      window.requestAnimationFrame(() => card.classList.add("is-visible"));
    };

    document.addEventListener("mouseover", (ev) => {
      const chip = ev.target.closest?.("[data-wikilink]");
      if (chip) showForChip(chip);
    });

    document.addEventListener("mouseout", (ev) => {
      const chip = ev.target.closest?.("[data-wikilink]");
      if (chip && !card.contains(ev.relatedTarget)) {
        scheduleHide();
      }
    });

    card.addEventListener("mouseenter", () => {
      if (hideTimer) {
        window.clearTimeout(hideTimer);
        hideTimer = null;
      }
    });
    card.addEventListener("mouseleave", scheduleHide);
  }

  function migrateDraftDiaryArtifactsToId(detail) {
    const id = detail?.id;
    const diaryDate = detail?.diaryDate;
    if (!id || !diaryDate) return;
    const oldKey = `date:${diaryDate}`;
    const newKey = `id:${id}`;
    const isLocked = Boolean(detail?.isLocked);

    if (lockedBookmarksMem.has(oldKey)) {
      if (!lockedBookmarksMem.has(newKey)) lockedBookmarksMem.set(newKey, lockedBookmarksMem.get(oldKey));
      lockedBookmarksMem.delete(oldKey);
    }
    const bmMap = loadJson(BOOKMARKS_KEY, {});
    if (bmMap[oldKey]) {
      if (isLocked) {
        if (!lockedBookmarksMem.has(newKey)) lockedBookmarksMem.set(newKey, bmMap[oldKey]);
      } else if (!bmMap[newKey]) {
        bmMap[newKey] = bmMap[oldKey];
      }
      delete bmMap[oldKey];
      saveJson(BOOKMARKS_KEY, bmMap);
    }

    if (lockedMarginNotesMem.has(oldKey)) {
      const prev = lockedMarginNotesMem.get(oldKey) || [];
      const cur = lockedMarginNotesMem.get(newKey) || [];
      lockedMarginNotesMem.set(newKey, [...prev, ...cur]);
      lockedMarginNotesMem.delete(oldKey);
    }
    const mnMap = loadJson(MARGIN_NOTES_KEY, {});
    if (Array.isArray(mnMap[oldKey]) && mnMap[oldKey].length) {
      if (isLocked) {
        const cur = lockedMarginNotesMem.get(newKey) || [];
        lockedMarginNotesMem.set(newKey, [...mnMap[oldKey], ...cur]);
      } else {
        const cur = Array.isArray(mnMap[newKey]) ? mnMap[newKey] : [];
        mnMap[newKey] = [...mnMap[oldKey], ...cur];
      }
      delete mnMap[oldKey];
      saveJson(MARGIN_NOTES_KEY, mnMap);
    }

    syncSilkRibbonUi();
    renderDiaryMarginNotes();
  }

  /* ============================================================================
     ORCHESTRATION & EXPORTS
     ============================================================================ */
  function initAll() {
    initGoodnightRitual();
    initSilkBookmarkRibbon();
    initDiaryVoiceDictation();
    initDiaryMarginNotes();
    initReviewThread();
    initBookshelfSpines();
    initConstellationUpgrades();
    initWikiLinkHoverPreview();
    window.addEventListener("study:diary-saved", (ev) => migrateDraftDiaryArtifactsToId(ev?.detail));
  }

  function resetSession() {
    stopDiaryVoiceFn?.();
    lockedBookmarksMem.clear();
    lockedMarginNotesMem.clear();
    closeSpineColorPopover(true);
    const goodnightVeil = $("goodnight-ritual-veil");
    if (goodnightVeil) {
      goodnightVeil.classList.remove("is-open");
      goodnightVeil.hidden = true;
    }
    const hoverCard = $("wikilink-hover-card");
    if (hoverCard) {
      hoverCard.classList.remove("is-visible");
      hoverCard.hidden = true;
    }
    activeThreadQuery = "";
    currentThreadItems = [];
    const marginList = $("diary-margin-list");
    if (marginList) marginList.innerHTML = "";
    const threadList = $("thread-timeline-list");
    if (threadList) threadList.innerHTML = "";
    const threadSummary = $("thread-summary-bar");
    if (threadSummary) threadSummary.textContent = "";
    const threadPills = $("thread-topic-pills");
    if (threadPills) threadPills.innerHTML = "";
    const islandsList = $("constellation-islands-list");
    if (islandsList) islandsList.innerHTML = "";
    try {
      localStorage.removeItem(BOOKMARKS_KEY);
      localStorage.removeItem(MARGIN_NOTES_KEY);
      localStorage.removeItem(CAPSULE_REPLIES_KEY);
    } catch {}
  }

  window.StudyCraft = {
    openGoodnightRitual,
    closeGoodnightRitual,
    resetSession,
    renderReviewThread,
    enhanceCapsuleReader,
    renderBookshelfSpines,
    renderConstellationIslands,
    renderCraftStats,
    SPINE_PRESETS,
    extractCoverDominantColor,
    resolveBookSpineAppearance,
    saveBookSpineStyle,
    openSpineColorPopover,
    closeSpineColorPopover,
    onBootstrap() {
      const activeView = bridge()?.state?.activeView || "today";
      if (activeView === "diary") {
        syncSilkRibbonUi();
        renderDiaryMarginNotes();
      } else if (activeView === "vault") {
        renderBookshelfSpines();
        renderConstellationIslands();
      } else if (activeView === "stats") {
        renderCraftStats();
      } else {
        // Defer non-visible view prep to browser idle time so Today boot stays instant
        const scheduleIdle = window.requestIdleCallback || ((fn) => window.setTimeout(fn, 600));
        scheduleIdle(() => {
          if (!bridge()?.state?.authenticated) return;
          syncSilkRibbonUi();
          renderDiaryMarginNotes();
        });
      }
    },
    onViewChange(viewName) {
      if (viewName !== "diary") {
        stopDiaryVoiceFn?.();
      }
      if (viewName === "diary") {
        syncSilkRibbonUi();
        renderDiaryMarginNotes();
      } else if (viewName === "vault") {
        applyBookshelfViewMode(true);
        renderBookshelfSpines();
        renderConstellationIslands();
      } else if (viewName === "stats") {
        if (bridge()?.state?.statsTab === "review" && bridge()?.state?.reviewMode === "thread") {
          renderReviewThread();
        } else {
          renderCraftStats();
        }
      }
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
