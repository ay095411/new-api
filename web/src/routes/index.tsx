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
import { createFileRoute } from '@tanstack/react-router'
import i18next from 'i18next'

import { Home } from '@/features/home'
import { DEFAULT_SYSTEM_NAME } from '@/lib/constants'
import { readCachedStatus } from '@/lib/status-query'

export const Route = createFileRoute('/')({
  component: Home,
  /*
   * The landing page is the one page worth describing to link previews and
   * crawlers. The system name comes from the persisted status snapshot so the
   * share card carries this deployment's own branding.
   */
  head: () => {
    const cached = readCachedStatus()
    const cachedName = cached?.system_name
    const systemName =
      typeof cachedName === 'string' && cachedName.trim()
        ? cachedName.trim()
        : DEFAULT_SYSTEM_NAME
    const description = i18next.t(
      'Access a vast selection of models via a standard, unified API protocol. Power AI applications, manage digital assets, and connect the Future.'
    )

    return {
      meta: [
        { title: systemName },
        { name: 'description', content: description },
        { property: 'og:title', content: systemName },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
      ],
    }
  },
})
