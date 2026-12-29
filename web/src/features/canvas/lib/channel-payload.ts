import type { ApiKey } from '@/features/keys/types'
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
import type { PricingModel } from '@/features/pricing/types'

/** Canvas capabilities, mirroring `ModelCapability` in the canvas runtime. */
export type CanvasModelCapability = 'image' | 'video' | 'text'

export type CanvasChannelModel = {
  name: string
  capability: CanvasModelCapability
  scriptId: string
}

export type CanvasChannel = {
  id: string
  name: string
  baseUrl: string
  groups: {
    id: string
    name: string
    apiKey: string
    /** Marks the handed-over key as stored so the canvas shows it as filled. */
    hasApiKey?: boolean
    models: CanvasChannelModel[]
  }[]
}

/**
 * The canvas stores channels by id, so re-running this flow replaces the
 * previous configuration instead of piling up duplicates.
 */
export const CANVAS_CHANNEL_ID = 'navoai-gateway'
export const CANVAS_GROUP_ID = 'default'
/** Dedicated token name, so canvas traffic is separable in the usage log. */
export const CANVAS_TOKEN_NAME = '画布'

/** Built-in call scripts shipped by the canvas runtime. */
const SCRIPT_BY_CAPABILITY: Record<CanvasModelCapability, string> = {
  image: 'openai-image',
  video: 'openai-video',
  text: 'openai-chat-text',
}

/**
 * wan-3.0 and h3_video share the gateway's own /v1/videos task protocol, which
 * the generic Videos script cannot drive; the canvas ships a dedicated script.
 */
const NAVO_VIDEO_SCRIPT = 'navo-videos'
const NAVO_VIDEO_MODEL = /(?:^|[^a-z0-9])wan(?:x|v)?[-_. ]?\d|(?:^|[^a-z0-9])h3(?:[^0-9]|$)/i

/**
 * Some aggregator models ship no usable endpoint metadata (nano-banana is
 * advertised as a plain `openai` model), so the name is the only hint that the
 * canvas should treat it as an image or video generator instead of chat.
 */
const NAME_CAPABILITY_RULES: {
  pattern: RegExp
  capability: CanvasModelCapability
}[] = [
  { pattern: /nanobanana|nano[-_ ]?banana/i, capability: 'image' },
  { pattern: NAVO_VIDEO_MODEL, capability: 'video' },
]

function canvasScriptIdOf(
  modelName: string,
  capability: CanvasModelCapability
): string {
  if (capability === 'video' && NAVO_VIDEO_MODEL.test(modelName.trim())) {
    return NAVO_VIDEO_SCRIPT
  }
  return SCRIPT_BY_CAPABILITY[capability]
}

/** Endpoints served by the chat-completions family. */
const TEXT_ENDPOINTS = new Set([
  'openai',
  'openai-response',
  'openai-response-compact',
  'anthropic',
  'gemini',
])

const CAPABILITY_ORDER: Record<CanvasModelCapability, number> = {
  image: 0,
  video: 1,
  text: 2,
}

/**
 * Map a gateway endpoint list onto a canvas capability.
 * Embeddings, rerank and tool endpoints have no canvas counterpart.
 */
export function canvasCapabilityOf(
  endpoints: readonly string[] | undefined
): CanvasModelCapability | null {
  if (!endpoints?.length) return null
  if (endpoints.includes('image-generation')) return 'image'
  if (endpoints.includes('openai-video')) return 'video'
  if (endpoints.some((endpoint) => TEXT_ENDPOINTS.has(endpoint))) return 'text'
  return null
}

/**
 * Prefer a media capability from the endpoint list, and fall back to the model
 * name when the gateway only advertises the plain `openai` chat endpoint. Chat
 * models keep their endpoint verdict: the name rules only ever upgrade `text`.
 */
export function canvasCapabilityForModel(
  modelName: string,
  endpoints: readonly string[] | undefined
): CanvasModelCapability | null {
  const byEndpoint = canvasCapabilityOf(endpoints)
  if (byEndpoint === 'image' || byEndpoint === 'video') return byEndpoint
  const byName = NAME_CAPABILITY_RULES.find((rule) =>
    rule.pattern.test(modelName.trim())
  )?.capability
  return byName ?? byEndpoint
}

/** Ensure the handed-over gateway key always carries the standard `sk-` prefix. */
export function normalizeCanvasApiKey(rawKey: string): string {
  const trimmed = rawKey.trim()
  if (!trimmed) return ''
  return trimmed.startsWith('sk-') ? trimmed : `sk-${trimmed}`
}

/** Return all active, unexpired tokens with the dedicated canvas token first. */
export function getUsableCanvasTokens(
  tokens: readonly ApiKey[],
  nowSeconds: number
): ApiKey[] {
  const usable = tokens.filter(
    (token) =>
      token.status === 1 &&
      (token.expired_time === -1 || token.expired_time > nowSeconds)
  )
  return [...usable].sort((a, b) => {
    const aDedicated = a.name.trim() === CANVAS_TOKEN_NAME ? 0 : 1
    const bDedicated = b.name.trim() === CANVAS_TOKEN_NAME ? 0 : 1
    return aDedicated - bDedicated
  })
}

/** Keep the dedicated token, otherwise fall back to any usable one. */
export function pickCanvasToken(
  tokens: readonly ApiKey[],
  nowSeconds: number
): ApiKey | undefined {
  return getUsableCanvasTokens(tokens, nowSeconds)[0]
}

export function buildCanvasChannel(input: {
  baseUrl: string
  channelName: string
  tokenName: string
  apiKey: string
  group: string
  modelLimits?: readonly string[]
  models: readonly PricingModel[]
}): CanvasChannel {
  const models = new Map<string, CanvasChannelModel>()
  // `auto` is a routing chain, not a real group: filtering by it would drop
  // every model. An empty group means the site never told us which one to use.
  const group = input.group.trim()
  const filterByGroup = group !== '' && group !== 'auto'
  const allowedModels =
    input.modelLimits && input.modelLimits.length > 0
      ? new Set(input.modelLimits.map((name) => name.trim()).filter(Boolean))
      : null
  for (const model of input.models) {
    const name = model.model_name
    if (!name || models.has(name)) continue
    if (allowedModels && !allowedModels.has(name)) continue
    const groups = model.enable_groups ?? []
    if (filterByGroup && groups.length > 0 && !groups.includes(group)) {
      continue
    }
    const capability = canvasCapabilityForModel(
      name,
      model.supported_endpoint_types
    )
    if (!capability) continue
    models.set(name, {
      name,
      capability,
      scriptId: canvasScriptIdOf(name, capability),
    })
  }

  const sorted = [...models.values()].sort(
    (a, b) =>
      CAPABILITY_ORDER[a.capability] - CAPABILITY_ORDER[b.capability] ||
      a.name.localeCompare(b.name)
  )

  const apiKey = normalizeCanvasApiKey(input.apiKey)

  return {
    id: CANVAS_CHANNEL_ID,
    name: input.channelName,
    baseUrl: input.baseUrl.replace(/\/+$/, ''),
    groups: [
      {
        id: CANVAS_GROUP_ID,
        name: input.tokenName,
        apiKey,
        // The canvas shows "已保存，输入新密钥可替换" only when this flag is
        // set; without it the freshly handed-over key looks unfilled.
        hasApiKey: Boolean(apiKey),
        models: sorted,
      },
    ],
  }
}

/**
 * The payload rides in the URL fragment, which never reaches a server, and the
 * setup page clears it before doing anything else. Base64url keeps it URL-safe.
 */
export function encodeCanvasPayload(channel: CanvasChannel): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, channel }))
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

export function resolveCanvasSetupUrl(
  canvasLink: string,
  payload: string
): string {
  const base = canvasLink.trim().replace(/\/+$/, '')
  return `${base}/setup/#${payload}`
}
