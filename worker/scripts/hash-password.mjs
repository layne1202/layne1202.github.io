#!/usr/bin/env node
/**
 * Generate cryptographically secure PBKDF2-SHA256 password hash, random salt,
 * and 256-bit HMAC session secret for Cloudflare Workers Secrets or local .dev.vars.
 *
 * Usage:
 *   node worker/scripts/hash-password.mjs --username layne --password "YourStrongPassword"
 *   node worker/scripts/hash-password.mjs --write-dev-vars --username layne --password "YourStrongPassword"
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { derivePasswordHash } from "../src/index.js";

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--username" && argv[i + 1]) args.username = argv[++i];
    else if (token === "--password" && argv[i + 1]) args.password = argv[++i];
    else if (token === "--write-dev-vars") args.writeDevVars = true;
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let username = args.username;
  let password = args.password;

  if (!username || !password) {
    const rl = readline.createInterface({ input, output });
    try {
      if (!username) username = (await rl.question("请输入你的专属登录用户名 (例如 layne): ")).trim();
      if (!password) password = (await rl.question("请输入强密码 (建议 >= 12 位含大小写/数字): ")).trim();
    } finally {
      rl.close();
    }
  }

  if (!username || password.length < 8) {
    console.error("错误：用户名不能为空，且密码长度至少 8 位（推荐 12 位以上）。");
    process.exit(1);
  }

  const saltHex = crypto.randomBytes(16).toString("hex");
  const sessionSecret = crypto.randomBytes(32).toString("hex");
  const hashHex = await derivePasswordHash(password, saltHex, 100000);

  if (args.writeDevVars) {
    const devVarsPath = path.resolve(process.cwd(), "worker", ".dev.vars");
    const content = [
      `JOURNAL_USERNAME=${username}`,
      `JOURNAL_PASSWORD_SALT=${saltHex}`,
      `JOURNAL_PASSWORD_HASH=${hashHex}`,
      `SESSION_SECRET=${sessionSecret}`,
      "PBKDF2_ITERATIONS=100000",
      "RUNTIME_MODE=local-sqlite",
      ""
    ].join("\n");
    fs.writeFileSync(devVarsPath, content, { encoding: "utf8", mode: 0o600 });
    console.log(`已安全写入本地开发凭据文件：${devVarsPath}（该文件已加入 .gitignore，不会被 Git 追踪）`);
    return;
  }

  console.log("\n=== Cloudflare Workers Secrets 配置值（请勿提交到 Git）===");
  console.log(`JOURNAL_USERNAME      = ${username}`);
  console.log(`JOURNAL_PASSWORD_SALT = ${saltHex}`);
  console.log(`JOURNAL_PASSWORD_HASH = ${hashHex}`);
  console.log(`SESSION_SECRET        = ${sessionSecret}`);
  console.log("\n部署时在 worker 目录依次执行：");
  console.log("  npx wrangler secret put JOURNAL_USERNAME");
  console.log("  npx wrangler secret put JOURNAL_PASSWORD_SALT");
  console.log("  npx wrangler secret put JOURNAL_PASSWORD_HASH");
  console.log("  npx wrangler secret put SESSION_SECRET");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
