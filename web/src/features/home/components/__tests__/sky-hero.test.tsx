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
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18next from 'i18next'
import { afterEach, expect, it } from 'vitest'

import { STATUS_QUERY_KEY } from '@/lib/status-query'

import { SkyHero } from '../sections/sky-hero'

afterEach(cleanup)

async function renderHero(pricingEnabled: boolean, isAuthenticated = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  client.setQueryData(STATUS_QUERY_KEY, {
    HeaderNavModules: JSON.stringify({ pricing: { enabled: pricingEnabled } }),
  })
  const root = createRootRoute({
    component: () => <SkyHero isAuthenticated={isAuthenticated} />,
  })
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ['/'] }),
    routeTree: root.addChildren(
      ['/', '/dashboard', '/sign-up', '/pricing'].map((path) =>
        createRoute({ getParentRoute: () => root, path })
      )
    ),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

it('links each illustration to the matching model filter in a responsive grid', async () => {
  await renderHero(true)
  expect(
    screen.getByRole('heading', {
      level: 1,
      name: "Welcome to Naifufu's little AI world!",
    })
  ).toBeVisible()
  const categories = screen.getByRole('navigation', { name: 'Model Square' })
  expect(categories).toHaveClass('grid-cols-2', 'lg:grid-cols-4')
  for (const [name, modality] of [
    ['Text & Chat', 'text'],
    ['Image Generation', 'image'],
    ['Video Generation', 'video'],
    ['Audio & Speech', 'audio'],
  ]) {
    expect(within(categories).getByRole('link', { name })).toHaveAttribute(
      'href',
      `/pricing?modality=${modality}`
    )
  }
  expect(screen.getByRole('link', { name: 'Get Started' })).toHaveAttribute(
    'href',
    '/sign-up'
  )
})

it('renders the stylized Naifufu wordmark inside the Chinese hero heading', async () => {
  i18next.addResourceBundle(
    'zh',
    'translation',
    {
      "Welcome to Naifufu's": '欢迎来到奈芙芙的',
      'little AI world!': 'AI 小世界！',
    },
    true,
    true
  )
  await i18next.changeLanguage('zh')
  try {
    await renderHero(true)
    const heading = screen.getByRole('heading', {
      level: 1,
      name: '欢迎来到奈芙芙的 AI 小世界！',
    })
    expect(heading).toBeVisible()
    expect(within(heading).getByRole('img', { name: '奈芙芙' })).toBeVisible()
  } finally {
    await i18next.changeLanguage('en')
  }
})

it('wraps long action labels and keeps category hover movement optional', async () => {
  await renderHero(true)
  expect(screen.getByRole('link', { name: 'Get Started' })).toHaveClass(
    'max-w-full',
    'whitespace-normal'
  )
  expect(
    screen.getByRole('link', { name: 'Image Generation' }).querySelector('svg')
  ).toHaveClass('motion-safe:group-hover:translate-x-1')
})

it('hides both catalog entry points when the module is disabled and keeps dashboard access', async () => {
  await renderHero(false, true)
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('link', { name: 'Model Square' })
  ).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Go to Dashboard' })).toHaveAttribute(
    'href',
    '/dashboard'
  )
})

it('opens the protocol preview on demand and returns focus on Escape', async () => {
  const user = userEvent.setup()
  await renderHero(true)
  const trigger = screen.getByRole('button', { name: 'API examples' })
  expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument()
  await user.click(trigger)
  const dialog = await screen.findByRole('dialog', { name: 'API examples' })
  await user.click(within(dialog).getByRole('tab', { name: 'Anthropic' }))
  expect(within(dialog).getByRole('tabpanel')).toHaveTextContent('/v1/messages')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(trigger).toHaveFocus()
})

it('moves keyboard focus and the selected code together in the protocol dialog', async () => {
  const user = userEvent.setup()
  await renderHero(false)
  await user.click(screen.getByRole('button', { name: 'API examples' }))
  const openai = await screen.findByRole('tab', { name: 'OpenAI' })
  openai.focus()
  await user.keyboard('{ArrowRight}')
  const anthropic = screen.getByRole('tab', { name: 'Anthropic' })
  expect(anthropic).toHaveFocus()
  expect(anthropic).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('tabpanel', { name: 'Anthropic' })).toHaveTextContent(
    '/v1/messages'
  )
  expect(screen.getByRole('tabpanel').querySelector('pre')).toHaveClass(
    'whitespace-pre-wrap',
    'wrap-anywhere'
  )
  await user.keyboard('{End}')
  expect(screen.getByRole('tabpanel', { name: 'Gemini' })).toHaveTextContent(
    ':generateContent'
  )
  expect(screen.getByText('/v1beta')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Copy code' }))
  expect(await navigator.clipboard.readText()).toContain(':generateContent')
})
