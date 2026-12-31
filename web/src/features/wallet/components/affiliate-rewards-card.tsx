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
import { Clock, Coins, Info, Share2, UserCheck, Users } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { ReferralPolicyNote } from '@/components/referral-policy-note'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { IconBadge } from '@/components/ui/icon-badge'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import type { SystemStatus } from '@/features/auth/types'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber, formatQuota } from '@/lib/format'
import { cn } from '@/lib/utils'

import type { UserWalletData } from '../types'

interface AffiliateRewardsCardProps {
  user: UserWalletData | null
  policy: SystemStatus['invitation_policy']
  rewardQuota?: number
  inviteeRewardQuota?: number
  affiliateLink: string
  onTransfer: () => void
  complianceConfirmed?: boolean
  loading?: boolean
  showReferral?: boolean
}

export function AffiliateRewardsCard(props: AffiliateRewardsCardProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const complianceConfirmed = props.complianceConfirmed ?? true
  const card = useRef<HTMLDivElement>(null)
  const followedLink = useRef(false)

  useEffect(() => {
    if (!props.showReferral) {
      followedLink.current = false
      return
    }
    if (props.loading || followedLink.current || !card.current) return
    followedLink.current = true
    card.current.focus({ preventScroll: true })
    card.current.scrollIntoView({ block: 'start' })
  }, [props.loading, props.showReferral])

  if (props.loading) {
    return (
      <Card
        data-card-hover='false'
        className='wallet-referral min-w-0 gap-0 overflow-hidden py-0'
      >
        <CardHeader className='wallet-panel-header border-b px-4 py-3.5 !pb-3.5 sm:px-5 sm:py-4 sm:!pb-4'>
          <div className='flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between'>
            <div className='space-y-2'>
              <Skeleton className='h-5 w-36' />
              <Skeleton className='h-4 w-64 max-w-full' />
            </div>
            <Skeleton className='h-9 w-full rounded-xl lg:w-80' />
          </div>
        </CardHeader>
        <CardContent className='space-y-3.5 p-4 sm:p-5'>
          <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
            {[0, 1, 2, 3].map((index) => (
              <Skeleton key={index} className='h-16 rounded-xl' />
            ))}
          </div>
          <Skeleton className='h-8 w-full rounded-lg' />
        </CardContent>
      </Card>
    )
  }

  const user = props.user
  const policy = props.policy
  const hasRewards = (user?.aff_quota ?? 0) > 0
  const hasInviterReward = (props.rewardQuota ?? 0) > 0
  const hasInviteeReward = (props.inviteeRewardQuota ?? 0) > 0
  const rewardsLoaded =
    props.rewardQuota != null || props.inviteeRewardQuota != null
  const rewardsDisabled =
    !complianceConfirmed ||
    (rewardsLoaded && !hasInviterReward && !hasInviteeReward)
  const dailyLimit = policy?.enabled ? (policy.max_per_inviter_per_day ?? 0) : 0

  let rewardSummary: string | null = null
  let capSummary: string | null = null
  if (rewardsLoaded) {
    if (rewardsDisabled) {
      rewardSummary = t('Referral rewards are currently disabled.')
    } else if (hasInviterReward) {
      rewardSummary = t(
        'Earn {{amount}} for each eligible signup through your link.',
        { amount: formatQuota(props.rewardQuota ?? 0) }
      )
      capSummary =
        dailyLimit > 0
          ? t('Up to {{limit}} rewarded referrals per 24 hours', {
              limit: formatNumber(dailyLimit, locale),
            })
          : t('Unlimited eligible referrals')
    } else if (hasInviteeReward) {
      rewardSummary = t(
        'Invited friends receive {{amount}} on eligible signup.',
        { amount: formatQuota(props.inviteeRewardQuota ?? 0) }
      )
    }
  }

  const stats = [
    {
      label: t('Total invites'),
      value: formatNumber(user?.invitee_count, locale),
      icon: Users,
      iconClass: 'text-sky-600 dark:text-sky-400',
      valueClass: undefined,
    },
    {
      label: t('Valid invites'),
      value: formatNumber(user?.aff_count, locale),
      icon: UserCheck,
      iconClass: 'text-emerald-600 dark:text-emerald-400',
      valueClass: undefined,
    },
    {
      label: t('Pending'),
      value: user?.aff_quota == null ? '-' : formatQuota(user.aff_quota),
      icon: Clock,
      iconClass: 'text-amber-600 dark:text-amber-400',
      valueClass: hasRewards ? 'text-primary' : undefined,
    },
    {
      label: t('Total Earned'),
      value:
        user?.aff_history_quota == null
          ? '-'
          : formatQuota(user.aff_history_quota),
      icon: Coins,
      iconClass: 'text-violet-600 dark:text-violet-400',
      valueClass: undefined,
    },
  ]

  return (
    <Card
      ref={card}
      id='referral'
      role='region'
      aria-label={t('Referral Program')}
      tabIndex={-1}
      data-card-hover='false'
      className='wallet-referral min-w-0 scroll-mt-4 gap-0 overflow-hidden py-0'
    >
      <CardHeader className='wallet-panel-header border-b px-4 py-3.5 !pb-3.5 sm:px-5 sm:py-4 sm:!pb-4'>
        <div className='flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6'>
          <div className='flex min-w-0 items-start gap-3'>
            <IconBadge size='title' tone='chart-3' className='mt-0.5 shrink-0'>
              <Share2 className='size-4' aria-hidden />
            </IconBadge>
            <div className='min-w-0'>
              <div className='flex flex-wrap items-center gap-2'>
                <h3 className='text-base font-semibold tracking-tight sm:text-lg'>
                  {t('Referral Program')}
                </h3>
                {capSummary && (
                  <Badge
                    variant='secondary'
                    className='bg-primary/10 text-primary border-primary/15 h-5 rounded-full border px-2 text-[11px] font-medium'
                  >
                    {capSummary}
                  </Badge>
                )}
              </div>
              {rewardSummary && (
                <p className='text-muted-foreground mt-1 text-xs leading-relaxed text-pretty sm:text-sm'>
                  {rewardSummary}
                </p>
              )}
            </div>
          </div>

          <div className='flex w-full min-w-0 flex-wrap items-center gap-2 lg:w-auto lg:max-w-[30rem] lg:flex-1 lg:justify-end'>
            <div className='flex min-w-0 flex-1 items-center gap-2'>
              <Input
                aria-label={t('Referral link:')}
                value={props.affiliateLink}
                readOnly
                className='border-border/80 bg-background/85 h-9 min-w-0 flex-1 font-mono text-xs shadow-2xs'
              />
              <CopyButton
                value={props.affiliateLink}
                variant='outline'
                className='bg-background/90 size-9 shrink-0 shadow-2xs'
                iconClassName='size-4'
                tooltip={t('Copy referral link')}
                aria-label={t('Copy referral link')}
              />
            </div>
            {hasRewards && (
              <Button
                onClick={props.onTransfer}
                disabled={!complianceConfirmed}
                className='sky-primary h-auto min-h-9 max-w-full shrink-0 px-3.5 whitespace-normal'
                size='sm'
              >
                {t('Transfer to Balance')}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className='space-y-3.5 p-4 sm:space-y-4 sm:p-5'>
        <div className='border-border/70 bg-muted/25 grid grid-cols-2 overflow-hidden rounded-lg border sm:grid-cols-4'>
          {stats.map((item, index) => (
            <div
              key={item.label}
              role='group'
              aria-label={item.label}
              className={cn(
                'border-border/60 flex min-w-0 flex-col justify-between gap-1.5 px-3.5 py-3 wrap-anywhere sm:px-4 sm:py-3.5',
                index % 2 === 1 && 'border-l',
                index >= 2 && 'border-t sm:border-t-0',
                index > 0 && 'sm:border-l'
              )}
            >
              <div className='text-muted-foreground flex items-center gap-1.5 text-xs font-medium'>
                <item.icon
                  className={cn('size-3.5 shrink-0', item.iconClass)}
                  aria-hidden
                />
                <span className='truncate'>{item.label}</span>
              </div>
              <div
                className={cn(
                  'text-lg leading-tight font-semibold tracking-tight tabular-nums sm:text-xl',
                  item.valueClass
                )}
              >
                {item.value}
              </div>
            </div>
          ))}
        </div>

        {!rewardsDisabled && (
          <div className='border-border/60 bg-muted/20 text-muted-foreground flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-relaxed'>
            <Info
              className='text-muted-foreground/80 mt-0.5 size-3.5 shrink-0'
              aria-hidden
            />
            <p className='min-w-0'>
              <ReferralPolicyNote policy={policy} />{' '}
              {t(
                'Self-referrals, bulk signups and multiple accounts are prohibited.'
              )}
            </p>
          </div>
        )}

        {!complianceConfirmed ? (
          <div className='flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:text-amber-200'>
            <Info className='mt-0.5 size-3.5 shrink-0' aria-hidden />
            <p className='min-w-0'>
              {t(
                'Referral reward transfer is disabled until the administrator confirms compliance terms.'
              )}
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
