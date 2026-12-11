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
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { createApiKey, fetchTokenKey, getApiKeys } from '@/features/keys/api'
import type { ApiKey, GetApiKeysResponse } from '@/features/keys/types'
import { getPricing } from '@/features/pricing/api'

import { CanvasLauncher } from '..'

const replace = vi.fn()

vi.mock('@/hooks/use-status', () => ({
  useStatus: () => ({
    status: {
      canvas_link: 'https://canvas.example.com/',
      system_name: 'NavoAI',
      server_address: 'https://api.example.com',
    },
  }),
}))

vi.mock('@/features/keys/api', () => ({
  getApiKeys: vi.fn(),
  createApiKey: vi.fn(),
  fetchTokenKey: vi.fn(),
}))

vi.mock('@/features/pricing/api', () => ({
  getPricing: vi.fn(),
}))

const pricingModels = [
  {
    id: 1,
    model_name: 'gpt-image-2',
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 1,
    enable_groups: [],
    supported_endpoint_types: ['image-generation'],
  },
  {
    id: 2,
    model_name: 'deepseek-chat',
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 1,
    enable_groups: [],
    supported_endpoint_types: ['openai'],
  },
  {
    id: 3,
    model_name: 'text-embedding-3',
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 1,
    enable_groups: [],
    supported_endpoint_types: ['embeddings'],
  },
]

function canvasToken(overrides: Partial<ApiKey> & { id: number }): ApiKey {
  return {
    name: '画布',
    key: 'sk-masked',
    status: 1,
    remain_quota: 0,
    used_quota: 0,
    unlimited_quota: true,
    expired_time: -1,
    created_time: 0,
    accessed_time: 0,
    group: '',
    model_limits_enabled: false,
    model_limits: '',
    allow_ips: '',
    allow_user_quota_query: false,
    ...overrides,
  } as ApiKey
}

function tokenList(items: ApiKey[]): GetApiKeysResponse {
  return {
    success: true,
    data: { items, total: items.length, page: 1, page_size: 100 },
  }
}

/** Reads the channel the launcher handed to the canvas setup page. */
function readChannelFromRedirect() {
  const url = replace.mock.calls[0]?.[0]
  expect(typeof url).toBe('string')
  const [base, fragment] = (url as string).split('/setup/#')
  expect(base).toBe('https://canvas.example.com')
  const base64 = fragment.replaceAll('-', '+').replaceAll('_', '/')
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return JSON.parse(new TextDecoder().decode(bytes)).channel
}

beforeEach(() => {
  replace.mockReset()
  vi.mocked(getPricing).mockResolvedValue({
    success: true,
    data: pricingModels,
  } as unknown as Awaited<ReturnType<typeof getPricing>>)
  vi.mocked(fetchTokenKey).mockResolvedValue({
    success: true,
    data: { key: 'sk-canvas' },
  })
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...window.location, replace, href: 'http://localhost/canvas' },
  })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('CanvasLauncher', () => {
  test('reuses an existing canvas token and hands the channel to the setup page', async () => {
    vi.mocked(getApiKeys).mockResolvedValue(
      tokenList([canvasToken({ id: 11 })])
    )
    vi.mocked(createApiKey).mockResolvedValue({ success: true, message: '' })

    render(<CanvasLauncher />)

    await waitFor(() => expect(replace).toHaveBeenCalled())
    expect(createApiKey).not.toHaveBeenCalled()
    expect(fetchTokenKey).toHaveBeenCalledWith(11)

    const channel = readChannelFromRedirect()
    expect(channel.baseUrl).toBe('https://api.example.com')
    expect(channel.groups[0].apiKey).toBe('sk-canvas')
    // Only the endpoints the canvas can drive survive.
    expect(
      channel.groups[0].models.map((model: { name: string }) => model.name)
    ).toEqual(['gpt-image-2', 'deepseek-chat'])
  })

  test('creates the token first when the user has none usable, then reads it back', async () => {
    vi.mocked(getApiKeys)
      .mockResolvedValueOnce(tokenList([]))
      .mockResolvedValueOnce(tokenList([canvasToken({ id: 12 })]))
    vi.mocked(createApiKey).mockResolvedValue({ success: true, message: '' })

    render(<CanvasLauncher />)

    await waitFor(() => expect(replace).toHaveBeenCalled())
    // The create endpoint only acknowledges the write, so the token has to be
    // read back from the list before its plaintext key can be fetched.
    expect(createApiKey).toHaveBeenCalledTimes(1)
    expect(getApiKeys).toHaveBeenCalledTimes(2)
    expect(fetchTokenKey).toHaveBeenCalledWith(12)
    expect(readChannelFromRedirect().groups[0].apiKey).toBe('sk-canvas')
  })

  test('explains the failure instead of redirecting when the token cannot be read', async () => {
    vi.mocked(getApiKeys).mockResolvedValue(
      tokenList([canvasToken({ id: 13 })])
    )
    vi.mocked(fetchTokenKey).mockResolvedValue({
      success: false,
      message: 'key unavailable',
    })

    render(<CanvasLauncher />)

    expect(
      await screen.findByText('Could not prepare the canvas')
    ).toBeVisible()
    expect(screen.getByText('key unavailable')).toBeVisible()
    expect(replace).not.toHaveBeenCalled()
  })

  test('stops before touching any API when the site has no canvas address', async () => {
    vi.doMock('@/hooks/use-status', () => ({
      useStatus: () => ({ status: { canvas_link: '' } }),
    }))

    vi.resetModules()
    const { CanvasLauncher: LauncherWithoutCanvas } = await import('..')
    render(<LauncherWithoutCanvas />)

    expect(
      await screen.findByText('Canvas address is not configured')
    ).toBeVisible()
    expect(getApiKeys).not.toHaveBeenCalled()
  })
})
