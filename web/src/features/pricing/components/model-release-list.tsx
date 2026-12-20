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
import { Boxes, ExternalLink, Layers, Maximize2 } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { StatusBadge } from '@/components/status-badge'
import { IconBadge } from '@/components/ui/icon-badge'
import { toIntlLocale } from '@/i18n/languages'
import { formatTimestampRelative } from '@/lib/format'
import { getLobeIcon } from '@/lib/lobe-icon'
import { formatDateTimeObject } from '@/lib/time'

import type { PricingUpdate } from '../api'
import { getModalityLabels } from '../constants'
import { usePricingData } from '../hooks/use-pricing-data'
import {
  formatCompactTokenMetric,
  getModelSquareModality,
} from '../lib/catalog-insights'
import { ModelPriceCell } from './model-price-cell'

const CAPABILITY_LABEL_KEYS: Record<string, string> = {
  function_calling: 'Function calling',
  streaming: 'Streaming',
  vision: 'Vision',
  json_mode: 'JSON mode',
  structured_output: 'Structured output',
  reasoning: 'Reasoning',
  tools: 'Tools',
  system_prompt: 'System prompt',
  web_search: 'Web search',
  code_interpreter: 'Code interpreter',
  caching: 'Prompt caching',
  embeddings: 'Embeddings',
}

const MODALITY_LABEL_KEYS: Record<string, string> = {
  text: 'Text',
  image: 'Image',
  audio: 'Audio',
  video: 'Video',
  file: 'File',
}

function formatModalityList(modalities: string[], t: (key: string) => string) {
  return modalities
    .map((modality) => t(MODALITY_LABEL_KEYS[modality] ?? modality))
    .join(', ')
}

export default function ModelReleaseList({
  releases,
  checkedAt,
}: {
  releases: PricingUpdate[]
  checkedAt: number
}) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const labels = getModalityLabels(t)
  const { models, dataUpdatedAt, refetch, error } = usePricingData()

  // The model square is cached longer than the bell. Refresh once for the
  // whole list if it predates the latest check, including new arrivals.
  useEffect(() => {
    if (dataUpdatedAt && dataUpdatedAt < checkedAt) {
      void refetch({ cancelRefetch: false })
    }
  }, [checkedAt, dataUpdatedAt, refetch])

  const catalog = useMemo(
    () => new Map(models.map((model) => [model.model_name, model])),
    [models]
  )

  return (
    <ol className='flex flex-col gap-2.5'>
      {releases.map((release) => {
        const model = error ? undefined : catalog.get(release.model_name)
        const icon = model?.icon?.trim() || model?.vendor_icon?.trim()
        const description = model?.description?.trim()
        const context = formatCompactTokenMetric(model?.context_length)
        const maxOutput = formatCompactTokenMetric(model?.max_output_tokens)
        const inputModalities = model?.input_modalities ?? []
        const outputModalities = model?.output_modalities ?? []
        const capabilities = model?.capabilities ?? []
        const visibleCapabilities = capabilities.slice(0, 4)
        const remainingCapabilities = capabilities.slice(4)
        const date = new Date(release.publishDate)
        return (
          <li key={release.id}>
            <a
              className='group/release bg-card hover:border-primary/50 focus-visible:ring-ring flex flex-col gap-2.5 rounded-2xl border p-3 transition-colors outline-none focus-visible:ring-2 sm:p-4'
              href={`/pricing/${encodeURIComponent(release.model_name)}`}
              target='_blank'
              rel='noopener noreferrer'
              aria-label={t('View pricing for {{model}}', {
                model: release.model_name,
              })}
            >
              <div className='flex flex-wrap items-start gap-x-2.5 gap-y-1'>
                <IconBadge
                  size='lg'
                  tone='primary'
                  className='bg-muted/60 text-foreground overflow-hidden border'
                >
                  {icon ? getLobeIcon(icon, 23) : <Boxes />}
                </IconBadge>
                <div className='min-w-0 flex-1 self-center'>
                  <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                    <span className='group-hover/release:text-primary text-sm font-semibold wrap-anywhere sm:text-base'>
                      {release.model_name}
                    </span>
                    <StatusBadge
                      copyable={false}
                      variant='blue'
                      className='bg-primary/10 text-primary h-4 rounded-md px-1.5 text-[10px] font-bold uppercase'
                      label={t('NEW')}
                    />
                  </div>
                  {model && (
                    <span className='text-muted-foreground block text-xs wrap-anywhere'>
                      {model.vendor_name && <>{model.vendor_name} · </>}
                      {labels[getModelSquareModality(model)]}
                    </span>
                  )}
                </div>
                {Number.isFinite(date.getTime()) && (
                  <time
                    dateTime={release.publishDate}
                    title={formatDateTimeObject(date)}
                    className='text-muted-foreground mt-0.5 text-xs'
                  >
                    {formatTimestampRelative(
                      date.getTime(),
                      'milliseconds',
                      locale
                    )}
                  </time>
                )}
              </div>
              {description && (
                <p className='text-foreground/80 line-clamp-2 text-sm leading-relaxed wrap-anywhere'>
                  {description}
                </p>
              )}
              {model &&
                (context ||
                  maxOutput ||
                  inputModalities.length > 0 ||
                  outputModalities.length > 0 ||
                  capabilities.length > 0) && (
                  <div className='flex flex-col gap-2'>
                    {(context || maxOutput) && (
                      <div className='flex flex-wrap gap-1.5'>
                        {context && (
                          <span className='bg-muted/70 text-muted-foreground inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] tabular-nums'>
                            <Layers aria-hidden className='size-3' />
                            {t('Context')} {context}
                          </span>
                        )}
                        {maxOutput && (
                          <span className='bg-muted/70 text-muted-foreground inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] tabular-nums'>
                            <Maximize2 aria-hidden className='size-3' />
                            {t('Max output')} {maxOutput}
                          </span>
                        )}
                      </div>
                    )}
                    {(inputModalities.length > 0 ||
                      outputModalities.length > 0) && (
                      <p className='text-muted-foreground text-xs wrap-anywhere'>
                        {inputModalities.length > 0 && (
                          <>
                            <span className='font-medium'>{t('Input')}</span>{' '}
                            {formatModalityList(inputModalities, t)}
                          </>
                        )}
                        {inputModalities.length > 0 &&
                          outputModalities.length > 0 &&
                          ' → '}
                        {outputModalities.length > 0 && (
                          <>
                            <span className='font-medium'>{t('Output')}</span>{' '}
                            {formatModalityList(outputModalities, t)}
                          </>
                        )}
                      </p>
                    )}
                    {capabilities.length > 0 && (
                      <div className='flex flex-wrap gap-1'>
                        {visibleCapabilities.map((capability) => (
                          <span
                            key={capability}
                            className='border-border/70 text-muted-foreground rounded-md border px-1.5 py-0.5 text-[10px]'
                          >
                            {t(CAPABILITY_LABEL_KEYS[capability] ?? capability)}
                          </span>
                        ))}
                        {remainingCapabilities.length > 0 && (
                          <span
                            className='text-muted-foreground px-1 py-0.5 text-[10px]'
                            aria-label={t('+{{count}} more', {
                              count: remainingCapabilities.length,
                            })}
                            title={remainingCapabilities
                              .map((capability) =>
                                t(
                                  CAPABILITY_LABEL_KEYS[capability] ??
                                    capability
                                )
                              )
                              .join(', ')}
                          >
                            {t('+{{count}} more', {
                              count: remainingCapabilities.length,
                            })}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              <div className='border-border/70 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t pt-2.5'>
                {model && <ModelPriceCell model={model} compact />}
                <span className='text-primary ml-auto inline-flex shrink-0 items-center gap-1 text-xs font-medium group-hover/release:underline'>
                  {t('View details')}
                  <ExternalLink aria-hidden className='size-3.5' />
                </span>
              </div>
            </a>
          </li>
        )
      })}
    </ol>
  )
}
