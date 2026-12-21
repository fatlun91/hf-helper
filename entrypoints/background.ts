import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const msg = message as {
      type?: string;
      url?: string;
      filename?: string;
      repo?: string;
    } | undefined;

    if (msg?.type === 'hf-helper:native-download' && typeof msg.url === 'string') {
      browser.downloads
        .download({
          url: msg.url,
          filename: msg.filename,
          saveAs: true,
        })
        .then((downloadId) => sendResponse({ ok: true, downloadId }))
        .catch((error) => sendResponse({ ok: false, error: String(error) }));
      return true; // 异步响应
    }

    if (msg?.type === 'hf-helper:repo-info' && typeof msg.repo === 'string') {
      getRepoTags(msg.repo)
        .then((tags) => sendResponse({ ok: true, tags }))
        .catch(() => sendResponse({ ok: true, tags: [] }));
      return true;
    }

    return false;
  });
});

/** 拉取仓库 tags，用于模型参数/量化识别；失败返回空数组。 */
async function getRepoTags(repo: string): Promise<string[]> {
  let kind = 'models';
  let id = repo;
  for (const prefix of ['datasets/', 'spaces/']) {
    if (repo.startsWith(prefix)) {
      kind = prefix.slice(0, -1);
      id = repo.slice(prefix.length);
      break;
    }
  }

  const res = await fetch(`https://huggingface.co/api/${kind}/${id}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { tags?: unknown };
  return Array.isArray(data.tags)
    ? data.tags.filter((t): t is string => typeof t === 'string')
    : [];
}
