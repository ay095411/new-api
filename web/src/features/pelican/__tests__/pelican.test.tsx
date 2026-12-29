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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'

import { useAuthStore } from '@/stores/auth-store'
import { usePelicanRunStore } from '@/stores/pelican-run-store'

import { getPelicanResults, runPelicanTestStream } from '../api'
import { PelicanPreview } from '../components/pelican-preview'
import { PelicanTest } from '../index'
import { buildPelicanSrcDoc, PELICAN_IFRAME_SANDBOX } from '../lib/sandbox'
import type { PelicanResultsPayload } from '../types'

vi.mock('../api', () => ({
  getPelicanResults: vi.fn(),
  runPelicanTestStream: vi.fn(),
}))

const samplePayload: PelicanResultsPayload = {
  presets: [
    {
      edition: 'classic',
      prompt: 'CLASSIC_PROMPT_TEXT',
      prompt_version: 'classic-v1',
    },
    {
      edition: 'racing',
      prompt: 'RACING_PROMPT_TEXT',
      prompt_version: 'racing-v1',
    },
  ],
  models: [
    {
      model_name: 'gpt-4o',
      vendor_name: 'OpenAI',
      quota_type: 0,
      model_ratio: 1,
      model_price: 0,
      completion_ratio: 1,
      enable_groups: ['default', 'vip'],
      supported_endpoint_types: ['openai'],
    },
    {
      model_name: 'claude-3-7',
      vendor_name: 'Anthropic',
      quota_type: 0,
      model_ratio: 1,
      model_price: 0,
      completion_ratio: 1,
      enable_groups: ['default'],
      supported_endpoint_types: ['anthropic'],
    },
  ],
  results: {
    classic: [
      {
        id: 1,
        model_name: 'gpt-4o',
        edition: 'classic',
        html_content: '<html><head></head><body><svg></svg></body></html>',
        prompt_version: 'classic-v1',
        duration_ms: 1500,
        updated_time: 1700000000,
      },
    ],
    racing: [],
  },
  usable_group: {
    default: 'Default group',
    vip: 'VIP group',
  },
  group_ratio: {
    default: 1,
    vip: 2,
  },
  auto_groups: [],
  authenticated: true,
}

async function renderPelicanPage(initialPath = '/pelican') {
  const rootRoute = createRootRoute()
  const pelicanRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/pelican/',
    component: PelicanTest,
  })
  const signInRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/sign-in',
    component: () => <div>Sign in page</div>,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([pelicanRoute, signInRoute]),
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  await router.load()
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  return Object.assign(router, { unmount: view.unmount })
}

beforeEach(() => {
  vi.clearAllMocks()
  usePelicanRunStore.getState().clearAll()
  vi.mocked(getPelicanResults).mockResolvedValue(samplePayload)
  useAuthStore.setState((state) => ({
    ...state,
    auth: {
      ...state.auth,
      user: {
        id: 1,
        username: 'tester',
        display_name: 'Tester',
        role: 1,
        group: 'default',
      } as never,
    },
  }))
})

describe('pelican sandbox isolation', () => {
  test('injects strict CSP meta into head, hides scrollbars in thumbnail mode, and keeps opaque sandbox', () => {
    const srcDoc = buildPelicanSrcDoc(
      '<!DOCTYPE html><html><head><title>t</title></head><body><svg/></body></html>'
    )
    expect(srcDoc).toContain('http-equiv="Content-Security-Policy"')
    expect(srcDoc).toContain("default-src 'none'")
    expect(srcDoc).not.toContain('overflow:hidden!important')

    const thumbDoc = buildPelicanSrcDoc(
      '<!DOCTYPE html><html><head><title>t</title></head><body><svg/></body></html>',
      { thumbnail: true }
    )
    expect(thumbDoc).toContain('overflow:hidden!important')
    expect(thumbDoc).toContain('http-equiv="Content-Security-Policy"')

    expect(PELICAN_IFRAME_SANDBOX).toBe('allow-scripts')
    expect(PELICAN_IFRAME_SANDBOX).not.toContain('allow-same-origin')

    render(
      <PelicanPreview
        html='<html><body><svg></svg></body></html>'
        title='safe preview'
        lazy={false}
        thumbnail
      />
    )
    const iframe = screen.getByTitle('safe preview')
    expect(iframe).toHaveAttribute('sandbox', 'allow-scripts')
    expect(iframe).toHaveAttribute('referrerpolicy', 'no-referrer')
    expect(iframe).toHaveAttribute('scrolling', 'no')
  })
})

describe('PelicanTest page behavior', () => {
  test('renders read-only prompt, hint, placeholder for untested model, and switches editions', async () => {
    const user = userEvent.setup()
    await renderPelicanPage()

    expect(await screen.findByText('CLASSIC_PROMPT_TEXT')).toBeVisible()
    expect(
      screen.getByText(
        'Focus on wheel rotation, pedal linkage, wing motion, and road movement.'
      )
    ).toBeVisible()
    expect(screen.getByText('No test record yet')).toBeVisible()
    expect(screen.getByTitle('gpt-4o pelican animation preview')).toHaveAttribute(
      'sandbox',
      'allow-scripts'
    )
    // Tested models are sorted before untested models.
    const modelTitles = screen.getAllByText(/^(gpt-4o|claude-3-7)$/)
    expect(modelTitles[0]).toHaveTextContent('gpt-4o')

    await user.click(screen.getByRole('tab', { name: 'Pelican Racing' }))
    expect(await screen.findByText('RACING_PROMPT_TEXT')).toBeVisible()
    expect(
      screen.getByText(
        'Builds on the classic edition with a high-speed riding scene.'
      )
    ).toBeVisible()
    expect(screen.getAllByText('No test record yet')).toHaveLength(2)
  })

  test('confirms quota spend with group selector and keeps previous result on invalid output', async () => {
    const user = userEvent.setup()
    vi.mocked(runPelicanTestStream).mockResolvedValue({
      event: { saved: false, reason: 'invalid_html' },
      needsRefetch: false,
    })

    await renderPelicanPage()
    const retestButton = await screen.findByRole('button', { name: 'Retest' })
    await user.click(retestButton)

    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('Confirm pelican test')).toBeVisible()
    expect(within(dialog).getByLabelText('Test group')).toBeVisible()

    await user.click(
      within(dialog).getByRole('button', { name: 'Confirm & run' })
    )

    await waitFor(() => {
      expect(runPelicanTestStream).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'gpt-4o',
          edition: 'classic',
          group: 'default',
        })
      )
    })

    // Previous valid result remains displayed after a failed/invalid update.
    expect(screen.getByTitle('gpt-4o pelican animation preview')).toBeVisible()
  })

  test('displays thinking progress and keeps run alive across unmount until canceled', async () => {
    const user = userEvent.setup()
    let capturedSignal: AbortSignal | undefined
    let resolveStream:
      | ((value: { event: { saved: false; reason: string }; needsRefetch: false }) => void)
      | undefined

    vi.mocked(runPelicanTestStream).mockImplementation((params) => {
      capturedSignal = params.signal
      params.onProgress?.({
        contentChars: 0,
        reasoningChars: 1234,
        phase: 'thinking',
      })
      return new Promise((resolve) => {
        resolveStream = resolve
      })
    })

    const { unmount } = await renderPelicanPage()
    const retestButton = await screen.findByRole('button', { name: 'Retest' })
    await user.click(retestButton)
    const dialog = await screen.findByRole('alertdialog')
    await user.click(
      within(dialog).getByRole('button', { name: 'Confirm & run' })
    )

    expect(await screen.findByText('Thinking...')).toBeVisible()
    expect(screen.getByText('1,234 thinking chars')).toBeVisible()
    expect(capturedSignal?.aborted).toBe(false)

    // Navigating away (unmounting the page) must not cancel the paid run.
    unmount()
    expect(capturedSignal?.aborted).toBe(false)

    // Explicit cancel aborts the in-flight request.
    usePelicanRunStore.getState().cancelRun('classic', 'gpt-4o')
    expect(capturedSignal?.aborted).toBe(true)

    resolveStream?.({
      event: { saved: false, reason: 'request_canceled' },
      needsRefetch: false,
    })
  })
})
