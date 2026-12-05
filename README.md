# SORA 青空

冰蓝色的记忆。由 Astro 构建的个人静态档案，使用 Markdown / MDX 管理内容。

## 本地预览

需要 Node.js 22.12 或更新版本。

```sh
npm ci
npm run dev
```

打开终端显示的地址，默认是 http://localhost:4321/。使用 `npm run check` 检查类型，使用 `npm run build` 构建，用 `npm run preview` 预览构建结果。

## 在网站上写作

在时间、行迹、书页、银幕或随笔中展开「新建记录」，可直接在栏目内写正文和上传图片。收藏页可直接添加图片，首页和关于页有各自的编辑入口。首次使用时，在 GitHub 创建细粒度访问令牌，资源所有者选择 `sora644`，仓库范围仅选 `sora`，仓库权限设置为 **Contents → Read and write**。令牌只填写在写作页的登录框中，每次刷新后需要重新登录。

填写标题和正文，可添加分类、标签、摘要及图片。第一张图会用于封面，所有选图按顺序排在正文末尾。图片转为 WebP，长边最多 2400 像素。点击「发布文章」会将文章和图片一起提交到 `main`，GitHub Actions 部署完成后，新文章即可访问。栏目内支持新建文章，从详情页也可新建同栏目记录。修改已有文章可通过下方的 Markdown 文件进行。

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
