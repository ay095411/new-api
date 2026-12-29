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
  Gift,
  ExternalLink,
  Loader2,
  Check,
  Ticket,
  Sparkles,
  WalletCards,
} from 'lucide-react'
import { type Ref, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import {
  Field,
  FieldError,
  FieldLabel,
  FieldSet,
  FieldLegend,
} from '@/components/ui/field'
import { IconBadge } from '@/components/ui/icon-badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { TitledCard } from '@/components/ui/titled-card'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { formatNumber, formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'

import { DEFAULT_REDEMPTION_SHOP_URL, PAYMENT_TYPES } from '../constants'
import {
  formatCurrency,
  formatXunhuAmount,
  getDefaultPaymentType,
  getDiscountLabel,
  getPaymentIcon,
  getMinTopupAmount,
  calculatePresetPricing,
} from '../lib'
import type {
  PaymentMethod,
  PresetAmount,
  TopupInfo,
  CreemProduct,
  WaffoPayMethod,
} from '../types'
import { CreemProductsSection } from './creem-products-section'

const RECHARGE_GRID_CLASS =
  'grid grid-cols-1 gap-4 @4xl:grid-cols-[minmax(0,1fr)_34%] @4xl:gap-6'

interface RechargeFormCardProps {
  topupInfo: TopupInfo | null
  presetAmounts: PresetAmount[]
  selectedPreset: number | null
  onSelectPreset: (preset: PresetAmount) => void
  topupAmount: number
  onTopupAmountChange: (amount: number) => void
  paymentAmount: number
  processingFee?: number
  paymentType?: string
  calculating: boolean
  onPaymentMethodSelect: (method: PaymentMethod) => void
  paymentLoading: string | null
  redemptionCode: string
  onRedemptionCodeChange: (code: string) => void
  onRedeem: () => void
  redeeming: boolean
  topupLink?: string
  loading?: boolean
  priceRatio?: number
  usdExchangeRate?: number
  redemptionInput?: Ref<HTMLInputElement>
  creemProducts?: CreemProduct[]
  enableCreemTopup?: boolean
  onCreemProductSelect?: (product: CreemProduct) => void
  enableWaffoTopup?: boolean
  waffoPayMethods?: WaffoPayMethod[]
  waffoMinTopup?: number
  onWaffoMethodSelect?: (method: WaffoPayMethod, index: number) => void
  enableWaffoPancakeTopup?: boolean
}

export function RechargeFormCard({
  topupInfo,
  presetAmounts,
  selectedPreset,
  onSelectPreset,
  topupAmount,
  onTopupAmountChange,
  paymentAmount,
  processingFee = 0,
  paymentType,
  calculating,
  onPaymentMethodSelect,
  paymentLoading,
  redemptionCode,
  onRedemptionCodeChange,
  onRedeem,
  redeeming,
  topupLink,
  loading,
  priceRatio = 1,
  usdExchangeRate = 1,
  redemptionInput,
  creemProducts,
  enableCreemTopup,
  onCreemProductSelect,
  enableWaffoTopup,
  waffoPayMethods,
  waffoMinTopup,
  onWaffoMethodSelect,
  enableWaffoPancakeTopup,
}: RechargeFormCardProps) {
  const { t } = useTranslation()
  const redemptionShopUrl = topupLink?.trim() || DEFAULT_REDEMPTION_SHOP_URL
  // Retain the draft while keeping invalid values out of quotes and checkout.
  const [invalidDraft, setInvalidDraft] = useState('')
  const handleAmountChange = (value: string) => {
    const amount = Number(value)
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      setInvalidDraft(value)
      onTopupAmountChange(0)
      return
    }
    onTopupAmountChange(amount)
  }

  const quoteType = paymentType || getDefaultPaymentType(topupInfo)
  const xunhuQuote = quoteType === PAYMENT_TYPES.XUNHU
  const formatQuote = xunhuQuote ? formatXunhuAmount : formatCurrency
  const tokenUnit = topupInfo?.xunhu_token_unit
  const invalidTokenAmount = tokenUnit && topupAmount % tokenUnit !== 0
  const hasConfigurableTopup =
    topupInfo?.enable_online_topup ||
    topupInfo?.enable_xunhu_topup ||
    topupInfo?.enable_stripe_topup ||
    enableWaffoTopup ||
    enableWaffoPancakeTopup
  const hasStandardPaymentMethods =
    Array.isArray(topupInfo?.pay_methods) && topupInfo.pay_methods.length > 0
  const hasWaffoPaymentMethods =
    !!enableWaffoTopup &&
    Array.isArray(waffoPayMethods) &&
    waffoPayMethods.length > 0
  const minTopup = getMinTopupAmount(topupInfo)
  const invalidAmount = !Number.isSafeInteger(topupAmount) || topupAmount <= 0
  const belowMinimum =
    !invalidAmount &&
    topupAmount < minTopup &&
    !(hasWaffoPaymentMethods && topupAmount >= (waffoMinTopup || 0))
  const showQuote =
    !invalidAmount &&
    !belowMinimum &&
    (hasStandardPaymentMethods || hasWaffoPaymentMethods)
  const pendingQuote = showQuote && calculating
  const hasQuote = showQuote && !calculating && paymentAmount > 0
  const feePercent = topupInfo?.xunhu_fee_percent ?? 0
  const showFeeBreakdown = xunhuQuote && (feePercent > 0 || processingFee > 0)
  const singleMethod =
    topupInfo?.pay_methods?.length === 1 && !hasWaffoPaymentMethods
  const quoteFailed = showQuote && !calculating && paymentAmount <= 0
  const redemptionEnabled = topupInfo?.enable_redemption !== false

  if (loading) {
    return (
      <Card data-card-hover='false' className='gap-0 overflow-hidden py-0'>
        <CardHeader className='border-b p-3 !pb-3 sm:p-5 sm:!pb-5'>
          <Skeleton className='h-6 w-32' />
          <Skeleton className='mt-2 h-4 w-48' />
        </CardHeader>
        <CardContent className='@container space-y-4 p-3 sm:space-y-6 sm:p-5'>
          <div className={RECHARGE_GRID_CLASS}>
            <div className='@container/amounts space-y-3'>
              <Skeleton className='h-5 w-20' />
              <div className='grid grid-cols-2 gap-2 @lg/amounts:grid-cols-4'>
                {[0, 1, 2, 3].map((index) => (
                  <Skeleton key={index} className='h-20 rounded-xl' />
                ))}
              </div>
              <Skeleton className='h-4 w-28' />
              <Skeleton className='h-11 w-full' />
            </div>
            <div className='flex flex-col justify-between gap-4 rounded-2xl border p-4'>
              <Skeleton className='h-5 w-1/2' />
              <Skeleton className='h-7 w-full' />
              <Skeleton className='h-12 w-full rounded-xl' />
            </div>
          </div>

          {/* Redemption Code Section Skeleton */}
          <div
            className={cn(
              'items-center border-t pt-4 @4xl:pt-5',
              RECHARGE_GRID_CLASS
            )}
          >
            <div className='space-y-3'>
              <Skeleton className='h-4 w-24' />
              <div className='flex gap-2'>
                <Skeleton className='h-11 flex-1' />
                <Skeleton className='h-11 w-20' />
              </div>
            </div>
            <Skeleton className='h-20 rounded-2xl' />
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <TitledCard
      title={t('Add Funds')}
      description={
        hasConfigurableTopup
          ? t('Choose an amount and payment method')
          : undefined
      }
      icon={<WalletCards className='h-4 w-4' />}
      iconTone='primary'
      disableHoverEffect
      className='wallet-recharge min-w-0'
      headerClassName='wallet-panel-header'
      contentClassName='@container space-y-5'
    >
      {/* Online Topup Section */}
      {hasConfigurableTopup && (
        <div className={cn('wallet-funding', RECHARGE_GRID_CLASS)}>
          <FieldSet className='@container/amounts min-w-0 gap-4'>
            <FieldLegend className='mb-2.5 font-semibold' variant='label'>
              <span className='flex items-center gap-1.5'>
                <Sparkles className='text-primary size-4' aria-hidden />
                {t('Recharge Amount')}
              </span>
            </FieldLegend>
            {presetAmounts.length > 0 && (
              <div
                className={cn(
                  'grid grid-cols-2 gap-2 @lg/amounts:gap-3',
                  presetAmounts.length === 1 && 'grid-cols-1',
                  presetAmounts.length === 3 && '@lg/amounts:grid-cols-3',
                  presetAmounts.length >= 4 && '@lg/amounts:grid-cols-4'
                )}
              >
                {presetAmounts.map((preset) => {
                  const discount =
                    preset.discount ||
                    topupInfo?.discount?.[preset.value] ||
                    1.0
                  const {
                    displayValue,
                    actualPrice,
                    savedAmount,
                    hasDiscount,
                  } = calculatePresetPricing(
                    preset.value,
                    xunhuQuote
                      ? (topupInfo?.xunhu_unit_price || priceRatio) /
                          (tokenUnit || 1)
                      : priceRatio,
                    discount,
                    xunhuQuote && tokenUnit ? 1 : usdExchangeRate,
                    xunhuQuote ? topupInfo?.xunhu_fee_percent : 0
                  )
                  return (
                    <Button
                      key={preset.value}
                      variant='outline'
                      aria-pressed={selectedPreset === preset.value}
                      disabled={!!paymentLoading}
                      className={cn(
                        'wallet-preset relative h-auto min-h-20 min-w-0 flex-col items-start gap-1 rounded-xl px-3 py-3 text-left whitespace-normal @2xl/amounts:px-4',
                        selectedPreset === preset.value
                          ? 'border-primary bg-primary/5 ring-primary/20 ring-2 dark:border-primary dark:bg-primary/10'
                          : 'border-muted'
                      )}
                      onClick={() => onSelectPreset(preset)}
                    >
                      <div className='flex w-full flex-wrap items-center justify-between gap-x-0.5 gap-y-0.5'>
                        <div className='text-lg leading-6 font-bold wrap-anywhere tabular-nums @lg/amounts:text-xl'>
                          {formatNumber(displayValue)}
                        </div>
                        {hasDiscount && (
                          <div className='rounded-md bg-emerald-500/10 px-1 py-0.5 text-[11px] leading-4 font-semibold text-emerald-800 dark:text-emerald-200'>
                            {getDiscountLabel(discount, t)}
                          </div>
                        )}
                      </div>
                      <div className='text-foreground/90 w-full text-xs leading-relaxed wrap-anywhere tabular-nums'>
                        {hasDiscount && savedAmount > 0 ? (
                          <Trans
                            t={t}
                            i18nKey='Pay {{amount}} <savings>• Save {{saved}}</savings>'
                            values={{
                              amount: formatQuote(actualPrice),
                              saved: formatQuote(savedAmount),
                            }}
                            components={{
                              savings: (
                                <span className='inline-block text-emerald-800 dark:text-emerald-200' />
                              ),
                            }}
                          />
                        ) : (
                          t('Pay {{amount}}', {
                            amount: formatQuote(actualPrice),
                          })
                        )}
                      </div>
                      {selectedPreset === preset.value && (
                        <Check
                          aria-hidden
                          className='bg-primary text-primary-foreground absolute -top-1.5 right-1 size-5 rounded-full p-1'
                        />
                      )}
                    </Button>
                  )
                })}
              </div>
            )}

            <Field data-invalid={invalidAmount || belowMinimum || undefined}>
              <div className='flex flex-wrap items-center justify-between gap-x-2'>
                <FieldLabel
                  htmlFor='topup-amount'
                  className='text-foreground text-sm font-medium'
                >
                  {t('Custom Amount')}
                </FieldLabel>
                <span
                  className='text-muted-foreground text-xs tabular-nums'
                  id='topup-minimum'
                >
                  {t('Minimum {{amount}}', { amount: minTopup })}
                </span>
              </div>
              <Input
                id='topup-amount'
                type='number'
                inputMode='numeric'
                value={topupAmount || invalidDraft}
                onChange={(e) => handleAmountChange(e.target.value)}
                min={minTopup}
                step={1}
                disabled={!!paymentLoading}
                aria-invalid={invalidAmount || belowMinimum}
                aria-describedby={
                  invalidAmount || belowMinimum
                    ? 'topup-error'
                    : 'topup-minimum'
                }
                placeholder={t('Minimum {{amount}}', { amount: minTopup })}
                className='bg-background/40 h-11 rounded-xl px-3.5 text-base font-semibold tabular-nums md:text-base'
              />
              {(invalidAmount || belowMinimum) && (
                <FieldError id='topup-error'>
                  {invalidAmount
                    ? t('Enter a positive integer')
                    : t('Minimum topup amount: {{amount}}', {
                        amount: minTopup,
                      })}
                </FieldError>
              )}
            </Field>
          </FieldSet>

          <div
            role='group'
            aria-label={t('Payment')}
            className='wallet-checkout bg-muted/40 flex min-w-0 flex-col justify-center gap-3 rounded-2xl border p-3 @md:p-4'
          >
            {(hasStandardPaymentMethods || hasWaffoPaymentMethods) && (
              <output
                id='wallet-quote'
                htmlFor='topup-amount'
                aria-label={t('Amount to pay:')}
                aria-busy={pendingQuote}
                className='flex flex-col gap-2 text-sm wrap-anywhere tabular-nums'
              >
                {showFeeBreakdown && (
                  <>
                    <span className='text-muted-foreground flex flex-wrap items-center justify-between gap-x-2'>
                      <span>{t('Subtotal')}</span>
                      {pendingQuote ? (
                        <Skeleton className='h-4 w-16' />
                      ) : (
                        <span className='text-foreground font-medium'>
                          {hasQuote
                            ? formatQuote(paymentAmount - processingFee)
                            : '—'}
                        </span>
                      )}
                    </span>
                    <span className='text-muted-foreground flex flex-wrap items-center justify-between gap-x-2'>
                      <span className='flex flex-wrap items-center gap-1.5'>
                        {t('Processing fee')}
                        {feePercent > 0 && (
                          <span className='bg-primary/10 text-primary rounded-md px-1.5 py-0.5 text-xs font-medium'>
                            {formatPercent(feePercent)}
                          </span>
                        )}
                      </span>
                      {pendingQuote ? (
                        <Skeleton className='h-4 w-12' />
                      ) : (
                        <span className='text-foreground font-medium'>
                          {hasQuote ? `+${formatQuote(processingFee)}` : '—'}
                        </span>
                      )}
                    </span>
                  </>
                )}
                <span
                  className={cn(
                    'flex min-h-8 flex-wrap items-center justify-between gap-x-2 font-semibold',
                    showFeeBreakdown && 'mt-0.5 border-t border-dashed pt-2.5'
                  )}
                >
                  <span>{t('Amount Due')}</span>
                  {pendingQuote ? (
                    <Skeleton className='h-7 w-24' />
                  ) : (
                    <span className='text-primary text-2xl font-bold tracking-tight'>
                      {hasQuote ? formatQuote(paymentAmount) : '—'}
                    </span>
                  )}
                </span>
              </output>
            )}
            {quoteFailed && (
              <FieldError>
                {xunhuQuote && invalidTokenAmount
                  ? t('Top up in multiples of {{unit}} tokens', {
                      unit: tokenUnit,
                    })
                  : t(
                      'Could not calculate the payment amount. Select a payment method to retry.'
                    )}
              </FieldError>
            )}

            {(hasStandardPaymentMethods || !hasWaffoPaymentMethods) && (
              <FieldSet className='min-w-0 gap-2'>
                <FieldLegend
                  variant='label'
                  className={cn('font-semibold', singleMethod && 'sr-only')}
                >
                  {t('Payment Method')}
                </FieldLegend>
                {hasStandardPaymentMethods ? (
                  <div className='flex flex-wrap gap-2'>
                    {topupInfo?.pay_methods?.map((method) => {
                      const isQuotedMethod = method.type === quoteType
                      const actionLabel = singleMethod
                        ? t('Pay with {{method}}', { method: method.name })
                        : method.name
                      const methodMinimum = Math.max(
                        method.min_topup || 0,
                        minTopup
                      )
                      const tokenMismatch =
                        method.type === PAYMENT_TYPES.XUNHU &&
                        !!invalidTokenAmount
                      const disabled =
                        invalidAmount ||
                        methodMinimum > topupAmount ||
                        tokenMismatch
                      let disabledReason = disabled
                        ? t('Minimum topup amount: {{amount}}', {
                            amount: methodMinimum,
                          })
                        : undefined
                      if (tokenMismatch) {
                        disabledReason = t(
                          'Top up in multiples of {{unit}} tokens',
                          { unit: tokenUnit }
                        )
                      }
                      const disabledLabel =
                        disabled && !tokenMismatch
                          ? `${t('Minimum:')} ${methodMinimum}`
                          : undefined

                      const button = (
                        <Button
                          key={method.type}
                          variant={singleMethod ? 'default' : 'outline'}
                          aria-haspopup='dialog'
                          aria-current={
                            !singleMethod && isQuotedMethod ? true : undefined
                          }
                          aria-describedby={
                            isQuotedMethod ? 'wallet-quote' : undefined
                          }
                          aria-busy={paymentLoading === method.type}
                          onClick={() => onPaymentMethodSelect(method)}
                          disabled={disabled || !!paymentLoading}
                          title={disabledReason}
                          aria-label={
                            disabledReason
                              ? `${actionLabel}. ${disabledReason}`
                              : actionLabel
                          }
                          className={cn(
                            'h-auto min-h-12 w-full min-w-0 gap-2 rounded-xl px-3 py-2 whitespace-normal',
                            singleMethod
                              ? 'wallet-pay justify-center text-base font-semibold'
                              : 'wallet-method max-w-full justify-start text-left flex-[1_0_8.5rem] aria-[current=true]:border-primary aria-[current=true]:bg-primary/5'
                          )}
                        >
                          <span
                            aria-hidden
                            className={cn(
                              'flex shrink-0 items-center justify-center',
                              singleMethod &&
                                'size-6 rounded-md bg-white text-slate-700'
                            )}
                          >
                            {paymentLoading === method.type ? (
                              <Loader2 className='size-4 motion-safe:animate-spin' />
                            ) : (
                              getPaymentIcon(
                                method.type,
                                singleMethod ? 'size-5' : 'size-4',
                                method.icon,
                                method.name
                              )
                            )}
                          </span>
                          <span
                            className={cn(
                              'flex min-w-0 flex-col gap-0.5',
                              singleMethod ? 'items-center' : 'items-start'
                            )}
                          >
                            <span className='max-w-full wrap-anywhere'>
                              {actionLabel}
                            </span>
                            {method.type === PAYMENT_TYPES.XUNHU &&
                              !showFeeBreakdown &&
                              feePercent > 0 && (
                                <span className='text-muted-foreground text-[11px] font-normal wrap-anywhere'>
                                  {t('Processing fee')}{' '}
                                  {formatPercent(feePercent)}
                                </span>
                              )}
                            {disabledLabel && (
                              <span
                                className={cn(
                                  'max-w-full text-[11px] leading-4 font-normal',
                                  !singleMethod && 'text-muted-foreground'
                                )}
                              >
                                {disabledLabel}
                              </span>
                            )}
                          </span>
                        </Button>
                      )

                      return disabled ? (
                        <TooltipProvider key={method.type}>
                          <Tooltip>
                            <TooltipTrigger render={button} />
                            <TooltipContent>{disabledReason}</TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      ) : (
                        button
                      )
                    })}
                  </div>
                ) : (
                  <Alert>
                    <AlertDescription>
                      {t(
                        'No payment methods available. Please contact administrator.'
                      )}
                    </AlertDescription>
                  </Alert>
                )}
              </FieldSet>
            )}

            {hasWaffoPaymentMethods && onWaffoMethodSelect && (
              <div className='space-y-2.5 sm:space-y-3'>
                <Label className='text-foreground text-sm font-medium'>
                  {t('Waffo Payment')}
                </Label>
                <div className='flex flex-wrap gap-2'>
                  {waffoPayMethods?.map((method, index) => {
                    const loadingKey = `waffo-${index}`
                    const methodKey = `${method.payMethodType ?? 'unknown'}-${method.payMethodName ?? method.name}`
                    const waffoMin = waffoMinTopup || 0
                    const belowMin = invalidAmount || waffoMin > topupAmount
                    const disabledReason = belowMin
                      ? t('Minimum topup amount: {{amount}}', {
                          amount: waffoMin,
                        })
                      : undefined
                    const disabledLabel = belowMin
                      ? `${t('Minimum:')} ${waffoMin}`
                      : undefined

                    let methodIcon = getPaymentIcon('waffo')
                    if (paymentLoading === loadingKey) {
                      methodIcon = <Loader2 className='h-4 w-4 animate-spin' />
                    } else if (method.icon) {
                      methodIcon = (
                        <img
                          src={method.icon}
                          alt={method.name}
                          className='h-4 w-4 object-contain'
                        />
                      )
                    }

                    const button = (
                      <Button
                        key={methodKey}
                        variant='outline'
                        onClick={() => onWaffoMethodSelect(method, index)}
                        disabled={belowMin || !!paymentLoading}
                        title={disabledReason}
                        aria-label={
                          disabledReason
                            ? `${method.name}. ${disabledReason}`
                            : method.name
                        }
                        className='wallet-method h-auto min-h-12 max-w-full min-w-0 flex-[1_0_8.5rem] justify-start gap-2 rounded-xl px-3 py-2 text-left whitespace-normal'
                      >
                        {methodIcon}
                        <span className='flex min-w-0 flex-col items-start gap-0.5'>
                          <span className='max-w-full wrap-anywhere'>
                            {method.name}
                          </span>
                          {disabledLabel && (
                            <span className='text-muted-foreground max-w-full text-[11px] leading-4 font-normal'>
                              {disabledLabel}
                            </span>
                          )}
                        </span>
                      </Button>
                    )

                    return belowMin ? (
                      <TooltipProvider key={methodKey}>
                        <Tooltip>
                          <TooltipTrigger render={button} />
                          <TooltipContent>{disabledReason}</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    ) : (
                      button
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {!hasConfigurableTopup && !enableCreemTopup && (
        <Alert>
          <AlertDescription>
            {t(
              'Online topup is not enabled. Please use redemption code or contact administrator.'
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Creem Products Section */}
      {enableCreemTopup &&
        Array.isArray(creemProducts) &&
        creemProducts.length > 0 &&
        onCreemProductSelect && (
          <div className='space-y-2.5 border-t pt-4 sm:space-y-3 sm:pt-6'>
            <Label className='text-foreground text-sm font-medium'>
              {t('Creem Payment')}
            </Label>
            <CreemProductsSection
              products={creemProducts}
              onProductSelect={onCreemProductSelect}
            />
          </div>
        )}

      {/* Redemption Code Section */}
      {redemptionEnabled ? (
        <div
          className={cn(
            'wallet-redemption items-center border-t pt-4 @4xl:pt-5',
            RECHARGE_GRID_CLASS
          )}
        >
          <Field className='min-w-0 gap-2.5'>
            <FieldLabel
              htmlFor='redemption-code'
              className='text-foreground text-sm font-semibold'
            >
              <Gift className='text-primary size-4' aria-hidden />
              {t('Have a Code?')}
            </FieldLabel>
            <div className='grid grid-cols-[minmax(0,1fr)_auto] gap-2'>
              <Input
                id='redemption-code'
                ref={redemptionInput}
                disabled={redeeming}
                onKeyDown={(event) => {
                  if (
                    event.key === 'Enter' &&
                    !event.nativeEvent.isComposing &&
                    redemptionCode.trim() &&
                    !redeeming
                  ) {
                    event.preventDefault()
                    onRedeem()
                  }
                }}
                value={redemptionCode}
                onChange={(e) => onRedemptionCodeChange(e.target.value)}
                placeholder={t('Enter your redemption code')}
                className='bg-background/40 h-11 min-w-0 scroll-my-28 rounded-xl px-3.5'
              />
              <Button
                onClick={onRedeem}
                disabled={redeeming || !redemptionCode.trim()}
                className='sky-primary h-auto min-h-11 rounded-xl px-4 font-medium whitespace-normal'
              >
                {redeeming && <Loader2 className='mr-2 h-4 w-4 animate-spin' />}
                {t('Redeem')}
              </Button>
            </div>
          </Field>
          <Button
            role='link'
            variant='outline'
            render={
              <a
                href={redemptionShopUrl}
                target='_blank'
                rel='noopener noreferrer'
              />
            }
            aria-label={t('Buy Code')}
            aria-describedby='redemption-delivery redemption-shop-hint'
            className='wallet-shop group/shop h-auto min-h-20 w-full min-w-0 justify-start gap-2.5 rounded-2xl p-0 ps-3 text-left whitespace-normal @md:gap-3 @md:ps-4'
          >
            <IconBadge
              tone='primary'
              size='lg'
              className='wallet-shop-icon -rotate-12 @max-xs:hidden'
            >
              <Ticket className='size-5' />
            </IconBadge>
            <span className='flex min-w-0 flex-1 flex-col gap-1 py-3 wrap-anywhere'>
              <span className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                <span className='text-foreground font-semibold'>
                  {t('Buy Code')}
                </span>
                <span
                  id='redemption-delivery'
                  className='text-primary bg-primary/10 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium'
                >
                  <Sparkles className='size-3' aria-hidden />
                  {t('Instant delivery')}
                </span>
              </span>
              <span
                id='redemption-shop-hint'
                className='text-muted-foreground text-xs leading-relaxed font-normal'
              >
                {t('After purchase, enter your code here to top up.')}
              </span>
            </span>
            <span
              className='wallet-shop-end text-primary border-primary/25 flex w-12 shrink-0 items-center justify-center self-stretch border-s border-dashed @md:w-14'
              aria-hidden
            >
              <ExternalLink className='size-4.5 motion-safe:transition-transform motion-safe:group-hover/shop:translate-x-0.5 motion-safe:group-hover/shop:-translate-y-0.5' />
            </span>
          </Button>
        </div>
      ) : (
        <Alert className='border-t'>
          <AlertDescription>
            {t(
              'Redemption codes are disabled until the administrator confirms compliance terms.'
            )}
          </AlertDescription>
        </Alert>
      )}
    </TitledCard>
  )
}
