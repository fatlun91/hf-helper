import type { CommandTool } from './settings';
import { buildDownloadUrl, fileNameOf, normalizeMirror, type HfFile } from './url';

/** 单引号包裹并转义，供 shell 使用。 */
function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/** 根据目标目录 + 镜像 URL 生成下载命令；fileName 可覆盖默认文件名（仅 aria2c / wget 使用）。 */
export function buildCommand(
  tool: CommandTool | 'hf',
  file: HfFile,
  mirror: string,
  targetDir: string,
  fileName?: string,
): string {
  const url = buildDownloadUrl(file, mirror);
  const name = fileName?.trim() || fileNameOf(file);
  const dir = targetDir.trim() || '.';

  switch (tool) {
    case 'hf': {
      const endpoint = normalizeMirror(mirror);
      return `HF_ENDPOINT=${endpoint} hf download ${file.repo} ${file.path} --local-dir ${shellQuote(dir)}`;
    }
    case 'huggingface-cli': {
      const endpoint = normalizeMirror(mirror);
      return `HF_ENDPOINT=${endpoint} huggingface-cli download ${file.repo} ${file.path} --local-dir ${shellQuote(dir)}`;
    }
    case 'aria2c':
      return `aria2c -x 16 -s 16 -k 1M -d ${shellQuote(dir)} -o ${shellQuote(name)} ${url}`;
    case 'wget':
      return `wget -c -O ${shellQuote(`${dir.replace(/\/+$/, '')}/${name}`)} ${url}`;
  }
}
