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
import { ArrowUpRight, Cpu, Layers, Play, Sparkles } from 'lucide-react'
import { memo, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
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
  formatTaskUsageUnitPrice,
  getCardExamplePrice,
  getDynamicDisplayGroupRatio,
  getDynamicPriceUnitLabelKey,
  getDynamicPricingSummary,
  getTaskUsageQuantityUnitLabelKey,
  isUnconfiguredTaskUsageModel,
} from '../lib/dynamic-price'
import { parseTags } from '../lib/filters'
import { isTokenBasedModel } from '../lib/model-helpers'
import { withBasePricing, withPluginPricing } from '../lib/plugin-pricing'
import { formatPrice, formatRequestPrice } from '../lib/price'
import { getTaskPricingDisplayTiers } from '../lib/task-matrix-display'
import {
  taskEnumLabel,
  taskPriceLabel,
  taskUsageUnitLabel,
} from '../lib/task-price-display'
import type { PricingModel, PriceType, TokenUnit } from '../types'
import { ModelBillingModeBadge } from './model-billing-mode-badge'
import { ModelPerfBadge, type ModelPerfBadgeData } from './model-perf-badge'

export interface ModelCardProps {
  model: PricingModel
  onClick: (modelName: string) => void
  onTryModel?: (modelName: string) => void
  featured?: boolean
  priceRate?: number
  usdExchangeRate?: number
  tokenUnit?: TokenUnit
  showRechargePrice?: boolean
  selectedGroup?: string
  perf?: ModelPerfBadgeData
}

/** Shared by the price cells and the usage labels above them. */
const PRICE_VALUE_CLASS =
  'font-mono text-[13px] leading-tight font-semibold tabular-nums'
const PRICE_UNIT_CLASS =
  'text-muted-foreground text-[10.5px] font-normal whitespace-nowrap'
const CHIP_CLASS =
  'bg-muted/60 text-muted-foreground inline-flex max-w-full min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] leading-4'

const BASE_VARIANT_KEY = '__base__'
const MAX_MATRIX_TIERS = 4

export const ModelCard = memo(function ModelCard(props: ModelCardProps) {
  const { t, i18n } = useTranslation()
  const tokenUnit = props.tokenUnit ?? DEFAULT_TOKEN_UNIT
  const priceRate = props.priceRate ?? 1
  const usdExchangeRate = props.usdExchangeRate ?? 1
  const showRechargePrice = props.showRechargePrice ?? false

  const variants = useMemo(
    () => props.model.billing_plugin_variants ?? [],
    [props.model.billing_plugin_variants]
  )
  const [selectedVariantKey, setSelectedVariantKey] =
    useState<string>(BASE_VARIANT_KEY)

  const activeVariant = useMemo(() => {
    if (selectedVariantKey === BASE_VARIANT_KEY) return undefined
    return variants.find((v) => v.plugin_key === selectedVariantKey)
  }, [variants, selectedVariantKey])

  // Prices summarise the model-level price by default, or the user-selected
  // plugin variant when multiple routes exist on the same model.
  const model = useMemo(() => {
    if (activeVariant) return withPluginPricing(props.model, activeVariant)
    return withBasePricing(props.model)
  }, [props.model, activeVariant])

  const isTokenBased = isTokenBasedModel(model)
  const tokenUnitLabel = tokenUnit === 'K' ? '1K' : '1M'
  const tags = parseTags(props.model.tags)
  const groups = props.model.enable_groups || []
  const endpoints = props.model.supported_endpoint_types || []
  const isUnconfiguredTaskUsage = isUnconfiguredTaskUsageModel(model)
  const billingTime = useBillingTime(model.billing_expr)
  const currency = useSystemConfigStore((state) => state.config.currency)
  const vendorName = props.model.vendor_name

  const modality = useMemo(
    () => getModelSquareModality(props.model),
    [props.model]
  )
  const accent = useMemo(
    () => getVendorAccent(vendorName, props.model.model_name),
    [vendorName, props.model.model_name]
  )
  const iconKey = props.model.icon || props.model.vendor_icon
  const modelIcon = iconKey ? getLobeIcon(iconKey, 15) : null

  const effectiveGroupInfo = useMemo(
    () => resolveEffectiveGroupInfo(model, props.selectedGroup),
    [model, props.selectedGroup]
  )
  const cacheDiscountPct = getCacheDiscountPercent(model)
  const contextText = formatCompactTokenMetric(props.model.context_length)
  const maxOutputText = formatCompactTokenMetric(props.model.max_output_tokens)

  // Vendor and tags share one muted line, the way a model is usually cited.
  const visibleTags = tags.slice(0, 2).join(', ')
  const hiddenTagCount = Math.max(0, tags.length - 2)
  const metaText = [vendorName, visibleTags].filter(Boolean).join(' · ')
  const metaTitle = [vendorName, tags.join(', ')].filter(Boolean).join(' · ')

  const dynamicPriceOptions = useMemo(
    () => ({
      now: billingTime === undefined ? undefined : new Date(billingTime),
      tokenUnit,
      showRechargePrice,
      priceRate,
      usdExchangeRate,
      groupRatioMultiplier: getDynamicDisplayGroupRatio(
        model,
        props.selectedGroup
      ),
    }),
    [
      model,
      props.selectedGroup,
      billingTime,
      tokenUnit,
      showRechargePrice,
      priceRate,
      usdExchangeRate,
    ]
  )
  const dynamicSummary = useMemo(
    () => getDynamicPricingSummary(model, dynamicPriceOptions),
    // Currency is read indirectly by the price formatter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, dynamicPriceOptions, currency]
  )
  const cardExamplePrice = useMemo(
    () => getCardExamplePrice(model, dynamicPriceOptions),
    // Currency is read indirectly by the price formatter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, dynamicPriceOptions, currency]
  )

  const taskMatrixRows = useMemo(() => {
    if (!dynamicSummary?.isTaskUsage || !model.billing_usage_schema) return []
    const tiers = getTaskPricingDisplayTiers(
      model.billing_expr,
      model.billing_usage_schema
    )
    if (tiers.length < 2 || tiers.length > MAX_MATRIX_TIERS) return []
    const rows: {
      key: string
      label: string
      price: string
      unit: string
    }[] = []
    for (const [index, tier] of tiers.entries()) {
      const pricedEntries = Object.entries(tier.unitPrices).filter(([, val]) =>
        Number.isFinite(val)
      )
      if (pricedEntries.length !== 1 || tier.constant > 0) return []
      const [field, unitPrice] = pricedEntries[0]
      const schemaField = model.billing_usage_schema[field]
      if (!schemaField) return []
      const conditionText = tier.conditions
        .map((cond) =>
          taskEnumLabel(
            model.billing_usage_schema?.[cond.field],
            cond.value,
            i18n.language
          )
        )
        .filter(Boolean)
        .join(' · ')
      const tierTitle = conditionText || tier.label
      if (!tierTitle) return []
      const formattedUnit = formatTaskUsageUnitPrice(
        unitPrice,
        dynamicPriceOptions
      )
      const unitText = taskUsageUnitLabel(
        schemaField,
        i18n.language,
        t(getTaskUsageQuantityUnitLabelKey(schemaField.unit))
      )
      rows.push({
        key: `${index}-${tier.label}-${conditionText}`,
        label: tierTitle,
        price: formattedUnit,
        unit: unitText,
      })
    }
    return rows
  }, [
    dynamicSummary?.isTaskUsage,
    model.billing_expr,
    model.billing_usage_schema,
    dynamicPriceOptions,
    i18n.language,
    t,
  ])

  let priceSummary: ReactNode
  const priceNotes: { key: string; text: string }[] = []
  if (dynamicSummary) {
    const cacheReadEntries = dynamicSummary.secondaryEntries.filter(
      (entry) => entry.field === 'cacheReadPrice' && entry.unit === 'token'
    )
    if (dynamicSummary.isSpecialExpression) {
      priceSummary = (
        <div className='min-w-0'>
          <span className='text-warning text-[11px]'>
            {t('Special billing expression')}
          </span>
          <code className='text-muted-foreground mt-1 line-clamp-2 block font-mono text-[11px] leading-4 break-all'>
            {dynamicSummary.rawExpression}
          </code>
        </div>
      )
    } else if (
      dynamicSummary.primaryEntries.length > 0 ||
      cacheReadEntries.length > 0
    ) {
      priceSummary = [
        dynamicSummary.primaryEntries.slice(
          0,
          dynamicSummary.providerCount ? 2 : undefined
        ),
        cacheReadEntries,
      ]
        .flat()
        .map((entry) => {
          const unitLabelKey = getDynamicPriceUnitLabelKey(entry)
          const unitLabel = taskUsageUnitLabel(
            entry,
            i18n.language,
            unitLabelKey ? t(unitLabelKey) : tokenUnitLabel
          )
          let label: ReactNode = null
          if (entry.labelKind !== 'schema') {
            label = t(entry.shortLabel)
          } else {
            label = taskPriceLabel(
              entry.description,
              entry.shortLabel,
              i18n.language
            )
          }
          return (
            <div key={entry.key} className='flex min-w-0 flex-col gap-1'>
              {label && (
                <span className='text-muted-foreground text-[11px] leading-4 break-words whitespace-normal'>
                  {label}
                </span>
              )}
              <span
                className={cn(
                  'flex flex-wrap items-baseline gap-x-1',
                  PRICE_VALUE_CLASS
                )}
              >
                <span>{entry.formattedRange ?? entry.formatted}</span>
                <span className={PRICE_UNIT_CLASS}> / {unitLabel}</span>
              </span>
            </div>
          )
        })
      if (dynamicSummary.isTimePricing) {
        priceNotes.push({
          key: 'time-pricing',
          text: t('Current period price'),
        })
      }
      if (dynamicSummary.isMixedBilling) {
        priceNotes.push({
          key: 'mixed-billing',
          text: t('Token or per-call pricing'),
        })
      }
      if (cardExamplePrice) {
        priceNotes.push({
          key: 'example-price',
          text: `${cardExamplePrice.label} ≈ ${cardExamplePrice.formatted}`,
        })
      }
      if (
        dynamicSummary.isTaskUsage &&
        dynamicSummary.tierCount > 1 &&
        dynamicSummary.tier?.label &&
        !dynamicSummary.primaryEntries.some((entry) => entry.formattedRange)
      ) {
        priceNotes.push({
          key: 'tier-label',
          text: `(${dynamicSummary.tier.label})`,
        })
      }
    } else {
      priceSummary = (
        <span className='text-muted-foreground text-[11px] leading-4'>
          {dynamicSummary.hasUnconfiguredProviders
            ? t('Usage-based billing · price not configured')
            : t('Dynamic Pricing')}
        </span>
      )
    }
  } else if (isUnconfiguredTaskUsage) {
    priceSummary = (
      <span className='text-muted-foreground text-[11px] leading-4'>
        {t('Usage-based billing · price not configured')}
      </span>
    )
  } else if (isTokenBased) {
    const prices: { type: PriceType; label: string }[] = [
      { type: 'input', label: t('Input') },
      { type: 'output', label: t('Output') },
      ...(model.cache_ratio != null
        ? [{ type: 'cache' as const, label: t('Cached') }]
        : []),
    ]
    priceSummary = prices.map((price) => {
      const showCacheDiscount =
        price.type === 'cache' && cacheDiscountPct != null
      return (
        <div
          key={price.type}
          className={cn(
            'min-w-0',
            showCacheDiscount
              ? 'grid grid-cols-[auto_minmax(0,1fr)] content-start items-center gap-x-1 gap-y-1'
              : 'flex flex-col gap-1'
          )}
        >
          <span className='text-muted-foreground text-[11px] leading-4'>
            {price.label}
          </span>
          {showCacheDiscount && (
            <span className='w-fit rounded bg-emerald-500/12 px-1 py-px font-mono text-[10px] leading-none font-medium text-emerald-600 dark:text-emerald-400'>
              -{cacheDiscountPct}%
            </span>
          )}
          <span
            className={cn(
              'flex flex-wrap items-baseline gap-x-1',
              showCacheDiscount && 'col-span-full',
              PRICE_VALUE_CLASS
            )}
          >
            <span>
              {formatPrice(
                model,
                price.type,
                tokenUnit,
                showRechargePrice,
                priceRate,
                usdExchangeRate,
                props.selectedGroup
              )}
            </span>
            <span className={PRICE_UNIT_CLASS}> / {tokenUnitLabel}</span>
          </span>
        </div>
      )
    })
  } else {
    priceSummary = (
      <div className='flex min-w-0 flex-col gap-1'>
        <span
          className={cn(
            'flex flex-wrap items-baseline gap-x-1',
            PRICE_VALUE_CLASS
          )}
        >
          <span>
            {formatRequestPrice(
              model,
              showRechargePrice,
              priceRate,
              usdExchangeRate,
              props.selectedGroup
            )}
          </span>
          <span className={PRICE_UNIT_CLASS}> / {t('request')}</span>
        </span>
      </div>
    )
  }

  const canTryInPlayground =
    Boolean(props.onTryModel) &&
    (modality === MODALITIES.TEXT || modality === MODALITIES.IMAGE)

  let priceGridClass = 'grid-cols-1 [&>*]:px-3 [&>*]:py-2.5'
  if (!dynamicSummary && !isUnconfiguredTaskUsage && isTokenBased) {
    priceGridClass =
      model.cache_ratio != null
        ? 'grid-cols-3 divide-x divide-border/50 [&>*]:px-2 [&>*]:py-2.5'
        : 'grid-cols-2 divide-x divide-border/50 [&>*]:px-3 [&>*]:py-2.5'
  } else if (dynamicSummary && !dynamicSummary.isSpecialExpression) {
    if (
      dynamicSummary.isTaskUsage &&
      dynamicSummary.primaryEntries.length > 0
    ) {
      priceGridClass =
        'grid-cols-1 divide-y divide-border/50 [&>*]:px-3 [&>*]:py-2.5'
    } else if (!dynamicSummary.isTaskUsage) {
      const hasCache = dynamicSummary.secondaryEntries.some(
        (entry) => entry.field === 'cacheReadPrice' && entry.unit === 'token'
      )
      const colCount =
        Math.min(dynamicSummary.primaryEntries.length, 2) + (hasCache ? 1 : 0)
      if (colCount === 2) {
        priceGridClass =
          'grid-cols-2 divide-x divide-border/50 [&>*]:px-3 [&>*]:py-2.5'
      } else if (colCount === 3) {
        priceGridClass =
          'grid-cols-3 divide-x divide-border/50 [&>*]:px-2 [&>*]:py-2.5'
      }
    }
  }

  return (
    <Card
      className={cn(
        'group/card relative h-full min-w-0 gap-2.5 overflow-hidden py-3.5 transition-[box-shadow,transform,ring-color] duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/5 motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        accent.ringClass
      )}
    >
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-x-4 top-0 h-[2px] rounded-b-full bg-linear-to-r opacity-85 transition-opacity group-hover/card:opacity-100',
          accent.barClass
        )}
      />

      <CardHeader className='flex flex-col items-stretch gap-2 pt-0.5'>
        <div className='flex w-full min-w-0 items-center justify-between gap-2'>
          <div className='flex min-w-0 flex-1 items-center gap-2'>
            {modelIcon && (
              <div className='border-border/70 bg-background/80 flex size-6 shrink-0 items-center justify-center rounded-md border shadow-2xs'>
                {modelIcon}
              </div>
            )}
            {metaText ? (
              <p
                className='text-muted-foreground min-w-0 truncate text-[11.5px] font-medium'
                title={metaTitle}
              >
                {metaText}
                {hiddenTagCount > 0 && (
                  <span className='opacity-70'> +{hiddenTagCount}</span>
                )}
              </p>
            ) : (
              <span className='text-muted-foreground/60 font-mono text-[10px] tracking-wider uppercase'>
                {t('Model')}
              </span>
            )}
            {props.featured && (
              <span className='inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300'>
                <Sparkles className='size-2.5' />
                {t('Featured')}
              </span>
            )}
          </div>

          <div className='flex shrink-0 items-center gap-0.5'>
            {canTryInPlayground && (
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='text-muted-foreground hover:text-primary size-6.5 opacity-80 transition-opacity group-hover/card:opacity-100'
                title={t('Try in Playground')}
                aria-label={t('Try in Playground')}
                onClick={() => props.onTryModel?.(props.model.model_name || '')}
              >
                <Play className='size-3.5' />
              </Button>
            )}
            <CopyButton
              value={props.model.model_name}
              tooltip={t('Copy model name')}
              className='text-muted-foreground hover:text-foreground size-6.5'
              iconClassName='size-3.5'
            />
            <Button
              variant='outline'
              size='sm'
              className='border-border/80 h-6.5 gap-1 rounded-lg px-2 text-[11px] font-medium shadow-none'
              onClick={() => props.onClick(props.model.model_name || '')}
            >
              {t('Details')}
              <ArrowUpRight aria-hidden className='size-3' />
            </Button>
          </div>
        </div>

        <h3
          className='line-clamp-2 font-mono text-[15px] leading-snug font-semibold tracking-tight [overflow-wrap:anywhere]'
          title={props.model.model_name}
        >
          {props.model.model_name}
        </h3>
      </CardHeader>

      <CardContent className='flex flex-1 flex-col gap-3'>
        <p className='text-muted-foreground/80 line-clamp-2 text-[12px] leading-[1.45] break-words'>
          {props.model.description || t('No description available.')}
        </p>

        {/* Embedded Hardware Spec-Plate Matrix (pinned via mt-auto for horizontal row alignment) */}
        <div
          role='group'
          aria-label={t('Pricing')}
          className='border-border/70 bg-muted/20 mt-auto flex min-w-0 flex-col overflow-hidden rounded-lg border'
        >
          <div className='border-border/60 bg-muted/45 flex min-w-0 flex-wrap items-center justify-between gap-1.5 border-b px-3 py-1.5'>
            <div className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
              <ModelBillingModeBadge
                model={props.model}
                appearance='caption'
                className='text-[11px] font-medium'
              />
              {dynamicSummary?.providerCount && (
                <span className='text-muted-foreground text-[11px] leading-4 break-words'>
                  {t('{{count}} providers', {
                    count: dynamicSummary.providerCount,
                  })}
                  {dynamicSummary.hasUnconfiguredProviders &&
                    ` · ${t('Not configured for some providers')}`}
                </span>
              )}
            </div>

            {(contextText || maxOutputText || effectiveGroupInfo) && (
              <div className='flex flex-wrap items-center gap-1'>
                {contextText && (
                  <span
                    className='border-border/50 bg-background/85 text-muted-foreground inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums'
                    title={t('Context')}
                  >
                    <Layers className='size-2.5 opacity-70' />
                    {contextText}
                  </span>
                )}
                {maxOutputText && (
                  <span
                    className='border-border/50 bg-background/85 text-muted-foreground inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums'
                    title={t('Max output')}
                  >
                    <Cpu className='size-2.5 opacity-70' />
                    {maxOutputText}
                  </span>
                )}
                {effectiveGroupInfo && (
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium tabular-nums',
                      accent.softBgClass
                    )}
                    title={
                      effectiveGroupInfo.isAutoBest
                        ? t('Best available group')
                        : effectiveGroupInfo.group
                    }
                  >
                    {effectiveGroupInfo.group} · x{effectiveGroupInfo.ratio}
                  </span>
                )}
              </div>
            )}
          </div>

          {variants.length > 1 && (
            <div
              className='border-border/50 bg-muted/25 flex flex-wrap items-center gap-1 border-b px-3 py-1.5'
              role='tablist'
              aria-label={t('Provider routes')}
            >
              <button
                type='button'
                role='tab'
                aria-selected={selectedVariantKey === BASE_VARIANT_KEY}
                onClick={() => setSelectedVariantKey(BASE_VARIANT_KEY)}
                className={cn(
                  'rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                  selectedVariantKey === BASE_VARIANT_KEY
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {t('Default')}
              </button>
              {variants.map((variant) => {
                const selected = selectedVariantKey === variant.plugin_key
                return (
                  <button
                    key={variant.plugin_key}
                    type='button'
                    role='tab'
                    aria-selected={selected}
                    onClick={() => setSelectedVariantKey(variant.plugin_key)}
                    className={cn(
                      'rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                      selected
                        ? 'bg-background text-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {variant.plugin_name}
                  </button>
                )
              })}
            </div>
          )}

          <div
            className={cn(
              'bg-background/70 dark:bg-background/30 grid min-w-0',
              priceGridClass
            )}
          >
            {priceSummary}
          </div>

          {priceNotes.length > 0 && (
            <div className='border-border/50 bg-muted/25 text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t px-3 py-1.5 text-[11px] leading-4'>
              {priceNotes.map((note) => (
                <span key={note.key} className='break-words'>
                  {note.text}
                </span>
              ))}
            </div>
          )}

          {taskMatrixRows.length > 0 && (
            <div
              className={cn(
                'border-border/60 bg-border/50 grid gap-px border-t',
                taskMatrixRows.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
              )}
            >
              {taskMatrixRows.map((row) => (
                <div
                  key={row.key}
                  className='bg-background/70 dark:bg-background/30 flex min-w-0 flex-col px-2.5 py-1.5'
                >
                  <span className='text-muted-foreground truncate text-[10px] leading-4'>
                    {row.label}
                  </span>
                  <span className='text-foreground truncate font-mono text-[11px] leading-4 font-semibold tabular-nums'>
                    {`${row.price} / ${row.unit}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {(groups.length > 0 || endpoints.length > 0) && (
          <div className='flex min-w-0 flex-wrap items-center gap-1.5'>
            {groups.length > 0 && (
              <span className={CHIP_CLASS} title={groups.join(', ')}>
                <span className='shrink-0 opacity-70'>{t('Groups')}</span>
                <span className='truncate'>{groups[0]}</span>
                {groups.length > 1 && (
                  <span className='shrink-0 opacity-70'>
                    +{groups.length - 1}
                  </span>
                )}
              </span>
            )}
            {endpoints.length > 0 && (
              <span className={CHIP_CLASS} title={endpoints.join(', ')}>
                <span className='shrink-0 opacity-70'>{t('Endpoints')}</span>
                <span className='truncate'>
                  {endpoints.slice(0, 2).join(', ')}
                </span>
                {endpoints.length > 2 && (
                  <span className='shrink-0 opacity-70'>
                    +{endpoints.length - 2}
                  </span>
                )}
              </span>
            )}
          </div>
        )}
      </CardContent>

      <CardFooter className='border-border/60 mt-auto items-stretch border-t bg-transparent px-4 pt-2.5 pb-3.5'>
        <ModelPerfBadge
          perf={props.perf}
          hideThroughputWhenEmpty={
            modality === MODALITIES.VIDEO || modality === MODALITIES.IMAGE
          }
        />
      </CardFooter>
    </Card>
  )
})
