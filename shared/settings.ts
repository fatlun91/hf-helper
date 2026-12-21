import { storage } from 'wxt/utils/storage';

export type DownloadMethod = 'native' | 'hf' | 'command';
export type CommandTool = 'huggingface-cli' | 'aria2c' | 'wget';

export interface Settings {
  /** 镜像列表，第一个为默认 */
  mirrors: string[];
  /** 当前默认镜像 */
  activeMirror: string;
  /** 默认目标目录，用于生成 CLI 命令 */
  targetDir: string;
  /** 默认下载方式：浏览器原生 / 复制命令 */
  downloadMethod: DownloadMethod;
  /** 命令生成工具 */
  commandTool: CommandTool;
  /** 上下文长度，用于资源估算（默认 4096） */
  contextLength: number;
  /** 手动填写的显存（GB），覆盖自动检测；null = 未填写 */
  manualVramGb: number | null;
  /** 手动填写的内存（GB），覆盖自动检测；null = 未填写 */
  manualRamGb: number | null;
}

export const DEFAULT_SETTINGS: Settings = {
  mirrors: ['https://hf-mirror.com/'],
  activeMirror: 'https://hf-mirror.com/',
  targetDir: '',
  downloadMethod: 'command',
  commandTool: 'aria2c',
  contextLength: 4096,
  manualVramGb: null,
  manualRamGb: null,
};

export const settingsItem = storage.defineItem<Settings>('sync:settings', {
  defaultValue: DEFAULT_SETTINGS,
});

/** 读取配置，缺失字段用默认值兜底。 */
export async function loadSettings(): Promise<Settings> {
  const value = await settingsItem.getValue();
  return { ...DEFAULT_SETTINGS, ...(value ?? {}) };
}
