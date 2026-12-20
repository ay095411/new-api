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
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { handleServerError } from '@/lib/handle-server-error'

import { startXunhuPayment } from '../api'
import type { XunhuPaymentRequest, XunhuCheckout } from '../types'

export function useXunhuPayment() {
  const { t } = useTranslation()
  const [checkout, setCheckout] = useState<XunhuCheckout | null>(null)
  const [processing, setProcessing] = useState(false)
  const inFlight = useRef(false)

  const start = async (request: XunhuPaymentRequest) => {
    if (inFlight.current || checkout) return false
    inFlight.current = true
    setProcessing(true)
    try {
      const result = await startXunhuPayment(request)
      if (!result.success || !result.data) {
        handleServerError(result, t('Payment request failed'))
        return false
      }
      const payment = result.data
      // XunhuPay issues separate links for mobile and desktop. Redirecting
      // after showing the QR image would invalidate the checkout.
      const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(
        navigator.userAgent
      )
      if (mobile && payment.url) {
        window.location.assign(payment.url)
        return true
      }
      if (!payment.url_qrcode) {
        toast.error(t('Payment request failed'))
        return false
      }
      setCheckout(payment)
      return true
    } catch (error) {
      handleServerError(error, t('Payment request failed'))
      return false
    } finally {
      setProcessing(false)
      inFlight.current = false
    }
  }

  return { checkout, start, processing, close: () => setCheckout(null) }
}
