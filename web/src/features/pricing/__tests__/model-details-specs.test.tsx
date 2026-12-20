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
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { formatModelCardTags } from '@/lib/model-card-tags'

import { ModelDetailsContent } from '../components/model-details'
import type { PricingModel } from '../types'

vi.mock('@visactor/react-vchart', () => ({ VChart: () => null }))

const clients: QueryClient[] = []

const specModel: PricingModel = {
  id: 1,
  model_name: 'wan-3.0',
  quota_type: 0,
  model_ratio: 1,
  completion_ratio: 1,
  enable_groups: ['default'],
  supported_endpoint_types: ['openai-video'],
  tags: formatModelCardTags({
    tags: ['按条计费'],
    tagColors: ['green'],
    duration: '4~30s',
    images: '10',
    audios: '0',
    videos: '5',
    resolutions: ['480p', '720p'],
    pausedResolutions: ['720p'],
    badges: [],
    cornerBadge: '官方中转',
    cardNotice: '4~30秒',
    priceNoteLeft: '按条计费',
    priceNoteCenter: '不同时长计价',
    priceNoteRight: '参考视频免费',
    resolutionPrices: '480p=1.5,720p=1.8',
  }),
  billing_mode: 'tiered_expr',
  billing_expr:
    'u("resolution") == "480p" ? tier("480p", u("video_count") * 1.5) : tier("720p", u("video_count") * 1.8)',
  billing_usage_schema: {
    resolution: {
      enum: ['480p', '720p'],
      description: { en: 'Output resolution' },
    },
    video_count: {
      type: 'number',
      unit: 'count',
      unitLabel: { en: 'video' },
      description: { en: 'Video generation unit price' },
    },
  },
}

function renderDetails(model: PricingModel) {
  vi.spyOn(api, 'get').mockResolvedValue({ data: { data: { groups: [] } } })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  clients.push(client)
  render(
    <QueryClientProvider client={client}>
      <ModelDetailsContent
        model={model}
        groupRatio={{ default: 1 }}
        usableGroup={{ default: { desc: '', ratio: 1 } }}
        endpointMap={{}}
        autoGroups={[]}
        priceRate={1}
        usdExchangeRate={1}
        tokenUnit='M'
      />
    </QueryClientProvider>
  )
}

it('keeps the category illustration decorative and long documentation tabs readable on narrow screens', () => {
  renderDetails({ ...specModel, has_doc: true })
  const title = screen.getByRole('heading', {
    level: 1,
    name: specModel.model_name,
  })
  expect(title.closest('header')).toHaveAttribute('data-modality', 'video')
  expect(
    title.closest('header')?.querySelector('.catalog-illustration')
  ).toHaveAttribute('aria-hidden', 'true')
  expect(screen.getByRole('tablist', { name: 'Model details' })).toHaveClass(
    'grid-cols-2',
    '@md/details:grid-cols-4'
  )
  expect(screen.getByRole('tab', { name: 'Performance' })).toHaveClass(
    'whitespace-normal',
    'wrap-anywhere'
  )
})

afterEach(() => {
  cleanup()
  clients.forEach((client) => client.clear())
  clients.length = 0
  vi.restoreAllMocks()
})

it('shows the configured card specifications only with the values that were configured', () => {
  renderDetails(specModel)
  const spec = within(screen.getByRole('region', { name: 'Specification' }))
  expect(spec.getByText('Specification')).toBeVisible()
  expect(
    spec.getByText('Generation time').parentElement?.parentElement
  ).toHaveTextContent('4~30s')
  expect(
    spec.getByText('Reference images').parentElement?.parentElement
  ).toHaveTextContent('10')
  expect(
    spec.getByText('Reference videos').parentElement?.parentElement
  ).toHaveTextContent('5')
  expect(
    spec.getByText('Reference audio').parentElement?.parentElement
  ).toHaveTextContent('Not available')
  expect(spec.getByLabelText('Corner badge: 官方中转')).toHaveTextContent(
    '官方中转'
  )
  expect(spec.getByText('Card notice').parentElement).toHaveTextContent(
    '4~30秒'
  )
  const noteRow = spec.getByText('Note').parentElement
  expect(noteRow).toHaveTextContent('按条计费')
  expect(noteRow).toHaveTextContent('不同时长计价')
  expect(noteRow).toHaveTextContent('参考视频免费')
})

it('marks paused resolutions and formats configured resolution prices with the billing unit', () => {
  renderDetails(specModel)
  const resolutions = screen.getByText('Supported resolutions').parentElement
  expect(resolutions).toHaveTextContent('480p')
  expect(resolutions).toHaveTextContent('720p')
  expect(resolutions).toHaveTextContent('Paused')
  expect(
    within(resolutions as HTMLElement).getByText('Paused')
  ).toBeInTheDocument()

  const prices = screen.getByText('Resolution prices').parentElement
  expect(prices).toHaveTextContent('$1.5')
  expect(prices).toHaveTextContent('$1.8')
  expect(within(prices as HTMLElement).getAllByText('/ video')).toHaveLength(2)
  expect(
    within(prices as HTMLElement).getByText('720p').parentElement
  ).toHaveClass('bg-amber-500/10')
  expect(
    within(prices as HTMLElement).getByText('480p').parentElement
  ).not.toHaveClass('bg-amber-500/10')

  const pricing = within(screen.getByRole('region', { name: 'Pricing' }))
  expect(pricing.getAllByText('$1.5/video').length).toBeGreaterThan(0)
  expect(pricing.getAllByText('$1.8/video').length).toBeGreaterThan(0)
  expect(pricing.getAllByText('$1.8').length).toBeGreaterThan(0)
})

it('applies configured resolution prices in the cost estimator', async () => {
  renderDetails({
    ...specModel,
    tags: formatModelCardTags({
      tags: ['按条计费'],
      tagColors: ['green'],
      duration: '4~30s',
      images: '10',
      audios: '0',
      videos: '5',
      resolutions: ['480p', '720p'],
      pausedResolutions: [],
      badges: [],
      cornerBadge: '官方中转',
      cardNotice: '4~30秒',
      priceNoteLeft: '按条计费',
      priceNoteCenter: '不同时长计价',
      priceNoteRight: '参考视频免费',
      resolutionPrices: '480p=1.5,720p=1.8',
    }),
  })
  expect(screen.getByLabelText('Estimated cost')).toHaveTextContent('$1.5')
  await userEvent.setup().click(screen.getByRole('button', { name: '720p' }))
  expect(screen.getByLabelText('Estimated cost')).toHaveTextContent('$1.8')
})

it('keeps paused-only tiers visible and falls back to model resolution prices', () => {
  const model: PricingModel = {
    ...specModel,
    tags: formatModelCardTags({
      tags: [],
      duration: '',
      images: '',
      audios: '',
      videos: '',
      resolutions: ['480p', '720p'],
      pausedResolutions: ['4k'],
      badges: [],
    }),
    resolution_prices: [
      { resolution: '480p', price: 0.2 },
      { resolution: '720p', price: 0.5 },
    ],
  }
  renderDetails(model)
  const resolutions = screen.getByText('Supported resolutions').parentElement
  expect(resolutions).toHaveTextContent('4k')
  expect(resolutions).toHaveTextContent('Paused')
  const prices = screen.getByText('Resolution prices').parentElement
  expect(prices).toHaveTextContent('$0.2')
  expect(prices).toHaveTextContent('$0.5')
  expect(screen.queryByText('Generation time')).not.toBeInTheDocument()
  expect(screen.queryByText('Corner badge')).not.toBeInTheDocument()
  expect(screen.queryByText('Card notice')).not.toBeInTheDocument()
  expect(screen.queryByText('Note')).not.toBeInTheDocument()
})

it('omits the specification section when no card specifications are configured', () => {
  renderDetails({ ...specModel, tags: '推理,工具', billing_expr: undefined })
  expect(screen.queryByText('Specification')).not.toBeInTheDocument()
  expect(screen.queryByText('Supported resolutions')).not.toBeInTheDocument()
})

it('hides unsupported plugin resolutions from detail breakdown and group pricing tables', () => {
  const fullSchema = {
    resolution: {
      enum: [
        '480p',
        '720p',
        '1080p',
        '1440p',
        '2160p',
        '2k',
        '4k',
        '540p',
        '768p',
        '8k',
      ],
      description: { en: 'Output video resolution' },
    },
    video_count: {
      type: 'number' as const,
      unit: 'count' as const,
      unitLabel: { en: 'video' },
      description: { en: 'Video generation unit price' },
    },
  }
  const tags = formatModelCardTags({
    tags: [],
    duration: '',
    images: '',
    audios: '',
    videos: '',
    resolutions: ['720p', '1080p'],
    badges: [],
  })

  // Case 1: visual editor saved all 10 enum branches.
  renderDetails({
    ...specModel,
    model_name: 'vidu-q4',
    tags,
    billing_usage_schema: fullSchema,
    billing_expr:
      'u("resolution") == "480p" ? tier("480p", u("video_count") * 0.88) : u("resolution") == "720p" ? tier("720p", u("video_count") * 0.88) : u("resolution") == "1080p" ? tier("1080p", u("video_count") * 0.99) : u("resolution") == "1440p" ? tier("1440p", u("video_count") * 0.88) : u("resolution") == "2160p" ? tier("2160p", u("video_count") * 0.88) : u("resolution") == "2k" ? tier("2k", u("video_count") * 0.88) : u("resolution") == "4k" ? tier("4k", u("video_count") * 0.88) : u("resolution") == "540p" ? tier("540p", u("video_count") * 0.88) : u("resolution") == "768p" ? tier("768p", u("video_count") * 0.88) : tier("8k", u("video_count") * 0.88)',
  })

  const pricing = within(screen.getByRole('region', { name: 'Pricing' }))
  expect(pricing.getAllByText(/720p/).length).toBeGreaterThan(0)
  expect(pricing.getAllByText(/1080p/).length).toBeGreaterThan(0)
  expect(pricing.getAllByText('$0.88/video').length).toBeGreaterThan(0)
  expect(pricing.getAllByText('$0.99/video').length).toBeGreaterThan(0)
  for (const hidden of [
    '480p',
    '1440p',
    '2160p',
    '2k',
    '4k',
    '540p',
    '768p',
    '8k',
  ]) {
    expect(pricing.queryByText(new RegExp(`\\b${hidden}\\b`))).toBeNull()
  }

  cleanup()

  // Case 2: compact fallback expression against the same 10-value plugin schema.
  renderDetails({
    ...specModel,
    model_name: 'vidu-q4',
    tags,
    billing_usage_schema: fullSchema,
    billing_expr:
      'u("resolution") == "1080p" ? tier("1080p", u("video_count") * 0.99) : tier("720p", u("video_count") * 0.88)',
  })

  const compactPricing = within(screen.getByRole('region', { name: 'Pricing' }))
  expect(compactPricing.getAllByText(/720p/).length).toBeGreaterThan(0)
  expect(compactPricing.getAllByText(/1080p/).length).toBeGreaterThan(0)
  expect(compactPricing.queryByText('Other cases')).toBeNull()
  expect(compactPricing.queryByText(/480p|1440p|2160p|4k|8k/)).toBeNull()
})

it('shows the Docs tab only when has_doc is true and loads markdown documentation on demand', async () => {
  const user = userEvent.setup()
  const getMock = vi
    .spyOn(api, 'get')
    .mockImplementation(async (url: string) => {
      if (url === '/api/pricing/doc') {
        return {
          data: {
            success: true,
            data: {
              model_name: 'wan-3.0',
              doc: '### Parameters\n\n| Field | Type |\n| --- | --- |\n| `resolution` | string |\n',
            },
          },
        }
      }
      return { data: { data: { groups: [] } } }
    })

  // Without has_doc: 3-tab layout and no Docs tab.
  const withoutDocClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  clients.push(withoutDocClient)
  const { rerender } = render(
    <QueryClientProvider client={withoutDocClient}>
      <ModelDetailsContent
        model={{ ...specModel, has_doc: false }}
        groupRatio={{ default: 1 }}
        usableGroup={{ default: { desc: '', ratio: 1 } }}
        endpointMap={{}}
        autoGroups={[]}
        priceRate={1}
        usdExchangeRate={1}
        tokenUnit='M'
      />
    </QueryClientProvider>
  )
  expect(screen.queryByRole('tab', { name: 'Docs' })).toBeNull()
  expect(screen.getByRole('tablist', { name: 'Model details' })).toHaveClass(
    'grid-cols-3'
  )

  // With has_doc: 4-tab layout; doc is fetched only when user opens Docs tab.
  rerender(
    <QueryClientProvider client={withoutDocClient}>
      <ModelDetailsContent
        model={{ ...specModel, has_doc: true }}
        groupRatio={{ default: 1 }}
        usableGroup={{ default: { desc: '', ratio: 1 } }}
        endpointMap={{}}
        autoGroups={[]}
        priceRate={1}
        usdExchangeRate={1}
        tokenUnit='M'
      />
    </QueryClientProvider>
  )
  expect(screen.getByRole('tablist', { name: 'Model details' })).toHaveClass(
    '@md/details:grid-cols-4'
  )
  expect(getMock).not.toHaveBeenCalledWith(
    '/api/pricing/doc',
    expect.anything()
  )

  await user.click(screen.getByRole('tab', { name: 'Docs' }))
  expect(await screen.findByText('Parameters')).toBeVisible()
  expect(screen.getByText('resolution')).toBeVisible()
  expect(getMock).toHaveBeenCalledWith('/api/pricing/doc', {
    params: { model: 'wan-3.0' },
  })

  const rawDoc =
    '### Parameters\n\n| Field | Type |\n| --- | --- |\n| `resolution` | string |'
  getMock.mockImplementation(async (url: string) => {
    if (url === '/api/pricing/doc') {
      return {
        data: {
          success: true,
          data: { model_name: 'wan-3.0', doc: rawDoc },
        },
      }
    }
    return { data: { data: { groups: [] } } }
  })
  withoutDocClient.clear()
  rerender(
    <QueryClientProvider client={withoutDocClient}>
      <ModelDetailsContent
        model={{ ...specModel, has_doc: true }}
        groupRatio={{ default: 1 }}
        usableGroup={{ default: { desc: '', ratio: 1 } }}
        endpointMap={{}}
        autoGroups={[]}
        priceRate={1}
        usdExchangeRate={1}
        tokenUnit='M'
      />
    </QueryClientProvider>
  )
  await user.click(screen.getByRole('tab', { name: 'Docs' }))
  await screen.findByText('Parameters')
  await user.click(screen.getByRole('button', { name: 'Copy Markdown' }))
  expect(await navigator.clipboard.readText()).toBe(rawDoc)
})
