/**
 * Warm Study Sanctuary — Integrated E-Book Reader (Readest PC + WeChat Read Mobile)
 * Engine: foliate-js (EPUB / MOBI / AZW3 / KF8 / FB2 / CBZ / PDF) + Native TXT/MD Paginator
 * Storage Plan A: Local IndexedDB (BookFileStore, R2-ready) + Cloudflare D1 Cloud Sync
 */
import "./vendor/foliate-js/view.js";
import { makeBook } from "./vendor/foliate-js/view.js";
import { Overlayer } from "./vendor/foliate-js/overlayer.js";

const $ = (id) => document.getElementById(id);
const bridge = () => window.StudyDiaryBridge;

const SUPPORTED_EXTS = new Set(["epub", "pdf", "mobi", "azw3", "kf8", "fb2", "cbz", "txt", "md"]);
const PREFS_KEY = "study-reader-prefs-v1";
const DB_NAME = "SanctuaryEbooksDB";
const DB_VERSION = 1;
const STORE_NAME = "files";

const INK_PALETTE = {
  cinnabar: { hex: "#C44B3C", label: "朱砂红", soft: "rgba(196, 75, 60, 0.28)" },
  amber: { hex: "#D89A3E", label: "琥珀金", soft: "rgba(216, 154, 62, 0.30)" },
  indigo: { hex: "#4F7FA0", label: "黛青蓝", soft: "rgba(79, 127, 160, 0.28)" },
  pine: { hex: "#4F8A68", label: "松烟绿", soft: "rgba(79, 138, 104, 0.28)" }
};

const THEME_PALETTES = {
  xuan: { bg: "#F8F4EC", fg: "#27201A", muted: "#75675A", link: "#8D5620", quoteBg: "rgba(156, 103, 50, 0.08)" },
  parchment: { bg: "#F2E7CE", fg: "#2E2316", muted: "#705D44", link: "#864F19", quoteBg: "rgba(136, 102, 54, 0.10)" },
  celadon: { bg: "#E2ECE4", fg: "#1F2E25", muted: "#51685A", link: "#2D6245", quoteBg: "rgba(53, 104, 76, 0.09)" },
  ebony: { bg: "#1B1714", fg: "#E4DACE", muted: "#9F907E", link: "#E2B36B", quoteBg: "rgba(226, 179, 107, 0.10)" }
};

const FONT_STACKS = {
  serif: '"Noto Serif SC", "Songti SC", "Source Han Serif SC", Georgia, serif',
  kai: '"LXGW WenKai", "Kaiti SC", "STKaiti", "KaiTi", "Noto Serif SC", serif',
  sans: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Open Sans", sans-serif'
};

/* ============================================================================
   1. BOOK FILE STORE (IndexedDB Adapter — Cleanly Swappable for Future R2)
   ============================================================================ */
const BookFileStore = {
  _dbPromise: null,

  openDB() {
    if (this._dbPromise) return this._dbPromise;
    this._dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        this._dbPromise = null;
        reject(new Error("当前浏览器不支持 IndexedDB 本地藏书库"));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "bookKey" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        this._dbPromise = null;
        reject(req.error || new Error("打开本地电子书仓库失败"));
      };
      req.onblocked = () => {
        this._dbPromise = null;
        reject(new Error("本地电子书仓库被其他标签页占用，请关闭多余标签后重试"));
      };
    });
    return this._dbPromise;
  },

  async put(bookKey, file, extra = {}) {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const record = {
        bookKey,
        fileName: file.name || extra.fileName || `${bookKey}.${extra.format || "epub"}`,
        format: extra.format || getFileExt(file.name) || "epub",
        mime: file.type || "application/octet-stream",
        size: file.size || 0,
        blob: file,
        updatedAt: new Date().toISOString()
      };
      store.put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error);
    });
  },

  async get(bookKey) {
    try {
      const db = await this.openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(bookKey);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  },

  async listKeys() {
    try {
      const db = await this.openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).getAllKeys();
        req.onsuccess = () => resolve(new Set(req.result || []));
        req.onerror = () => reject(req.error);
      });
    } catch {
      return new Set();
    }
  },

  async remove(bookKey) {
    const db = await this.openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(bookKey);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }
};

/* ============================================================================
   2. HELPERS: ENCODING, TEXT/MD BOOK BUILDER, METADATA & COVER COMPRESSION
   ============================================================================ */
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getFileExt(name) {
  const m = String(name || "").toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : "";
}

function cleanFileTitle(name) {
  return String(name || "未命名电子书")
    .replace(/\.[^.]+$/, "")
    .replace(/[_]+/g, " ")
    .trim() || "未命名电子书";
}

function normalizeBookKey(title) {
  if (typeof bridge()?.normalizeBookKey === "function") {
    return bridge().normalizeBookKey(title);
  }
  return String(title || "未命名书目")
    .trim()
    .toLowerCase()
    .replace(/[《》<>「」『』""''\s]+/g, "");
}

function extractLangString(val) {
  if (!val) return "";
  if (typeof val === "string") return val.trim();
  if (Array.isArray(val)) return val.map(extractLangString).filter(Boolean).join(" / ");
  if (typeof val === "object") {
    if (val.name) return extractLangString(val.name);
    const first = Object.values(val).find((v) => typeof v === "string" && v.trim());
    return first ? first.trim() : "";
  }
  return "";
}

function inferCategoryFromBook(title, author, format, subject = "", description = "") {
  const hay = `${title} ${author} ${subject} ${description}`.toLowerCase();
  if (/金融|投资|理财|股票|基金|估值|财务|宏观|货币|资本|巴菲特|芒格|量化|交易|财报|周期|资产配置|华尔街|wealth|invest|finance|stock|trading|econ/.test(hay)) {
    return "finance";
  }
  if (
    format === "pdf" ||
    /paper|ocean|carbon|climate|journal|nature|science|physics|biology|chemistry|math|astronomy|algorithm|python|code|论文|文献|研究|科研|模型|算法|统计|物理|化学|生物|海洋|气候|地球|天文|宇宙|数学|自然|科学|进化|生态|科普|工程/.test(hay)
  ) {
    return "science";
  }
  if (/文学|名着|名著|小说|散文|诗集|诗歌|传记|回忆录|自传|作家出版社|余华|莫言|鲁迅|史铁生|汪曾祺|老舍|沈从文|加缪|马尔克斯|陀思妥耶夫斯基|托尔斯泰|川端康成|村上春树/.test(hay)) {
    return "biography";
  }
  if (/哲学|思维|逻辑|认知|方法论|心智|决策|存在主义|美学|柏拉图|亚里士多德|康德|尼采|维特根斯坦|王阳明|庄子|老子|禅/.test(hay)) {
    return "thinking";
  }
  if (/历史|社会|人类|文明|政治|文化|地理|法律|心理|制度|思想史|考古/.test(hay)) {
    return "humanities";
  }
  if (/健康|睡眠|运动|生活|饮食|冥想|修身|养生|习惯|断舍离|茶道|园艺/.test(hay)) {
    return "life";
  }
  return "thinking";
}

function cleanSelectionQuote(raw) {
  let s = String(raw || "").replace(/\s+/g, " ").trim();
  // Strip accidental leading closing/sentence-end punctuation from imprecise mouse drags
  s = s.replace(/^[。！？，、；：”’》】）\.\,\;\:\!\?\)\]]+\s*/, "");
  // Strip accidental trailing opening punctuation
  s = s.replace(/\s*[“‘《【（\(\[]+$/, "");
  return s.trim() || String(raw || "").replace(/\s+/g, " ").trim();
}

function formatDisplayQuote(quote) {
  const q = cleanSelectionQuote(quote);
  if (!q) return "";
  const startsQuoted = /^[“「『"']/.test(q);
  const endsQuoted = /[”」』"']$/.test(q);
  if (startsQuoted && endsQuoted) return q;
  if (endsQuoted) return `“${q}`;
  if (startsQuoted) return `${q}”`;
  return `“${q}”`;
}

function sanitizeEpubResources(bookObj) {
  if (!bookObj?.transformTarget || bookObj._studySanitized) return;
  bookObj._studySanitized = true;
  bookObj.transformTarget.addEventListener("data", ({ detail }) => {
    if (detail.type !== "text/css") return;
    detail.data = Promise.resolve(detail.data).then((css) => {
      if (typeof css !== "string") return css;
      // Strip legacy Sony/Duokan/epubBuilder @font-face blocks referencing res://, file://, or missing external font URIs
      let cleaned = css.replace(/@font-face\s*\{[^}]*\}/gi, (block) => {
        if (/(res:|file:|android_asset|\/opt\/|\/system\/|\/sdcard\/|\/mnt\/|\/DK_System\/|\/abook\/)/i.test(block)) {
          return "";
        }
        return block;
      });
      cleaned = cleaned.replace(/url\(\s*['"]?(?:res:|file:|android_asset)[^)]*\)/gi, "none");
      return cleaned;
    });
  });
}

async function decodeTextFile(file) {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    try {
      return new TextDecoder("gb18030").decode(buf);
    } catch {
      return new TextDecoder("utf-8").decode(buf);
    }
  }
}

function renderSimpleMdToHtml(text) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let inCode = false;
  let codeBuf = [];
  let paraBuf = [];

  const flushPara = () => {
    if (!paraBuf.length) return;
    const raw = paraBuf.join("\n").trim();
    paraBuf = [];
    if (!raw) return;
    const formatted = escapeHtml(raw)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
    out.push(`<p>${formatted.replace(/\n/g, "<br>")}</p>`);
  };

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      flushPara();
      if (inCode) {
        out.push(`<pre><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`);
        codeBuf = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      flushPara();
      const lvl = Math.min(4, hMatch[1].length);
      out.push(`<h${lvl}>${escapeHtml(hMatch[2].trim())}</h${lvl}>`);
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      flushPara();
      out.push(`<blockquote>${escapeHtml(line.replace(/^\s*>\s?/, ""))}</blockquote>`);
      continue;
    }
    if (!line.trim()) {
      flushPara();
    } else {
      paraBuf.push(line);
    }
  }
  flushPara();
  if (inCode && codeBuf.length) {
    out.push(`<pre><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`);
  }
  return out.join("\n");
}

function renderPlainTxtToHtml(title, body) {
  const paragraphs = body
    .replace(/\r\n?/g, "\n")
    .split(/\n{1,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const heading = title ? `<h2>${escapeHtml(title)}</h2>` : "";
  return `${heading}\n${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("\n")}`;
}

async function makeTextBook(file, ext) {
  const raw = await decodeTextFile(file);
  const bookTitle = cleanFileTitle(file.name);
  const normalized = raw.replace(/\r\n?/g, "\n").trim();

  const chapters = [];
  if (ext === "md") {
    const parts = normalized.split(/(?=^#{1,2}\s+.+$)/m).filter((s) => s.trim());
    parts.forEach((part, idx) => {
      const m = part.match(/^#{1,2}\s+(.+)$/m);
      const label = m ? m[1].trim() : idx === 0 ? bookTitle : `第 ${idx + 1} 节`;
      chapters.push({ label, html: renderSimpleMdToHtml(part) });
    });
  } else {
    const chapterRe = /^(?:\s*)(第[零一二三四五六七八九十百千万0-9]+[章节回卷部篇节][^\n]{0,42}|Chapter\s+\d+[^\n]{0,42}|CHAPTER\s+\d+[^\n]{0,42}|序[言章]?|引子|前言|后记|尾声)\s*$/gm;
    const hits = [...normalized.matchAll(chapterRe)];
    if (hits.length >= 2) {
      if (hits[0].index > 80) {
        const preface = normalized.slice(0, hits[0].index).trim();
        chapters.push({ label: "卷首 / 序", html: renderPlainTxtToHtml("卷首 / 序", preface) });
      }
      hits.forEach((hit, i) => {
        const start = hit.index + hit[0].length;
        const end = i + 1 < hits.length ? hits[i + 1].index : normalized.length;
        const label = hit[1].trim();
        const body = normalized.slice(start, end).trim();
        chapters.push({ label, html: renderPlainTxtToHtml(label, body) });
      });
    } else {
      // Chunk cleanly every ~5500 chars along paragraph boundaries
      const paras = normalized.split(/\n{1,}/).filter((p) => p.trim());
      let buf = [];
      let len = 0;
      let chunkIdx = 1;
      for (const p of paras) {
        buf.push(p);
        len += p.length;
        if (len >= 5500) {
          const label = `第 ${chunkIdx} 节`;
          chapters.push({ label, html: renderPlainTxtToHtml(chunkIdx === 1 ? bookTitle : label, buf.join("\n")) });
          buf = [];
          len = 0;
          chunkIdx++;
        }
      }
      if (buf.length || !chapters.length) {
        const label = chapters.length ? `第 ${chunkIdx} 节` : bookTitle;
        chapters.push({ label, html: renderPlainTxtToHtml(chapters.length ? label : bookTitle, buf.join("\n") || normalized) });
      }
    }
  }

  const blobUrls = [];
  const makeFullHtml = (ch) =>
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(ch.label)}</title></head><body>${ch.html}</body></html>`;

  const sections = chapters.map((ch, idx) => {
    const fullHtml = makeFullHtml(ch);
    let url = null;
    return {
      id: `sec-${idx}`,
      size: Math.max(400, fullHtml.length),
      load: async () => {
        if (!url) {
          url = URL.createObjectURL(new Blob([fullHtml], { type: "text/html;charset=utf-8" }));
          blobUrls.push(url);
        }
        return url;
      },
      unload: () => {
        if (url) {
          URL.revokeObjectURL(url);
          url = null;
        }
      },
      createDocument: async () => new DOMParser().parseFromString(fullHtml, "text/html")
    };
  });

  return {
    metadata: { title: bookTitle, author: "", language: "zh-CN" },
    toc: chapters.map((ch, idx) => ({ label: ch.label, href: `sec-${idx}`, subitems: null })),
    sections,
    isExternal: (uri) => /^https?:|^mailto:/i.test(uri),
    resolveHref: (href) => {
      const idx = sections.findIndex((s) => s.id === href);
      return { index: Math.max(0, idx) };
    },
    splitTOCHref: (href) => [href, null],
    getTOCFragment: (doc) => doc.documentElement,
    getCover: async () => null,
    destroy: () => {
      blobUrls.forEach((u) => {
        try { URL.revokeObjectURL(u); } catch {}
      });
    }
  };
}

async function openAnyBookObject(file, format) {
  const ext = (format || getFileExt(file.name) || "").toLowerCase();
  if (ext === "txt" || ext === "md") {
    return makeTextBook(file, ext);
  }
  const book = await makeBook(file);
  sanitizeEpubResources(book);
  return book;
}

async function compressCoverBlobToDataUrl(blob) {
  if (!blob) return null;
  let imgUrl = "";
  try {
    imgUrl = URL.createObjectURL(blob);
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = imgUrl;
    });

    const maxW = 180;
    const maxH = 260;
    const scale = Math.min(1, maxW / (img.naturalWidth || 180), maxH / (img.naturalHeight || 260));
    const w = Math.max(40, Math.round((img.naturalWidth || 180) * scale));
    const h = Math.max(60, Math.round((img.naturalHeight || 260) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);

    let dataUrl = canvas.toDataURL("image/webp", 0.78);
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    }
    canvas.width = 0;
    canvas.height = 0;
    return dataUrl.length <= 240000 ? dataUrl : null;
  } catch {
    return null;
  } finally {
    if (imgUrl) {
      try { URL.revokeObjectURL(imgUrl); } catch {}
    }
  }
}

function hashTextShort(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function formatDurationMMSS(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

/* ============================================================================
   3. STUDY READER STATE & PREFERENCES
   ============================================================================ */
function loadPrefs() {
  const defaults = {
    theme: document.body.classList.contains("dark-mode") ? "ebony" : "xuan",
    themeManual: false,
    layout: "spread", // "spread" | "single" | "scroll"
    font: "serif", // "serif" | "kai" | "sans"
    fontSize: 18,
    lineHeight: 1.8,
    pdfZoom: "fit-page",
    pdfCrop: false,
    pdfNightInvert: true,
    pdfSpread: false
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

const readerState = {
  prefs: loadPrefs(),
  syncedBooks: new Map(), // bookKey -> ReaderBook (+ hasLocalFile)
  highlights: [], // all synced highlights across books
  localKeys: new Set(),
  activeBookKey: null,
  activeView: null,
  activeBookObj: null,
  activeFileRecord: null,
  isFixedLayout: false,
  currentLocation: null,
  hlFilterColor: "all",
  pendingSelection: null, // { locator, quote, chapter, pageLabel, index, color, style, existingId }
  saveProgressTimer: null,
  readingTimerInterval: null,
  incenseMirrorInterval: null,
  sessionReadingSeconds: 0,
  habitStampedDate: "",
  openSeq: 0,
  searchSeq: 0,
  highlightBusy: false,
  relinkTargetBookKey: null,
  pdfPageDocs: new Map(), // LRU-capped (<= 4 pages) pageIndex -> doc
  pdfPageObservers: new Map(), // Keyed by pageIndex -> MutationObserver
  sectionObservers: new Set(), // Tracked MutationObservers disconnected on close
  syncInFlightPromise: null,
  wheelLockUntil: 0,
  isInitialized: false
};

function getBeijingTodayStr() {
  return bridge()?.getTodayStr?.() || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function isHigherModalOpen() {
  return Array.from(document.querySelectorAll(".modal-overlay")).some((m) => {
    if (m.hidden || m.classList.contains("is-exiting")) return false;
    const z = parseInt(window.getComputedStyle(m).zIndex, 10) || 0;
    return z >= 120;
  });
}

function savePrefs() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(readerState.prefs));
  } catch {}
}

function isMobileViewport() {
  return window.innerWidth <= 900;
}

function getBookHighlights(bookKey) {
  return readerState.highlights.filter((h) => h.bookKey === bookKey);
}

/* ============================================================================
   4. CLOUD SYNC (Cloudflare D1 via /api/journal/reader/*)
   ============================================================================ */
async function syncFromCloud() {
  const br = bridge();
  if (!br?.apiFetch) return;
  if (readerState.syncInFlightPromise) return readerState.syncInFlightPromise;
  readerState.syncInFlightPromise = (async () => {
    try {
      const [localKeys, res] = await Promise.all([
        BookFileStore.listKeys(),
        br.apiFetch("/reader/state")
      ]);
      readerState.localKeys = localKeys;
      if (res.ok && res.data) {
        readerState.syncedBooks.clear();
        for (const b of res.data.books || []) {
          readerState.syncedBooks.set(b.bookKey, {
            ...b,
            hasLocalFile: localKeys.has(b.bookKey)
          });
        }
        readerState.highlights = Array.isArray(res.data.highlights) ? res.data.highlights : [];
        br.renderVaultView?.();
      }
    } catch (err) {
      console.warn("[StudyReader.syncFromCloud]", err);
    } finally {
      readerState.syncInFlightPromise = null;
    }
  })();
  return readerState.syncInFlightPromise;
}

async function pushBookStateToCloud(bookKey, patch = {}) {
  const br = bridge();
  const current = readerState.syncedBooks.get(bookKey) || {};
  // Omit 280 KB coverDataUrl unless cover explicitly changed (~1,200x smaller page-turn PUT!)
  const payload = {
    bookTitle: patch.bookTitle ?? current.bookTitle ?? bookKey,
    author: patch.author ?? current.author ?? "",
    category: patch.category ?? current.category ?? "thinking",
    format: patch.format ?? current.format ?? "epub",
    fileName: patch.fileName ?? current.fileName ?? "",
    fileSize: patch.fileSize ?? current.fileSize ?? 0,
    ...(patch.coverDataUrl !== undefined ? { coverDataUrl: patch.coverDataUrl } : {}),
    locator: patch.locator !== undefined ? patch.locator : current.locator,
    progressPct: patch.progressPct !== undefined ? patch.progressPct : current.progressPct || 0,
    readingSeconds: patch.readingSeconds !== undefined ? patch.readingSeconds : current.readingSeconds || 0,
    bookmarks: patch.bookmarks !== undefined ? patch.bookmarks : current.bookmarks || [],
    status: patch.status ?? current.status ?? "reading"
  };

  // Optimistic local update
  readerState.syncedBooks.set(bookKey, {
    ...current,
    ...payload,
    coverDataUrl: patch.coverDataUrl !== undefined ? patch.coverDataUrl : current.coverDataUrl ?? null,
    bookKey,
    hasLocalFile: readerState.localKeys.has(bookKey),
    updatedAt: new Date().toISOString()
  });

  if (!br?.apiFetch) return readerState.syncedBooks.get(bookKey);
  const res = await br.apiFetch(`/reader/books/${encodeURIComponent(bookKey)}`, {
    method: "PUT",
    body: JSON.stringify(payload)
  });
  if (res.ok && res.data?.book) {
    const merged = {
      ...current,
      ...res.data.book,
      coverDataUrl:
        res.data.book.coverDataUrl !== undefined
          ? res.data.book.coverDataUrl
          : patch.coverDataUrl !== undefined
            ? patch.coverDataUrl
            : current.coverDataUrl ?? null,
      driveFileId: res.data.book.driveFileId ?? current.driveFileId ?? null,
      driveSyncedAt: res.data.book.driveSyncedAt ?? current.driveSyncedAt ?? null,
      hasLocalFile: readerState.localKeys.has(bookKey)
    };
    readerState.syncedBooks.set(bookKey, merged);
    return merged;
  }
  return readerState.syncedBooks.get(bookKey);
}

const MAX_DRIVE_BOOK_BYTES = 45 * 1024 * 1024;

async function backupBookToGoogleDrive(bookKey, fileOrBlob = null, silent = false) {
  const br = bridge();
  const google = window.StudyGoogle;
  if (!google?.isConnected?.()) {
    if (!silent) br?.showToast?.("请先在设置中绑定 Google 账号", 2000);
    return false;
  }

  const synced = readerState.syncedBooks.get(bookKey);
  let blob = fileOrBlob;
  let fileName = fileOrBlob?.name || synced?.fileName || `${bookKey}.${synced?.format || "epub"}`;

  if (!blob) {
    const rec = await BookFileStore.get(bookKey);
    if (!rec?.blob) {
      if (!silent) br?.showToast?.("本机尚未缓存该书原文件，请先导入原书", 2200);
      return false;
    }
    blob = rec.blob;
    fileName = rec.fileName || fileName;
  }

  if (blob.size > MAX_DRIVE_BOOK_BYTES) {
    if (!silent) br?.showToast?.("该书超过 45MB 边缘上传上限，建议压缩后备份至 Google 云盘", 2800);
    return false;
  }

  if (!silent) br?.showToast?.(`正在备份《${synced?.bookTitle || fileName}》至 Google 云盘书库…`, 2200);
  const res = await google.uploadBookToDrive(bookKey, blob, fileName);
  if (!res?.ok) {
    br?.showToast?.(`《${synced?.bookTitle || fileName}》云盘备份失败：${res?.error || "请右键书脊重试"}`, 3400);
    return false;
  }

  const existing = readerState.syncedBooks.get(bookKey);
  if (existing) {
    existing.driveFileId = res.data?.driveFileId || existing.driveFileId;
    existing.driveSyncedAt = res.data?.syncedAt || new Date().toISOString();
    readerState.syncedBooks.set(bookKey, existing);
  }
  br?.renderVaultView?.();
  if (!$("book-dossier-modal")?.hidden) br?.renderBookDossier?.();
  br?.showToast?.(`《${existing?.bookTitle || fileName}》已备份至 Google 云盘书库 ☁`, 2400);
  return true;
}

async function backupAllLocalBooksToDrive({ onProgress } = {}) {
  const google = window.StudyGoogle;
  if (!google?.isConnected?.()) return { uploaded: 0, skipped: 0, failed: 0 };
  const candidates = Array.from(readerState.syncedBooks.values()).filter(
    (b) => readerState.localKeys.has(b.bookKey) && !b.driveFileId
  );
  let uploaded = 0;
  let skipped = 0;
  let failed = 0;
  for (let i = 0; i < candidates.length; i++) {
    const b = candidates[i];
    if (typeof onProgress === "function") {
      onProgress(i + 1, candidates.length, b.bookTitle || b.bookKey);
    }
    const rec = await BookFileStore.get(b.bookKey);
    if (!rec?.blob || rec.blob.size > MAX_DRIVE_BOOK_BYTES) {
      skipped++;
      continue;
    }
    const ok = await backupBookToGoogleDrive(b.bookKey, rec.blob, true);
    if (ok) uploaded++;
    else failed++;
  }
  return { uploaded, skipped, failed };
}

function scheduleProgressSync() {
  if (readerState.saveProgressTimer) clearTimeout(readerState.saveProgressTimer);
  readerState.saveProgressTimer = setTimeout(() => {
    flushActiveBookProgress();
  }, 2400);
}

async function flushActiveBookProgress() {
  const bookKey = readerState.activeBookKey;
  if (!bookKey) return;
  const book = readerState.syncedBooks.get(bookKey);
  if (!book) return;
  const loc = readerState.currentLocation;
  const pct = loc ? Math.round((loc.fraction || 0) * 1000) / 10 : book.progressPct || 0;
  const nextStatus = pct >= 99 ? "finished" : book.status === "want" ? "reading" : book.status;

  await pushBookStateToCloud(bookKey, {
    locator: loc
      ? {
          cfi: loc.cfi || "",
          fraction: loc.fraction ?? 0,
          pageIndex: loc.pageIndex ?? null,
          chapterLabel: loc.chapterLabel || "",
          pageLabel: loc.pageLabel || `${Math.round(pct)}%`
        }
      : book.locator,
    progressPct: pct,
    readingSeconds: book.readingSeconds || 0,
    status: nextStatus
  });

  if (nextStatus === "finished" && book.status !== "finished") {
    bridge()?.upsertBookCatalogEntry?.({
      bookTitle: book.bookTitle,
      author: book.author,
      category: book.category,
      status: "finished",
      progress: "100%"
    });
    bridge()?.showToast?.(`恭喜读完《${book.bookTitle}》！已自动更新为「已读完」✦`, 2600);
  }
}

async function maybeStampReadingHabit(reasonLabel) {
  const br = bridge();
  const today = getBeijingTodayStr();
  if (!br?.state || readerState.habitStampedDate === today) return;
  const readingHabit =
    (br.state.habits || []).find((h) => h.id === "habit_reading" && !h.archived) ||
    (br.state.habits || []).find((h) => /阅读|读书/.test(h.name) && !h.archived);
  if (!readingHabit) return;
  if (br.isHabitDoneOn?.(readingHabit.id, today)) {
    readerState.habitStampedDate = today;
    return;
  }
  readerState.habitStampedDate = today;
  await br.toggleHabit?.(readingHabit.id, today, true);
  br.showToast?.(`${reasonLabel} · 已自动钤印今日「${readingHabit.name}」印章 ✦`, 2600);
}

/* ============================================================================
   5. E-BOOK IMPORT PIPELINE (Button + Drag-Drop + Dossier Bind)
   ============================================================================ */
async function importFiles(fileList, bindToBookKey = null) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  const br = bridge();

  let lastOpenedKey = null;
  let importedCount = 0;

  for (const file of files) {
    const ext = getFileExt(file.name);
    if (!SUPPORTED_EXTS.has(ext)) {
      br?.showToast?.(`暂不支持 .${ext || "未知"} 格式，请导入 EPUB / PDF / MOBI / AZW3 / FB2 / CBZ / TXT / MD`, 3000);
      continue;
    }

    br?.showToast?.(`正在解析《${cleanFileTitle(file.name)}》…`, 1800);

    let title = cleanFileTitle(file.name);
    let author = "";
    let subject = "";
    let description = "";
    let coverDataUrl = null;
    try {
      const tempBook = await openAnyBookObject(file, ext);
      const metaTitle = extractLangString(tempBook.metadata?.title);
      const metaAuthor = extractLangString(tempBook.metadata?.author);
      subject = extractLangString(tempBook.metadata?.subject);
      description = `${extractLangString(tempBook.metadata?.description)} ${extractLangString(tempBook.metadata?.publisher)}`.trim();
      if (metaTitle && metaTitle.length >= 1) title = metaTitle;
      if (metaAuthor) author = metaAuthor;
      if (typeof tempBook.getCover === "function") {
        const coverBlob = await tempBook.getCover().catch(() => null);
        coverDataUrl = await compressCoverBlobToDataUrl(coverBlob);
      }
      tempBook.destroy?.();
    } catch (err) {
      console.warn("[importFiles metadata fallback]", err);
    }

    let targetKey = bindToBookKey;
    let existingBook = null;
    if (targetKey) {
      existingBook =
        readerState.syncedBooks.get(targetKey) ||
        (br?.buildGroupedBooks?.() || []).find((b) => b.key === targetKey);
      if (existingBook?.bookTitle) title = existingBook.bookTitle;
      if (existingBook?.author && !author) author = existingBook.author;
    } else {
      targetKey = normalizeBookKey(title);
      existingBook =
        readerState.syncedBooks.get(targetKey) ||
        (br?.buildGroupedBooks?.() || []).find((b) => b.key === targetKey);
    }

    const category = existingBook?.category || inferCategoryFromBook(title, author, ext, subject, description);

    try {
      await BookFileStore.put(targetKey, file, { format: ext, fileName: file.name });
      readerState.localKeys.add(targetKey);
    } catch (err) {
      br?.showToast?.(`本地存储电子书失败：${err.message || err}`, 3200);
      continue;
    }

    const finalCoverUrl = coverDataUrl || existingBook?.readerBook?.coverDataUrl || null;
    if (finalCoverUrl && window.StudyCraft?.extractCoverDominantColor) {
      await window.StudyCraft.extractCoverDominantColor(finalCoverUrl).catch(() => {});
    }

    await pushBookStateToCloud(targetKey, {
      bookTitle: title,
      author,
      category,
      format: ext,
      fileName: file.name,
      fileSize: file.size,
      coverDataUrl: finalCoverUrl,
      status: existingBook?.status && existingBook.status !== "want" ? existingBook.status : "reading"
    });

    await br?.upsertBookCatalogEntry?.({
      bookTitle: title,
      author,
      category,
      status: existingBook?.status && existingBook.status !== "want" ? existingBook.status : "reading",
      progress: existingBook?.progress || ""
    });

    // Phase 2: Async background upload to Google Drive E-Book Cloud Vault (<= 45 MB)
    if (window.StudyGoogle?.shouldAutoSyncBooks?.() && file.size <= MAX_DRIVE_BOOK_BYTES) {
      backupBookToGoogleDrive(targetKey, file, true).catch(() => {});
    }

    importedCount++;
    lastOpenedKey = targetKey;
  }

  br?.renderVaultView?.();
  if (bindToBookKey && !$("book-dossier-modal")?.hidden) {
    br?.renderBookDossier?.();
  }

  if (importedCount === 1 && lastOpenedKey) {
    const rb = readerState.syncedBooks.get(lastOpenedKey);
    br?.showToast?.(`已收入胡桃木书架：《${rb?.bookTitle || "电子书"}》(${String(rb?.format || "").toUpperCase()}) ✦`, 2200);
    // Open immediately when importing a single book or relinking inside the reader
    if (!bindToBookKey || !$("sanctuary-reader-overlay")?.hidden) {
      await openBook(lastOpenedKey);
    }
  } else if (importedCount > 1) {
    br?.showToast?.(`已批量上架 ${importedCount} 册电子书至胡桃木书架 ✦`, 2400);
  }
}

/* ============================================================================
   6. READER TYPOGRAPHY, THEMES & PDF ENGINE
   ============================================================================ */
function buildReflowCSS() {
  const p = readerState.prefs;
  const pal = THEME_PALETTES[p.theme] || THEME_PALETTES.xuan;
  const font = FONT_STACKS[p.font] || FONT_STACKS.serif;
  return `
    @namespace epub "http://www.idpf.org/2007/ops";
    html, body {
      background: ${pal.bg} !important;
      color: ${pal.fg} !important;
      font-family: ${font} !important;
      font-size: ${p.fontSize}px !important;
      line-height: ${p.lineHeight} !important;
      -webkit-font-smoothing: antialiased;
      text-rendering: optimizeLegibility;
      hanging-punctuation: allow-end;
    }
    body {
      padding-bottom: 1.5em;
    }
    p, li, dd, dt, blockquote {
      color: ${pal.fg} !important;
      font-family: ${font} !important;
      line-height: ${p.lineHeight} !important;
      text-align: justify;
    }
    p {
      margin: 0.58em 0 !important;
    }
    h1, h2, h3, h4, h5, h6 {
      color: ${pal.fg} !important;
      font-family: ${font} !important;
      line-height: 1.38 !important;
      margin: 1.15em 0 0.72em !important;
      letter-spacing: 0.04em;
      break-after: avoid;
    }
    h3 {
      font-size: 1.34em !important;
    }
    a, a:visited {
      color: ${pal.link} !important;
      text-decoration-color: ${pal.link};
    }
    blockquote {
      margin: 0.9em 0 !important;
      padding: 0.55em 0.9em !important;
      border-left: 3px solid ${pal.link} !important;
      background: ${pal.quoteBg} !important;
      border-radius: 0 8px 8px 0;
    }
    img, svg, figure {
      max-width: 100% !important;
      max-height: 82vh !important;
      height: auto !important;
      object-fit: contain !important;
    }
    img.cover {
      display: block;
      margin-inline: auto;
      border-radius: 4px;
    }
    pre, code {
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace !important;
      font-size: 0.88em !important;
    }
    ::selection {
      background: rgba(216, 154, 62, 0.36);
    }
  `;
}

function applyReaderPreferencesToDOM() {
  const overlay = $("sanctuary-reader-overlay");
  if (!overlay) return;
  const p = readerState.prefs;
  overlay.dataset.readerTheme = p.theme;
  overlay.dataset.readerLayout = p.layout;
  overlay.classList.toggle("is-fixed-layout", Boolean(readerState.isFixedLayout));

  const isPdfNight = readerState.isFixedLayout && p.theme === "ebony" && p.pdfNightInvert;
  overlay.classList.toggle("is-pdf-night-invert", isPdfNight);
  overlay.classList.toggle("is-pdf-cropped", readerState.isFixedLayout && Boolean(p.pdfCrop));

  // Sync popover active states
  overlay.querySelectorAll("[data-set-theme]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.setTheme === p.theme);
  });
  overlay.querySelectorAll("[data-set-layout]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.setLayout === p.layout);
  });
  overlay.querySelectorAll("[data-set-font]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.setFont === p.font);
  });
  overlay.querySelectorAll("[data-pdf-zoom]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.pdfZoom === String(p.pdfZoom));
  });

  const sizeEl = $("reader-font-size-val");
  if (sizeEl) sizeEl.textContent = `${p.fontSize}px`;
  const lhEl = $("reader-lh-val");
  if (lhEl) lhEl.textContent = Number(p.lineHeight).toFixed(2);

  const layoutLabel = $("reader-layout-label");
  if (layoutLabel) {
    if (readerState.isFixedLayout) {
      layoutLabel.textContent = p.pdfSpread ? "双页对开" : "单页精读";
    } else {
      layoutLabel.textContent = p.layout === "spread" ? "双栏对开" : p.layout === "single" ? "单栏居中" : "连续滚动";
    }
  }

  const cropToggle = $("reader-pdf-crop-toggle");
  if (cropToggle) cropToggle.checked = Boolean(p.pdfCrop);
  const nightToggle = $("reader-pdf-night-toggle");
  if (nightToggle) nightToggle.checked = Boolean(p.pdfNightInvert);
  const spreadToggle = $("reader-pdf-spread-toggle");
  if (spreadToggle) spreadToggle.checked = Boolean(p.pdfSpread);

  const reflowCtrl = $("reader-reflow-controls");
  const pdfCtrl = $("reader-pdf-controls");
  if (reflowCtrl) reflowCtrl.hidden = readerState.isFixedLayout;
  if (pdfCtrl) pdfCtrl.hidden = !readerState.isFixedLayout;

  // Apply to active foliate renderer
  const view = readerState.activeView;
  if (!view?.renderer) return;

  if (readerState.isFixedLayout) {
    view.renderer.setAttribute("zoom", String(p.pdfZoom || "fit-page"));
  } else {
    const mobile = isMobileViewport();
    const isScroll = p.layout === "scroll";
    view.renderer.setAttribute("flow", isScroll ? "scrolled" : "paginated");
    view.renderer.setAttribute("max-column-count", mobile || p.layout === "single" ? "1" : "2");
    view.renderer.setAttribute("gap", mobile ? "5%" : "6%");
    view.renderer.setAttribute("margin", mobile ? "24px" : "44px");
    view.renderer.setAttribute("max-inline-size", p.layout === "single" ? "760px" : "680px");
    view.renderer.setAttribute("animated", "");
    view.renderer.setStyles?.(buildReflowCSS());
  }
}

/* ============================================================================
   7. HIGHLIGHTS RENDERING (EPUB Overlayer + PDF TextLayer Painter)
   ============================================================================ */
function drawFoliateAnnotation({ draw, annotation }) {
  const ink = INK_PALETTE[annotation.color] || INK_PALETTE.amber;
  if (annotation.style === "squiggly") {
    draw(Overlayer.squiggly, { color: ink.hex, width: 2.2 });
  } else if (annotation.style === "underline") {
    draw(Overlayer.underline, { color: ink.hex, width: 2.2 });
  } else {
    draw(Overlayer.highlight, { color: ink.hex });
  }
}

function paintPdfHighlightsOnPage(doc, pageIndex) {
  if (!doc || !readerState.activeBookKey) return;
  const textLayer = doc.querySelector(".textLayer");
  if (!textLayer) return;

  // Ensure highlight style exists in PDF iframe
  if (!doc.getElementById("study-pdf-hl-style")) {
    const st = doc.createElement("style");
    st.id = "study-pdf-hl-style";
    st.textContent = `
      .study-pdf-hl-span {
        border-radius: 3px;
        cursor: pointer !important;
        pointer-events: auto !important;
      }
      .study-pdf-hl-span[data-hl-style="squiggly"] {
        background: transparent !important;
        text-decoration: underline wavy;
        text-decoration-thickness: 2px;
      }
    `;
    doc.head?.appendChild(st);
  }

  // Clear previous classes
  textLayer.querySelectorAll(".study-pdf-hl-span").forEach((sp) => {
    sp.classList.remove("study-pdf-hl-span");
    sp.style.background = "";
    sp.style.textDecorationColor = "";
    delete sp.dataset.hlId;
    delete sp.dataset.hlStyle;
  });

  const pagePrefix = `pdf:page:${pageIndex}:`;
  const pageHls = getBookHighlights(readerState.activeBookKey).filter((h) => h.locator.startsWith(pagePrefix));
  if (!pageHls.length) return;

  const spans = Array.from(textLayer.querySelectorAll("span")).filter((s) => s.textContent?.trim());
  for (const hl of pageHls) {
    const ink = INK_PALETTE[hl.color] || INK_PALETTE.amber;
    const targetNorm = hl.quote.replace(/\s+/g, "").toLowerCase();
    if (!targetNorm) continue;

    // Build concatenated span map to locate exact spans covering the quote
    let concat = "";
    const spanRanges = [];
    for (const sp of spans) {
      const piece = sp.textContent.replace(/\s+/g, "").toLowerCase();
      const start = concat.length;
      concat += piece;
      spanRanges.push({ sp, start, end: concat.length });
    }
    const idx = concat.indexOf(targetNorm.slice(0, Math.min(80, targetNorm.length)));
    if (idx < 0) continue;
    const endIdx = idx + targetNorm.length;

    for (const r of spanRanges) {
      if (r.end > idx && r.start < endIdx) {
        r.sp.classList.add("study-pdf-hl-span");
        r.sp.dataset.hlId = hl.id;
        r.sp.dataset.hlStyle = hl.style || "highlight";
        if (hl.style === "squiggly") {
          r.sp.style.textDecorationColor = ink.hex;
        } else {
          r.sp.style.background = ink.soft;
        }
      }
    }
  }
}

async function applyAllAnnotationsToView() {
  const view = readerState.activeView;
  const bookKey = readerState.activeBookKey;
  if (!view || !bookKey) return;
  const list = getBookHighlights(bookKey);

  if (readerState.isFixedLayout) {
    for (const [pageIdx, doc] of readerState.pdfPageDocs.entries()) {
      paintPdfHighlightsOnPage(doc, pageIdx);
    }
    return;
  }

  for (const hl of list) {
    if (!hl.locator || hl.locator.startsWith("pdf:")) continue;
    try {
      await view.addAnnotation({
        value: hl.locator,
        id: hl.id,
        color: hl.color,
        style: hl.style
      });
    } catch {
      // ignore unmounted section CFIs
    }
  }
}

/* ============================================================================
   8. 4-COLOR ORIENTAL INK SELECTION POPOVER & HIGHLIGHT CRUD
   ============================================================================ */
function hideSelectionPopover() {
  const pop = $("reader-selection-pop");
  const ideaBox = $("reader-idea-box");
  if (pop) pop.hidden = true;
  if (ideaBox) ideaBox.hidden = true;
  readerState.pendingSelection = null;
}

function positionSelectionPopover(rect, iframeEl) {
  const pop = $("reader-selection-pop");
  if (!pop) return;
  const frameRect = iframeEl ? iframeEl.getBoundingClientRect() : { left: 0, top: 0 };
  const absLeft = frameRect.left + rect.left + rect.width / 2;
  const absTop = frameRect.top + rect.top;
  const absBottom = frameRect.top + rect.bottom;

  pop.hidden = false;
  const popRect = pop.getBoundingClientRect();
  const margin = 12;
  const x = Math.max(margin, Math.min(window.innerWidth - popRect.width - margin, absLeft - popRect.width / 2));
  let y = absTop - popRect.height - 12;
  if (y < 60) {
    y = Math.min(window.innerHeight - popRect.height - margin, absBottom + 12);
  }
  pop.style.left = `${Math.round(x)}px`;
  pop.style.top = `${Math.round(Math.max(margin, y))}px`;
}

function openSelectionPopover(selInfo, anchorRect, iframeEl) {
  readerState.pendingSelection = {
    color: selInfo.color || "amber",
    style: selInfo.style || "highlight",
    ...selInfo
  };
  const pop = $("reader-selection-pop");
  const delBtn = $("reader-sel-delete-btn");
  const styleBtn = $("reader-sel-style-btn");
  const ideaBox = $("reader-idea-box");
  if (!pop) return;

  pop.querySelectorAll("[data-sel-color]").forEach((btn) => {
    btn.classList.toggle("is-selected", btn.dataset.selColor === readerState.pendingSelection.color);
  });
  if (styleBtn) {
    styleBtn.textContent = readerState.pendingSelection.style === "squiggly" ? "波浪线" : "底色";
  }
  if (delBtn) delBtn.hidden = !readerState.pendingSelection.existingId;
  if (ideaBox) {
    ideaBox.hidden = !selInfo.openIdeaImmediately;
    if (selInfo.openIdeaImmediately) {
      $("reader-idea-quote").textContent = `“${readerState.pendingSelection.quote}”`;
      $("reader-idea-input").value = readerState.pendingSelection.note || "";
    }
  }
  positionSelectionPopover(anchorRect, iframeEl);
  if (selInfo.openIdeaImmediately) {
    setTimeout(() => $("reader-idea-input")?.focus(), 40);
  }
}

async function saveHighlightFromPending({ color, style, note } = {}) {
  const pend = readerState.pendingSelection;
  const bookKey = readerState.activeBookKey;
  if (!pend || !bookKey) return null;

  const finalColor = color || pend.color || "amber";
  const finalStyle = style || pend.style || "highlight";
  const finalNote = note !== undefined ? note : pend.note || "";

  const br = bridge();
  let saved = null;

  if (pend.existingId) {
    const res = await br.apiFetch(`/reader/highlights/${encodeURIComponent(pend.existingId)}`, {
      method: "PUT",
      body: JSON.stringify({ color: finalColor, style: finalStyle, note: finalNote })
    });
    if (res.ok && res.data?.highlight) {
      saved = res.data.highlight;
      const idx = readerState.highlights.findIndex((h) => h.id === saved.id);
      if (idx >= 0) readerState.highlights[idx] = saved;
    } else {
      br?.showToast?.(res?.data?.error || "更新划线批注失败，请稍后重试", 2200);
      return null;
    }
  } else {
    const res = await br.apiFetch("/reader/highlights", {
      method: "POST",
      body: JSON.stringify({
        bookKey,
        locator: pend.locator,
        chapter: pend.chapter || readerState.currentLocation?.chapterLabel || "",
        pageLabel: pend.pageLabel || readerState.currentLocation?.pageLabel || "",
        quote: pend.quote,
        note: finalNote,
        color: finalColor,
        style: finalStyle
      })
    });
    if (res.ok && res.data?.highlight) {
      saved = res.data.highlight;
      readerState.highlights.unshift(saved);
    } else {
      br?.showToast?.(res?.data?.error || "保存划线同步云端失败，请稍后重试", 2200);
      return null;
    }
  }

  if (saved) {
    if (readerState.isFixedLayout) {
      const pageDoc = readerState.pdfPageDocs.get(pend.index);
      if (pageDoc) paintPdfHighlightsOnPage(pageDoc, pend.index);
    } else if (readerState.activeView) {
      await readerState.activeView.addAnnotation({
        value: saved.locator,
        id: saved.id,
        color: saved.color,
        style: saved.style
      });
    }
    readerState.activeView?.deselect?.();
    renderHighlightsWorkbench();
    br?.renderVaultView?.();
    br?.showToast?.(finalNote ? "划线与想法已同步云端 ✦" : `已以「${INK_PALETTE[finalColor]?.label || "墨色"}」划线同步 ✦`, 1800);
    await maybeStampReadingHabit("阅读批注沉淀");
  }
  return saved;
}

async function deleteHighlightById(id) {
  const hl = readerState.highlights.find((h) => h.id === id);
  if (!hl) return;
  const br = bridge();
  const res = await br.apiFetch(`/reader/highlights/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!res.ok) {
    br?.showToast?.("删除划线失败，请稍后重试");
    return;
  }
  readerState.highlights = readerState.highlights.filter((h) => h.id !== id);
  if (readerState.isFixedLayout) {
    for (const [pageIdx, doc] of readerState.pdfPageDocs.entries()) {
      paintPdfHighlightsOnPage(doc, pageIdx);
    }
  } else if (readerState.activeView && hl.locator) {
    try {
      await readerState.activeView.deleteAnnotation({ value: hl.locator });
    } catch {}
  }
  renderHighlightsWorkbench();
  br?.renderVaultView?.();
  br?.showToast?.("已移除该条划线", 1400);
}

/* ============================================================================
   9. TOC, BOOKMARKS, FULL-TEXT SEARCH & READEST RIGHT WORKBENCH
   ============================================================================ */
function renderTOCTree() {
  const listEl = $("reader-toc-list");
  if (!listEl) return;
  const toc = readerState.activeBookObj?.toc || [];
  if (!toc.length) {
    listEl.innerHTML = `<div class="reader-hl-empty">本书未提供内嵌目录，可使用底部进度滑块或全文检索快速跳转。</div>`;
    return;
  }

  const out = [];
  const walk = (items, depth) => {
    for (const item of items) {
      if (!item) continue;
      out.push(`
        <button
          type="button"
          class="reader-toc-item"
          data-toc-href="${escapeHtml(item.href || "")}"
          data-depth="${Math.min(2, depth)}"
        >${escapeHtml(item.label || "未命名章节")}</button>
      `);
      if (Array.isArray(item.subitems) && item.subitems.length) {
        walk(item.subitems, depth + 1);
      }
    }
  };
  walk(toc, 0);
  listEl.innerHTML = out.join("");

  listEl.querySelectorAll("[data-toc-href]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const href = btn.dataset.tocHref;
      if (href && readerState.activeView) {
        await readerState.activeView.goTo(href);
        if (isMobileViewport()) closeReaderDrawers();
      }
    });
  });
}

function highlightActiveTOC(tocItem) {
  const listEl = $("reader-toc-list");
  if (!listEl || !tocItem) return;
  const targetHref = tocItem.href || "";
  listEl.querySelectorAll(".reader-toc-item").forEach((btn) => {
    btn.classList.toggle("is-active", Boolean(targetHref && btn.dataset.tocHref === targetHref));
  });
}

function renderBookmarksList() {
  const listEl = $("reader-bookmarks-list");
  if (!listEl || !readerState.activeBookKey) return;
  const book = readerState.syncedBooks.get(readerState.activeBookKey);
  const bms = book?.bookmarks || [];
  if (!bms.length) {
    listEl.innerHTML = `<div class="reader-hl-empty">尚未添加书签。<br>点击顶部书签图标，把值得回访的页码收进这里。</div>`;
    return;
  }
  listEl.innerHTML = bms
    .map(
      (bm) => `
      <div class="reader-bm-card" data-bm-jump="${escapeHtml(bm.locator)}">
        <div class="reader-bm-row">
          <small>${escapeHtml(bm.chapter || "正文")} · ${escapeHtml(bm.pageLabel || "")}</small>
          <button type="button" class="reader-bm-del" data-bm-del="${escapeHtml(bm.id)}" title="删除书签">✕</button>
        </div>
        <p>${escapeHtml(bm.excerpt || "已标记当前阅读位置")}</p>
      </div>
    `
    )
    .join("");

  listEl.querySelectorAll("[data-bm-jump]").forEach((card) => {
    card.addEventListener("click", async (ev) => {
      if (ev.target.closest("[data-bm-del]")) return;
      const loc = card.dataset.bmJump;
      if (loc && readerState.activeView) {
        await jumpToLocator(loc);
        if (isMobileViewport()) closeReaderDrawers();
      }
    });
  });
  listEl.querySelectorAll("[data-bm-del]").forEach((btn) => {
    btn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      const id = btn.dataset.bmDel;
      const next = bms.filter((b) => b.id !== id);
      await pushBookStateToCloud(readerState.activeBookKey, { bookmarks: next });
      renderBookmarksList();
      updateBookmarkButtonState();
      bridge()?.showToast?.("已移除书签", 1300);
    });
  });
}

function updateBookmarkButtonState() {
  const btn = $("reader-bookmark-btn");
  if (!btn || !readerState.activeBookKey) return;
  const book = readerState.syncedBooks.get(readerState.activeBookKey);
  const curLoc = readerState.currentLocation?.cfi || (readerState.isFixedLayout ? `pdf:page:${readerState.currentLocation?.pageIndex ?? 0}` : "");
  const isMarked = Boolean(curLoc && (book?.bookmarks || []).some((b) => b.locator === curLoc));
  btn.setAttribute("aria-pressed", String(isMarked));
}

async function toggleCurrentBookmark() {
  const bookKey = readerState.activeBookKey;
  if (!bookKey) return;
  const book = readerState.syncedBooks.get(bookKey);
  const loc = readerState.currentLocation;
  const locator = loc?.cfi || (readerState.isFixedLayout ? `pdf:page:${loc?.pageIndex ?? 0}` : "");
  if (!locator) return;

  const existing = book?.bookmarks || [];
  const idx = existing.findIndex((b) => b.locator === locator);
  let next;
  if (idx >= 0) {
    next = existing.filter((_, i) => i !== idx);
    bridge()?.showToast?.("已取消当前页书签", 1400);
  } else {
    const excerpt = (loc?.excerpt || loc?.chapterLabel || `阅读进度 ${loc?.pageLabel || ""}`).slice(0, 140);
    next = [
      {
        id: `bm_${Date.now().toString(36)}`,
        locator,
        chapter: loc?.chapterLabel || book?.bookTitle || "正文",
        pageLabel: loc?.pageLabel || "",
        excerpt,
        createdAt: new Date().toISOString()
      },
      ...existing
    ];
    bridge()?.showToast?.("已夹入一枚丝带书签 ✦", 1600);
  }

  await pushBookStateToCloud(bookKey, { bookmarks: next });
  renderBookmarksList();
  updateBookmarkButtonState();
}

async function runFullTextSearch(query) {
  const mySeq = ++readerState.searchSeq;
  const q = String(query || "").trim();
  const statusEl = $("reader-search-status");
  const resultsEl = $("reader-search-results");
  if (!statusEl || !resultsEl) return;
  resultsEl.innerHTML = "";
  if (!q) {
    readerState.activeView?.clearSearch?.();
    statusEl.textContent = "输入词句回车即可在整本书中精准定位";
    return;
  }

  if (readerState.isFixedLayout) {
    statusEl.textContent = "正在当前 PDF 已加载页中检索…";
    const hits = [];
    for (const [pageIdx, doc] of readerState.pdfPageDocs.entries()) {
      const txt = doc.querySelector(".textLayer")?.textContent || "";
      const pos = txt.toLowerCase().indexOf(q.toLowerCase());
      if (pos >= 0) {
        hits.push({
          label: `第 ${pageIdx + 1} 页`,
          locator: `pdf:page:${pageIdx}`,
          pre: txt.slice(Math.max(0, pos - 26), pos),
          match: txt.slice(pos, pos + q.length),
          post: txt.slice(pos + q.length, pos + q.length + 42)
        });
      }
    }
    if (mySeq !== readerState.searchSeq) return;
    statusEl.textContent = hits.length ? `已找到 ${hits.length} 处匹配` : "当前已翻阅页中暂未匹配到该词";
    resultsEl.innerHTML = hits
      .map(
        (h) => `
        <button type="button" class="reader-search-hit" data-search-loc="${escapeHtml(h.locator)}">
          <small>${escapeHtml(h.label)}</small>
          <p>${escapeHtml(h.pre)}<mark>${escapeHtml(h.match)}</mark>${escapeHtml(h.post)}</p>
        </button>`
      )
      .join("");
    resultsEl.querySelectorAll("[data-search-loc]").forEach((b) =>
      b.addEventListener("click", () => jumpToLocator(b.dataset.searchLoc))
    );
    return;
  }

  const view = readerState.activeView;
  if (!view?.search) return;
  statusEl.textContent = "正在检索全书……";
  let count = 0;

  try {
    const seenSnippets = new Set();
    for await (const res of view.search({ query: q, matchCase: false })) {
      if (mySeq !== readerState.searchSeq || readerState.activeView !== view || $("sanctuary-reader-overlay")?.hidden) {
        return;
      }
      if (res === "done") break;
      if (res.progress !== undefined) {
        statusEl.textContent = `检索中 ${Math.round(res.progress * 100)}%（已发现 ${count} 处）`;
      }
      if (Array.isArray(res.subitems)) {
        for (const sub of res.subitems) {
          if (mySeq !== readerState.searchSeq) return;
          const preText = String(sub.excerpt?.pre || "");
          const matchText = String(sub.excerpt?.match || q);
          const postText = String(sub.excerpt?.post || "");
          // Collapse duplicate overlapping snippets within the exact same short sentence
          const sig = `${res.label || ""}|${(preText + matchText + postText).replace(/\s+/g, "").slice(0, 42)}`;
          if (seenSnippets.has(sig)) continue;
          seenSnippets.add(sig);

          count++;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "reader-search-hit";
          btn.innerHTML = `
            <small>${escapeHtml(res.label || "正文")} · #${count}</small>
            <p>${escapeHtml(preText)}<mark>${escapeHtml(matchText)}</mark>${escapeHtml(postText)}</p>
          `;
          btn.addEventListener("click", async () => {
            await view.goTo(sub.cfi);
            if (isMobileViewport()) closeReaderDrawers();
          });
          resultsEl.appendChild(btn);
          if (count >= 120) break;
        }
      }
      if (count >= 120) break;
    }
    if (mySeq !== readerState.searchSeq) return;
    statusEl.textContent = count ? `全书共找到 ${count} 处匹配` : "全书未检索到相关内容";
  } catch (err) {
    if (mySeq !== readerState.searchSeq) return;
    console.warn("[runFullTextSearch]", err);
    statusEl.textContent = "检索时出现波动，请重试";
  }
}

async function jumpToLocator(locator) {
  const view = readerState.activeView;
  if (!view || !locator) return;
  if (locator.startsWith("pdf:page:")) {
    const pageIdx = Number(locator.split(":")[2]) || 0;
    await view.goTo(pageIdx);
    return;
  }
  await view.goTo(locator);
}

function renderHighlightsWorkbench() {
  const bookKey = readerState.activeBookKey;
  const listEl = $("reader-highlights-list");
  const countBadge = $("reader-notes-count");
  const submeta = $("reader-right-submeta");
  if (!bookKey || !listEl) return;

  const allHls = getBookHighlights(bookKey);
  if (countBadge) countBadge.textContent = String(allHls.length);
  if (submeta) submeta.textContent = `${allHls.length} 条划线 · 云端同步`;

  const filtered =
    readerState.hlFilterColor === "all"
      ? allHls
      : allHls.filter((h) => h.color === readerState.hlFilterColor);

  if (!filtered.length) {
    listEl.innerHTML = `
      <div class="reader-hl-empty">
        ${allHls.length ? "当前墨色下暂无划线。" : "在正文中划选任意段落，即可用朱砂、琥珀、黛青、松烟四色标记并写下想法，一键炼成原则卡。"}
      </div>`;
    return;
  }

  const book = readerState.syncedBooks.get(bookKey);
  listEl.innerHTML = filtered
    .map(
      (hl) => `
      <article class="reader-hl-card" data-hl-color="${escapeHtml(hl.color)}" data-hl-id="${escapeHtml(hl.id)}">
        <div class="reader-hl-top">
          <span>${escapeHtml(hl.chapter || book?.bookTitle || "正文")}</span>
          <span>${escapeHtml(hl.pageLabel || "")}</span>
        </div>
        <p class="reader-hl-quote" data-hl-jump="${escapeHtml(hl.locator)}" title="点击跳回原文位置">${escapeHtml(formatDisplayQuote(hl.quote))}</p>
        ${hl.note ? `<div class="reader-hl-note">${escapeHtml(hl.note)}</div>` : ""}
        <div class="reader-hl-actions">
          <button type="button" data-hl-edit-note="${escapeHtml(hl.id)}">${hl.note ? "改想法" : "+ 写想法"}</button>
          <button type="button" data-hl-distill="${escapeHtml(hl.id)}">✦ 炼成原则卡</button>
          <button type="button" data-hl-clip="${escapeHtml(hl.id)}">→ 铜夹</button>
          <button type="button" class="is-danger" data-hl-del="${escapeHtml(hl.id)}">删除</button>
        </div>
      </article>`
    )
    .join("");

  listEl.querySelectorAll("[data-hl-jump]").forEach((el) => {
    el.addEventListener("click", async () => {
      await jumpToLocator(el.dataset.hlJump);
      if (isMobileViewport()) closeReaderDrawers();
    });
  });

  listEl.querySelectorAll("[data-hl-edit-note]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const hl = allHls.find((x) => x.id === btn.dataset.hlEditNote);
      if (!hl || btn.disabled) return;
      const nextNote = window.prompt("编辑这条划线的想法 / 批注：", hl.note || "");
      if (nextNote === null) return;
      btn.disabled = true;
      readerState.pendingSelection = {
        existingId: hl.id,
        locator: hl.locator,
        quote: hl.quote,
        color: hl.color,
        style: hl.style,
        note: nextNote.trim(),
        index: hl.locator.startsWith("pdf:page:") ? Number(hl.locator.split(":")[2]) || 0 : 0
      };
      try {
        await saveHighlightFromPending({ note: nextNote.trim() });
      } finally {
        readerState.pendingSelection = null;
        btn.disabled = false;
      }
    });
  });

  listEl.querySelectorAll("[data-hl-distill]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const hl = allHls.find((x) => x.id === btn.dataset.hlDistill);
      if (hl) promoteHighlightToPrinciple(hl);
    });
  });

  listEl.querySelectorAll("[data-hl-clip]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const hl = allHls.find((x) => x.id === btn.dataset.hlClip);
      if (hl) clipHighlightToStudy(hl);
    });
  });

  listEl.querySelectorAll("[data-hl-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        await deleteHighlightById(btn.dataset.hlDel);
      } finally {
        btn.disabled = false;
      }
    });
  });
}

function promoteHighlightToPrinciple(hl) {
  const book = readerState.syncedBooks.get(hl.bookKey || readerState.activeBookKey);
  const bookTitle = book?.bookTitle || "电子书摘录";
  const content = hl.note
    ? `> “${hl.quote}”\n\n${hl.note}`
    : `“${hl.quote}”`;
  bridge()?.openInsightModal?.({
    title: (hl.note || hl.quote).slice(0, 38),
    content,
    category: "reading",
    sourceDate: getBeijingTodayStr(),
    sourceLabel: `《${bookTitle}》${hl.chapter ? ` · ${hl.chapter}` : ""}`,
    tags: ["读书洞见", bookTitle.slice(0, 14)]
  });
}

function clipHighlightToStudy(hl) {
  const book = readerState.syncedBooks.get(hl.bookKey || readerState.activeBookKey);
  const bookTitle = book?.bookTitle || "电子书";
  const citation = `> 「${hl.quote}」 ——《${bookTitle}》${hl.chapter ? ` · ${hl.chapter}` : ""}${hl.note ? `\n思考：${hl.note}` : ""}`;
  bridge()?.appendToTodayGlimmer?.(citation);
}

function exportBookHighlightsMarkdown(bookKey) {
  const key = bookKey || readerState.activeBookKey;
  if (!key) return;
  const book =
    readerState.syncedBooks.get(key) ||
    (bridge()?.buildGroupedBooks?.() || []).find((b) => b.key === key);
  const title = book?.bookTitle || "读书笔记";
  const hls = getBookHighlights(key);
  const bms = book?.bookmarks || [];

  const lines = [
    `# 《${title}》阅读划线与笔记`,
    "",
    `- **作者**：${book?.author || "未填"}`,
    `- **进度**：${Math.round(book?.progressPct || 0)}%`,
    `- **累计阅读时长**：${Math.round((book?.readingSeconds || 0) / 60)} 分钟`,
    `- **导出时间**：${bridge()?.getTodayStr?.() || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)} (北京时间)`,
    "",
    `## 四色划线与想法（共 ${hls.length} 条）`,
    ""
  ];

  for (const hl of hls) {
    const inkLabel = INK_PALETTE[hl.color]?.label || "琥珀金";
    lines.push(`### ${hl.chapter || "正文"} ${hl.pageLabel ? `(${hl.pageLabel})` : ""} · [${inkLabel}]`);
    lines.push(`> ${hl.quote}`);
    if (hl.note) {
      lines.push("");
      lines.push(`**想法**：${hl.note}`);
    }
    lines.push("");
  }

  if (bms.length) {
    lines.push(`## 书签（${bms.length} 枚）`, "");
    for (const bm of bms) {
      lines.push(`- **${bm.chapter || "正文"}** (${bm.pageLabel || ""})：${bm.excerpt || ""}`);
    }
    lines.push("");
  }

  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${title}-阅读笔记.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  bridge()?.showToast?.(`已导出《${title}》Markdown 笔记 ✦`, 1800);
}

/* ============================================================================
   10. IFRAME INTERACTION BINDING (Tap Zones, Swipe, Wheel, Text Selection)
   ============================================================================ */
function bindSectionIframeEvents(doc, index) {
  if (!doc || doc._studyReaderBound) return;
  doc._studyReaderBound = true;

  const view = readerState.activeView;
  const getIframeEl = () => {
    try {
      return doc.defaultView?.frameElement || $("reader-viewport");
    } catch {
      return $("reader-viewport");
    }
  };

  if (readerState.isFixedLayout) {
    readerState.pdfPageDocs.delete(index);
    readerState.pdfPageDocs.set(index, doc);
    const prevObs = readerState.pdfPageObservers.get(index);
    if (prevObs) {
      try { prevObs.disconnect(); } catch {}
      readerState.pdfPageObservers.delete(index);
    }
    // Strict LRU cap (<= 4 PDF page docs) prevents unbounded multi-page canvas RAM growth!
    while (readerState.pdfPageDocs.size > 4) {
      const oldestIdx = readerState.pdfPageDocs.keys().next().value;
      readerState.pdfPageDocs.delete(oldestIdx);
      const evictedObs = readerState.pdfPageObservers.get(oldestIdx);
      if (evictedObs) {
        try { evictedObs.disconnect(); } catch {}
        readerState.pdfPageObservers.delete(oldestIdx);
      }
    }
    const tl = doc.querySelector(".textLayer");
    if (tl) {
      const mo = new MutationObserver(() => paintPdfHighlightsOnPage(doc, index));
      mo.observe(tl, { childList: true });
      readerState.pdfPageObservers.set(index, mo);
      setTimeout(() => paintPdfHighlightsOnPage(doc, index), 220);
    }
  }

  // Keyboard shortcuts mirrored inside iframe
  doc.addEventListener("keydown", (ev) => {
    if (isHigherModalOpen()) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      handleEscape();
      return;
    }
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "f") {
      ev.preventDefault();
      openLeftDrawer("search");
      return;
    }
    if (ev.shiftKey && ev.key === "ArrowLeft") {
      ev.preventDefault();
      view?.renderer?.prevSection?.();
    } else if (ev.shiftKey && ev.key === "ArrowRight") {
      ev.preventDefault();
      view?.renderer?.nextSection?.();
    } else if (ev.key === "ArrowLeft" || ev.key === "PageUp") {
      ev.preventDefault();
      view?.goLeft?.();
    } else if (ev.key === "ArrowRight" || ev.key === "PageDown" || (ev.key === " " && !ev.shiftKey)) {
      ev.preventDefault();
      view?.goRight?.();
    }
  });

  // Desktop mousewheel page-turn in paginated reflow mode
  doc.addEventListener(
    "wheel",
    (ev) => {
      if (readerState.isFixedLayout || readerState.prefs.layout === "scroll") return;
      const now = Date.now();
      if (now < readerState.wheelLockUntil) return;
      if (Math.abs(ev.deltaY) < 18 && Math.abs(ev.deltaX) < 18) return;
      ev.preventDefault();
      readerState.wheelLockUntil = now + 260;
      const delta = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
      if (delta > 0) view?.goRight?.();
      else view?.goLeft?.();
    },
    { passive: false }
  );

  // Touch swipe for PDF/fixed-layout (EPUB paginator handles touch natively)
  let touchStartX = 0;
  let touchStartY = 0;
  doc.addEventListener(
    "touchstart",
    (ev) => {
      if (ev.touches.length !== 1) return;
      touchStartX = ev.touches[0].clientX;
      touchStartY = ev.touches[0].clientY;
    },
    { passive: true }
  );
  doc.addEventListener(
    "touchend",
    (ev) => {
      if (!readerState.isFixedLayout || !ev.changedTouches.length) return;
      const dx = ev.changedTouches[0].clientX - touchStartX;
      const dy = ev.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0) view?.goRight?.();
        else view?.goLeft?.();
      }
    },
    { passive: true }
  );

  // Selection detection -> 4-Color Oriental Ink Floating Bar
  const inspectSelection = () => {
    setTimeout(() => {
      const sel = doc.defaultView?.getSelection?.();
      if (!sel || sel.isCollapsed || !sel.rangeCount) return;
      const quote = cleanSelectionQuote(sel.toString());
      if (!quote || quote.length < 1) return;
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) return;

      const locator = readerState.isFixedLayout
        ? `pdf:page:${index}:${hashTextShort(quote)}`
        : view?.getCFI?.(index, range) || "";
      if (!locator) return;

      openSelectionPopover(
        {
          locator,
          quote,
          index,
          chapter: readerState.currentLocation?.chapterLabel || "",
          pageLabel: readerState.currentLocation?.pageLabel || "",
          color: "amber",
          style: "highlight",
          existingId: null,
          openIdeaImmediately: false
        },
        rect,
        getIframeEl()
      );
    }, 55);
  };

  doc.addEventListener("mouseup", inspectSelection);
  doc.addEventListener("touchend", inspectSelection);

  // Click handler: PDF highlight hit + WeChat Read Mobile 28% / 44% / 28% tap zones
  doc.addEventListener("click", (ev) => {
    if (ev.target.closest?.("a[href]")) return;

    // Clicking an existing painted PDF highlight opens quick edit popover
    const pdfHlSpan = ev.target.closest?.(".study-pdf-hl-span");
    if (pdfHlSpan && pdfHlSpan.dataset.hlId) {
      const hl = readerState.highlights.find((h) => h.id === pdfHlSpan.dataset.hlId);
      if (hl) {
        ev.stopPropagation();
        openSelectionPopover(
          {
            existingId: hl.id,
            locator: hl.locator,
            quote: hl.quote,
            note: hl.note,
            color: hl.color,
            style: hl.style,
            index,
            openIdeaImmediately: false
          },
          pdfHlSpan.getBoundingClientRect(),
          getIframeEl()
        );
        return;
      }
    }

    const sel = doc.defaultView?.getSelection?.();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return;

    // Close open popovers on neutral tap
    const typoPop = $("reader-typo-popover");
    if (typoPop && !typoPop.hidden) typoPop.hidden = true;
    const selPop = $("reader-selection-pop");
    if (selPop && !selPop.hidden) hideSelectionPopover();

    // Mobile WeChat Read Tap Zones: Left 28% Prev | Center 44% Chrome Toggle | Right 28% Next
    if (isMobileViewport()) {
      const iframeRect = getIframeEl()?.getBoundingClientRect?.() || { left: 0 };
      const viewportX = iframeRect.left + ev.clientX;
      const ratio = viewportX / Math.max(1, window.innerWidth);
      const overlay = $("sanctuary-reader-overlay");
      const allowEdgeTurn = readerState.isFixedLayout || readerState.prefs.layout !== "scroll";
      if (allowEdgeTurn && ratio < 0.28) {
        overlay?.classList.add("is-mobile-chrome-hidden");
        $("reader-mobile-progress-sheet").hidden = true;
        view?.goLeft?.();
      } else if (allowEdgeTurn && ratio > 0.72) {
        overlay?.classList.add("is-mobile-chrome-hidden");
        $("reader-mobile-progress-sheet").hidden = true;
        view?.goRight?.();
      } else {
        overlay?.classList.toggle("is-mobile-chrome-hidden");
        if (overlay?.classList.contains("is-mobile-chrome-hidden")) {
          $("reader-mobile-progress-sheet").hidden = true;
        }
      }
    }
  });
}

/* ============================================================================
   11. OPEN & CLOSE READER LIFECYCLE
   ============================================================================ */
function closeReaderDrawers() {
  const left = $("reader-left-drawer");
  const right = $("reader-right-drawer");
  const typo = $("reader-typo-popover");
  const progSheet = $("reader-mobile-progress-sheet");
  if (left) left.hidden = true;
  if (right) right.hidden = true;
  if (typo) typo.hidden = true;
  if (progSheet) progSheet.hidden = true;
  $("reader-toc-btn")?.classList.remove("is-active");
  $("reader-notes-btn")?.classList.remove("is-active");
  $("reader-notes-btn")?.setAttribute("aria-expanded", "false");
  $("reader-typo-btn")?.setAttribute("aria-expanded", "false");
  document.querySelectorAll("#reader-mobile-bar button").forEach((b) => b.classList.remove("is-active"));
}

function openLeftDrawer(tab = "toc") {
  const left = $("reader-left-drawer");
  if (!left) return;
  if (isMobileViewport()) {
    $("reader-right-drawer").hidden = true;
    $("reader-typo-popover").hidden = true;
    $("reader-mobile-progress-sheet").hidden = true;
  }
  left.hidden = false;
  $("reader-toc-btn")?.classList.add("is-active");

  left.querySelectorAll("[data-left-tab]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.leftTab === tab);
  });
  $("reader-panel-toc").hidden = tab !== "toc";
  $("reader-panel-bookmarks").hidden = tab !== "bookmarks";
  $("reader-panel-search").hidden = tab !== "search";

  if (tab === "search") {
    setTimeout(() => $("reader-search-input")?.focus(), 40);
  } else if (tab === "bookmarks") {
    renderBookmarksList();
  }
}

function toggleRightDrawer(forceOpen) {
  const right = $("reader-right-drawer");
  if (!right) return;
  const nextOpen = typeof forceOpen === "boolean" ? forceOpen : right.hidden;
  if (nextOpen && isMobileViewport()) {
    $("reader-left-drawer").hidden = true;
    $("reader-typo-popover").hidden = true;
    $("reader-mobile-progress-sheet").hidden = true;
  }
  right.hidden = !nextOpen;
  $("reader-notes-btn")?.classList.toggle("is-active", nextOpen);
  $("reader-notes-btn")?.setAttribute("aria-expanded", String(nextOpen));
  if (nextOpen) renderHighlightsWorkbench();
}

function startReadingSessionTimers() {
  stopReadingSessionTimers();
  readerState.sessionReadingSeconds = 0;

  const syncIncenseMirror = () => {
    if (document.hidden) return;
    const btn = $("reader-incense-btn");
    const lbl = $("reader-incense-label");
    if (!btn || !lbl) return;
    const burning = Boolean(bridge()?.isIncenseBurning?.());
    btn.classList.toggle("is-burning", burning);
    lbl.textContent = burning ? bridge()?.getIncenseClockText?.() || "燃香中" : "点香";
  };

  syncIncenseMirror();
  readerState.incenseMirrorInterval = setInterval(syncIncenseMirror, 1000);

  readerState.readingTimerInterval = setInterval(() => {
    if (document.hidden || !readerState.activeBookKey) return;
    readerState.sessionReadingSeconds++;
    const book = readerState.syncedBooks.get(readerState.activeBookKey);
    if (book) {
      book.readingSeconds = (book.readingSeconds || 0) + 1;
    }
    const badge = $("reader-reading-timer-badge");
    if (badge) badge.textContent = formatDurationMMSS(readerState.sessionReadingSeconds);

    if (readerState.sessionReadingSeconds === 600) {
      maybeStampReadingHabit("沉浸阅读满 10 分钟");
    }
    if (readerState.sessionReadingSeconds % 60 === 0) {
      flushActiveBookProgress();
    }
  }, 1000);
}

function stopReadingSessionTimers() {
  if (readerState.readingTimerInterval) {
    clearInterval(readerState.readingTimerInterval);
    readerState.readingTimerInterval = null;
  }
  if (readerState.incenseMirrorInterval) {
    clearInterval(readerState.incenseMirrorInterval);
    readerState.incenseMirrorInterval = null;
  }
}

function destroyActiveView() {
  hideSelectionPopover();
  for (const mo of readerState.pdfPageObservers.values()) {
    try { mo.disconnect(); } catch {}
  }
  readerState.pdfPageObservers.clear();
  for (const mo of readerState.sectionObservers) {
    try { mo.disconnect(); } catch {}
  }
  readerState.sectionObservers.clear();
  readerState.pdfPageDocs.clear();
  if (readerState.activeView) {
    try {
      readerState.activeView.close();
      readerState.activeView.remove();
    } catch {}
    readerState.activeView = null;
  }
  if (readerState.activeBookObj) {
    try {
      readerState.activeBookObj.destroy?.();
    } catch {}
    readerState.activeBookObj = null;
  }
  // Explicitly release up to 45 MB File/Blob & selection references so GC reclaims immediately!
  readerState.activeFileRecord = null;
  readerState.currentLocation = null;
  readerState.pendingSelection = null;
  const viewport = $("reader-viewport");
  if (viewport) viewport.innerHTML = "";
}

let activeBookLaunch = null;
let isClosingReader = false;

function shouldPlayBook3DTransition() {
  if (isMobileViewport()) return false;
  if (window.matchMedia?.("(pointer: coarse)")?.matches) return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return false;
  return true;
}

function shouldPlayBookLaunchAnimation(sourceSpineEl) {
  if (!sourceSpineEl || !(sourceSpineEl instanceof Element)) return false;
  if (!shouldPlayBook3DTransition()) return false;
  const rect = sourceSpineEl.getBoundingClientRect();
  return rect.width >= 16 && rect.height >= 60 && rect.bottom > 0 && rect.top < window.innerHeight;
}

function findVisibleShelfSpine(bookKey) {
  if (!bookKey) return null;
  const stage = $("bookshelf-spine-stage");
  if (!stage || stage.hidden || window.getComputedStyle(stage).display === "none") return null;
  const booksPanel = $("vault-panel-books");
  if (booksPanel && (booksPanel.hidden || window.getComputedStyle(booksPanel).display === "none")) {
    return null;
  }
  const safeKey =
    typeof CSS !== "undefined" && typeof CSS.escape === "function"
      ? CSS.escape(bookKey)
      : String(bookKey).replace(/["\\]/g, "\\$&");
  const spineEl = stage.querySelector(`.walnut-book-spine[data-spine-book-key="${safeKey}"]`);
  if (!spineEl) return null;
  const rect = spineEl.getBoundingClientRect();
  return rect.width >= 16 && rect.height >= 60 && rect.bottom > 0 && rect.top < window.innerHeight ? spineEl : null;
}

function cleanupActiveBookLaunch() {
  if (!activeBookLaunch) return;
  const st = activeBookLaunch;
  activeBookLaunch = null;
  for (const timer of st.timers || []) clearTimeout(timer);
  for (const raf of st.rafs || []) cancelAnimationFrame(raf);
  for (const anim of st.anims || []) {
    try {
      anim.cancel();
    } catch {}
  }
  if (st.sourceSpineEl) {
    st.sourceSpineEl.classList.remove("is-pulled-from-shelf");
    st.sourceSpineEl.closest(".walnut-spine-slot")?.classList.remove("has-pulled-gap");
  }
  if (st.targetSpineEl && st.targetSpineEl !== st.sourceSpineEl) {
    st.targetSpineEl.classList.remove("is-pulled-from-shelf");
    st.targetSpineEl.closest(".walnut-spine-slot")?.classList.remove("has-pulled-gap");
  }
  try {
    st.stageEl?.remove();
  } catch {}
  document.body.classList.remove("is-book-launching");
}

function smootherstep01(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(1e-5, b - a)));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function waitTwoFrames() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
}

// Wait until foliate-view has actually painted at least 2 frames (and first PDF canvas/text if fixed-layout)
// behind the opaque paper veil so dissolving the veil reveals crisp content with ZERO blank/white flash!
function waitForReaderPaintReady(view) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const maxCap = setTimeout(finish, 110);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (readerState.isFixedLayout && view?.renderer?.getContents) {
          requestAnimationFrame(() => {
            clearTimeout(maxCap);
            finish();
          });
        } else {
          clearTimeout(maxCap);
          finish();
        }
      });
    });
  });
}

function computeBook3DMetrics(spineEl) {
  const rect = spineEl.getBoundingClientRect();
  const vw = window.innerWidth || 1440;
  const vh = window.innerHeight || 900;

  // Author 3D geometry at 2x native pixels (scales 0.5 <-> ~1.34) so Chromium rasterizes ONCE before frame 0
  // with ZERO mid-flight multi-megapixel texture re-rasterization!
  const T_raw = Math.max(36, Math.min(68, Math.round(spineEl.offsetWidth || rect.width)));
  const H_raw = Math.max(180, Math.min(244, Math.round(spineEl.offsetHeight || rect.height)));
  const W_raw = Math.round(H_raw * 0.72);
  const W_nat = W_raw * 2;
  const H_nat = H_raw * 2;
  const T_nat = T_raw * 2;
  const halfT = T_raw;

  const startScale = 0.5;
  const startX = rect.left + rect.width * 0.5;
  const startY = rect.top + rect.height * 0.5 - H_raw;

  const midScale = Math.min(1.08, Math.max(0.76, (vh * 0.56) / H_nat));
  const midX = vw * 0.5 - W_nat * midScale * 0.5;
  const midY = vh * 0.5 - H_raw;

  const openScale = Math.min(1.48, Math.max(1.08, Math.max((vw * 0.44) / W_nat, (vh * 0.88) / H_nat)));
  const openX = vw * 0.5;
  const openY = vh * 0.5 - H_raw;

  return {
    rect,
    vw,
    vh,
    T_raw,
    H_raw,
    W_raw,
    W_nat,
    H_nat,
    T_nat,
    halfT,
    startScale,
    startX,
    startY,
    midScale,
    midX,
    midY,
    openScale,
    openX,
    openY
  };
}

function buildBook3DStage(spineEl, syncedBook, modeTag = "gpu-spline-28") {
  const m = computeBook3DMetrics(spineEl);

  // Resolve exact spine visual style (custom color / cover-extracted color / category Song brocade)
  const cs = window.getComputedStyle(spineEl);
  const spineBgVar = cs.getPropertyValue("--spine-bg").trim();
  const coverBg =
    spineBgVar ||
    (cs.backgroundColor && cs.backgroundColor !== "rgba(0, 0, 0, 0)" ? cs.backgroundColor : "linear-gradient(180deg, #2D3E58, #1E2A3D)");
  const isLightSpine = spineEl.classList.contains("is-light-spine");

  // Match the exact paper palette of the reader theme!
  const activeThemeKey = readerState.prefs.theme || (document.body.classList.contains("dark-mode") ? "ebony" : "xuan");
  const pal = THEME_PALETTES[activeThemeKey] || THEME_PALETTES.xuan;
  const isEbony = activeThemeKey === "ebony";
  const endpaperBg = isEbony ? "#251E19" : activeThemeKey === "celadon" ? "#D6E3D9" : activeThemeKey === "parchment" ? "#E8D9B8" : "#EFE6D6";
  const edgeA = isEbony ? "#352C25" : "#F5EDE0";
  const edgeB = isEbony ? "#261F1A" : "#E1D3BA";

  const title = syncedBook?.bookTitle || spineEl.querySelector(".spine-title-vertical")?.textContent?.trim() || "未命名书目";
  const author = syncedBook?.author || "";
  const fmt = String(syncedBook?.format || spineEl.querySelector(".spine-format-tag")?.textContent || "BOOK")
    .trim()
    .slice(0, 4)
    .toUpperCase();
  const coverUrl = syncedBook?.coverDataUrl || "";
  const chapterHint =
    readerState.currentLocation?.chapterLabel ||
    syncedBook?.locator?.chapterLabel ||
    (author ? `${author} · 著` : "午后书房 · 展卷精读");

  const stageEl = document.createElement("div");
  stageEl.id = "book-launch-stage";
  stageEl.className = "book-launch-stage";
  stageEl.setAttribute("aria-hidden", "true");
  stageEl.dataset.launchMode = modeTag;
  stageEl.style.setProperty("--b3d-w", `${m.W_nat}px`);
  stageEl.style.setProperty("--b3d-h", `${m.H_nat}px`);
  stageEl.style.setProperty("--b3d-t", `${m.T_nat}px`);
  stageEl.style.setProperty("--b3d-half-t", `${m.halfT}px`);
  stageEl.style.setProperty("--b3d-cover-bg", coverBg);
  stageEl.style.setProperty("--launch-paper-bg", pal.bg);
  stageEl.style.setProperty("--launch-ink", pal.fg);
  stageEl.style.setProperty("--launch-muted", pal.muted);
  stageEl.style.setProperty("--launch-endpaper-bg", endpaperBg);
  stageEl.style.setProperty("--launch-edge-a", edgeA);
  stageEl.style.setProperty("--launch-edge-b", edgeB);

  const frontCoverHtml = coverUrl
    ? `<img src="${escapeHtml(coverUrl)}" alt="" decoding="async">`
    : `<div class="b3d-cover-frame">
         <span class="b3d-cover-seal">藏</span>
         <strong class="b3d-cover-title">${escapeHtml(title)}</strong>
         <small class="b3d-cover-author">${escapeHtml(author || "午后书房藏本")}</small>
       </div>`;

  // Mirror the real shelf spine's adaptively fitted font size & multi-column wrap at 2x native pixels!
  const realTitleEl = spineEl.querySelector(".spine-title-vertical");
  const realTitleCs = realTitleEl ? window.getComputedStyle(realTitleEl) : null;
  const realTitleFs = realTitleCs ? parseFloat(realTitleCs.fontSize) : 12.3;
  const b3dTitleFs = Number.isFinite(realTitleFs) && realTitleFs > 4 ? (realTitleFs * 2).toFixed(1) : "24.6";
  const b3dTitleLs = realTitleCs?.letterSpacing && realTitleCs.letterSpacing !== "normal" ? realTitleCs.letterSpacing : "0.06em";
  const isMultiLineTitle = Boolean(realTitleEl?.classList.contains("is-multiline-spine"));
  const b3dTitleStyle = `font-size:${b3dTitleFs}px;letter-spacing:${escapeHtml(b3dTitleLs)};`;

  stageEl.innerHTML = `
    <div class="b3d-backdrop"></div>
    <div class="b3d-handoff-seal" aria-hidden="true">
      <span class="b3d-handoff-seal-mark">卷</span>
      <span>正在展卷……</span>
    </div>
    <div class="b3d-book">
      <div class="b3d-floor-shadow"></div>
      <div class="b3d-cover-back"></div>
      <div class="b3d-fore-edge"></div>
      <div class="b3d-top-edge"></div>
      <div class="b3d-bottom-edge"></div>
      <div class="b3d-pages-right">
        <span class="b3d-page-kicker">${escapeHtml(chapterHint)}</span>
        <strong class="b3d-page-heading">${escapeHtml(title)}</strong>
        <div class="b3d-page-lines">
          <i style="width:94%"></i>
          <i style="width:88%"></i>
          <i style="width:96%"></i>
          <i style="width:76%"></i>
          <i style="width:92%;margin-top:12px"></i>
          <i style="width:86%"></i>
          <i style="width:90%"></i>
          <i style="width:68%"></i>
        </div>
      </div>
      <div class="b3d-flyleaf">
        <div class="b3d-flyleaf-outer">
          <div class="b3d-flyleaf-frame">
            <span class="b3d-flyleaf-kicker">WARM STUDY SANCTUARY</span>
            <strong class="b3d-flyleaf-title">${escapeHtml(title)}</strong>
            <small class="b3d-flyleaf-author">${escapeHtml(author || "午后书房 · 藏本")}</small>
            <span class="b3d-flyleaf-mark" aria-hidden="true">卷</span>
          </div>
        </div>
        <div class="b3d-flyleaf-inner">
          <div class="b3d-page-lines">
            <i style="width:88%"></i>
            <i style="width:94%"></i>
            <i style="width:82%"></i>
            <i style="width:91%"></i>
            <i style="width:72%"></i>
          </div>
          <span class="b3d-page-kicker" style="text-align:right">${escapeHtml(title)}</span>
        </div>
      </div>
      <div class="b3d-spine${isLightSpine ? " is-light-spine" : ""}">
        <span class="b3d-spine-fmt">${escapeHtml(fmt)}</span>
        <span class="b3d-spine-title${isMultiLineTitle ? " is-multiline-spine" : ""}" style="${b3dTitleStyle}">${escapeHtml(title)}</span>
        <span style="width:12px;height:12px;border-radius:50%;background:rgba(242,206,142,0.52);"></span>
      </div>
      <div class="b3d-cover-front">
        <div class="b3d-front-outer${isLightSpine ? " is-light-spine" : ""}${coverUrl ? " has-cover-img" : ""}">
          ${frontCoverHtml}
        </div>
        <div class="b3d-front-inner"></div>
      </div>
    </div>
  `;

  return {
    stageEl,
    metrics: m,
    bookEl: stageEl.querySelector(".b3d-book"),
    frontEl: stageEl.querySelector(".b3d-cover-front"),
    flyleafEl: stageEl.querySelector(".b3d-flyleaf"),
    backdropEl: stageEl.querySelector(".b3d-backdrop"),
    shadowEl: stageEl.querySelector(".b3d-floor-shadow")
  };
}

function startBookPullAndOpenAnimation(sourceSpineEl, syncedBook) {
  cleanupActiveBookLaunch();

  const overlay = $("sanctuary-reader-overlay");
  if (!overlay || !sourceSpineEl) return null;

  const built = buildBook3DStage(sourceSpineEl, syncedBook, "gpu-spline-28");
  const { stageEl, metrics: m, bookEl, frontEl, flyleafEl, backdropEl, shadowEl } = built;

  // Pause background Study canvases immediately so 100% of GPU fill-rate serves the 3D book
  document.body.classList.add("is-book-launching");

  // Pre-position exact Frame-0 shelf transform inline so GPU layer upload has ZERO visual jump
  bookEl.style.transform = `translate3d(${m.startX.toFixed(2)}px, ${m.startY.toFixed(2)}px, 0px) rotateY(90deg) rotateX(0deg) rotateZ(0deg) scale3d(${m.startScale}, ${m.startScale}, ${m.startScale})`;

  sourceSpineEl.classList.add("is-pulled-from-shelf");
  sourceSpineEl.closest(".walnut-spine-slot")?.classList.add("has-pulled-gap");
  document.body.appendChild(stageEl);

  const TOTAL_MS = 740;
  const STEPS = 28;
  const anims = [];
  const timers = [];
  const rafs = [];

  // Build dense 28-sample C2-continuous GPU compositor keyframes (zero velocity kinks, native 60/120/144Hz!)
  const bookFrames = [];
  const frontFrames = [];
  const flyleafFrames = [];
  const backdropFrames = [];
  const shadowFrames = [];

  for (let i = 0; i <= STEPS; i++) {
    const p = i / STEPS;
    const uPull = smootherstep01(0.0, 0.56, p);
    const uOpen = smootherstep01(0.4, 0.96, p);
    const uRot = smootherstep01(0.04, 0.62, p);
    const uScaleMid = smootherstep01(0.05, 0.56, p);
    const uScaleOpen = smootherstep01(0.44, 1.0, p);

    const xBase = m.startX + (m.midX - m.startX) * uPull;
    const x = xBase + (m.openX - m.midX) * uOpen;
    const yBase = m.startY + (m.midY - m.startY) * uPull;
    const y = yBase + (m.openY - m.midY) * uOpen - Math.sin(uPull * Math.PI) * 14;
    const z = Math.sin(Math.pow(p, 0.84) * Math.PI) * 145;

    const rotY = 90 * (1 - uRot);
    const rotX = Math.sin(p * Math.PI) * 3.6;
    const rotZ = -1.3 * Math.sin(smootherstep01(0, 0.56, p) * Math.PI);

    const scMid = m.startScale + (m.midScale - m.startScale) * uScaleMid;
    const sc = scMid + (m.openScale - scMid) * uScaleOpen;
    const scZ = scMid * (1 - uScaleOpen) + 1.0 * uScaleOpen;

    const bookOp = 1 - smootherstep01(0.76, 1.0, p);
    const frontRotY = -175 * smootherstep01(0.35, 0.94, p);
    const flyRotY = -171 * smootherstep01(0.42, 0.98, p);
    const bgOp = smootherstep01(0.14, 0.86, p);
    const shOp = 0.16 + Math.sin(smootherstep01(0, 0.88, p) * Math.PI) * 0.48 * (1 - smootherstep01(0.68, 0.94, p));

    bookFrames.push({
      offset: p,
      transform: `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(1)}px) rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg) scale3d(${sc.toFixed(4)}, ${sc.toFixed(4)}, ${scZ.toFixed(4)})`,
      opacity: Number(bookOp.toFixed(4)),
      easing: "linear"
    });
    frontFrames.push({
      offset: p,
      transform: `translateZ(${m.halfT}px) rotateY(${frontRotY.toFixed(2)}deg)`,
      easing: "linear"
    });
    flyleafFrames.push({
      offset: p,
      transform: `translateZ(${m.halfT - 4}px) rotateY(${flyRotY.toFixed(2)}deg)`,
      easing: "linear"
    });
    backdropFrames.push({
      offset: p,
      opacity: Number(bgOp.toFixed(4)),
      easing: "linear"
    });
    shadowFrames.push({
      offset: p,
      opacity: Number(Math.max(0, shOp).toFixed(4)),
      easing: "linear"
    });
  }

  let resolveFinished;
  const finishedPromise = new Promise((resolve) => {
    resolveFinished = resolve;
  });
  let isDismissed = false;
  let awaitingSealTimer = null;

  // ZERO-FLASH SINGLE-VEIL REVEAL:
  // #sanctuary-reader-overlay is ALREADY opacity:1 and painted underneath the solid opaque #book-launch-stage.
  // Fade ONLY the top paper veil (1 -> 0) via GPU Web Animations API so total opacity stays 1.000 on every frame,
  // and remove stageEl cleanly without touching a single class/animation on #sanctuary-reader-overlay!
  const revealAndDismiss = () => {
    if (isDismissed) return;
    isDismissed = true;
    if (awaitingSealTimer) {
      clearTimeout(awaitingSealTimer);
      awaitingSealTimer = null;
    }
    if (!activeBookLaunch || activeBookLaunch.stageEl !== stageEl) return;
    stageEl.classList.remove("is-awaiting-book");
    const r1 = requestAnimationFrame(() => {
      if (!activeBookLaunch || activeBookLaunch.stageEl !== stageEl) return;
      const r2 = requestAnimationFrame(() => {
        if (!activeBookLaunch || activeBookLaunch.stageEl !== stageEl) return;
        const fadeAnim = stageEl.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
        );
        anims.push(fadeAnim);
        let cleaned = false;
        const doneFade = () => {
          if (cleaned) return;
          cleaned = true;
          if (!activeBookLaunch || activeBookLaunch.stageEl !== stageEl) return;
          cleanupActiveBookLaunch();
        };
        fadeAnim.finished.then(doneFade).catch(doneFade);
        timers.push(setTimeout(doneFade, 270));
      });
      rafs.push(r2);
    });
    rafs.push(r1);
  };

  // Pre-warm cover image decode & GPU texture upload (double-rAF) BEFORE t=0 starts -> ZERO cold-start frame skip!
  const coverImg = stageEl.querySelector(".b3d-front-outer img");
  const decodeWait =
    coverImg && typeof coverImg.decode === "function"
      ? Promise.race([coverImg.decode().catch(() => {}), new Promise((res) => setTimeout(res, 45))])
      : Promise.resolve();

  const stateObj = {
    stageEl,
    sourceSpineEl,
    anims,
    timers,
    rafs,
    finishedPromise,
    revealAndDismiss
  };
  activeBookLaunch = stateObj;

  decodeWait.then(() => {
    const r1 = requestAnimationFrame(() => {
      if (!activeBookLaunch || activeBookLaunch.stageEl !== stageEl) {
        resolveFinished();
        return;
      }
      const r2 = requestAnimationFrame(() => {
        if (!activeBookLaunch || activeBookLaunch.stageEl !== stageEl) {
          resolveFinished();
          return;
        }
        const opt = { duration: TOTAL_MS, fill: "forwards" };
        const mainAnim = bookEl.animate(bookFrames, opt);
        anims.push(
          mainAnim,
          frontEl.animate(frontFrames, opt),
          flyleafEl.animate(flyleafFrames, opt),
          backdropEl.animate(backdropFrames, opt),
          shadowEl.animate(shadowFrames, opt)
        );
        let done = false;
        const finishNow = () => {
          if (done) return;
          done = true;
          // Show subtle calligraphic breathing seal ONLY if book mount behind paper takes >180ms
          awaitingSealTimer = setTimeout(() => {
            if (!isDismissed && activeBookLaunch?.stageEl === stageEl) {
              stageEl.classList.add("is-awaiting-book");
            }
          }, 180);
          timers.push(awaitingSealTimer);
          resolveFinished();
        };
        mainAnim.finished.then(finishNow).catch(finishNow);
        timers.push(setTimeout(finishNow, TOTAL_MS + 140));
      });
      rafs.push(r2);
    });
    rafs.push(r1);
  });

  return stateObj;
}

// ============================================================================
// DESKTOP 3D BOOK CLOSE & TUCK-INTO-SHELF ANIMATION (合书 → 翻回书脊 → 塞进书柜)
// Zero-Flash 4-Phase Choreography:
//   Phase 0 (135ms): Paper veil & open 3D spread dissolve in over the still-opaque live reader
//   Phase 1 (hidden): Teardown reader + refresh bookshelf behind 100%-opaque paper veil + lock exact slot rect
//   Phase 2 (680ms): 28-sample C2 GPU compositor spline — flyleaf closes -> front cover shuts -> rotates to spine -> slides snugly into walnut slot
//   Phase 3 (2-rAF): Reveal pixel-identical real DOM spine FIRST, wait 2 composited frames, then remove 3D stage (ZERO flash!)
// ============================================================================
async function playBookCloseAndShelveAnimation(bookKey, syncedBook, initialSpineEl, teardownBehindVeilFn) {
  cleanupActiveBookLaunch();

  const built = buildBook3DStage(initialSpineEl, syncedBook, "gpu-return-28");
  const { stageEl, metrics: m0, bookEl, frontEl, flyleafEl, backdropEl, shadowEl } = built;

  const anims = [];
  const timers = [];
  const rafs = [];

  document.body.classList.add("is-book-launching");

  // Pre-position exact wide-open spread pose BEFORE mounting so Phase 0 curtain-in is silky smooth
  const openTransform = `translate3d(${m0.openX.toFixed(2)}px, ${m0.openY.toFixed(2)}px, 0px) rotateY(0deg) rotateX(0deg) rotateZ(0deg) scale3d(${m0.openScale.toFixed(4)}, ${m0.openScale.toFixed(4)}, 1)`;
  bookEl.style.transform = openTransform;
  bookEl.style.opacity = "0";
  frontEl.style.transform = `translateZ(${m0.halfT}px) rotateY(-175deg)`;
  flyleafEl.style.transform = `translateZ(${m0.halfT - 4}px) rotateY(-171deg)`;
  backdropEl.style.opacity = "0";
  shadowEl.style.opacity = "0";

  document.body.appendChild(stageEl);

  const stateObj = {
    stageEl,
    sourceSpineEl: initialSpineEl,
    targetSpineEl: initialSpineEl,
    anims,
    timers,
    rafs
  };
  activeBookLaunch = stateObj;

  // Pre-decode cover image & warm GPU textures while the live reader sits calmly underneath
  const coverImg = stageEl.querySelector(".b3d-front-outer img");
  if (coverImg && typeof coverImg.decode === "function") {
    await Promise.race([coverImg.decode().catch(() => {}), new Promise((res) => setTimeout(res, 38))]);
  }
  await waitTwoFrames();
  if (!activeBookLaunch || activeBookLaunch.stageEl !== stageEl) return;

  // PHASE 0 (135ms): Dissolve solid matching paper veil & open 3D book cleanly ON TOP of opaque live reader
  const curtainOpt = { duration: 135, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" };
  const bgIn = backdropEl.animate([{ opacity: 0 }, { opacity: 1 }], curtainOpt);
  const bookIn = bookEl.animate([{ opacity: 0 }, { opacity: 1 }], curtainOpt);
  anims.push(bgIn, bookIn);
  await Promise.race([
    bgIn.finished.catch(() => {}),
    new Promise((res) => timers.push(setTimeout(res, 175)))
  ]);
  if (!activeBookLaunch || activeBookLaunch.stageEl !== stageEl) return;

  // PHASE 1 (Behind 100.0% Opaque Paper Veil): Teardown reader, restore Study scrollbars, re-render shelf progress
  teardownBehindVeilFn();

  // Re-query fresh target spine AFTER overflow="" and renderVaultView() for exact sub-pixel slot landing!
  const targetSpineEl = findVisibleShelfSpine(bookKey);
  if (!targetSpineEl) {
    // Graceful fallback if shelf slot is no longer visible (e.g., card view or filtered out)
    const fallbackFade = stageEl.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 200,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "forwards"
    });
    anims.push(fallbackFade);
    await Promise.race([
      fallbackFade.finished.catch(() => {}),
      new Promise((res) => timers.push(setTimeout(res, 240)))
    ]);
    cleanupActiveBookLaunch();
    return;
  }

  stateObj.targetSpineEl = targetSpineEl;
  targetSpineEl.classList.add("is-pulled-from-shelf");
  targetSpineEl.closest(".walnut-spine-slot")?.classList.add("has-pulled-gap");

  // Compute pixel-exact landing metrics for the refreshed shelf slot (handles any scrollbar width shift!)
  const m = computeBook3DMetrics(targetSpineEl);
  // Ensure the open spread starts seamlessly from m0 and lands pixel-exact at m.startX / m.startY!
  const RETURN_MS = 680;
  const STEPS = 28;
  const bookFrames = [];
  const frontFrames = [];
  const flyleafFrames = [];
  const backdropFrames = [];
  const shadowFrames = [];

  for (let i = 0; i <= STEPS; i++) {
    const p = i / STEPS;
    // 0.00 -> 0.50: Close pages smoothly & gather book from open spread to mid-air cover showcase
    // 0.38 -> 0.84: Rotate cover -> spine & glide smoothly right in front of the walnut shelf slot
    // 0.84 -> 1.00: Tactile straight push-in depth tuck (z: +24px -> 0px) snugly into wooden slot!
    const uGather = smootherstep01(0.0, 0.5, p);
    const uApproach = smootherstep01(0.36, 0.86, p);
    const uRot = smootherstep01(0.34, 0.82, p);
    const uTuck = smootherstep01(0.84, 1.0, p);

    const xBase = m0.openX + (m.midX - m0.openX) * uGather;
    const x = xBase + (m.startX - m.midX) * uApproach;

    const yBase = m0.openY + (m.midY - m0.openY) * uGather;
    const y = yBase + (m.startY - m.midY) * uApproach - Math.sin(uApproach * Math.PI) * 14;

    // Arch smoothly outward mid-flight, hover +24px proud of the shelf slot at p=0.84, then tuck straight to z=0!
    const zArc = Math.sin(smootherstep01(0.0, 0.88, p) * Math.PI) * 138;
    const zProud = 24 * smootherstep01(0.42, 0.82, p) * (1 - uTuck);
    const z = zArc + zProud;

    const rotY = 90 * uRot;
    const rotX = Math.sin(smootherstep01(0.0, 0.88, p) * Math.PI) * 3.4;
    const rotZ = 1.25 * Math.sin(smootherstep01(0.32, 0.88, p) * Math.PI) * (1 - uTuck);

    const scMid = m0.openScale + (m.midScale - m0.openScale) * uGather;
    const sc = scMid + (m.startScale - scMid) * uApproach;
    const scZ = 1.0 * (1 - uGather) + (m.midScale + (m.startScale - m.midScale) * uApproach) * uGather;

    // Physically staggered page closure: inner flyleaf folds FIRST, hardcover front board lands cleanly on top!
    const flyRotY = -171 * (1 - smootherstep01(0.0, 0.44, p));
    const frontRotY = -175 * (1 - smootherstep01(0.05, 0.52, p));

    // Backdrop dissolves cleanly early so user enjoys watching the book fold shut above the warm Study & walnut shelf!
    const bgOp = 1 - smootherstep01(0.04, 0.58, p);
    const shOp = Math.sin(smootherstep01(0.06, 0.9, p) * Math.PI) * 0.46 * (1 - smootherstep01(0.76, 0.98, p));

    bookFrames.push({
      offset: p,
      transform: `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(1)}px) rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg) scale3d(${sc.toFixed(4)}, ${sc.toFixed(4)}, ${scZ.toFixed(4)})`,
      opacity: 1,
      easing: "linear"
    });
    frontFrames.push({
      offset: p,
      transform: `translateZ(${m0.halfT}px) rotateY(${frontRotY.toFixed(2)}deg)`,
      easing: "linear"
    });
    flyleafFrames.push({
      offset: p,
      transform: `translateZ(${m0.halfT - 4}px) rotateY(${flyRotY.toFixed(2)}deg)`,
      easing: "linear"
    });
    backdropFrames.push({
      offset: p,
      opacity: Number(Math.max(0, bgOp).toFixed(4)),
      easing: "linear"
    });
    shadowFrames.push({
      offset: p,
      opacity: Number(Math.max(0, shOp).toFixed(4)),
      easing: "linear"
    });
  }

  // Wait 1 paint frame so the refreshed walnut shelf + open wooden gap is painted cleanly behind the opaque paper veil!
  await new Promise((res) => rafs.push(requestAnimationFrame(res)));
  if (!activeBookLaunch || activeBookLaunch.stageEl !== stageEl) return;

  // PHASE 2 (680ms): Launch 28-sample C2 GPU compositor return flight!
  const opt = { duration: RETURN_MS, fill: "forwards" };
  const mainAnim = bookEl.animate(bookFrames, opt);
  anims.push(
    mainAnim,
    frontEl.animate(frontFrames, opt),
    flyleafEl.animate(flyleafFrames, opt),
    backdropEl.animate(backdropFrames, opt),
    shadowEl.animate(shadowFrames, opt)
  );
  await Promise.race([
    mainAnim.finished.catch(() => {}),
    new Promise((res) => timers.push(setTimeout(res, RETURN_MS + 140)))
  ]);
  if (!activeBookLaunch || activeBookLaunch.stageEl !== stageEl) return;

  // PHASE 3 (ZERO-FLASH PIXEL-LOCKED HANDOFF TO REAL SHELF SPINE):
  // Reveal the pixel-identical real DOM spine FIRST while the 3D spine sits cleanly over it,
  // wait 2 painted frames so Chromium has composited the real spine, THEN remove the 3D stage!
  targetSpineEl.classList.remove("is-pulled-from-shelf");
  targetSpineEl.closest(".walnut-spine-slot")?.classList.remove("has-pulled-gap");
  await waitTwoFrames();
  if (!activeBookLaunch || activeBookLaunch.stageEl !== stageEl) return;

  cleanupActiveBookLaunch();

  // Tactile wooden-slot depth settle (shadow only, zero opacity dip!)
  targetSpineEl.classList.add("is-tucked-settled");
  setTimeout(() => targetSpineEl.classList.remove("is-tucked-settled"), 300);
}

async function openBook(bookKey, options = {}) {
  const overlay = $("sanctuary-reader-overlay");
  if (!overlay) return;
  if (activeBookLaunch || isClosingReader) return;

  const myOpenSeq = ++readerState.openSeq;

  // Ensure study modal behind reader is closed cleanly
  bridge()?.closeModal?.("book-dossier-modal");

  // Follow study dark/light mode automatically if user hasn't manually overridden reader paper theme
  if (!readerState.prefs.themeManual) {
    readerState.prefs.theme = document.body.classList.contains("dark-mode") ? "ebony" : "xuan";
  }

  destroyActiveView();
  readerState.activeBookKey = bookKey;
  readerState.currentLocation = null;

  const syncedBook =
    readerState.syncedBooks.get(bookKey) ||
    (bridge()?.buildGroupedBooks?.() || []).find((b) => b.key === bookKey)?.readerBook || {
      bookKey,
      bookTitle: bookKey,
      author: "",
      format: "epub",
      progressPct: 0,
      readingSeconds: 0,
      bookmarks: []
    };

  // STRICT ANIMATION-FIRST PIPELINE (Desktop):
  // Let the 740ms GPU-compositor 3D unfold complete with 100% IDLE main thread (zero EPUB/PDF/reflow contention!)
  // before mounting the heavy reader overlay cleanly behind the solid opaque paper veil!
  const sourceSpineEl = options?.sourceSpineEl || null;
  const scrollbarCompPx = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
  let launchCtrl = null;
  if (shouldPlayBookLaunchAnimation(sourceSpineEl)) {
    launchCtrl = startBookPullAndOpenAnimation(sourceSpineEl, syncedBook);
    if (launchCtrl) {
      await launchCtrl.finishedPromise;
      if (myOpenSeq !== readerState.openSeq || readerState.activeBookKey !== bookKey) {
        launchCtrl.revealAndDismiss?.();
        return;
      }
    }
  } else {
    cleanupActiveBookLaunch();
  }

  $("reader-book-title").textContent = syncedBook.bookTitle || bookKey;
  $("reader-format-badge").textContent = String(syncedBook.format || "epub").toUpperCase();
  $("reader-chapter-subtitle").textContent = syncedBook.locator?.chapterLabel || syncedBook.author || "准备展卷……";
  $("reader-footer-chapter").textContent = syncedBook.locator?.chapterLabel || syncedBook.bookTitle || "";
  $("reader-footer-meta").textContent = `${Math.round(syncedBook.progressPct || 0)}%`;

  // Apply paper theme BEFORE unhiding overlay so Frame 0 matches --launch-paper-bg with ZERO theme flash!
  applyReaderPreferencesToDOM();
  overlay.classList.toggle("is-direct-fade-open", !launchCtrl);
  overlay.hidden = false;
  document.body.classList.add("is-reader-open");
  if (scrollbarCompPx > 0 && !isMobileViewport()) {
    document.body.style.paddingRight = `${scrollbarCompPx}px`;
  }
  document.body.style.overflow = "hidden";
  if (isMobileViewport()) {
    overlay.classList.add("is-mobile-chrome-hidden");
    closeReaderDrawers();
  } else {
    overlay.classList.remove("is-mobile-chrome-hidden");
    $("reader-left-drawer").hidden = true;
    $("reader-typo-popover").hidden = true;
    // Open Readest Right Notes Workbench cleanly on wide desktop screens if book already has highlights
    const hasHls = getBookHighlights(bookKey).length > 0;
    toggleRightDrawer(window.innerWidth >= 1220 && hasHls);
  }

  renderHighlightsWorkbench();
  renderBookmarksList();
  startReadingSessionTimers();

  let fileRecord = await BookFileStore.get(bookKey);
  if (myOpenSeq !== readerState.openSeq || readerState.activeBookKey !== bookKey) {
    launchCtrl?.revealAndDismiss?.();
    return;
  }
  readerState.activeFileRecord = fileRecord;
  const relinkCard = $("reader-relink-card");
  const loadingVeil = $("reader-loading-veil");

  // Phase 2: Cross-Device Seamless Pull from Google Drive E-Book Cloud Vault!
  // Do NOT gate on client StudyGoogle.isConnected() to prevent boot-time race before /google/status resolves.
  if (!fileRecord?.blob && syncedBook.driveFileId && window.StudyGoogle?.downloadBookFromDrive) {
    relinkCard.hidden = true;
    loadingVeil.hidden = false;
    $("reader-loading-text").textContent = `本机尚未缓存原书，正在从你的 Google 云盘拉取《${syncedBook.bookTitle || bookKey}》……`;
    launchCtrl?.revealAndDismiss?.();
    try {
      const dl = await window.StudyGoogle.downloadBookFromDrive(bookKey);
      if (myOpenSeq !== readerState.openSeq || readerState.activeBookKey !== bookKey) return;
      if (dl?.ok && dl.blob) {
        const pulledExt = getFileExt(dl.fileName) || syncedBook.format || "epub";
        await BookFileStore.put(bookKey, dl.blob, {
          format: pulledExt,
          fileName: dl.fileName || syncedBook.fileName || `${bookKey}.${pulledExt}`
        });
        readerState.localKeys.add(bookKey);
        const syncedEntry = readerState.syncedBooks.get(bookKey);
        if (syncedEntry) syncedEntry.hasLocalFile = true;
        fileRecord = await BookFileStore.get(bookKey);
        if (myOpenSeq !== readerState.openSeq || readerState.activeBookKey !== bookKey) return;
        readerState.activeFileRecord = fileRecord;
        bridge()?.renderVaultView?.();
        bridge()?.showToast?.(`已从 Google 云盘拉取《${syncedBook.bookTitle || bookKey}》并缓存至本机 ☁`, 2400);
      } else {
        bridge()?.showToast?.(dl?.error || "从 Google 云盘拉取原书失败，可手动从本机重新关联", 3200);
      }
    } catch (err) {
      if (myOpenSeq !== readerState.openSeq) return;
      console.warn("[openBook Drive pull]", err);
      bridge()?.showToast?.("从 Google 云盘拉取电子书遇到网络异常，可手动关联本机文件", 3200);
    }
  }

  if (myOpenSeq !== readerState.openSeq || readerState.activeBookKey !== bookKey) return;

  if (!fileRecord?.blob) {
    // Graceful Cross-Device Re-Link Screen (Shows synced progress + highlights immediately!)
    loadingVeil.hidden = true;
    relinkCard.hidden = false;
    // Never leave mobile users with hidden topbar/back controls on the relink screen!
    if (isMobileViewport()) {
      overlay.classList.remove("is-mobile-chrome-hidden");
    }
    const coverBox = $("reader-relink-cover");
    coverBox.innerHTML = syncedBook.coverDataUrl
      ? `<img src="${escapeHtml(syncedBook.coverDataUrl)}" alt="封面">`
      : `<span>《${escapeHtml(syncedBook.bookTitle || bookKey)}》</span>`;
    $("reader-relink-title").textContent = `《${syncedBook.bookTitle || bookKey}》`;
    const hlCount = getBookHighlights(bookKey).length;
    const cloudHint = syncedBook.driveFileId
      ? "原书已在云盘但本次拉取失败（请稍后重试或先选本机文件）"
      : "原书尚未备份至 Google 云盘（请在原设备右键书脊点「☁ 备份原书至云盘」，或在此设备选择原文件）";
    $("reader-relink-meta").textContent = `云端进度 ${Math.round(syncedBook.progressPct || 0)}% · 已同步 ${hlCount} 条划线批注 · ${cloudHint}`;
    applyReaderPreferencesToDOM();
    launchCtrl?.revealAndDismiss?.();
    return;
  }

  relinkCard.hidden = true;
  loadingVeil.hidden = Boolean(launchCtrl);
  $("reader-loading-text").textContent = `正在展卷《${syncedBook.bookTitle || bookKey}》…`;

  try {
    const file =
      fileRecord.blob instanceof File
        ? fileRecord.blob
        : new File([fileRecord.blob], fileRecord.fileName || `${bookKey}.${fileRecord.format}`, {
            type: fileRecord.mime || "application/octet-stream"
          });

    const bookObj = await openAnyBookObject(file, fileRecord.format || syncedBook.format);
    if (myOpenSeq !== readerState.openSeq || readerState.activeBookKey !== bookKey) {
      bookObj?.destroy?.();
      launchCtrl?.revealAndDismiss?.();
      return;
    }
    if (bookObj.rendition?.layout === "pre-paginated") {
      bookObj.rendition.spread = readerState.prefs.pdfSpread ? "auto" : "none";
    }
    readerState.activeBookObj = bookObj;
    readerState.isFixedLayout = bookObj.rendition?.layout === "pre-paginated";

    const view = document.createElement("foliate-view");
    $("reader-viewport").appendChild(view);
    readerState.activeView = view;

    view.addEventListener("load", ({ detail: { doc, index } }) => {
      bindSectionIframeEvents(doc, index);
      if (!readerState.isFixedLayout) {
        view.renderer?.setStyles?.(buildReflowCSS());
      }
    });

    view.addEventListener("create-overlay", () => {
      applyAllAnnotationsToView();
    });

    view.addEventListener("draw-annotation", ({ detail }) => {
      drawFoliateAnnotation(detail);
    });

    view.addEventListener("show-annotation", ({ detail: { value, index, range } }) => {
      const hl = readerState.highlights.find((h) => h.bookKey === bookKey && h.locator === value);
      if (!hl || !range) return;
      const rect = range.getBoundingClientRect();
      const contents = view.renderer?.getContents?.() || [];
      const doc = contents.find((c) => c.index === index)?.doc;
      const iframeEl = doc?.defaultView?.frameElement || $("reader-viewport");
      openSelectionPopover(
        {
          existingId: hl.id,
          locator: hl.locator,
          quote: hl.quote,
          note: hl.note,
          color: hl.color,
          style: hl.style,
          index,
          openIdeaImmediately: Boolean(hl.note)
        },
        rect,
        iframeEl
      );
    });

    view.addEventListener("relocate", ({ detail }) => {
      const totalSections = Math.max(1, bookObj.sections?.length || 1);
      const frac =
        typeof detail.fraction === "number" && Number.isFinite(detail.fraction)
          ? detail.fraction
          : readerState.isFixedLayout && detail.section?.current !== undefined
          ? detail.section.current / Math.max(1, totalSections - 1)
          : 0;
      const pct = Math.max(0, Math.min(100, Math.round(frac * 1000) / 10));
      const chapterLabel =
        detail.tocItem?.label ||
        (readerState.isFixedLayout
          ? `第 ${(detail.section?.current ?? 0) + 1} / ${totalSections} 页`
          : syncedBook.bookTitle || "");
      const pageLabel = readerState.isFixedLayout
        ? `P.${(detail.section?.current ?? 0) + 1}/${totalSections}`
        : `${Math.round(pct)}%`;

      let excerpt = "";
      try {
        excerpt = detail.range?.toString?.().replace(/\s+/g, " ").trim().slice(0, 120) || "";
      } catch {}

      readerState.currentLocation = {
        cfi: detail.cfi || "",
        fraction: frac,
        pageIndex: detail.section?.current ?? 0,
        chapterLabel,
        pageLabel,
        excerpt
      };

      $("reader-chapter-subtitle").textContent = chapterLabel;
      $("reader-footer-chapter").textContent = chapterLabel;
      let etaSuffix = "";
      if (!readerState.isFixedLayout && frac < 0.995) {
        const totalBytes = (bookObj.sections || []).reduce((sum, s) => sum + (Number(s.size) || 0), 0);
        if (totalBytes > 2500) {
          // Estimate CJK + mixed reading speed (~1550 raw HTML bytes per minute of comfortable reading)
          const remMins = Math.max(1, Math.round(((1 - frac) * totalBytes) / 1550));
          etaSuffix = remMins >= 60
            ? ` · 约余 ${Math.floor(remMins / 60)} 小时 ${remMins % 60} 分`
            : ` · 约余 ${remMins} 分钟`;
        }
      }
      $("reader-footer-meta").textContent = readerState.isFixedLayout
        ? `${pageLabel} · ${Math.round(pct)}%`
        : `${Math.round(pct)}%${isMobileViewport() ? "" : etaSuffix}`;
      const sliderVal = String(Math.round(frac * 1000));
      $("reader-progress-slider").value = sliderVal;
      $("reader-mobile-slider").value = sliderVal;
      $("reader-mobile-prog-pct").textContent = `${Math.round(pct)}%`;
      $("reader-mobile-chap-name").textContent = chapterLabel;

      highlightActiveTOC(detail.tocItem);
      updateBookmarkButtonState();
      scheduleProgressSync();
    });

    await view.open(bookObj);
    if (myOpenSeq !== readerState.openSeq || readerState.activeView !== view) {
      launchCtrl?.revealAndDismiss?.();
      return;
    }
    applyReaderPreferencesToDOM();
    renderTOCTree();

    // Restore last cloud-synced reading position!
    const savedLoc = syncedBook.locator;
    let initialTarget = null;
    if (readerState.isFixedLayout && savedLoc?.pageIndex != null) {
      initialTarget = savedLoc.pageIndex;
    } else if (savedLoc?.cfi) {
      initialTarget = savedLoc.cfi;
    } else if (typeof savedLoc?.fraction === "number" && savedLoc.fraction > 0) {
      initialTarget = { fraction: savedLoc.fraction };
    }

    await view.init({ lastLocation: initialTarget, showTextStart: !initialTarget });
    if (myOpenSeq !== readerState.openSeq || readerState.activeView !== view) {
      launchCtrl?.revealAndDismiss?.();
      return;
    }
    applyReaderPreferencesToDOM();
    await applyAllAnnotationsToView();
    if (myOpenSeq !== readerState.openSeq) {
      launchCtrl?.revealAndDismiss?.();
      return;
    }
    loadingVeil.hidden = true;
    if (launchCtrl) {
      await waitForReaderPaintReady(view);
      launchCtrl.revealAndDismiss?.();
    }
  } catch (err) {
    if (myOpenSeq !== readerState.openSeq) {
      launchCtrl?.revealAndDismiss?.();
      return;
    }
    console.error("[StudyReader.openBook]", err);
    stopReadingSessionTimers();
    loadingVeil.hidden = true;
    overlay.classList.remove("is-mobile-chrome-hidden");
    if (relinkCard) {
      relinkCard.hidden = false;
      const coverBox = $("reader-relink-cover");
      if (coverBox) {
        coverBox.innerHTML = syncedBook.coverDataUrl
          ? `<img src="${escapeHtml(syncedBook.coverDataUrl)}" alt="封面">`
          : `<span>《${escapeHtml(syncedBook.bookTitle || bookKey)}》</span>`;
      }
      if ($("reader-relink-title")) $("reader-relink-title").textContent = `《${syncedBook.bookTitle || bookKey}》`;
      if ($("reader-relink-meta")) {
        $("reader-relink-meta").textContent = `打开电子书失败：${err?.message || "文件可能已损坏或格式受加密保护"}。可重新关联本地原书或点击返回书架。`;
      }
    }
    launchCtrl?.revealAndDismiss?.();
    bridge()?.showToast?.(`打开电子书失败：${err?.message || "文件可能已损坏或格式受加密保护"}`, 3600);
  }
}

async function closeReader(options = {}) {
  const skipAnimation = Boolean(options && typeof options === "object" && options.skipAnimation);
  if (isClosingReader) return;

  // Cancel any scheduled debounced progress sync, in-flight openBook, or active search immediately
  readerState.openSeq += 1;
  readerState.searchSeq += 1;
  if (readerState.saveProgressTimer) {
    clearTimeout(readerState.saveProgressTimer);
    readerState.saveProgressTimer = null;
  }

  const overlay = $("sanctuary-reader-overlay");
  const isOverlayOpen = Boolean(overlay && !overlay.hidden);
  const closingBookKey = readerState.activeBookKey;

  // Snapshot optimistic progress & fire cloud sync immediately (non-blocking so Frame 0 starts with 0ms latency!)
  const flushPromise = flushActiveBookProgress();

  const teardownNow = () => {
    stopReadingSessionTimers();
    destroyActiveView();
    readerState.activeBookKey = null;
    if (overlay) {
      overlay.hidden = true;
      overlay.classList.remove("is-direct-fade-open");
    }
    document.body.classList.remove("is-reader-open");
    document.body.style.overflow = "";
    document.body.style.paddingRight = "";
    bridge()?.renderVaultView?.();
  };

  const initialSpineEl =
    !skipAnimation && isOverlayOpen && closingBookKey && shouldPlayBook3DTransition()
      ? findVisibleShelfSpine(closingBookKey)
      : null;

  if (!initialSpineEl) {
    cleanupActiveBookLaunch();
    await flushPromise;
    teardownNow();
    return;
  }

  const syncedBook =
    readerState.syncedBooks.get(closingBookKey) ||
    (bridge()?.buildGroupedBooks?.() || []).find((b) => b.key === closingBookKey)?.readerBook || {
      bookKey: closingBookKey,
      bookTitle: closingBookKey
    };

  isClosingReader = true;
  try {
    await playBookCloseAndShelveAnimation(closingBookKey, syncedBook, initialSpineEl, teardownNow);
  } catch (err) {
    console.warn("[StudyReader.closeReader 3D return]", err);
    cleanupActiveBookLaunch();
    if (overlay && !overlay.hidden) teardownNow();
  } finally {
    isClosingReader = false;
  }
  await flushPromise;
}

async function deleteBook(bookKey, { withHighlights = true } = {}) {
  const key = String(bookKey || "").trim();
  if (!key) return { ok: false };

  if (readerState.activeBookKey === key) {
    await closeReader({ skipAnimation: true });
  }

  // 1. Remove local IndexedDB cached e-book file blob
  try {
    await BookFileStore.remove(key);
  } catch (err) {
    console.warn("[StudyReader.deleteBook IndexedDB]", err);
  }

  // 2. Remove cloud D1 synced metadata & highlights
  const br = bridge();
  let apiOk = true;
  if (br?.apiFetch) {
    const qs = withHighlights ? "?withHighlights=1" : "";
    const res = await br.apiFetch(`/reader/books/${encodeURIComponent(key)}${qs}`, { method: "DELETE" });
    if (!res.ok) apiOk = false;
  }

  // 3. Purge in-memory reader maps cleanly
  readerState.syncedBooks.delete(key);
  readerState.localKeys.delete(key);
  if (withHighlights) {
    readerState.highlights = readerState.highlights.filter((h) => h.bookKey !== key);
  }
  return { ok: apiOk };
}

function handleEscape() {
  const selPop = $("reader-selection-pop");
  if (selPop && !selPop.hidden) {
    hideSelectionPopover();
    return;
  }
  const typoPop = $("reader-typo-popover");
  if (typoPop && !typoPop.hidden) {
    typoPop.hidden = true;
    $("reader-typo-btn")?.setAttribute("aria-expanded", "false");
    return;
  }
  const left = $("reader-left-drawer");
  if (left && !left.hidden) {
    left.hidden = true;
    $("reader-toc-btn")?.classList.remove("is-active");
    return;
  }
  const right = $("reader-right-drawer");
  if (right && !right.hidden) {
    toggleRightDrawer(false);
    return;
  }
  const mobSheet = $("reader-mobile-progress-sheet");
  if (mobSheet && !mobSheet.hidden) {
    mobSheet.hidden = true;
    return;
  }
  closeReader();
}

/* ============================================================================
   12. BOOK DOSSIER INTEGRATION (沉浸阅读 / 绑定文件 / 已同步划线列表)
   ============================================================================ */
function renderDossierIntegration(book) {
  const strip = $("dossier-ebook-strip");
  const hlSec = $("dossier-highlights-section");
  if (!strip || !hlSec || !book) return;

  const rb = readerState.syncedBooks.get(book.key) || book.readerBook || null;
  const hls = getBookHighlights(book.key);
  strip.hidden = false;

  if (rb) {
    const hasLocal = readerState.localKeys.has(book.key);
    const hasDrive = Boolean(rb.driveFileId);
    const googleConnected = Boolean(window.StudyGoogle?.isConnected?.());
    const statusDesc = hasLocal
      ? hasDrive
        ? `本机 IndexedDB 秒开就绪 · 已同步至 Google 云盘书库（换设备自动拉取续读）`
        : `本机 IndexedDB 秒开就绪（${escapeHtml(rb.fileName || "本地原书")}）`
      : hasDrive
      ? "☁ 已存于你的 Google 云盘 · 点击「沉浸阅读」将自动拉取原书至本机并续读"
      : "云端已同步进度与划线 · 点击即可在此设备重新选书续读";
    strip.innerHTML = `
      <div class="dossier-ebook-info">
        ${rb.coverDataUrl ? `<img class="dossier-ebook-cover" src="${escapeHtml(rb.coverDataUrl)}" alt="封面">` : ""}
        <div>
          <strong>已关联电子书 · ${escapeHtml(String(rb.format || "epub").toUpperCase())}${rb.progressPct ? ` · 已读 ${Math.round(rb.progressPct)}%` : ""} ${hasDrive ? `<span class="ebook-cloud-pill">☁ 云盘已备份</span>` : ""}</strong>
          <small>${statusDesc}</small>
        </div>
      </div>
      <div class="dossier-ebook-btns">
        <button type="button" class="btn-primary btn-sm" id="dossier-open-reader-btn">${!hasLocal && hasDrive ? "☁ 拉取并阅读 →" : "沉浸阅读 →"}</button>
        ${hasLocal && !hasDrive && googleConnected ? `<button type="button" class="btn-ghost-sm" id="dossier-drive-backup-btn">☁ 备份至云盘</button>` : ""}
        <button type="button" class="btn-ghost-sm" id="dossier-rebind-file-btn">${hasLocal ? "更换文件" : "选择本地电子书"}</button>
        ${hls.length ? `<button type="button" class="btn-ghost-sm" id="dossier-export-hl-md-btn">导出划线 MD</button>` : ""}
      </div>
    `;
    strip.querySelector("#dossier-open-reader-btn")?.addEventListener("click", () => openBook(book.key));
    strip.querySelector("#dossier-drive-backup-btn")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      btn.textContent = "备份中…";
      const ok = await backupBookToGoogleDrive(book.key, null, false);
      if (!ok) {
        btn.disabled = false;
        btn.textContent = "☁ 备份至云盘";
      }
    });
    strip.querySelector("#dossier-rebind-file-btn")?.addEventListener("click", () => triggerBindFileForBook(book.key));
    strip.querySelector("#dossier-export-hl-md-btn")?.addEventListener("click", () => exportBookHighlightsMarkdown(book.key));
  } else {
    strip.innerHTML = `
      <div class="dossier-ebook-info">
        <div>
          <strong>尚未绑定本地电子书</strong>
          <small>支持导入 EPUB / PDF / MOBI / AZW3 / TXT / MD，在本书档案与沉浸阅读器之间无缝联动</small>
        </div>
      </div>
      <div class="dossier-ebook-btns">
        <button type="button" class="btn-primary btn-sm" id="dossier-bind-ebook-btn">+ 绑定本地电子书</button>
      </div>
    `;
    strip.querySelector("#dossier-bind-ebook-btn")?.addEventListener("click", () => triggerBindFileForBook(book.key));
  }

  if (!hls.length) {
    hlSec.hidden = true;
    hlSec.innerHTML = "";
    return;
  }

  hlSec.hidden = false;
  hlSec.innerHTML = `
    <div class="dossier-hl-head">
      <h4 class="dossier-section-title" style="margin:0;">电子书四色划线与想法 (${hls.length} 条)</h4>
      <button type="button" class="text-btn" id="dossier-hl-export-btn">导出全书笔记 Markdown</button>
    </div>
    <div class="dossier-hl-grid">
      ${hls
        .map(
          (hl) => `
          <article class="reader-hl-card" data-hl-color="${escapeHtml(hl.color)}">
            <div class="reader-hl-top">
              <span>${escapeHtml(hl.chapter || book.bookTitle)}</span>
              <span>${escapeHtml(hl.pageLabel || "")}</span>
            </div>
            <p class="reader-hl-quote">${escapeHtml(formatDisplayQuote(hl.quote))}</p>
            ${hl.note ? `<div class="reader-hl-note">${escapeHtml(hl.note)}</div>` : ""}
          </article>`
        )
        .join("")}
    </div>
  `;
  hlSec.querySelector("#dossier-hl-export-btn")?.addEventListener("click", () => exportBookHighlightsMarkdown(book.key));
}

function triggerBindFileForBook(bookKey) {
  readerState.relinkTargetBookKey = bookKey;
  const input = $("reader-relink-file-input");
  if (input) {
    input.value = "";
    input.click();
  }
}

/* ============================================================================
   13. DOM EVENT WIRING
   ============================================================================ */
function bindUIEvents() {
  if (readerState.isInitialized) return;
  readerState.isInitialized = true;

  // 1. Bookshelf Import Button + Hidden Input
  const importBtn = $("import-ebook-btn");
  const importInput = $("import-ebook-input");
  importBtn?.addEventListener("click", () => {
    if (importInput) {
      importInput.value = "";
      importInput.click();
    }
  });
  importInput?.addEventListener("change", (ev) => {
    if (ev.target.files?.length) importFiles(ev.target.files, null);
  });

  // Single-book Bind/Re-link Input
  $("reader-relink-file-input")?.addEventListener("change", (ev) => {
    if (ev.target.files?.length) {
      const targetKey = readerState.relinkTargetBookKey || readerState.activeBookKey;
      readerState.relinkTargetBookKey = null;
      importFiles(ev.target.files, targetKey);
    }
  });

  // 2. Drag & Drop onto Bookshelf Panel
  const booksPanel = $("vault-panel-books");
  const dropVeil = $("bookshelf-drop-veil");
  let dragDepth = 0;
  if (booksPanel && dropVeil) {
    const hasFiles = (ev) => Array.from(ev.dataTransfer?.types || []).includes("Files");
    booksPanel.addEventListener("dragenter", (ev) => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      dragDepth++;
      dropVeil.hidden = false;
    });
    booksPanel.addEventListener("dragover", (ev) => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = "copy";
    });
    booksPanel.addEventListener("dragleave", (ev) => {
      if (!hasFiles(ev)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) dropVeil.hidden = true;
    });
    booksPanel.addEventListener("drop", (ev) => {
      if (!hasFiles(ev)) return;
      ev.preventDefault();
      dragDepth = 0;
      dropVeil.hidden = true;
      if (ev.dataTransfer.files?.length) {
        importFiles(ev.dataTransfer.files, null);
      }
    });
  }

  // 3. Topbar & Mobile Floating Return Controls
  $("reader-close-btn")?.addEventListener("click", () => closeReader());
  $("reader-mobile-back-pill")?.addEventListener("click", () => closeReader());
  $("reader-toc-btn")?.addEventListener("click", () => {
    const left = $("reader-left-drawer");
    if (left.hidden) openLeftDrawer("toc");
    else {
      left.hidden = true;
      $("reader-toc-btn")?.classList.remove("is-active");
    }
  });
  $("reader-search-btn")?.addEventListener("click", () => openLeftDrawer("search"));
  $("reader-bookmark-btn")?.addEventListener("click", toggleCurrentBookmark);
  $("reader-add-bookmark-inline")?.addEventListener("click", toggleCurrentBookmark);
  $("reader-notes-btn")?.addEventListener("click", () => toggleRightDrawer());
  $("reader-incense-btn")?.addEventListener("click", () => {
    bridge()?.toggleIncenseTimer?.();
  });

  $("reader-layout-btn")?.addEventListener("click", async () => {
    if (readerState.isFixedLayout) {
      readerState.prefs.pdfSpread = !readerState.prefs.pdfSpread;
      savePrefs();
      const key = readerState.activeBookKey;
      await flushActiveBookProgress();
      if (key) await openBook(key);
    } else {
      const order = ["spread", "single", "scroll"];
      const next = order[(order.indexOf(readerState.prefs.layout) + 1) % order.length];
      readerState.prefs.layout = next;
      savePrefs();
      applyReaderPreferencesToDOM();
    }
  });

  $("reader-typo-btn")?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const pop = $("reader-typo-popover");
    const nextOpen = pop.hidden;
    if (nextOpen && isMobileViewport()) {
      $("reader-left-drawer").hidden = true;
      $("reader-right-drawer").hidden = true;
      $("reader-mobile-progress-sheet").hidden = true;
    }
    pop.hidden = !nextOpen;
    $("reader-typo-btn")?.setAttribute("aria-expanded", String(nextOpen));
  });

  // Drawer close buttons
  document.querySelectorAll("[data-close-reader-drawer]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.closeReaderDrawer === "left") {
        $("reader-left-drawer").hidden = true;
        $("reader-toc-btn")?.classList.remove("is-active");
        readerState.activeView?.clearSearch?.();
      } else {
        toggleRightDrawer(false);
      }
    });
  });

  // Left drawer tabs
  document.querySelectorAll("#reader-left-drawer [data-left-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.leftTab !== "search") {
        readerState.activeView?.clearSearch?.();
      }
      openLeftDrawer(btn.dataset.leftTab);
    });
  });

  // Mobile tap-zone fallback on stage wrap (covers lower empty area on short chapters)
  $("reader-stage-wrap")?.addEventListener("click", (ev) => {
    if (!isMobileViewport()) return;
    if (ev.target.closest?.("button, input, footer, .reader-relink-card")) return;
    const overlay = $("sanctuary-reader-overlay");
    if (!overlay) return;
    const ratio = ev.clientX / Math.max(1, window.innerWidth);
    const allowEdgeTurn = readerState.isFixedLayout || readerState.prefs.layout !== "scroll";
    if (allowEdgeTurn && ratio < 0.28) {
      overlay.classList.add("is-mobile-chrome-hidden");
      $("reader-mobile-progress-sheet").hidden = true;
      readerState.activeView?.goLeft?.();
    } else if (allowEdgeTurn && ratio > 0.72) {
      overlay.classList.add("is-mobile-chrome-hidden");
      $("reader-mobile-progress-sheet").hidden = true;
      readerState.activeView?.goRight?.();
    } else {
      overlay.classList.toggle("is-mobile-chrome-hidden");
      if (overlay.classList.contains("is-mobile-chrome-hidden")) {
        $("reader-mobile-progress-sheet").hidden = true;
      }
    }
  });

  // Full-text Search Form
  $("reader-search-form")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    runFullTextSearch($("reader-search-input")?.value || "");
  });

  // Desktop edge page-turn buttons
  $("reader-prev-edge")?.addEventListener("click", () => readerState.activeView?.goLeft?.());
  $("reader-next-edge")?.addEventListener("click", () => readerState.activeView?.goRight?.());

  // Progress Scrubber (Desktop + Mobile — Live % Preview on Drag + Commit on Release!)
  const onScrubPreview = (val) => {
    const pct = Math.max(0, Math.min(100, Math.round(Number(val) / 10)));
    const deskPct = $("reader-footer-meta");
    const mobPct = $("reader-mobile-prog-pct");
    if (deskPct) deskPct.textContent = `${pct}%`;
    if (mobPct) mobPct.textContent = `${pct}%`;
  };
  const onScrub = (val) => {
    const frac = Math.max(0, Math.min(1, Number(val) / 1000));
    const view = readerState.activeView;
    if (!view) return;
    if (readerState.isFixedLayout) {
      const total = Math.max(1, readerState.activeBookObj?.sections?.length || 1);
      view.goTo(Math.min(total - 1, Math.round(frac * (total - 1))));
    } else {
      view.goToFraction(frac);
    }
  };
  $("reader-progress-slider")?.addEventListener("input", (ev) => onScrubPreview(ev.target.value));
  $("reader-mobile-slider")?.addEventListener("input", (ev) => onScrubPreview(ev.target.value));
  $("reader-progress-slider")?.addEventListener("change", (ev) => onScrub(ev.target.value));
  $("reader-mobile-slider")?.addEventListener("change", (ev) => onScrub(ev.target.value));

  // Typography & Paper Theme Popover Controls
  document.querySelectorAll("#reader-typo-popover [data-set-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      readerState.prefs.theme = btn.dataset.setTheme;
      readerState.prefs.themeManual = true;
      savePrefs();
      applyReaderPreferencesToDOM();
    });
  });
  document.querySelectorAll("#reader-typo-popover [data-set-layout]").forEach((btn) => {
    btn.addEventListener("click", () => {
      readerState.prefs.layout = btn.dataset.setLayout;
      savePrefs();
      applyReaderPreferencesToDOM();
    });
  });
  document.querySelectorAll("#reader-typo-popover [data-set-font]").forEach((btn) => {
    btn.addEventListener("click", () => {
      readerState.prefs.font = btn.dataset.setFont;
      savePrefs();
      applyReaderPreferencesToDOM();
    });
  });
  $("reader-font-dec")?.addEventListener("click", () => {
    readerState.prefs.fontSize = Math.max(14, readerState.prefs.fontSize - 1);
    savePrefs();
    applyReaderPreferencesToDOM();
  });
  $("reader-font-inc")?.addEventListener("click", () => {
    readerState.prefs.fontSize = Math.min(26, readerState.prefs.fontSize + 1);
    savePrefs();
    applyReaderPreferencesToDOM();
  });
  $("reader-lh-dec")?.addEventListener("click", () => {
    readerState.prefs.lineHeight = Math.max(1.45, Math.round((readerState.prefs.lineHeight - 0.1) * 100) / 100);
    savePrefs();
    applyReaderPreferencesToDOM();
  });
  $("reader-lh-inc")?.addEventListener("click", () => {
    readerState.prefs.lineHeight = Math.min(2.25, Math.round((readerState.prefs.lineHeight + 0.1) * 100) / 100);
    savePrefs();
    applyReaderPreferencesToDOM();
  });

  // PDF Controls
  document.querySelectorAll("#reader-pdf-controls [data-pdf-zoom]").forEach((btn) => {
    btn.addEventListener("click", () => {
      readerState.prefs.pdfZoom = btn.dataset.pdfZoom;
      savePrefs();
      applyReaderPreferencesToDOM();
    });
  });
  $("reader-pdf-crop-toggle")?.addEventListener("change", (ev) => {
    readerState.prefs.pdfCrop = ev.target.checked;
    savePrefs();
    applyReaderPreferencesToDOM();
  });
  $("reader-pdf-night-toggle")?.addEventListener("change", (ev) => {
    readerState.prefs.pdfNightInvert = ev.target.checked;
    savePrefs();
    applyReaderPreferencesToDOM();
  });
  $("reader-pdf-spread-toggle")?.addEventListener("change", async (ev) => {
    readerState.prefs.pdfSpread = ev.target.checked;
    savePrefs();
    const key = readerState.activeBookKey;
    await flushActiveBookProgress();
    if (key) await openBook(key);
  });

  // 4-Color Selection Popover Interactions
  document.querySelectorAll("#reader-selection-pop [data-sel-color]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!readerState.pendingSelection || readerState.highlightBusy) return;
      const color = btn.dataset.selColor;
      readerState.pendingSelection.color = color;
      if ($("reader-idea-box").hidden) {
        readerState.highlightBusy = true;
        try {
          const saved = await saveHighlightFromPending({ color });
          if (saved) hideSelectionPopover();
        } finally {
          readerState.highlightBusy = false;
        }
      } else {
        document.querySelectorAll("#reader-selection-pop [data-sel-color]").forEach((b) =>
          b.classList.toggle("is-selected", b.dataset.selColor === color)
        );
      }
    });
  });

  $("reader-sel-style-btn")?.addEventListener("click", () => {
    if (!readerState.pendingSelection) return;
    const next = readerState.pendingSelection.style === "squiggly" ? "highlight" : "squiggly";
    readerState.pendingSelection.style = next;
    $("reader-sel-style-btn").textContent = next === "squiggly" ? "波浪线" : "底色";
    if (readerState.pendingSelection.existingId && $("reader-idea-box").hidden) {
      saveHighlightFromPending({ style: next });
    }
  });

  $("reader-sel-idea-btn")?.addEventListener("click", () => {
    const pend = readerState.pendingSelection;
    if (!pend) return;
    $("reader-idea-quote").textContent = `“${pend.quote}”`;
    $("reader-idea-input").value = pend.note || "";
    $("reader-idea-box").hidden = false;
    setTimeout(() => $("reader-idea-input")?.focus(), 40);
  });

  $("reader-idea-cancel")?.addEventListener("click", () => {
    $("reader-idea-box").hidden = true;
  });

  $("reader-idea-save")?.addEventListener("click", async () => {
    const saveBtn = $("reader-idea-save");
    if (readerState.highlightBusy || saveBtn?.disabled) return;
    readerState.highlightBusy = true;
    if (saveBtn) saveBtn.disabled = true;
    try {
      const note = ($("reader-idea-input")?.value || "").trim();
      const saved = await saveHighlightFromPending({ note });
      if (saved) hideSelectionPopover();
    } finally {
      readerState.highlightBusy = false;
      if (saveBtn) saveBtn.disabled = false;
    }
  });

  $("reader-sel-principle-btn")?.addEventListener("click", async () => {
    const pend = readerState.pendingSelection;
    if (!pend) return;
    const saved = pend.existingId
      ? readerState.highlights.find((h) => h.id === pend.existingId) || pend
      : await saveHighlightFromPending();
    if (!saved) return;
    hideSelectionPopover();
    promoteHighlightToPrinciple({ ...saved, bookKey: readerState.activeBookKey });
  });

  $("reader-sel-clip-btn")?.addEventListener("click", async () => {
    const pend = readerState.pendingSelection;
    if (!pend) return;
    const saved = pend.existingId
      ? readerState.highlights.find((h) => h.id === pend.existingId) || pend
      : await saveHighlightFromPending();
    if (!saved) return;
    hideSelectionPopover();
    clipHighlightToStudy({ ...saved, bookKey: readerState.activeBookKey });
  });

  $("reader-sel-copy-btn")?.addEventListener("click", async () => {
    const pend = readerState.pendingSelection;
    if (!pend) return;
    const book = readerState.syncedBooks.get(readerState.activeBookKey);
    const citation = `“${pend.quote}” —— 《${book?.bookTitle || "电子书"}》${book?.author ? `（${book.author}）` : ""}${pend.chapter ? ` · ${pend.chapter}` : ""}`;
    try {
      await navigator.clipboard.writeText(citation);
      bridge()?.showToast?.("已复制带出处的引用 ✓", 1500);
    } catch {
      bridge()?.showToast?.("复制失败，请手动复制", 1600);
    }
    hideSelectionPopover();
  });

  $("reader-sel-delete-btn")?.addEventListener("click", async () => {
    const delBtn = $("reader-sel-delete-btn");
    const id = readerState.pendingSelection?.existingId;
    if (!id || readerState.highlightBusy || delBtn?.disabled) return;
    readerState.highlightBusy = true;
    if (delBtn) delBtn.disabled = true;
    try {
      await deleteHighlightById(id);
      hideSelectionPopover();
    } finally {
      readerState.highlightBusy = false;
      if (delBtn) delBtn.disabled = false;
    }
  });

  // Right Readest Workbench Filters, Export & Inline Dossier Composer
  document.querySelectorAll("#reader-color-filter-bar [data-hl-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      readerState.hlFilterColor = btn.dataset.hlFilter;
      document.querySelectorAll("#reader-color-filter-bar [data-hl-filter]").forEach((b) =>
        b.classList.toggle("is-active", b.dataset.hlFilter === readerState.hlFilterColor)
      );
      renderHighlightsWorkbench();
    });
  });

  $("reader-export-md-btn")?.addEventListener("click", () => exportBookHighlightsMarkdown(readerState.activeBookKey));
  $("reader-open-dossier-btn")?.addEventListener("click", () => {
    const key = readerState.activeBookKey;
    if (key) bridge()?.openBookDossier?.(key, false);
  });
  $("reader-bind-new-file-btn")?.addEventListener("click", () => {
    if (readerState.activeBookKey) triggerBindFileForBook(readerState.activeBookKey);
  });
  $("reader-relink-pick-btn")?.addEventListener("click", () => {
    if (readerState.activeBookKey) triggerBindFileForBook(readerState.activeBookKey);
  });
  $("reader-relink-dossier-btn")?.addEventListener("click", () => {
    const key = readerState.activeBookKey;
    if (key) bridge()?.openBookDossier?.(key, false);
  });
  $("reader-relink-delete-btn")?.addEventListener("click", () => {
    const key = readerState.activeBookKey;
    if (key) bridge()?.openDeleteBookModal?.(key);
  });

  // Inline Reading Note Composer -> Saves straight into Book Dossier (POST /api/journal/entries)
  const submitInlineDossierNote = async (ev) => {
    ev?.preventDefault();
    const ta = $("reader-dossier-note-input");
    const content = (ta?.value || "").trim();
    const bookKey = readerState.activeBookKey;
    if (!content || !bookKey) return;

    const book = readerState.syncedBooks.get(bookKey);
    const br = bridge();
    const saveBtn = $("reader-dossier-save-btn");
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = "保存中…";
    }
    try {
      const ch = readerState.currentLocation?.chapterLabel || "";
      const payload = {
        entryDate: br.getTodayStr(),
        templateType: "reading",
        title: ch ? `《${book?.bookTitle || bookKey}》· ${ch}` : `《${book?.bookTitle || bookKey}》随读心得`,
        mood: 4,
        energy: 4,
        tags: ["读书心得", br.BOOK_CATEGORY_LABELS?.[book?.category] || "阅读"],
        isStarred: false,
        bookMeta: {
          bookTitle: book?.bookTitle || bookKey,
          author: book?.author || "",
          category: book?.category || "thinking",
          status: book?.status === "want" ? "reading" : book?.status || "reading",
          rating: 0,
          progress: readerState.currentLocation?.pageLabel || `${Math.round(book?.progressPct || 0)}%`,
          quote: ""
        },
        grids: [{ id: "r1", prompt: "读书心得与思考", content }]
      };
      const res = await br.apiFetch("/entries", { method: "POST", body: JSON.stringify(payload) });
      if (res.ok && res.data?.entry) {
        br.upsertLocalEntry?.(res.data.entry);
        br.renderAllAuxiliaryViews?.();
        if (ta) ta.value = "";
        br.showToast?.(`已记入《${book?.bookTitle || bookKey}》读书档案 ✦`, 1900);
        await maybeStampReadingHabit("阅读心得沉淀");
      } else {
        br.showToast?.(res.data?.error || "保存心得失败");
      }
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = "存为读书心得";
      }
    }
  };

  $("reader-dossier-composer")?.addEventListener("submit", submitInlineDossierNote);
  $("reader-dossier-note-input")?.addEventListener("keydown", (ev) => {
    if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") {
      submitInlineDossierNote(ev);
    }
  });

  // Mobile WeChat Read 5-Button Bottom Bar (Includes 1-Thumb Return to Study)
  document.querySelectorAll("#reader-mobile-bar [data-mobile-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.mobileAction;
      const progSheet = $("reader-mobile-progress-sheet");
      if (action === "back") {
        closeReader();
        return;
      }
      if (action === "toc") {
        progSheet.hidden = true;
        openLeftDrawer("toc");
      } else if (action === "notes") {
        progSheet.hidden = true;
        toggleRightDrawer(true);
      } else if (action === "typo") {
        progSheet.hidden = true;
        $("reader-left-drawer").hidden = true;
        $("reader-right-drawer").hidden = true;
        $("reader-typo-popover").hidden = !$("reader-typo-popover").hidden;
      } else if (action === "progress") {
        $("reader-left-drawer").hidden = true;
        $("reader-right-drawer").hidden = true;
        $("reader-typo-popover").hidden = true;
        progSheet.hidden = !progSheet.hidden;
      }
    });
  });

  $("reader-mobile-prev-chap")?.addEventListener("click", () => readerState.activeView?.renderer?.prevSection?.() || readerState.activeView?.prev?.());
  $("reader-mobile-next-chap")?.addEventListener("click", () => readerState.activeView?.renderer?.nextSection?.() || readerState.activeView?.next?.());
  $("reader-mobile-bookmark-btn")?.addEventListener("click", toggleCurrentBookmark);

  // Global keyboard shortcuts when reader is open and focus is on host document
  document.addEventListener("keydown", (ev) => {
    const overlay = $("sanctuary-reader-overlay");
    if (!overlay || overlay.hidden) return;
    if (isHigherModalOpen()) return;
    if (ev.target && /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "f") {
      ev.preventDefault();
      openLeftDrawer("search");
      return;
    }
    if (ev.shiftKey && ev.key === "ArrowLeft") {
      ev.preventDefault();
      readerState.activeView?.renderer?.prevSection?.();
    } else if (ev.shiftKey && ev.key === "ArrowRight") {
      ev.preventDefault();
      readerState.activeView?.renderer?.nextSection?.();
    } else if (ev.key === "ArrowLeft" || ev.key === "PageUp") {
      ev.preventDefault();
      readerState.activeView?.goLeft?.();
    } else if (ev.key === "ArrowRight" || ev.key === "PageDown" || (ev.key === " " && !ev.shiftKey)) {
      ev.preventDefault();
      readerState.activeView?.goRight?.();
    }
  });

  // Flush progress on tab switch / debounced resize re-layout & mobile breakpoint drawer auto-collapse
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && readerState.activeBookKey) {
      flushActiveBookProgress();
    }
  });
  let resizeTimer = null;
  let wasMobile = isMobileViewport();
  window.addEventListener("resize", () => {
    if ($("sanctuary-reader-overlay")?.hidden) return;
    const nowMobile = isMobileViewport();
    if (nowMobile && !wasMobile) {
      closeReaderDrawers();
      $("sanctuary-reader-overlay")?.classList.add("is-mobile-chrome-hidden");
    } else if (!nowMobile && wasMobile) {
      $("sanctuary-reader-overlay")?.classList.remove("is-mobile-chrome-hidden");
    }
    wasMobile = nowMobile;
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      window.requestAnimationFrame(() => applyReaderPreferencesToDOM());
    }, 120);
  });
}

/* ============================================================================
   14. PUBLIC API & BOOTSTRAP
   ============================================================================ */
function resetSession() {
  readerState.openSeq += 1;
  readerState.searchSeq += 1;
  if (readerState.saveProgressTimer) {
    clearTimeout(readerState.saveProgressTimer);
    readerState.saveProgressTimer = null;
  }
  cleanupActiveBookLaunch();
  stopReadingSessionTimers();
  destroyActiveView();
  readerState.activeBookKey = null;
  readerState.pendingSelection = null;
  readerState.habitStampedDate = "";
  readerState.highlightBusy = false;
  readerState.syncedBooks.clear();
  readerState.highlights = [];
  readerState.localKeys.clear();
  readerState.syncInFlightPromise = null;
  const overlay = $("sanctuary-reader-overlay");
  if (overlay) {
    overlay.hidden = true;
    overlay.classList.remove("is-direct-fade-open");
  }
  document.body.classList.remove("is-reader-open");
  document.body.style.overflow = "";
  document.body.style.paddingRight = "";
}

window.StudyReader = {
  BookFileStore,
  onBootstrap: () => {
    bindUIEvents();
    syncFromCloud();
  },
  resetSession,
  syncFromCloud,
  openBook,
  closeReader,
  deleteBook,
  handleEscape,
  importFiles,
  backupBookToGoogleDrive,
  backupAllLocalBooksToDrive,
  renderDossierIntegration,
  exportBookHighlightsMarkdown,
  getSyncedBooks: () => Array.from(readerState.syncedBooks.values()),
  getHighlightCountForBook: (bookKey) => getBookHighlights(bookKey).length,
  getLatestHighlightForBook: (bookKey) => getBookHighlights(bookKey)[0] || null,
  formatDisplayQuote
};

// Initialize immediately if DOM is already ready and authenticated
bindUIEvents();
if (bridge()?.state?.authenticated) {
  syncFromCloud();
}
