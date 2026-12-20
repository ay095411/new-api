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
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createJSONStorage } from 'zustand/middleware'

import { api } from '@/lib/api'
import { formatModelCardTags, parseModelCardTags } from '@/lib/model-card-tags'
import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

import { CachedPriceCell } from '../components/cached-price-cell'
import { ModelCard } from '../components/model-card'
import { ModelCardGrid } from '../components/model-card-grid'
import type { PricingModel } from '../types'

function pricingModel(overrides: Partial<PricingModel> = {}): PricingModel {
  return {
    id: 1,
    model_name: 'example-model',
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 3,
    enable_groups: ['default', 'premium'],
    group_ratio: { default: 1, premium: 3 },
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
  vi.useRealTimers()
  vi.unstubAllGlobals()
  useSystemConfigStore.persist.setOptions({ storage: originalStorage })
})

describe('model cards', () => {
  it('gives long model IDs two lines and keeps details and copy actions independent', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    const model = pricingModel({
      model_name: 'provider/extra-long-video-generation-model-2026',
      supported_endpoint_types: ['openai-video'],
    })
    render(<ModelCard model={model} onClick={onClick} featured />)
    const title = screen.getByRole('heading', { name: model.model_name })
    expect(title).toHaveClass('line-clamp-2', 'wrap-anywhere')
    const heading = title.closest('.model-card-heading')
    expect(heading).toHaveClass('flex-nowrap', 'justify-between')
    const actions = screen
      .getByRole('button', { name: 'Copy model name' })
      .closest<HTMLDivElement>('.model-card-actions')
    expect(heading).toContainElement(actions)
    expect(actions).toHaveClass('flex-nowrap', 'shrink-0')
    expect(actions).toContainElement(
      screen.getByRole('button', { name: 'View model details' })
    )
    expect(screen.getByRole('group', { name: 'Tags' })).toHaveTextContent(
      'Featured'
    )
    expect(title.closest('[data-slot="card"]')).toHaveAttribute(
      'data-modality',
      'video'
    )
    await user.click(screen.getByRole('button', { name: 'Copy model name' }))
    expect(onClick).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'View model details' }))
    expect(onClick).toHaveBeenCalledWith(model.model_name)
  })

  it('shows separate generic and image cache prices including a free image cache', () => {
    render(
      <CachedPriceCell
        model={pricingModel({
          billing_mode: 'tiered_expr',
          billing_expr:
            'tier("standard", p * 5 + cr * 1.25 + img * 8 + img_cr * 0 + c * 30)',
        })}
        options={{ tokenUnit: 'M' }}
      />
    )
    expect(screen.getByText('Cache Read').parentElement).toHaveTextContent(
      '$1.25'
    )
    expect(screen.getByText('Image Cache').parentElement).toHaveTextContent(
      '$0'
    )
  })
  it('shows fixed prices per request in both token display units', () => {
    const model = pricingModel({
      billing_mode: 'tiered_expr',
      billing_expr: 'tier("request", fixed(0.01))',
    })
    const { rerender } = render(
      <ModelCard model={model} onClick={vi.fn()} tokenUnit='K' />
    )
    expect(screen.getByText('$0.01')).toBeVisible()
    expect(screen.getByText('/ request')).toBeVisible()
    rerender(<ModelCard model={model} onClick={vi.fn()} tokenUnit='M' />)
    expect(screen.getByText('$0.01')).toBeVisible()
    expect(screen.queryByText('/ 1M')).not.toBeInTheDocument()
  })
  it('updates the current time tier at a minute boundary and after returning to the page', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-07T08:59:59+08:00'))
    const model = pricingModel({
      billing_mode: 'tiered_expr',
      billing_expr:
        'hour("Asia/Shanghai") >= 9 && hour("Asia/Shanghai") < 12 ? tier("peak", p * 3 + c * 9) : tier("off_peak", p * 1.5 + c * 4.5)',
    })
    render(<ModelCard model={model} onClick={vi.fn()} tokenUnit='M' />)
    expect(screen.getByText('Current period price')).toBeVisible()
    expect(screen.getByText('$1.5')).toBeVisible()
    act(() => vi.advanceTimersByTime(1000))
    expect(screen.getByText('$3')).toBeVisible()
    act(() => {
      vi.setSystemTime(new Date('2026-09-07T12:00:00+08:00'))
      fireEvent(document, new Event('visibilitychange'))
    })
    expect(screen.getByText('$1.5')).toBeVisible()
  })

  it('copies the complete long model name without opening details', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    const name = 'provider/model-with-a-long-name-and-a-version-suffix-20260906'
    render(
      <ModelCard model={pricingModel({ model_name: name })} onClick={onClick} />
    )
    expect(screen.getByRole('heading', { name })).toHaveAttribute('title', name)
    await user.click(screen.getByRole('button', { name: 'Copy model name' }))
    expect(await navigator.clipboard.readText()).toBe(name)
    expect(onClick).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Details' }))
    expect(onClick).toHaveBeenCalledOnce()
    expect(onClick).toHaveBeenCalledWith(name)
  })

  it('shows missing values without placeholder bars when metrics are unavailable', () => {
    render(<ModelCard model={pricingModel()} onClick={vi.fn()} />)
    const metrics = screen.getByLabelText(
      'Performance metrics for the last 24 hours'
    )
    expect(within(metrics).getByText('—')).toBeVisible()
    expect(within(metrics).queryByText('Latency short')).toBeNull()
    expect(within(metrics).queryByText('TPS')).toBeNull()
    expect(within(metrics).queryByText(/100/)).not.toBeInTheDocument()
    const statusStrip = within(metrics).getByRole('img', {
      name: 'No performance data available',
    })
    expect(statusStrip).toHaveAttribute('data-samples', '0')
    expect(statusStrip.children).toHaveLength(1)
    const emptyStrip = within(statusStrip).getByTestId('perf-empty-strip')
    expect(emptyStrip).toBeVisible()
    expect(emptyStrip).toHaveClass('h-full', 'rounded-sm')
    expect(emptyStrip).not.toHaveClass('border-dashed')
    expect(screen.queryByText('No description available.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Details' })).toBeEnabled()
  })

  it('draws one bar per status sample, coloured by its success rate', () => {
    render(
      <ModelCard
        model={pricingModel()}
        onClick={vi.fn()}
        perf={{
          avg_latency_ms: 1200,
          avg_tps: 42,
          success_rate: 50,
          recent_success_series: [
            { ts: 3600, success_rate: 100 },
            { ts: 18000, success_rate: 0 },
          ],
        }}
      />
    )
    const statusStrip = screen.getByRole('img', {
      name: 'Success rate',
    })
    expect(statusStrip).toHaveAttribute('data-series', '100,0')
    expect(statusStrip).toHaveClass('grid')
    expect(statusStrip).toHaveStyle({
      gridTemplateColumns: 'repeat(24, minmax(0, 1fr))',
    })
    const bars = [...statusStrip.children]
    expect(bars).toHaveLength(2)
    expect(bars[0]).toHaveClass('bg-emerald-500', 'h-full')
    expect(bars[0]).not.toHaveClass('flex-1')
    expect(bars[1]).toHaveClass('bg-red-500', 'h-full')
    expect(bars[1]).not.toHaveClass('flex-1')
  })

  it('shows matching status dot and text severity colour when availability is critical or degraded', () => {
    const { rerender } = render(
      <ModelCard
        model={pricingModel()}
        onClick={vi.fn()}
        perf={{
          avg_latency_ms: 2,
          avg_tps: 0,
          success_rate: 0,
          recent_success_series: [{ ts: 3600, success_rate: 0 }],
        }}
      />
    )
    const metrics = screen.getByLabelText(
      'Performance metrics for the last 24 hours'
    )
    expect(within(metrics).getByText('0.00%')).toHaveClass('text-red-600')
    expect(
      within(metrics)
        .getByText('24h success rate')
        .parentElement?.querySelector('.bg-red-500')
    ).toBeInTheDocument()

    rerender(
      <ModelCard
        model={pricingModel()}
        onClick={vi.fn()}
        perf={{
          avg_latency_ms: 400,
          avg_tps: 20,
          success_rate: 80,
          recent_success_series: [{ ts: 3600, success_rate: 80 }],
        }}
      />
    )
    expect(within(metrics).getByText('80.00%')).toHaveClass('text-amber-600')
    expect(
      within(metrics)
        .getByText('24h success rate')
        .parentElement?.querySelector('.bg-amber-500')
    ).toBeInTheDocument()
  })

  it('shows server history for idle models while preserving the current window metrics', async () => {
    const request = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        success: true,
        data: {
          models: [
            {
              model_name: 'active-model',
              avg_latency_ms: 1200,
              avg_tps: 42,
              success_rate: 99.8,
              recent_success_series: [{ ts: 7200, success_rate: 0 }],
            },
          ],
          recent_success_series: {
            'active-model': [{ ts: 3600, success_rate: 100 }],
            'idle-model': [
              { ts: 3600, success_rate: 0 },
              { ts: 7200, success_rate: 100 },
            ],
          },
        },
      },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <ModelCardGrid
          models={[
            pricingModel({ model_name: 'active-model' }),
            pricingModel({ id: 2, model_name: 'idle-model' }),
          ]}
          onModelClick={vi.fn()}
        />
      </QueryClientProvider>
    )
    await screen.findByText('99.80%')
    expect(request).toHaveBeenCalledWith('/api/perf-metrics/summary', {
      params: { hours: 24, recent_model: ['active-model', 'idle-model'] },
      paramsSerializer: { indexes: null },
    })
    const [active, idle] = screen.getAllByLabelText(
      'Performance metrics for the last 24 hours'
    )
    expect(within(active).getByText('1.20s')).toBeVisible()
    const activeBars = [
      ...within(active).getByRole('img', { name: 'Success rate' }).children,
    ]
    expect(activeBars).toHaveLength(1)
    expect(activeBars[0]).toHaveClass('bg-emerald-500')
    const samples = within(idle).getByRole('img', {
      name: 'Success rate',
    })
    expect(samples).toHaveAttribute('data-series', '0,100')
    const idleBars = [...samples.children]
    expect(idleBars).toHaveLength(2)
    expect(idleBars[0]).toHaveClass('bg-red-500')
    expect(idleBars[1]).toHaveClass('bg-emerald-500')
    expect(within(idle).getByText('—')).toBeVisible()
    expect(within(idle).queryByText('Latency short')).toBeNull()
    expect(within(idle).queryByText('TPS')).toBeNull()
  })

  it('keeps group, endpoint and colored tag badges with their own metadata', () => {
    const groups = ['default-with-a-long-group-name', 'premium', 'internal']
    const endpoints = ['openai-response', 'openai', 'claude', 'gemini', 'jina']
    const tags = [
      'video-generation',
      'high-resolution',
      'fast',
      'batch',
      'hd',
      'pro',
    ]
    render(
      <ModelCard
        model={pricingModel({
          enable_groups: groups,
          supported_endpoint_types: endpoints,
          tags: `${tags.join(',')},@mc1:~~~~~~purple+green`,
        })}
        onClick={vi.fn()}
      />
    )

    const groupChip = screen.getByText('Groups').parentElement
    const endpointChip = screen.getByText('Endpoints').parentElement
    if (!groupChip || !endpointChip) {
      throw new Error('Expected labeled group and endpoint chips')
    }
    expect(groupChip).toHaveAttribute('title', groups.join(', '))
    expect(within(groupChip).getByText(groups[0])).toBeVisible()
    expect(within(groupChip).getByText('+2')).toBeVisible()
    expect(endpointChip).toHaveAttribute('title', endpoints.join(', '))
    expect(
      within(endpointChip).getByText('openai-response, openai')
    ).toBeVisible()
    expect(within(endpointChip).getByText('+3')).toBeVisible()

    const tagGroup = screen.getByRole('group', { name: 'Tags' })
    expect(within(tagGroup).getByText('video-generation')).toHaveClass(
      'text-purple-700'
    )
    expect(within(tagGroup).getByText('high-resolution')).toHaveClass(
      'text-emerald-700'
    )
    expect(within(tagGroup).getByText('pro')).toBeVisible()
    expect(
      within(screen.getByRole('group', { name: 'Pricing' })).getByText(
        'Token-based'
      )
    ).toBeVisible()
  })

  it('omits metadata fields when the model has no groups, endpoints or tags', () => {
    render(
      <ModelCard
        model={pricingModel({ enable_groups: [] })}
        onClick={vi.fn()}
      />
    )
    expect(screen.queryByText('Groups')).not.toBeInTheDocument()
    expect(screen.queryByText('Endpoints')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('group', { name: 'Tags' })
    ).not.toBeInTheDocument()
  })

  it.each([
    { success_rate: 0, expected: '0.00%' },
    { success_rate: 99.8, expected: '99.80%' },
    { success_rate: Number.NaN, expected: '—' },
  ])(
    'shows $expected for the reported request success rate $success_rate',
    ({ success_rate, expected }) => {
      render(
        <ModelCard
          model={pricingModel()}
          onClick={vi.fn()}
          perf={{ avg_latency_ms: 1200, avg_tps: 42, success_rate }}
        />
      )
      const metrics = screen.getByLabelText(
        'Performance metrics for the last 24 hours'
      )
      expect(within(metrics).getAllByText(expected)[0]).toBeVisible()
      expect(within(metrics).getByText('24h success rate')).toBeVisible()
      expect(within(metrics).getByText('1.20s')).toBeVisible()
      expect(within(metrics).getByText('42.0t/s')).toBeVisible()
    }
  )

  it('keeps group and recharge pricing correct when changing the token unit, including a free cache price', () => {
    const props = {
      model: pricingModel({ cache_ratio: 0 }),
      onClick: vi.fn(),
      selectedGroup: 'premium',
      showRechargePrice: true,
      priceRate: 3,
      usdExchangeRate: 6,
    }
    const { rerender } = render(<ModelCard {...props} tokenUnit='M' />)
    expect(
      screen.getByRole('group', { name: 'Pricing' })
    ).not.toHaveTextContent(/premium|x3/)
    expect(screen.getByText('Input').parentElement).toHaveTextContent(
      /\$3\s*\/\s*1M/
    )
    expect(screen.getByText('Output').parentElement).toHaveTextContent(
      /\$9\s*\/\s*1M/
    )
    expect(screen.getByText('Cached').parentElement).toHaveTextContent(
      /\$0\s*\/\s*1M/
    )
    rerender(<ModelCard {...props} tokenUnit='K' />)
    expect(screen.getByText('Input').parentElement).toHaveTextContent(
      /\$0.003\s*\/\s*1K/
    )
    expect(screen.getByText('Output').parentElement).toHaveTextContent(
      /\$0.009\s*\/\s*1K/
    )
    expect(screen.getByText('Cached').parentElement).toHaveTextContent(
      /\$0\s*\/\s*1K/
    )
  })

  it('keeps its vendor neon outline when hovered', async () => {
    const model = pricingModel({ model_name: 'gpt-4o' })
    render(<ModelCard model={model} onClick={vi.fn()} />)
    const card = screen
      .getByRole('heading', { name: 'gpt-4o' })
      .closest('[data-slot="card"]')
    if (!(card instanceof HTMLElement)) {
      throw new Error('Card element is missing')
    }
    expect(card).toHaveClass('bg-card', 'ring-1', 'rounded-lg')
    expect(card).toHaveStyle({
      outline: '1px solid #00bb7f59',
      boxShadow: '0 0 12px -3px #00bb7f40',
    })
    await userEvent.setup().hover(card)
    expect(card).toHaveStyle({
      outline: '1px solid #00bb7f59',
      boxShadow: '0 0 12px -3px #00bb7f40',
    })
    expect(card).not.toHaveClass(
      'hover:ring-primary/45',
      'hover:shadow-black/5',
      'hover:shadow-lg'
    )
  })

  it('shows a per-request price with the selected group and recharge multiplier without a token unit', () => {
    render(
      <ModelCard
        model={pricingModel({ quota_type: 1, model_price: 0.4 })}
        onClick={vi.fn()}
        selectedGroup='premium'
        showRechargePrice
        priceRate={3}
        usdExchangeRate={6}
        tokenUnit='K'
      />
    )
    expect(screen.getByText(/\$0.6/).parentElement).toHaveTextContent(
      /\$0.6\s*\/\s*request/
    )
    expect(screen.queryByText(/1K|1M/)).not.toBeInTheDocument()
    expect(screen.getAllByText('Per Request')).toHaveLength(1)
    expect(screen.queryByText('Per-request')).not.toBeInTheDocument()
  })

  it('preserves expression prices and makes the selected token unit explicit', () => {
    render(
      <ModelCard
        model={pricingModel({
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("base", p * 3 + c * 15)',
        })}
        onClick={vi.fn()}
        tokenUnit='K'
        selectedGroup='premium'
        showRechargePrice
        priceRate={3}
        usdExchangeRate={6}
      />
    )
    expect(screen.getByText('Input').parentElement).toHaveTextContent(
      /\$0.0045\s*\/\s*1K/
    )
    expect(screen.getByText('Output').parentElement).toHaveTextContent(
      /\$0.0225\s*\/\s*1K/
    )
  })

  it('shows the cache read price of an expression model after its input and output prices', () => {
    render(
      <ModelCard
        model={pricingModel({
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("base", p * 0.15 + c * 0.6 + cr * 0.003)',
        })}
        onClick={vi.fn()}
        tokenUnit='M'
        selectedGroup='default'
      />
    )
    expect(screen.getByText('Input').parentElement).toHaveTextContent(
      /\$0.15\s*\/\s*1M/
    )
    expect(screen.getByText('Output').parentElement).toHaveTextContent(
      /\$0.6\s*\/\s*1M/
    )
    expect(screen.getByText('Cache Read').parentElement).toHaveTextContent(
      /\$0.003\s*\/\s*1M/
    )
  })

  it('shows the cache read price once when a plugin provider already lists it as a main price', () => {
    render(
      <ModelCard
        model={pricingModel({
          billing_plugin_variants: [
            {
              plugin_key: 'alpha',
              plugin_name: 'Alpha',
              billing_mode: 'tiered_expr',
              billing_expr: 'tier("base", p * 1 + c * 2 + cr * 0.5)',
              billing_usage_schema: {},
            },
          ],
        })}
        onClick={vi.fn()}
        tokenUnit='M'
        selectedGroup='default'
      />
    )
    expect(screen.getAllByText('Cache Read')).toHaveLength(1)
  })

  it('shows the cache read price of an expression model that prices nothing else', () => {
    render(
      <ModelCard
        model={pricingModel({
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("base", cr * 0.5)',
        })}
        onClick={vi.fn()}
        tokenUnit='M'
        selectedGroup='default'
      />
    )
    expect(screen.getByText('Cache Read').parentElement).toHaveTextContent(
      /\$0.5\s*\/\s*1M/
    )
  })

  it('keeps task price ranges in their actual usage unit instead of the selected token unit', () => {
    render(
      <ModelCard
        model={pricingModel({
          billing_mode: 'tiered_expr',
          billing_expr:
            'u("mode") == "pro" ? tier("pro", u("seconds") * 0.8) : tier("std", u("seconds") * 0.4)',
          billing_usage_schema: {
            seconds: { type: 'number', unit: 'second' },
            mode: { enum: ['std', 'pro'] },
          },
        })}
        onClick={vi.fn()}
        tokenUnit='K'
      />
    )
    expect(screen.getByText(/0.4.*0.8/)).toHaveTextContent(/0.4 – \$0.8/)
    expect(screen.getByText(/^\/\s*s$/)).toBeVisible()
    expect(screen.queryByText(/1K|1M/)).not.toBeInTheDocument()
  })

  it('hides a task usage price left at zero while another usage price is set', () => {
    render(
      <ModelCard
        model={pricingModel({
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("base", u("count") * 0 + u("seconds") * 0.7)',
          billing_usage_schema: {
            count: {
              type: 'number',
              unit: 'count',
              description: { en: 'Per-task price' },
            },
            seconds: {
              type: 'number',
              unit: 'second',
              description: { en: 'Video generation unit price' },
            },
          },
        })}
        onClick={vi.fn()}
      />
    )
    expect(screen.getByText('Video generation unit price')).toBeVisible()
    expect(screen.queryByText('Per-task price')).not.toBeInTheDocument()
  })

  it('does not show the tier name of a single-tier task price', () => {
    render(
      <ModelCard
        model={pricingModel({
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("base", u("seconds") * 0.4)',
          billing_usage_schema: { seconds: { type: 'number', unit: 'second' } },
        })}
        onClick={vi.fn()}
      />
    )
    expect(screen.getByText(/^\$0\.4$/)).toBeVisible()
    expect(screen.queryByText('(base)')).not.toBeInTheDocument()
  })

  it('shows the unconfigured usage message without inventing a token price', () => {
    render(
      <ModelCard
        model={pricingModel({
          billing_usage_schema: { seconds: { type: 'number', unit: 'second' } },
        })}
        onClick={vi.fn()}
      />
    )
    expect(
      screen.getByText('Usage-based billing · price not configured')
    ).toBeVisible()
    expect(screen.queryByText('Input')).not.toBeInTheDocument()
  })

  it('shows a spaced task token range with its unit when an example price is present', () => {
    render(
      <ModelCard
        model={pricingModel({
          billing_mode: 'tiered_expr',
          billing_expr:
            'u("mode") == "pro" ? tier("pro", u("tokens") * 70 / 1000000) : tier("std", u("tokens") * 42 / 1000000)',
          billing_usage_schema: {
            tokens: { type: 'number', unit: 'token' },
            mode: { enum: ['std', 'pro'] },
          },
          billing_usage_examples: [
            { label: '480p · 5s', facts: { tokens: 48000, mode: 'std' } },
          ],
        })}
        onClick={vi.fn()}
        tokenUnit='K'
      />
    )
    expect(screen.getByText('$42 – $70').parentElement).toHaveTextContent(
      '$42 – $70 / 1M token'
    )
    expect(screen.getByText(/480p · 5s ≈/)).toBeVisible()
  })

  it('hides the example price note when per-resolution tier prices are already shown on the card', () => {
    render(
      <ModelCard
        model={pricingModel({
          tags: formatModelCardTags({
            tags: [],
            duration: '4~15s',
            images: '9',
            audios: '3',
            videos: '0',
            resolutions: ['768p', '1080p'],
            badges: [],
            cornerBadge: '推荐',
            cardNotice: '传音频时至少 1 张图',
            priceNoteLeft: '按秒计费',
            priceNoteCenter: '不同时长计价',
            priceNoteRight: '参考视频免费',
          }),
          billing_mode: 'tiered_expr',
          billing_expr:
            'u("resolution") == "1080p" ? tier("1080p", u("seconds") * 0.06) : tier("768p", u("seconds") * 0.04)',
          billing_usage_schema: {
            resolution: { enum: ['768p', '1080p'] },
            seconds: { type: 'number', unit: 'second' },
          },
          billing_usage_examples: [
            { label: '5s · 768p', facts: { seconds: 5, resolution: '768p' } },
          ],
        })}
        onClick={vi.fn()}
      />
    )
    expect(screen.getByText('1080p').parentElement).toHaveTextContent(
      '$0.06 / s'
    )
    expect(screen.getByText('$0.06')).toHaveClass(
      'text-[12px]',
      'whitespace-nowrap'
    )
    expect(screen.getByText('$0.06').parentElement).toHaveClass(
      'whitespace-nowrap'
    )
    expect(screen.getByText('$0.06').nextElementSibling).toHaveClass(
      'text-[10px]',
      'font-normal'
    )
    expect(screen.getByText('768p').parentElement).toHaveTextContent(
      '$0.04 / s'
    )
    expect(screen.getByText('传音频时至少 1 张图')).toBeVisible()
    expect(screen.queryByText(/5s · 768p ≈/)).not.toBeInTheDocument()
  })

  it('truncates card notice to a single line and reveals full text on hover', async () => {
    const user = userEvent.setup()
    const longNotice =
      '2-16秒，可过人脸，支持自定义音频与多图参考，超长提示文本默认单行省略'
    render(
      <ModelCard
        model={pricingModel({
          tags: formatModelCardTags({
            tags: [],
            duration: '2~16',
            images: '10',
            audios: '3',
            videos: '0',
            resolutions: ['480p', '720p'],
            badges: [],
            cardNotice: longNotice,
          }),
        })}
        onClick={vi.fn()}
      />
    )
    const noticeText = screen.getByText(longNotice)
    expect(noticeText).toHaveClass('truncate')
    expect(noticeText).not.toHaveClass('line-clamp-2')

    await user.hover(noticeText)
    await waitFor(() => {
      const tooltips = screen.getAllByText(longNotice)
      expect(
        tooltips.some(
          (node) => node.closest('[data-slot="tooltip-content"]') !== null
        )
      ).toBe(true)
    })
  })

  it('renders compact spec pills, custom-colored tags, and context specs across all model types', () => {
    const tags =
      '满血,不卡人脸,720P,@mc1:5-30s~30~3~0~720P~Official~purple+green+#3b82f6'
    render(
      <ModelCard
        model={pricingModel({
          tags,
          context_length: 200_000,
          max_output_tokens: 16_000,
          description: '5-30秒 · 参考视频不计费 · 素材合计≤30',
        })}
        onClick={vi.fn()}
      />
    )
    const specs = screen.getByRole('group', {
      name: 'Model card specifications',
    })
    const tagGroup = screen.getByRole('group', { name: 'Tags' })
    expect(specs).toHaveClass('flex-wrap')
    expect(tagGroup).toHaveClass('flex-wrap', 'bg-transparent')
    expect(tagGroup).not.toHaveClass('model-card-pricing')
    expect(screen.getByRole('group', { name: 'Pricing' })).toHaveClass(
      'model-card-pricing'
    )
    expect(specs.firstElementChild).toHaveClass('rounded-sm')
    expect(within(tagGroup).getByText('满血')).toHaveClass('rounded-sm')
    expect(screen.getByRole('group', { name: 'Pricing' })).toHaveClass(
      'rounded-md'
    )
    expect(specs).toHaveTextContent('Img ×30')
    expect(specs).toHaveTextContent('Aud ×3')
    expect(specs).toHaveTextContent('5-30s')
    expect(specs).toHaveTextContent('200K')
    expect(specs).toHaveTextContent('16K')
    expect(specs).toHaveTextContent('Vid ×0')
    expect(within(tagGroup).getByText('满血')).toHaveClass('text-purple-700')
    expect(within(tagGroup).getByText('不卡人脸')).toHaveClass(
      'text-emerald-700'
    )
    expect(within(tagGroup).getByText('720P')).toHaveStyle({
      borderColor: 'rgba(59, 130, 246, 0.38)',
      color: 'rgb(59, 130, 246)',
    })
    expect(within(tagGroup).getByText('Official')).toBeVisible()
    expect(
      screen.queryByText('5-30秒 · 参考视频不计费 · 素材合计≤30')
    ).toBeNull()
    expect(screen.queryByText(/@mc1:/)).toBeNull()
  })

  it('keeps notices separate from descriptions and marks a single paused tier', () => {
    const model = pricingModel({
      description: 'Model details only',
      tags: '@mc1:4-12s~~~~720p~~~~Verified~720P~Left~Middle~$0.32~Short%20notice',
      billing_mode: 'tiered_expr',
      billing_expr: 'tier("base", u("seconds") * 0.32)',
      billing_usage_schema: {
        resolution: { enum: ['480p', '720p'] },
        seconds: { type: 'number', unit: 'second' },
      },
    })
    const { rerender } = render(<ModelCard model={model} onClick={vi.fn()} />)
    expect(screen.queryByText('Model details only')).toBeNull()
    expect(screen.getByText('Verified')).toBeVisible()
    expect(
      screen.getByText('Verified').closest('[title="Verified"]')
    ).toHaveClass('rounded-bl-lg', 'right-0', 'top-0', 'border-b', 'border-l')
    expect(
      screen.getByRole('heading', { name: 'example-model' }).parentElement
        ?.parentElement
    ).not.toHaveClass('pr-32')
    expect(screen.getByText('Short notice')).toBeVisible()
    expect(screen.getByText('Left')).toBeVisible()
    expect(screen.getByText('Middle')).toBeVisible()
    for (const amount of screen.getAllByText('$0.32')) {
      expect(amount).not.toHaveClass('text-emerald-600')
    }
    expect(screen.getByText('Paused')).toBeVisible()
    expect(screen.getAllByText(/Left|Middle/)[0].parentElement).toHaveClass(
      'text-[11px]'
    )
    expect(screen.queryByText('480p')).toBeNull()
    rerender(
      <ModelCard
        model={{
          ...model,
          tags: formatModelCardTags({
            ...parseModelCardTags(),
            cornerBadge: '疯狂星期四',
            cornerBadgeColor: '#ef4444',
          }),
        }}
        onClick={vi.fn()}
      />
    )
    expect(
      screen.getByText('疯狂星期四').closest('[title="疯狂星期四"]')
    ).toHaveStyle({
      borderColor: 'rgba(239, 68, 68, 0.38)',
      backgroundColor: 'rgba(239, 68, 68, 0.12)',
      color: 'rgb(239, 68, 68)',
    })
    rerender(<ModelCard model={{ ...model, tags: '' }} onClick={vi.fn()} />)
    expect(screen.queryByText(/Short notice|Verified|Paused|Middle/)).toBeNull()
    expect(screen.getByText('480p')).toBeVisible()
  })

  it.each([
    ['seconds', 'second', 's'],
    ['video_count', 'count', 'video'],
  ] as const)(
    'shows only configured resolution prices for %s including fallback tiers',
    (field, unit, label) => {
      const model = pricingModel({
        tags: '@mc1:~~~~720p+768p~~~~~768P',
        billing_mode: 'tiered_expr',
        billing_expr: `u("resolution") == "480p" ? tier("low", u("${field}") * 9) : u("resolution") == "768p" ? tier("hd", u("${field}") * 0.5) : tier("base", u("${field}") * 0.2)`,
        billing_usage_schema: {
          resolution: { enum: ['480p', '720p', '768p', '1080p', '2k', '4k'] },
          [field]: { type: 'number', unit, unitLabel: { en: 'video' } },
        },
      })
      const { rerender } = render(
        <ModelCard model={model} selectedGroup='premium' onClick={vi.fn()} />
      )
      expect(screen.getByText('720p').parentElement).toHaveTextContent(
        `$0.6 / ${label}`
      )
      expect(screen.getByText('768p').parentElement).toHaveTextContent(
        `$1.5 / ${label}`
      )
      expect(screen.getByText('768p')).toHaveTextContent('Paused')
      expect(screen.getByText('720p')).not.toHaveTextContent('Paused')
      expect(screen.queryByText(/480p|1080p|\$27/)).toBeNull()
      rerender(
        <ModelCard
          model={{ ...model, tags: '@mc1:~~~~720p~' }}
          onClick={vi.fn()}
        />
      )
      expect(screen.getByText('720p').parentElement).toHaveTextContent(
        `$0.2 / ${label}`
      )
      expect(screen.queryByText('768p')).toBeNull()
    }
  )

  it('shows configured resolutions as price columns when the model has a single unit price', () => {
    const model = pricingModel({
      tags: '按条计费,@mc1:2%7E16~10~3~0~480p+720p+1080p~~b+p~~官方中转~4k~按条计费~不同时长计价~参考视频免费~2-16秒%EF%BC%8C可过人脸~480p=1%2C720p=1%2C1080p=1.2',
      billing_mode: 'tiered_expr',
      billing_expr: 'tier("base", u("video_count") * 1)',
      billing_usage_schema: {
        video_count: {
          type: 'number',
          unit: 'count',
          unitLabel: { en: 'video', zh: '条' },
          description: { en: 'Video generation unit price' },
        },
      },
    })
    render(<ModelCard model={model} onClick={vi.fn()} />)
    const pricing = screen.getByRole('group', { name: 'Pricing' })
    expect(within(pricing).getByText('480p').parentElement).toHaveTextContent(
      '$1 / video'
    )
    expect(within(pricing).getByText('720p').parentElement).toHaveTextContent(
      '$1 / video'
    )
    expect(within(pricing).getByText('1080p').parentElement).toHaveTextContent(
      '$1.2 / video'
    )
    expect(within(pricing).getByText('4k')).toHaveTextContent('Paused')
    expect(pricing).not.toHaveTextContent('视频生成单价')
  })

  it('shows configured resolution prices on dynamic per-call and fixed per-request image models', () => {
    const tags = formatModelCardTags({
      tags: [],
      duration: '',
      images: '',
      audios: '',
      videos: '',
      resolutions: ['1k', '2k', '4k'],
      badges: [],
      priceNoteLeft: '按次计费',
      priceNoteCenter: '价格统一',
      resolutionPrices: '1k=0.02,2k=0.04,4k=0.08',
    })
    const { rerender } = render(
      <ModelCard
        model={pricingModel({
          model_name: 'gpt-image-2',
          tags,
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("request", fixed(0.02))',
        })}
        onClick={vi.fn()}
      />
    )
    const pricing = screen.getByRole('group', { name: 'Pricing' })
    expect(within(pricing).getByText('1k').parentElement).toHaveTextContent(
      '$0.02 / request'
    )
    expect(within(pricing).getByText('2k').parentElement).toHaveTextContent(
      '$0.04 / request'
    )
    expect(within(pricing).getByText('4k').parentElement).toHaveTextContent(
      '$0.08 / request'
    )
    expect(within(pricing).getByText('按次计费')).toBeVisible()
    expect(within(pricing).getByText('价格统一')).toBeVisible()

    rerender(
      <ModelCard
        model={pricingModel({
          model_name: 'fixed-image-model',
          quota_type: 1,
          model_price: 0.02,
          tags,
        })}
        onClick={vi.fn()}
      />
    )
    expect(within(pricing).getByText('1k').parentElement).toHaveTextContent(
      '$0.02 / request'
    )
    expect(within(pricing).getByText('2k').parentElement).toHaveTextContent(
      '$0.04 / request'
    )
    expect(within(pricing).getByText('4k').parentElement).toHaveTextContent(
      '$0.08 / request'
    )
  })

  it('expands a uniform seconds price across all schema resolutions when no filter is set', () => {
    const resolutions = ['480p', '540p', '720p', '768p', '1080p']
    render(
      <ModelCard
        model={pricingModel({
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("base", u("seconds") * 0.3)',
          billing_usage_schema: {
            resolution: { enum: resolutions },
            seconds: { type: 'number', unit: 'second' },
          },
        })}
        onClick={vi.fn()}
      />
    )
    for (const resolution of resolutions) {
      expect(screen.getByText(resolution).parentElement).toHaveTextContent(
        '$0.3 / s'
      )
    }
    expect(screen.queryByRole('group', { name: 'Custom badges' })).toBeNull()
    expect(
      screen.queryByRole('group', { name: 'Model card specifications' })
    ).toBeNull()
  })

  it('shows configured resolution prices in unit order and keeps missing resolutions hidden', () => {
    const base = pricingModel({
      tags: '@mc1:~~~~768p+720p+480p~~~~~~',
      billing_mode: 'tiered_expr',
      billing_expr:
        'u("resolution") == "480p" ? tier("low", u("seconds") * 0.2) : u("resolution") == "720p" ? tier("hd", u("seconds") * 0.5) : u("resolution") == "768p" ? tier("ultra", u("seconds") * 0.8) : tier("base", u("seconds") * 9)',
      billing_usage_schema: {
        resolution: { enum: ['480p', '720p', '768p', '1080p'] },
        seconds: { type: 'number', unit: 'second' },
      },
    })
    const { rerender } = render(<ModelCard model={base} onClick={vi.fn()} />)
    const pricing = screen.getByRole('group', { name: 'Pricing' })
    expect(pricing).toHaveTextContent('480p')
    expect(pricing).toHaveTextContent('720p')
    expect(pricing).toHaveTextContent('768p')
    const rows = within(pricing).getAllByText(/^(480|720|768)p$/u)
    expect(rows.map((row) => row.textContent)).toEqual(['480p', '720p', '768p'])
    expect(rows[0].parentElement).toHaveTextContent('$0.2')
    expect(rows[1].parentElement).toHaveTextContent('$0.5')
    expect(rows[2].parentElement).toHaveTextContent('$0.8')
    expect(screen.queryByText('$9')).toBeNull()
    rerender(
      <ModelCard
        model={{ ...base, billing_mode: 'ratio', billing_expr: undefined }}
        onClick={vi.fn()}
      />
    )
    expect(screen.queryByLabelText('Resolution prices')).toBeNull()
  })

  it('uses manually configured card resolution prices without changing the computed price', () => {
    const base = pricingModel({
      tags: '@mc1:~~~~480p+720p~~~~~~',
      billing_mode: 'tiered_expr',
      billing_expr:
        'u("resolution") == "480p" ? tier("low", u("video_count") * 0.1) : tier("base", u("video_count") * 0.2)',
      billing_usage_schema: {
        resolution: { enum: ['480p', '720p', '1080p'] },
        video_count: {
          type: 'number',
          unit: 'second',
        },
      },
    })
    const { rerender } = render(<ModelCard model={base} onClick={vi.fn()} />)
    const pricing = screen.getByRole('group', { name: 'Pricing' })
    const rows = within(pricing)
    expect(rows.getByText('720p').parentElement).toHaveTextContent('$0.2')
    rerender(
      <ModelCard
        model={{
          ...base,
          tags: '@mc1:~~~~480p+720p~~~~~720p~0.12~~0.3~~480p=0.12%2C720p=0.3',
          resolution_prices: [{ resolution: '720p', price: 0.5 }],
        }}
        onClick={vi.fn()}
      />
    )
    expect(pricing).toHaveTextContent('480p')
    expect(pricing).toHaveTextContent('720p')
    expect(rows.getByText('480p').parentElement).toHaveTextContent('$0.12')
    expect(rows.getByText('720p').parentElement).toHaveTextContent('$0.3')
    expect(rows.getByText('720p').parentElement).toHaveTextContent('Paused')
    expect(screen.queryByText('$0.2')).toBeNull()
  })

  it('shows a configured paused resolution that is absent from the provider schema', () => {
    const model = pricingModel({
      tags: '按条计费,@mc1:4%7E30s~10~0~5~480p+720p~~g~~~1080P~~~~4%7E30秒~480p=1.5%2C720p=1.8',
      billing_mode: 'tiered_expr',
      billing_expr:
        'u("resolution") == "480p" ? tier("480p", u("video_count") * 1.5) : tier("720p", u("video_count") * 1.5)',
      billing_usage_schema: {
        resolution: { enum: ['480p', '720p'] },
        video_count: {
          type: 'number',
          unit: 'count',
          unitLabel: { en: 'video' },
        },
      },
    })
    render(<ModelCard model={model} onClick={vi.fn()} />)
    const pricing = screen.getByRole('group', { name: 'Pricing' })
    expect(pricing).toHaveTextContent('1080P')
    const paused = within(pricing).getByText('1080P')
    expect(paused.parentElement).toHaveTextContent('Paused')
    expect(paused.parentElement?.parentElement).toHaveTextContent('—')
    expect(within(pricing).getByText('480p').parentElement).toHaveTextContent(
      '$1.5'
    )
    expect(within(pricing).getByText('720p').parentElement).toHaveTextContent(
      '$1.8'
    )
    expect(paused.parentElement).not.toHaveTextContent('PausedPaused')
  })

  it('center-aligns labels and values in pricing strip cells, including paused tiers', () => {
    const model = pricingModel({
      tags: '@mc1:~~~~480p+720p~~~~~4k~~~~~480p=1%2C720p=1.2',
      billing_mode: 'tiered_expr',
      billing_expr: 'tier("base", u("video_count") * 1)',
      billing_usage_schema: {
        video_count: {
          type: 'number',
          unit: 'count',
          unitLabel: { en: 'video' },
        },
      },
    })
    render(<ModelCard model={model} onClick={vi.fn()} />)
    const pricing = screen.getByRole('group', { name: 'Pricing' })
    const regularHeader = within(pricing).getByText('480p')
    const regularValue = regularHeader.nextElementSibling
    const pausedHeader = within(pricing).getByText('4k')
    const pausedValue = pausedHeader.nextElementSibling

    expect(regularHeader).toHaveClass('justify-center', 'text-center')
    expect(regularValue).toHaveClass('justify-center', 'text-center')
    expect(pausedHeader).toHaveClass('justify-center', 'text-center')
    expect(pausedValue).toHaveClass('justify-center', 'text-center')
  })

  it('left-aligns single-column pricing strips instead of centering them', () => {
    const model = pricingModel({
      billing_mode: 'tiered_expr',
      billing_expr: 'tier("request", fixed(0.02))',
    })
    render(<ModelCard model={model} onClick={vi.fn()} />)
    const pricing = screen.getByRole('group', { name: 'Pricing' })
    const header = within(pricing).getByText('Per-call')
    const value = header.nextElementSibling

    expect(header).not.toHaveClass('justify-center', 'text-center')
    expect(value).not.toHaveClass('justify-center', 'text-center')
  })

  it('shows the configured fixed request amount rather than its formula on a video card', () => {
    render(
      <ModelCard
        model={pricingModel({
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("base", fixed(1))',
          billing_usage_schema: {
            video_count: { type: 'number', unit: 'count' },
          },
        })}
        onClick={vi.fn()}
      />
    )
    expect(screen.getByText('$1')).toBeVisible()
    expect(screen.getByText('/ request')).toBeVisible()
    expect(screen.queryByText(/fixed\(/)).toBeNull()
  })

  it('hides an unrecognized expression behind the dynamic pricing label', () => {
    const expression =
      'u("seconds") > 30 ? tier("long", u("seconds") * 0.3) : tier("short", u("seconds") * 0.4)'
    render(
      <ModelCard
        model={pricingModel({
          billing_mode: 'tiered_expr',
          billing_expr: expression,
          billing_usage_schema: { seconds: { type: 'number', unit: 'second' } },
        })}
        onClick={vi.fn()}
      />
    )
    expect(screen.getByText('Dynamic Pricing')).toBeVisible()
    expect(screen.queryByText(expression)).toBeNull()
  })

  it('keeps browsing and missing metric values available after the metrics request fails', async () => {
    const request = vi
      .spyOn(api, 'get')
      .mockRejectedValue(new Error('metrics unavailable'))
    const onModelClick = vi.fn()
    render(
      <QueryClientProvider client={queryClient}>
        <ModelCardGrid models={[pricingModel()]} onModelClick={onModelClick} />
      </QueryClientProvider>
    )
    await waitFor(() =>
      expect(
        queryClient.getQueryState([
          'perf-metrics-summary',
          24,
          ['example-model'],
        ])?.status
      ).toBe('error')
    )
    expect(request).toHaveBeenCalledWith('/api/perf-metrics/summary', {
      params: { hours: 24, recent_model: ['example-model'] },
      paramsSerializer: { indexes: null },
    })
    expect(
      within(
        screen.getByLabelText('Performance metrics for the last 24 hours')
      ).getByText('—')
    ).toBeVisible()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Details' }))
    expect(onModelClick).toHaveBeenCalledWith('example-model')
  })

  it('paginates the model cards and disables navigation at both boundaries', async () => {
    const request = vi.spyOn(api, 'get').mockResolvedValue({
      data: { success: true, data: { models: [] } },
    })
    const models = Array.from({ length: 21 }, (_, index) =>
      pricingModel({ id: index + 1, model_name: `model-${index + 1}` })
    )
    const user = userEvent.setup()
    render(
      <QueryClientProvider client={queryClient}>
        <ModelCardGrid models={models} onModelClick={vi.fn()} />
      </QueryClientProvider>
    )
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(20)
    expect(request).toHaveBeenCalledWith('/api/perf-metrics/summary', {
      params: {
        hours: 24,
        recent_model: models.slice(0, 20).map((model) => model.model_name),
      },
      paramsSerializer: { indexes: null },
    })
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'model-21' })).toBeVisible()
    expect(request).toHaveBeenLastCalledWith('/api/perf-metrics/summary', {
      params: { hours: 24, recent_model: ['model-21'] },
      paramsSerializer: { indexes: null },
    })
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Previous page' }))
    expect(screen.getByRole('heading', { name: 'model-1' })).toBeVisible()
  })

  it('switches the card grid to three columns at the xl breakpoint instead of 2xl', () => {
    queryClient.setQueryData(['perf-metrics-summary', 24, ['example-model']], {
      success: true,
      data: { models: [] },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <ModelCardGrid models={[pricingModel()]} onModelClick={vi.fn()} />
      </QueryClientProvider>
    )
    const grid = screen
      .getByRole('heading', { name: 'example-model' })
      .closest('.grid')
    expect(grid).toHaveClass('xl:grid-cols-3')
    expect(grid).not.toHaveClass('2xl:grid-cols-3')
    expect(grid).not.toHaveClass('min-[1440px]:grid-cols-3')
  })

  it('shows only sparse valid samples in chronological order without placeholder bars', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-07T12:00:00.000Z'))
    const currentHourStart = Math.floor(Date.now() / 1000 / 3600) * 3600

    render(
      <ModelCard
        model={pricingModel()}
        onClick={vi.fn()}
        perf={{
          avg_latency_ms: 1200,
          avg_tps: 42,
          success_rate: 100,
          window_start: currentHourStart - 23 * 3600,
          recent_success_series: [
            { ts: currentHourStart, success_rate: 100 },
            { ts: currentHourStart - 5 * 3600, success_rate: 80 },
            { ts: currentHourStart - 3 * 3600, success_rate: 0 },
          ],
        }}
      />
    )

    const chart = screen.getByRole('img', {
      name: 'Success rate',
    })
    expect(chart).toHaveAttribute('data-samples', '3')
    expect(chart).toHaveAttribute('data-series', '80,0,100')
    vi.useRealTimers()
  })

  it('skips invalid samples without inserting gaps or dropping a zero success rate', () => {
    const windowStart = Date.parse('2026-09-07T00:00:00.000Z') / 1000
    render(
      <ModelCard
        model={pricingModel()}
        onClick={vi.fn()}
        perf={{
          avg_latency_ms: 1200,
          avg_tps: 42,
          success_rate: 50,
          window_start: windowStart,
          recent_success_series: [
            { ts: windowStart, success_rate: 100 },
            { ts: windowStart + 3600, success_rate: Number.NaN },
            { ts: windowStart + 2 * 3600, success_rate: -1 },
            { ts: windowStart + 3 * 3600, success_rate: 101 },
            {
              ts: windowStart + 4 * 3600,
              success_rate: Number.POSITIVE_INFINITY,
            },
            { ts: windowStart + 5 * 3600, success_rate: 0 },
            { ts: Number.NaN, success_rate: 100 },
          ],
        }}
      />
    )

    const chart = screen.getByRole('img', {
      name: 'Success rate',
    })
    expect(chart).toHaveAttribute('data-samples', '2')
    expect(chart).toHaveAttribute('data-series', '100,0')
  })

  it('shows the latest 24 valid samples without requiring hourly window metadata or mutating the series', () => {
    const recentSeries = [
      { ts: 0, success_rate: 0 },
      ...Array.from({ length: 24 }, (_, index) => ({
        ts: (index + 1) * 7200,
        success_rate: 100,
      })),
      { ts: 25 * 7200, success_rate: Number.NaN },
    ].reverse()
    const originalSeries = [...recentSeries]
    render(
      <ModelCard
        model={pricingModel()}
        onClick={vi.fn()}
        perf={{
          avg_latency_ms: 1200,
          avg_tps: 42,
          success_rate: 100,
          recent_success_series: recentSeries,
        }}
      />
    )

    const chart = screen.getByRole('img', {
      name: 'Success rate',
    })
    expect(chart).toHaveAttribute('data-samples', '24')
    expect(chart.getAttribute('data-series')).toBe(
      Array.from({ length: 24 }, () => '100').join(',')
    )
    expect(recentSeries).toEqual(originalSeries)
  })

  it.each([undefined, [], [{ ts: 3600, success_rate: Number.NaN }]])(
    'shows an empty state without bars when the series has no valid samples: %j',
    (series) => {
      render(
        <ModelCard
          model={pricingModel()}
          onClick={vi.fn()}
          perf={{
            avg_latency_ms: 1200,
            avg_tps: 42,
            success_rate: 100,
            recent_success_series: series,
          }}
        />
      )

      const statusStrip = screen.getByRole('img', {
        name: 'No performance data available',
      })
      expect(statusStrip).not.toHaveAttribute('data-series')
      expect(statusStrip.querySelector('path')).toBeNull()
    }
  )

  it('shows a single server sample without padding when the browser clock is a day ahead', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-07T12:37:00.000Z'))
    const currentHourStart = Math.floor(Date.now() / 1000 / 3600) * 3600

    render(
      <ModelCard
        model={pricingModel()}
        onClick={vi.fn()}
        perf={{
          avg_latency_ms: 1200,
          avg_tps: 42,
          success_rate: 80,
          window_start: currentHourStart - 47 * 3600,
          recent_success_series: [
            { ts: currentHourStart - 29 * 3600, success_rate: 80 },
          ],
        }}
      />
    )

    const chart = screen.getByRole('img', {
      name: 'Success rate',
    })
    expect(chart).toHaveAttribute('data-samples', '1')
    expect(chart).toHaveAttribute('data-series', '80')
    vi.useRealTimers()
  })
})
