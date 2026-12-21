import { defineConfig } from 'wxt';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  vite: () => ({
    plugins: [vue()],
  }),
  manifest: {
    name: 'HF Helper',
    description: '在 Hugging Face 上悬浮文件即可通过国内镜像下载到指定目录',
    permissions: ['storage', 'downloads', 'clipboardWrite'],
    host_permissions: ['*://huggingface.co/*'],
    action: {
      default_title: 'HF Helper 设置',
      default_icon: {
        16: '/icon/16.png',
        32: '/icon/32.png',
      },
    },
    icons: {
      16: '/icon/16.png',
      32: '/icon/32.png',
      48: '/icon/48.png',
      128: '/icon/128.png',
    },
  },
});
