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
import { useEffect, useState, useMemo } from 'react'

import { usePricingModuleAccess } from '@/features/home/hooks/use-pricing-module'
import { getPricingUpdates, type PricingUpdate } from '@/features/pricing/api'
import { useStatus } from '@/hooks/use-status'
import { getNotice } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'
import { useNotificationStore } from '@/stores/notification-store'

function hashString(input: string): string {
  let hash = 0
  if (!input) return '0'

  for (let i = 0; i < input.length; i += 1) {
    const chr = input.charCodeAt(i)
    hash = (hash << 5) - hash + chr
    hash |= 0
  }

  return hash.toString(36)
}

/**
 * Generate a unique key for an announcement
 * Prefer backend id, fall back to a content hash so edits register
 */
function getAnnouncementKey(item: AnnouncementItem): string {
  if (!item) return ''

  if (item.id !== undefined && item.id !== null) {
    return `id:${item.id}`
  }

  const fingerprint = JSON.stringify({
    publishDate: item?.publishDate || '',
    content: (item?.content || '').trim(),
    extra: (item?.extra || '').trim(),
    type: item?.type || '',
    title: (item?.title || '').trim(),
    link: (item?.link || '').trim(),
  })
  return `hash:${hashString(fingerprint)}`
}

export type AnnouncementCategory = 'announcements' | 'features' | 'maintenance'
export type NotificationTab =
  | 'notice'
  | AnnouncementCategory
  | PricingUpdate['category']

interface AnnouncementItem {
  id?: string | number
  category?: AnnouncementCategory
  publishDate?: string
  content?: string
  extra?: string
  title?: string
  link?: string
  type?: string
}

export type NotificationEntry = {
  key: string
  publishDate?: string
} & ({ announcement: AnnouncementItem } | { update: PricingUpdate })

export function useNotifications() {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<NotificationTab>('notice')
  const { status, loading: statusLoading } = useStatus()
  const { dataAvailable } = usePricingModuleAccess()
  const user = useAuthStore((state) => state.auth.user)
  const showPricing = dataAvailable && status?.announcements_enabled !== false
  const noticeQuery = useQuery({
    queryKey: ['notice'],
    queryFn: async () => requireServerSuccess(await getNotice()),
    staleTime: 5 * 60 * 1000,
  })
  const updatesQuery = useQuery({
    queryKey: ['pricing-updates', user?.id ?? 0, user?.group ?? ''],
    queryFn: async () => requireServerSuccess(await getPricingUpdates()).data,
    enabled: showPricing,
    staleTime: 60_000,
    refetchInterval: 60_000,
    meta: { showErrorToast: false },
  })
  const notice = noticeQuery.data?.data?.trim() ?? ''
  const {
    lastReadNotice,
    markNoticeRead,
    markAnnouncementsRead,
    readAnnouncementKeys,
  } = useNotificationStore()

  const entries = useMemo(() => {
    const lists: Record<
      Exclude<NotificationTab, 'notice'>,
      NotificationEntry[]
    > = {
      announcements: [],
      models: [],
      prices: [],
      features: [],
      maintenance: [],
    }
    if (status?.announcements_enabled && Array.isArray(status.announcements)) {
      for (const item of status.announcements as AnnouncementItem[]) {
        const category =
          item.category === 'features' || item.category === 'maintenance'
            ? item.category
            : 'announcements'
        lists[category].push({
          key: getAnnouncementKey(item),
          publishDate: item.publishDate,
          announcement: item,
        })
      }
    }
    if (showPricing) {
      for (const update of updatesQuery.data ?? []) {
        if (update.category !== 'models' && update.category !== 'prices') {
          continue
        }
        lists[update.category].push({
          key: `pricing:${update.id}`,
          publishDate: update.publishDate,
          update,
        })
      }
    }
    return lists
  }, [
    status?.announcements,
    status?.announcements_enabled,
    showPricing,
    updatesQuery.data,
  ])

  const unread = useMemo(() => {
    const seen = new Set(readAnnouncementKeys)
    const unreadByTab: Record<NotificationTab, string[]> = {
      notice: notice && notice !== lastReadNotice ? ['notice'] : [],
      announcements: [],
      models: [],
      prices: [],
      features: [],
      maintenance: [],
    }
    for (const category of Object.keys(entries) as (keyof typeof entries)[]) {
      unreadByTab[category] = entries[category]
        .map((item) => item.key)
        .filter((key) => !seen.has(key))
    }
    return unreadByTab
  }, [entries, lastReadNotice, notice, readAnnouncementKeys])

  const activeTab =
    !showPricing && (selected === 'models' || selected === 'prices')
      ? 'notice'
      : selected
  const pricingTab = activeTab === 'models' || activeTab === 'prices'
  let loading = statusLoading
  if (activeTab === 'notice') loading = noticeQuery.isLoading
  if (pricingTab) loading = updatesQuery.isLoading
  const query = pricingTab ? updatesQuery : noticeQuery
  const retry =
    (pricingTab || activeTab === 'notice') && query.isError
      ? query.refetch
      : undefined

  useEffect(() => {
    if (!open || loading || retry || !unread[activeTab].length) return
    if (activeTab === 'notice') markNoticeRead(notice)
    else markAnnouncementsRead(unread[activeTab])
  }, [
    open,
    activeTab,
    loading,
    retry,
    notice,
    unread,
    markNoticeRead,
    markAnnouncementsRead,
  ])

  const onOpenChange = (next: boolean) => {
    if (next) {
      const nextUnread = (Object.keys(unread) as NotificationTab[]).find(
        (tab) => unread[tab].length
      )
      const populated = (Object.keys(entries) as (keyof typeof entries)[]).find(
        (tab) => entries[tab].length
      )
      const fallback = notice ? 'notice' : (populated ?? 'notice')
      setSelected(nextUnread ?? fallback)
    }
    setOpen(next)
  }

  return {
    open,
    onOpenChange,
    activeTab,
    setActiveTab: setSelected,
    entries,
    showPricing,
    updatesCheckedAt: updatesQuery.dataUpdatedAt,
    unread,
    unreadCount: Object.values(unread).reduce(
      (sum, keys) => sum + keys.length,
      0
    ),
    notice,
    loading,
    retry,
  }
}
