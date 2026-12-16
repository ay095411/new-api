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
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'

import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

import { ModelCostEstimator } from '../components/model-cost-estimator'
import type { PricingModel } from '../types'

const model: PricingModel = {
  id: 1,
  model_name: 'video',
  quota_type: 0,
  model_ratio: 1,
  completion_ratio: 1,
  enable_groups: ['default', 'vip'],
  group_ratio: { default: 1, vip: 0.5 },
  tags: '@mc1:4-30s~~~~480P+720P+1080P~~~~~1080p',
  billing_mode: 'tiered_expr',
  billing_expr:
    'u("resolution") == "720p" ? tier("hd", u("seconds") * 0.6) : tier("base", u("seconds") * 0.32)',
  billing_usage_schema: {
    seconds: { type: 'number', unit: 'second' },
    resolution: { enum: ['4k', '720p', '480p', '1080p'] },
  },
  billing_usage_examples: [{ label: 'HD', facts: { resolution: '1080p' } }],
}
const props = {
  model,
  priceRate: 1,
  usdExchangeRate: 1,
  tokenUnit: 'M',
  showRechargePrice: false,
  selectedGroup: 'default',
} as const

beforeEach(() => {
  useSystemConfigStore.getState().setConfig({
    currency: { ...DEFAULT_CURRENCY_CONFIG, quotaDisplayType: 'USD' },
  })
})
afterEach(() => {
  useSystemConfigStore
    .getState()
    .setConfig({ currency: { ...DEFAULT_CURRENCY_CONFIG } })
})

it('uses configured order and schema values while excluding hidden and paused resolutions from estimates', async () => {
  const user = userEvent.setup()
  render(<ModelCostEstimator {...props} />)
  expect(screen.queryByRole('button', { name: /4k/i })).toBeNull()
  expect(screen.getByRole('button', { name: /1080p Paused/i })).toBeDisabled()
  expect(
    screen.getByRole('button', { name: /480p/i, pressed: true })
  ).toBeVisible()
  expect(screen.getByText('$1.6')).toBeVisible()
  await user.click(screen.getByRole('button', { name: /720p/i }))
  expect(screen.getByText('$3')).toBeVisible()
})

it('keeps duration presets, keyboard slider and price in sync within the configured range', async () => {
  const user = userEvent.setup()
  render(<ModelCostEstimator {...props} />)
  const slider = screen.getByRole('slider', { name: 'Output duration' })
  for (const name of ['4s', '5s', '15s', '20s', '30s']) {
    expect(screen.getByRole('button', { name })).toBeVisible()
  }
  await user.click(screen.getByRole('button', { name: '15s' }))
  expect(slider).toHaveValue('15')
  expect(screen.getByText('$4.8')).toBeVisible()
  slider.focus()
  await user.keyboard('{End}')
  expect(
    screen.getByRole('button', { name: '30s', pressed: true })
  ).toBeVisible()
  await user.keyboard('{Home}')
  expect(screen.getByText('$1.28')).toBeVisible()
})

it('multiplies the complete per-task price after evaluating individual usage facts', async () => {
  const user = userEvent.setup()
  const task: PricingModel = {
    ...model,
    tags: '@mc1:8-12s~~~~~',
    billing_expr:
      'tier("clip", u("seconds") + u("images") + (u("sound") ? 2 : 0))',
    billing_usage_schema: {
      seconds: { type: 'number', unit: 'second' },
      images: { type: 'number', unit: 'count' },
      sound: { type: 'boolean' },
    },
  }
  render(<ModelCostEstimator {...props} model={task} selectedGroup='vip' />)
  expect(screen.getByRole('slider')).toHaveValue('8')
  expect(screen.queryByRole('button', { name: '15s' })).toBeNull()
  await user.click(screen.getByRole('switch', { name: 'sound' }))
  await user.click(screen.getByRole('button', { name: '2' }))
  const decrease = screen.getByRole('button', { name: 'Decrease quantity' })
  expect(decrease).toBeDisabled()
  expect(screen.getByText('$6')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Increase quantity' }))
  expect(screen.getByText('$12')).toBeVisible()
  await user.click(decrease)
  expect(screen.getByText('$6')).toBeVisible()
})

it('does not quote a fallback tier if all supported resolutions are paused', () => {
  render(
    <ModelCostEstimator
      {...props}
      model={{ ...model, tags: '@mc1:~~~~720p~~~~~720P' }}
    />
  )
  expect(screen.getByText('Unavailable')).toBeVisible()
  expect(screen.queryByText(/\$/)).toBeNull()
})

it('keeps a numeric input for unrecognized duration specifications', () => {
  render(
    <ModelCostEstimator
      {...props}
      model={{ ...model, tags: '@mc1:20-4s~~~~~' }}
    />
  )
  expect(screen.getByRole('spinbutton')).toHaveValue(5)
  expect(screen.queryByRole('slider')).toBeNull()
})
