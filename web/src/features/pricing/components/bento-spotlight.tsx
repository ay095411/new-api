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
import { ArrowUpRight, ChevronDown, Play, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { getLobeIcon } from '@/lib/lobe-icon'
import { cn } from '@/lib/utils'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { DEFAULT_TOKEN_UNIT, MODALITIES } from '../constants'
import { useBillingTime } from '../hooks/use-billing-time'
import {
  formatCompactTokenMetric,
  getCacheDiscountPercent,
  getModelSquareModality,
  getVendorAccent,
  resolveEffectiveGroupInfo,
} from '../lib/catalog-insights'
import {
  getDynamicDisplayGroupRatio,
  getDynamicPriceUnitLabelKey,
  getDynamicPricingSummary,
} from '../lib/dynamic-price'
import { parseTags } from '../lib/filters'
import { isTokenBasedModel } from '../lib/model-helpers'
import { withBasePricing } from '../lib/plugin-pricing'
import { formatPrice, formatRequestPrice } from '../lib/price'
import { taskPriceLabel, taskUsageUnitLabel } from '../lib/task-price-display'
import type { PricingModel, TokenUnit } from '../types'
import { ModelBillingModeBadge } from './model-billing-mode-badge'
import { ModelCard } from './model-card'
import { ModelPerfBadge, type ModelPerfBadgeData } from './model-perf-badge'

export interface BentoSpotlightProps {
  models: PricingModel[]
  perfMap: Map<string, ModelPerfBadgeData>
  onModelClick: (modelName: string) => void
  onTryModel?: (modelName: string) => void
  priceRate?: number
  usdExchangeRate?: number
  tokenUnit?: TokenUnit
  showRechargePrice?: boolean
  selectedGroup?: string
}

function FlagshipSpotlightCard(props: {
  model: PricingModel
  perf?: ModelPerfBadgeData
  onModelClick: (modelName: string) => void
  onTryModel?: (modelName: string) => void
  priceRate: number
  usdExchangeRate: number
  tokenUnit: TokenUnit
  showRechargePrice: boolean
  selectedGroup?: string
}) {
  const { t, i18n } = useTranslation()
  const model = useMemo(() => withBasePricing(props.model), [props.model])
  const modality = getModelSquareModality(props.model)
  const accent = getVendorAccent(
    props.model.vendor_name,
    props.model.model_name
  )
  const iconKey = props.model.icon || props.model.vendor_icon
  const modelIcon = iconKey ? getLobeIcon(iconKey, 24) : null
  const tags = parseTags(props.model.tags).slice(0, 4)
  const billingTime = useBillingTime(model.billing_expr)
  const currency = useSystemConfigStore((state) => state.config.currency)
  const tokenUnitLabel = props.tokenUnit === 'K' ? '1K' : '1M'
  const effectiveGroupInfo = resolveEffectiveGroupInfo(
    model,
    props.selectedGroup
  )
  const contextText = formatCompactTokenMetric(props.model.context_length)
  const cacheDiscountPct = getCacheDiscountPercent(model)
  const isTokenBased = isTokenBasedModel(model)

  const dynamicPriceOptions = useMemo(
    () => ({
      now: billingTime === undefined ? undefined : new Date(billingTime),
      tokenUnit: props.tokenUnit,
      showRechargePrice: props.showRechargePrice,
      priceRate: props.priceRate,
      usdExchangeRate: props.usdExchangeRate,
      groupRatioMultiplier: getDynamicDisplayGroupRatio(
        model,
        props.selectedGroup
      ),
    }),
    [
      model,
      props.selectedGroup,
      billingTime,
      props.tokenUnit,
      props.showRechargePrice,
      props.priceRate,
      props.usdExchangeRate,
    ]
  )

  const dynamicSummary = useMemo(
    () => getDynamicPricingSummary(model, dynamicPriceOptions),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, dynamicPriceOptions, currency]
  )

  const canTryInPlayground =
    Boolean(props.onTryModel) &&
    (modality === MODALITIES.TEXT || modality === MODALITIES.IMAGE)

  const renderPriceCells = () => {
    if (dynamicSummary && dynamicSummary.primaryEntries.length > 0) {
      return dynamicSummary.primaryEntries.slice(0, 3).map((entry) => {
        const unitLabelKey = getDynamicPriceUnitLabelKey(entry)
        const unitLabel = taskUsageUnitLabel(
          entry,
          i18n.language,
          unitLabelKey ? t(unitLabelKey) : tokenUnitLabel
        )
        const label =
          entry.labelKind === 'schema'
            ? taskPriceLabel(entry.description, entry.shortLabel, i18n.language)
            : t(entry.shortLabel)
        return (
          <div key={entry.key} className='flex min-w-0 flex-col gap-1'>
            <span className='text-muted-foreground truncate text-[11px]'>
              {label}
            </span>
            <span className='font-mono text-lg leading-none font-bold tabular-nums'>
              {entry.formattedRange ?? entry.formatted}
              <span className='text-muted-foreground ml-1 text-xs font-normal'>
                / {unitLabel}
              </span>
            </span>
          </div>
        )
      })
    }

    if (isTokenBased) {
      return (
        <>
          <div className='flex min-w-0 flex-col gap-1'>
            <span className='text-muted-foreground text-[11px]'>
              {t('Input')}
            </span>
            <span className='font-mono text-lg leading-none font-bold tabular-nums'>
              {formatPrice(
                model,
                'input',
                props.tokenUnit,
                props.showRechargePrice,
                props.priceRate,
                props.usdExchangeRate,
                props.selectedGroup
              )}
              <span className='text-muted-foreground ml-1 text-xs font-normal'>
                / {tokenUnitLabel}
              </span>
            </span>
          </div>
          <div className='flex min-w-0 flex-col gap-1'>
            <span className='text-muted-foreground text-[11px]'>
              {t('Output')}
            </span>
            <span className='font-mono text-lg leading-none font-bold tabular-nums'>
              {formatPrice(
                model,
                'output',
                props.tokenUnit,
                props.showRechargePrice,
                props.priceRate,
                props.usdExchangeRate,
                props.selectedGroup
              )}
              <span className='text-muted-foreground ml-1 text-xs font-normal'>
                / {tokenUnitLabel}
              </span>
            </span>
          </div>
          {model.cache_ratio != null && (
            <div className='flex min-w-0 flex-col gap-1'>
              <span className='text-muted-foreground inline-flex items-center gap-1 text-[11px]'>
                <span>{t('Cached')}</span>
                {cacheDiscountPct != null && (
                  <span className='rounded bg-emerald-500/12 px-1 py-px font-mono text-[10px] font-medium text-emerald-600 dark:text-emerald-400'>
                    -{cacheDiscountPct}%
                  </span>
                )}
              </span>
              <span className='font-mono text-lg leading-none font-bold tabular-nums'>
                {formatPrice(
                  model,
                  'cache',
                  props.tokenUnit,
                  props.showRechargePrice,
                  props.priceRate,
                  props.usdExchangeRate,
                  props.selectedGroup
                )}
                <span className='text-muted-foreground ml-1 text-xs font-normal'>
                  / {tokenUnitLabel}
                </span>
              </span>
            </div>
          )}
        </>
      )
    }

    return (
      <div className='flex min-w-0 flex-col gap-1'>
        <span className='text-muted-foreground text-[11px]'>
          {t('Per request')}
        </span>
        <span className='font-mono text-lg leading-none font-bold tabular-nums'>
          {formatRequestPrice(
            model,
            props.showRechargePrice,
            props.priceRate,
            props.usdExchangeRate,
            props.selectedGroup
          )}
          <span className='text-muted-foreground ml-1 text-xs font-normal'>
            / {t('request')}
          </span>
        </span>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'bg-card ring-foreground/12 relative flex h-full flex-col justify-between overflow-hidden rounded-xl ring-1 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg',
        accent.ringClass
      )}
    >
      <div
        aria-hidden
        className={cn('h-1 w-full bg-linear-to-r', accent.barClass)}
      />
      <div
        aria-hidden
        className='pointer-events-none absolute inset-0 opacity-35'
        style={{
          backgroundImage:
            'radial-gradient(color-mix(in srgb, var(--foreground) 12%, transparent) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
          maskImage:
            'radial-gradient(ellipse 80% 70% at 90% 10%, black, transparent 70%)',
        }}
      />

      <div className='relative flex flex-1 flex-col gap-4 p-4 sm:p-5'>
        <div className='flex items-start justify-between gap-3'>
          <div className='flex min-w-0 items-center gap-3'>
            {modelIcon && (
              <div className='border-border/70 bg-background flex size-10 shrink-0 items-center justify-center rounded-xl border shadow-xs'>
                {modelIcon}
              </div>
            )}
            <div className='min-w-0'>
              <div className='flex flex-wrap items-center gap-1.5'>
                <span className='inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-amber-700 uppercase dark:text-amber-300'>
                  <Sparkles className='size-3' />
                  {t('Spotlight')}
                </span>
                {props.model.vendor_name && (
                  <span className='text-muted-foreground text-xs font-medium'>
                    {props.model.vendor_name}
                  </span>
                )}
              </div>
              <h3
                className='mt-1 truncate font-mono text-lg font-bold tracking-tight sm:text-xl'
                title={props.model.model_name}
              >
                {props.model.model_name}
              </h3>
            </div>
          </div>

          <CopyButton
            value={props.model.model_name}
            tooltip={t('Copy model name')}
            className='text-muted-foreground hover:text-foreground size-8 shrink-0'
          />
        </div>

        <p className='text-muted-foreground line-clamp-3 text-xs leading-relaxed sm:text-sm'>
          {props.model.description || t('No description available.')}
        </p>

        {tags.length > 0 && (
          <div className='flex flex-wrap gap-1.5'>
            {tags.map((tag) => (
              <span
                key={tag}
                className='bg-muted/70 text-muted-foreground rounded-md px-2 py-0.5 text-[11px] font-medium'
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className='border-border/70 bg-muted/20 mt-auto overflow-hidden rounded-xl border'>
          <div className='border-border/60 bg-muted/45 flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2'>
            <ModelBillingModeBadge
              model={props.model}
              appearance='caption'
              className='text-xs font-medium'
            />
            <div className='flex items-center gap-1.5'>
              {contextText && (
                <span className='border-border/50 bg-background/85 text-muted-foreground rounded border px-1.5 py-0.5 font-mono text-[10px] leading-none'>
                  {contextText} ctx
                </span>
              )}
              {effectiveGroupInfo && (
                <span
                  className={cn(
                    'rounded px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium',
                    accent.softBgClass
                  )}
                >
                  {effectiveGroupInfo.group} · x{effectiveGroupInfo.ratio}
                </span>
              )}
            </div>
          </div>
          <div className='bg-background/70 dark:bg-background/30 grid grid-cols-2 gap-4 px-3.5 py-3 sm:grid-cols-3'>
            {renderPriceCells()}
          </div>
        </div>

        <div className='border-border/60 flex flex-wrap items-center justify-between gap-3 border-t pt-3'>
          <div className='min-w-[200px] flex-1'>
            <ModelPerfBadge
              perf={props.perf}
              hideThroughputWhenEmpty={
                modality === MODALITIES.VIDEO || modality === MODALITIES.IMAGE
              }
            />
          </div>
          <div className='flex items-center gap-2'>
            {canTryInPlayground && (
              <Button
                type='button'
                size='sm'
                variant='default'
                className='h-8 gap-1.5 px-3 text-xs'
                onClick={() => props.onTryModel?.(props.model.model_name || '')}
              >
                <Play className='size-3.5' />
                {t('Try in Playground')}
              </Button>
            )}
            <Button
              type='button'
              size='sm'
              variant='outline'
              className='h-8 gap-1 px-3 text-xs'
              onClick={() => props.onModelClick(props.model.model_name || '')}
            >
              {t('Details')}
              <ArrowUpRight className='size-3.5' />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function BentoSpotlight(props: BentoSpotlightProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(true)

  if (props.models.length === 0) return null

  const flagship = props.models[0]
  const companions = props.models.slice(1, 5)

  return (
    <Collapsible open={open} onOpenChange={setOpen} className='space-y-3'>
      <div className='flex items-center justify-between gap-2'>
        <div className='flex items-center gap-2'>
          <span className='flex size-6 items-center justify-center rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400'>
            <Sparkles className='size-3.5' />
          </span>
          <h2 className='font-serif text-base font-semibold tracking-tight sm:text-lg'>
            {t('Featured Spotlight')}
          </h2>
          <span className='bg-muted text-muted-foreground rounded-full px-2 py-0.5 font-mono text-[11px] tabular-nums'>
            {props.models.length}
          </span>
        </div>
        <CollapsibleTrigger
          render={
            <Button
              type='button'
              variant='ghost'
              size='sm'
              className='text-muted-foreground h-7 gap-1 px-2 text-xs'
            />
          }
        >
          <span>{open ? t('Collapse') : t('Expand')}</span>
          <ChevronDown
            className={cn(
              'size-3.5 transition-transform duration-200',
              open && 'rotate-180'
            )}
          />
        </CollapsibleTrigger>
      </div>

      <CollapsibleContent>
        <div
          className={cn(
            'grid grid-cols-1 gap-3 sm:gap-4',
            companions.length > 0 && 'lg:grid-cols-12'
          )}
        >
          <div
            className={cn(companions.length > 0 ? 'lg:col-span-5' : 'w-full')}
          >
            <FlagshipSpotlightCard
              model={flagship}
              perf={props.perfMap.get(flagship.model_name || '')}
              onModelClick={props.onModelClick}
              onTryModel={props.onTryModel}
              priceRate={props.priceRate ?? 1}
              usdExchangeRate={props.usdExchangeRate ?? 1}
              tokenUnit={props.tokenUnit ?? DEFAULT_TOKEN_UNIT}
              showRechargePrice={props.showRechargePrice ?? false}
              selectedGroup={props.selectedGroup}
            />
          </div>

          {companions.length > 0 && (
            <div
              className={cn(
                'grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:col-span-7',
                companions.length === 1 && 'sm:grid-cols-1'
              )}
            >
              {companions.map((model) => (
                <ModelCard
                  key={model.id ?? model.model_name}
                  model={model}
                  featured
                  tokenUnit={props.tokenUnit ?? DEFAULT_TOKEN_UNIT}
                  priceRate={props.priceRate}
                  usdExchangeRate={props.usdExchangeRate}
                  showRechargePrice={props.showRechargePrice}
                  selectedGroup={props.selectedGroup}
                  perf={props.perfMap.get(model.model_name || '')}
                  onClick={props.onModelClick}
                  onTryModel={props.onTryModel}
                />
              ))}
            </div>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}
