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
import { render, renderHook, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createJSONStorage } from 'zustand/middleware'

import { useIsSidebarModuleVisible } from '@/hooks/use-sidebar-config'
import { useAuthStore } from '@/stores/auth-store'
import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

import { BentoSpotlight } from '../components/bento-spotlight'
import { ModelCard } from '../components/model-card'
import { ModelCostEstimator } from '../components/model-cost-estimator'
import { PricingSidebar } from '../components/pricing-sidebar'
import { PricingToolbar } from '../components/pricing-toolbar'
import { MODALITIES } from '../constants'
import { getModelSquareModality } from '../lib/catalog-insights'
import { filterByModality } from '../lib/filters'
import type { PricingModel } from '../types'

function makeModel(overrides: Partial<PricingModel> = {}): PricingModel {
  return {
    id: 1,
    model_name: 'gpt-4o',
    vendor_name: 'OpenAI',
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 3,
    enable_groups: ['default', 'vip'],
    group_ratio: { default: 1, vip: 0.8 },
    ...overrides,
  }
}

let queryClient: QueryClient
const originalStorage = useSystemConfigStore.persist.getOptions().storage

beforeEach(() => {
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
    clear: () => storage.clear(),
    key: (index: number) => [...storage.keys()][index] ?? null,
    get length() {
      return storage.size
    },
  })
  useSystemConfigStore.persist.setOptions({
    storage: createJSONStorage(() => localStorage),
  })
  useSystemConfigStore.getState().setConfig({
    currency: { ...DEFAULT_CURRENCY_CONFIG, quotaDisplayType: 'USD' },
  })
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
})

afterEach(() => {
  queryClient.clear()
  useSystemConfigStore
    .getState()
    .setConfig({ currency: { ...DEFAULT_CURRENCY_CONFIG } })
  vi.unstubAllGlobals()
  useSystemConfigStore.persist.setOptions({ storage: originalStorage })
})

describe('model square redesign', () => {
  it('classifies models into modality categories from endpoints, schemas, and names', () => {
    const textModel = makeModel({
      model_name: 'claude-sonnet-4',
      supported_endpoint_types: ['anthropic'],
    })
    const videoModel = makeModel({
      id: 2,
      model_name: 'seedance-2.5',
      supported_endpoint_types: ['openai-video'],
      billing_usage_schema: { seconds: { type: 'number', unit: 'second' } },
    })
    const imageModel = makeModel({
      id: 3,
      model_name: 'flux-pro',
      supported_endpoint_types: ['image-generation'],
    })
    const embedModel = makeModel({
      id: 4,
      model_name: 'text-embedding-3-large',
      supported_endpoint_types: ['embeddings'],
    })
    const audioModel = makeModel({
      id: 5,
      model_name: 'tts-1-hd',
      supported_endpoint_types: [],
    })

    expect(getModelSquareModality(textModel)).toBe(MODALITIES.TEXT)
    expect(getModelSquareModality(videoModel)).toBe(MODALITIES.VIDEO)
    expect(getModelSquareModality(imageModel)).toBe(MODALITIES.IMAGE)
    expect(getModelSquareModality(embedModel)).toBe(MODALITIES.EMBEDDING)
    expect(getModelSquareModality(audioModel)).toBe(MODALITIES.AUDIO)

    // Nano Banana is chat-capable, so only the name tells it apart from text.
    for (const name of [
      'nano-banana-pro',
      'nano-banana-2.1',
      'gemini-nano-banana-2.1',
      'nano_banana_3',
    ]) {
      expect(
        getModelSquareModality(
          makeModel({
            model_name: name,
            supported_endpoint_types: ['image-generation', 'openai'],
          })
        )
      ).toBe(MODALITIES.IMAGE)
    }

    const catalog = [textModel, videoModel, imageModel, embedModel, audioModel]
    expect(filterByModality(catalog, MODALITIES.VIDEO)).toEqual([videoModel])
    expect(filterByModality(catalog, MODALITIES.ALL)).toHaveLength(5)
  })

  it('filters sidebar vendor counts by active modality and shows best-price hint', async () => {
    const user = userEvent.setup()
    const onModalityChange = vi.fn()
    const models = [
      makeModel({
        id: 1,
        model_name: 'gpt-4o',
        vendor_name: 'OpenAI',
        supported_endpoint_types: ['openai'],
      }),
      makeModel({
        id: 2,
        model_name: 'kling-v2',
        vendor_name: 'Kling',
        supported_endpoint_types: ['openai-video'],
      }),
    ]

    render(
      <PricingSidebar
        modalityFilter={MODALITIES.VIDEO}
        onModalityChange={onModalityChange}
        quotaTypeFilter='all'
        endpointTypeFilter='all'
        vendorFilter='all'
        groupFilter='all'
        tagFilter='all'
        onQuotaTypeChange={vi.fn()}
        onEndpointTypeChange={vi.fn()}
        onVendorChange={vi.fn()}
        onGroupChange={vi.fn()}
        onTagChange={vi.fn()}
        vendors={[
          { id: 1, name: 'OpenAI' },
          { id: 2, name: 'Kling' },
        ]}
        groups={['default', 'vip']}
        groupRatios={{ default: 1, vip: 0.8 }}
        tags={[]}
        models={models}
        hasActiveFilters
        onClearFilters={vi.fn()}
      />
    )

    expect(screen.getByRole('button', { name: /^Kling\s*1$/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: /^OpenAI/ })).toBeNull()
    expect(
      screen.getByText('2 groups available · showing best price')
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: /^Text & Chat\s*1$/ }))
    expect(onModalityChange).toHaveBeenCalledWith(MODALITIES.TEXT)
  })

  it('shows cache discount and context chip, switches plugin route pricing, and triggers Playground launch', async () => {
    const user = userEvent.setup()
    const onTryModel = vi.fn()
    const standardModel = makeModel({
      model_name: 'claude-sonnet-4',
      vendor_name: 'Anthropic',
      cache_ratio: 0.1,
      context_length: 200_000,
      supported_endpoint_types: ['anthropic'],
    })

    const { rerender } = render(
      <ModelCard
        model={standardModel}
        onClick={vi.fn()}
        onTryModel={onTryModel}
      />
    )

    expect(screen.getByText('-90%')).toBeVisible()
    expect(screen.getByText('200K')).toBeVisible()

    const multiRouteModel = makeModel({
      model_name: 'claude-opus-4',
      vendor_name: 'Anthropic',
      context_length: 200_000,
      supported_endpoint_types: ['anthropic'],
      billing_plugin_variants: [
        {
          plugin_key: 'route-a',
          plugin_name: 'Route A',
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("base", p * 5 + c * 25)',
          billing_usage_schema: {},
        },
        {
          plugin_key: 'route-b',
          plugin_name: 'Route B',
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("base", p * 8 + c * 32)',
          billing_usage_schema: {},
        },
      ],
    })

    rerender(
      <ModelCard
        model={multiRouteModel}
        onClick={vi.fn()}
        onTryModel={onTryModel}
      />
    )

    await user.click(screen.getByRole('tab', { name: 'Route B' }))
    expect(screen.getByText('$6.4')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Try in Playground' }))
    expect(onTryModel).toHaveBeenCalledWith('claude-opus-4')
  })

  it('renders quick filter pills and modality removal chip in toolbar', async () => {
    const user = userEvent.setup()
    const onTagChange = vi.fn()
    const onModalityChange = vi.fn()

    render(
      <PricingToolbar
        filteredCount={1}
        totalCount={2}
        sortBy='recommended'
        tokenUnit='M'
        showRechargePrice={false}
        viewMode='card'
        modalityFilter={MODALITIES.TEXT}
        onModalityChange={onModalityChange}
        quotaTypeFilter='all'
        endpointTypeFilter='all'
        vendorFilter='all'
        groupFilter='all'
        tagFilter='all'
        onSortChange={vi.fn()}
        onTokenUnitChange={vi.fn()}
        onRechargePriceChange={vi.fn()}
        onViewModeChange={vi.fn()}
        onQuotaTypeChange={vi.fn()}
        onEndpointTypeChange={vi.fn()}
        onVendorChange={vi.fn()}
        onGroupChange={vi.fn()}
        onTagChange={onTagChange}
        vendors={[]}
        groups={['default']}
        tags={['reasoning']}
        models={[
          makeModel({
            tags: 'reasoning,coding',
            supported_endpoint_types: ['openai'],
          }),
        ]}
        hasActiveFilters
        activeFilterCount={1}
        onClearFilters={vi.fn()}
      />
    )

    const quickGroup = screen.getByLabelText('Quick filters')
    await user.click(
      within(quickGroup).getByRole('button', { name: /reasoning/ })
    )
    expect(onTagChange).toHaveBeenCalledWith('reasoning')

    await user.click(
      screen.getByRole('button', { name: 'Modality: Text & Chat · Remove' })
    )
    expect(onModalityChange).toHaveBeenCalledWith(MODALITIES.ALL)
  })

  it('renders BentoSpotlight with flagship and companion cards and supports collapsing', async () => {
    const user = userEvent.setup()
    const onModelClick = vi.fn()
    const models = [
      makeModel({
        id: 1,
        model_name: 'flagship-model',
        description: 'Only in model details',
      }),
      makeModel({ id: 2, model_name: 'companion-model' }),
    ]

    render(
      <QueryClientProvider client={queryClient}>
        <BentoSpotlight
          models={models}
          selectedGroup='vip'
          perfMap={new Map()}
          onModelClick={onModelClick}
          onTryModel={vi.fn()}
        />
      </QueryClientProvider>
    )

    expect(screen.getByText('Featured Spotlight')).toBeVisible()
    expect(screen.queryByText('Only in model details')).toBeNull()
    expect(screen.queryByText(/vip\s*·\s*x0\.8/i)).toBeNull()
    expect(
      screen.getByRole('heading', { name: 'flagship-model' })
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'companion-model' })
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Collapse' }))
    expect(
      screen.queryByRole('heading', { name: 'flagship-model' })
    ).not.toBeInTheDocument()
  })

  it('calculates token and task-usage cost estimates interactively for the active group', async () => {
    const user = userEvent.setup()
    const tokenModel = makeModel({
      model_ratio: 1,
      completion_ratio: 3,
      cache_ratio: 0.1,
      enable_groups: ['default'],
      group_ratio: { default: 1 },
    })

    const { rerender } = render(
      <ModelCostEstimator
        model={tokenModel}
        priceRate={1}
        usdExchangeRate={1}
        tokenUnit='M'
        showRechargePrice={false}
      />
    )

    // 10K input ($2/1M -> $0.02) + 2K output ($6/1M -> $0.012) = $0.032
    expect(screen.getByText('$0.032')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '50%' }))
    // 5K uncached ($0.01) + 5K cached ($0.001) + 2K output ($0.012) = $0.023
    expect(screen.getByText('$0.023')).toBeVisible()

    const videoModel = makeModel({
      model_name: 'seedance-pro',
      enable_groups: ['default'],
      group_ratio: { default: 1 },
      billing_mode: 'tiered_expr',
      billing_expr:
        'u("resolution") == "1080P" ? tier("1080p", u("seconds") * 0.5) : tier("720p", u("seconds") * 0.2)',
      billing_usage_schema: {
        seconds: { type: 'number', unit: 'second' },
        resolution: { enum: ['720P', '1080P'] },
      },
    })

    rerender(
      <ModelCostEstimator
        model={videoModel}
        priceRate={1}
        usdExchangeRate={1}
        tokenUnit='M'
        showRechargePrice={false}
      />
    )

    // Default 5s * $0.2 = $1
    expect(screen.getByText('$1')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '1080P' }))
    // 5s * $0.5 = $2.5
    expect(screen.getByText('$2.5')).toBeVisible()
  })

  it('stretches the card header row so the Details action aligns to the right edge', () => {
    const { container } = render(
      <ModelCard
        model={makeModel({ model_name: 'gpt-4o', vendor_name: 'OpenAI' })}
        onClick={vi.fn()}
      />
    )
    const header = container.querySelector('[data-slot="card-header"]')
    expect(header).toHaveClass('items-stretch')
    const topRow = header?.firstElementChild
    expect(topRow).toHaveClass('w-full', 'justify-between')
    expect(
      screen.queryByRole('button', { name: 'Try in Playground' })
    ).toBeNull()
  })

  it('hides Playground availability when disabled in SidebarModulesAdmin', () => {
    useAuthStore.getState().auth.setUser({ id: 1, username: 'user', role: 1 })
    queryClient.setQueryData(['status'], {
      SidebarModulesAdmin: JSON.stringify({
        chat: { enabled: true, playground: false, chat: true },
      }),
    })
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result, rerender } = renderHook(
      () => useIsSidebarModuleVisible('/playground'),
      { wrapper }
    )
    expect(result.current).toBe(false)

    queryClient.setQueryData(['status'], {
      SidebarModulesAdmin: JSON.stringify({
        chat: { enabled: true, playground: true, chat: true },
      }),
    })
    rerender()
    expect(result.current).toBe(true)
  })
})
