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
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { usePricingModuleAccess } from '../../hooks'

interface CTAProps {
  className?: string
  isAuthenticated?: boolean
}

export function CTA(props: CTAProps) {
  const { t } = useTranslation()
  const { enabled: pricingEnabled } = usePricingModuleAccess()

  if (props.isAuthenticated) {
    return null
  }

  return (
    <section className='relative z-10 px-5 pt-2 pb-14 md:pb-16'>
      <div className='mx-auto max-w-6xl'>
        <div className='border-border/70 bg-card relative overflow-hidden rounded-3xl border px-6 py-14 text-center shadow-[0_1px_2px_rgba(16,24,40,0.04)] md:py-16'>
          <div
            aria-hidden
            className='pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_75%_at_50%_0%,color-mix(in_oklch,var(--primary)_14%,transparent),transparent_72%)]'
          />
          <div
            aria-hidden
            className='pointer-events-none absolute inset-0 bg-[radial-gradient(var(--border)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_60%_65%_at_50%_50%,black_10%,transparent_100%)] bg-[size:18px_18px] opacity-65'
          />
          <div className='relative mx-auto max-w-xl'>
            <h2 className='text-[clamp(1.6rem,3.2vw,2.4rem)] leading-tight font-bold tracking-tight text-balance'>
              {t('Ready to route everything through one gateway?')}
            </h2>
            <p className='text-muted-foreground mx-auto mt-4 max-w-md text-sm leading-relaxed'>
              {t(
                'Create a key, point your client at the gateway and keep full visibility of cost and latency.'
              )}
            </p>
            <div className='mt-7 flex flex-wrap items-center justify-center gap-2.5'>
              <Button
                className='group bg-foreground text-background hover:bg-foreground/90 h-11 rounded-full px-6 text-sm font-medium'
                render={<Link to='/sign-up' />}
              >
                {t('Get Started')}
                <ArrowRight className='ml-1.5 size-4 transition-transform duration-200 group-hover:translate-x-0.5' />
              </Button>
              {pricingEnabled && (
                <Button
                  variant='outline'
                  className='border-border/80 bg-background/90 h-11 rounded-full px-5 text-sm font-medium'
                  render={<Link to='/pricing' />}
                >
                  {t('Browse models & pricing')}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
