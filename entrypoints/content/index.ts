import { createApp } from 'vue';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';
import { defineContentScript } from 'wxt/utils/define-content-script';
import HfDownloadUi from '@/components/content/HfDownloadUi.vue';

export default defineContentScript({
  matches: ['*://huggingface.co/*', '*://*.huggingface.co/*'],
  cssInjectionMode: 'ui',
  async main(ctx) {
    const ui = await createShadowRootUi(ctx, {
      name: 'hf-helper-ui',
      position: 'inline',
      anchor: 'body',
      append: 'last',
      isolateEvents: ['keyup', 'keydown', 'keypress'],
      onMount(container) {
        const app = createApp(HfDownloadUi);
        app.mount(container);
        return app;
      },
      onRemove(app) {
        app?.unmount();
      },
    });

    ui.mount();
  },
});
