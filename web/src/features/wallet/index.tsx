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
import { Gift, Receipt } from 'lucide-react'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { ErrorState } from '@/components/error-state'
import { SectionPageLayout } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { useStatus } from '@/hooks/use-status'
import { useSystemConfig } from '@/hooks/use-system-config'
import { getSelf } from '@/lib/api'
import { handleServerError } from '@/lib/handle-server-error'
import { requireServerSuccess } from '@/lib/server-error-message'

import { AffiliateRewardsCard } from './components/affiliate-rewards-card'
import { BillingHistoryDialog } from './components/dialogs/billing-history-dialog'
import { CreemConfirmDialog } from './components/dialogs/creem-confirm-dialog'
import { PaymentConfirmDialog } from './components/dialogs/payment-confirm-dialog'
import { TransferDialog } from './components/dialogs/transfer-dialog'
import { XunhuPaymentDialog } from './components/dialogs/xunhu-payment-dialog'
import { RechargeFormCard } from './components/recharge-form-card'
import { SubscriptionPlansCard } from './components/subscription-plans-card'
import { WalletStatsCard } from './components/wallet-stats-card'
import { DEFAULT_DISCOUNT_RATE, PAYMENT_TYPES } from './constants'
import {
  useTopupInfo,
  usePayment,
  useAffiliate,
  useRedemption,
  useCreemPayment,
  useWaffoPayment,
  useWaffoPancakePayment,
} from './hooks'
import { useXunhuPayment } from './hooks/use-xunhu-payment'
import {
  getDefaultPaymentType,
  getMinTopupAmount,
  dispatchSelectedPayment,
} from './lib'
import type {
  UserWalletData,
  PaymentMethod,
  CreemProduct,
  WaffoPayMethod,
} from './types'

interface WalletProps {
  initialShowHistory?: boolean
  showReferral?: boolean
}

export function Wallet(props: WalletProps) {
  const { t } = useTranslation()
  const [user, setUser] = useState<UserWalletData | null>(null)
  const [userLoading, setUserLoading] = useState(true)
  const [enteredAmount, setEnteredAmount] = useState<number>()
  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    useState<PaymentMethod>()
  const [selectedWaffoMethodIndex, setSelectedWaffoMethodIndex] = useState<
    number | null
  >(null)
  const [paymentLoading, setPaymentLoading] = useState<string | null>(null)
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [transferDialogOpen, setTransferDialogOpen] = useState(false)
  const [billingDialogOpen, setBillingDialogOpen] = useState(false)
  const redemptionInput = useRef<HTMLInputElement>(null)
  const [redemptionCode, setRedemptionCode] = useState('')
  const [creemDialogOpen, setCreemDialogOpen] = useState(false)
  const [selectedCreemProduct, setSelectedCreemProduct] =
    useState<CreemProduct | null>(null)
  const [showSubscriptionPanel, setShowSubscriptionPanel] = useState<boolean>()

  const { status } = useStatus()
  const { currency } = useSystemConfig()
  const {
    topupInfo,
    presetAmounts,
    loading: topupLoading,
    refetch: retryTopup,
  } = useTopupInfo()
  const topupAmount = enteredAmount ?? getMinTopupAmount(topupInfo)

  // Calculate effective exchange rate - when display type is USD, use rate of 1
  const effectiveUsdExchangeRate = useMemo(() => {
    return currency?.quotaDisplayType === 'USD'
      ? 1
      : currency?.usdExchangeRate || 1
  }, [currency?.quotaDisplayType, currency?.usdExchangeRate])
  const {
    amount: paymentAmount,
    processingFee,
    calculating,
    processing,
    calculatePaymentAmount,
    processPayment,
  } = usePayment()
  const {
    affiliateLink,
    loading: affiliateLoading,
    transferQuota,
    transferring,
  } = useAffiliate()
  const { redeeming, redeemCode } = useRedemption()
  const xunhu = useXunhuPayment()
  const { processing: creemProcessing, processCreemPayment } = useCreemPayment()
  const { processing: waffoProcessing, processWaffoPayment } = useWaffoPayment()
  const { processing: pancakeProcessing, processWaffoPancakePayment } =
    useWaffoPancakePayment()

  // Fetch and refresh user data
  const balanceRequest = useRef(0)
  const fetchUser = useCallback(async () => {
    const request = ++balanceRequest.current
    setUserLoading(true)
    try {
      const response = requireServerSuccess(await getSelf())
      if (request === balanceRequest.current) setUser(response.data ?? null)
    } catch (error) {
      if (request !== balanceRequest.current) return
      setUser(null)
      handleServerError(error)
    } finally {
      if (request === balanceRequest.current) setUserLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchUser()
  }, [fetchUser])

  useEffect(() => {
    if (props.initialShowHistory) {
      setBillingDialogOpen(true)
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [props.initialShowHistory])

  const hasQuoteMethod = Boolean(
    topupInfo &&
    (((topupInfo.enable_xunhu_topup ||
      topupInfo.enable_online_topup ||
      topupInfo.enable_stripe_topup ||
      topupInfo.enable_waffo_pancake_topup) &&
      topupInfo.pay_methods.length > 0) ||
      (topupInfo.enable_waffo_topup && topupInfo.waffo_pay_methods?.length))
  )

  useEffect(() => {
    if (!hasQuoteMethod || enteredAmount !== undefined) return
    void calculatePaymentAmount(topupAmount, getDefaultPaymentType(topupInfo))
  }, [
    hasQuoteMethod,
    enteredAmount,
    topupAmount,
    topupInfo,
    calculatePaymentAmount,
  ])

  const handleTopupAmountChange = (amount: number) => {
    setEnteredAmount(amount)
    if (!hasQuoteMethod) return
    const method =
      selectedPaymentMethod?.type || getDefaultPaymentType(topupInfo)
    calculatePaymentAmount(amount, method)
  }

  // Handle payment method selection
  const handlePaymentMethodSelect = async (method: PaymentMethod) => {
    setSelectedPaymentMethod(method)
    setSelectedWaffoMethodIndex(null)
    setPaymentLoading(method.type)

    try {
      // Validate minimum topup
      const minTopup = getMinTopupAmount(topupInfo)
      if (topupAmount < minTopup) {
        return
      }

      // Calculate payment amount and show confirmation dialog
      const amount = await calculatePaymentAmount(topupAmount, method.type)
      if (amount > 0) setConfirmDialogOpen(true)
    } finally {
      setPaymentLoading(null)
    }
  }

  // Handle payment confirmation
  const handlePaymentConfirm = async () => {
    if (!selectedPaymentMethod || calculating || paymentAmount <= 0) return

    if (selectedPaymentMethod.type === PAYMENT_TYPES.XUNHU) {
      if (
        await xunhu.start({
          amount: topupAmount,
          expected_money: paymentAmount.toFixed(2),
        })
      ) {
        setConfirmDialogOpen(false)
      }
      return
    }

    const success = await dispatchSelectedPayment(
      selectedPaymentMethod,
      topupAmount,
      selectedWaffoMethodIndex,
      {
        regular: processPayment,
        waffo: processWaffoPayment,
        waffoPancake: processWaffoPancakePayment,
      }
    )

    if (success) {
      setConfirmDialogOpen(false)
      await fetchUser()
    }
  }

  // Handle redemption
  const handleRedeem = async () => {
    const code = redemptionCode.trim()
    if (!code || redeeming) return

    const success = await redeemCode(code)
    if (success) {
      setRedemptionCode('')
      await fetchUser()
    }
  }

  // Handle transfer
  const handleTransfer = async (amount: number) => {
    const success = await transferQuota(amount)
    if (success) {
      await fetchUser()
    }
    return success
  }

  // Handle Creem product selection
  const handleCreemProductSelect = (product: CreemProduct) => {
    setSelectedCreemProduct(product)
    setCreemDialogOpen(true)
  }

  // Handle Creem payment confirmation
  const handleCreemConfirm = async () => {
    if (!selectedCreemProduct) return

    const success = await processCreemPayment(selectedCreemProduct.productId)
    if (success) {
      setCreemDialogOpen(false)
      setSelectedCreemProduct(null)
      await fetchUser()
    }
  }

  const handleWaffoMethodSelect = async (
    method: WaffoPayMethod,
    index: number
  ) => {
    const loadingKey = `waffo-${index}`
    setSelectedPaymentMethod({
      name: method.name,
      type: PAYMENT_TYPES.WAFFO,
      icon: method.icon,
    })
    setSelectedWaffoMethodIndex(index)
    setPaymentLoading(loadingKey)

    try {
      const amount = await calculatePaymentAmount(
        topupAmount,
        PAYMENT_TYPES.WAFFO
      )
      if (amount > 0) setConfirmDialogOpen(true)
    } finally {
      setPaymentLoading(null)
    }
  }

  // Get discount rate for current topup amount
  const getDiscountRate = useCallback(() => {
    return topupInfo?.discount?.[topupAmount] || DEFAULT_DISCOUNT_RATE
  }, [topupInfo, topupAmount])

  return (
    <>
      <SectionPageLayout>
        <SectionPageLayout.Title>{t('Wallet')}</SectionPageLayout.Title>
        <SectionPageLayout.Actions>
          {topupInfo && topupInfo.enable_redemption !== false && (
            <Button
              variant='outline'
              size='sm'
              className='h-9 max-w-[34vw] rounded-full max-[23rem]:size-9 max-[23rem]:p-0'
              title={t('Redemption Code')}
              onClick={() => redemptionInput.current?.focus()}
            >
              <Gift aria-hidden />
              <span className='truncate max-[23rem]:sr-only'>
                {t('Redemption Code')}
              </span>
            </Button>
          )}
          <Button
            size='sm'
            className='sky-primary h-9 max-w-[36vw] rounded-full px-3 max-[23rem]:size-9 max-[23rem]:p-0'
            title={t('Order History')}
            onClick={() => setBillingDialogOpen(true)}
          >
            <Receipt aria-hidden />
            <span className='truncate max-[23rem]:sr-only'>
              {t('Order History')}
            </span>
          </Button>
        </SectionPageLayout.Actions>
        <SectionPageLayout.Content>
          <div className='wallet-page @container/wallet mx-auto flex w-full max-w-7xl flex-col gap-4 sm:gap-5'>
            <WalletStatsCard
              user={user}
              loading={userLoading}
              onRefresh={fetchUser}
            />

            <div
              className={
                showSubscriptionPanel !== false
                  ? 'grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(360px,0.95fr)] xl:items-start'
                  : 'grid grid-cols-1 gap-4'
              }
            >
              <div id='wallet-add-funds' className='min-w-0 scroll-mt-4'>
                {!topupInfo && !topupLoading ? (
                  <ErrorState
                    title={t('Failed to load top-up options')}
                    className='bg-card rounded-xl border'
                    onRetry={retryTopup}
                  />
                ) : (
                  <RechargeFormCard
                    topupInfo={topupInfo}
                    presetAmounts={presetAmounts}
                    selectedPreset={topupAmount}
                    onSelectPreset={(preset) =>
                      handleTopupAmountChange(preset.value)
                    }
                    topupAmount={topupAmount}
                    onTopupAmountChange={handleTopupAmountChange}
                    paymentAmount={paymentAmount}
                    processingFee={processingFee}
                    paymentType={selectedPaymentMethod?.type}
                    calculating={calculating}
                    onPaymentMethodSelect={handlePaymentMethodSelect}
                    paymentLoading={paymentLoading}
                    redemptionCode={redemptionCode}
                    onRedemptionCodeChange={setRedemptionCode}
                    onRedeem={handleRedeem}
                    redeeming={redeeming}
                    topupLink={topupInfo?.topup_link}
                    loading={topupLoading}
                    priceRatio={(status?.price as number) || 1}
                    usdExchangeRate={effectiveUsdExchangeRate}
                    redemptionInput={redemptionInput}
                    creemProducts={topupInfo?.creem_products}
                    enableCreemTopup={topupInfo?.enable_creem_topup}
                    onCreemProductSelect={handleCreemProductSelect}
                    enableWaffoTopup={topupInfo?.enable_waffo_topup}
                    waffoPayMethods={topupInfo?.waffo_pay_methods}
                    waffoMinTopup={topupInfo?.waffo_min_topup}
                    onWaffoMethodSelect={handleWaffoMethodSelect}
                    enableWaffoPancakeTopup={
                      topupInfo?.enable_waffo_pancake_topup
                    }
                  />
                )}
              </div>

              <SubscriptionPlansCard
                topupInfo={topupInfo}
                onAvailabilityChange={setShowSubscriptionPanel}
                userQuota={user?.quota}
                onPurchaseSuccess={fetchUser}
              />
            </div>

            {(user || userLoading) && (topupInfo || topupLoading) && (
              <AffiliateRewardsCard
                user={user}
                policy={status?.invitation_policy}
                rewardQuota={status?.inviter_reward_quota}
                inviteeRewardQuota={status?.invitee_reward_quota}
                showReferral={
                  props.showReferral && showSubscriptionPanel !== undefined
                }
                affiliateLink={affiliateLink}
                onTransfer={() => setTransferDialogOpen(true)}
                complianceConfirmed={
                  topupInfo?.payment_compliance_confirmed !== false
                }
                loading={
                  affiliateLoading || (userLoading && !user) || topupLoading
                }
              />
            )}
          </div>
        </SectionPageLayout.Content>
      </SectionPageLayout>

      {xunhu.checkout && (
        <XunhuPaymentDialog
          checkout={xunhu.checkout}
          onClose={xunhu.close}
          onPaid={fetchUser}
        />
      )}
      <PaymentConfirmDialog
        open={confirmDialogOpen}
        onOpenChange={setConfirmDialogOpen}
        onConfirm={handlePaymentConfirm}
        topupAmount={topupAmount}
        paymentAmount={paymentAmount}
        paymentMethod={selectedPaymentMethod}
        calculating={calculating}
        processing={
          processing || waffoProcessing || pancakeProcessing || xunhu.processing
        }
        processingFee={processingFee}
        xunhuTokenUnit={topupInfo?.xunhu_token_unit}
        discountRate={getDiscountRate()}
        usdExchangeRate={effectiveUsdExchangeRate}
      />

      <TransferDialog
        open={transferDialogOpen}
        onOpenChange={setTransferDialogOpen}
        onConfirm={handleTransfer}
        availableQuota={user?.aff_quota ?? 0}
        transferring={transferring}
      />

      <BillingHistoryDialog
        open={billingDialogOpen}
        onOpenChange={setBillingDialogOpen}
      />

      <CreemConfirmDialog
        open={creemDialogOpen}
        onOpenChange={setCreemDialogOpen}
        onConfirm={handleCreemConfirm}
        product={selectedCreemProduct}
        processing={creemProcessing}
      />
    </>
  )
}
