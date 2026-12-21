/**
 * 硬件信息采集（浏览器可获取的部分）。
 *
 * 浏览器能拿到：CPU 逻辑核心数、粗略内存（Chrome 系）、GPU 型号（WebGL）。
 * 显存浏览器拿不到，V1 由用户在设置页手动填写。
 */

export interface DetectedHardware {
  cpuCores: number | null;
  ramGb: number | null;
  gpuName: string | null;
  /** 浏览器不可得，恒为 null，仅占位以便与手动值合并 */
  vramGb: null;
}

export function detectHardware(): DetectedHardware {
  return {
    cpuCores: navigator.hardwareConcurrency || null,
    ramGb: detectRamGb(),
    gpuName: detectGpuName(),
    vramGb: null,
  };
}

function detectRamGb(): number | null {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0
    ? nav.deviceMemory
    : null;
}

function detectGpuName(): string | null {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') as WebGLRenderingContext | null;
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return null;
    const raw = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) as string;
    return cleanGpuName(raw);
  } catch {
    return null;
  }
}

function cleanGpuName(raw: string): string | null {
  if (!raw) return null;
  // 去掉 "ANGLE (…)" 外壳
  let name = raw.replace(/^ANGLE \((.*)\)$/, '$1');
  // 取逗号分隔的第二段（通常是 GPU 型号）
  const parts = name.split(',').map((s) => s.trim());
  name = parts.length >= 2 ? parts[1] ?? parts[0] ?? '' : parts[0] ?? '';
  // 去掉尾部 (0x…) 设备 ID、以及可能的 "ANGLE Metal Renderer:" 前缀
  name = name.replace(/\s*\(0x[0-9a-fA-F]+\)\s*$/, '');
  name = name.replace(/^ANGLE Metal Renderer:\s*/, '');
  return name || null;
}
