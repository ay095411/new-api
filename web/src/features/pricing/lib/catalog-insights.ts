/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { stripModelCardTags } from '@/lib/model-card-tags'

import {
  ENDPOINT_TYPES,
  MODALITIES,
  type ModalityFilterOption,
} from '../constants'
import type { PricingModel } from '../types'
import { getConfiguredGroupRatio } from './model-helpers'
import { withBasePricing } from './plugin-pricing'

export type ConcreteModality = Exclude<ModalityFilterOption, 'all'>

export type VendorAccent = {
  barClass: string
  outlineColor: string
  glowColor: string
  outlineClass: string
  glowClass: string
  dotClass: string
  softBgClass: string
}

const DEFAULT_ACCENT: VendorAccent = {
  barClass: 'from-primary/70 via-primary/40 to-primary/70',
  outlineColor: 'color-mix(in oklab, var(--primary) 35%, transparent)',
  glowColor: 'color-mix(in oklab, var(--primary) 25%, transparent)',
  outlineClass: 'ring-primary/35',
  glowClass: 'shadow-primary/25',
  dotClass: 'bg-primary',
  softBgClass: 'bg-primary/10 text-primary',
}

const VENDOR_ACCENTS: { pattern: RegExp; accent: VendorAccent }[] = [
  {
    pattern: /openai|gpt|o[134]-|sora/i,
    accent: {
      barClass: 'from-emerald-500 via-teal-400 to-emerald-500',
      outlineColor: '#00bb7f59',
      glowColor: '#00bb7F40',
      outlineClass: 'ring-emerald-500/35',
      glowClass: 'shadow-emerald-500/25',
      dotClass: 'bg-emerald-500',
      softBgClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    },
  },
  {
    pattern: /anthropic|claude/i,
    accent: {
      barClass: 'from-amber-500 via-orange-400 to-amber-500',
      outlineColor: '#f59e0b59',
      glowColor: '#f59e0b40',
      outlineClass: 'ring-amber-500/35',
      glowClass: 'shadow-amber-500/25',
      dotClass: 'bg-amber-500',
      softBgClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
    },
  },
  {
    pattern: /google|gemini|vertex|veo|imagen/i,
    accent: {
      barClass: 'from-blue-500 via-cyan-400 to-indigo-500',
      outlineColor: '#3b82f659',
      glowColor: '#3b82f640',
      outlineClass: 'ring-blue-500/35',
      glowClass: 'shadow-blue-500/25',
      dotClass: 'bg-blue-500',
      softBgClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
    },
  },
  {
    pattern: /zhipu|glm|chatglm/i,
    accent: {
      barClass: 'from-blue-600 via-sky-500 to-cyan-400',
      outlineColor: '#3b82f659',
      glowColor: '#3b82f640',
      outlineClass: 'ring-blue-500/35',
      glowClass: 'shadow-blue-500/25',
      dotClass: 'bg-blue-500',
      softBgClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
    },
  },
  {
    pattern: /moonshot|kimi|baichuan|stepfun|01\.ai|yi-/i,
    accent: {
      barClass: 'from-teal-500 via-emerald-400 to-cyan-500',
      outlineColor: '#14b8a659',
      glowColor: '#14b8a640',
      outlineClass: 'ring-teal-500/35',
      glowClass: 'shadow-teal-500/25',
      dotClass: 'bg-teal-500',
      softBgClass: 'bg-teal-500/10 text-teal-700 dark:text-teal-300',
    },
  },
  {
    pattern: /deepseek/i,
    accent: {
      barClass: 'from-indigo-500 via-blue-500 to-violet-500',
      outlineColor: '#6366f159',
      glowColor: '#6366f140',
      outlineClass: 'ring-indigo-500/35',
      glowClass: 'shadow-indigo-500/25',
      dotClass: 'bg-indigo-500',
      softBgClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
    },
  },
  {
    pattern: /qwen|alibaba|ali|wan|tongyi/i,
    accent: {
      barClass: 'from-cyan-500 via-sky-500 to-indigo-500',
      outlineColor: '#06b6d459',
      glowColor: '#06b6d440',
      outlineClass: 'ring-cyan-500/35',
      glowClass: 'shadow-cyan-500/25',
      dotClass: 'bg-cyan-500',
      softBgClass: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
    },
  },
  {
    pattern:
      /kling|vidu|seedance|doubao|jimeng|hailuo|minimax|midjourney|mj|runway|luma/i,
    accent: {
      barClass: 'from-violet-500 via-fuchsia-500 to-purple-500',
      outlineColor: '#8b5cf659',
      glowColor: '#8b5cf640',
      outlineClass: 'ring-violet-500/35',
      glowClass: 'shadow-violet-500/25',
      dotClass: 'bg-violet-500',
      softBgClass: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
    },
  },
  {
    pattern: /xai|grok|meta|llama|mistral/i,
    accent: {
      barClass:
        'from-slate-600 via-slate-400 to-slate-600 dark:from-slate-300 dark:via-slate-400 dark:to-slate-300',
      outlineColor: '#64748b59',
      glowColor: '#64748b40',
      outlineClass: 'ring-slate-500/35',
      glowClass: 'shadow-slate-500/25',
      dotClass: 'bg-slate-500',
      softBgClass: 'bg-slate-500/10 text-slate-700 dark:text-slate-300',
    },
  },
]

export function getVendorAccent(
  vendorName?: string,
  modelName?: string
): VendorAccent {
  const key = `${vendorName ?? ''} ${modelName ?? ''}`.trim()
  const accent =
    VENDOR_ACCENTS.find((entry) => entry.pattern.test(key))?.accent ??
    DEFAULT_ACCENT
  return accent
}

const CHAT_ENDPOINTS: ReadonlySet<string> = new Set([
  ENDPOINT_TYPES.OPENAI,
  ENDPOINT_TYPES.OPENAI_RESPONSE,
  ENDPOINT_TYPES.ANTHROPIC,
  ENDPOINT_TYPES.GEMINI,
])

/**
 * Google's "Nano Banana" image family. It ships under several spellings and is
 * chat-capable at the same time, so neither the endpoint list nor the anchored
 * family regex below catches it; without this hint the model square files it
 * under text.
 */
const NANO_BANANA_NAME = /nano[-_ ]?banana|nanobanana/i

export function getModelSquareModality(model: PricingModel): ConcreteModality {
  const effective = withBasePricing(model)
  const endpoints = effective.supported_endpoint_types ?? []
  const outputModalities = effective.output_modalities ?? []
  const schema = effective.billing_usage_schema
  const nameAndTags =
    `${effective.model_name} ${stripModelCardTags(effective.tags)}`.toLowerCase()

  if (
    endpoints.includes(ENDPOINT_TYPES.OPENAI_VIDEO) ||
    outputModalities.includes('video') ||
    (schema && ('seconds' in schema || 'duration' in schema))
  ) {
    return MODALITIES.VIDEO
  }

  const hasChatEndpoint = endpoints.some((ep) => CHAT_ENDPOINTS.has(ep))
  const modelNameLower = effective.model_name.toLowerCase()

  if (
    (endpoints.includes(ENDPOINT_TYPES.IMAGE_GENERATION) && !hasChatEndpoint) ||
    (outputModalities.includes('image') &&
      !outputModalities.includes('text')) ||
    (schema && 'image_count' in schema) ||
    NANO_BANANA_NAME.test(modelNameLower) ||
    /^(gpt-image|dall-e|imagen|flux|midjourney|mj-|recraft|ideogram|sdxl|stable-diffusion)/i.test(
      modelNameLower
    )
  ) {
    return MODALITIES.IMAGE
  }

  if (
    (endpoints.includes(ENDPOINT_TYPES.EMBEDDINGS) ||
      endpoints.includes(ENDPOINT_TYPES.JINA_RERANK)) &&
    !hasChatEndpoint
  ) {
    return MODALITIES.EMBEDDING
  }

  if (
    outputModalities.includes('audio') &&
    !outputModalities.includes('text')
  ) {
    return MODALITIES.AUDIO
  }

  if (
    !hasChatEndpoint &&
    /\b(tts|whisper|speech|audio|suno|music|voice)\b/i.test(nameAndTags)
  ) {
    return MODALITIES.AUDIO
  }

  if (
    !hasChatEndpoint &&
    /\b(video|sora|kling|veo|vidu|hailuo|jimeng|seedance|wan2|wan-)/i.test(
      nameAndTags
    )
  ) {
    return MODALITIES.VIDEO
  }

  if (
    !hasChatEndpoint &&
    /\b(dall-e|flux|midjourney|imagen|recraft|ideogram|sdxl|stable-diffusion|nano-banana|nano_banana|nanobanana)/i.test(
      nameAndTags
    )
  ) {
    return MODALITIES.IMAGE
  }

  if (
    !hasChatEndpoint &&
    /\b(embedding|embed|rerank|bge-)/i.test(nameAndTags)
  ) {
    return MODALITIES.EMBEDDING
  }

  return MODALITIES.TEXT
}

export function getModalityAmbientGradient(
  modality: ModalityFilterOption
): string {
  switch (modality) {
    case MODALITIES.VIDEO:
      return [
        'radial-gradient(ellipse 60% 48% at 15% 15%, oklch(0.68 0.18 300 / 75%) 0%, transparent 70%)',
        'radial-gradient(ellipse 50% 40% at 85% 12%, oklch(0.64 0.16 250 / 55%) 0%, transparent 70%)',
      ].join(', ')
    case MODALITIES.IMAGE:
      return [
        'radial-gradient(ellipse 60% 48% at 15% 15%, oklch(0.72 0.17 330 / 70%) 0%, transparent 70%)',
        'radial-gradient(ellipse 50% 40% at 85% 12%, oklch(0.75 0.15 55 / 55%) 0%, transparent 70%)',
      ].join(', ')
    case MODALITIES.AUDIO:
      return [
        'radial-gradient(ellipse 60% 48% at 15% 15%, oklch(0.72 0.16 165 / 70%) 0%, transparent 70%)',
        'radial-gradient(ellipse 50% 40% at 85% 12%, oklch(0.68 0.14 210 / 55%) 0%, transparent 70%)',
      ].join(', ')
    case MODALITIES.EMBEDDING:
      return [
        'radial-gradient(ellipse 60% 48% at 15% 15%, oklch(0.70 0.14 205 / 70%) 0%, transparent 70%)',
        'radial-gradient(ellipse 50% 40% at 85% 12%, oklch(0.66 0.12 245 / 50%) 0%, transparent 70%)',
      ].join(', ')
    default:
      return [
        'radial-gradient(ellipse 60% 50% at 20% 20%, oklch(0.72 0.18 250 / 75%) 0%, transparent 70%)',
        'radial-gradient(ellipse 50% 40% at 80% 15%, oklch(0.65 0.15 200 / 55%) 0%, transparent 70%)',
      ].join(', ')
  }
}

export function formatCompactTokenMetric(tokens: number | undefined): string {
  if (!tokens || !Number.isFinite(tokens) || tokens <= 0) return ''
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`
  }
  if (tokens >= 1_000) {
    const k = tokens / 1_000
    return `${Number.isInteger(k) ? k : k.toFixed(1)}K`
  }
  return String(tokens)
}

export function resolveEffectiveGroupInfo(
  model: PricingModel,
  selectedGroup?: string
): { group: string; ratio: number; isAutoBest: boolean } | null {
  const enableGroups = Array.isArray(model.enable_groups)
    ? model.enable_groups
    : []
  const groupRatio = model.group_ratio || {}

  if (
    selectedGroup &&
    selectedGroup !== 'all' &&
    enableGroups.includes(selectedGroup)
  ) {
    return {
      group: selectedGroup,
      ratio: getConfiguredGroupRatio(groupRatio, selectedGroup),
      isAutoBest: false,
    }
  }

  let bestGroup: string | null = null
  let bestRatio = Number.POSITIVE_INFINITY
  for (const group of enableGroups) {
    const ratio = groupRatio[group]
    if (
      typeof ratio === 'number' &&
      Number.isFinite(ratio) &&
      ratio < bestRatio
    ) {
      bestRatio = ratio
      bestGroup = group
    }
  }

  if (!bestGroup) return null
  return { group: bestGroup, ratio: bestRatio, isAutoBest: true }
}

export function getCacheDiscountPercent(
  model: PricingModel
): number | undefined {
  if (
    typeof model.cache_ratio !== 'number' ||
    !Number.isFinite(model.cache_ratio) ||
    model.cache_ratio < 0 ||
    model.cache_ratio >= 1
  ) {
    return undefined
  }
  const pct = Math.round((1 - model.cache_ratio) * 100)
  return pct > 0 ? pct : undefined
}
