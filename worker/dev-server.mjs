#!/usr/bin/env node
/**
 * Local full-stack development & verification server.
 * Serves the static website from repo root AND routes /api/journal/* directly
 * into the production Cloudflare Worker (worker/src/index.js) backed by Node.js 24
 * built-in node:sqlite implementing the exact Cloudflare D1 API.
 *
 * Usage:
 *   node worker/dev-server.mjs [--port 8788] [--db .local-dev/journal.sqlite] [--seed-demo]
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import worker, { derivePasswordHash } from "./src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

/**
 * Adapter wrapping Node.js built-in DatabaseSync to match Cloudflare D1 binding API.
 */
export function createLocalD1(dbPath) {
  const dir = path.dirname(dbPath);
  if (dbPath !== ":memory:" && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  if (dbPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA synchronous = NORMAL;");
  }

  const schemaSql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
  db.exec(schemaSql);

  return {
    _raw: db,
    prepare(sql) {
      const stmt = db.prepare(sql);
      let boundParams = [];
      const handle = {
        bind(...params) {
          boundParams = params;
          return handle;
        },
        async first() {
          const row = stmt.get(...boundParams);
          return row === undefined ? null : { ...row };
        },
        async all() {
          const rows = stmt.all(...boundParams).map((r) => ({ ...r }));
          return { results: rows, success: true };
        },
        async run() {
          const info = stmt.run(...boundParams);
          return {
            success: true,
            meta: {
              changes: Number(info.changes || 0),
              last_row_id: Number(info.lastInsertRowid || 0)
            }
          };
        }
      };
      return handle;
    },
    close() {
      db.close();
    }
  };
}

function loadDevVars() {
  const varsPath = path.join(__dirname, ".dev.vars");
  const env = {};
  if (!fs.existsSync(varsPath)) return env;
  const lines = fs.readFileSync(varsPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (k) env[k] = v;
  }
  return env;
}

function formatOffsetDate(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function seedDemoData(d1) {
  const existing = await d1.prepare("SELECT COUNT(*) as cnt FROM entries").first();
  if (existing && Number(existing.cnt) > 0) return;

  const now = new Date().toISOString();
  const demoHabits = [
    { id: "habit_research", name: "深度科研", icon: "◈", color: "#2f6f8f", sort_order: 1 },
    { id: "habit_reading", name: "阅读沉淀", icon: "▤", color: "#3d7a8a", sort_order: 2 },
    { id: "habit_exercise", name: "运动锻炼", icon: "◉", color: "#4e8fa6", sort_order: 3 },
    { id: "habit_sleep", name: "早睡休整", icon: "◐", color: "#23506b", sort_order: 4 },
    { id: "habit_reflect", name: "每日反思", icon: "✦", color: "#5fa8c7", sort_order: 5 }
  ];
  for (const h of demoHabits) {
    await d1
      .prepare("INSERT OR IGNORE INTO habits (id, name, icon, color, sort_order, archived, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)")
      .bind(h.id, h.name, h.icon, h.color, h.sort_order, now)
      .run();
  }

  const demoEntries = [
    {
      id: "entry_demo_0",
      entryDate: formatOffsetDate(0),
      templateType: "daily",
      title: "把残差边界诊断跑通，傍晚打了一场畅快的羽毛球",
      mood: 5,
      energy: 4,
      tags: ["科研", "FDU-BTR", "羽毛球"],
      isStarred: 1,
      grids: [
        { id: "g1", prompt: "今日微光 · 关键推进", content: "完成了北太平洋海表 pCO2 冬季外推误差的敏感性消融实验，发现物理先验项在高纬冬季显著降低了系统偏差。" },
        { id: "g2", prompt: "核心新知 · 能力增量", content: "学会了用分区域 SHAP 归因拆解季节循环残差，把黑箱指标翻译成了海洋混合层深度与溶解度机制的清晰解释。" },
        { id: "g3", prompt: "卡点觉察 · 根因反思", content: "上午调图例配色花了将近 1.5 小时，陷入局部细节打磨。下次应先定核心科学结论草图，再统一精修所有子图风格。" },
        { id: "g4", prompt: "情绪与精力注记", content: "下午 4 点精力轻微下滑，果断去球馆打了 1 小时双打，出汗后思维重新变得通透轻盈。" },
        { id: "g5", prompt: "阅读 / 文献一得", content: "重读 Drucker《卓有成效的管理者》第二章：记录时间流向不是为了自我责备，而是为了看见真正产出贡献的整块时间。" },
        { id: "g6", prompt: "明日锚点 · MIT", content: "1. 整理实验对比表并起草 Discussion 第一段\n2. 保持 23:15 前放下手机" }
      ],
      bookMeta: null
    },
    {
      id: "entry_demo_1",
      entryDate: formatOffsetDate(1),
      templateType: "reading",
      title: "深度工作 · 科研专注力笔记",
      mood: 4,
      energy: 4,
      tags: ["读书心得", "深度工作", "时间管理"],
      isStarred: 1,
      bookMeta: {
        bookTitle: "深度工作 (Deep Work)",
        author: "Cal Newport",
        category: "thinking",
        status: "finished",
        rating: 5,
        progress: "100%",
        quote: "高质量的工作产出 = 投入的时间 × 专注的强度。"
      },
      grids: [
        { id: "r1", prompt: "核心命题与全书框架", content: "在碎片化注意力时代，稀缺且不可替代的能力不是持续在线回复消息，而是能长时间进入无干扰认知深潜的状态。" },
        { id: "r2", prompt: "触动我的金句与片段", content: "不要等待灵感到来才开始深度工作，而是用固定的节奏和仪式感把深度工作锚定在日程表里。" },
        { id: "r3", prompt: "与我科研或生活的联结", content: "论文推导与模型重构最怕每 15 分钟看一次微信。把每天上午 9:00–11:30 设为无打扰深水区，效率远胜零碎工作一整天。" },
        { id: "r4", prompt: "转化为一条可执行行动", content: "每周至少守住 4 个 90 分钟的「深海模式」科研时段，手机放视线之外，完成后用打卡胶囊奖励自己。" }
      ]
    },
    {
      id: "entry_demo_1b",
      entryDate: formatOffsetDate(1),
      templateType: "daily",
      title: "冬季消融方案定稿与慢节奏收尾",
      mood: 4,
      energy: 4,
      tags: ["科研", "FDU-BTR"],
      isStarred: 0,
      bookMeta: null,
      grids: [
        { id: "g1", prompt: "今日微光 · 关键推进", content: "把高纬冬季先验约束的梯度公式推导完毕，并参考 [[先定核心科学结论草图，再精修图表视觉细节]] 列好了实验验证表。" },
        { id: "g6", prompt: "明日锚点 · MIT", content: "1. 跑完北太平洋冬季消融实验并核对偏差\n2. 用分区域 SHAP 拆解季节残差机理\n3. 傍晚去球馆打一场双打恢复心力" }
      ]
    },
    {
      id: "entry_demo_2",
      entryDate: formatOffsetDate(2),
      templateType: "research",
      title: "Argo 剖面质量控制与区域误差复盘",
      mood: 4,
      energy: 3,
      tags: ["科研", "GEOXYGEN", "数据质量"],
      isStarred: 0,
      bookMeta: null,
      grids: [
        { id: "rs1", prompt: "问题与科学假设", content: "检验南大洋冬季浮标稀疏区插值不确定性是否主要由垂向梯度突变引发。" },
        { id: "rs2", prompt: "实验与代码进展", content: "新增空间分块交叉验证脚本，运行时间从 42 分钟优化到 6 分钟。" },
        { id: "rs3", prompt: "报错与避坑方案", content: "发现 NetCDF 缺测掩码在广播时未对齐维度，导致均值轻微漂移；以后所有矩阵聚合前必须显式断言 shape 与 mask。" },
        { id: "rs4", prompt: "下一步行动", content: "补充 2000–2024 年际趋势稳定性检验图。" }
      ]
    },
    {
      id: "entry_demo_3",
      entryDate: formatOffsetDate(4),
      templateType: "daily",
      title: "雨夜慢跑与阶段复盘",
      mood: 4,
      energy: 4,
      tags: ["运动", "反思", "心境"],
      isStarred: 0,
      bookMeta: null,
      grids: [
        { id: "g1", prompt: "今日微光 · 关键推进", content: "顺利完成组会汇报，导师对残差物理解释框架给出了很积极的反馈。" },
        { id: "g3", prompt: "卡点觉察 · 根因反思", content: "面对审稿或质疑时容易急于辩解，其实先复述对方核心关切再回应，沟通效果会好很多。" },
        { id: "g6", prompt: "明日锚点 · MIT", content: "把组会讨论的三条修改意见拆成可执行任务清单。" }
      ]
    },
    {
      id: "entry_demo_4",
      entryDate: formatOffsetDate(7),
      templateType: "reading",
      title: "原则 · 把教训写成系统",
      mood: 5,
      energy: 5,
      tags: ["读书心得", "原则", "复盘"],
      isStarred: 1,
      bookMeta: {
        bookTitle: "原则 (Principles)",
        author: "Ray Dalio",
        category: "thinking",
        status: "deep",
        rating: 4,
        progress: "二刷精读",
        quote: "痛苦 + 反思 = 进步。"
      },
      grids: [
        { id: "r1", prompt: "核心命题与全书框架", content: "绝大多数人会重复掉进同一个坑，因为他们只体验了挫折的情绪，而没有把教训抽象成下次可调用的原则。" },
        { id: "r3", prompt: "与我科研或生活的联结", content: "这正是建立个人反思子页面的初心：写日记只是起点，把反思提炼成「知识与原则卡片」才是能力复利。" },
        { id: "r4", prompt: "转化为一条可执行行动", content: "每次周复盘至少从本周格志里提炼 1 张长期有效的个人原则卡。" }
      ]
    },
    {
      id: "entry_demo_4b",
      entryDate: formatOffsetDate(5),
      templateType: "reading",
      title: "第二篇心得：戒断碎片化信息流",
      mood: 4,
      energy: 5,
      tags: ["读书心得", "深度工作"],
      isStarred: 0,
      bookMeta: {
        bookTitle: "深度工作 (Deep Work)",
        author: "Cal Newport",
        category: "thinking",
        status: "finished",
        rating: 5,
        progress: "第 3 章",
        quote: "你关注什么，你的世界就是什么。"
      },
      grids: [
        { id: "r1", prompt: "核心命题与全书框架", content: "把注意力当作最稀缺的科研燃料：减少无意识切换窗口，比盲目延长工时更有效。" },
        { id: "r4", prompt: "转化为一条可执行行动", content: "实验跑数等待间隙不刷信息流，改用纸笔草拟下一节讨论提纲。" }
      ]
    },
    {
      id: "entry_demo_4c",
      entryDate: formatOffsetDate(9),
      templateType: "reading",
      title: "Global Carbon Budget 2024 海洋碳汇综述精读",
      mood: 4,
      energy: 4,
      tags: ["科研", "海洋碳汇", "综述"],
      isStarred: 1,
      bookMeta: {
        bookTitle: "Global Carbon Budget 2024 (Ocean Sink)",
        author: "Friedlingstein et al.",
        category: "research",
        status: "deep",
        rating: 5,
        progress: "ESSD 2025 · 精读完成",
        quote: "Observation-based pCO2 products and GOBMs still diverge primarily in the Southern Ocean winter."
      },
      grids: [
        { id: "r1", prompt: "核心命题与全书框架", content: "系统梳理了观测反演产品与生物地球化学模式在南大洋冬季碳通量分歧的关键机制来源。" },
        { id: "r3", prompt: "与我科研或生活的联结", content: "直接支撑 FDU-BTR 论文引言与讨论部分对高纬冬季不确定性边界的物理阐释。" }
      ]
    },
    {
      id: "entry_demo_5",
      entryDate: formatOffsetDate(11),
      templateType: "daily",
      title: "清理冗杂任务，重拾节奏",
      mood: 3,
      energy: 3,
      tags: ["节奏", "情绪觉察"],
      isStarred: 0,
      bookMeta: null,
      grids: [
        { id: "g1", prompt: "今日微光 · 关键推进", content: "把积压一周的 5 封邮件和参考文献库整理完毕，桌面和大脑都清清爽爽。" },
        { id: "g4", prompt: "情绪与精力注记", content: "前两天略微疲惫，允许自己降低预期、早睡一晚后状态明显恢复。不要把休息当成懒惰。" }
      ]
    },
    {
      id: "entry_demo_6",
      entryDate: formatOffsetDate(16),
      templateType: "review",
      title: "十一月中旬阶段小结",
      mood: 5,
      energy: 4,
      tags: ["周复盘", "成长"],
      isStarred: 1,
      bookMeta: null,
      grids: [
        { id: "rv1", prompt: "本阶段最值得骄傲的突破", content: "保持了每周 3 次以上运动与几乎每天的简短反思，情绪稳定性显著提升。" },
        { id: "rv2", prompt: "重复出现的模式与盲区", content: "周三前后容易因为睡眠压缩导致下午效率下降，早睡是所有高产出的前置杠杆。" },
        { id: "rv3", prompt: "下阶段核心聚焦", content: "围绕海表 pCO2 论文主线收束，减少非核心枝节消耗。" }
      ]
    }
  ];

  for (const e of demoEntries) {
    const wc = (e.title + " " + e.grids.map((g) => g.content).join(" ")).replace(/\s+/g, "").length;
    await d1
      .prepare(
        `INSERT OR IGNORE INTO entries
         (id, entry_date, template_type, title, mood, energy, tags_json, grids_json, book_meta_json, is_starred, word_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        e.id,
        e.entryDate,
        e.templateType,
        e.title,
        e.mood,
        e.energy,
        JSON.stringify(e.tags),
        JSON.stringify(e.grids),
        e.bookMeta ? JSON.stringify(e.bookMeta) : null,
        e.isStarred,
        wc,
        now,
        now
      )
      .run();
  }

  // Seed 28 days of realistic habit check-ins for rich visualization
  for (let d = 0; d < 28; d++) {
    const dateStr = formatOffsetDate(d);
    if (d % 6 !== 3) {
      await d1.prepare("INSERT OR IGNORE INTO habit_logs (habit_id, log_date, completed, note, updated_at) VALUES ('habit_research', ?, 1, '', ?)").bind(dateStr, now).run();
    }
    if (d % 2 === 0 || d < 5) {
      await d1.prepare("INSERT OR IGNORE INTO habit_logs (habit_id, log_date, completed, note, updated_at) VALUES ('habit_reading', ?, 1, '', ?)").bind(dateStr, now).run();
    }
    if (d % 3 === 0 || d === 1) {
      await d1.prepare("INSERT OR IGNORE INTO habit_logs (habit_id, log_date, completed, note, updated_at) VALUES ('habit_exercise', ?, 1, '', ?)").bind(dateStr, now).run();
    }
    if (d % 4 !== 2) {
      await d1.prepare("INSERT OR IGNORE INTO habit_logs (habit_id, log_date, completed, note, updated_at) VALUES ('habit_sleep', ?, 1, '', ?)").bind(dateStr, now).run();
    }
    if (d < 8 || d % 3 !== 1) {
      await d1.prepare("INSERT OR IGNORE INTO habit_logs (habit_id, log_date, completed, note, updated_at) VALUES ('habit_reflect', ?, 1, '', ?)").bind(dateStr, now).run();
    }
  }

  const demoInsights = [
    {
      id: "insight_demo_1",
      title: "先定核心科学结论草图，再精修图表视觉细节",
      content: "绘图与实验可视化时，严禁在验证假设阶段陷入配色和排版微调。先把关键数字和物理逻辑跑稳，最后留出统一时间做出版级精修，可节省 60% 以上无效切换成本。",
      category: "research",
      mastery: "practicing",
      sourceEntryId: "entry_demo_0",
      sourceDate: formatOffsetDate(0),
      sourceLabel: "每日反思 · 卡点觉察",
      tags: ["科研效率", "可视化"],
      isPinned: 1,
      reviewCount: 3
    },
    {
      id: "insight_demo_2",
      title: "每天守住上午 90 分钟「深海无干扰时段」",
      content: "真正的认知突破来自连续无打断的深度工作。上午精力最高时关闭即时消息提醒，只推进当天最困难的一块硬骨头（论文推导或核心建模）。",
      category: "mental_model",
      mastery: "mastered",
      sourceEntryId: "entry_demo_1",
      sourceDate: formatOffsetDate(1),
      sourceLabel: "《深度工作》读书心得",
      tags: ["深度工作", "专注力"],
      isPinned: 1,
      reviewCount: 7
    },
    {
      id: "insight_demo_3",
      title: "多维海洋网格聚合前必须显式断言 shape 与缺测 mask",
      content: "处理 NetCDF / Argo 海洋四维数据时，静默广播错位比程序崩溃更危险。在所有加权均值与插值函数入口加入维度与掩码契约断言。",
      category: "engineering",
      mastery: "practicing",
      sourceEntryId: "entry_demo_2",
      sourceDate: formatOffsetDate(2),
      sourceLabel: "科研复盘 · 避坑方案",
      tags: ["Python", "数据质控"],
      isPinned: 0,
      reviewCount: 2
    },
    {
      id: "insight_demo_4",
      title: "先复述核心关切，再展开回应与讨论",
      content: "无论是组会讨论还是回复审稿人意见，先确认自己准确理解了对方的核心担忧，情绪防御会瞬间降低，讨论质量大幅提升。",
      category: "principle",
      mastery: "seed",
      sourceEntryId: "entry_demo_3",
      sourceDate: formatOffsetDate(4),
      sourceLabel: "每日反思 · 沟通觉察",
      tags: ["沟通", "个人原则"],
      isPinned: 0,
      reviewCount: 1
    }
  ];

  for (const ins of demoInsights) {
    await d1
      .prepare(
        `INSERT OR IGNORE INTO insights
         (id, title, content, category, mastery, source_entry_id, source_date, source_label, tags_json, is_pinned, review_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        ins.id,
        ins.title,
        ins.content,
        ins.category,
        ins.mastery,
        ins.sourceEntryId,
        ins.sourceDate,
        ins.sourceLabel,
        JSON.stringify(ins.tags),
        ins.isPinned,
        ins.reviewCount,
        now,
        now
      )
      .run();
  }

  // Seed demo red-ink margin annotation & two time capsules (1 unlocked today, 1 future-sealed)
  await d1
    .prepare("INSERT OR IGNORE INTO annotations (id, entry_id, content, created_at) VALUES (?, ?, ?, ?)")
    .bind("ann_demo_1", "entry_demo_3", "几日后回头看：先复述对方关切再回应，确实让后续讨论顺畅了太多，这一条值得放进长期原则。", now)
    .run();

  const futureDate = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 45);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();

  await d1
    .prepare(
      "INSERT OR IGNORE INTO time_capsules (id, title, body, unlock_date, sealed_at, opened_at, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)"
    )
    .bind(
      "cap_demo_unlocked",
      "写给月末安静下来的自己",
      "如果此刻你正打开这封信，先替自己泡一杯热茶。一个月前你还在为冬季外推残差焦虑，希望现在的你已经把核心图景梳理清澈，也依然守住了每周运动与早睡的节奏。慢慢走，反而快。",
      formatOffsetDate(0),
      formatOffsetDate(28),
      now
    )
    .run();

  await d1
    .prepare(
      "INSERT OR IGNORE INTO time_capsules (id, title, body, unlock_date, sealed_at, opened_at, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)"
    )
    .bind(
      "cap_demo_locked",
      "给 45 天后论文收官时的自己",
      "秘密正文：当你启封这一天，愿初稿已稳稳落笔，也愿你没有为了赶工而丢掉看夕阳与打球的好心情。",
      futureDate,
      formatOffsetDate(0),
      now
    )
    .run();

  // Seed realistic ocean-academic homepage analytics demo records (idempotent)
  const existingVisits = await d1.prepare("SELECT COUNT(*) as cnt FROM site_visits").first();
  if (!existingVisits || Number(existingVisits.cnt) === 0) {
    const demoProfiles = [
      { country: "CN", region: "Shanghai", city: "Shanghai", lat: 31.23, lon: 121.47, org: "Fudan University (CERNET)", ref: "scholar.google.com", src: "paper", lang: "zh", device: "desktop", os: "Windows", browser: "Chrome", tz: "Asia/Shanghai", weight: 16 },
      { country: "CN", region: "Beijing", city: "Beijing", lat: 39.9, lon: 116.4, org: "Chinese Academy of Sciences (CSTNET)", ref: "doi.org", src: "paper", lang: "zh", device: "desktop", os: "macOS", browser: "Chrome", tz: "Asia/Shanghai", weight: 11 },
      { country: "CN", region: "Shandong", city: "Qingdao", lat: 36.07, lon: 120.38, org: "Ocean University of China (CERNET)", ref: "researchgate.net", src: "", lang: "zh", device: "desktop", os: "Windows", browser: "Edge", tz: "Asia/Shanghai", weight: 8 },
      { country: "US", region: "Massachusetts", city: "Woods Hole", lat: 41.52, lon: -70.67, org: "Woods Hole Oceanographic Institution", ref: "doi.org", src: "paper", lang: "en", device: "desktop", os: "macOS", browser: "Safari", tz: "America/New_York", weight: 9 },
      { country: "US", region: "California", city: "San Diego", lat: 32.87, lon: -117.25, org: "University of California San Diego (Scripps)", ref: "scholar.google.com", src: "egu2026", lang: "en", device: "desktop", os: "macOS", browser: "Chrome", tz: "America/Los_Angeles", weight: 8 },
      { country: "DE", region: "Schleswig-Holstein", city: "Kiel", lat: 54.32, lon: 10.14, org: "GEOMAR Helmholtz Centre for Ocean Research", ref: "doi.org", src: "paper", lang: "en", device: "desktop", os: "Linux", browser: "Firefox", tz: "Europe/Berlin", weight: 7 },
      { country: "CH", region: "Zurich", city: "Zurich", lat: 47.37, lon: 8.54, org: "ETH Zurich", ref: "github.com", src: "cv", lang: "en", device: "desktop", os: "macOS", browser: "Chrome", tz: "Europe/Zurich", weight: 6 },
      { country: "GB", region: "England", city: "Southampton", lat: 50.9, lon: -1.4, org: "National Oceanography Centre", ref: "scholar.google.com", src: "", lang: "en", device: "desktop", os: "Windows", browser: "Chrome", tz: "Europe/London", weight: 6 },
      { country: "FR", region: "Brittany", city: "Brest", lat: 48.39, lon: -4.49, org: "IFREMER Research Network", ref: "doi.org", src: "paper", lang: "en", device: "desktop", os: "Linux", browser: "Firefox", tz: "Europe/Paris", weight: 5 },
      { country: "NO", region: "Vestland", city: "Bergen", lat: 60.39, lon: 5.32, org: "University of Bergen", ref: "egu.eu", src: "egu2026", lang: "en", device: "desktop", os: "macOS", browser: "Safari", tz: "Europe/Oslo", weight: 5 },
      { country: "JP", region: "Tokyo", city: "Tokyo", lat: 35.68, lon: 139.69, org: "University of Tokyo (AORI)", ref: "scholar.google.com", src: "", lang: "en", device: "mobile", os: "iOS", browser: "Safari", tz: "Asia/Tokyo", weight: 6 },
      { country: "AU", region: "Tasmania", city: "Hobart", lat: -42.88, lon: 147.33, org: "CSIRO Oceans and Atmosphere", ref: "doi.org", src: "paper", lang: "en", device: "desktop", os: "Windows", browser: "Edge", tz: "Australia/Hobart", weight: 5 },
      { country: "SG", region: "Central", city: "Singapore", lat: 1.35, lon: 103.82, org: "National University of Singapore", ref: "", src: "email", lang: "en", device: "mobile", os: "iOS", browser: "Safari", tz: "Asia/Singapore", weight: 4 },
      { country: "CN", region: "Fujian", city: "Xiamen", lat: 24.48, lon: 118.09, org: "Xiamen University (MEL)", ref: "", src: "cv", lang: "zh", device: "mobile", os: "Android", browser: "WeChat", tz: "Asia/Shanghai", weight: 6 },
      { country: "CA", region: "British Columbia", city: "Vancouver", lat: 49.28, lon: -123.12, org: "University of British Columbia", ref: "github.com", src: "", lang: "en", device: "desktop", os: "macOS", browser: "Chrome", tz: "America/Vancouver", weight: 4 },
      { country: "NL", region: "North Holland", city: "Amsterdam", lat: 52.37, lon: 4.9, org: "NIOZ Royal Netherlands Institute for Sea Research", ref: "researchgate.net", src: "", lang: "en", device: "tablet", os: "iOS", browser: "Safari", tz: "Europe/Amsterdam", weight: 4 }
    ];
    const sectionLadder = ["about", "education", "research", "news", "publications", "projects", "skills", "awards", "activities", "interests", "contact"];
    const depthLadder = [12, 22, 34, 45, 58, 68, 76, 84, 90, 95, 100];
    const demoEventsPool = [
      { type: "pub_doi", key: "essd-2026-geoxygen", label: "GEOXYGEN (ESSD 2026) · DOI" },
      { type: "pub_dataset", key: "zenodo-19703198", label: "GEOXYGEN Dataset (Zenodo)" },
      { type: "pub_copy", key: "essd-2026-geoxygen", label: "GEOXYGEN (ESSD 2026) · Copy" },
      { type: "pub_doi", key: "rs-2024-do", label: "Remote Sensing (2024) · DOI" },
      { type: "email_copy", key: "zgwang24@m.fudan.edu.cn", label: "Copy Email" },
      { type: "social_click", key: "google-scholar", label: "Google Scholar" },
      { type: "social_click", key: "researchgate", label: "ResearchGate" },
      { type: "lightbox", key: "geoxygen-global-do", label: "GEOXYGEN Global DO Figure" }
    ];

    let idx = 0;
    for (let dayOffset = 29; dayOffset >= 0; dayOffset--) {
      const visitDate = formatOffsetDate(dayOffset);
      const countToday = 2 + ((dayOffset * 7 + 3) % 5); // 2..6 visits/day (~115 visits over 30d)
      for (let k = 0; k < countToday; k++) {
        idx += 1;
        const p = demoProfiles[(idx * 5 + dayOffset * 3) % demoProfiles.length];
        const visitHour = (9 + ((idx * 3 + k * 4) % 15)) % 24;
        const sesId = `ses_demo_${idx}`;
        const vHash = `vh_demo_${String((idx % 68) + 1).padStart(3, "0")}`;
        const isNew = idx <= 68 ? 1 : 0;
        const secIdx = Math.min(sectionLadder.length - 1, 2 + ((idx + k * 2) % 9));
        const durSec = 28 + ((idx * 37) % 240);
        const theme = idx % 4 === 0 ? "dark" : "light";
        const ts = `${visitDate}T${String(visitHour).padStart(2, "0")}:${String((idx * 13) % 59).padStart(2, "0")}:12.000Z`;
        await d1
          .prepare(
            `INSERT OR IGNORE INTO site_visits
             (id, session_id, visit_date, visit_hour, visitor_hash, is_new_visitor, path, referrer_host, source_tag,
              country, region, city, lat, lon, timezone, org, device, os, browser, lang, theme,
              max_section, max_depth, duration_sec, is_demo, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, '/', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
          )
          .bind(
            `vis_demo_${idx}`,
            sesId,
            visitDate,
            visitHour,
            vHash,
            isNew,
            idx % 5 === 0 ? "" : p.ref,
            idx % 3 === 0 ? p.src : "",
            p.country,
            p.region,
            p.city,
            p.lat,
            p.lon,
            p.tz,
            p.org,
            p.device,
            p.os,
            p.browser,
            p.lang,
            theme,
            sectionLadder[secIdx],
            depthLadder[secIdx],
            durSec,
            ts,
            ts
          )
          .run();

        // Attach 0..2 realistic academic events to ~55% of sessions
        if (idx % 2 === 0 || idx % 5 === 0) {
          const ev = demoEventsPool[idx % demoEventsPool.length];
          await d1
            .prepare(
              `INSERT OR IGNORE INTO site_events (id, session_id, event_date, visitor_hash, event_type, target_key, target_label, country, is_demo, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
            )
            .bind(`evt_demo_${idx}_a`, sesId, visitDate, vHash, ev.type, ev.key, ev.label, p.country, ts)
            .run();
        }
        if (idx % 6 === 0) {
          await d1
            .prepare(
              `INSERT OR IGNORE INTO site_events (id, session_id, event_date, visitor_hash, event_type, target_key, target_label, country, is_demo, created_at)
               VALUES (?, ?, ?, ?, 'feedback_yes', 'homepage_useful', 'Homepage Useful (Yes)', ?, 1, ?)`
            )
            .bind(`evt_demo_${idx}_fb`, sesId, visitDate, vHash, p.country, ts)
            .run();
        }
      }
    }
  }

  // Seed demo freeform diaries (including Polaroid, 3-line, Last-Year-Today, and E2EE locked diary PIN: 1234)
  const existingDiaries = await d1.prepare("SELECT COUNT(*) as cnt FROM diaries").first();
  if (!existingDiaries || Number(existingDiaries.cnt) === 0) {
    const sampleSvg =
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 420'>" +
      "<defs><linearGradient id='sky' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='#274863'/><stop offset='52%' stop-color='#c98a5b'/><stop offset='100%' stop-color='#f3d3a1'/></linearGradient></defs>" +
      "<rect width='600' height='420' fill='url(#sky)'/>" +
      "<circle cx='420' cy='180' r='44' fill='#fff3d4' opacity='0.88'/>" +
      "<path d='M0 280 Q150 250 300 278 T600 264 L600 420 L0 420 Z' fill='#21394a' opacity='0.85'/>" +
      "<path d='M0 325 Q180 305 360 330 T600 318 L600 420 L0 420 Z' fill='#152634'/>" +
      "<path d='M90 318 Q280 296 470 318' stroke='#ffe6b8' stroke-width='2' fill='none' opacity='0.45'/>" +
      "</svg>";
    const demoPolaroid = `data:image/svg+xml;base64,${Buffer.from(sampleSvg, "utf8").toString("base64")}`;

    // Real PBKDF2-SHA256 + AES-256-GCM encrypted demo diary (PIN: 1234)
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const key = crypto.pbkdf2Sync("1234", salt, 120000, 32, "sha256");
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const secretPayload = JSON.stringify({
      title: "写给深夜自己的真心话（测试 PIN：1234）",
      content: "这篇日记在浏览器端完成 AES-256-GCM 零知识加密后再存入 D1。\n\n有时候科研推进慢下来并不代表停滞，只是像深海温跃层下面的水流，表面平静，底下正在缓慢蓄势。",
      weather: "晴夜 · 12°C",
      location: "复旦江湾 · 书桌台灯下",
      bgm: "坂本龙一 - Merry Christmas Mr. Lawrence · 热麦茶",
      tags: ["私密", "深夜"],
      photos: []
    });
    const encBuf = Buffer.concat([cipher.update(secretPayload, "utf8"), cipher.final(), cipher.getAuthTag()]);
    const encBlob = JSON.stringify({
      v: 1,
      salt: salt.toString("base64"),
      iv: iv.toString("base64"),
      ct: encBuf.toString("base64")
    });

    const demoDiaries = [
      {
        id: "dry_demo_today",
        date: formatOffsetDate(0),
        title: "江湾的傍晚晚霞，与跑通实验后的轻松感",
        content:
          "〔10:18 · 复旦江湾 · 晴〕\n上午把北太平洋冬季残差诊断脚本理顺了。泡了一杯热乌龙，阳光斜斜落在书桌上，突然觉得科研最迷人的时刻并不是发论文那天，而是某一个曲线终于和物理直觉严丝合缝对上的瞬间。\n\n〔18:45 · 球馆归来〕\n傍晚和师弟们打了两局痛快的双打，走出体育馆时天边正好浮起橘粉色的晚霞。风很清冽，脚步也轻快起来。晚上少刷手机，早点歇息。",
        paperStyle: "lined",
        moodColor: "tianqing",
        moodLabel: "澄明",
        weather: "晴 · 17°C",
        location: "复旦江湾 · 书房",
        bgm: "坂本龙一 - Aqua · 桂花乌龙",
        tags: ["生活", "科研微光", "晚霞"],
        photos: [{ id: "ph_demo_1", dataUrl: demoPolaroid, caption: "傍晚出球馆时天边的橘粉晚霞", angle: -1.8 }],
        isThreeLine: 0,
        isStarred: 1,
        isLocked: 0,
        enc: null,
        wc: 162
      },
      {
        id: "dry_demo_3line",
        date: formatOffsetDate(1),
        title: "今日三行 · 慢一点也没关系",
        content:
          "① 画面：午后图书馆窗外的银杏叶被风卷起，在玻璃前打了个旋。\n② 好事：帮师妹排查出一个困扰她两天的坐标投影偏移小 Bug，收到一杯热美式。\n③ 真心话：不必急着把所有宏大目标塞进一周，守住每天三小时高质量推进就很好。",
        paperStyle: "xuan",
        moodColor: "ehuang",
        moodLabel: "明朗",
        weather: "多云 · 16°C",
        location: "江湾图书馆",
        bgm: "久石让 - Summer · 美式",
        tags: ["三行日记"],
        photos: [],
        isThreeLine: 1,
        isStarred: 0,
        isLocked: 0,
        enc: null,
        wc: 108
      },
      {
        id: "dry_demo_recent",
        date: formatOffsetDate(5),
        title: "雨夜读书与一场安静的散步",
        content:
          "晚饭后下起了细雨，撑伞沿着校园小路慢慢走了一圈。雨滴敲在伞面上的节奏很像书房里的白噪音。\n\n回来翻了几页《卓有成效的管理者》，重新提醒自己：把精力投向真正能产生复利的事，而不是被琐碎消息牵着走。",
        paperStyle: "grid",
        moodColor: "songyan",
        moodLabel: "沉静",
        weather: "小雨 · 14°C",
        location: "上海 · 校园小路",
        bgm: "雨声白噪音 · 普洱",
        tags: ["散步", "阅读"],
        photos: [],
        isThreeLine: 0,
        isStarred: 0,
        isLocked: 0,
        enc: null,
        wc: 102
      },
      {
        id: "dry_demo_locked",
        date: formatOffsetDate(2),
        title: "",
        content: "",
        paperStyle: "xuan",
        moodColor: "jianghong",
        moodLabel: "炽热",
        weather: "",
        location: "",
        bgm: "",
        tags: [],
        photos: [],
        isThreeLine: 0,
        isStarred: 1,
        isLocked: 1,
        enc: encBlob,
        wc: 84
      },
      {
        id: "dry_demo_lastyear",
        date: formatOffsetDate(365),
        title: "去年今日 · 刚立下新课题时的忐忑与期待",
        content:
          "翻出一年前的这一天：那会儿刚开始搭建全球海洋溶解氧与碳汇耦合的底层管线，满屏都是缺失值和未对齐的网格。写给一年后的自己：希望回头看今天时，那些曾让你皱眉的难题，已经化成了你手里最得心应手的工具。",
        paperStyle: "lined",
        moodColor: "nuanzhe",
        moodLabel: "踏实",
        weather: "微风 · 15°C",
        location: "上海 · 复旦",
        bgm: "Bill Evans - Peace Piece",
        tags: ["里程碑", "那年今日"],
        photos: [],
        isThreeLine: 0,
        isStarred: 1,
        isLocked: 0,
        enc: null,
        wc: 104
      }
    ];

    for (const d of demoDiaries) {
      await d1
        .prepare(
          `INSERT OR IGNORE INTO diaries
           (id, diary_date, title, content, paper_style, mood_color, mood_label, weather, location, bgm,
            tags_json, photos_json, is_three_line, is_starred, is_locked, encrypted_json, word_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          d.id, d.date, d.title, d.content, d.paperStyle, d.moodColor, d.moodLabel,
          d.weather, d.location, d.bgm, JSON.stringify(d.tags), JSON.stringify(d.photos),
          d.isThreeLine, d.isStarred, d.isLocked, d.enc, d.wc, now, now
        )
        .run();
    }
  }
}

function resolveStaticPath(urlPathname) {
  let cleanPath = decodeURIComponent(urlPathname.split("?")[0]);
  if (cleanPath.endsWith("/")) cleanPath += "index.html";
  const resolved = path.resolve(ROOT_DIR, "." + cleanPath);
  if (!resolved.startsWith(ROOT_DIR)) return null;
  // Block direct static serving of sensitive worker files
  const rel = path.relative(ROOT_DIR, resolved).replace(/\\/g, "/");
  if (rel.startsWith("worker/") || rel.startsWith(".local-dev/") || rel.startsWith(".git/")) return null;
  if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
    const idx = path.join(resolved, "index.html");
    return fs.existsSync(idx) ? idx : null;
  }
  return fs.existsSync(resolved) ? resolved : null;
}

export async function startLocalServer(options = {}) {
  const port = Number(options.port ?? 8788);
  const host = options.host || "127.0.0.1";
  const dbPath = options.dbPath || path.join(ROOT_DIR, ".local-dev", "journal.sqlite");
  const d1 = createLocalD1(dbPath);

  const fileVars = loadDevVars();
  let username = options.username || process.env.JOURNAL_USERNAME || fileVars.JOURNAL_USERNAME || "layne";
  let salt = options.salt || process.env.JOURNAL_PASSWORD_SALT || fileVars.JOURNAL_PASSWORD_SALT;
  let hash = options.hash || process.env.JOURNAL_PASSWORD_HASH || fileVars.JOURNAL_PASSWORD_HASH;
  let sessionSecret = options.sessionSecret || process.env.SESSION_SECRET || fileVars.SESSION_SECRET;
  let demoPassword = options.password || null;

  if (!salt || !hash) {
    demoPassword = demoPassword || "OceanReflect2026!";
    salt = crypto.randomBytes(16).toString("hex");
    hash = await derivePasswordHash(demoPassword, salt, 100000);
  }
  if (!sessionSecret) {
    sessionSecret = crypto.randomBytes(32).toString("hex");
  }

  if (options.seedDemo) {
    await seedDemoData(d1);
  }

  const env = {
    DB: d1,
    JOURNAL_USERNAME: username,
    JOURNAL_PASSWORD_SALT: salt,
    JOURNAL_PASSWORD_HASH: hash,
    SESSION_SECRET: sessionSecret,
    PBKDF2_ITERATIONS: "100000",
    RUNTIME_MODE: "local-sqlite",
    GOOGLE_CLIENT_ID: options.googleClientId || process.env.GOOGLE_CLIENT_ID || fileVars.GOOGLE_CLIENT_ID || "",
    GOOGLE_CLIENT_SECRET: options.googleClientSecret || process.env.GOOGLE_CLIENT_SECRET || fileVars.GOOGLE_CLIENT_SECRET || "",
    WITHNANA_HIM_CODE: options.withnanaHimCode || process.env.WITHNANA_HIM_CODE || fileVars.WITHNANA_HIM_CODE || "",
    WITHNANA_HER_CODE: options.withnanaHerCode || process.env.WITHNANA_HER_CODE || fileVars.WITHNANA_HER_CODE || "",
    WITHNANA_HIM_PHONE: options.withnanaHimPhone || process.env.WITHNANA_HIM_PHONE || fileVars.WITHNANA_HIM_PHONE || "",
    WITHNANA_HER_PHONE: options.withnanaHerPhone || process.env.WITHNANA_HER_PHONE || fileVars.WITHNANA_HER_PHONE || "",
    EXPRESSION_INGEST_TOKEN: options.expressionIngestToken || process.env.EXPRESSION_INGEST_TOKEN || fileVars.EXPRESSION_INGEST_TOKEN || "",
    ...(typeof options.googleFetch === "function" ? { __GOOGLE_FETCH: options.googleFetch } : {}),
    ...(options.extraEnv && typeof options.extraEnv === "object" ? options.extraEnv : {})
  };

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url, `http://${req.headers.host || `${host}:${port}`}`);

      if (reqUrl.pathname.startsWith("/api/journal") || reqUrl.pathname.startsWith("/api/site")) {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const bodyBuffer = chunks.length ? Buffer.concat(chunks) : undefined;

        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) {
          if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
        }
        if (!headers.has("x-real-ip") && req.socket.remoteAddress) {
          headers.set("x-real-ip", req.socket.remoteAddress);
        }

        const webReq = new Request(reqUrl.toString(), {
          method: req.method,
          headers,
          body: ["GET", "HEAD"].includes(req.method.toUpperCase()) ? undefined : bodyBuffer
        });

        const webRes = await worker.fetch(webReq, env);
        const outHeaders = {};
        webRes.headers.forEach((value, key) => {
          outHeaders[key] = value;
        });
        // Preserve Set-Cookie cleanly
        const setCookie = webRes.headers.getSetCookie ? webRes.headers.getSetCookie() : null;
        if (setCookie && setCookie.length) outHeaders["set-cookie"] = setCookie;

        res.writeHead(webRes.status, outHeaders);
        const buf = Buffer.from(await webRes.arrayBuffer());
        res.end(buf);
        return;
      }

      const filePath = resolveStaticPath(reqUrl.pathname);
      if (!filePath) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not Found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      console.error("[local-dev-server]", err);
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "Local server error" }));
    }
  });

  await new Promise((resolve) => server.listen(port, host, resolve));
  const actualPort = server.address().port;

  return {
    server,
    d1,
    env,
    port: actualPort,
    baseUrl: `http://${host}:${actualPort}`,
    credentials: { username, demoPassword },
    async close() {
      await new Promise((resolve) => server.close(resolve));
      d1.close();
    }
  };
}

// Direct CLI launch
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const argv = process.argv.slice(2);
  let port = 8788;
  let seedDemo = false;
  let dbPath = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--port" && argv[i + 1]) port = Number(argv[++i]);
    else if (argv[i] === "--seed-demo") seedDemo = true;
    else if (argv[i] === "--db" && argv[i + 1]) dbPath = path.resolve(argv[++i]);
  }
  startLocalServer({ port, seedDemo, dbPath }).then((ctx) => {
    console.log(`\nLocal Journal Full-Stack Dev Server running at:`);
    console.log(`  Homepage: ${ctx.baseUrl}/`);
    console.log(`  Journal:  ${ctx.baseUrl}/journal/`);
    console.log(`  WithNana: ${ctx.baseUrl}/withnana/`);
    console.log(`  Stats:    ${ctx.baseUrl}/stats/`);
    console.log(`  Username: ${ctx.credentials.username}`);
    if (ctx.credentials.demoPassword) {
      console.log(`  Temp Dev Password: ${ctx.credentials.demoPassword} (no worker/.dev.vars found)`);
    } else {
      console.log(`  Password loaded securely from worker/.dev.vars`);
    }
    console.log("");
  });
}
