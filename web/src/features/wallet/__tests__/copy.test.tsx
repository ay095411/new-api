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
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { beforeEach, expect, it, vi } from 'vitest'

import { BillingHistoryDialog } from '@/features/wallet/components/dialogs/billing-history-dialog'
import en from '@/i18n/locales/en.json'
import zh from '@/i18n/locales/zh.json'
import { api } from '@/lib/api'

import { RechargeFormCard } from '../components/recharge-form-card'

const i18n = createInstance()

beforeEach(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'zh',
    fallbackLng: false,
    nsSeparator: false,
    resources: { en, zh },
    interpolation: { escapeValue: false },
  })
})

it('translates billing history statuses and updates them when the language changes', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: {
        total: 3,
        items: ['success', 'pending', 'expired'].map((status, id) => ({
          id,
          status,
          amount: 10,
          money: 10,
          trade_no: `order-${id}`,
          payment_method: 'stripe',
          create_time: 1,
        })),
      },
    },
  })
  render(
    <I18nextProvider i18n={i18n}>
      <BillingHistoryDialog open onOpenChange={vi.fn()} />
    </I18nextProvider>
  )
  await screen.findByText('order-0')
  for (const label of ['成功', '待确认', '已过期']) {
    expect(screen.getByText(label)).toBeVisible()
  }
  await act(() => i18n.changeLanguage('en'))
  for (const label of ['Success', 'Pending', 'Expired']) {
    expect(screen.getByText(label)).toBeVisible()
  }
})

it.each([
  { priceRatio: 7.3, paid: '584', saved: '146', full: '146' },
  { priceRatio: 0.000123, paid: '0.0098', saved: '0.0025', full: '0.0025' },
])(
  'translates recharge presets and minimum amount without changing precision at price ratio $priceRatio',
  async ({ priceRatio, paid, saved, full }) => {
    render(
      <I18nextProvider i18n={i18n}>
        <RechargeFormCard
          topupInfo={{
            enable_online_topup: true,
            enable_stripe_topup: false,
            pay_methods: [],
            min_topup: 1,
            stripe_min_topup: 1,
            amount_options: [100, 20],
            discount: {},
          }}
          presetAmounts={[{ value: 100, discount: 0.8 }, { value: 20 }]}
          selectedPreset={null}
          topupAmount={1}
          paymentAmount={priceRatio}
          priceRatio={priceRatio}
          calculating={false}
          paymentLoading={null}
          redemptionCode=''
          redeeming={false}
          onSelectPreset={vi.fn()}
          onTopupAmountChange={vi.fn()}
          onPaymentMethodSelect={vi.fn()}
          onRedemptionCodeChange={vi.fn()}
          onRedeem={vi.fn()}
        />
      </I18nextProvider>
    )
    expect(screen.getByRole('button', { name: /^100 / })).toHaveTextContent(
      `优惠 20%支付 ${paid} • 节省 ${saved}`
    )
    expect(screen.getByRole('button', { name: /^20 / })).toHaveTextContent(
      `支付 ${full}`
    )
    expect(screen.getByPlaceholderText('最低 1')).toBeVisible()
    await act(() => i18n.changeLanguage('en'))
    expect(screen.getByRole('button', { name: /^100 / })).toHaveTextContent(
      `20% OFFPay ${paid} • Save ${saved}`
    )
    expect(screen.getByRole('button', { name: /^20 / })).toHaveTextContent(
      `Pay ${full}`
    )
    expect(screen.getByPlaceholderText('Minimum 1')).toBeVisible()
  }
)

it('displays the default redemption shop quick-entry link and respects a custom topupLink', () => {
  const baseProps = {
    topupInfo: {
      enable_online_topup: false,
      enable_stripe_topup: false,
      pay_methods: [],
      min_topup: 1,
      stripe_min_topup: 1,
      amount_options: [],
      discount: {},
    },
    presetAmounts: [],
    selectedPreset: null,
    topupAmount: 1,
    paymentAmount: 1,
    calculating: false,
    paymentLoading: null,
    redemptionCode: '',
    redeeming: false,
    onSelectPreset: vi.fn(),
    onTopupAmountChange: vi.fn(),
    onPaymentMethodSelect: vi.fn(),
    onRedemptionCodeChange: vi.fn(),
    onRedeem: vi.fn(),
  }

  const { rerender } = render(
    <I18nextProvider i18n={i18n}>
      <RechargeFormCard {...baseProps} />
    </I18nextProvider>
  )

  const defaultLink = screen.getByRole('link', { name: '购买兑换码' })
  expect(defaultLink).toHaveAttribute('href', 'https://wzyp.cn/shop/FBQSV65P')
  expect(defaultLink).toHaveAttribute('target', '_blank')
  expect(defaultLink).toHaveAttribute('rel', 'noopener noreferrer')
  expect(defaultLink).toHaveTextContent('即时发卡')
  expect(defaultLink).toHaveAccessibleDescription(/购买后.*输入兑换码/)
  expect(defaultLink).toHaveClass('w-full', 'whitespace-normal')
  const redemption = defaultLink.closest('.wallet-redemption')
  expect(redemption).toHaveClass(
    'grid-cols-1',
    '@4xl:grid-cols-[minmax(0,1fr)_34%]'
  )
  expect(redemption).toContainElement(
    screen.getByRole('textbox', { name: '有兑换码吗？' })
  )
  expect(screen.queryByText('https://wzyp.cn/shop/FBQSV65P')).toBeNull()

  rerender(
    <I18nextProvider i18n={i18n}>
      <RechargeFormCard
        {...baseProps}
        topupLink='https://custom.example/shop'
      />
    </I18nextProvider>
  )

  expect(screen.getByRole('link', { name: '购买兑换码' })).toHaveAttribute(
    'href',
    'https://custom.example/shop'
  )
})

it('loads history only while open and fetches updated orders on reopen', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: { items: [], total: 0 } },
  })
  const dialog = (open: boolean) => (
    <I18nextProvider i18n={i18n}>
      <BillingHistoryDialog open={open} onOpenChange={vi.fn()} />
    </I18nextProvider>
  )
  const view = render(dialog(false))
  expect(get).not.toHaveBeenCalled()
  await act(() => i18n.changeLanguage('en'))
  view.rerender(dialog(true))
  expect(await screen.findByText('No billing records found')).toBeVisible()
  view.rerender(dialog(false))
  const order = 'order-very-long-123456789012345678901234567890'
  get.mockResolvedValueOnce({
    data: {
      success: true,
      data: {
        items: [
          {
            id: 1,
            trade_no: order,
            status: 'success',
            amount: 42,
            money: 42,
            payment_method: 'stripe',
            create_time: 1,
          },
        ],
        total: 1,
      },
    },
  })
  view.rerender(dialog(true))
  expect(await screen.findByText(order)).toHaveClass('wrap-anywhere')
  expect(
    screen.getByRole('button', { name: 'Copy order number' })
  ).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  expect(
    screen.getByRole('textbox', { name: 'Search by order number...' })
  ).toBeVisible()
})

it('distinguishes a failed order lookup from an empty result and lets the user retry', async () => {
  await act(() => i18n.changeLanguage('en'))
  vi.spyOn(api, 'get')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({
      data: { success: true, data: { items: [], total: 0 } },
    })
  render(
    <I18nextProvider i18n={i18n}>
      <BillingHistoryDialog open onOpenChange={vi.fn()} />
    </I18nextProvider>
  )
  expect(
    await screen.findByText('Failed to load billing history')
  ).toBeVisible()
  expect(screen.queryByText('No billing records found')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByText('No billing records found')).toBeVisible()
})
