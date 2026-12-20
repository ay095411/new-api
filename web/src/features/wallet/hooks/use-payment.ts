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
import i18next from 'i18next'
import { useState, useCallback, useRef } from 'react'
import { toast } from 'sonner'

import { handleServerError } from '@/lib/handle-server-error'

import {
  calculateAmount,
  calculateXunhuAmount,
  calculateStripeAmount,
  calculateWaffoAmount,
  calculateWaffoPancakeAmount,
  requestPayment,
  requestStripePayment,
  isApiSuccess,
} from '../api'
import { PAYMENT_TYPES } from '../constants'
import {
  isStripePayment,
  isWaffoPayment,
  isWaffoPancakePayment,
  submitPaymentForm,
} from '../lib'
import type { AmountRequest, AmountResponse } from '../types'

// ============================================================================
// Payment Hook
// ============================================================================

type AmountCalculator = (request: AmountRequest) => Promise<AmountResponse>

export interface PaymentAmountCalculators {
  xunhu: AmountCalculator
  regular: AmountCalculator
  stripe: AmountCalculator
  waffo: AmountCalculator
  waffoPancake: AmountCalculator
}

const defaultPaymentAmountCalculators: PaymentAmountCalculators = {
  xunhu: calculateXunhuAmount,
  regular: calculateAmount,
  stripe: calculateStripeAmount,
  waffo: calculateWaffoAmount,
  waffoPancake: calculateWaffoPancakeAmount,
}

interface PaymentQuote {
  amount: number
  processingFee: number
}

export async function requestPaymentQuote(
  topupAmount: number,
  paymentType: string,
  calculators: PaymentAmountCalculators = defaultPaymentAmountCalculators
): Promise<PaymentQuote | null> {
  let calculator = calculators.regular
  if (paymentType === PAYMENT_TYPES.XUNHU) {
    calculator = calculators.xunhu
  } else if (isStripePayment(paymentType)) {
    calculator = calculators.stripe
  } else if (isWaffoPayment(paymentType)) {
    calculator = calculators.waffo
  } else if (isWaffoPancakePayment(paymentType)) {
    calculator = calculators.waffoPancake
  }

  const response = await calculator({ amount: topupAmount })
  if (!isApiSuccess(response) || !response.data) {
    return null
  }

  const amount = Number(response.data)
  const processingFee = Number(response.processing_fee ?? 0)
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !Number.isFinite(processingFee) ||
    processingFee < 0 ||
    processingFee > amount
  ) {
    return null
  }
  return { amount, processingFee }
}

export function usePayment() {
  const [quote, setQuote] = useState<PaymentQuote | null>(null)
  const [calculating, setCalculating] = useState(true)
  const [processing, setProcessing] = useState(false)

  // A slower quote for an earlier edit must never replace the current one.
  const latestQuote = useRef(0)
  const calculatePaymentAmount = useCallback(
    async (topupAmount: number, paymentType: string) => {
      const request = ++latestQuote.current
      if (!Number.isSafeInteger(topupAmount) || topupAmount <= 0) {
        setQuote(null)
        setCalculating(false)
        return 0
      }
      try {
        setCalculating(true)
        const result = await requestPaymentQuote(topupAmount, paymentType)
        if (request !== latestQuote.current) return 0
        setQuote(result)
        return result?.amount ?? 0
      } catch {
        if (request === latestQuote.current) setQuote(null)
        return 0
      } finally {
        if (request === latestQuote.current) setCalculating(false)
      }
    },
    []
  )

  // Process payment
  const processPayment = useCallback(
    async (topupAmount: number, paymentType: string) => {
      try {
        setProcessing(true)

        const isStripe = isStripePayment(paymentType)
        const amount = Math.floor(topupAmount)

        const response = isStripe
          ? await requestStripePayment({
              amount,
              payment_method: 'stripe',
            })
          : await requestPayment({
              amount,
              payment_method: paymentType,
            })

        if (!isApiSuccess(response)) {
          handleServerError(response, i18next.t('Payment request failed'))
          return false
        }

        // Handle Stripe payment
        if (isStripe && response.data?.pay_link) {
          window.open(response.data.pay_link as string, '_blank')
          toast.success(i18next.t('Redirecting to payment page...'))
          return true
        }

        // Handle non-Stripe payment
        if (!isStripe && response.data) {
          const url = (response as unknown as { url?: string }).url
          if (url) {
            submitPaymentForm(url, response.data)
            toast.success(i18next.t('Redirecting to payment page...'))
            return true
          }
        }

        return false
      } catch (error) {
        handleServerError(error, i18next.t('Payment request failed'))
        return false
      } finally {
        setProcessing(false)
      }
    },
    []
  )

  return {
    amount: quote?.amount ?? 0,
    processingFee: quote?.processingFee ?? 0,
    calculating,
    processing,
    calculatePaymentAmount,
    processPayment,
  }
}
