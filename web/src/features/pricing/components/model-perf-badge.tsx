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
import { ChevronRight } from 'lucide-react'
import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  formatLatency,
  formatThroughput,
  getSuccessRateDotClass,
  getSuccessRateTextClass,
} from '@/features/performance-metrics/lib/format'
import type { SuccessRatePoint } from '@/features/performance-metrics/types'
import { toIntlLocale } from '@/i18n/languages'
import { cn } from '@/lib/utils'

export type ModelPerfBadgeData = {
  window_start?: number
  window_end?: number
  avg_latency_ms: number
  success_rate: number
  avg_tps: number
  recent_success_series?: SuccessRatePoint[]
  request_count?: number
}

export interface ModelPerfBadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  perf: ModelPerfBadgeData | undefined
  onDetailsClick?: () => void
}

const STATUS_SAMPLE_LIMIT = 24

export const ModelPerfBadge = memo(function ModelPerfBadge(
  props: ModelPerfBadgeProps
) {
  const { t, i18n } = useTranslation()
  const intlLocale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const rawLatencyMs = props.perf?.avg_latency_ms ?? 0
  const latencyText = formatLatency(rawLatencyMs)
  const throughputText = formatThroughput(props.perf?.avg_tps ?? 0).replace(
    /(\d) t\/s$/,
    '$1t/s'
  )

  const successRate = props.perf?.success_rate
  const hasSuccessRate =
    successRate != null &&
    Number.isFinite(successRate) &&
    successRate >= 0 &&
    successRate <= 100

  const isHealthyPulse = hasSuccessRate && successRate >= 95
  const statusDotClass = hasSuccessRate
    ? getSuccessRateDotClass(successRate)
    : ''
  const successRateTextClass = hasSuccessRate
    ? getSuccessRateTextClass(successRate)
    : 'text-muted-foreground'

  const statusSamples = useMemo(() => {
    const byTimestamp = new Map<number, SuccessRatePoint>()
    for (const point of props.perf?.recent_success_series ?? []) {
      const valid =
        Number.isFinite(point.ts) &&
        Number.isFinite(point.success_rate) &&
        point.success_rate >= 0 &&
        point.success_rate <= 100
      if (valid) {
        byTimestamp.set(point.ts, point)
      }
    }
    return [...byTimestamp.values()]
      .sort((a, b) => a.ts - b.ts)
      .slice(-STATUS_SAMPLE_LIMIT)
  }, [props.perf?.recent_success_series])
  const hasSamples = statusSamples.length > 0

  const timeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(intlLocale, {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    [intlLocale]
  )

  const showThroughput = throughputText !== '—'

  return (
    <div
      aria-label={t('Performance metrics for the last 24 hours')}
      className={cn('flex w-full min-w-0 flex-col gap-1.5', props.className)}
    >
      <div className='flex min-w-0 items-center justify-between gap-2'>
        <span className='text-muted-foreground inline-flex min-w-0 items-center gap-1.5 text-[11px] leading-4'>
          {hasSuccessRate &&
            (isHealthyPulse ? (
              <span className='relative flex size-1.5 shrink-0' aria-hidden>
                <span className='absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-70 motion-reduce:hidden' />
                <span className='relative inline-flex size-1.5 rounded-full bg-emerald-500' />
              </span>
            ) : (
              <span
                aria-hidden
                className={cn(
                  'inline-flex size-1.5 shrink-0 rounded-full',
                  statusDotClass
                )}
              />
            ))}
          <span className='truncate'>{t('24h success rate')}</span>
        </span>

        <div className='flex shrink-0 items-center gap-2'>
          <span
            title={t(
              'Success rate excludes business rejections and includes the current partial hour.'
            )}
            className={cn(
              'font-mono text-[12px] leading-4 font-semibold tabular-nums',
              successRateTextClass
            )}
          >
            {hasSuccessRate ? `${successRate.toFixed(2)}%` : '—'}
          </span>
          {props.onDetailsClick && (
            <Button
              type='button'
              variant='ghost'
              size='xs'
              className='text-muted-foreground hover:text-foreground h-auto gap-0.5 px-1 py-0 text-[11.5px] font-medium'
              onClick={props.onDetailsClick}
            >
              <span>{t('Details')}</span>
              <ChevronRight className='size-3' aria-hidden />
            </Button>
          )}
        </div>
      </div>

      {(latencyText !== '—' || showThroughput || hasSamples) && (
        <div className='text-muted-foreground flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] leading-4'>
          {latencyText !== '—' && (
            <span
              className='inline-flex items-center gap-1'
              title={t('Average latency')}
            >
              <span>{t('Latency short')}</span>
              <span className='text-foreground/85 font-mono font-medium tabular-nums'>
                {latencyText}
              </span>
            </span>
          )}
          {showThroughput && (
            <span
              className='inline-flex items-center gap-1'
              title={t('Average throughput')}
            >
              <span>TPS</span>
              <span className='text-foreground/85 font-mono font-medium tabular-nums'>
                {throughputText}
              </span>
            </span>
          )}
          {hasSamples && (
            <span className='font-mono tabular-nums'>
              {t('Hourly samples: {{value}}', { value: statusSamples.length })}
            </span>
          )}
        </div>
      )}

      <div
        role='img'
        aria-label={
          hasSamples ? t('Success rate') : t('No performance data available')
        }
        title={hasSamples ? t('Success rate') : undefined}
        data-samples={statusSamples.length}
        data-series={
          hasSamples
            ? statusSamples
                .map((sample) => Math.round(sample.success_rate))
                .join(',')
            : undefined
        }
        className={cn(
          'grid h-2 min-w-0 items-center gap-0.5 rounded-sm',
          hasSamples && 'bg-muted/80 dark:bg-muted/50'
        )}
        style={{
          gridTemplateColumns: `repeat(${STATUS_SAMPLE_LIMIT}, minmax(0, 1fr))`,
        }}
      >
        {hasSamples ? (
          statusSamples.map((sample) => {
            const sampleLabel = `${timeFormatter.format(new Date(sample.ts * 1000))} · ${sample.success_rate.toFixed(1)}%`
            return (
              <span
                key={sample.ts}
                aria-hidden
                title={sampleLabel}
                className={cn(
                  'h-full min-w-0 rounded-sm opacity-90 transition-opacity duration-150 hover:opacity-100',
                  getSuccessRateDotClass(sample.success_rate)
                )}
              />
            )
          })
        ) : (
          <span
            aria-hidden
            data-testid='perf-empty-strip'
            className='bg-muted/80 dark:bg-muted/50 col-span-full h-full w-full rounded-sm'
          />
        )}
      </div>
    </div>
  )
})
