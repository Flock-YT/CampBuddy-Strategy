# Camp Buddy Interactive Guide

静态互动攻略站（纯前端）：

- 路线筛选（单线 / 双分支）
- Day 跳转与关键分歧日快速入口
- 勾选进度本地保存（`localStorage`）
- Taiga Top / Bottom 分支切换
- 首次访问 18+ 合规确认

## 本地查看

方式 1：直接打开 `index.html`。

方式 2：起本地静态服务后访问（推荐）：

```bash
python3 -m http.server 8080
# 打开 http://localhost:8080
```

## 单文件打包（可直接分享）

生成单一 HTML（朋友只需用 Chrome 双击打开）：

```bash
node scripts/build-single-file.mjs
```

输出文件：

- `CampBuddy_Interactive_Guide_single.html`

## 数据文件

- `data/guides.json`：结构化攻略数据
- `data/guides.js`：前端直接加载的数据脚本（`window.CAMPBUDDY_GUIDES`）

## 重新生成数据

```bash
node scripts/extract-guides.mjs
```

默认从 `campbuddy_5_routes_cute_style_collection_bookmarked.pdf` 提取，并更新：

- `data/guides.json`
- `data/guides.js`
