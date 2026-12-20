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
import type { TFunction } from 'i18next'
import {
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  Boxes,
  ExternalLink,
  History,
  Megaphone,
  Sparkles,
  Tags,
  Wrench,
} from 'lucide-react'
import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { RichContent } from '@/components/rich-content'
import { StatusBadge } from '@/components/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { PricingUpdate } from '@/features/pricing/api'
import {
  useNotifications,
  type NotificationEntry,
  type NotificationTab,
} from '@/hooks/use-notifications'
import { toIntlLocale } from '@/i18n/languages'
import { getAnnouncementColorClass } from '@/lib/colors'
import { formatBillingCurrencyFromUSD } from '@/lib/currency'
import { formatNumber, formatPercent } from '@/lib/format'
import { formatDateTimeObject } from '@/lib/time'
import { cn } from '@/lib/utils'

const ModelReleaseList = lazy(
  () => import('@/features/pricing/components/model-release-list')
)

/**
 * Get relative time string from a date
 */
function getRelativeTime(publishDate: Date, t: TFunction): string {
  const diffMs = Date.now() - publishDate.getTime()
  const diffSeconds = Math.floor(diffMs / 1000)
  const diffMinutes = Math.floor(diffSeconds / 60)
  const diffHours = Math.floor(diffMinutes / 60)
  const diffDays = Math.floor(diffHours / 24)
  const diffWeeks = Math.floor(diffDays / 7)
  const diffMonths = Math.min(11, Math.floor(diffDays / 30))
  const diffYears = Math.floor(diffDays / 365)

  // The absolute date is already shown on the same row.
  if (diffMs < 0) return ''

  // Return relative time based on difference
  if (diffSeconds < 60) return t('Just now')
  if (diffMinutes < 60) {
    return diffMinutes === 1
      ? t('1 minute ago')
      : t('{{count}} minutes ago', { count: diffMinutes })
  }
  if (diffHours < 24) {
    return diffHours === 1
      ? t('1 hour ago')
      : t('{{count}} hours ago', { count: diffHours })
  }
  if (diffDays < 7) {
    return diffDays === 1
      ? t('1 day ago')
      : t('{{count}} days ago', { count: diffDays })
  }
  if (diffDays < 30) {
    return diffWeeks === 1
      ? t('1 week ago')
      : t('{{count}} weeks ago', { count: diffWeeks })
  }
  if (diffDays < 365) {
    return diffMonths === 1
      ? t('1 month ago')
      : t('{{count}} months ago', { count: diffMonths })
  }
  if (diffYears < 2) return t('1 year ago')

  return ''
}

function ModelUpdate({ update }: { update: PricingUpdate }) {
  const { t, i18n } = useTranslation()
  const format = {
    locale: toIntlLocale(i18n.resolvedLanguage || i18n.language),
    digitsLarge: 4,
    digitsSmall: 6,
    abbreviate: false,
  }
  const { before: oldPrice, after: newPrice } = update
  const before = formatBillingCurrencyFromUSD(oldPrice, format)
  const after = formatBillingCurrencyFromUSD(newPrice, format)
  const comparable =
    update.unit &&
    oldPrice != null &&
    newPrice != null &&
    oldPrice >= 0 &&
    newPrice >= 0 &&
    oldPrice !== newPrice
  const decreased = comparable && newPrice < oldPrice
  const PriceArrow = decreased ? ArrowDownRight : ArrowUpRight
  const changeColor = decreased
    ? 'text-emerald-800 dark:text-emerald-300'
    : 'text-rose-800 dark:text-rose-300'
  const change =
    comparable && oldPrice > 0 ? ((newPrice - oldPrice) / oldPrice) * 100 : 0
  let percent = ''
  if (change !== 0 && Number.isFinite(change)) {
    const magnitude = Math.abs(change)
    // Two-decimal rounding must not suggest no change or a free model.
    if (magnitude < 0.005) {
      percent = `<${formatPercent(0.01, format.locale)}`
    } else if (change <= -99.995 && newPrice !== 0) {
      percent = `>${formatPercent(99.99, format.locale)}`
    } else {
      percent = formatPercent(magnitude, format.locale)
    }
  }
  return (
    <div className='flex flex-col items-start gap-1.5'>
      <a
        className='text-primary inline-flex max-w-full items-center gap-1 rounded-sm font-semibold hover:underline'
        href={`/pricing/${encodeURIComponent(update.model_name)}`}
        target='_blank'
        rel='noopener noreferrer'
        aria-label={t('View pricing for {{model}}', {
          model: update.model_name,
        })}
      >
        <span className='min-w-0 wrap-anywhere'>{update.model_name}</span>
        <ExternalLink aria-hidden className='size-3.5 shrink-0' />
      </a>
      {update.category === 'prices' &&
        (comparable ? (
          <div className='flex flex-wrap items-center gap-x-2 gap-y-1 text-sm tabular-nums'>
            <span className='text-muted-foreground text-xs'>
              {update.unit === 'image'
                ? t('Base price per image')
                : t('Base price per request')}
            </span>
            {before !== after && (
              <span className='order-last inline-flex max-w-full basis-full flex-wrap items-center gap-x-2 sm:order-none sm:basis-auto'>
                <span className='text-muted-foreground line-through'>
                  {before}
                </span>
                <span className='inline-flex items-center gap-2'>
                  <PriceArrow
                    aria-hidden
                    strokeWidth={2.5}
                    className={cn('size-4 shrink-0', changeColor)}
                  />
                  <strong>{after}</strong>
                </span>
              </span>
            )}
            {percent && (
              <StatusBadge
                copyable={false}
                variant={decreased ? 'success' : 'danger'}
                className={cn(
                  'rounded-full px-2 text-xs font-semibold',
                  changeColor,
                  decreased ? 'bg-success/10' : 'bg-destructive/10'
                )}
                label={
                  decreased
                    ? t('Down {{percent}}', { percent })
                    : t('Up {{percent}}', { percent })
                }
              />
            )}
          </div>
        ) : (
          <span className='text-muted-foreground text-xs'>
            {t('Pricing rules updated')}
          </span>
        ))}
    </div>
  )
}

function NotificationList({ items }: { items: NotificationEntry[] }) {
  const { t } = useTranslation()
  return (
    <ol className='flex flex-col gap-2'>
      {items.map((item) => {
        const date = item.publishDate ? new Date(item.publishDate) : null
        const validDate = date && Number.isFinite(date.getTime()) ? date : null
        const relativeTime = validDate ? getRelativeTime(validDate, t) : ''
        return (
          <li
            key={item.key}
            className='notice-entry bg-card flex min-w-0 items-start gap-2.5 rounded-xl border p-3 sm:p-4'
          >
            <span
              aria-hidden
              className={cn(
                'mt-1.5 size-2 shrink-0 rounded-full',
                'announcement' in item
                  ? getAnnouncementColorClass(item.announcement.type)
                  : 'bg-primary'
              )}
            />
            <div className='flex min-w-0 flex-1 flex-col gap-2'>
              {validDate && (
                <time
                  dateTime={validDate.toISOString()}
                  className='text-muted-foreground flex flex-wrap items-center justify-between gap-x-2 text-xs tabular-nums'
                >
                  {relativeTime && (
                    <span className='text-primary font-medium'>
                      {relativeTime}
                    </span>
                  )}
                  {formatDateTimeObject(validDate)}
                </time>
              )}
              {'update' in item ? (
                <ModelUpdate update={item.update} />
              ) : (
                <>
                  <RichContent
                    breaks
                    content={item.announcement.content || ''}
                  />
                  {item.announcement.extra && (
                    <RichContent
                      breaks
                      content={item.announcement.extra}
                      className='text-muted-foreground border-t pt-2 text-xs'
                    />
                  )}
                </>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export function NotificationPopover() {
  const { t, i18n } = useTranslation()
  const inbox = useNotifications()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const categories = [
    { value: 'notice', label: t('Latest announcement'), icon: Megaphone },
    { value: 'announcements', label: t('Timeline'), icon: History },
    { value: 'models', label: t('New models'), icon: Boxes },
    { value: 'prices', label: t('Price changes'), icon: Tags },
    { value: 'features', label: t('Feature updates'), icon: Sparkles },
    { value: 'maintenance', label: t('Maintenance notices'), icon: Wrench },
  ] as const
  const tabs = categories.filter(
    ({ value }) =>
      inbox.showPricing || (value !== 'models' && value !== 'prices')
  )
  const shortLabels = tabs.every(({ label }) => label.length <= 5)
  const current = tabs.find((tab) => tab.value === inbox.activeTab)
  const items =
    inbox.activeTab === 'notice' ? [] : inbox.entries[inbox.activeTab]
  const count = inbox.unreadCount
  let content
  if (inbox.loading) {
    content = (
      <EmptyState className='min-h-36' icon={Bell} title={t('Loading...')} />
    )
  } else if (inbox.retry) {
    content = <ErrorState className='min-h-36' onRetry={inbox.retry} />
  } else if (inbox.activeTab === 'notice' && inbox.notice) {
    content = (
      <RichContent className='notice-copy' breaks content={inbox.notice} />
    )
  } else if (inbox.activeTab === 'models' && items.length) {
    content = (
      <Suspense fallback={<NotificationList items={items} />}>
        <ModelReleaseList
          releases={items.flatMap((item) =>
            'update' in item ? [item.update] : []
          )}
          checkedAt={inbox.updatesCheckedAt}
        />
      </Suspense>
    )
  } else if (items.length) {
    content = <NotificationList items={items} />
  } else {
    content = (
      <EmptyState
        className='notice-empty min-h-40'
        icon={current?.icon}
        title={t('No announcements at this time')}
      />
    )
  }

  return (
    <Dialog
      open={inbox.open}
      onOpenChange={inbox.onOpenChange}
      title={t('System Announcements')}
      description={t('Latest platform updates and notices')}
      contentClassName='notice-inbox gap-0 overflow-hidden rounded-3xl px-1 py-0 sm:max-w-[42rem] sm:px-1 sm:py-0'
      headerClassName='sky-announcement-heading -mx-1 gap-1 bg-muted p-5 pr-14 wrap-anywhere'
      titleClassName='text-xl font-bold'
      descriptionClassName='text-xs leading-relaxed'
      bodyClassName='p-0'
      trigger={
        <Button
          variant='ghost'
          size='icon'
          className='relative size-9'
          aria-label={t('Notifications')}
        >
          <Bell aria-hidden className='size-[1.2rem]' />
          {count > 0 && (
            <Badge
              variant='destructive'
              className='ring-card pointer-events-none absolute -top-0.5 -right-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-0 bg-rose-600 px-1 text-[10px] font-semibold text-white tabular-nums ring-2'
            >
              {count > 99 ? '99+' : formatNumber(count, locale)}
            </Badge>
          )}
        </Button>
      }
    >
      <Tabs
        value={inbox.activeTab}
        onValueChange={(tab) => inbox.setActiveTab(tab as NotificationTab)}
        className='min-h-0 gap-3 px-3 py-3 sm:px-4 sm:py-4'
      >
        <TabsList
          activateOnFocus
          aria-label={t('System Announcements')}
          className={cn(
            'grid w-full shrink-0 gap-1 rounded-xl group-data-horizontal/tabs:h-auto',
            !inbox.showPricing && 'grid-cols-2 sm:grid-cols-4',
            inbox.showPricing && shortLabels && 'grid-cols-3 sm:grid-cols-6',
            inbox.showPricing &&
              !shortLabels &&
              'grid-cols-2 min-[420px]:grid-cols-3'
          )}
        >
          {tabs.map(({ value, label, icon: Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              className='h-auto min-h-10 min-w-0 gap-1 rounded-lg px-2 text-[13px] text-balance wrap-anywhere whitespace-normal'
            >
              <Icon aria-hidden className='hidden size-3.5 sm:block' />
              {label}
              {inbox.unread[value].length > 0 && (
                <span
                  aria-hidden
                  className='absolute top-1 right-1 size-1.5 rounded-full bg-rose-500'
                />
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map(({ value }) => (
          <TabsContent
            key={value}
            value={value}
            aria-busy={inbox.loading}
            className='focus-visible:ring-ring max-h-[min(48dvh,24rem)] min-h-0 flex-auto overflow-y-auto overscroll-contain rounded-xl p-1 wrap-anywhere focus-visible:ring-2 data-ending-style:hidden'
          >
            {inbox.activeTab === value && content}
          </TabsContent>
        ))}
      </Tabs>
    </Dialog>
  )
}
