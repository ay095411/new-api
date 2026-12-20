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

import { Dialog } from '@/components/dialog'
import { RichContent } from '@/components/rich-content'
import { formatDateTimeObject } from '@/lib/time'

interface AnnouncementDetailModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  announcement: {
    title?: string
    content?: string
    tag?: string
    publishDate?: string
    extra?: string
  } | null
}

export function AnnouncementDetailModal({
  open,
  onOpenChange,
  announcement,
}: AnnouncementDetailModalProps) {
  const { t } = useTranslation()
  const published = announcement?.publishDate
    ? new Date(announcement.publishDate)
    : null
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('Announcement Details')}
      description={
        published && Number.isFinite(published.getTime())
          ? `${t('Published:')} ${formatDateTimeObject(published)}`
          : undefined
      }
      contentClassName='notice-detail gap-0 rounded-2xl px-1 py-0 sm:max-w-lg sm:px-1 sm:py-0'
      headerClassName='sky-announcement-heading -mx-1 p-5 pr-12 wrap-anywhere'
      bodyClassName='space-y-4 p-5 wrap-anywhere'
    >
      {announcement?.title && (
        <h3 className='text-lg font-semibold wrap-anywhere'>
          {announcement.title}
        </h3>
      )}
      {announcement?.content && (
        <div>
          {!announcement?.title && (
            <h3 className='mb-2 font-medium'>{t('Content')}</h3>
          )}
          <RichContent breaks content={announcement.content} />
        </div>
      )}
      {announcement?.extra && (
        <div className='bg-muted/60 rounded-xl border p-4'>
          <h3 className='mb-2 font-medium'>{t('Additional Information')}</h3>
          <RichContent
            breaks
            content={announcement.extra}
            className='text-muted-foreground'
          />
        </div>
      )}
    </Dialog>
  )
}
