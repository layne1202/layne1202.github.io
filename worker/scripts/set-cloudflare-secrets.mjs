#!/usr/bin/env node
/**
 * Interactive one-command script to securely configure your private
 * Cloudflare Workers Secrets locally without ever writing passwords or tokens
 * to disk or pasting them into chat history.
 *
 * Usage (from repository root):
 *   node worker/scripts/set-cloudflare-secrets.mjs
 */

import crypto from "node:crypto";
import path from "node:path";
import { spawnSync } from "node:child_process";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { derivePasswordHash } from "../src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_DIR = path.resolve(__dirname, "..");
const HEALTH_URL = "https://journal-api.zhenguowang.dpdns.org/api/journal/health";

function askLine(promptText) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(promptText, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function askHidden(promptText) {
  return new Promise((resolve) => {
    process.stdout.write(promptText);
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    let value = "";
    const finish = () => {
      if (stdin.isTTY) stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
      stdin.removeListener("data", onData);
      process.stdout.write("\n");
      resolve(value);
    };

    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n" || ch === "\u0004") {
          finish();
          return;
        } else if (ch === "\u0003") {
          if (stdin.isTTY) stdin.setRawMode(Boolean(wasRaw));
          process.stdout.write("\n已取消。\n");
          process.exit(130);
        } else if (ch === "\u007f" || ch === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write("\b \b");
          }
        } else if (ch >= " " || ch.charCodeAt(0) > 127) {
          value += ch;
          process.stdout.write("*");
        }
      }
    };
    stdin.on("data", onData);
  });
}

function runWrangler(args, { input, apiToken } = {}) {
  const isWin = process.platform === "win32";
  const env = { ...process.env };
  if (apiToken) env.CLOUDFLARE_API_TOKEN = apiToken;

  return spawnSync(
    isWin ? "cmd.exe" : "npx",
    isWin ? ["/c", "npx.cmd", "--yes", "wrangler", ...args] : ["--yes", "wrangler", ...args],
    {
      cwd: WORKER_DIR,
      env,
      input,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"]
    }
  );
}

function hasActiveWranglerAuth(apiToken) {
  const res = runWrangler(["whoami"], { apiToken });
  return res.status === 0 && !/not authenticated/i.test((res.stdout || "") + (res.stderr || ""));
}

function putSecret(name, value, apiToken) {
  const res = runWrangler(["secret", "put", name], { input: value, apiToken });
  if (res.status !== 0) {
    console.error(`\n写入 Secret [${name}] 失败：`);
    console.error(res.stderr || res.stdout);
    process.exit(1);
  }
}

async function waitForConfiguredHealth() {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const resp = await fetch(HEALTH_URL, { headers: { Origin: "https://zhenguowang.dpdns.org" } });
      if (resp.ok) {
        const json = await resp.json();
        if (json && json.ok && json.configured) {
          return { ok: true, json };
        }
        if (attempt === 4) return { ok: false, json };
      }
    } catch {
      // retry briefly for edge propagation
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  return { ok: false, json: null };
}

async function main() {
  console.log("\n=== 海洋书房 · Cloudflare Workers 私人账密安全写入 ===\n");
  console.log("提示：输入仅在本地内存完成 PBKDF2-SHA256 哈希计算，随后直接加密上传至 Cloudflare Secrets，绝不写入本地文件或 Git。\n");

  let apiToken = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
  if (!apiToken) {
    process.stdout.write("正在检测本地 Wrangler 认证状态……");
    if (hasActiveWranglerAuth("")) {
      console.log(" 已通过 OAuth 登录。\n");
    } else {
      console.log(" 未检测到会话。\n");
      const rawToken = await askHidden("0. 请粘贴你的 Cloudflare API Token（输入过程隐藏，仅本次内存使用）：");
      apiToken = rawToken.trim().replace(/^['"]|['"]$/g, "");
      if (!apiToken || apiToken.length < 16) {
        console.error("错误：Cloudflare API Token 格式无效。");
        process.exit(1);
      }
      if (!hasActiveWranglerAuth(apiToken)) {
        console.error("错误：该 Cloudflare API Token 验证失败或权限不足，请检查后重试。");
        process.exit(1);
      }
      console.log("✓ Cloudflare API Token 验证通过。\n");
    }
  }

  const username = await askLine("1. 请输入专属登录用户名（如 layne）：");
  if (!username || username.length < 2) {
    console.error("错误：用户名至少 2 个字符。");
    process.exit(1);
  }

  const password = await askHidden("2. 请输入强密码（建议 >= 12 位，输入过程隐藏显示）：");
  if (!password || password.length < 8) {
    console.error("错误：密码至少 8 位（推荐 12 位以上含大小写与数字）。");
    process.exit(1);
  }

  const confirm = await askHidden("3. 请再次输入密码确认：");
  if (password !== confirm) {
    console.error("错误：两次输入的密码不一致，请重新运行。");
    process.exit(1);
  }

  console.log("\n正在本地生成 100,000 次 PBKDF2-SHA256 密码哈希与 256-bit 会话密钥……");
  const saltHex = crypto.randomBytes(16).toString("hex");
  const hashHex = await derivePasswordHash(password, saltHex, 100000);
  const sessionSecret = crypto.randomBytes(32).toString("hex");

  console.log("正在写入 Cloudflare Workers Secrets（共 4 项）……");
  putSecret("JOURNAL_USERNAME", username, apiToken);
  console.log("  ✓ JOURNAL_USERNAME");
  putSecret("JOURNAL_PASSWORD_SALT", saltHex, apiToken);
  console.log("  ✓ JOURNAL_PASSWORD_SALT");
  putSecret("JOURNAL_PASSWORD_HASH", hashHex, apiToken);
  console.log("  ✓ JOURNAL_PASSWORD_HASH");
  putSecret("SESSION_SECRET", sessionSecret, apiToken);
  console.log("  ✓ SESSION_SECRET");

  console.log(`\n正在验证线上健康状态 ${HEALTH_URL} ……`);
  const verify = await waitForConfiguredHealth();
  if (verify.ok) {
    console.log("✓ 线上验证通过（configured: true）！");
    console.log("✓ 现在可直接访问 https://zhenguowang.dpdns.org/journal/ 登录使用了！\n");
  } else {
    console.log("✓ 4 项 Secrets 已成功写入 Cloudflare（边缘节点刷新通常需 5–15 秒，稍后访问 https://zhenguowang.dpdns.org/journal/ 即可登录）。\n");
  }

  console.log("安全提醒：完成后请立即前往 https://dash.cloudflare.com/profile/api-tokens 撤销/删除临时 API Token。\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
