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
import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { IconAlipay } from '@/assets/brand-icons'
import { CopyButton } from '@/components/copy-button'
import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { requireServerSuccess } from '@/lib/server-error-message'

import { getXunhuStatus } from '../../api'
import { formatXunhuAmount } from '../../lib/format'
import type { XunhuCheckout } from '../../types'

interface Props {
  checkout: XunhuCheckout
  onClose: () => void
  onPaid: () => void
}

export function XunhuPaymentDialog({ checkout, onClose, onPaid }: Props) {
  const { t } = useTranslation()
  const [expired, setExpired] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const { data, isFetching, refetch, isError } = useQuery({
    queryKey: ['wallet', 'xunhu', checkout.trade_no],
    queryFn: async () =>
      requireServerSuccess(await getXunhuStatus(checkout.trade_no)).data
        ?.status ?? 'pending',
    refetchInterval: (query) =>
      !expired && (!query.state.data || query.state.data === 'pending')
        ? 4000
        : false,
    retry: 1,
    gcTime: 0,
  })

  useEffect(() => {
    const timer = window.setTimeout(() => setExpired(true), 5 * 60 * 1000)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (data !== 'success') return
    onClose()
    toast.success(t('Payment received'))
    onPaid()
  }, [data, onClose, onPaid, t])

  const unavailable = expired || data === 'expired' || data === 'failed'
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={
        <>
          <IconAlipay className='size-6 text-[#1677ff]' />
          {t('Alipay')}
        </>
      }
      titleClassName='flex items-center gap-2'
      headerClassName='wallet-dialog-heading'
      contentClassName='wallet-dialog rounded-2xl max-sm:w-[calc(100vw-1.5rem)] sm:max-w-sm'
      contentHeight='auto'
      bodyClassName='space-y-4 text-center'
    >
      <div className='space-y-1'>
        <p className='text-muted-foreground text-sm'>{t('You Pay')}</p>
        <p className='text-primary text-3xl font-bold tabular-nums'>
          {formatXunhuAmount(Number(checkout.money))}
        </p>
        {Number(checkout.processing_fee) > 0 && (
          <p className='text-muted-foreground text-xs tabular-nums'>
            {t('Includes a processing fee of {{fee}}', {
              fee: formatXunhuAmount(Number(checkout.processing_fee)),
            })}
          </p>
        )}
      </div>
      {unavailable && (
        <p role='status'>
          {t(
            'QR code expired. Check payment status before placing another order.'
          )}
        </p>
      )}
      {!unavailable && imageFailed && (
        <p role='alert'>{t('Payment request failed')}</p>
      )}
      {!unavailable && !imageFailed && (
        <div className='space-y-3'>
          <div className='mx-auto w-52 max-w-full rounded-2xl border bg-white p-3 shadow-sm'>
            <img
              src={checkout.url_qrcode}
              alt={t('Scan with Alipay')}
              className='aspect-square w-full object-contain'
              referrerPolicy='no-referrer'
              onError={() => setImageFailed(true)}
            />
          </div>
          <p className='text-sm'>{t('Scan with Alipay within 5 minutes.')}</p>
        </div>
      )}
      <div className='text-muted-foreground flex items-center justify-center gap-1'>
        <code className='text-xs wrap-anywhere'>{checkout.trade_no}</code>
        <CopyButton value={checkout.trade_no} className='size-7 shrink-0' />
      </div>
      {isError && (
        <p role='alert' className='text-destructive text-sm'>
          {t('Could not check payment status. Please try again.')}
        </p>
      )}
      <Button
        variant='outline'
        className='w-full'
        disabled={isFetching}
        onClick={() => void refetch()}
      >
        <RefreshCw
          className={isFetching ? 'motion-safe:animate-spin' : undefined}
        />
        {t('Check payment status')}
      </Button>
    </Dialog>
  )
}
