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
import { ArrowUpRight, Headset, Megaphone, QrCode } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Dialog } from '@/components/dialog'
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
  useEffect(() => {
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
  const [qrCodeOpen, setQrCodeOpen] = useState(false)
  useTopNoticeHeight(notice.visible)

  if (!notice.visible) return null

  const handleContact = () => {
    if (notice.qrcode) {
      setQrCodeOpen(true)
      return
    }
    toast.info(t('Customer service QR code is not configured yet'))
  }

  return (
    <>
      <div
        data-testid='top-notice-bar'
        className='top-notice-surface fixed inset-x-0 top-0 z-40 flex h-11 w-full items-center justify-center gap-2.5 overflow-hidden border-b border-indigo-200/70 bg-blue-50/90 px-4 text-slate-800 backdrop-blur-md dark:border-white/10 dark:bg-slate-950/90 dark:text-slate-100'
      >
        {/* Subtle ambient glow, sweep and micro dot texture */}
        <span aria-hidden className='top-notice-drift' />
        <span aria-hidden className='top-notice-sweep' />
        <span
          aria-hidden
          className='pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(30,41,59,0.08)_1px,transparent_1px)] bg-[size:16px_16px] opacity-60 [mask-image:linear-gradient(90deg,transparent,black_20%,black_80%,transparent)] dark:bg-[radial-gradient(rgba(255,255,255,0.1)_1px,transparent_1px)] dark:opacity-35'
        />

        {/* Leading mark: the administrator's illustration when provided,
            otherwise a clean megaphone pill badge. */}
        <span className='relative z-10 flex shrink-0 items-center'>
          {notice.image ? (
            <img
              data-testid='top-notice-image'
              src={notice.image}
              alt=''
              className='size-6 rounded-md object-cover shadow-2xs ring-1 ring-black/10 dark:ring-white/25'
            />
          ) : (
            <span
              data-testid='top-notice-badge'
              className='grid size-6 place-items-center rounded-md bg-blue-600/10 text-blue-600 ring-1 ring-blue-600/20 dark:bg-indigo-400/15 dark:text-indigo-300 dark:ring-indigo-300/25'
            >
              <Megaphone className='size-3.5' aria-hidden />
            </span>
          )}
        </span>

        <p className='relative z-10 truncate text-[13.5px] font-medium tracking-[0.01em] text-slate-800 sm:text-sm dark:text-slate-100'>
          {notice.text}
        </p>

        <span
          aria-hidden
          className='relative z-10 hidden size-1 rounded-full bg-slate-400/50 sm:block dark:bg-white/30'
        />

        <button
          type='button'
          onClick={handleContact}
          className='group relative z-10 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[11.5px] font-medium text-slate-700 shadow-2xs ring-1 ring-indigo-200/90 transition-all duration-200 hover:bg-white hover:text-blue-700 hover:ring-blue-300 active:scale-[0.97] dark:bg-white/12 dark:text-slate-100 dark:ring-white/20 dark:hover:bg-white/20 dark:hover:text-white dark:hover:ring-white/30'
        >
          <Headset
            className='size-3.5 text-blue-600 dark:text-sky-300'
            aria-hidden
          />
          <span>{notice.contactText || t('Contact support')}</span>
          <ArrowUpRight
            className='size-3 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-500 dark:group-hover:text-sky-300'
            aria-hidden
          />
        </button>
      </div>

      <Dialog
        open={qrCodeOpen}
        onOpenChange={setQrCodeOpen}
        title={notice.dialogTitle || t('Contact support')}
        description={
          notice.dialogDescription ||
          t('Scan the QR code to talk to us about volume pricing and custom plans.')
        }
        contentClassName='sm:max-w-sm'
        contentHeight='auto'
      >
        <div className='flex justify-center py-1'>
          <div className='bg-muted/40 ring-border/60 relative rounded-2xl p-3 ring-1'>
            <span className='bg-primary text-primary-foreground ring-background absolute -top-3 left-1/2 grid size-7 -translate-x-1/2 place-items-center rounded-full shadow-md ring-2'>
              <QrCode className='size-3.5' aria-hidden />
            </span>
            <img
              src={notice.qrcode}
              alt={t('Support QR code')}
              className='size-52 rounded-lg object-contain'
            />
          </div>
        </div>
      </Dialog>
    </>
  )
}
