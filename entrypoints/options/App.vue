<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  settingsItem,
  type Settings,
} from '@/shared/settings';

const form = reactive<Settings>({ ...DEFAULT_SETTINGS });
const mirrorsText = ref(DEFAULT_SETTINGS.mirrors.join('\n'));
const contextInput = ref(String(DEFAULT_SETTINGS.contextLength));
const vramInput = ref('');
const ramInput = ref('');
const saved = ref(false);

const mirrorOptions = computed(() =>
  mirrorsText.value
    .split('\n')
    .map((m) => m.trim())
    .filter(Boolean),
);

async function load() {
  const s = await loadSettings();
  Object.assign(form, s);
  mirrorsText.value = s.mirrors.join('\n');
  contextInput.value = String(s.contextLength);
  vramInput.value = s.manualVramGb?.toString() ?? '';
  ramInput.value = s.manualRamGb?.toString() ?? '';
}

async function save() {
  const mirrors = mirrorOptions.value.length
    ? mirrorOptions.value
    : ['https://hf-mirror.com/'];
  if (!mirrors.includes(form.activeMirror)) form.activeMirror = mirrors[0];

  const contextLength = Number(contextInput.value);
  await settingsItem.setValue({
    ...form,
    mirrors,
    contextLength: Number.isFinite(contextLength) && contextLength > 0 ? contextLength : 4096,
    manualVramGb: parseGb(vramInput.value),
    manualRamGb: parseGb(ramInput.value),
  });
  flashSaved();
}

async function reset() {
  Object.assign(form, DEFAULT_SETTINGS);
  mirrorsText.value = DEFAULT_SETTINGS.mirrors.join('\n');
  contextInput.value = String(DEFAULT_SETTINGS.contextLength);
  vramInput.value = '';
  ramInput.value = '';
  await settingsItem.setValue({ ...DEFAULT_SETTINGS });
  flashSaved();
}

function parseGb(value: string | number): number | null {
  const v = Number(String(value).trim());
  return Number.isFinite(v) && v > 0 ? v : null;
}

function flashSaved() {
  saved.value = true;
  window.setTimeout(() => (saved.value = false), 1500);
}

onMounted(load);
</script>

<template>
  <main class="page">
    <header class="head">
      <h1>HF Helper 设置</h1>
      <p class="sub">在 Hugging Face 页面悬浮文件即可通过镜像下载到指定目录</p>
    </header>

    <section class="card">
      <h2 class="section">下载</h2>

      <div class="field">
        <label class="label" for="mirrors">镜像地址（每行一个）</label>
        <textarea
          id="mirrors"
          v-model="mirrorsText"
          class="input mono"
          rows="3"
          placeholder="https://hf-mirror.com/"
          spellcheck="false"
        />
      </div>

      <div class="field">
        <label class="label" for="activeMirror">默认镜像</label>
        <select id="activeMirror" v-model="form.activeMirror" class="input">
          <option v-for="m in mirrorOptions" :key="m" :value="m">{{ m }}</option>
        </select>
      </div>

      <div class="field">
        <label class="label" for="targetDir">目标目录</label>
        <input
          id="targetDir"
          v-model="form.targetDir"
          type="text"
          class="input mono"
          placeholder="如 ~/models/checkpoints"
          spellcheck="false"
        />
        <p class="hint">用于生成 CLI 命令（aria2c / wget / huggingface-cli）</p>
      </div>

      <div class="field">
        <span class="label">默认下载方式</span>
        <div class="seg">
          <label class="seg-item">
            <input v-model="form.downloadMethod" type="radio" value="native" />
            <span>浏览器下载</span>
          </label>
          <label class="seg-item">
            <input v-model="form.downloadMethod" type="radio" value="hf" />
            <span>HF 命令</span>
          </label>
          <label class="seg-item">
            <input v-model="form.downloadMethod" type="radio" value="command" />
            <span>复制命令</span>
          </label>
        </div>
      </div>

      <div class="field">
        <label class="label" for="commandTool">命令工具</label>
        <select id="commandTool" v-model="form.commandTool" class="input">
          <option value="aria2c">aria2c</option>
          <option value="huggingface-cli">huggingface-cli</option>
          <option value="wget">wget</option>
        </select>
      </div>

      <h2 class="section">硬件适配判断</h2>
      <p class="hint-block">
        浏览器自动采集 CPU 核心数、内存（约）、GPU 型号；显存无法自动获取，可手动填写。
      </p>

      <div class="field">
        <label class="label" for="contextLength">上下文长度</label>
        <input id="contextLength" v-model="contextInput" type="number" min="512" class="input" />
        <p class="hint">用于估算 KV cache 等上下文开销，默认 4096</p>
      </div>

      <div class="field">
        <label class="label" for="vram">显存（GB，可选）</label>
        <input
          id="vram"
          v-model="vramInput"
          type="number"
          min="0"
          step="0.5"
          class="input"
          placeholder="留空 = 自动（浏览器无法检测显存）"
        />
      </div>

      <div class="field">
        <label class="label" for="ram">内存（GB，可选）</label>
        <input
          id="ram"
          v-model="ramInput"
          type="number"
          min="0"
          step="0.5"
          class="input"
          placeholder="留空 = 自动检测"
        />
      </div>

      <footer class="foot">
        <button type="button" class="btn ghost" @click="reset">恢复默认</button>
        <button type="button" class="btn primary" @click="save">
          {{ saved ? '已保存 ✓' : '保存' }}
        </button>
      </footer>
    </section>
  </main>
</template>

<style scoped>
* {
  box-sizing: border-box;
}
.page {
  max-width: 560px;
  margin: 0 auto;
  padding: 40px 20px;
  font-family:
    -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei',
    sans-serif;
  color: #1f2328;
}
.head {
  margin-bottom: 24px;
}
.head h1 {
  margin: 0 0 6px;
  font-size: 22px;
}
.sub {
  margin: 0;
  color: #6b7280;
  font-size: 13px;
}
.card {
  padding: 22px;
  border: 1px solid #e5e7eb;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.04);
}
.section {
  margin: 0 0 14px;
  padding-bottom: 8px;
  border-bottom: 1px solid #f0f1f3;
  font-size: 15px;
}
.section:not(:first-child) {
  margin-top: 26px;
}
.field {
  margin-bottom: 18px;
}
.label {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: #374151;
}
.input {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  font-size: 13px;
  color: #1f2328;
  outline: none;
}
.input:focus {
  border-color: #ff9d00;
}
textarea.input {
  resize: vertical;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.hint {
  margin: 6px 0 0;
  color: #9ca3af;
  font-size: 12px;
}
.hint-block {
  margin: -4px 0 16px;
  color: #9ca3af;
  font-size: 12px;
}
.seg {
  display: flex;
  gap: 8px;
}
.seg-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  font-size: 13px;
  cursor: pointer;
}
.seg-item:has(input:checked) {
  border-color: #ff9d00;
  background: rgba(255, 157, 0, 0.1);
}
.seg-item input {
  margin: 0;
}
.foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 8px;
}
.btn {
  padding: 9px 20px;
  border: 1px solid transparent;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
.ghost {
  border-color: #d1d5db;
  background: #fff;
  color: #374151;
}
.ghost:hover {
  background: #f3f4f6;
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
