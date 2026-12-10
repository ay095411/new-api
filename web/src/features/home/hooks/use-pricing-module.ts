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
import { useMemo } from 'react'

import { useStatus } from '@/hooks/use-status'
import { getModuleAccessFromStatus } from '@/lib/nav-modules'
import { useAuthStore } from '@/stores/auth-store'

export interface PricingModuleAccess {
  /** The pricing page is reachable, so links pointing at it are not dead. */
  enabled: boolean
  /** This visitor may read pricing data; otherwise the request would 401/403. */
  dataAvailable: boolean
}

/**
 * Resolve what the current visitor may do with the pricing module.
 *
 * Landing page sections that render `/api/pricing` data must check
 * `dataAvailable` before querying: the backend answers `403 pricing is
 * disabled` when the module is switched off, and `401` when it requires
 * sign-in. Both would otherwise surface as an error toast on the home page.
 */
export function usePricingModuleAccess(): PricingModuleAccess {
  const { status } = useStatus()
  const isAuthenticated = useAuthStore((state) => Boolean(state.auth.user))

  return useMemo(() => {
    const access = getModuleAccessFromStatus(
      status as Record<string, unknown> | null,
      'pricing'
    )
    // Until `/api/status` lands the module flags are unknown, and the default
    // is "enabled". Acting on that default would fire the request that 403s on
    // a deployment where pricing is switched off, so wait for the answer.
    const statusKnown = status !== null

    return {
      enabled: statusKnown && access.enabled,
      dataAvailable:
        statusKnown &&
        access.enabled &&
        (!access.requireAuth || isAuthenticated),
    }
  }, [isAuthenticated, status])
}
