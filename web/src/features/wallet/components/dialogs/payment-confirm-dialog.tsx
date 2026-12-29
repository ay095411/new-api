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
import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import {
  formatLocalCurrencyAmount,
  formatQuotaWithCurrency,
} from '@/lib/currency'

import { DEFAULT_DISCOUNT_RATE, PAYMENT_TYPES } from '../../constants'
import { formatCurrency, formatXunhuAmount, getPaymentIcon } from '../../lib'
import type { PaymentMethod } from '../../types'

interface PaymentConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  topupAmount: number
  paymentAmount: number
  paymentMethod: PaymentMethod | undefined
  calculating: boolean
  processing: boolean
  discountRate?: number
  processingFee?: number
  xunhuTokenUnit?: number
  usdExchangeRate?: number
}

export function PaymentConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  topupAmount,
  paymentAmount,
  paymentMethod,
  calculating,
  processing,
  discountRate = DEFAULT_DISCOUNT_RATE,
  processingFee = 0,
  xunhuTokenUnit,
  usdExchangeRate = 1,
}: PaymentConfirmDialogProps) {
  const { t } = useTranslation()
  const formatPayment =
    paymentMethod?.type === PAYMENT_TYPES.XUNHU
      ? formatXunhuAmount
      : formatCurrency
  const hasDiscount = discountRate > 0 && discountRate < 1 && paymentAmount > 0
  const subtotal = paymentAmount - processingFee
  const originalAmount = hasDiscount ? subtotal / discountRate : 0
  const discountAmount = hasDiscount ? originalAmount - subtotal : 0

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className='wallet-dialog grid-cols-[minmax(0,1fr)] rounded-2xl max-sm:w-[calc(100vw-1.5rem)] sm:max-w-md'>
        <AlertDialogHeader className='wallet-dialog-heading'>
          <AlertDialogTitle className='text-xl font-semibold'>
            {t('Confirm Payment')}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('Review your payment details')}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className='space-y-4 py-1 text-sm wrap-anywhere'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <span className='text-muted-foreground text-sm'>
              {t('Topup Amount')}
            </span>
            <span className='text-lg font-semibold'>
              {xunhuTokenUnit && paymentMethod?.type === PAYMENT_TYPES.XUNHU
                ? formatQuotaWithCurrency(topupAmount)
                : formatLocalCurrencyAmount(topupAmount * usdExchangeRate, {
                    digitsLarge: 2,
                    digitsSmall: 2,
                    abbreviate: false,
                  })}
            </span>
          </div>

          {processingFee > 0 && !calculating && (
            <div className='space-y-2 tabular-nums'>
              <div className='flex flex-wrap justify-between gap-2'>
                <span className='text-muted-foreground'>{t('Subtotal')}</span>
                <span>{formatPayment(subtotal)}</span>
              </div>
              <div className='flex flex-wrap justify-between gap-2'>
                <span className='text-muted-foreground'>
                  {t('Processing fee')}
                </span>
                <span>+{formatPayment(processingFee)}</span>
              </div>
            </div>
          )}
          <div className='wallet-quote bg-muted/50 flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3'>
            <span className='text-muted-foreground text-sm'>
              {t('You Pay')}
            </span>
            {calculating ? (
              <Skeleton className='h-6 w-24' />
            ) : (
              <div className='flex flex-wrap items-baseline gap-2'>
                <span className='text-primary text-2xl font-bold tabular-nums'>
                  {formatPayment(paymentAmount)}
                </span>
                {hasDiscount && !processingFee && (
                  <span className='text-muted-foreground text-sm line-through'>
                    {formatPayment(originalAmount)}
                  </span>
                )}
              </div>
            )}
          </div>

          {hasDiscount && !calculating && (
            <div className='bg-muted/50 rounded-lg p-3'>
              <div className='flex flex-wrap items-center justify-between gap-2 text-sm'>
                <span className='text-muted-foreground'>{t('You save')}</span>
                <span className='font-semibold text-emerald-800 dark:text-emerald-200'>
                  {formatPayment(discountAmount)}
                </span>
              </div>
            </div>
          )}

          <div className='border-t pt-4'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <span className='text-muted-foreground text-sm'>
                {t('Payment Method')}
              </span>
              <div className='flex items-center gap-2'>
                {getPaymentIcon(
                  paymentMethod?.type,
                  'h-4 w-4',
                  paymentMethod?.icon,
                  paymentMethod?.name
                )}
                <span className='font-medium'>{paymentMethod?.name}</span>
              </div>
            </div>
          </div>
        </div>

        <AlertDialogFooter className='grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2 sm:flex'>
          <AlertDialogCancel
            className='h-auto min-h-10 whitespace-normal'
            disabled={processing}
          >
            {t('Cancel')}
          </AlertDialogCancel>
          <AlertDialogAction
            className='sky-primary h-auto min-h-10 whitespace-normal'
            onClick={onConfirm}
            disabled={processing || calculating || paymentAmount <= 0}
          >
            {processing && <Loader2 className='mr-2 h-4 w-4 animate-spin' />}
            {t('Confirm Payment')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
