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
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { getPerfMetricsSummary } from '@/features/performance-metrics/api'
import { ModelCard } from '@/features/pricing/components'
import type { ModelPerfBadgeData } from '@/features/pricing/components/model-perf-badge'
import { DEFAULT_TOKEN_UNIT } from '@/features/pricing/constants'
import { usePricingData } from '@/features/pricing/hooks/use-pricing-data'
import { requireServerSuccess } from '@/lib/server-error-message'

import { usePricingModuleAccess } from '../../hooks'
import { pickFeaturedModels } from '../../lib/featured-models'

const FEATURED_LIMIT = 4

export interface FeaturedModelsProps {
  isAuthenticated?: boolean
}

export function FeaturedModels(props: FeaturedModelsProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { dataAvailable } = usePricingModuleAccess()
  const { models, modelOrder, priceRate, usdExchangeRate } =
    usePricingData(dataAvailable)

  const featured = useMemo(
    () => pickFeaturedModels(models, modelOrder, FEATURED_LIMIT),
    [models, modelOrder]
  )

  const featuredNames = useMemo(
    () => featured.map((model) => model.model_name),
    [featured]
  )

  const perfQuery = useQuery({
    queryKey: ['perf-metrics-summary', 24, featuredNames],
    queryFn: async () =>
      requireServerSuccess(await getPerfMetricsSummary(24, featuredNames)),
    enabled: dataAvailable && featuredNames.length > 0,
    staleTime: 60 * 1000,
    retry: false,
    // Perf badges are decoration; a failed summary must not toast on the
    // landing page.
    meta: { errorToast: false },
  })

  const perfMap = useMemo(() => {
    const map = new Map<string, ModelPerfBadgeData>()
    for (const model of perfQuery.data?.data?.models ?? []) {
      map.set(model.model_name, {
        ...model,
        window_start: perfQuery.data?.data.window_start,
        window_end: perfQuery.data?.data.window_end,
      })
    }
    for (const [name, series] of Object.entries(
      perfQuery.data?.data?.recent_success_series ?? {}
    )) {
      map.set(name, {
        avg_latency_ms: Number.NaN,
        avg_tps: Number.NaN,
        success_rate: Number.NaN,
        ...map.get(name),
        recent_success_series: series,
      })
    }
    return map
  }, [perfQuery.data])

  // Open the model the visitor actually clicked instead of the whole list.
  const handleModelClick = useCallback(
    (modelName: string) =>
      navigate({ to: '/pricing/$modelId', params: { modelId: modelName } }),
    [navigate]
  )

  const handleTryModel = useCallback(
    (modelName: string) => {
      if (!modelName) return
      navigate({ to: '/playground', search: { model: modelName } })
    },
    [navigate]
  )

  if (!dataAvailable || featured.length === 0) return null

  return (
    <section className='border-border/50 bg-muted/20 relative z-10 border-y px-5 py-12 md:py-16'>
      <div className='mx-auto max-w-6xl'>
        <div className='mb-6 flex flex-wrap items-end justify-between gap-3 md:mb-8'>
          <div>
            <p className='text-primary flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] uppercase'>
              <span aria-hidden className='bg-primary/60 h-px w-4' />
              {t('Featured models')}
            </p>
            <h2 className='mt-2 text-[clamp(1.5rem,2.6vw,2rem)] leading-tight font-bold tracking-tight'>
              {t('Popular models on this site')}
            </h2>
          </div>
          <Link
            to='/pricing'
            className='border-border/80 bg-background/90 text-foreground hover:border-primary/40 hover:text-primary group inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[12.5px] font-medium shadow-2xs transition-colors'
          >
            {t('View all models & pricing')}
            <ArrowRight className='size-3.5 transition-transform duration-200 group-hover:translate-x-0.5' />
          </Link>
        </div>

        <div className='grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4'>
          {featured.map((model) => (
            <ModelCard
              key={model.id ?? model.model_name}
              model={model}
              tokenUnit={DEFAULT_TOKEN_UNIT}
              priceRate={priceRate}
              usdExchangeRate={usdExchangeRate}
              perf={perfMap.get(model.model_name)}
              onClick={handleModelClick}
              onTryModel={props.isAuthenticated ? handleTryModel : undefined}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
