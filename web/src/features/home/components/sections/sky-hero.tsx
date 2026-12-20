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
import { ArrowRight, CodeXml, Layers3, Rocket, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { Button, buttonVariants } from '@/components/ui/button'
import { getModalityLabels, MODALITIES } from '@/features/pricing/constants'

import { usePricingModuleAccess } from '../../hooks'
import { HeroGatewayPreview } from '../hero-gateway-preview'
import { renderHeroTitleLine } from '../naifufu-wordmark'

const categories = [
  MODALITIES.TEXT,
  MODALITIES.IMAGE,
  MODALITIES.VIDEO,
  MODALITIES.AUDIO,
]

export function SkyHero(props: { isAuthenticated: boolean }) {
  const { t } = useTranslation()
  const { enabled } = usePricingModuleAccess()
  const labels = getModalityLabels(t)

  return (
    <section aria-labelledby='sky-title'>
      <div className='sky-hero'>
        <div aria-hidden className='sky-sparks' />
        <div className='sky-hero-copy mx-auto max-w-6xl'>
          <div className='sky-intro landing-animate-fade-up'>
            <div className='sky-kicker flex items-center gap-2 text-sm font-semibold'>
              <Sparkles aria-hidden className='size-4' />
              {t('OpenAI · Claude · Gemini compatible')}
            </div>
            <h1 id='sky-title' className='mt-4 font-bold tracking-tight'>
              {renderHeroTitleLine(t("Welcome to Naifufu's"))} <br />
              <span>{t('little AI world!')}</span>
            </h1>
            <p className='mt-5 max-w-md text-base leading-relaxed text-pretty'>
              {t(
                'Use a single key for chat, image generation, video, and audio.'
              )}
            </p>
            <div className='mt-7 flex flex-wrap items-center gap-3'>
              <Link
                className={buttonVariants({
                  className:
                    'sky-primary h-auto min-h-12 max-w-full rounded-full px-6 py-2 text-center font-semibold whitespace-normal wrap-anywhere',
                })}
                to={props.isAuthenticated ? '/dashboard' : '/sign-up'}
              >
                <Rocket aria-hidden />
                {props.isAuthenticated
                  ? t('Go to Dashboard')
                  : t('Get Started')}
              </Link>
              {enabled && (
                <Link
                  className={buttonVariants({
                    variant: 'outline',
                    className:
                      'sky-secondary h-auto min-h-12 max-w-full rounded-full px-6 py-2 text-center font-semibold whitespace-normal wrap-anywhere',
                  })}
                  to='/pricing'
                >
                  <Layers3 aria-hidden />
                  {t('Model Square')}
                </Link>
              )}
              <Dialog
                title={t('API examples')}
                trigger={
                  <Button
                    variant='ghost'
                    className='h-auto min-h-11 max-w-full rounded-full px-3 text-center wrap-anywhere whitespace-normal'
                  >
                    <CodeXml aria-hidden />
                    {t('API examples')}
                  </Button>
                }
              >
                <HeroGatewayPreview />
              </Dialog>
            </div>
          </div>
        </div>
      </div>
      {enabled && (
        <nav
          aria-label={t('Model Square')}
          className='sky-categories relative mx-auto grid max-w-[74.5rem] grid-cols-2 gap-3 px-5 lg:grid-cols-4 lg:gap-4'
        >
          {categories.map((modality) => (
            <Link
              key={modality}
              to='/pricing'
              search={{ modality }}
              data-modality={modality}
              className='sky-category group focus-visible:ring-ring relative flex flex-col items-start justify-center gap-2 overflow-hidden rounded-2xl px-4 font-semibold focus-visible:ring-2 focus-visible:ring-offset-2 sm:px-5'
            >
              <span className='relative max-w-[68%] text-balance wrap-anywhere'>
                {labels[modality]}
              </span>
              <ArrowRight
                aria-hidden
                className='relative size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1'
              />
            </Link>
          ))}
        </nav>
      )}
    </section>
  )
}
