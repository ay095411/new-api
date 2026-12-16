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

import { pickFeaturedModels } from '../featured-models'

function model(id: number, name: string): PricingModel {
  return {
    id,
    model_name: name,
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 1,
    enable_groups: ['default'],
  }
}

const catalogue = [
  model(1, 'gpt-4o-mini'),
  model(2, 'claude-sonnet-4'),
  model(3, 'gemini-2.5-pro'),
  model(4, 'deepseek-v3'),
  model(5, 'qwen-max'),
]

test('most-requested models come first in request-count order', () => {
  const picked = pickFeaturedModels(
    catalogue,
    {
      requests: ['qwen-max', 'deepseek-v3', 'claude-sonnet-4', 'gpt-4o-mini'],
      recommended: ['gemini-2.5-pro', 'deepseek-v3'],
    },
    4
  )

  expect(picked.map((item) => item.model_name)).toEqual([
    'qwen-max',
    'deepseek-v3',
    'claude-sonnet-4',
    'gpt-4o-mini',
  ])
})

test('admin-recommended models and catalogue fill remaining slots after requests', () => {
  const picked = pickFeaturedModels(
    catalogue,
    {
      requests: ['qwen-max'],
      recommended: ['deepseek-v3', 'qwen-max'],
    },
    4
  )

  expect(picked.map((item) => item.model_name)).toEqual([
    'qwen-max',
    'deepseek-v3',
    'gpt-4o-mini',
    'claude-sonnet-4',
  ])
})

test('unknown request or recommended names are skipped instead of leaving holes', () => {
  const picked = pickFeaturedModels(
    catalogue,
    {
      requests: ['retired-model', 'qwen-max'],
      recommended: ['also-retired', 'gemini-2.5-pro'],
    },
    3
  )

  expect(picked.map((item) => item.model_name)).toEqual([
    'qwen-max',
    'gemini-2.5-pro',
    'gpt-4o-mini',
  ])
})

test('an empty catalogue or a non-positive limit selects nothing', () => {
  expect(pickFeaturedModels([], { recommended: ['gpt-4o-mini'] }, 4)).toEqual(
    []
  )
  expect(pickFeaturedModels(catalogue, undefined, 0)).toEqual([])
})
