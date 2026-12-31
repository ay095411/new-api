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
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { TooltipProvider } from '@/components/ui/tooltip'
import { api } from '@/lib/api'
import { formatQuota } from '@/lib/format'
import { Route as UsersRoute } from '@/routes/_authenticated/users/index'
import { useAuthStore } from '@/stores/auth-store'

import { UsersProvider } from '../users-provider'
import { UsersTable } from '../users-table'

const clients: QueryClient[] = []
const premiumSearchUrl =
  '/api/user/search?keyword=&group=premium&p=1&page_size=20'

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  localStorage.clear()
  useAuthStore.getState().auth.setUser({ id: 1, username: 'admin', role: 100 })
})

afterEach(() => {
  clients.splice(0).forEach((client) => client.clear())
  localStorage.clear()
  useAuthStore.getState().auth.reset()
})

async function renderUsers(initialEntry = '/users/') {
  const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/group/') {
      return { data: { success: true, data: ['default', 'premium'] } }
    }
    const params = new URL(url, 'http://localhost').searchParams
    const invitees = params.get('inviter_id') === '2'
    const secondPage = params.get('p') === '2'
    return {
      data: {
        success: true,
        data: {
          items: [
            {
              id: 2,
              username: invitees ? 'invited-user' : 'premium-user',
              inviter_id: 42,
              inviter_username: 'mentor',
              invitee_count: 11,
              DeletedAt: invitees && secondPage ? '2026-01-01' : null,
              display_name: '',
              role: 1,
              status: 1,
              quota: 0,
              used_quota: 0,
              request_count: 0,
              group: 'premium',
            },
          ],
          total: invitees ? 11 : 1,
        },
      },
    }
  })
  const root = createRootRoute()
  const auth = createRoute({ getParentRoute: () => root, id: '_authenticated' })
  const users = createRoute({
    getParentRoute: () => auth,
    path: 'users/',
    validateSearch: UsersRoute.options.validateSearch,
    component: () => (
      <TooltipProvider>
        <UsersProvider>
          <UsersTable />
        </UsersProvider>
      </TooltipProvider>
    ),
  })
  const router = createRouter({
    routeTree: root.addChildren([auth.addChildren([users])]),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  clients.push(client)
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  await screen.findByText('premium-user')
  return { get, router }
}

// The User Group column header is a sort menu with the same name; the
// filter chip is the one that opens a dialog.
function getGroupFilterTrigger() {
  const trigger = screen
    .getAllByRole('button', { name: /^User Group/ })
    .find((button) => button.getAttribute('aria-haspopup') === 'dialog')
  expect(trigger).toBeDefined()
  return trigger as HTMLElement
}

it('searches only the selected user group and lists all users again after the filter is cleared', async () => {
  const user = userEvent.setup()
  const { get, router } = await renderUsers()
  expect(get).toHaveBeenCalledWith('/api/user/', {
    params: { p: 1, page_size: 20 },
  })

  await user.click(getGroupFilterTrigger())
  await user.click(await screen.findByRole('option', { name: /^premium/ }))

  await waitFor(() => expect(get).toHaveBeenLastCalledWith(premiumSearchUrl))
  expect(router.state.location.search).toMatchObject({ group: ['premium'] })
  expect(getGroupFilterTrigger()).toHaveTextContent('premium')

  await user.click(screen.getByRole('option', { name: 'Clear filters' }))

  await waitFor(() =>
    expect(get).toHaveBeenLastCalledWith('/api/user/', {
      params: { p: 1, page_size: 20 },
    })
  )
  expect(router.state.location.search).not.toHaveProperty('group')
})

it('restores the user group filter from the page URL on load', async () => {
  const { get } = await renderUsers('/users/?group=%5B%22premium%22%5D')

  expect(get).toHaveBeenCalledWith(premiumSearchUrl)
  expect(get).not.toHaveBeenCalledWith('/api/user/', expect.anything())
  expect(getGroupFilterTrigger()).toHaveTextContent('premium')
})

it('restores a numeric inviter from the URL and clears it on reset', async () => {
  const { get, router } = await renderUsers('/users/?inviter=42')
  const input = screen.getByRole('textbox', { name: 'Inviter ID or username' })
  expect(input).toHaveValue('42')
  expect(get.mock.lastCall?.[0]).toContain('inviter=42')
  await userEvent.click(screen.getByRole('button', { name: 'Reset' }))
  await waitFor(() => expect(input).toHaveValue(''))
  expect(router.state.location.search).not.toHaveProperty('inviter')
  expect(get.mock.lastCall?.[0]).toBe('/api/user/')
})

it('combines an inviter search with the group, then locates an exact user even outside both filters', async () => {
  const user = userEvent.setup()
  const { get, router } = await renderUsers('/users/?group=%5B%22premium%22%5D')
  await user.type(
    screen.getByRole('textbox', { name: 'Inviter ID or username' }),
    'mentor'
  )
  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({ inviter: 'mentor' })
  )
  expect(get.mock.lastCall?.[0]).toContain('inviter=mentor')
  expect(get.mock.lastCall?.[0]).toContain('group=premium')
  await user.click(screen.getByRole('link', { name: /mentor.*#42/ }))
  await waitFor(() => expect(get.mock.lastCall?.[0]).toContain('user_id=42'))
  expect(get.mock.lastCall?.[0]).not.toMatch(/inviter=|group=premium/)
  await user.click(screen.getByRole('button', { name: 'Reset' }))
  await waitFor(() => expect(get.mock.lastCall?.[0]).toBe('/api/user/'))
})

it('opens a paginated list of direct invitees and marks deleted accounts without changing the main list', async () => {
  const user = userEvent.setup()
  const { get, router } = await renderUsers()
  await user.click(screen.getByRole('button', { name: 'Invited Users: 11' }))
  const drawer = within(
    await screen.findByRole('dialog', { name: 'Invited Users' })
  )
  expect(await drawer.findByText('invited-user')).toBeInTheDocument()
  expect(get.mock.lastCall?.[0]).toContain('inviter_id=2')
  await user.click(drawer.getByRole('button', { name: 'Go to next page' }))
  expect(await drawer.findByText('Deleted')).toBeInTheDocument()
  expect(get.mock.lastCall?.[0]).toContain('p=2')
  await user.keyboard('{Escape}')
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  )
  expect(router.state.location.search).toEqual({})
})

it('shows actual inviter payouts, blocked reasons, and unrecorded historical data in the invitee list', async () => {
  const { get } = await renderUsers()
  const items = [
    {
      username: 'eligible',
      registration_ip: '192.0.2.1',
      invitation_reward_status: 'granted',
      invitation_reward_quota: 250000,
      invitation_reward_invitee_quota: 50000,
    },
    {
      username: 'duplicate',
      registration_ip: '192.0.2.1',
      invitation_reward_status: 'blocked',
      invitation_reward_quota: 0,
      invitation_reward_reason: 'ip_limit',
    },
    {
      username: 'daily-capped',
      registration_ip: '192.0.2.9',
      invitation_reward_status: 'blocked',
      invitation_reward_quota: 0,
      invitation_reward_reason: 'inviter_daily_limit',
    },
    { username: 'legacy' },
    {
      username: 'details-off',
      invitation_reward_status: 'blocked',
      invitation_reward_quota: 0,
    },
  ].map((record, index) => ({
    ...record,
    id: index + 3,
    status: 1,
    request_count: 0,
  }))
  get.mockResolvedValueOnce({
    data: { success: true, data: { items, total: items.length } },
  })
  await userEvent.click(
    screen.getByRole('button', { name: 'Invited Users: 11' })
  )
  const drawer = within(
    await screen.findByRole('dialog', { name: 'Invited Users' })
  )
  const granted = within(await drawer.findByRole('row', { name: /eligible/ }))
  expect(
    drawer.getByRole('columnheader', { name: 'Inviter Reward' })
  ).toBeVisible()
  expect(granted.getByText('192.0.2.1')).toBeVisible()
  expect(granted.getByText('Granted')).toBeVisible()
  expect(granted.getByText(formatQuota(250000))).toBeVisible()
  expect(granted.getByText(`Invitee: ${formatQuota(50000)}`)).toBeVisible()
  const blocked = within(drawer.getByRole('row', { name: /duplicate/ }))
  expect(blocked.getByText('Blocked')).toBeVisible()
  expect(blocked.getByText('IP reward limit reached')).toBeVisible()
  expect(blocked.getByText(formatQuota(0))).toBeVisible()
  const dailyCapped = within(drawer.getByRole('row', { name: /daily-capped/ }))
  expect(
    dailyCapped.getByText('Inviter 24-hour reward limit reached')
  ).toBeVisible()
  const legacy = within(drawer.getByRole('row', { name: /legacy/ }))
  expect(legacy.getByText('Not recorded')).toBeVisible()
  expect(legacy.queryByText(formatQuota(0))).toBeNull()
  const hidden = within(drawer.getByRole('row', { name: /details-off/ }))
  expect(hidden.getByText('Blocked')).toBeVisible()
  expect(hidden.queryByText(/IP/)).toBeNull()
  // Clicking a signup IP pivots the users table to inspect all accounts sharing that address.
  get.mockResolvedValueOnce({
    data: { success: true, data: { items: [items[0], items[1]], total: 2 } },
  })
  await userEvent.click(granted.getByRole('link', { name: '192.0.2.1' }))
  expect(
    await screen.findByRole('button', {
      name: 'Clear filters: Signup IP 192.0.2.1',
    })
  ).toBeVisible()
  expect(get).toHaveBeenLastCalledWith(
    expect.stringContaining('registration_ip=192.0.2.1')
  )
})

it('wraps long signup IPs and shows blocked reasons on mobile invitee cards', async () => {
  const matchMedia = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    ...matchMedia(query),
    matches: query.includes('max-width'),
  }))
  const { get } = await renderUsers()
  const ip = '2001:db8:1234:5678:aaaa:bbbb:cccc:dddd'
  const invitee = {
    id: 3,
    username: 'shared',
    status: 1,
    request_count: 0,
    registration_ip: ip,
    invitation_reward_status: 'blocked',
    invitation_reward_reason: 'same_ip',
    invitation_reward_quota: 0,
  }
  get.mockResolvedValueOnce({
    data: { success: true, data: { items: [invitee], total: 1 } },
  })
  await userEvent.click(
    screen.getByRole('button', { name: 'Invited Users: 11' })
  )
  const drawer = within(
    await screen.findByRole('dialog', { name: 'Invited Users' })
  )
  expect(await drawer.findByText(ip)).toHaveClass('wrap-anywhere')
  expect(drawer.getByText('Signup IP')).toBeVisible()
  expect(drawer.getByText('Same signup IP as the inviter')).toBeVisible()
  expect(drawer.queryByRole('table')).toBeNull()
})

it('offers retry after a failed invitee query and distinguishes an empty result', async () => {
  const { get } = await renderUsers()
  get.mockResolvedValueOnce({ data: { success: false } })
  await userEvent.click(
    screen.getByRole('button', { name: 'Invited Users: 11' })
  )
  const drawer = within(
    await screen.findByRole('dialog', { name: 'Invited Users' })
  )
  expect(await drawer.findByText('Failed to load users')).toBeInTheDocument()
  get.mockResolvedValueOnce({
    data: { success: true, data: { items: [], total: 0 } },
  })
  await userEvent.click(drawer.getByRole('button', { name: 'Retry' }))
  expect(await drawer.findByText('No Users Found')).toBeInTheDocument()
})
