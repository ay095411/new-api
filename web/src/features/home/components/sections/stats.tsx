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
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { usePricingData } from '@/features/pricing/hooks/use-pricing-data'
import { cn } from '@/lib/utils'

import { usePricingModuleAccess } from '../../hooks'
import { buildLandingStats, hasLandingStats } from '../../lib/landing-stats'

interface CounterProps {
  end: number
  suffix?: string
  prefix?: string
  duration?: number
  decimals?: number
}

function Counter(props: CounterProps) {
  const { end, suffix = '', prefix = '', duration = 1600, decimals = 0 } = props
  const ref = useRef<HTMLSpanElement>(null)
  const startedRef = useRef(false)

  const formatValue = useCallback(
    (v: number) =>
      decimals > 0 ? v.toFixed(decimals) : Math.round(v).toLocaleString(),
    [decimals]
  )

  const animate = useCallback(() => {
    const el = ref.current
    if (!el) return
    const start = performance.now()
    const step = (now: number) => {
      const progress = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      el.textContent = `${prefix}${formatValue(eased * end)}${suffix}`
      if (progress < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }, [end, duration, prefix, suffix, formatValue])

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (mq.matches) {
      el.textContent = `${prefix}${formatValue(end)}${suffix}`
      return
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !startedRef.current) {
          startedRef.current = true
          animate()
          observer.unobserve(el)
        }
      },
      { threshold: 0.5 }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [animate, end, prefix, suffix, formatValue])

  return (
    <span ref={ref} className='tabular-nums'>
      {`${prefix}${formatValue(end)}${suffix}`}
    </span>
  )
}

interface StatsProps {
  className?: string
}

interface StatItem {
  end: number
  label: string
  detail: string
  dotClassName: string
}

export function Stats(props: StatsProps) {
  const { t } = useTranslation()
  const { dataAvailable } = usePricingModuleAccess()
  const { models, vendors, endpointMap, usableGroup } =
    usePricingData(dataAvailable)

  const stats = useMemo(
    () => buildLandingStats(models, vendors, endpointMap, usableGroup),
    [endpointMap, models, usableGroup, vendors]
  )

  // Without pricing data every figure would read as zero, which looks like an
  // empty deployment. Hide the strip rather than advertise nothing.
  if (!hasLandingStats(stats)) return null

  const items: StatItem[] = [
    {
      end: stats.models,
      label: t('models available'),
      detail: t('Chat, embeddings, images and tasks'),
      dotClassName: 'bg-blue-500',
    },
    {
      end: stats.endpoints,
      label: t('API endpoints'),
      detail: t('OpenAI, Anthropic and Gemini protocols'),
      dotClassName: 'bg-foreground',
    },
    {
      end: stats.vendors,
      label: t('upstream providers'),
      detail: t('OpenAI, Claude, Gemini and more'),
      dotClassName: 'bg-sky-500',
    },
    {
      end: stats.groups,
      label: t('billing groups'),
      detail: t('Independent ratio per billing group'),
      dotClassName: 'bg-emerald-500',
    },
  ]

  return (
    <div
      className={cn(
        'landing-animate-fade-up border-border/70 bg-card/85 overflow-hidden rounded-2xl border opacity-0 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_16px_40px_-32px_rgba(16,24,40,0.28)] backdrop-blur-sm',
        props.className
      )}
      style={{ animationDelay: '220ms' }}
    >
      <div className='divide-border/60 grid grid-cols-2 md:grid-cols-4 md:divide-x'>
        {items.map((item, index) => (
          <div
            key={item.label}
            className={cn(
              'flex flex-col gap-1 px-4 py-4 text-left md:px-5 md:py-4.5',
              index < 2 && 'border-border/60 border-b md:border-b-0',
              index % 2 === 1 && 'border-border/60 border-l md:border-l-0'
            )}
          >
            <div className='flex flex-wrap items-baseline gap-x-2 gap-y-1'>
              <span className='font-mono text-2xl leading-none font-bold tracking-tight tabular-nums'>
                <Counter end={item.end} />
              </span>
              <span className='text-foreground/85 inline-flex min-w-0 items-center gap-1.5 text-[12px] font-medium wrap-anywhere'>
                <span
                  aria-hidden
                  className={cn(
                    'size-1.5 shrink-0 rounded-full',
                    item.dotClassName
                  )}
                />
                <span>{item.label}</span>
              </span>
            </div>
            <span className='text-muted-foreground mt-0.5 text-[11px] leading-relaxed wrap-anywhere'>
              {item.detail}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
