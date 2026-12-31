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
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'
import { STATUS_QUERY_KEY, STATUS_STORAGE_KEY } from '@/lib/status-query'

import { BillingSettings } from '..'

async function renderQuotaSettings(options: Record<string, string> = {}) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: Object.entries(options).map(([key, value]) => ({ key, value })),
    },
  })
  vi.spyOn(api, 'put').mockResolvedValue({ data: { success: true } })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  client.setQueryData(STATUS_QUERY_KEY, {})
  localStorage.setItem(STATUS_STORAGE_KEY, '{}')
  const root = createRootRoute()
  const auth = createRoute({ getParentRoute: () => root, id: '_authenticated' })
  const billing = createRoute({
    getParentRoute: () => auth,
    path: '/system-settings/billing/$section',
    component: BillingSettings,
  })
  const router = createRouter({
    routeTree: root.addChildren([auth.addChildren([billing])]),
    history: createMemoryHistory({
      initialEntries: ['/system-settings/billing/quota'],
    }),
  })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  const toggle = await screen.findByRole('switch', {
    name: 'Starlight Rewards',
  })
  return {
    client,
    toggle,
    post: screen.getByRole('spinbutton', { name: /post public for 8 hours/ }),
    likes: screen.getByRole('spinbutton', { name: /per 10 likes/ }),
    save: screen.getByRole('button', { name: 'Save Changes' }),
  }
}

afterEach(() => {
  localStorage.removeItem(STATUS_STORAGE_KEY)
})

test('turning off referral protection only saves the switch and refreshes the public rules', async () => {
  const user = userEvent.setup()
  const { client, save } = await renderQuotaSettings()
  const toggle = screen.getByRole('switch', {
    name: 'Referral abuse prevention',
  })
  expect(toggle).toBeChecked()
  expect(
    screen.getByRole('switch', { name: /both accounts signed up/ })
  ).toBeChecked()
  expect(screen.getByRole('switch', { name: /Record why/ })).toBeChecked()
  expect(screen.getByLabelText('Maximum rewards per IP')).toHaveValue(1)
  expect(screen.getByLabelText('Rolling window (days)')).toHaveValue(0)
  expect(
    screen.getByLabelText('Maximum rewards per inviter (24h)')
  ).toHaveValue(0)
  toggle.focus()
  await user.keyboard(' ')
  await user.click(save)
  await waitFor(() =>
    expect(client.getQueryState(STATUS_QUERY_KEY)?.isInvalidated).toBe(true)
  )
  expect(api.put).toHaveBeenCalledExactlyOnceWith('/api/option/', {
    key: 'invitation_setting.enabled',
    value: false,
  })
})

test('saving a custom IP limit and rolling window preserves the saved logging preference', async () => {
  const { save } = await renderQuotaSettings({
    'invitation_setting.max_per_ip': '4',
    'invitation_setting.window_days': '1',
    'invitation_setting.max_per_inviter_per_day': '5',
    'invitation_setting.log_blocked': 'false',
  })
  const limit = screen.getByLabelText('Maximum rewards per IP')
  const days = screen.getByLabelText('Rolling window (days)')
  const dailyLimit = screen.getByLabelText('Maximum rewards per inviter (24h)')
  expect(limit).toHaveValue(4)
  expect(days).toHaveValue(1)
  expect(dailyLimit).toHaveValue(5)
  expect(screen.getByRole('switch', { name: /Record why/ })).not.toBeChecked()
  fireEvent.change(limit, { target: { value: '5' } })
  fireEvent.change(days, { target: { value: '30' } })
  fireEvent.change(dailyLimit, { target: { value: '12' } })
  await userEvent.click(save)
  await waitFor(() => expect(api.put).toHaveBeenCalledTimes(3))
  expect(api.put).toHaveBeenCalledWith('/api/option/', {
    key: 'invitation_setting.max_per_ip',
    value: 5,
  })
  expect(api.put).toHaveBeenCalledWith('/api/option/', {
    key: 'invitation_setting.window_days',
    value: 30,
  })
  expect(api.put).toHaveBeenCalledWith('/api/option/', {
    key: 'invitation_setting.max_per_inviter_per_day',
    value: 12,
  })
})

test.each([
  ['Maximum rewards per IP', '0'],
  ['Maximum rewards per IP', '10001'],
  ['Rolling window (days)', ''],
  ['Rolling window (days)', '1.5'],
  ['Rolling window (days)', '3651'],
  ['Maximum rewards per inviter (24h)', '-1'],
  ['Maximum rewards per inviter (24h)', '10001'],
])('rejects an invalid %s value of "%s" before saving', async (name, value) => {
  const { save } = await renderQuotaSettings()
  const input = screen.getByLabelText(name)
  fireEvent.change(input, { target: { value } })
  await userEvent.click(save)
  await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'))
  expect(screen.getByText(/Enter a whole number/)).toBeVisible()
  expect(api.put).not.toHaveBeenCalled()
})

test('turning off the campaign with the keyboard preserves explicit rewards and refreshes homepage status', async () => {
  const user = userEvent.setup()
  const { client, toggle, post, likes, save } = await renderQuotaSettings({
    QuotaForNewUser: '250000',
    QuotaForInviter: '300000',
  })
  expect(toggle).toBeChecked()
  expect(post).toHaveValue(2)
  expect(likes).toHaveValue(1)
  toggle.focus()
  await user.keyboard(' ')
  expect(toggle).not.toBeChecked()
  await user.click(save)
  await waitFor(() =>
    expect(client.getQueryState(STATUS_QUERY_KEY)?.isInvalidated).toBe(true)
  )
  expect(localStorage.getItem(STATUS_STORAGE_KEY)).toBeNull()
  expect(api.put).toHaveBeenCalledExactlyOnceWith('/api/option/', {
    key: 'general_setting.starlight_enabled',
    value: false,
  })
})

test('editing both rewards while the campaign is off saves numeric CNY amounts without enabling it', async () => {
  const user = userEvent.setup()
  const { toggle, post, likes, save } = await renderQuotaSettings({
    'general_setting.starlight_enabled': 'false',
    'general_setting.starlight_post_cny': '2.5',
    'general_setting.starlight_likes_cny': '0.75',
  })
  expect(toggle).not.toBeChecked()
  expect(post).toHaveValue(2.5)
  expect(likes).toHaveValue(0.75)
  await user.clear(post)
  await user.type(post, '10000')
  await user.clear(likes)
  await user.type(likes, '0.01')
  await user.click(save)
  await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2))
  expect(api.put).toHaveBeenCalledWith('/api/option/', {
    key: 'general_setting.starlight_post_cny',
    value: 10000,
  })
  expect(api.put).toHaveBeenCalledWith('/api/option/', {
    key: 'general_setting.starlight_likes_cny',
    value: 0.01,
  })
})

test.each(['', '0', '1.005', '10000.01'])(
  'an invalid post reward of "%s" shows a field error and blocks saving',
  async (value) => {
    const { post, save } = await renderQuotaSettings()
    fireEvent.change(post, { target: { value } })
    fireEvent.click(save)
    await waitFor(() => expect(post).toHaveAttribute('aria-invalid', 'true'))
    expect(screen.getByText(/Enter a reward from/)).toBeVisible()
    expect(api.put).not.toHaveBeenCalled()
  }
)

test('a rejected reward edit keeps the unsaved amount available for retry and the cached status intact', async () => {
  const user = userEvent.setup()
  const { client, post, save } = await renderQuotaSettings()
  const error = vi.spyOn(toast, 'error')
  vi.mocked(api.put).mockResolvedValueOnce({
    data: { success: false, message: 'Failed to update setting' },
  })
  await user.clear(post)
  await user.type(post, '1.23')
  await user.click(save)
  await waitFor(() =>
    expect(error).toHaveBeenCalledExactlyOnceWith('Failed to update setting')
  )
  expect(post).toHaveValue(1.23)
  expect(client.getQueryState(STATUS_QUERY_KEY)?.isInvalidated).toBe(false)
  expect(localStorage.getItem(STATUS_STORAGE_KEY)).toBe('{}')
  await user.click(save)
  await waitFor(() =>
    expect(client.getQueryState(STATUS_QUERY_KEY)?.isInvalidated).toBe(true)
  )
  expect(api.put).toHaveBeenLastCalledWith('/api/option/', {
    key: 'general_setting.starlight_post_cny',
    value: 1.23,
  })
})
