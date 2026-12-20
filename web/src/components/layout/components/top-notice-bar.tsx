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
import {
  ArrowUpRight,
  Headset,
  Megaphone,
  QrCode,
  Sparkles,
} from 'lucide-react'
import { useLayoutEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Dialog } from '@/components/dialog'
import { SupportQrCode } from '@/components/support-qr-code'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useTopNotice } from '@/hooks/use-top-notice'

/**
 * Bar footprint. Layouts read `--top-notice-height` instead of hard-coding it,
 * so this constant is the only place the bar's height is defined.
 */
const TOP_NOTICE_HEIGHT = '2.75rem'

/**
 * Publish the bar's footprint to CSS so fixed chrome and full-height page
 * shells offset themselves without each checking whether it is visible.
 */
function useTopNoticeHeight(visible: boolean) {
  useLayoutEffect(() => {
    const root = document.documentElement
    if (!visible) {
      root.style.removeProperty('--top-notice-height')
      return
    }
    root.style.setProperty('--top-notice-height', TOP_NOTICE_HEIGHT)
    return () => {
      root.style.removeProperty('--top-notice-height')
    }
  }, [visible])
}

/**
 * Site-wide notice bar pinned to the top edge of the viewport.
 *
 * The message, the optional illustration and the support QR code are all
 * administrator settings, so the bar never ships hard-coded promotion copy.
 * It is mounted once at the application root, which keeps it visible on public
 * pages, in the console, and across the sign-in flows.
 */
export function TopNoticeBar() {
  const { t } = useTranslation()
  const notice = useTopNotice()
  const [failedImage, setFailedImage] = useState('')
  useTopNoticeHeight(notice.visible)

  if (!notice.visible) return null

  const contact = (
    <Button
      variant='outline'
      size='sm'
      className='top-notice-contact relative z-10 h-8 max-w-[42%] min-w-0 shrink-0 gap-1.5 rounded-full px-3 text-xs'
      onClick={
        notice.qrcode
          ? undefined
          : () =>
              toast.info(t('Customer service QR code is not configured yet'))
      }
    >
      <Headset aria-hidden />
      <span className='truncate'>
        {notice.contactText || t('Contact support')}
      </span>
      <ArrowUpRight className='hidden size-3 sm:inline' aria-hidden />
    </Button>
  )

  return (
    <div
      data-testid='top-notice-bar'
      className='top-notice-surface fixed inset-x-0 top-0 z-40 flex h-[var(--top-notice-height)] w-full items-center justify-center gap-1.5 overflow-hidden border-b border-indigo-200/70 bg-blue-50/90 px-2 text-slate-800 backdrop-blur-md sm:gap-3 sm:px-4 dark:border-white/10 dark:bg-slate-950/90 dark:text-slate-100'
    >
      <span aria-hidden className='top-notice-drift' />
      <span aria-hidden className='top-notice-sweep' />
      <Popover>
        <PopoverTrigger
          render={
            <Button
              variant='ghost'
              className='top-notice-message relative z-10 h-9 min-w-0 shrink gap-2 rounded-full px-1.5 text-[13px] tracking-[0.01em] hover:bg-white/30 sm:text-sm dark:hover:bg-white/10'
            />
          }
        >
          {notice.image && notice.image !== failedImage ? (
            <img
              data-testid='top-notice-image'
              src={notice.image}
              onError={() => setFailedImage(notice.image)}
              alt=''
              className='size-6 shrink-0 rounded-md object-cover shadow-2xs ring-1 ring-black/10 dark:ring-white/25'
            />
          ) : (
            <span
              aria-hidden
              data-testid='top-notice-badge'
              className='top-notice-mark grid size-6 shrink-0 place-items-center rounded-full bg-blue-600/10 text-blue-700 dark:bg-indigo-400/15 dark:text-indigo-200'
            >
              <Megaphone className='size-3.5' aria-hidden />
            </span>
          )}
          <span className='truncate'>{notice.text}</span>
          <Sparkles aria-hidden className='top-notice-stars hidden size-4' />
        </PopoverTrigger>
        <PopoverContent
          collisionPadding={8}
          sideOffset={10}
          className='notice-reader w-[min(28rem,calc(100vw-1rem))] gap-0 overflow-hidden rounded-2xl p-0'
        >
          <PopoverTitle className='sky-announcement-heading flex items-center gap-2 p-4 font-semibold'>
            <Megaphone className='size-4' aria-hidden />
            {t('Notice')}
          </PopoverTitle>
          <p className='max-h-[min(48dvh,22rem)] overflow-y-auto overscroll-contain p-4 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap'>
            {notice.text}
          </p>
        </PopoverContent>
      </Popover>

      {notice.qrcode ? (
        <Dialog
          trigger={contact}
          title={
            <span className='flex items-center gap-2'>
              <QrCode className='size-5 shrink-0' aria-hidden />
              {notice.dialogTitle || t('Contact support')}
            </span>
          }
          description={
            notice.dialogDescription ||
            t(
              'Scan the QR code to talk to us about volume pricing and custom plans.'
            )
          }
          contentClassName='support-dialog gap-0 rounded-2xl px-1 py-0 sm:max-w-sm sm:px-1 sm:py-0'
          headerClassName='sky-announcement-heading -mx-1 max-h-[40dvh] overflow-y-auto px-5 py-5 pr-11 wrap-anywhere'
          bodyClassName='support-qr-body p-5'
        >
          <SupportQrCode key={notice.qrcode} src={notice.qrcode} />
        </Dialog>
      ) : (
        contact
      )}
    </div>
  )
}
