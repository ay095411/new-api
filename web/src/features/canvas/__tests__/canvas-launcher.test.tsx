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
import userEvent from '@testing-library/user-event'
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
    enable_groups: ['default', 'vip'],
    supported_endpoint_types: ['image-generation'],
  },
  {
    id: 2,
    model_name: 'wan-3.0',
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 1,
    enable_groups: ['vip'],
    supported_endpoint_types: ['openai-video'],
  },
  {
    id: 3,
    model_name: 'deepseek-chat',
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 1,
    enable_groups: ['default'],
    supported_endpoint_types: ['openai'],
  },
  {
    id: 4,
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
    usable_group: {
      default: { desc: 'Default', ratio: 1 },
      vip: { desc: 'VIP', ratio: 0.5 },
    },
  } as unknown as Awaited<ReturnType<typeof getPricing>>)
  // Backend /api/token/:id/key returns the raw token body without `sk-`.
  vi.mocked(fetchTokenKey).mockResolvedValue({
    success: true,
    data: { key: 'raw-canvas-key' },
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
  test('lets the user choose an API key and prepends sk- when handing off to setup', async () => {
    const user = userEvent.setup()
    vi.mocked(getApiKeys).mockResolvedValue(
      tokenList([
        canvasToken({ id: 10, name: 'VIP Video', group: 'vip' }),
        canvasToken({ id: 11, name: '画布', group: 'default' }),
      ])
    )

    render(<CanvasLauncher />)

    const dedicatedOption = await screen.findByRole('radio', { name: /画布/ })
    expect(dedicatedOption).toHaveAttribute('aria-checked', 'true')
    expect(replace).not.toHaveBeenCalled()

    await user.click(screen.getByRole('radio', { name: /VIP Video/ }))
    await user.click(screen.getByRole('button', { name: 'Sync & open canvas' }))

    await waitFor(() => expect(replace).toHaveBeenCalled())
    expect(createApiKey).not.toHaveBeenCalled()
    expect(fetchTokenKey).toHaveBeenCalledWith(10)

    const channel = readChannelFromRedirect()
    expect(channel.baseUrl).toBe('https://api.example.com')
    expect(channel.groups[0].name).toBe('VIP Video')
    expect(channel.groups[0].apiKey).toBe('sk-raw-canvas-key')
    expect(channel.groups[0].models).toEqual([
      { name: 'gpt-image-2', capability: 'image', scriptId: 'openai-image' },
      { name: 'wan-3.0', capability: 'video', scriptId: 'navo-videos' },
    ])
  })

  test('creates a dedicated canvas key on demand and syncs it after confirmation', async () => {
    const user = userEvent.setup()
    vi.mocked(getApiKeys)
      .mockResolvedValueOnce(tokenList([]))
      .mockResolvedValueOnce(tokenList([canvasToken({ id: 12 })]))
    vi.mocked(createApiKey).mockResolvedValue({ success: true, message: '' })

    render(<CanvasLauncher />)

    const syncButton = await screen.findByRole('button', {
      name: 'Sync & open canvas',
    })
    expect(syncButton).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Create canvas key' }))
    expect(await screen.findByRole('radio', { name: /画布/ })).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(createApiKey).toHaveBeenCalledTimes(1)

    await user.click(syncButton)
    await waitFor(() => expect(replace).toHaveBeenCalled())
    expect(fetchTokenKey).toHaveBeenCalledWith(12)
    expect(readChannelFromRedirect().groups[0].apiKey).toBe('sk-raw-canvas-key')
  })

  test('supports pasting a manual key without calling fetchTokenKey', async () => {
    const user = userEvent.setup()
    vi.mocked(getApiKeys).mockResolvedValue(tokenList([]))

    render(<CanvasLauncher />)

    await user.click(
      await screen.findByRole('tab', { name: 'Enter key manually' })
    )
    await user.type(screen.getByLabelText('API Key'), 'custom-manual-secret')
    await user.click(screen.getByRole('button', { name: 'Sync & open canvas' }))

    await waitFor(() => expect(replace).toHaveBeenCalled())
    expect(fetchTokenKey).not.toHaveBeenCalled()
    expect(createApiKey).not.toHaveBeenCalled()
    expect(readChannelFromRedirect().groups[0].apiKey).toBe(
      'sk-custom-manual-secret'
    )
  })

  test('opens the canvas directly without overwriting existing setup', async () => {
    const user = userEvent.setup()
    vi.mocked(getApiKeys).mockResolvedValue(
      tokenList([canvasToken({ id: 11 })])
    )

    render(<CanvasLauncher />)

    await user.click(
      await screen.findByRole('button', { name: 'Open canvas directly' })
    )
    expect(replace).toHaveBeenCalledWith('https://canvas.example.com/')
    expect(fetchTokenKey).not.toHaveBeenCalled()
  })

  test('explains the failure instead of redirecting when the token cannot be read', async () => {
    const user = userEvent.setup()
    vi.mocked(getApiKeys).mockResolvedValue(
      tokenList([canvasToken({ id: 13 })])
    )
    vi.mocked(fetchTokenKey).mockResolvedValue({
      success: false,
      message: 'key unavailable',
    })

    render(<CanvasLauncher />)

    await user.click(
      await screen.findByRole('button', { name: 'Sync & open canvas' })
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'key unavailable'
    )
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
