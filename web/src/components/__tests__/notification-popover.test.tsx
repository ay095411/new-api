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
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18next, { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, expect, it, vi } from 'vitest'

import * as pricingApi from '@/features/pricing/api'
import type { PricingModel } from '@/features/pricing/types'
import zhTW from '@/i18n/locales/zh-TW.json'
import zhCN from '@/i18n/locales/zh.json'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { useNotificationStore } from '@/stores/notification-store'

import { NotificationPopover } from '../notification-popover'

function renderInbox(notice: string, i18n = i18next) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  client.setQueryData(['notice'], { success: true, data: notice })
  client.setQueryData(['pricing-updates', 0, ''], [])
  client.setQueryData(['pricing'], { success: true, data: [], vendors: [] })
  client.setQueryData(STATUS_QUERY_KEY, {
    announcements_enabled: true,
    announcements: [
      {
        id: 7,
        content: '**Updates**',
        extra: 'More information',
        publishDate: new Date(Date.now() - 28 * 86400000).toISOString(),
      },
    ],
  })
  render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <NotificationPopover />
      </I18nextProvider>
    </QueryClientProvider>
  )
  return client
}

afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
  useNotificationStore.setState({
    lastReadNotice: '',
    readAnnouncementKeys: [],
  })
  useNotificationStore.persist.clearStorage()
})

it('clears unread badges only when the relevant tab is viewed and returns focus on close', async () => {
  const user = userEvent.setup()
  renderInbox('Welcome')
  const bell = screen.getByRole('button', { name: 'Notifications' })
  expect(bell).toHaveTextContent('2')
  await user.click(bell)
  expect(await screen.findByText('Welcome')).toBeVisible()
  expect(bell).toHaveTextContent('1')
  const tabs = screen.getByRole('tablist', { name: 'System Announcements' })
  expect(tabs).toBeVisible()
  screen.getByRole('tab', { name: 'Latest announcement' }).focus()
  await user.keyboard('{ArrowRight}')
  expect(
    screen.getByRole('tab', { name: 'Timeline', selected: true })
  ).toHaveFocus()
  expect(screen.getByText('More information')).toBeVisible()
  await waitFor(() => expect(bell).not.toHaveTextContent('1'))
  await user.click(screen.getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(bell).toHaveFocus())
})

it('opens a centered dialog and reads each category independently, including generated updates', async () => {
  const user = userEvent.setup()
  const client = renderInbox('')
  client.setQueryData(STATUS_QUERY_KEY, {
    announcements_enabled: true,
    announcements: [
      { id: 1, content: 'Older release' },
      { id: 2, content: 'New tools', category: 'features' },
      { id: 3, content: 'Service window', category: 'maintenance' },
    ],
  })
  client.setQueryData(
    ['pricing-updates', 0, ''],
    [
      {
        id: 'a',
        category: 'models',
        model_name: 'studio/v2',
        publishDate: '2026-04-01T00:00:00Z',
      },
      {
        id: 'b',
        category: 'prices',
        model_name: 'draw',
        publishDate: '2026-04-02T00:00:00Z',
        unit: 'image',
        before: 0.08,
        after: 0.04,
      },
      {
        id: 'c',
        category: 'prices',
        model_name: 'chat',
        publishDate: '2026-04-03T00:00:00Z',
      },
    ]
  )
  const bell = screen.getByRole('button', { name: 'Notifications' })
  await waitFor(() => expect(bell).toHaveTextContent('6'))
  await user.click(bell)
  expect(
    await screen.findByRole('dialog', { name: 'System Announcements' })
  ).toBeVisible()
  expect(screen.getAllByRole('tab')).toHaveLength(6)
  expect(screen.getByRole('tablist')).toHaveClass(
    'grid-cols-2',
    'min-[420px]:grid-cols-3'
  )
  expect(screen.getByText('Older release')).toBeVisible()
  expect(bell).toHaveTextContent('5')
  await user.click(screen.getByRole('tab', { name: 'New models' }))
  expect(screen.getByText('studio/v2').closest('a')).toHaveAttribute(
    'href',
    '/pricing/studio%2Fv2'
  )
  expect(bell).toHaveTextContent('4')
  await user.click(screen.getByRole('tab', { name: 'Price changes' }))
  expect(screen.getByRole('tabpanel')).toHaveTextContent(/0\.08.*0\.04/)
  expect(screen.getByText('Down 50%')).toBeVisible()
  expect(screen.getByText('Pricing rules updated')).toBeVisible()
  expect(bell).toHaveTextContent('2')
  await user.click(screen.getByRole('tab', { name: 'Feature updates' }))
  expect(screen.getByText('New tools')).toBeVisible()
  expect(bell).toHaveTextContent('1')
  await user.keyboard('{Escape}')
  await waitFor(() => expect(bell).toHaveFocus())
  await user.click(bell)
  expect(await screen.findByText('Service window')).toBeVisible()
  expect(bell).toHaveTextContent(/^$/)
})

it('shows the current catalog description, modality, price unit and details for new models', async () => {
  const client = renderInbox('')
  const models = [
    {
      model_name: 'studio/paint',
      vendor_id: 4,
      description: 'Create and edit illustrations.',
      supported_endpoint_types: ['image-generation'],
      billing_mode: 'tiered_expr',
      billing_expr: 'tier("standard", fixed(0.04)) * image_count',
      context_length: 200_000,
      max_output_tokens: 16_000,
      input_modalities: ['text', 'image'],
      output_modalities: ['text'],
      capabilities: [
        'reasoning',
        'web_search',
        'vision',
        'function_calling',
        'streaming',
      ],
    },
    {
      model_name: 'video-pro',
      supported_endpoint_types: ['openai-video'],
      quota_type: 1,
      model_price: 0.1,
    },
    { model_name: 'chat-lite', model_ratio: 0.5, completion_ratio: 2 },
    {
      model_name: 'multi-tier',
      billing_mode: 'tiered_expr',
      billing_expr:
        'len < 1000 ? tier("short", fixed(0.01)) : tier("long", fixed(0.09))',
    },
  ]
  client.setQueryData(
    ['pricing-updates', 0, ''],
    [...models, { model_name: 'no-metadata' }].map(({ model_name }) => ({
      id: model_name,
      model_name,
      category: 'models',
      publishDate: '2026-04-02T00:00:00Z',
    }))
  )
  vi.spyOn(pricingApi, 'getPricing').mockResolvedValue({
    success: true,
    data: models.map((model, index) => ({
      id: index + 1,
      quota_type: 0,
      model_ratio: 1,
      completion_ratio: 1,
      enable_groups: ['default'],
      ...model,
    })) as PricingModel[],
    vendors: [{ id: 4, name: 'Studio', icon: 'OpenAI' }],
    group_ratio: { default: 2 },
    usable_group: {},
    supported_endpoint: {},
    auto_groups: [],
  })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Notifications' }))
  await user.click(screen.getByRole('tab', { name: 'New models' }))
  expect(await screen.findByText('Context 200K')).toBeVisible()
  expect(screen.getByText('Create and edit illustrations.')).toBeVisible()
  const cards = screen.getAllByRole('listitem')
  expect(cards).toHaveLength(5)
  expect(cards[0]).toHaveTextContent('Image Generation')
  expect(cards[0]).toHaveTextContent('$0.08/image')
  expect(cards[0]).toHaveTextContent('Context 200K')
  expect(cards[0]).toHaveTextContent('Max output 16K')
  expect(cards[0]).toHaveTextContent('Input Text, Image')
  expect(cards[0]).toHaveTextContent('Output Text')
  expect(cards[0]).toHaveTextContent('Reasoning')
  expect(cards[0]).toHaveTextContent('Web search')
  expect(cards[0]).toHaveTextContent('+1 more')
  const link = within(cards[0]).getByRole('link')
  expect(link).toHaveAttribute('href', '/pricing/studio%2Fpaint')
  expect(link).toHaveTextContent('View details')
  expect(cards[1]).toHaveTextContent('Video Generation')
  expect(cards[1]).toHaveTextContent(/\$0\.2\s*\/\s*request/)
  expect(cards[2]).toHaveTextContent(/Input\s*\$2.*Output\s*\$4.*1M tokens/)
  expect(cards[3]).toHaveTextContent('Dynamic Pricing')
  expect(cards[3]).not.toHaveTextContent(/fixed|tier\(|\$0\.01/)
  expect(cards[4]).toHaveTextContent('no-metadata')
  expect(cards[4]).not.toHaveTextContent(/\$|Text & Chat/)
})

it('compares base prices to the old price and localizes the percentage on language changes', async () => {
  const i18n = createInstance()
  await i18n.init({
    lng: 'en',
    fallbackLng: false,
    interpolation: { escapeValue: false },
    resources: { zhCN, zhTW },
  })
  const client = renderInbox('', i18n)
  const changes = [
    { model_name: 'draw', before: 0.08, after: 0.09 },
    { model_name: 'chat', before: 0.03, after: 0.02 },
    { model_name: 'now-free', before: 1, after: 0 },
    { model_name: 'formerly-free', before: 0, after: 0.05 },
    { model_name: 'tiny-change', before: 10, after: 10.0001 },
    { model_name: 'almost-free', before: 1, after: 0.000001 },
    { model_name: 'one-basis-point', before: 1, after: 1.0001 },
  ]
  client.setQueryData(
    ['pricing-updates', 0, ''],
    changes.map((change) => ({
      id: change.model_name,
      category: 'prices',
      unit: 'request',
      ...change,
    }))
  )
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Notifications' }))
  await user.click(screen.getByRole('tab', { name: 'Price changes' }))
  const items = screen.getAllByRole('listitem')
  expect(within(items[0]).getByText('Up 12.5%')).toBeVisible()
  expect(items[1]).toHaveTextContent('Down 33.33%')
  expect(items[2]).toHaveTextContent('Down 100%')
  expect(items[3]).toHaveTextContent(/0.*0\.05/)
  expect(items[3]).not.toHaveTextContent(/%|Infinity|NaN/)
  expect(items[4]).toHaveTextContent('Up <0.01%')
  expect(items[5]).toHaveTextContent('Down >99.99%')
  expect(items[6]).toHaveTextContent('Up 0.01%')
  for (const [language, percent] of [
    ['fr', '12,5 %'],
    ['zhCN', '涨价 12.5%'],
    ['ru', '12,5 %'],
    ['zhTW', '漲價 12.5%'],
    ['vi', '12,5%'],
    ['ja', '12.5%'],
    [
      'bad_locale!',
      new Intl.NumberFormat(undefined, {
        style: 'percent',
        maximumFractionDigits: 2,
      }).format(0.125),
    ],
    ['en', '12.5%'],
  ]) {
    await act(() => i18n.changeLanguage(language))
    expect(items[0]).toHaveTextContent(percent)
  }
})

it('does not show cached model events when the pricing module is hidden', async () => {
  const client = renderInbox('')
  client.setQueryData(STATUS_QUERY_KEY, {
    HeaderNavModules: '{"pricing":{"enabled":false}}',
    announcements_enabled: true,
    announcements: [],
  })
  client.setQueryData(
    ['pricing-updates', 0, ''],
    [{ id: 'a', category: 'models', model_name: 'internal' }]
  )
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Notifications' }))
  expect(screen.queryByRole('tab', { name: 'New models' })).toBeNull()
  expect(screen.queryByText('internal')).toBeNull()
  expect(screen.getByRole('tab', { name: 'Feature updates' })).toBeVisible()
})

it('returns to the newly published notice after visiting the timeline', async () => {
  const user = userEvent.setup()
  const client = renderInbox('')
  const bell = screen.getByRole('button', { name: 'Notifications' })
  await user.click(bell)
  await user.click(screen.getByRole('tab', { name: 'Timeline' }))
  await user.keyboard('{Escape}')
  client.setQueryData(['notice'], { success: true, data: 'Published later' })
  await waitFor(() => expect(bell).toHaveTextContent('1'))
  await user.click(bell)
  expect(
    screen.getByRole('tab', { name: 'Latest announcement', selected: true })
  ).toBeVisible()
  expect(screen.getByText('Published later')).toBeVisible()
})

it('opens a populated timeline when the notice is empty and shows four weeks instead of zero months', async () => {
  const user = userEvent.setup()
  renderInbox('')
  await user.click(screen.getByRole('button', { name: 'Notifications' }))
  expect(
    screen.getByRole('tab', { name: 'Timeline', selected: true })
  ).toBeVisible()
  expect(screen.getByRole('listitem')).toHaveTextContent('4 weeks ago')
  expect(screen.getByRole('tabpanel').querySelector('.notice-empty')).toBeNull()
  expect(screen.getByRole('tabpanel')).toHaveClass(
    'overflow-y-auto',
    'wrap-anywhere'
  )
  await user.click(screen.getByRole('tab', { name: 'Latest announcement' }))
  expect(screen.getByText('No announcements at this time')).toBeVisible()
  expect(
    screen.getByRole('tabpanel').querySelector('.notice-empty')
  ).toBeVisible()
})
