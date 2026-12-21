/**
 * Hugging Face URL 解析与镜像下载 URL 构造。
 *
 * HF 文件页 URL：https://huggingface.co/{repo}/blob/{rev}/{filepath}
 * 下载直链：    https://{mirror}/{repo}/resolve/{rev}/{filepath}
 */

export interface HfFile {
  /** 仓库标识，如 `owner/repo`、`datasets/owner/repo`、`spaces/owner/repo` */
  repo: string;
  /** 分支 / commit / tag，如 `main` */
  rev: string;
  /** 仓库内文件相对路径（保留 URL 编码），如 `models%2Ffoo.safetensors` */
  path: string;
}

/** 从 blob 页链接中解析文件信息；不是文件链接时返回 null。 */
export function parseHfFileUrl(raw: string): HfFile | null {
  if (!raw) return null;
  try {
    const url = new URL(raw, 'https://huggingface.co');
    const segs = url.pathname.split('/').filter(Boolean);
    const kindIndex = segs.indexOf('blob');
    if (kindIndex < 2) return null;

    const repo = segs.slice(0, kindIndex).join('/');
    const rev = segs[kindIndex + 1];
    const path = segs.slice(kindIndex + 2).join('/');

    if (!repo.includes('/') || !rev || !path) return null;
    return { repo, rev, path };
  } catch {
    return null;
  }
}

/** 取文件名的展示名（解码 URL 编码）。 */
export function fileNameOf(file: HfFile): string {
  const raw = file.path.split('/').pop() ?? file.path;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** 去掉镜像地址末尾的多余斜杠。 */
export function normalizeMirror(mirror: string): string {
  return mirror.trim().replace(/\/+$/, '');
}

/** 构造镜像下载直链。 */
export function buildDownloadUrl(file: HfFile, mirror: string): string {
  const base = normalizeMirror(mirror);
  return `${base}/${file.repo}/resolve/${file.rev}/${file.path}`;
}
