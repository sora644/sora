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

## 公开编辑与站主管理

公开网站继续由 GitHub Pages 托管。编辑入口只有在仓库的 Actions **Variables** 配置 `PUBLIC_AUTH_SERVICE` 后才会出现在页面上。Cloudflare Worker 负责公开投稿和仓库写入。访客无需登录即可添加和修改记录或收藏，站主使用 GitHub 登录后才能删除，以及编辑首页和关于页。

### 首次配置

1. 在 Cloudflare 控制台的 **Workers & Pages** 注册 `workers.dev` 子域。认证服务名称为 `sora-auth`。
2. 在 GitHub 的 **Settings → Developer settings → GitHub Apps** 创建仅供自己账号安装的 GitHub App。主页填写 `https://sora644.github.io/sora/`，Callback URL 填写 `https://sora-auth.<子域>.workers.dev/auth/callback`，关闭 Webhook，仓库权限只启用 **Contents: Read and write**。在账号 `sora644` 上安装 App，仓库范围只选 `sora`。保留用户访问令牌自动过期设置。记录 GitHub App 的 **App ID**，从安装设置的网址取得 **Installation ID**，并在 App 的 **Private keys** 里生成供 Worker 使用的私钥。
3. 在有 Cloudflare 部署权限的终端运行 `npx wrangler login`。用 `npx wrangler secret put GITHUB_CLIENT_ID`、`npx wrangler secret put GITHUB_CLIENT_SECRET` 和 `npx wrangler secret put SESSION_SECRET` 设置登录所需的三个 Worker Secret。SESSION_SECRET 需至少 32 个字符，例如由 `openssl rand -hex 32` 生成。Client ID 和 Client Secret 来自 GitHub App。公开编辑还需要设置 `GITHUB_APP_ID`、`GITHUB_INSTALLATION_ID`、`GITHUB_APP_PRIVATE_KEY`。将下载的 PEM 文件输入 `npx wrangler secret put GITHUB_APP_PRIVATE_KEY < 你的私钥.pem`，其余两个 ID 可通过同样的 Wrangler 命令交互输入。
4. 执行 `npx wrangler deploy --var SERVICE_ORIGIN:https://sora-auth.<子域>.workers.dev`，确认该地址的 `/health` 能访问。不要把 Secret 写入仓库。
5. 在仓库 **Settings → Secrets and variables → Actions → Variables** 新建 `PUBLIC_AUTH_SERVICE`，值为 Worker 的 HTTPS 地址，然后运行 **Deploy GitHub Pages**。

### 使用

访客可在对应栏目直接展开「新建记录」或在详情页点击「修改这条记录」，收藏页每张图也有「修改图片」。发布后会自动构建，修改记录保存在 Git 历史中。如果内容被他人抢先更新，重新打开编辑表单后再提交。站主点击「用 GitHub 登录」后，可以删除或维护首页和关于页。登录会在当前浏览器标签中保留最多 30 分钟。

图片先在浏览器中转为 WebP，再和文字一起写入 GitHub。删除会先显示确认对话框，从站点移除相应记录或图片条目。源图片文件可能被其他页面引用，删除图片条目时会保留文件与 Git 历史。

## 公开编辑版

GitHub Pages 的 `/sora/public/` 提供青空公开编辑版。这个入口与原站的 GitHub Pages 路由并存。页面加载时从 [公开编辑服务](https://sora-qingkong-archive.dapperfox64.chatgpt.site) 读取最新内容，匿名新增、修改及图片上传共用同一份数据。站主管理链接会打开原服务进行登录与删除操作。

副本中的已备份图片和详情页由 GitHub Pages 直接提供，编辑服务暂不可用时也可浏览。运行 `python3 scripts/snapshot-public.py` 更新已发布内容的阅读备份，然后提交变更。
