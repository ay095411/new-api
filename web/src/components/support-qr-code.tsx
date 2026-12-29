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
import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

export function SupportQrCode({ src }: { src: string }) {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(false)

  if (failed) {
    return (
      <div className='flex flex-col items-center gap-3 py-8'>
        <p role='alert' className='text-muted-foreground text-sm'>
          {t('Failed to load image')}
        </p>
        <Button variant='outline' onClick={() => setFailed(false)}>
          <RefreshCw aria-hidden />
          {t('Retry')}
        </Button>
      </div>
    )
  }

  return (
    <div className='support-qr-frame mx-auto w-full max-w-[16rem] rounded-2xl bg-white p-4 shadow-sm'>
      <img
        src={src}
        alt={t('Support QR code')}
        onError={() => setFailed(true)}
        className='block aspect-square w-full object-contain'
      />
    </div>
  )
}
