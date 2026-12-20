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
import { Activity, BarChart3, RefreshCw, WalletCards } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ErrorState } from '@/components/error-state'
import { Button } from '@/components/ui/button'
import { IconBadge } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber, formatQuota } from '@/lib/format'
import { cn } from '@/lib/utils'

import type { UserWalletData } from '../types'

interface WalletStatsCardProps {
  user: UserWalletData | null
  loading: boolean
  onRefresh: () => void
}

export function WalletStatsCard(props: WalletStatsCardProps) {
  const { t, i18n } = useTranslation()
  const user = props.user
  if (!props.loading && !user) {
    return (
      <ErrorState
        className='bg-card min-h-36 gap-2 rounded-xl border py-4'
        title={t('Failed to load balance')}
        onRetry={props.onRefresh}
      />
    )
  }

  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const balance = user && formatQuota(user.quota)
  const stats = [
    {
      label: t('Total Usage'),
      value: user && formatQuota(user.used_quota),
      icon: BarChart3,
      tone: 'info',
    },
    {
      label: t('API Requests'),
      value: user && formatNumber(user.request_count, locale),
      icon: Activity,
      tone: 'chart-4',
    },
  ] as const

  return (
    <div
      className='wallet-overview bg-card grid grid-cols-2 items-center gap-y-3 overflow-hidden rounded-xl border px-4 py-3 wrap-anywhere sm:grid-cols-[1.35fr_1fr_1fr] sm:px-6 sm:py-5'
      aria-busy={props.loading}
    >
      <div
        role='group'
        aria-label={t('Current Balance')}
        className='col-span-2 min-w-0 sm:col-span-1 sm:pr-4'
      >
        <div className='flex items-center gap-2 text-sm font-medium'>
          <IconBadge tone='success' size='stat'>
            <WalletCards aria-hidden />
          </IconBadge>
          {t('Current Balance')}
          <Button
            variant='ghost'
            size='icon'
            className='text-muted-foreground rounded-full'
            onClick={props.onRefresh}
            disabled={props.loading}
            aria-label={t('Refresh balance')}
            title={t('Refresh balance')}
          >
            <RefreshCw
              aria-hidden
              className={props.loading ? 'motion-safe:animate-spin' : ''}
            />
          </Button>
        </div>
        <div
          className={cn(
            'mt-1 font-bold tracking-tight wrap-anywhere tabular-nums',
            balance && balance.length > 9
              ? 'max-sm:text-xl sm:text-2xl'
              : 'text-3xl sm:text-4xl'
          )}
          aria-live='polite'
        >
          {user ? balance : <Skeleton className='h-9 w-32 max-w-full' />}
        </div>
      </div>
      {stats.map((item) => (
        <div
          key={item.label}
          className='min-w-0 self-stretch last:border-l last:pl-3 sm:self-center sm:border-l sm:px-4'
        >
          <div className='text-muted-foreground flex items-center gap-1.5 text-xs font-medium sm:text-sm'>
            <IconBadge tone={item.tone} size='stat'>
              <item.icon aria-hidden />
            </IconBadge>
            {item.label}
          </div>
          <div
            className={cn(
              'mt-1 font-semibold tracking-tight wrap-anywhere tabular-nums',
              item.value && item.value.length > 10
                ? 'text-sm sm:text-base'
                : 'text-lg sm:text-2xl'
            )}
          >
            {user ? item.value : <Skeleton className='h-7 w-24 max-w-full' />}
          </div>
        </div>
      ))}
    </div>
  )
}
