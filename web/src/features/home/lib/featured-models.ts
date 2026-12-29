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
import type { PricingModel } from '@/features/pricing/types'

type ModelOrderInput =
  | { recommended?: string[]; requests?: string[] }
  | null
  | undefined

/**
 * Pick the models the landing page highlights.
 *
 * Models with the highest request count come first, followed by
 * admin-recommended models and then the remaining catalogue to fill any
 * leftover slots. The same selection feeds the featured grid and the copyable
 * quickstart sample, so both name a model the site actually serves.
 */
export function pickFeaturedModels(
  models: PricingModel[],
  modelOrder: ModelOrderInput,
  limit: number
): PricingModel[] {
  if (models.length === 0 || limit <= 0) return []

  const byName = new Map(models.map((model) => [model.model_name, model]))
  const picked: PricingModel[] = []
  const pickedNames = new Set<string>()

  const prioritizedNames = [
    ...(modelOrder?.requests ?? []),
    ...(modelOrder?.recommended ?? []),
  ]

  for (const name of prioritizedNames) {
    const model = byName.get(name)
    if (!model || pickedNames.has(name)) continue
    picked.push(model)
    pickedNames.add(name)
    if (picked.length >= limit) return picked
  }

  for (const model of models) {
    if (picked.length >= limit) break
    if (pickedNames.has(model.model_name)) continue
    picked.push(model)
    pickedNames.add(model.model_name)
  }

  return picked
}
