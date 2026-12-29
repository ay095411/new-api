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
import { Bike, Loader2, Maximize2, Play, Square, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ProviderBadge } from '@/components/provider-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber, formatTimestamp, formatUseTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { PelicanActiveRun } from '@/stores/pelican-run-store'

import type { PelicanEdition, PelicanModelItem, PelicanResult } from '../types'
import { PelicanPreview } from './pelican-preview'

type PelicanModelCardProps = {
  model: PelicanModelItem
  edition: PelicanEdition
  result: PelicanResult | undefined
  activeRun: PelicanActiveRun | undefined
  onRunClick: (model: PelicanModelItem) => void
  onCancelClick: (model: PelicanModelItem) => void
  onPreviewClick: (model: PelicanModelItem, result: PelicanResult) => void
}

export function PelicanModelCard(props: PelicanModelCardProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const model = props.model
  const result = props.result
  const activeRun = props.activeRun
  const isRunning = Boolean(activeRun)
  const isRacing = props.edition === 'racing'
  const vendorLabel = model.vendor_name || model.owner_by || ''
  const iconKey = model.icon || model.vendor_icon || model.model_name
  const EditionIcon = isRacing ? Zap : Bike

  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    if (!activeRun) return
    setNowMs(Date.now())
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [activeRun])

  const elapsedSeconds = activeRun
    ? Math.max(0, Math.floor((nowMs - activeRun.startedAt) / 1000))
    : 0

  let phaseLabel = t('Waiting for first token...')
  if (activeRun?.phase === 'thinking') {
    phaseLabel = t('Thinking...')
  } else if (activeRun?.phase === 'generating') {
    phaseLabel = t('Generating...')
  }

  let progressText = ''
  if (
    activeRun &&
    activeRun.phase === 'thinking' &&
    activeRun.reasoningChars > 0
  ) {
    progressText = t('{{count}} thinking chars', {
      count: formatNumber(activeRun.reasoningChars, locale),
    })
  } else if (
    activeRun &&
    activeRun.phase === 'generating' &&
    activeRun.contentChars > 0
  ) {
    progressText = t('{{count}} chars received', {
      count: formatNumber(activeRun.contentChars, locale),
    })
  }

  let runButtonLabel = t('Run test')
  if (isRunning) {
    runButtonLabel = t('Cancel')
  } else if (result) {
    runButtonLabel = t('Retest')
  }

  let statusBadge = (
    <Badge
      variant='outline'
      className='text-muted-foreground shrink-0 rounded-full text-[11px] font-normal'
    >
      {t('No record')}
    </Badge>
  )
  if (isRunning) {
    statusBadge = (
      <Badge
        variant='secondary'
        className='shrink-0 gap-1 rounded-full text-[11px] tabular-nums'
      >
        <Loader2 className='size-3 animate-spin' aria-hidden='true' />
        {formatUseTime(elapsedSeconds)}
      </Badge>
    )
  } else if (result) {
    statusBadge = (
      <Badge
        variant='secondary'
        className='shrink-0 gap-1.5 rounded-full text-[11px] tabular-nums'
      >
        <span
          aria-hidden='true'
          className='size-1.5 rounded-full bg-emerald-500'
        />
        {formatUseTime(result.duration_ms / 1000)}
      </Badge>
    )
  }

  return (
    <Card
      className={cn(
        'group bg-card/90 flex h-full flex-col gap-0 overflow-hidden rounded-2xl py-0 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md',
        result &&
          (isRacing
            ? 'hover:border-amber-500/40'
            : 'hover:border-sky-500/40'),
        !result && 'hover:border-primary/25'
      )}
    >
      <CardHeader className='gap-1.5 px-4 pt-3.5 pb-2.5'>
        <div className='flex items-start justify-between gap-2'>
          <div className='min-w-0 flex-1 space-y-1'>
            <CardTitle
              className='truncate font-mono text-sm leading-snug font-semibold'
              title={model.model_name}
            >
              {model.model_name}
            </CardTitle>
            {vendorLabel ? (
              <ProviderBadge
                iconKey={iconKey}
                label={vendorLabel}
                colorText={false}
              />
            ) : null}
          </div>
          {statusBadge}
        </div>
      </CardHeader>

      <CardContent className='flex-1 px-3 pb-3'>
        <div
          className={cn(
            'relative aspect-[16/10] w-full overflow-hidden rounded-xl border',
            result ? 'bg-white shadow-inner' : 'bg-muted/15 border-dashed'
          )}
        >
          {result ? (
            <>
              <PelicanPreview
                html={result.html_content}
                title={t('{{model}} pelican animation preview', {
                  model: model.model_name,
                })}
                bordered={false}
                thumbnail
                className='size-full rounded-none'
              />
              <button
                type='button'
                onClick={() => props.onPreviewClick(model, result)}
                aria-label={t('Click to enlarge')}
                className='group/stage absolute inset-0 flex items-end justify-end p-2.5 opacity-0 transition-opacity duration-200 hover:bg-black/15 hover:opacity-100 focus-visible:bg-black/15 focus-visible:opacity-100 focus-visible:outline-none'
              >
                <span className='inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm backdrop-blur-sm'>
                  <Maximize2 className='size-3' aria-hidden='true' />
                  {t('Click to enlarge')}
                </span>
              </button>
            </>
          ) : (
            <div
              className='flex size-full items-center justify-center'
              style={{
                backgroundImage:
                  'radial-gradient(color-mix(in srgb, var(--foreground) 9%, transparent) 1px, transparent 1px)',
                backgroundSize: '18px 18px',
              }}
            >
              <EmptyState
                icon={EditionIcon}
                title={t('No test record yet')}
                className={cn(
                  'h-full min-h-0 w-full gap-2 p-4 [&_h3]:text-xs [&_h3]:font-medium [&_h3]:text-muted-foreground',
                  isRacing
                    ? 'group-hover:[&_[data-slot=empty-icon]]:bg-amber-500/12 group-hover:[&_[data-slot=empty-icon]]:text-amber-600'
                    : 'group-hover:[&_[data-slot=empty-icon]]:bg-sky-500/12 group-hover:[&_[data-slot=empty-icon]]:text-sky-600'
                )}
              />
            </div>
          )}

          {isRunning ? (
            <div className='bg-background/90 absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-4 text-center backdrop-blur-[2px]'>
              <Loader2
                className='text-primary size-6 animate-spin'
                aria-hidden='true'
              />
              <span className='text-sm font-medium'>{phaseLabel}</span>
              <span className='text-muted-foreground text-xs tabular-nums'>
                {progressText ||
                  t('Elapsed {{seconds}}s', {
                    seconds: formatNumber(elapsedSeconds, locale),
                  })}
              </span>
              <span className='text-muted-foreground/80 mt-0.5 text-[11px]'>
                {t('Switching pages keeps this test running.')}
              </span>
            </div>
          ) : null}
        </div>
      </CardContent>

      <CardFooter className='bg-muted/10 mt-auto flex items-center justify-between gap-2 border-t px-3.5 py-2.5'>
        <span className='text-muted-foreground min-w-0 truncate text-[11px] tabular-nums'>
          {result ? formatTimestamp(result.updated_time) : t('Not tested yet')}
        </span>
        <div className='flex shrink-0 items-center gap-1.5'>
          {result ? (
            <Button
              variant='outline'
              size='sm'
              className='h-7 px-2 text-xs'
              onClick={() => props.onPreviewClick(model, result)}
              aria-label={t('Preview & Source')}
            >
              <Maximize2 className='size-3' aria-hidden='true' />
              <span className='hidden sm:inline'>{t('Preview')}</span>
            </Button>
          ) : null}
          {isRunning ? (
            <Button
              variant='outline'
              size='sm'
              className='h-7 px-2.5 text-xs'
              onClick={() => props.onCancelClick(model)}
            >
              <Square className='size-3' aria-hidden='true' />
              <span>{runButtonLabel}</span>
            </Button>
          ) : (
            <Button
              variant={result ? 'secondary' : 'default'}
              size='sm'
              className='h-7 px-2.5 text-xs'
              onClick={() => props.onRunClick(model)}
            >
              <Play className='size-3' aria-hidden='true' />
              <span>{runButtonLabel}</span>
            </Button>
          )}
        </div>
      </CardFooter>
    </Card>
  )
}
