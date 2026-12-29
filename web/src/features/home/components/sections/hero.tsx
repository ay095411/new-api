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
import { ArrowRight, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useStatus } from '@/hooks/use-status'
import { getLobeIcon } from '@/lib/lobe-icon'

import { usePricingModuleAccess } from '../../hooks'
import { HeroGatewayPreview } from '../hero-gateway-preview'
import { renderHeroTitleLine } from '../naifufu-wordmark'
import { Stats } from './stats'

interface HeroProps {
  className?: string
  isAuthenticated?: boolean
}

const ECOSYSTEM_PROVIDERS = [
  { name: 'OpenAI', icon: 'OpenAI' },
  { name: 'Claude', icon: 'Claude.Color' },
  { name: 'Gemini', icon: 'Gemini.Color' },
  { name: 'DeepSeek', icon: 'DeepSeek.Color' },
  { name: 'Qwen', icon: 'Qwen.Color' },
  { name: 'Zhipu', icon: 'Zhipu.Color' },
] as const

export function Hero(props: HeroProps) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const { enabled: pricingEnabled } = usePricingModuleAccess()
  const docsUrl =
    (status?.docs_link as string | undefined) || 'https://docs.newapi.pro'

  const docsLink = (
    <a
      href={docsUrl}
      target='_blank'
      rel='noopener noreferrer'
      className='text-muted-foreground hover:text-foreground group inline-flex h-11 items-center gap-1.5 px-2 text-sm font-medium transition-colors'
    >
      {t('API Docs')}
      <ArrowRight className='size-3.5 transition-transform duration-200 group-hover:translate-x-0.5' />
    </a>
  )

  return (
    <section className='relative z-10 overflow-hidden px-5 pt-[calc(5.25rem+var(--top-notice-height,0px))] pb-10 md:pt-[calc(6.25rem+var(--top-notice-height,0px))] md:pb-14'>
      {/* Ambient top glow */}
      <div
        aria-hidden
        className='pointer-events-none absolute inset-x-0 top-0 -z-10 h-[620px]'
        style={{
          background: [
            'radial-gradient(ellipse 56% 58% at 24% -8%, color-mix(in oklch, var(--primary) 16%, transparent) 0%, transparent 72%)',
            'radial-gradient(ellipse 42% 48% at 84% 12%, color-mix(in oklch, var(--chart-3) 14%, transparent) 0%, transparent 72%)',
          ].join(', '),
        }}
      />
      {/* Architectural dot field */}
      <div
        aria-hidden
        className='pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(var(--border)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_68%_54%_at_50%_18%,black_15%,transparent_100%)] bg-[size:20px_20px] opacity-80'
      />

      <div className='mx-auto max-w-6xl'>
        <div className='grid grid-cols-1 items-center gap-9 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-10'>
          <div className='flex flex-col items-center text-center lg:items-start lg:text-left'>
            <div className='landing-animate-fade-up border-border/70 bg-background/85 mb-5 inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium shadow-[0_1px_2px_rgba(16,24,40,0.04)] backdrop-blur-sm sm:gap-2.5 sm:px-3.5'>
              <span className='relative flex size-1.5 shrink-0' aria-hidden>
                <span className='absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:hidden' />
                <span className='relative inline-flex size-1.5 rounded-full bg-emerald-500' />
              </span>
              <span className='text-muted-foreground truncate'>
                {t('One endpoint for every AI workload')}
              </span>
              <span className='bg-border h-3 w-px shrink-0' aria-hidden />
              <span className='text-primary shrink-0'>
                {t('OpenAI · Claude · Gemini compatible')}
              </span>
            </div>

            <h1 className='landing-animate-fade-up text-[clamp(1.85rem,3.6vw,3.1rem)] leading-[1.16] font-bold tracking-tight'>
              {renderHeroTitleLine(t("Welcome to Naifufu's"))} <br />
              <span className='bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-500 bg-clip-text text-transparent dark:from-blue-400 dark:via-sky-300 dark:to-indigo-400'>
                {t('little AI world!')}
              </span>
            </h1>

            <p
              className='landing-animate-fade-up text-muted-foreground mt-4 max-w-xl text-[15px] leading-relaxed opacity-0 sm:text-[15.5px]'
              style={{ animationDelay: '70ms' }}
            >
              {t(
                'Access a vast selection of models via a standard, unified API protocol. Power AI applications, manage digital assets, and connect the Future.'
              )}
            </p>

            <div
              className='landing-animate-fade-up mt-7 flex w-full flex-wrap items-center justify-center gap-2.5 opacity-0 lg:justify-start'
              style={{ animationDelay: '130ms' }}
            >
              {props.isAuthenticated ? (
                <Button
                  className='group bg-foreground text-background hover:bg-foreground/90 h-11 rounded-full px-6 text-sm font-medium'
                  render={<Link to='/dashboard' />}
                >
                  {t('Go to Dashboard')}
                  <ArrowRight className='ml-1.5 size-4 transition-transform duration-200 group-hover:translate-x-0.5' />
                </Button>
              ) : (
                <Button
                  className='group bg-foreground text-background hover:bg-foreground/90 h-11 rounded-full px-6 text-sm font-medium'
                  render={<Link to='/sign-up' />}
                >
                  {t('Get Started')}
                  <ArrowRight className='ml-1.5 size-4 transition-transform duration-200 group-hover:translate-x-0.5' />
                </Button>
              )}
              {pricingEnabled && (
                <Button
                  variant='outline'
                  className='border-border/80 bg-background/85 h-11 gap-2 rounded-full px-5 text-sm font-medium shadow-[0_1px_2px_rgba(16,24,40,0.04)] backdrop-blur-sm'
                  render={<Link to='/pricing' />}
                >
                  <Sparkles className='text-primary size-4' />
                  {t('Browse models & pricing')}
                </Button>
              )}
              {docsLink}
            </div>

            <div
              className='landing-animate-fade-up mt-7 flex flex-wrap items-center justify-center gap-1.5 opacity-0 lg:justify-start'
              style={{ animationDelay: '180ms' }}
            >
              {ECOSYSTEM_PROVIDERS.map((provider) => (
                <span
                  key={provider.name}
                  className='border-border/60 bg-background/75 text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-xs'
                >
                  <span aria-hidden className='shrink-0'>
                    {getLobeIcon(provider.icon, 13)}
                  </span>
                  <span>{provider.name}</span>
                </span>
              ))}
            </div>
          </div>

          <div
            className='landing-animate-fade-up min-w-0 opacity-0'
            style={{ animationDelay: '110ms' }}
          >
            <HeroGatewayPreview />
          </div>
        </div>

        <div className='mt-10 w-full md:mt-12'>
          <Stats />
        </div>
      </div>
    </section>
  )
}
