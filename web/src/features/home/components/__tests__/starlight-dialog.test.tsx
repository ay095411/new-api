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
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, expect, it, vi } from 'vitest'

import type { SystemStatus } from '@/features/auth/types'
import zhTW from '@/i18n/locales/zh-TW.json'
import zhCN from '@/i18n/locales/zh.json'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'

import { StarlightDialog } from '../starlight-dialog'

const rewards = { post: 200, likes: 100, signup: 50, inviter: 50 }
const campaign = { starlight_fen: rewards, top_notice_qrcode: '/group.png' }

async function renderHome(status: Partial<SystemStatus> = campaign) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  client.setQueryData(STATUS_QUERY_KEY, status)
  const root = createRootRoute()
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ['/'] }),
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: '/',
        component: StarlightDialog,
      }),
      ...['/sign-up', '/sign-in', '/wallet', '/pricing'].map((path) =>
        createRoute({ getParentRoute: () => root, path })
      ),
    ]),
  })
  const i18n = createInstance()
  await i18n.init({ lng: 'en', fallbackLng: false, resources: {} })
  await router.load()
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>
  )
  return { client, router, i18n }
}

afterEach(() => {
  cleanup()
  useAuthStore.getState().auth.reset('idle')
})

it('opens on entry, stays dismissed through status changes and reopens on a return home', async () => {
  const user = userEvent.setup()
  const { router, client } = await renderHome()
  expect(
    screen.getByRole('dialog', { name: 'Starlight Rewards' })
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Close' }))
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  )
  await act(async () => {
    client.setQueryData(STATUS_QUERY_KEY, {
      starlight_fen: { ...rewards, post: 300 },
    })
  })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await act(() => router.navigate({ to: '/pricing' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await act(() => router.navigate({ to: '/' }))
  expect(await screen.findByRole('dialog')).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent(/^5\s*CNY$/)
  await user.keyboard('{Escape}')
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  )
})

it('only shows the popup while the server advertises the campaign', async () => {
  const { client } = await renderHome({})
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  client.setQueryData(STATUS_QUERY_KEY, campaign)
  expect(await screen.findByRole('dialog')).toBeVisible()
  client.setQueryData(STATUS_QUERY_KEY, {})
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  )
})

it('sends guests to signup or sign-in with a return link to the referral card', async () => {
  await renderHome()
  const signup = screen.getByRole('link', { name: /New user trial/ })
  expect(signup).toHaveAttribute('href', '/sign-up')
  expect(signup).toHaveTextContent('0.5')
  const invite = screen.getByRole('link', { name: /Invite friends/ })
  expect(invite).toHaveTextContent('Unlimited eligible referrals')
  const url = new URL(invite.getAttribute('href') ?? '', window.location.origin)
  expect(url.pathname).toBe('/sign-in')
  expect(url.searchParams.get('redirect')).toBe('/wallet#referral')
})

it('displays a rolling referral limit only while the public IP policy is active', async () => {
  const policy = {
    enabled: true,
    max_per_ip: 3,
    window_days: 7,
    block_same_ip: false,
    max_per_inviter_per_day: 10,
  }
  const { client } = await renderHome({
    ...campaign,
    invitation_policy: policy,
  })
  expect(
    screen.getByText(/limit is 3 per signup IP in any 7-day period/)
  ).toBeVisible()
  expect(
    screen.getByText(/Up to 10 rewarded referrals per inviter in any 24-hour/)
  ).toBeVisible()
  expect(
    screen.getByRole('link', { name: /Invite friends/ })
  ).toHaveTextContent('Up to 10 rewarded referrals per 24 hours')
  expect(screen.queryByText(/different signup IPs/)).toBeNull()
  client.setQueryData(STATUS_QUERY_KEY, {
    ...campaign,
    invitation_policy: { ...policy, enabled: false },
  })
  await waitFor(() => expect(screen.queryByText(/per signup IP/)).toBeNull())
  expect(
    screen.getByRole('link', { name: /Invite friends/ })
  ).toHaveTextContent('Unlimited eligible referrals')
})

it('keeps the one-time trial informational and links straight to referrals after sign-in', async () => {
  useAuthStore.getState().auth.setUser({ id: 1, username: 'member', role: 1 })
  await renderHome()
  expect(screen.getByText('Once per new account at signup')).toBeVisible()
  expect(
    screen.queryByRole('link', { name: /New user trial/ })
  ).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Invite friends/ })).toHaveAttribute(
    'href',
    '/wallet#referral'
  )
})

it('hides unavailable signup and referral tickets while keeping the post offer', async () => {
  await renderHome({ starlight_fen: { post: 200, likes: 100 } })
  expect(screen.queryByText('New user trial')).not.toBeInTheDocument()
  expect(screen.queryByText('Invite friends')).not.toBeInTheDocument()
  expect(screen.getByText(/public for 8 hours/)).toBeVisible()
  expect(screen.getByText('One claim per post')).toBeVisible()
  expect(screen.getByText(/fake likes/)).toBeVisible()
})

it('counts only full groups of ten likes, starting with the 25-like example', async () => {
  const user = userEvent.setup()
  await renderHome()
  const input = screen.getByRole('combobox', { name: 'Post likes' })
  const estimate = screen.getByRole('status')
  expect(input).toHaveDisplayValue('25 likes')
  expect(estimate).toHaveTextContent(/^4\s*CNY$/)
  for (const [likes, amount] of [
    ['0', '2'],
    ['9', '2'],
    ['10', '3'],
    ['20', '4'],
    ['50', '7'],
    ['100', '12'],
  ]) {
    await user.selectOptions(input, likes)
    expect(estimate.textContent?.replaceAll(' ', '')).toBe(`${amount}CNY`)
  }
})

it('retains the configured fractional amounts when switching languages or falling back', async () => {
  const { i18n } = await renderHome({
    starlight_fen: { signup: 25, post: 177, likes: 35 },
  })
  expect(
    screen.getByRole('link', { name: /New user trial/ })
  ).toHaveTextContent('0.25')
  expect(screen.queryByText('Invite friends')).not.toBeInTheDocument()
  const estimate = screen.getByRole('status')
  for (const [language, amount] of [
    ['en', '2.47'],
    ['fr', '2,47'],
    ['zhCN', '2.47'],
    ['ru', '2,47'],
    ['zhTW', '2.47'],
    ['vi', '2,47'],
    ['ja', '2.47'],
    ['bad_locale!', new Intl.NumberFormat().format(2.47)],
  ]) {
    await act(async () => {
      await i18n.changeLanguage(language)
    })
    expect(estimate).toHaveTextContent(amount)
  }
})

it.each([
  ['zhCN', zhCN, /不可提现/],
  ['zhTW', zhTW, /不可提領/],
] as const)(
  'keeps %s claim rules short on desktop and balances narrow lines',
  async (language, messages, restriction) => {
    const user = userEvent.setup()
    const { i18n } = await renderHome()
    await user.click(screen.getByRole('button', { name: /Join the group/ }))
    i18n.addResourceBundle(language, 'translation', messages.translation)
    await act(async () => {
      await i18n.changeLanguage(language)
    })

    const rules = screen.getByText(restriction)
    // The desktop dialog fits 37 full-width characters at text-xs.
    expect(rules.textContent?.length).toBeLessThanOrEqual(37)
    expect(rules).toHaveClass('text-balance')
  }
)

it('retries failed QR loads and returns to the selected estimate without stacking dialogs', async () => {
  const user = userEvent.setup()
  await renderHome()
  await user.selectOptions(screen.getByRole('combobox'), '50')
  await user.click(screen.getByRole('button', { name: /Join the group/ }))
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(screen.getByText(/post link and a screenshot/)).toBeVisible()
  expect(screen.getByText(/once per post/i)).toHaveTextContent(
    'Credits are for platform use only and cannot be withdrawn.'
  )
  const image = screen.getByRole('img', { name: 'Support QR code' })
  expect(image).toHaveAttribute('src', '/group.png')
  fireEvent.error(image)
  expect(screen.getByRole('alert')).toHaveTextContent('Failed to load image')
  await user.click(screen.getByRole('button', { name: 'Retry' }))
  expect(screen.getByRole('img', { name: 'Support QR code' })).toHaveAttribute(
    'src',
    '/group.png'
  )
  await user.click(screen.getByRole('button', { name: 'Back to rewards' }))
  expect(screen.getByRole('combobox')).toHaveValue('50')
  expect(screen.getByRole('status')).toHaveTextContent(/^7\s*CNY$/)
})

it('explains a missing QR code and allows returning to the campaign', async () => {
  const user = userEvent.setup()
  await renderHome({ ...campaign, top_notice_qrcode: ' ' })
  await user.click(screen.getByRole('button', { name: /Join the group/ }))
  expect(screen.getByRole('status')).toHaveTextContent(
    'Customer service QR code is not configured yet'
  )
  expect(screen.queryByRole('img')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Back to rewards' }))
  expect(screen.getByRole('combobox', { name: 'Post likes' })).toBeVisible()
})
