# HF Helper

Hugging Face 镜像下载助手浏览器插件：在 [huggingface.co](https://huggingface.co) 上悬浮文件即可弹出下载按钮，通过可配置的国内镜像（默认 `https://hf-mirror.com/`）下载到指定目录，并在下载前判断模型是否适配当前电脑。

技术栈：WXT + pnpm + TypeScript + Vue 3

## 截图

<div align="center">
  <img src="docs/ScreenShot_2026-12-21_175225_034.png" width="720" alt="悬浮下载按钮" />
  <p><em>图 1：在 Hugging Face 文件页悬浮文件，光标旁出现「快速下载 / 下载」悬浮按钮</em></p>
</div>

<div align="center">
  <img src="docs/ScreenShot_2026-12-21_175247_649.png" width="340" alt="下载弹窗" />
  <p><em>图 2：下载弹窗 —— 标题栏显示仓库名，含硬件适配判断、目标目录、下载方式与命令预览</em></p>
</div>

<div align="center">
  <img src="docs/ScreenShot_2026-12-21_175311_430.png" width="640" alt="悬浮按钮特写" />
  <p><em>图 3：悬浮按钮特写 —— 左侧「快速下载」直接使用默认设置，右侧「下载」打开弹窗</em></p>
</div>

## 功能

- **悬浮下载按钮**：鼠标悬浮 HF 文件（`/blob/` 链接）时，光标旁出现两个按钮
  - **快速下载**：不弹窗，直接按默认设置一键下载 / 复制命令
  - **下载**：打开下载弹窗，进行详细配置
- **下载弹窗**
  - 标题栏显示仓库名，文件名可改（仅主文件名，扩展名锁定）
  - 硬件适配判断：采集 CPU / 内存 / GPU 型号，识别模型参数量与量化，给出 ✅ / ⚠️ / ❌ 结论
  - 目标目录、下载方式可配置，下载 URL 与命令实时预览
- **三种下载方式**
  - **浏览器下载**：走浏览器原生下载（大文件受浏览器稳定性限制）
  - **HF 命令**：生成 `HF_ENDPOINT=<镜像> hf download …` 并复制到剪贴板
  - **复制命令**：生成 `aria2c` / `wget` / `huggingface-cli` 命令并复制到剪贴板
- **快捷面板（popup）**：工具栏图标弹出面板，可查看硬件检测结果、就地编辑镜像 / 目录 / 下载方式并填写显存
- **设置页**：完整配置（镜像列表、目标目录、下载方式、命令工具、上下文长度、手动显存 / 内存），经 `storage.sync` 持久化

## 开发

```bash
pnpm install      # 安装依赖（会自动 wxt prepare）
pnpm dev          # 开发模式（Chrome），热更新
pnpm dev:firefox  # Firefox 开发模式
pnpm build        # 构建到 .output/chrome-mv3
pnpm zip          # 打包 zip 产物
pnpm icons        # 重新生成扩展图标
```

## 在浏览器中加载

### 使用已构建产物

- **解压版**：`dist/chrome-mv3` —— 在 `chrome://extensions` 开启「开发者模式」后，点「加载已解压的扩展程序」选择该目录
- **打包版**：`dist/hf-helper-0.1.0-chrome.zip` —— 下载后解压再加载，或用于分发

### 自行构建

```bash
pnpm install
pnpm build        # 产出 .output/chrome-mv3
pnpm zip          # 产出 .output/hf-helper-0.1.0-chrome.zip
```

打开 `chrome://extensions`，开启「开发者模式」，加载对应目录；再打开任意 Hugging Face 模型页的「Files」标签，悬浮文件即可看到按钮。

## 目录结构

```
entrypoints/
  background.ts        # 后台：原生下载、仓库 tags 拉取
  content/index.ts     # 内容脚本：注入 HF 页面，挂载 Shadow DOM UI
  popup/               # 工具栏快捷面板（硬件 + 配置摘要）
  options/             # 设置页（Vue）
components/content/    # 内容脚本 UI（悬浮按钮 + 下载弹窗）
shared/
  url.ts               # HF URL 解析与镜像直链构造
  commands.ts          # CLI 命令生成（hf / aria2c / wget / huggingface-cli）
  settings.ts          # 配置模型与持久化
  hardware.ts          # 硬件信息采集（浏览器 API）
  estimate.ts          # 模型资源需求估算与适配判断
scripts/gen-icons.mjs  # 图标生成脚本（无依赖）
docs/                  # 需求文档与截图
```

## 说明

- 浏览器扩展无法静默写入任意本地目录，因此「下载到指定目录」主要通过复制 CLI 命令实现；浏览器原生下载会走浏览器下载目录或弹出「另存为」。
- 浏览器拿不到显存，精确的 GPU 判断需在设置页手动填写显存；未填写时按 CPU 推理估算。
- 资源估算为粗略参考值（按参数量、量化、上下文长度估算），实际需求因框架与上下文而异。
