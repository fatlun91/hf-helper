<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { browser } from 'wxt/browser';
import { buildCommand } from '@/shared/commands';
import {
  detectRequirement,
  judgeFit,
  type FitResult,
  type ResolvedHardware,
} from '@/shared/estimate';
import { detectHardware, type DetectedHardware } from '@/shared/hardware';
import {
  loadSettings,
  settingsItem,
  type CommandTool,
  type DownloadMethod,
  type Settings,
} from '@/shared/settings';
import { buildDownloadUrl, fileNameOf, parseHfFileUrl, type HfFile } from '@/shared/url';

const fabEl = ref<HTMLElement | null>(null);
const quickLabel = ref('快速下载');
let quickTimer: ReturnType<typeof setTimeout> | undefined;
const dialogOpen = ref(false);
const file = ref<HfFile | null>(null);
const copied = ref(false);
const error = ref('');
const saveAsDefault = ref(false);

const button = reactive({ visible: false, top: 0, left: 0 });
const mirror = ref('https://hf-mirror.com/');
const targetDir = ref('');
const method = ref<DownloadMethod>('command');
const commandTool = ref<CommandTool>('aria2c');

const hardware = ref<DetectedHardware | null>(null);
const fit = ref<FitResult | null>(null);

const fileNameBase = ref('');
const fileExt = ref('');
const finalName = computed(() => {
  const base = fileNameBase.value.trim();
  if (base) return base + fileExt.value;
  return file.value ? fileNameOf(file.value) : '';
});
const downloadUrl = computed(() =>
  file.value ? buildDownloadUrl(file.value, mirror.value) : '',
);
const effectiveTool = computed<CommandTool | 'hf'>(() =>
  method.value === 'hf' ? 'hf' : commandTool.value,
);
const command = computed(() =>
  file.value
    ? buildCommand(
        effectiveTool.value,
        file.value,
        mirror.value,
        targetDir.value,
        finalName.value,
      )
    : '',
);

let hideTimer: ReturnType<typeof setTimeout> | undefined;

function cancelHide() {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = undefined;
}

function scheduleHide() {
  cancelHide();
  hideTimer = setTimeout(() => {
    button.visible = false;
  }, 260);
}

function showFor(f: HfFile, x: number, y: number) {
  file.value = f;
  const width = 200;
  const height = 34;
  let left = x + 14;
  let top = y - height / 2;
  left = Math.min(left, window.innerWidth - width - 8);
  top = Math.min(Math.max(top, 8), window.innerHeight - height - 8);
  button.left = left;
  button.top = top;
  button.visible = true;
  cancelHide();
}

function onMouseOver(e: MouseEvent) {
  if (dialogOpen.value) return;

  const target = e.target;
  if (target instanceof Element) {
    const anchor = target.closest('a[href]');
    if (anchor instanceof HTMLAnchorElement) {
      const href = anchor.getAttribute('href') ?? '';
      if (href.includes('/blob/')) {
        const f = parseHfFileUrl(href);
        if (f) {
          showFor(f, e.clientX, e.clientY);
          return;
        }
      }
    }
  }

  if (fabEl.value && e.composedPath().includes(fabEl.value)) {
    cancelHide();
    return;
  }

  scheduleHide();
}

function resolveHardware(detected: DetectedHardware, s: Settings): ResolvedHardware {
  return {
    cpuCores: detected.cpuCores,
    gpuName: detected.gpuName,
    vramGb: s.manualVramGb ?? detected.vramGb,
    ramGb: s.manualRamGb ?? detected.ramGb,
  };
}

function computeFit(f: HfFile, s: Settings, tags: string[]): FitResult {
  const detected = hardware.value;
  if (!detected) {
    return {
      verdict: 'unknown',
      title: '无法判断',
      detail: '未能采集硬件信息',
      requirement: {
        paramsB: null,
        quant: 'unknown',
        quantLabel: null,
        weightGb: null,
        vramGb: null,
        ramGb: null,
        source: 'none',
        note: null,
      },
      hardware: resolveHardware(
        { cpuCores: null, ramGb: null, gpuName: null, vramGb: null },
        s,
      ),
    };
  }
  const requirement = detectRequirement({ file: f, tags, contextLength: s.contextLength });
  return judgeFit(requirement, resolveHardware(detected, s));
}

async function openDialog() {
  if (!file.value) return;
  const s = await loadSettings();
  mirror.value = s.activeMirror || 'https://hf-mirror.com/';
  targetDir.value = s.targetDir || '';
  method.value = s.downloadMethod || 'command';
  commandTool.value = s.commandTool || 'aria2c';
  const full = fileNameOf(file.value);
  const dot = full.lastIndexOf('.');
  fileNameBase.value = dot > 0 ? full.slice(0, dot) : full;
  fileExt.value = dot > 0 ? full.slice(dot) : '';
  saveAsDefault.value = false;
  copied.value = false;
  error.value = '';
  button.visible = false;

  hardware.value = detectHardware();
  fit.value = computeFit(file.value, s, []);
  dialogOpen.value = true;

  void fetchTagsAndRecompute(file.value, s);
}

async function fetchTagsAndRecompute(f: HfFile, s: Settings) {
  try {
    const resp = (await browser.runtime.sendMessage({
      type: 'hf-helper:repo-info',
      repo: f.repo,
    })) as { tags?: string[] };
    if (dialogOpen.value && file.value?.repo === f.repo) {
      fit.value = computeFit(f, s, resp?.tags ?? []);
    }
  } catch {
    // 保持基于文件名的估算结果
  }
}

function closeDialog() {
  dialogOpen.value = false;
  error.value = '';
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    document.execCommand('copy');
    textarea.remove();
  }
}

async function confirm() {
  if (!file.value) return;
  error.value = '';

  if (saveAsDefault.value) {
    const current = await loadSettings();
    await settingsItem.setValue({
      ...current,
      activeMirror: mirror.value,
      targetDir: targetDir.value,
      downloadMethod: method.value,
      commandTool: commandTool.value,
    });
  }

  if (method.value === 'native') {
    try {
      const resp = (await browser.runtime.sendMessage({
        type: 'hf-helper:native-download',
        url: downloadUrl.value,
        filename: finalName.value,
      })) as { ok?: boolean; error?: string };
      if (resp?.ok) closeDialog();
      else error.value = resp?.error || '下载失败';
    } catch (e) {
      error.value = String(e);
    }
  } else {
    await copyText(command.value);
    copied.value = true;
  }
}

function flashQuick(text: string) {
  quickLabel.value = text;
  if (quickTimer) clearTimeout(quickTimer);
  quickTimer = setTimeout(() => (quickLabel.value = '快速下载'), 1600);
}

async function quickDownload() {
  if (!file.value) return;
  const f = file.value;
  const s = await loadSettings();
  const m = s.activeMirror || 'https://hf-mirror.com/';
  const name = fileNameOf(f);
  try {
    if (s.downloadMethod === 'native') {
      const url = buildDownloadUrl(f, m);
      const resp = (await browser.runtime.sendMessage({
        type: 'hf-helper:native-download',
        url,
        filename: name,
      })) as { ok?: boolean; error?: string };
      flashQuick(resp?.ok ? '已开始 ✓' : '失败');
    } else {
      const tool = s.downloadMethod === 'hf' ? 'hf' : s.commandTool || 'aria2c';
      await copyText(buildCommand(tool, f, m, s.targetDir || '', name));
      flashQuick('已复制 ✓');
    }
  } catch {
    flashQuick('失败');
  }
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && dialogOpen.value) {
    e.stopPropagation();
    closeDialog();
  }
}

onMounted(() => {
  document.addEventListener('mouseover', onMouseOver, true);
  document.addEventListener('keydown', onKeydown, true);
});

onBeforeUnmount(() => {
  cancelHide();
  document.removeEventListener('mouseover', onMouseOver, true);
  document.removeEventListener('keydown', onKeydown, true);
});
</script>

<template>
  <div class="root">
    <div
      v-show="button.visible && !dialogOpen"
      ref="fabEl"
      class="fab-wrap"
      :style="{ top: button.top + 'px', left: button.left + 'px' }"
      @mouseenter="cancelHide"
      @mouseleave="scheduleHide"
    >
      <button type="button" class="fab fab--quick" @click.stop="quickDownload">
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <path fill="currentColor" d="M13 2 3 14h7l-1 8 10-12h-7l1-8z" />
        </svg>
        <span>{{ quickLabel }}</span>
      </button>
      <button type="button" class="fab" @click.stop="openDialog">
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 3a1 1 0 0 1 1 1v8.586l3.293-3.293a1 1 0 1 1 1.414 1.414l-5 5a1 1 0 0 1-1.414 0l-5-5a1 1 0 1 1 1.414-1.414L11 12.586V4a1 1 0 0 1 1-1Z"
          />
          <path
            fill="currentColor"
            d="M5 17a1 1 0 0 1 1 1v1h12v-1a1 1 0 1 1 2 0v1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1a1 1 0 0 1 1-1Z"
          />
        </svg>
        <span>下载</span>
      </button>
    </div>

    <div v-if="dialogOpen" class="overlay" @click.self="closeDialog">
      <div class="dialog" role="dialog" aria-modal="true">
        <header class="head">
          <h1 class="title">{{ file?.repo }}</h1>
          <button type="button" class="close" aria-label="关闭" @click.stop="closeDialog">
            ×
          </button>
        </header>

        <div class="body">
          <div class="field">
            <label class="label">文件名</label>
            <div class="name-editor">
              <input v-model="fileNameBase" type="text" class="name-input mono" spellcheck="false" />
              <span class="ext mono">{{ fileExt }}</span>
            </div>
          </div>

          <div v-if="fit" class="fit" :class="`fit--${fit.verdict}`">
            <div class="fit__head">{{ fit.title }}</div>
            <div class="fit__detail">{{ fit.detail }}</div>
            <div class="fit__meta">
              <span>
                当前：CPU {{ fit.hardware.cpuCores ?? '?' }} 核 · 内存
                {{ fit.hardware.ramGb ?? '?' }}GB · GPU {{ fit.hardware.gpuName ?? '未知' }} ·
                显存 {{ fit.hardware.vramGb ?? '未知' }}GB
              </span>
              <span v-if="fit.requirement.weightGb != null">
                模型：{{ fit.requirement.paramsB ? fit.requirement.paramsB + 'B ' : ''
                }}{{ fit.requirement.quantLabel ?? '' }} ≈ {{ fit.requirement.weightGb }}GB ·
                需显存 {{ fit.requirement.vramGb }}GB · 需内存 {{ fit.requirement.ramGb }}GB
              </span>
            </div>
          </div>

          <div class="field">
            <label class="label">目标目录</label>
            <input
              v-model="targetDir"
              type="text"
              class="input"
              placeholder="如 ~/models/checkpoints"
              spellcheck="false"
            />
          </div>

          <div class="field">
            <label class="label">下载方式</label>
            <div class="seg">
              <label class="seg-item">
                <input v-model="method" type="radio" value="native" />
                <span>浏览器下载</span>
              </label>
              <label class="seg-item">
                <input v-model="method" type="radio" value="hf" />
                <span>HF 命令</span>
              </label>
              <label class="seg-item">
                <input v-model="method" type="radio" value="command" />
                <span>复制命令</span>
              </label>
            </div>
          </div>

          <div v-if="method === 'command'" class="field">
            <label class="label">命令工具</label>
            <select v-model="commandTool" class="input">
              <option value="aria2c">aria2c</option>
              <option value="huggingface-cli">huggingface-cli</option>
              <option value="wget">wget</option>
            </select>
          </div>

          <div class="field">
            <label class="label">下载地址</label>
            <div class="value mono break">{{ downloadUrl }}</div>
          </div>

          <div v-if="method !== 'native'" class="field">
            <label class="label">命令预览</label>
            <pre class="cmd mono">{{ command }}</pre>
          </div>

          <p v-if="error" class="error">{{ error }}</p>

          <label class="save">
            <input v-model="saveAsDefault" type="checkbox" />
            <span>保存为默认配置</span>
          </label>
        </div>

        <footer class="foot">
          <button type="button" class="btn ghost" @click.stop="closeDialog">取消</button>
          <button type="button" class="btn primary" @click.stop="confirm">
            {{ method === 'native' ? '下载' : copied ? '已复制 ✓' : '复制命令' }}
          </button>
        </footer>
      </div>
    </div>
  </div>
</template>

<style scoped>
.root {
  font-family:
    -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei',
    sans-serif;
  font-size: 13px;
  line-height: 1.5;
  color: #e6e8ec;
}

.fab-wrap {
  position: fixed;
  z-index: 2147483000;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.fab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 999px;
  background: #ff9d00;
  color: #1b1200;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
  transition:
    transform 0.12s ease,
    box-shadow 0.12s ease;
  white-space: nowrap;
}
.fab:hover {
  transform: translateY(-1px);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.42);
}
.fab--quick {
  background: #0f1217;
  color: #ffb53d;
  border-color: rgba(255, 157, 0, 0.5);
}
.fab--quick:hover {
  background: rgba(255, 157, 0, 0.12);
}

.overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483001;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(10, 12, 16, 0.55);
}

.dialog {
  width: 440px;
  max-width: 100%;
  max-height: 90vh;
  overflow: auto;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 14px;
  background: #161a21;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.title {
  margin: 0;
  flex: 1;
  min-width: 0;
  margin-right: 12px;
  font-size: 15px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.close {
  border: 0;
  background: transparent;
  color: #9aa1ab;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
}
.close:hover {
  color: #fff;
}

.body {
  padding: 16px 18px;
}
.field {
  margin-bottom: 14px;
}
.label {
  display: block;
  margin-bottom: 5px;
  color: #9aa1ab;
  font-size: 12px;
}
.value {
  color: #e6e8ec;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}
.break {
  word-break: break-all;
}
.input {
  width: 100%;
  box-sizing: border-box;
  padding: 7px 10px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 8px;
  background: #0f1217;
  color: #e6e8ec;
  font-size: 13px;
  outline: none;
}
.input:focus {
  border-color: #ff9d00;
}
.name-editor {
  display: flex;
  align-items: center;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 8px;
  background: #0f1217;
}
.name-editor:focus-within {
  border-color: #ff9d00;
}
.name-input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  padding: 7px 10px;
  color: #e6e8ec;
  font-size: 13px;
  outline: none;
}
.ext {
  padding: 7px 10px;
  color: #9aa1ab;
  white-space: nowrap;
  user-select: none;
}

.seg {
  display: flex;
  gap: 8px;
}
.seg-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 8px;
  cursor: pointer;
}
.seg-item:has(input:checked) {
  border-color: #ff9d00;
  background: rgba(255, 157, 0, 0.12);
}
.seg-item input {
  margin: 0;
}

.cmd {
  margin: 0;
  padding: 10px;
  border-radius: 8px;
  background: #0f1217;
  color: #9ece6a;
  white-space: pre-wrap;
  word-break: break-all;
}

.error {
  margin: 0 0 10px;
  color: #ff6b6b;
}

.save {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #9aa1ab;
  cursor: pointer;
}
.save input {
  margin: 0;
}

.fit {
  margin-bottom: 14px;
  padding: 11px 13px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px;
  background: #0f1217;
}
.fit__head {
  font-weight: 600;
  margin-bottom: 3px;
}
.fit__detail {
  color: #c6cbd2;
  font-size: 12px;
  margin-bottom: 6px;
}
.fit__meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: #9aa1ab;
  font-size: 11px;
}
.fit--ok {
  border-color: rgba(86, 201, 122, 0.5);
  background: rgba(86, 201, 122, 0.1);
}
.fit--ok .fit__head {
  color: #7ed99a;
}
.fit--tight {
  border-color: rgba(255, 157, 0, 0.5);
  background: rgba(255, 157, 0, 0.1);
}
.fit--tight .fit__head {
  color: #ffb53d;
}
.fit--insufficient {
  border-color: rgba(255, 107, 107, 0.5);
  background: rgba(255, 107, 107, 0.1);
}
.fit--insufficient .fit__head {
  color: #ff8a8a;
}
.fit--unknown .fit__head {
  color: #9aa1ab;
}

.foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 18px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}
.btn {
  padding: 8px 18px;
  border-radius: 8px;
  border: 1px solid transparent;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
.ghost {
  border-color: rgba(255, 255, 255, 0.14);
  background: transparent;
  color: #c6cbd2;
}
.ghost:hover {
  background: rgba(255, 255, 255, 0.06);
}
.primary {
  background: #ff9d00;
  color: #1b1200;
  font-weight: 600;
}
.primary:hover {
  background: #ffab22;
}
</style>
