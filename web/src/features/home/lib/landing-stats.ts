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

export interface LandingStats {
  /** Models this deployment actually serves. */
  models: number
  /** Distinct upstream providers behind those models. */
  vendors: number
  /** Supported API endpoint types. */
  endpoints: number
  /** Billing groups offered to users. */
  groups: number
}

/**
 * Derive the landing page stat strip from live pricing data.
 *
 * Every figure comes from the same `/api/pricing` payload the featured grid
 * already loads, so the page never advertises a capacity the deployment does
 * not have.
 */
export function buildLandingStats(
  models: PricingModel[],
  vendors: readonly unknown[],
  endpointMap: Record<string, unknown>,
  usableGroup: Record<string, unknown>
): LandingStats {
  const declaredEndpoints = new Set<string>()
  for (const model of models) {
    for (const type of model.supported_endpoint_types ?? []) {
      declaredEndpoints.add(type)
    }
  }

  const mappedEndpoints = Object.keys(endpointMap).length

  return {
    models: models.length,
    vendors: vendors.length,
    endpoints: mappedEndpoints > 0 ? mappedEndpoints : declaredEndpoints.size,
    groups: Object.keys(usableGroup).length,
  }
}

/** Whether the pricing payload carried enough data to render real figures. */
export function hasLandingStats(stats: LandingStats): boolean {
  return stats.models > 0
}
