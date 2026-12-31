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
import { useTranslation } from 'react-i18next'

import type { SystemStatus } from '@/features/auth/types'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

export function ReferralPolicyNote(props: {
  policy: SystemStatus['invitation_policy']
}) {
  const { t, i18n } = useTranslation()
  const policy = props.policy
  if (!policy?.enabled) return null

  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const limit = formatNumber(policy.max_per_ip, locale)
  const dailyLimit = policy.max_per_inviter_per_day ?? 0
  return (
    <span>
      {policy.window_days === 0
        ? t('The lifetime limit is {{limit}} per signup IP across the site.', {
            limit,
          })
        : t(
            'The sitewide limit is {{limit}} per signup IP in any {{days}}-day period.',
            {
              limit,
              days: formatNumber(policy.window_days, locale),
            }
          )}
      {policy.block_same_ip && (
        <> {t('Rewards require different signup IPs for both accounts.')}</>
      )}
      {dailyLimit > 0 && (
        <>
          {' '}
          {t(
            'Up to {{limit}} rewarded referrals per inviter in any 24-hour period.',
            { limit: formatNumber(dailyLimit, locale) }
          )}
        </>
      )}
    </span>
  )
}
