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
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeft,
  ChevronRight,
  Clock3,
  Gift,
  Heart,
  MessagesSquare,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
  Users,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { ReferralPolicyNote } from '@/components/referral-policy-note'
import { SupportQrCode } from '@/components/support-qr-code'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import type { SystemStatus } from '@/features/auth/types'
import { useTopNotice } from '@/hooks/use-top-notice'
import { toIntlLocale } from '@/i18n/languages'
import { formatLocalCurrencyAmount } from '@/lib/currency'
import { formatNumber } from '@/lib/format'
import { statusQueryOptions } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'

function Credit({
  fen,
  perFriend = false,
}: {
  fen: number
  perFriend?: boolean
}) {
  const { t, i18n } = useTranslation()
  const amount = formatLocalCurrencyAmount(fen / 100, {
    showSymbol: false,
    locale: toIntlLocale(i18n.resolvedLanguage || i18n.language),
  })
  return (
    <span className='inline-flex flex-wrap items-baseline gap-x-1 tabular-nums'>
      <strong className='text-[1.5em] leading-tight tracking-tight'>
        {amount}
      </strong>
      <span className='text-[0.93rem] font-medium'>
        {perFriend ? t('CNY / friend') : t('CNY')}
      </span>
    </span>
  )
}

function RewardTickets({
  signup,
  inviter,
  dailyLimit = 0,
}: {
  signup?: number
  inviter?: number
  dailyLimit?: number
}) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const signedIn = useAuthStore((state) => Boolean(state.auth.user))
  if (!signup && !inviter) return null

  const trial = signup ? (
    <>
      <span className='flex items-center gap-1 font-semibold'>
        <Gift aria-hidden className='size-4 shrink-0' /> {t('New user trial')}
        {!signedIn && <ChevronRight aria-hidden className='size-4 shrink-0' />}
      </span>
      <span className='text-primary text-lg sm:text-xl'>
        <Credit fen={signup} />
      </span>
      <span className='text-muted-foreground text-xs leading-relaxed'>
        {t('Once per new account at signup')}
      </span>
    </>
  ) : null
  const referral = inviter ? (
    <>
      <span className='flex items-center gap-1 font-semibold'>
        <Users aria-hidden className='size-4 shrink-0' /> {t('Invite friends')}
        <ChevronRight aria-hidden className='size-4 shrink-0' />
      </span>
      <span className='text-lg text-violet-700 sm:text-xl dark:text-violet-300'>
        <Credit fen={inviter} perFriend />
      </span>
      <span className='text-muted-foreground text-xs leading-relaxed'>
        {dailyLimit > 0
          ? t('Up to {{limit}} rewarded referrals per 24 hours', {
              limit: formatNumber(dailyLimit, locale),
            })
          : t('Unlimited eligible referrals')}
      </span>
    </>
  ) : null
  return (
    <div className='mb-4 grid auto-cols-fr grid-flow-col gap-2 text-[13px] sm:mb-5 sm:gap-3 sm:text-sm'>
      {trial &&
        (signedIn ? (
          <div className='starlight-ticket'>{trial}</div>
        ) : (
          <Link to='/sign-up' className='starlight-ticket'>
            {trial}
          </Link>
        ))}
      {referral &&
        (signedIn ? (
          <Link
            to='/wallet'
            hash='referral'
            className='starlight-ticket starlight-invite'
          >
            {referral}
          </Link>
        ) : (
          <Link
            to='/sign-in'
            search={{ redirect: '/wallet#referral' }}
            className='starlight-ticket starlight-invite'
          >
            {referral}
          </Link>
        ))}
    </div>
  )
}

export function StarlightDialog() {
  const { t, i18n } = useTranslation()
  // Do not advertise a campaign from the previous visit's localStorage snapshot.
  const { data } = useQuery(statusQueryOptions)
  const status = data as SystemStatus | null
  const rewards = status?.starlight_fen
  const { qrcode } = useTopNotice()
  const page = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(true)
  const [support, setSupport] = useState(false)
  const [likes, setLikes] = useState(25)
  if (!rewards) return null

  const total = rewards.post + Math.floor(likes / 10) * rewards.likes
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={
        <>
          <span
            aria-hidden
            className='text-primary mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wider'
          >
            <Sparkles className='size-4 motion-safe:animate-pulse' />
            {t('API credit rewards')}
          </span>
          {t('Starlight Rewards')}
        </>
      }
      description={
        support
          ? t('Join the group for manual review')
          : t('Invite friends · Share your experience · Earn credits')
      }
      contentClassName='starlight-dialog gap-0 rounded-3xl px-1 py-0 motion-reduce:animate-none sm:max-w-[32rem] sm:px-1 sm:py-0'
      headerClassName='starlight-hero -mx-1 max-h-[38dvh] justify-center-safe gap-1.5 overflow-y-auto bg-muted py-4 ps-4 pe-12 wrap-anywhere sm:ps-6'
      titleClassName='text-2xl font-extrabold tracking-tight sm:text-[2.15rem] leading-tight'
      descriptionClassName='text-foreground/80 text-xs sm:text-[13px]'
      bodyClassName='p-0 text-[13px] wrap-anywhere sm:text-sm'
      footerClassName='m-0 border-0 bg-transparent px-3 pt-3.5 pb-4 sm:m-0 sm:px-[1.375rem] sm:pt-3.5 sm:pb-5'
      footer={
        <Button
          className='sky-primary h-auto min-h-11 w-full rounded-xl px-3 py-2.5 font-semibold wrap-anywhere whitespace-normal'
          onClick={() => {
            page.current?.scrollIntoView?.({ block: 'start' })
            setSupport(!support)
          }}
        >
          {support ? <ArrowLeft aria-hidden /> : <MessagesSquare aria-hidden />}
          {support
            ? t('Back to rewards')
            : t('Join the group to claim your post reward')}
        </Button>
      }
    >
      <div
        ref={page}
        className='px-4 pt-4 sm:px-[1.625rem] sm:pt-5 [@media(max-height:39rem)]:pt-2.5'
      >
        {support ? (
          <div
            aria-live='polite'
            className='starlight-support grid gap-3 text-center leading-relaxed'
          >
            {qrcode ? (
              <>
                <SupportQrCode key={qrcode} src={qrcode} />
                <p>
                  {t(
                    'Scan to join the group. Send support your post link and a screenshot of the likes.'
                  )}
                </p>
              </>
            ) : (
              <p role='status'>
                {t('Customer service QR code is not configured yet')}
              </p>
            )}
            <p className='text-muted-foreground text-xs leading-relaxed text-balance'>
              {t(
                'Claim the base reward and like bonus together, once per post. Credits are for platform use only and cannot be withdrawn.'
              )}
            </p>
          </div>
        ) : (
          <>
            <RewardTickets
              signup={rewards.signup}
              inviter={rewards.inviter}
              dailyLimit={
                status?.invitation_policy?.enabled
                  ? (status.invitation_policy.max_per_inviter_per_day ?? 0)
                  : 0
              }
            />
            {rewards.inviter && status?.invitation_policy?.enabled ? (
              <p className='text-muted-foreground -mt-2 mb-3 text-xs leading-relaxed'>
                <ReferralPolicyNote policy={status.invitation_policy} />
              </p>
            ) : null}
            <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
              <h3 className='flex items-center gap-2 text-base font-bold'>
                <Send aria-hidden className='text-primary size-4' />{' '}
                {t('Post for credits')}
              </h3>
              <span className='text-primary text-xs font-medium'>
                {t('One claim per post')}
              </span>
            </div>
            <p className='text-muted-foreground mt-1'>
              {t('Share your experience on Douyin or Xiaohongshu.')}
            </p>
            <dl className='my-3 grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-2 [@media(max-height:39rem)]:my-1.5'>
              <dt className='flex items-center gap-2'>
                <Clock3 aria-hidden className='text-primary size-4 shrink-0' />
                {t('Keep the post public for 8 hours')}
              </dt>
              <dd className='text-primary text-end'>
                <Credit fen={rewards.post} />
              </dd>
              <dt className='flex items-center gap-2'>
                <Heart aria-hidden className='size-4 shrink-0 text-rose-500' />
                {t('Every 10 likes on the same post')}
              </dt>
              <dd className='text-end text-rose-600 dark:text-rose-300'>
                <span className='text-lg font-bold'>+</span>
                <Credit fen={rewards.likes} />
              </dd>
            </dl>
            <div className='bg-muted/70 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl px-2.5 py-1.5'>
              <span>{t('Reward estimate')}</span>
              <NativeSelect
                className='bg-popover rounded-lg font-semibold [@media(pointer:coarse)]:[&_select]:h-11'
                aria-label={t('Post likes')}
                value={likes}
                onChange={(e) => setLikes(Number(e.target.value))}
              >
                {[0, 9, 10, 20, 25, 50, 100].map((value) => (
                  <NativeSelectOption value={value} key={value}>
                    {t('{{likes}} likes', {
                      likes: formatNumber(value, locale),
                    })}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <output
                className='text-primary ms-auto flex items-center gap-1 font-semibold'
                aria-live='polite'
              >
                <Star aria-hidden className='size-3.5 fill-current' />{' '}
                <Credit fen={total} />
              </output>
            </div>
            <p className='text-muted-foreground mt-3 flex items-start gap-1.5 text-xs leading-relaxed [@media(max-height:39rem)]:mt-1.5'>
              <ShieldAlert aria-hidden className='mt-0.5 size-3.5 shrink-0' />
              {t(
                'Spam, duplicate posts, fake likes or multiple accounts will disqualify you.'
              )}
            </p>
          </>
        )}
      </div>
    </Dialog>
  )
}
