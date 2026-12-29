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
import { describe, expect, test } from 'vitest'

import type { ApiKey } from '@/features/keys/types'
import type { PricingModel } from '@/features/pricing/types'

import {
  CANVAS_CHANNEL_ID,
  CANVAS_GROUP_ID,
  buildCanvasChannel,
  canvasCapabilityOf,
  encodeCanvasPayload,
  getUsableCanvasTokens,
  normalizeCanvasApiKey,
  pickCanvasToken,
  resolveCanvasSetupUrl,
} from '../lib/channel-payload'

function pricingModel(
  modelName: string,
  endpoints: string[] | undefined,
  groups: string[] = []
): PricingModel {
  return {
    id: 1,
    model_name: modelName,
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 1,
    enable_groups: groups,
    supported_endpoint_types: endpoints,
  }
}

function token(overrides: Partial<ApiKey> & { name: string }): ApiKey {
  return {
    id: 1,
    status: 1,
    expired_time: -1,
    group: '',
    ...overrides,
  } as ApiKey
}

/** Inverse of `encodeCanvasPayload`, so the round trip is checked for real. */
function decodePayload(payload: string) {
  const base64 = payload.replaceAll('-', '+').replaceAll('_', '/')
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return JSON.parse(new TextDecoder().decode(bytes))
}

describe('canvasCapabilityOf', () => {
  test('reads the endpoint list as a canvas capability', () => {
    expect(canvasCapabilityOf(['image-generation'])).toBe('image')
    expect(canvasCapabilityOf(['openai-video'])).toBe('video')
    expect(canvasCapabilityOf(['openai'])).toBe('text')
    expect(canvasCapabilityOf(['anthropic', 'gemini'])).toBe('text')
  })

  test('prefers image over text when a model serves both', () => {
    expect(canvasCapabilityOf(['openai', 'image-generation'])).toBe('image')
  })

  test('ignores endpoints the canvas cannot call', () => {
    expect(canvasCapabilityOf(['embeddings', 'jina-rerank'])).toBeNull()
    expect(canvasCapabilityOf([])).toBeNull()
    expect(canvasCapabilityOf(undefined)).toBeNull()
  })
})

describe('pickCanvasToken', () => {
  const now = 1_700_000_000

  test('reuses the dedicated canvas token when there is one', () => {
    const picked = pickCanvasToken(
      [token({ id: 7, name: 'default' }), token({ id: 9, name: '画布' })],
      now
    )
    expect(picked?.id).toBe(9)
  })

  test('falls back to the first usable token', () => {
    const picked = pickCanvasToken(
      [
        token({ id: 1, name: 'disabled', status: 2 }),
        token({ id: 2, name: 'ok' }),
      ],
      now
    )
    expect(picked?.id).toBe(2)
  })

  test('skips expired tokens and reports nothing when none is usable', () => {
    expect(
      pickCanvasToken([token({ name: 'old', expired_time: now - 1 })], now)
    ).toBeUndefined()
    expect(pickCanvasToken([], now)).toBeUndefined()
  })

  test('keeps a token that never expires', () => {
    expect(pickCanvasToken([token({ name: 'forever' })], now)?.name).toBe(
      'forever'
    )
  })

  test('lists all usable tokens with the dedicated canvas token first', () => {
    const usable = getUsableCanvasTokens(
      [
        token({ id: 1, name: 'disabled', status: 2 }),
        token({ id: 2, name: 'general' }),
        token({ id: 3, name: '画布' }),
        token({ id: 4, name: 'expired', expired_time: now - 10 }),
      ],
      now
    )
    expect(usable.map((item) => item.id)).toEqual([3, 2])
  })
})

describe('normalizeCanvasApiKey', () => {
  test('prepends sk- to raw backend keys and keeps existing prefixes intact', () => {
    expect(normalizeCanvasApiKey('abc123')).toBe('sk-abc123')
    expect(normalizeCanvasApiKey('  sk-abc123  ')).toBe('sk-abc123')
    expect(normalizeCanvasApiKey('   ')).toBe('')
  })
})

describe('buildCanvasChannel', () => {
  const base = {
    baseUrl: 'https://api.example.com/',
    channelName: 'Example',
    tokenName: '画布',
    apiKey: 'sk-test',
    group: '',
  }

  test('keeps one entry per model name and drops unsupported endpoints', () => {
    const channel = buildCanvasChannel({
      ...base,
      models: [
        pricingModel('gpt-image-2.5', ['image-generation']),
        pricingModel('gpt-image-2.5', ['image-generation']),
        pricingModel('text-embedding', ['embeddings']),
        pricingModel('gpt-4o', ['openai']),
      ],
    })

    expect(channel.groups[0].models.map((model) => model.name)).toEqual([
      'gpt-image-2.5',
      'gpt-4o',
    ])
    expect(channel.groups[0].models[0]).toEqual({
      name: 'gpt-image-2.5',
      capability: 'image',
      scriptId: 'openai-image',
    })
    // Text must go through chat completions: the canvas defaults to the
    // responses API, which this gateway only routes for WebSocket traffic.
    expect(channel.groups[0].models[1].scriptId).toBe('openai-chat-text')
  })

  test('routes the gateway video models to the dedicated canvas script', () => {
    const channel = buildCanvasChannel({
      ...base,
      models: [
        pricingModel('wan-3.0', ['openai-video']),
        pricingModel('h3_video', ['openai-video']),
        pricingModel('veo-3', ['openai-video']),
      ],
    })
    const scriptIds = Object.fromEntries(
      channel.groups[0].models.map((model) => [model.name, model.scriptId])
    )

    expect(scriptIds['wan-3.0']).toBe('navo-videos')
    expect(scriptIds['h3_video']).toBe('navo-videos')
    expect(scriptIds['veo-3']).toBe('openai-video')
  })

  test('trusts the model name when the gateway only advertises chat', () => {
    // nano-banana is served as a plain `openai` model on this gateway, so the
    // endpoint list alone would file it under text and break image generation.
    const channel = buildCanvasChannel({
      ...base,
      models: [
        pricingModel('nano-banana-3', ['openai']),
        pricingModel('nano_banana-pro', ['openai', 'gemini']),
        pricingModel('wan-3.0', ['openai']),
        pricingModel('h3_video', ['openai']),
        pricingModel('gpt-4o', ['openai']),
      ],
    })
    const models = Object.fromEntries(
      channel.groups[0].models.map((model) => [
        model.name,
        [model.capability, model.scriptId],
      ])
    )

    expect(models['nano-banana-3']).toEqual(['image', 'openai-image'])
    expect(models['nano_banana-pro']).toEqual(['image', 'openai-image'])
    expect(models['wan-3.0']).toEqual(['video', 'navo-videos'])
    expect(models['h3_video']).toEqual(['video', 'navo-videos'])
    // Chat models keep the text verdict the endpoint list gave them.
    expect(models['gpt-4o']).toEqual(['text', 'openai-chat-text'])
  })

  test('orders image, then video, then text, each alphabetically', () => {
    const channel = buildCanvasChannel({
      ...base,
      models: [
        pricingModel('z-text', ['openai']),
        pricingModel('b-text', ['openai']),
        pricingModel('clip', ['openai-video']),
        pricingModel('paint', ['image-generation']),
      ],
    })

    expect(channel.groups[0].models.map((model) => model.name)).toEqual([
      'paint',
      'clip',
      'b-text',
      'z-text',
    ])
  })

  test('skips models the selected group cannot reach', () => {
    const channel = buildCanvasChannel({
      ...base,
      group: 'vip',
      models: [
        pricingModel('vip-image', ['image-generation'], ['vip']),
        pricingModel('default-image', ['image-generation'], ['default']),
        pricingModel('open-image', ['image-generation']),
      ],
    })

    expect(channel.groups[0].models.map((model) => model.name)).toEqual([
      'open-image',
      'vip-image',
    ])
  })

  test('does not filter models when the token routes across groups', () => {
    // `auto` is a routing chain, not a real group name: filtering by it would
    // silently drop every model and the canvas would come up empty.
    const channel = buildCanvasChannel({
      ...base,
      group: 'auto',
      models: [
        pricingModel('video-only', ['openai-video'], ['✨视频-福利']),
        pricingModel('image-only', ['image-generation'], ['default']),
      ],
    })

    expect(channel.groups[0].models.map((model) => model.name)).toEqual([
      'image-only',
      'video-only',
    ])
  })

  test('builds a single-group channel without a trailing slash', () => {
    const channel = buildCanvasChannel({
      ...base,
      models: [pricingModel('gpt-image-2', ['image-generation'])],
    })

    expect(channel.id).toBe(CANVAS_CHANNEL_ID)
    expect(channel.baseUrl).toBe('https://api.example.com')
    expect(channel.groups).toHaveLength(1)
    expect(channel.groups[0].id).toBe(CANVAS_GROUP_ID)
    expect(channel.groups[0].apiKey).toBe('sk-test')
    // The canvas only shows "已保存，输入新密钥可替换" when this flag is set.
    expect(channel.groups[0].hasApiKey).toBe(true)
    expect(channel.groups[0].name).toBe('画布')
  })

  test('normalizes raw keys without sk- prefix and respects token model limits', () => {
    const channel = buildCanvasChannel({
      ...base,
      apiKey: 'raw-token-body',
      modelLimits: ['gpt-image-2'],
      models: [
        pricingModel('gpt-image-2', ['image-generation']),
        pricingModel('deepseek-chat', ['openai']),
      ],
    })

    expect(channel.groups[0].apiKey).toBe('sk-raw-token-body')
    expect(channel.groups[0].models.map((model) => model.name)).toEqual([
      'gpt-image-2',
    ])
  })

  test('returns no models when the site serves none the canvas can call', () => {
    const channel = buildCanvasChannel({
      ...base,
      models: [pricingModel('text-embedding', ['embeddings'])],
    })

    expect(channel.groups[0].models).toEqual([])
  })
})

describe('encodeCanvasPayload', () => {
  test('round-trips non-ASCII channel names through a URL-safe fragment', () => {
    const channel = buildCanvasChannel({
      baseUrl: 'https://api.example.com',
      channelName: '我的中转站',
      tokenName: '画布',
      apiKey: 'sk-test',
      group: '',
      models: [pricingModel('gpt-image-2', ['image-generation'])],
    })

    const payload = encodeCanvasPayload(channel)

    expect(payload).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(payload).not.toContain('=')
    expect(decodePayload(payload)).toEqual({ v: 1, channel })
  })
})

describe('resolveCanvasSetupUrl', () => {
  test('points at the setup page of the canvas site', () => {
    expect(resolveCanvasSetupUrl('https://canvas.example.com/', 'abc')).toBe(
      'https://canvas.example.com/setup/#abc'
    )
  })

  test('tolerates the address as configured without a trailing slash', () => {
    expect(resolveCanvasSetupUrl(' https://canvas.example.com ', 'abc')).toBe(
      'https://canvas.example.com/setup/#abc'
    )
  })
})
