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
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'

import { STATUS_QUERY_KEY } from '@/lib/status-query'

import { PublicHeader } from '../public-header'

function buildRouter(initialPath: string) {
  const rootRoute = createRootRoute({
    component: () => (
      <>
        <PublicHeader
          showThemeSwitch={false}
          showLanguageSwitcher={false}
          showNotifications={false}
          showAuthButtons={false}
        />
        <Outlet />
      </>
    ),
  })
  const tree = rootRoute.addChildren([
    createRoute({ getParentRoute: () => rootRoute, path: '/' }),
    createRoute({ getParentRoute: () => rootRoute, path: '/dashboard' }),
    createRoute({ getParentRoute: () => rootRoute, path: '/pricing' }),
    createRoute({ getParentRoute: () => rootRoute, path: '/pricing/$modelId' }),
    createRoute({ getParentRoute: () => rootRoute, path: '/keys' }),
  ])

  return createRouter({
    routeTree: tree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  })
}

async function renderHeaderAt(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(STATUS_QUERY_KEY, {
    docs_link: '',
    HeaderNavModules: JSON.stringify({
      home: true,
      console: true,
      pricing: { enabled: true, requireAuth: false },
      rankings: false,
      docs: false,
      about: false,
    }),
  })

  const router = buildRouter(path)
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  return router
}

function activeTabNames() {
  return within(screen.getByTestId('nav-tabs'))
    .getAllByRole('link')
    .filter((link) => link.getAttribute('aria-current') === 'page')
    .map((link) => link.textContent)
}

test('the current page is the only selected tab and the indicator is shown', async () => {
  await renderHeaderAt('/')

  expect(screen.getByTestId('nav-active-indicator')).toHaveAttribute(
    'data-visible',
    'true'
  )
  expect(activeTabNames()).toEqual(['Home'])
})

test('clicking another tab moves the selection and keeps the indicator', async () => {
  await renderHeaderAt('/')
  const user = userEvent.setup()

  const [pricingTab] = screen.getAllByRole('link', { name: 'Model Square' })
  await user.click(pricingTab)

  await waitFor(() => expect(activeTabNames()).toEqual(['Model Square']))
  expect(screen.getByTestId('nav-active-indicator')).toHaveAttribute(
    'data-visible',
    'true'
  )
})

test('a sub-page keeps its parent tab selected', async () => {
  await renderHeaderAt('/pricing/gpt-4o')

  expect(activeTabNames()).toEqual(['Model Square'])
})

test('pages outside the tab set hide the indicator instead of leaving it behind', async () => {
  await renderHeaderAt('/keys')

  expect(screen.getByTestId('nav-active-indicator')).toHaveAttribute(
    'data-visible',
    'false'
  )
  expect(activeTabNames()).toEqual([])
})

test('the header sits below the notice bar footprint', async () => {
  await renderHeaderAt('/')

  expect(document.querySelector('header')).toHaveClass(
    'top-[var(--top-notice-height,0px)]'
  )
})

test('shows Infinite Canvas with a Coming Soon badge next to Model Square and does not navigate on click', async () => {
  const router = await renderHeaderAt('/')
  const user = userEvent.setup()

  const navTabs = screen.getByTestId('nav-tabs')
  const modelSquareTab = within(navTabs).getByRole('link', {
    name: 'Model Square',
  })
  const infiniteCanvasItem = within(navTabs).getByRole('button', {
    name: /Infinite Canvas/,
  })

  expect(modelSquareTab.nextElementSibling).toBe(infiniteCanvasItem)
  expect(infiniteCanvasItem).toHaveAttribute('aria-disabled', 'true')
  expect(within(infiniteCanvasItem).getByText('Coming Soon')).toBeVisible()

  await user.click(infiniteCanvasItem)
  expect(router.state.location.pathname).toBe('/')
  expect(activeTabNames()).toEqual(['Home'])
})
