<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { browser } from 'wxt/browser';
import { detectHardware, type DetectedHardware } from '@/shared/hardware';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  settingsItem,
  type Settings,
} from '@/shared/settings';

const hardware = ref<DetectedHardware | null>(null);
const form = reactive<Settings>({ ...DEFAULT_SETTINGS });
const vramInput = ref('');
const saved = ref(false);

function openOptions() {
  void browser.runtime.openOptionsPage();
}

function gb(value: number | null): string {
  return value != null ? `${value}GB` : '未知';
}

async function load() {
  const s = await loadSettings();
  Object.assign(form, s);
  vramInput.value = s.manualVramGb?.toString() ?? '';
}

async function save() {
  const active = form.activeMirror.trim() || 'https://hf-mirror.com/';
  const mirrors = [active, ...form.mirrors.filter((m) => m !== active)];
  const vram = Number(String(vramInput.value).trim());
  await settingsItem.setValue({
    ...form,
    activeMirror: active,
    mirrors: mirrors.length ? mirrors : ['https://hf-mirror.com/'],
    manualVramGb: Number.isFinite(vram) && vram > 0 ? vram : null,
  });
  saved.value = true;
  window.setTimeout(() => (saved.value = false), 1200);
}

onMounted(async () => {
  hardware.value = detectHardware();
  await load();
});
</script>

<template>
  <main class="panel">
    <header class="head">
      <div class="brand">
        <span class="logo">⬇</span>
        <h1>HF Helper</h1>
      </div>
      <button type="button" class="link" @click="openOptions">完整设置</button>
    </header>

    <section class="card">
      <h2 class="card-title">当前电脑</h2>
      <div class="rows">
        <div class="row">
          <span class="k">CPU</span>
          <span class="v">{{ hardware?.cpuCores ? hardware.cpuCores + ' 核' : '未知' }}</span>
        </div>
        <div class="row">
          <span class="k">内存</span>
          <span class="v">{{ gb(form.manualRamGb ?? hardware?.ramGb ?? null) }}</span>
        </div>
        <div class="row">
          <span class="k">GPU</span>
          <span class="v">{{ hardware?.gpuName ?? '未知' }}</span>
        </div>
        <div class="row">
          <span class="k">显存</span>
          <input v-model="vramInput" class="mini-input" type="number" min="0" step="0.5" placeholder="GB，手动填写" />
        </div>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">下载配置</h2>
      <div class="field">
        <label class="k">镜像</label>
        <input v-model="form.activeMirror" class="input mono" type="text" spellcheck="false" />
      </div>
      <div class="field">
        <label class="k">目录</label>
        <input v-model="form.targetDir" class="input mono" type="text" placeholder="如 ~/models/checkpoints" spellcheck="false" />
      </div>
      <div class="field">
        <span class="k">方式</span>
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
        <label class="k">工具</label>
        <select v-model="form.commandTool" class="input">
          <option value="aria2c">aria2c</option>
          <option value="huggingface-cli">huggingface-cli</option>
          <option value="wget">wget</option>
        </select>
      </div>
    </section>

    <footer class="foot">
      <button type="button" class="btn" @click="save">{{ saved ? '已保存 ✓' : '保存' }}</button>
    </footer>
  </main>
</template>

<style scoped>
* {
  box-sizing: border-box;
}
.panel {
  width: 340px;
  padding: 14px;
  background: #161a21;
  color: #e6e8ec;
  font-family:
    -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei',
    sans-serif;
  font-size: 13px;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 8px;
}
.logo {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: #ff9d00;
  color: #1b1200;
  font-weight: 700;
}
h1 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
.link {
  border: 0;
  background: transparent;
  color: #9aa1ab;
  font-size: 12px;
  cursor: pointer;
}
.link:hover {
  color: #ffb53d;
}
.card {
  margin-bottom: 12px;
  padding: 12px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 10px;
  background: #0f1217;
}
.card-title {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: #9aa1ab;
}
.rows {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.k {
  color: #9aa1ab;
  flex-shrink: 0;
}
.v {
  text-align: right;
  word-break: break-all;
}
.field {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 9px;
}
.field:last-child {
  margin-bottom: 0;
}
.field .k {
  width: 34px;
}
.input {
  flex: 1;
  min-width: 0;
  padding: 6px 9px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 7px;
  background: #0f1217;
  color: #e6e8ec;
  font-size: 12px;
  outline: none;
}
.input:focus {
  border-color: #ff9d00;
}
.mini-input {
  width: 120px;
  padding: 5px 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 7px;
  background: #0f1217;
  color: #e6e8ec;
  font-size: 12px;
  text-align: right;
  outline: none;
}
.mini-input:focus {
  border-color: #ff9d00;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.seg {
  display: flex;
  gap: 6px;
}
.seg-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 10px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 7px;
  cursor: pointer;
  font-size: 12px;
}
.seg-item:has(input:checked) {
  border-color: #ff9d00;
  background: rgba(255, 157, 0, 0.12);
}
.seg-item input {
  margin: 0;
}
.foot {
  display: flex;
  justify-content: flex-end;
}
.btn {
  padding: 8px 18px;
  border: 0;
  border-radius: 8px;
  background: #ff9d00;
  color: #1b1200;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.btn:hover {
  background: #ffab22;
}
</style>
