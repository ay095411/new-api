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
import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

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
}

export interface ModelPerfBadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  perf: ModelPerfBadgeData | undefined
  hideThroughputWhenEmpty?: boolean
}

const STATUS_SAMPLE_LIMIT = 24

export const ModelPerfBadge = memo(function ModelPerfBadge(
  props: ModelPerfBadgeProps
) {
  const { t, i18n } = useTranslation()
  const intlLocale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const latencyText = formatLatency(props.perf?.avg_latency_ms ?? 0)
  // Tighten the plain "42.0 t/s" to "42.0t/s", but keep the space after a K
  // prefix so "1.8K t/s" does not read as one word.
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
    // One bar per hour: a repeated timestamp (upstream backfill) keeps the
    // latest value so each sample still has a unique key.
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

  const showThroughput =
    !props.hideThroughputWhenEmpty || throughputText !== '—'

  return (
    <div
      aria-label={t('Performance metrics for the last 24 hours')}
      className={cn('flex w-full min-w-0 items-end gap-3.5', props.className)}
    >
      <div className='min-w-0 flex-1'>
        <div className='flex min-w-0 items-baseline justify-between gap-2'>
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
            <span className='truncate'>{t('Availability')}</span>
          </span>
          <span
            title={t(
              'Success rate excludes business rejections and includes the current partial hour.'
            )}
            className={cn(
              'shrink-0 font-mono text-[11.5px] leading-4 font-medium tabular-nums',
              successRateTextClass
            )}
          >
            {hasSuccessRate ? `${successRate.toFixed(2)}%` : '—'}
          </span>
        </div>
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
            'mt-1.5 flex h-4 min-w-0 items-center justify-start gap-[2px]',
            hasSamples &&
              'bg-muted/45 border-border/40 rounded-[4px] border px-1 py-0.5'
          )}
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
                    'h-full min-w-[2.5px] max-w-[4px] flex-1 rounded-[1.5px] opacity-90 transition-opacity duration-150 hover:opacity-100',
                    getSuccessRateDotClass(sample.success_rate)
                  )}
                />
              )
            })
          ) : (
            <span
              aria-hidden
              data-testid='perf-empty-strip'
              className='border-border/70 h-0 w-full self-center border-t border-dashed'
            />
          )}
        </div>
      </div>

      <div className='shrink-0'>
        <div
          className='text-muted-foreground text-[11px] leading-4'
          title={t('Average latency')}
        >
          {t('Latency short')}
        </div>
        <div className='text-foreground mt-1.5 font-mono text-[11.5px] leading-4 font-medium whitespace-nowrap tabular-nums'>
          {latencyText === '—' ? '—s' : latencyText}
        </div>
      </div>

      {showThroughput && (
        <div className='shrink-0'>
          <div
            className='text-muted-foreground text-[11px] leading-4'
            title={t('Throughput')}
          >
            {t('Throughput short')}
          </div>
          <div className='text-foreground mt-1.5 font-mono text-[11.5px] leading-4 font-medium whitespace-nowrap tabular-nums'>
            {throughputText === '—' ? '—t/s' : throughputText}
          </div>
        </div>
      )}
    </div>
  )
})
