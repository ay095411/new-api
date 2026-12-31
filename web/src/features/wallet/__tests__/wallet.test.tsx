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
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { SystemStatus } from '@/features/auth/types'
import en from '@/i18n/locales/en.json'
import { api } from '@/lib/api'
import { formatQuota } from '@/lib/format'
import { STATUS_QUERY_KEY } from '@/lib/status-query'

import { Wallet } from '..'

const i18n = createInstance()
beforeEach(async () => {
  await i18n
    .use(initReactI18next)
    .init({ lng: 'en', resources: { en }, nsSeparator: false })
})
afterEach(() => {
  vi.restoreAllMocks()
})

function renderWallet(
  options: {
    topup?: Record<string, unknown>
    account?: Record<string, number>
    status?: Partial<SystemStatus>
    showReferral?: boolean
    pendingPlans?: Promise<void>
    plans?: {
      plan: { id: number; title: string; price_amount: number }
      xunhu_quote?: { money: string; processing_fee: string }
    }[]
    failBalance?: boolean
    failTopup?: boolean
  } = {}
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  client.setQueryData(STATUS_QUERY_KEY, { price: 1, ...options.status })
  const data: Record<string, unknown> = {
    '/api/user/self': {
      quota: 5000000,
      used_quota: 1000000,
      request_count: 123,
      aff_count: 1,
      ...options.account,
    },
    '/api/user/topup/info': {
      enable_online_topup: true,
      min_topup: 10,
      amount_options: [10, 20],
      pay_methods: [{ type: 'alipay', name: 'Alipay' }],
      ...options.topup,
    },
    '/api/subscription/self': { subscriptions: [], all_subscriptions: [] },
    '/api/subscription/plans': options.plans ?? [],
    '/api/user/xunhu/status': { status: 'pending' },
    '/api/user/aff': 'test',
  }
  const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/subscription/plans') await options.pendingPlans
    if (
      (url === '/api/user/self' && options.failBalance) ||
      (url === '/api/user/topup/info' && options.failTopup)
    ) {
      return { data: { success: false } }
    }
    return { data: { success: true, data: data[url] } }
  })
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { success: true, data: '10' } })
  render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <Wallet showReferral={options.showReferral} />
      </I18nextProvider>
    </QueryClientProvider>
  )
  return { get, post, user: userEvent.setup() }
}

it('scrolls to the referral section after the subscription layout settles and lets users tab to the link', async () => {
  const scroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
  let finishPlans!: () => void
  const pendingPlans = new Promise<void>((resolve) => {
    finishPlans = resolve
  })
  const { user } = renderWallet({
    showReferral: true,
    plans: [{ plan: { id: 1, title: 'Monthly', price_amount: 12 } }],
    pendingPlans,
  })
  const link = await screen.findByRole('textbox', { name: 'Referral link:' })
  const referral = screen.getByRole('region', { name: 'Referral Program' })
  expect(referral).toHaveAttribute('id', 'referral')
  expect(scroll.mock.contexts).not.toContain(referral)
  await act(async () => finishPlans())
  expect(await screen.findByRole('heading', { name: 'Monthly' })).toBeVisible()
  expect(scroll.mock.contexts).toContain(referral)
  expect(referral).toHaveFocus()
  await user.tab()
  expect(link).toHaveFocus()
  await user.tab()
  expect(
    screen.getByRole('button', { name: 'Copy referral link' })
  ).toHaveFocus()
})

it('leaves wallet scroll and focus unchanged without a referral link target', async () => {
  const scroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
  renderWallet()
  const referral = await screen.findByRole('region', {
    name: 'Referral Program',
  })
  expect(scroll.mock.contexts).not.toContain(referral)
  expect(referral).not.toHaveFocus()
})

it('keeps balance on its own mobile row and lets customers refresh without losing the amount', async () => {
  const { get, user } = renderWallet()
  expect(await screen.findByText('Current Balance')).toBeVisible()
  expect(screen.getByRole('group', { name: 'Current Balance' })).toHaveClass(
    'col-span-2'
  )
  expect(await screen.findByRole('button', { name: /^10 / })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  const preset = await screen.findByRole('button', { name: /^20 / })
  await user.click(preset)
  expect(preset).toHaveAttribute('aria-pressed', 'true')
  expect(preset).toHaveClass('h-auto')
  get.mockResolvedValueOnce({
    data: { success: true, data: { quota: 10000000, request_count: 456 } },
  })
  await user.click(screen.getByRole('button', { name: 'Refresh balance' }))
  expect(await screen.findByText('456')).toBeVisible()
  expect(screen.getByLabelText('Custom Amount')).toHaveValue(20)
  fireEvent.change(screen.getByLabelText('Custom Amount'), {
    target: { value: '21' },
  })
  expect(preset).toHaveAttribute('aria-pressed', 'false')
  await screen.findByText('10', { selector: 'output span' })
})

it('keeps long balance and subscription details readable with large text', async () => {
  const quota = 90000000000000
  const title = 'TeamSubscription'.repeat(4)
  renderWallet({
    account: { quota },
    plans: [{ plan: { id: 1, title, price_amount: 12 } }],
  })
  const balance = await screen.findByText(formatQuota(quota))
  expect(balance).toHaveClass('wrap-anywhere', 'max-sm:text-xl')
  expect(await screen.findByRole('heading', { name: title })).not.toHaveClass(
    'truncate'
  )
  expect(
    screen.getByRole('combobox', { name: 'Billing Preference' })
  ).toHaveClass('whitespace-normal')
  expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled()
  fireEvent.click(screen.getByRole('button', { name: 'Subscribe Now' }))
  const purchase = await screen.findByRole('dialog')
  expect(within(purchase).getByText(title)).toHaveClass('wrap-anywhere')
  expect(
    within(purchase).getByRole('button', { name: 'Pay with Balance' })
  ).toBeEnabled()
})

it('distinguishes valid and total referrals and describes the active reward policy', async () => {
  renderWallet({
    account: {
      invitee_count: 7,
      aff_count: 3,
      aff_quota: 500000,
      aff_history_quota: 750000,
    },
    status: {
      inviter_reward_quota: 250000,
      invitation_policy: {
        enabled: true,
        max_per_ip: 1,
        window_days: 0,
        block_same_ip: true,
      },
    },
  })
  const card = within(
    await screen.findByRole('region', { name: 'Referral Program' })
  )
  expect(card.getByRole('group', { name: 'Total invites' })).toHaveTextContent(
    '7'
  )
  expect(card.getByRole('group', { name: 'Valid invites' })).toHaveTextContent(
    '3'
  )
  expect(card.getByRole('group', { name: 'Pending' })).toHaveTextContent(
    formatQuota(500000)
  )
  expect(card.getByRole('group', { name: 'Total Earned' })).toHaveTextContent(
    formatQuota(750000)
  )
  expect(card.getByText(/eligible signup/)).toHaveTextContent(
    formatQuota(250000)
  )
  expect(card.getByText(/Unlimited eligible referrals/)).toBeVisible()
  expect(card.getByText(/lifetime limit is 1 per signup IP/)).toBeVisible()
  expect(card.getByText(/different signup IPs/)).toBeVisible()
  expect(card.getByText(/bulk signups/)).toBeVisible()
})

it('keeps previous earnings available without advertising a disabled reward', async () => {
  renderWallet({
    account: { aff_quota: 500000 },
    status: { inviter_reward_quota: 0 },
  })
  const card = within(
    await screen.findByRole('region', { name: 'Referral Program' })
  )
  expect(
    card.getByText('Referral rewards are currently disabled.')
  ).toBeVisible()
  expect(
    card.getByRole('button', { name: 'Transfer to Balance' })
  ).toBeEnabled()
  expect(card.getByRole('group', { name: 'Total invites' })).toHaveTextContent(
    '-'
  )
  expect(card.getByRole('group', { name: 'Total Earned' })).toHaveTextContent(
    '-'
  )
  expect(card.queryByText(/eligible signup/)).not.toBeInTheDocument()
})

it('shows the 24-hour per-inviter cap and supports invitee-only referral rewards', async () => {
  renderWallet({
    account: { aff_quota: 0, invitee_count: 1, aff_count: 0 },
    status: {
      inviter_reward_quota: 0,
      invitee_reward_quota: 100000,
      invitation_policy: {
        enabled: true,
        max_per_ip: 1,
        window_days: 0,
        block_same_ip: true,
        max_per_inviter_per_day: 5,
      },
    },
  })
  const card = within(
    await screen.findByRole('region', { name: 'Referral Program' })
  )
  expect(
    card.getByText(/Invited friends receive .* on eligible signup/)
  ).toHaveTextContent(formatQuota(100000))
  expect(
    card.getByText(/Up to 5 rewarded referrals per inviter in any 24-hour/)
  ).toBeVisible()
  expect(
    card.queryByText('Referral rewards are currently disabled.')
  ).not.toBeInTheDocument()
})

it('follows the interface language for API request and referral counts and falls back for invalid locales', async () => {
  renderWallet({
    account: { request_count: 1234567, invitee_count: 12345, aff_count: 1234 },
  })
  await screen.findByText('1,234,567')
  await screen.findByRole('group', { name: 'Total invites' })
  for (const [lang, display, total, valid] of [
    ['fr', '1\u202f234\u202f567', '12\u202f345', '1\u202f234'],
    ['zhCN', '1,234,567', '12,345', '1,234'],
    ['ru', '1\u00a0234\u00a0567', '12\u00a0345', '1\u00a0234'],
    ['zhTW', '1,234,567', '12,345', '1,234'],
    ['vi', '1.234.567', '12.345', '1.234'],
    ['ja', '1,234,567', '12,345', '1,234'],
    ['en', '1,234,567', '12,345', '1,234'],
    ['invalid_locale', '1,234,567', '12,345', '1,234'],
  ]) {
    await act(() => i18n.changeLanguage(lang))
    expect(
      screen.getByText(display, { normalizer: (value) => value })
    ).toBeVisible()
    expect(
      screen.getByRole('group', { name: i18n.t('Total invites') }).textContent
    ).toContain(total)
    expect(
      screen.getByRole('group', { name: i18n.t('Valid invites') }).textContent
    ).toContain(valid)
  }
})

it('shows a retry instead of a fictitious zero balance and follows the referral link after recovery', async () => {
  const options = { failBalance: true, showReferral: true }
  const { user } = renderWallet(options)
  expect(await screen.findByText('Failed to load balance')).toBeVisible()
  expect(screen.queryByText('Current Balance')).toBeNull()
  expect(screen.queryByText('Total Earned')).toBeNull()
  options.failBalance = false
  await user.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByText('123')).toBeVisible()
  expect(screen.getByRole('region', { name: 'Referral Program' })).toHaveFocus()
})

it('keeps orders available while a failed top-up configuration is retried', async () => {
  const options = { failTopup: true }
  const { user } = renderWallet(options)
  expect(await screen.findByText('Failed to load top-up options')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Order History' })).toBeEnabled()
  expect(screen.queryByRole('link', { name: 'Buy Code' })).toBeNull()
  options.failTopup = false
  await user.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByLabelText('Custom Amount')).toBeVisible()
})

it('focuses redemption from the wallet shortcut and only submits a nonblank code once', async () => {
  const { user, post, get } = renderWallet()
  const field = await screen.findByLabelText('Have a Code?')
  await user.click(screen.getByRole('button', { name: 'Redemption Code' }))
  expect(field).toHaveFocus()
  await user.tab()
  expect(screen.getByRole('link', { name: 'Buy Code' })).toHaveFocus()
  await user.tab({ shift: true })
  expect(field).toHaveFocus()
  await user.type(field, '   ')
  expect(screen.getByRole('button', { name: 'Redeem' })).toBeDisabled()
  await user.type(field, 'sample-code  {Enter}')
  expect(
    post.mock.calls
      .filter(([url]) => url === '/api/user/topup')
      .map(([, payload]) => payload)
  ).toEqual([{ key: 'sample-code' }])
  expect(field).toHaveValue('')
  expect(
    get.mock.calls.filter(([url]) => url === '/api/user/self')
  ).toHaveLength(2)
})

it('hides the redemption shortcut and form when redemption is unavailable', async () => {
  renderWallet({ topup: { enable_redemption: false } })
  await screen.findByLabelText('Custom Amount')
  expect(screen.queryByRole('button', { name: 'Redemption Code' })).toBeNull()
  expect(screen.queryByLabelText('Have a Code?')).toBeNull()
  expect(screen.queryByRole('link', { name: 'Buy Code' })).toBeNull()
})

it('does not offer payment for a previous valid amount after an invalid edit', async () => {
  const { post } = renderWallet()
  const input = await screen.findByLabelText('Custom Amount')
  const pay = () => screen.getByRole('button', { name: /Alipay/ })
  expect(pay()).toBeEnabled()
  post.mockClear()
  for (const value of ['-2', '20.5', '', '0']) {
    fireEvent.change(input, { target: { value } })
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(pay()).toBeDisabled()
  }
  expect(post).not.toHaveBeenCalled()
  fireEvent.change(input, { target: { value: '20' } })
  expect(input).not.toHaveAttribute('aria-invalid', 'true')
  expect(pay()).toBeEnabled()
  expect(
    await screen.findByRole('status', { name: 'Amount to pay:' })
  ).toHaveTextContent('10')
})

it('keeps the latest quote when an earlier amount finishes last', async () => {
  const { post, user } = renderWallet()
  const field = await screen.findByLabelText('Custom Amount')
  await waitFor(() =>
    expect(
      screen.getByRole('status', { name: 'Amount to pay:' })
    ).toHaveTextContent('10')
  )
  let finishEarlier!: () => void
  const earlier = new Promise<{ data: { success: boolean; data: string } }>(
    (resolve) => {
      finishEarlier = () => resolve({ data: { success: true, data: '25' } })
    }
  )
  post
    .mockReturnValueOnce(earlier)
    .mockResolvedValueOnce({ data: { success: true, data: '32' } })
  fireEvent.change(field, { target: { value: '25' } })
  fireEvent.change(field, { target: { value: '32' } })
  await screen.findByText('32')
  await act(async () => finishEarlier())
  expect(screen.getByText('32')).toBeVisible()
  screen.getByRole('button', { name: 'Pay with Alipay' }).focus()
  await user.keyboard('{Enter}')
  expect(await screen.findByRole('alertdialog')).toHaveTextContent(
    'Confirm Payment'
  )
})

it('allows retry after an unavailable quote without confirming a zero payment', async () => {
  const { post, user } = renderWallet()
  const method = await screen.findByRole('button', { name: 'Pay with Alipay' })
  let failQuote!: () => void
  const pending = new Promise<{ data: { success: false } }>((resolve) => {
    failQuote = () => resolve({ data: { success: false } })
  })
  post.mockReturnValueOnce(pending)
  await user.click(method)
  expect(method).toBeDisabled()
  expect(method).toHaveAttribute('aria-busy', 'true')
  await act(async () => failQuote())
  expect(method).toBeEnabled()
  expect(method).toHaveAttribute('aria-busy', 'false')
  expect(screen.queryByRole('alertdialog')).toBeNull()
  expect(
    screen.getByText(
      'Could not calculate the payment amount. Select a payment method to retry.'
    )
  ).toBeVisible()
  await user.click(method)
  expect(await screen.findByRole('alertdialog')).toHaveTextContent('Alipay')
})

it('lets a keyboard user review a fixed product without requesting a custom quote', async () => {
  const { user, post } = renderWallet({
    topup: {
      enable_online_topup: false,
      enable_creem_topup: true,
      creem_products: [
        { name: 'Cloud', price: 10, quota: 100, productId: 'sample' },
      ],
    },
  })
  const product = await screen.findByRole('button', { name: /Cloud/ })
  product.focus()
  await user.keyboard('{Enter}')
  expect(await screen.findByRole('dialog')).toHaveTextContent('Cloud')
  expect(post).not.toHaveBeenCalled()
})

it('distinguishes an unavailable balance from insufficient credit in the subscription review', async () => {
  const { user } = renderWallet({
    failBalance: true,
    plans: [{ plan: { id: 1, title: 'Monthly', price_amount: 12 } }],
  })
  await screen.findByText('Failed to load balance')
  await user.click(await screen.findByRole('button', { name: 'Subscribe Now' }))
  const purchase = await screen.findByRole('dialog')
  expect(within(purchase).getByText('Unavailable')).toBeVisible()
  expect(within(purchase).queryByText('Insufficient balance')).toBeNull()
  expect(
    within(purchase).getByRole('button', { name: 'Pay with Balance' })
  ).toBeDisabled()
})

it('avoids quoting unavailable methods and keeps redemption accessible', async () => {
  const { post } = renderWallet({ topup: { pay_methods: [] } })
  await screen.findByText(
    'No payment methods available. Please contact administrator.'
  )
  const amount = screen.getByLabelText('Custom Amount')
  fireEvent.change(amount, { target: { value: '45' } })
  expect(post).not.toHaveBeenCalled()
  expect(screen.getByLabelText('Have a Code?')).toBeEnabled()
})

it('shows only the Waffo methods when there is no standard payment provider', async () => {
  const { user } = renderWallet({
    topup: {
      enable_online_topup: false,
      enable_waffo_topup: true,
      waffo_min_topup: 10,
      pay_methods: [],
      waffo_pay_methods: [{ name: 'Waffo Express' }],
    },
  })
  await screen.findByText('Waffo Payment')
  expect(screen.queryByText('Payment Method')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Waffo Express' }))
  expect(await screen.findByRole('alertdialog')).toHaveTextContent(
    'Waffo Express'
  )
})
const xunhuTopup = {
  enable_online_topup: false,
  enable_xunhu_topup: true,
  xunhu_min_topup: 2,
  xunhu_unit_price: 7,
  xunhu_fee_percent: 1.6,
  pay_methods: [{ type: 'xunhu_alipay', name: 'Alipay (XunhuPay)' }],
}
const checkout = {
  trade_no: 'XHT123',
  money: '14.22',
  processing_fee: '0.22',
  url_qrcode: 'https://api.xunhupay.com/qr',
  url: 'https://api.xunhupay.com/pay',
}

it('pairs the single Alipay action with a fee breakdown and clears stale amounts after an invalid edit', async () => {
  const { user, post } = renderWallet({ topup: xunhuTopup })
  post.mockResolvedValue({
    data: { success: true, data: '142.24', processing_fee: '2.24' },
  })
  const amounts = await screen.findByRole('group', { name: 'Recharge Amount' })
  const payment = screen.getByRole('group', { name: 'Payment' })
  expect(amounts).toHaveClass('min-w-0')
  expect(payment).toHaveClass('min-w-0')
  expect(payment.closest('.wallet-funding')).toHaveClass(
    'grid-cols-1',
    '@4xl:grid-cols-[minmax(0,1fr)_34%]'
  )
  const input = within(amounts).getByLabelText('Custom Amount')
  await user.click(within(amounts).getByRole('button', { name: /^20 / }))
  expect(input).toHaveValue(20)
  const quote = within(payment).getByRole('status', { name: 'Amount to pay:' })
  await waitFor(() => expect(quote).toHaveTextContent('¥ 142.24'))
  expect(quote).toHaveTextContent('¥ 140')
  expect(quote).toHaveTextContent('1.6%')
  expect(quote).toHaveTextContent('+¥ 2.24')
  const alipay = within(payment).getByRole('button', {
    name: 'Pay with Alipay',
  })
  expect(alipay).toHaveClass('w-full', 'justify-center', 'whitespace-normal')
  expect(alipay).toHaveTextContent('Pay with Alipay')
  expect(alipay).toHaveAttribute('aria-haspopup', 'dialog')
  expect(alipay).toHaveAccessibleDescription(/142\.24/)
  expect(payment).not.toHaveTextContent('XunhuPay')
  await user.clear(input)
  expect(quote).not.toHaveTextContent('¥')
  expect(within(payment).getByRole('button', { name: /Alipay/ })).toBeDisabled()
})

it('keeps multiple payment options visible with their own limits and no fee on the regular quote', async () => {
  const { user, post } = renderWallet({
    topup: {
      ...xunhuTopup,
      enable_stripe_topup: true,
      pay_methods: [
        ...xunhuTopup.pay_methods,
        { type: 'stripe', name: 'Stripe', min_topup: 20 },
      ],
    },
  })
  const stripe = await screen.findByRole('button', { name: /Stripe/ })
  expect(stripe).toBeDisabled()
  const methods = screen.getByRole('group', { name: 'Payment Method' })
  expect(within(methods).getAllByRole('button')).toHaveLength(2)
  expect(
    within(methods).getByRole('button', { current: true })
  ).toHaveTextContent('Alipay')
  post.mockResolvedValue({ data: { success: true, data: '20' } })
  await user.click(screen.getByRole('button', { name: /^20 / }))
  await user.click(screen.getByRole('button', { name: 'Stripe' }))
  const confirm = await screen.findByRole('alertdialog')
  expect(confirm).toHaveTextContent('Stripe')
  expect(confirm).not.toHaveTextContent('Processing fee')
  await user.keyboard('{Escape}')
  expect(
    screen.getByRole('status', { name: 'Amount to pay:' })
  ).not.toHaveTextContent('1.6%')
  expect(
    within(methods).getByRole('button', { current: true })
  ).toHaveTextContent('Stripe')
  expect(methods).toHaveTextContent('1.6%')
})

it('uses the XunhuPay quote and QR checkout and refreshes credit only after confirmation', async () => {
  const { user, get, post } = renderWallet({ topup: xunhuTopup })
  post.mockImplementation(async (url) => ({
    data: {
      success: true,
      data: url === '/api/user/xunhu/pay' ? checkout : '14.22',
      processing_fee: '0.22',
    },
  }))
  await user.click(
    await screen.findByRole('button', { name: 'Pay with Alipay' })
  )
  expect(post.mock.calls[0]?.slice(0, 2)).toEqual([
    '/api/user/xunhu/amount',
    { amount: 2 },
  ])
  const confirm = await screen.findByRole('alertdialog')
  expect(confirm).toHaveTextContent('14.22')
  expect(confirm).toHaveTextContent('Processing fee')
  expect(confirm).toHaveTextContent('0.22')
  expect(confirm).not.toHaveTextContent('XunhuPay')
  await user.click(
    within(confirm).getByRole('button', { name: 'Confirm Payment' })
  )
  const qr = await screen.findByRole('img', { name: 'Scan with Alipay' })
  expect(qr).toHaveAttribute('src', checkout.url_qrcode)
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveTextContent('14.22')
  expect(dialog).toHaveTextContent('0.22')
  expect(dialog).not.toHaveTextContent('XunhuPay')
  expect(
    get.mock.calls.filter(([url]) => url === '/api/user/self')
  ).toHaveLength(1)
  get.mockResolvedValueOnce({
    data: { success: true, data: { status: 'success' } },
  })
  await user.click(screen.getByRole('button', { name: 'Check payment status' }))
  await waitFor(() =>
    expect(
      get.mock.calls.filter(([url]) => url === '/api/user/self')
    ).toHaveLength(2)
  )
  expect(screen.queryByRole('img', { name: 'Scan with Alipay' })).toBeNull()
})

it('keeps XunhuPay subscription orders separate from Epay', async () => {
  const { user, post } = renderWallet({
    topup: xunhuTopup,
    plans: [
      {
        plan: { id: 5, title: 'Monthly', price_amount: 2 },
        xunhu_quote: { money: '14.22', processing_fee: '0.22' },
      },
    ],
  })
  await user.click(await screen.findByRole('button', { name: 'Subscribe Now' }))
  const purchase = await screen.findByRole('dialog')
  const button = within(purchase).getByRole('button', {
    name: /Alipay/,
  })
  expect(button).toHaveTextContent('14.22')
  expect(button).toHaveTextContent('0.22')
  expect(button).not.toHaveTextContent('XunhuPay')
  post.mockResolvedValueOnce({
    data: { success: true, data: { ...checkout, trade_no: 'XHS123' } },
  })
  await user.click(button)
  await screen.findByRole('img', { name: 'Scan with Alipay' })
  expect(post.mock.calls.at(-1)?.slice(0, 2)).toEqual([
    '/api/subscription/xunhu/pay',
    { plan_id: 5, expected_money: '14.22' },
  ])
})
it('does not offer XunhuPay for token amounts that would lose credit on settlement', async () => {
  const { post } = renderWallet({
    topup: { ...xunhuTopup, xunhu_token_unit: 500000, xunhu_min_topup: 500000 },
  })
  post.mockImplementation(async (_url, body) => ({
    data: {
      success: (body as { amount: number }).amount === 500000,
      data: '7.00',
    },
  }))
  const field = await screen.findByLabelText('Custom Amount')
  expect(field).toHaveValue(500000)
  fireEvent.change(field, { target: { value: '500001' } })
  expect(
    await screen.findByText('Top up in multiples of 500000 tokens')
  ).toBeVisible()
  expect(screen.getByRole('button', { name: /Alipay/ })).toBeDisabled()
})
