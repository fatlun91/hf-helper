/**
 * 模型资源需求估算与硬件适配判断。
 *
 * 参数/量化识别来源（优先级）：文件名（GGUF）→ 仓库 tags。
 * 估算公式见需求文档 FR-8.2，均为粗略参考值。
 */

import { fileNameOf, type HfFile } from './url';

export type QuantLevel = 'fp32' | 'fp16' | 'int8' | 'q6' | 'q5' | 'int4' | 'q4' | 'unknown';

const BYTES_PER_PARAM: Record<QuantLevel, number | null> = {
  fp32: 4,
  fp16: 2,
  int8: 1,
  q6: 0.75,
  q5: 0.68,
  int4: 0.5,
  q4: 0.5,
  unknown: null,
};

/** 量化识别规则，按「更具体在前」排序。 */
const QUANT_PATTERNS: Array<{ re: RegExp; level: QuantLevel; label: string }> = [
  { re: /q4[_-]?k[_-]?[msl]/i, level: 'q4', label: 'Q4_K' },
  { re: /iq4/i, level: 'q4', label: 'IQ4' },
  { re: /q5[_-]?k[_-]?[msl]/i, level: 'q5', label: 'Q5_K' },
  { re: /q6[_-]?k/i, level: 'q6', label: 'Q6_K' },
  { re: /q4[_-]?[01]/i, level: 'q4', label: 'Q4' },
  { re: /q5[_-]?[01]/i, level: 'q5', label: 'Q5' },
  { re: /q8[_-]?0?/i, level: 'int8', label: 'Q8' },
  { re: /int8/i, level: 'int8', label: 'INT8' },
  { re: /int4|awq|gptq/i, level: 'int4', label: 'INT4' },
  { re: /fp16|f16|bf16|float16/i, level: 'fp16', label: 'FP16' },
  { re: /fp32|f32|float32/i, level: 'fp32', label: 'FP32' },
  { re: /q4/i, level: 'q4', label: 'Q4' },
  { re: /q5/i, level: 'q5', label: 'Q5' },
  { re: /q6/i, level: 'q6', label: 'Q6' },
];

const PARAMS_RE = /(\d+(?:\.\d+)?)\s*[bB](?![a-zA-Z])/;

export interface RequirementInput {
  file: HfFile;
  tags?: string[];
  contextLength?: number;
}

export interface ModelRequirement {
  paramsB: number | null;
  quant: QuantLevel;
  quantLabel: string | null;
  weightGb: number | null;
  vramGb: number | null;
  ramGb: number | null;
  source: 'filename' | 'tags' | 'none';
  note: string | null;
}

export interface ResolvedHardware {
  cpuCores: number | null;
  gpuName: string | null;
  vramGb: number | null;
  ramGb: number | null;
}

export type Verdict = 'ok' | 'tight' | 'insufficient' | 'unknown';

export interface FitResult {
  verdict: Verdict;
  title: string;
  detail: string;
  requirement: ModelRequirement;
  hardware: ResolvedHardware;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function parseParams(text: string): number | null {
  const raw = text.match(PARAMS_RE)?.[1];
  if (!raw) return null;
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function detectQuant(text: string): { level: QuantLevel; label: string } | null {
  for (const p of QUANT_PATTERNS) {
    if (p.re.test(text)) return { level: p.level, label: p.label };
  }
  return null;
}

export function detectRequirement(input: RequirementInput): ModelRequirement {
  const name = fileNameOf(input.file);
  const lower = name.toLowerCase();
  const tags = (input.tags ?? []).map((t) => t.toLowerCase());
  const contextLength = input.contextLength ?? 4096;

  let paramsB = parseParams(name);
  let quant = detectQuant(lower)?.level ?? 'unknown';
  let quantLabel = detectQuant(lower)?.label ?? null;
  let source: ModelRequirement['source'] = 'filename';

  // 文件名信息不足时，用 tags 补充
  if (paramsB == null) {
    for (const t of tags) {
      const p = parseParams(t);
      if (p != null) {
        paramsB = p;
        source = 'tags';
        break;
      }
    }
  }
  if (quant === 'unknown') {
    const q = detectQuant(tags.join(' '));
    if (q) {
      quant = q.level;
      quantLabel = q.label;
    }
  }

  if (paramsB == null) {
    return {
      paramsB: null,
      quant: 'unknown',
      quantLabel: null,
      weightGb: null,
      vramGb: null,
      ramGb: null,
      source: 'none',
      note: '无法识别参数规模，请参考模型卡片',
    };
  }

  const bpp = BYTES_PER_PARAM[quant] ?? 2; // 量化未知时按 fp16 估
  const weightGb = paramsB * bpp;
  // 上下文开销（KV cache / 缓冲区）粗略估算：4k 上下文按 1GB 计，随上下文长度线性增长
  const contextOverhead = (contextLength / 4096) * 1;
  const isGguf = lower.endsWith('.gguf');
  const vramGb = round1(weightGb * (isGguf ? 1.1 : 1.3) + (isGguf ? contextOverhead : 0));
  const ramGb = round1(weightGb * 1.3 + contextOverhead + 2);

  return {
    paramsB,
    quant,
    quantLabel,
    weightGb: round1(weightGb),
    vramGb,
    ramGb,
    source,
    note:
      quant === 'unknown'
        ? '未识别量化，按 fp16 估算（可能高估）'
        : null,
  };
}

export function judgeFit(requirement: ModelRequirement, hw: ResolvedHardware): FitResult {
  if (requirement.vramGb == null || requirement.ramGb == null) {
    return {
      verdict: 'unknown',
      title: '无法估算',
      detail: requirement.note ?? '未能识别模型参数或量化信息',
      requirement,
      hardware: hw,
    };
  }

  if (hw.vramGb != null) {
    if (hw.vramGb >= requirement.vramGb) {
      return {
        verdict: 'ok',
        title: '✅ 显存充足，可运行',
        detail: `需显存约 ${requirement.vramGb}GB（当前 ${hw.vramGb}GB）`,
        requirement,
        hardware: hw,
      };
    }
    if (hw.ramGb != null && hw.ramGb >= requirement.ramGb) {
      return {
        verdict: 'tight',
        title: '⚠️ 显存不足，可 CPU offload',
        detail: `需显存约 ${requirement.vramGb}GB（当前 ${hw.vramGb}GB），内存够用（需 ${requirement.ramGb}GB），可分页运行但速度慢`,
        requirement,
        hardware: hw,
      };
    }
    return {
      verdict: 'insufficient',
      title: '❌ 内存不足',
      detail: `需显存约 ${requirement.vramGb}GB、内存约 ${requirement.ramGb}GB，当前均不足`,
      requirement,
      hardware: hw,
    };
  }

  // 未检测到显存：按 CPU 推理估算
  if (hw.ramGb != null && hw.ramGb >= requirement.ramGb) {
    return {
      verdict: 'tight',
      title: '⚠️ 可按 CPU 推理',
      detail: `未检测到显存，按 CPU 推理估算需内存约 ${requirement.ramGb}GB（当前 ${hw.ramGb}GB）`,
      requirement,
      hardware: hw,
    };
  }
  if (hw.ramGb != null) {
    return {
      verdict: 'insufficient',
      title: '❌ 内存不足',
      detail: `按 CPU 推理估算需内存约 ${requirement.ramGb}GB，当前 ${hw.ramGb}GB`,
      requirement,
      hardware: hw,
    };
  }

  return {
    verdict: 'unknown',
    title: '无法判断',
    detail: '未获取到显存与内存信息，请在设置页手动填写',
    requirement,
    hardware: hw,
  };
}
