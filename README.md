# SORA 青空

冰蓝色的记忆。由 Astro 构建的个人静态档案，使用 Markdown / MDX 管理内容。

## 本地预览

需要 Node.js 22.12 或更新版本。

```sh
npm ci
npm run dev
```

打开终端显示的地址，默认是 http://localhost:4321/。使用 `npm run check` 检查类型，使用 `npm run build` 构建，用 `npm run preview` 预览构建结果。

## 添加记录

按栏目在 `src/content/posts`、`books`、`movies` 或 `moments` 下创建 Markdown 或 MDX 文件。文件名用于生成分享网址，发布后如需改名请先考虑原链接。

```md
---
title: 冬日散步
date: 2026-12-05
category: 日常
summary: 记一场傍晚的雪。
cover: images/posts/winter.webp
coverAlt: 落雪后的街道
tags: [冬日, 散步]
---

## 出门的时候

正文写在这里。
```

`author`、`location` 和 `rating`（0–10）可选。样例文章供预览。站内雪景来自提供的六张参考图片，保持原始尺寸转为 WebP。

## 添加图片

将站点使用的 WebP 放到 `public/images/` 对应栏目目录，画廊图片放 `public/images/gallery/` 并在 `src/data/gallery.json` 登记 `file`、`title`、`description`、`tags`、`width`、`height`。其中 `file` 以 `images/` 开头，尺寸填写实际像素。

文章封面的 frontmatter 同样填写 `images/…`。正文里的本地配图可在 MDX 中导入 `path`，使用 `<figure>`、`<img src={path('images/posts/winter.webp')} alt="落雪后的街道" />` 和 `<figcaption>`。示例见 `src/content/posts/blue-hour.mdx`。原图若放在 `public`，发布时也会公开。

## GitHub Pages

待确认发布后，在 GitHub 创建空的公开仓库。将代码提交到 `main` 并推送到该仓库。若当前工作区无可用的 Git 元数据，可以在本机空目录中复制项目文件再初始化 Git。提交前使用 `git status` 检查文件。

```sh
git init -b main
git add .gitignore .github astro.config.mjs package.json package-lock.json tsconfig.json README.md public src
git commit -m "Create SORA personal archive"
git remote add origin https://github.com/OWNER/REPO.git
git push -u origin main
```

在 GitHub 仓库的 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。首次启用后可在 **Actions → Deploy GitHub Pages → Run workflow** 手动运行，此后推送 `main` 自动触发构建和发布。工作流读取 GitHub 提供的仓库名称，项目仓库用 `/REPO/`，用户站点仓库 `OWNER.github.io` 使用根路径。

## GitHub 登录与站内编辑

公开网站继续由 GitHub Pages 托管。编辑入口只有在仓库的 Actions **Variables** 配置 `PUBLIC_AUTH_SERVICE` 后才会出现在页面上。认证和仓库写入由单独的 Cloudflare Worker 处理，网站不会要求输入 GitHub 访问令牌。

### 首次配置

1. 在 Cloudflare 控制台的 **Workers & Pages** 注册 `workers.dev` 子域。认证服务名称为 `sora-auth`。
2. 在 GitHub 的 **Settings → Developer settings → GitHub Apps** 创建仅供自己账号安装的 GitHub App。主页填写 `https://sora644.github.io/sora/`，Callback URL 填写 `https://sora-auth.<子域>.workers.dev/auth/callback`，关闭 Webhook，仓库权限只启用 **Contents: Read and write**。在账号 `sora644` 上安装 App，仓库范围只选 `sora`。保留用户访问令牌自动过期设置。
3. 在有 Cloudflare 部署权限的终端运行 `npx wrangler login`。用 `npx wrangler secret put GITHUB_CLIENT_ID`、`npx wrangler secret put GITHUB_CLIENT_SECRET` 和 `npx wrangler secret put SESSION_SECRET` 设置三项 Worker Secret。后者需至少 32 个字符，例如由 `openssl rand -hex 32` 生成。Client ID 和 Client Secret 来自 GitHub App。
4. 执行 `npx wrangler deploy --var SERVICE_ORIGIN:https://sora-auth.<子域>.workers.dev`，确认该地址的 `/health` 能访问。不要把 Secret 写入仓库。
5. 在仓库 **Settings → Secrets and variables → Actions → Variables** 新建 `PUBLIC_AUTH_SERVICE`，值为 Worker 的 HTTPS 地址，然后运行 **Deploy GitHub Pages**。

### 使用

在当前页面展开「新建记录」「编辑首页」或对应操作，点击「用 GitHub 登录」。只有账号 ID 与站点所有者匹配时，认证服务才会允许修改。登录会在当前浏览器标签中保留最多 30 分钟，切换栏目时可继续编辑。

图片先在浏览器中转为 WebP，再和文字一起写入 GitHub。删除会先显示确认对话框，从站点移除相应记录或图片条目。源图片文件可能被其他页面引用，删除图片条目时会保留文件与 Git 历史。
