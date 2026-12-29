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
import { expect, test } from 'vitest'

import type { PricingModel } from '@/features/pricing/types'

import { buildLandingStats, hasLandingStats } from '../landing-stats'

function model(id: number, name: string, endpoints: string[]): PricingModel {
  return {
    id,
    model_name: name,
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 1,
    enable_groups: ['default'],
    supported_endpoint_types: endpoints,
  }
}

const catalogue = [
  model(1, 'gpt-4o', ['openai', 'openai_response']),
  model(2, 'claude-sonnet', ['anthropic']),
  model(3, 'gemini-pro', ['gemini', 'openai']),
]

test('counts models, providers and billing groups from live pricing data', () => {
  const stats = buildLandingStats(
    catalogue,
    [{ id: 1 }, { id: 2 }],
    { openai: {}, anthropic: {}, gemini: {} },
    { default: 1, vip: 0.8 }
  )

  expect(stats).toEqual({
    models: 3,
    vendors: 2,
    endpoints: 3,
    groups: 2,
  })
})

test('falls back to the endpoint types declared by models when none are mapped', () => {
  const stats = buildLandingStats(catalogue, [], {}, { default: 1 })

  expect(stats.endpoints).toBe(4)
})

test('an empty catalogue is reported as having no figures to show', () => {
  const stats = buildLandingStats([], [], {}, {})

  expect(stats.models).toBe(0)
  expect(hasLandingStats(stats)).toBe(false)
})
