# 反思手札（`/journal/`）—— 本地运行与 Cloudflare Workers + D1 部署指南

本指南帮助你以 **零服务器成本、同域名加密、零密钥泄露** 的方式，将私人每日反思子页面正式上线到 `https://zhenguowang.dpdns.org/journal/`。

---

## 一、 本地一键体验与测试（零外部依赖）

本项目在 Node.js 24+ 环境下自带与 Cloudflare D1 100% 同协议的本地全栈仿真服务器：

```powershell
# 1. 运行自动化安全与接口测试（覆盖登录鉴权、5次防爆破锁定、CSRF、CRUD、导出导入）
node --test "worker/test/api.test.mjs"

# 2. 启动带示例数据的本地预览服务器（自动创建 gitignored 的 .local-dev/journal.sqlite）
node "worker/dev-server.mjs" --port 8788 --seed-demo
```

打开浏览器访问 `http://127.0.0.1:8788/journal/`，默认本地预览账号为 `layne`，临时密码会在终端输出（若存在 `worker/.dev.vars` 则自动读取你的自定义凭据）。

---

## 二、 5 分钟部署到 Cloudflare Workers + D1（正式上线）

你的域名 `zhenguowang.dpdns.org` 已托管在 Cloudflare，直接复用同一账号即可：

### 步骤 1：登录 Cloudflare Wrangler CLI
在项目根目录（PowerShell）执行：
```powershell
npx.cmd wrangler login
```
浏览器会弹出 Cloudflare 授权页，点击允许即可。

### 步骤 2：创建私有 D1 数据库并建表
```powershell
cd worker
npx.cmd wrangler d1 create zhenguo-journal-db
```
命令会输出一段 `database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"`。

1. 将 `worker/wrangler.toml.example` 复制一份为 `worker/wrangler.toml`（**已加入 `.gitignore`，不会提交到公开 GitHub 仓库**）。
2. 把其中的 `YOUR_D1_DATABASE_ID` 替换为你刚创建的真实 `database_id`。
3. 执行初始化表结构：
```powershell
npx.cmd wrangler d1 execute zhenguo-journal-db --remote --file=./schema.sql
```

### 步骤 3：本地生成强密码哈希与会话密钥
回到项目根目录执行密码生成脚本（全程在本地运行，不联网）：
```powershell
cd ..
node "worker/scripts/hash-password.mjs"
```
按提示输入你专属的**用户名**与**强密码（建议 ≥ 12 位）**，终端将生成以下 4 项配置值：
- `JOURNAL_USERNAME`
- `JOURNAL_PASSWORD_SALT`
- `JOURNAL_PASSWORD_HASH`（10 万次 PBKDF2-SHA256 派生）
- `SESSION_SECRET`（256-bit 随机签名密钥）

### 步骤 4：写入 Cloudflare Workers Secrets 并发布后端
```powershell
cd worker
npx.cmd wrangler secret put JOURNAL_USERNAME
npx.cmd wrangler secret put JOURNAL_PASSWORD_SALT
npx.cmd wrangler secret put JOURNAL_PASSWORD_HASH
npx.cmd wrangler secret put SESSION_SECRET

npx.cmd wrangler deploy
```
部署完成后，Cloudflare 会自动接管同域路由 `https://zhenguowang.dpdns.org/api/journal/*`。

### 步骤 5：推送前端静态代码到 GitHub Pages
确认仓库干净且无任何私密文件被追踪：
```powershell
cd ..
git status
```
确认列表中**不包含** `worker/.dev.vars`、`worker/wrangler.toml` 或任何 `.sqlite` 文件后，即可提交并推送：
```powershell
git add -A
git commit -m "feat: add private Grid Diary reflection sub-page and Cloudflare D1 worker"
git push origin main
```
等待 GitHub Pages 构建完成（约 1 分钟），即可通过 `https://zhenguowang.dpdns.org/journal/`（或主页页脚低调的 `✦ Journal` 入口）安全登录使用。

---

## 三、 手机端顺手使用建议

1. **添加到主屏幕（PWA 模式）**：
   - **iPhone Safari**：打开 `https://zhenguowang.dpdns.org/journal/` → 点击底部「分享」→「添加到主屏幕」，即可像原生 App 一样全屏打开、单手速记。
   - **Android Chrome**：打开页面 → 右上角菜单 →「添加到主屏幕 / 安装应用」。
2. **每日温柔提醒**：登录后点击「◔ 温柔提醒与备份」→ 设置你习惯复盘的时间（默认 `22:00`），点击「下载每日日历提醒 (.ics)」导入手机日历，每天睡前就会收到轻柔提醒。
3. **离线数据备份**：同一弹窗内可随时一键导出全部历史记录为 **Markdown 归档** 或 **JSON 完整备份**。
