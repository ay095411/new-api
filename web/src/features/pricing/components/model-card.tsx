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
import {
  BulbIcon,
  CheckmarkBadge02Icon,
  LinkSquare02Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Clock,
  Cpu,
  Film,
  Image as ImageIcon,
  Layers,
  Music,
  Play,
  Sparkles,
} from 'lucide-react'
import { memo, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ColoredTagBadge } from '@/components/colored-tag-badge'
import { CopyButton } from '@/components/copy-button'
import { StatusBadgeList } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { getLobeIcon } from '@/lib/lobe-icon'
import {
  getCornerBadgePresentation,
  getModelCardBadges,
  parseModelCardTags,
} from '@/lib/model-card-tags'
import { cn } from '@/lib/utils'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { DEFAULT_TOKEN_UNIT, MODALITIES } from '../constants'
import { useBillingTime } from '../hooks/use-billing-time'
import { getBillingModeLabelKey } from '../lib/billing-mode'
import {
  formatCompactTokenMetric,
  getCacheDiscountPercent,
  getModelSquareModality,
  getVendorAccent,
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
import { isTokenBasedModel } from '../lib/model-helpers'
import {
  withBasePricing,
  withOrdinaryPricing,
  withPluginPricing,
} from '../lib/plugin-pricing'
import { formatPrice, formatRequestPrice } from '../lib/price'
import { getResolutionPriceOverrides } from '../lib/resolution-price'
import {
  getTaskMatrixDisplayTiers,
  getTaskPricingDisplayTiers,
} from '../lib/task-matrix-display'
import {
  taskEnumLabel,
  taskPriceLabel,
  taskUsageUnitLabel,
} from '../lib/task-price-display'
import type { PricingModel, PriceType, TokenUnit } from '../types'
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

type PriceStripCell = {
  key: string
  label: string
  spec?: ReactNode
  priceValue: string
  isPaused?: boolean
  priceUnit?: string
  isFree?: boolean
}

type MatrixTierCell = {
  key: string
  label: string
  price: string
  unit: string
  isFree: boolean
  isPaused: boolean
  hasResolution: boolean
}

type SpecPillItem = {
  key: string
  icon: typeof ImageIcon
  text: string
  title?: string
  highlight?: boolean
  muted?: boolean
}

const PRICE_VALUE_CLASS =
  'font-mono text-[12px] leading-tight font-semibold tracking-tight whitespace-nowrap tabular-nums'
const PRICE_UNIT_CLASS =
  'text-muted-foreground text-[10px] font-normal whitespace-nowrap'
const CHIP_CLASS =
  'bg-muted/60 text-muted-foreground inline-flex max-w-full min-w-0 items-center gap-1 rounded-sm px-1.5 py-0.5 text-[11px] leading-4'
const SPEC_PILL_CLASS =
  'border-border/80 bg-transparent text-foreground/85 inline-flex max-w-full min-w-0 items-center gap-1 rounded-sm border px-2 py-0.5 text-[11px] leading-4 font-medium'
const SPEC_PILL_HIGHLIGHT_CLASS =
  'border-blue-200 bg-blue-50/80 text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300'
const SPEC_PILL_MUTED_CLASS =
  'border-border/55 bg-muted/40 text-muted-foreground/75'

const BASE_VARIANT_KEY = '__base__'

function formatSpecCountPill(
  raw: string,
  shortLabel: string
): { text: string; muted: boolean } | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (trimmed === '0') {
    return { text: `${shortLabel} ×0`, muted: true }
  }
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return { text: `${shortLabel} ×${trimmed}`, muted: false }
  }
  return { text: `${shortLabel} ${trimmed}`, muted: false }
}

function isFreeFormattedPrice(formatted: string): boolean {
  return /^[$¥€£]0(?:\.0+)?$/.test(formatted.trim())
}

function isFreeDynamicText(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return false
  return isFreeFormattedPrice(trimmed) || /不计费|免费|\bfree\b/i.test(trimmed)
}

function ModelCardPriceStrip(props: {
  caption?: string
  cells: PriceStripCell[]
}) {
  const { t } = useTranslation()
  if (props.cells.length === 0) return null
  const isMultiColumn = props.cells.length > 1
  return (
    <div className='bg-background/75 dark:bg-background/30 min-w-0'>
      {props.caption && (
        <div className='text-muted-foreground px-2.5 pt-1 pb-0.5 text-[10px] leading-[14px] font-medium'>
          {props.caption}
        </div>
      )}
      <div className='no-scrollbar min-w-0 overflow-x-auto'>
        <div
          className='divide-border/45 grid min-w-full divide-x'
          style={{
            gridTemplateColumns: `repeat(${props.cells.length}, minmax(max-content, 1fr))`,
            gridTemplateRows: 'auto auto',
          }}
        >
          {props.cells.map((cell) => (
            <div
              key={cell.key}
              className='row-span-2 grid min-w-0 [grid-template-rows:subgrid]'
            >
              <div
                className={cn(
                  'bg-muted/30 text-foreground/85 border-border/50 flex min-w-0 flex-wrap items-center gap-x-1 border-b py-1 text-[11px] leading-4 font-medium wrap-anywhere',
                  isMultiColumn
                    ? 'justify-center px-1.5 text-center'
                    : 'px-2.5',
                  cell.isPaused &&
                    'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                )}
              >
                {cell.label}
                {cell.spec ? (
                  <span className='inline-flex items-center'>{cell.spec}</span>
                ) : null}
                {cell.isPaused && (
                  <span className='inline-flex shrink-0 items-center text-[10px] leading-none font-medium text-amber-700 dark:text-amber-300'>
                    {t('Paused')}
                  </span>
                )}
              </div>
              <div
                className={cn(
                  'flex min-w-0 items-baseline gap-x-0.5 py-1.5 whitespace-nowrap',
                  isMultiColumn
                    ? 'justify-center px-1.5 text-center'
                    : 'px-2.5',
                  cell.isPaused && 'bg-amber-500/10'
                )}
              >
                <span
                  className={cn(
                    PRICE_VALUE_CLASS,
                    cell.isFree && 'text-emerald-600 dark:text-emerald-400',
                    cell.isPaused && 'text-amber-700 dark:text-amber-300'
                  )}
                >
                  {cell.priceValue}
                </span>
                {cell.priceUnit ? (
                  <>
                    {' '}
                    <span className={PRICE_UNIT_CLASS}>/ {cell.priceUnit}</span>
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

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
  const card = useMemo(
    () => parseModelCardTags(props.model.tags),
    [props.model.tags]
  )
  const coloredBadges = useMemo(
    () => getModelCardBadges(props.model.tags),
    [props.model.tags]
  )
  const cornerBadgePresentation = useMemo(
    () => getCornerBadgePresentation(card.cornerBadgeColor),
    [card.cornerBadgeColor]
  )
  const pausedSet = useMemo(
    () => new Set(card.pausedResolutions.map((item) => item.toLowerCase())),
    [card.pausedResolutions]
  )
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
  const modelIcon = iconKey ? getLobeIcon(iconKey, 16) : null

  const cacheDiscountPct = getCacheDiscountPercent(model)
  const contextText = formatCompactTokenMetric(props.model.context_length)
  const maxOutputText = formatCompactTokenMetric(props.model.max_output_tokens)

  const specPills = useMemo(() => {
    const pills: SpecPillItem[] = []
    const imagesPill = formatSpecCountPill(card.images, t('Img'))
    if (imagesPill) {
      pills.push({
        key: 'images',
        icon: ImageIcon,
        text: imagesPill.text,
        title: t('Reference images'),
        highlight: !imagesPill.muted,
        muted: imagesPill.muted,
      })
    }
    const videosPill = formatSpecCountPill(card.videos, t('Vid'))
    if (videosPill) {
      pills.push({
        key: 'videos',
        icon: Film,
        text: videosPill.text,
        title: t('Reference videos'),
        muted: videosPill.muted,
      })
    }
    const audiosPill = formatSpecCountPill(card.audios, t('Aud'))
    if (audiosPill) {
      pills.push({
        key: 'audios',
        icon: Music,
        text: audiosPill.text,
        title: t('Reference audio'),
        muted: audiosPill.muted,
      })
    }
    if (card.duration.trim()) {
      pills.push({
        key: 'duration',
        icon: Clock,
        text: card.duration.trim(),
        title: t('Generation time'),
      })
    }
    if (contextText) {
      pills.push({
        key: 'context',
        icon: Layers,
        text: contextText,
        title: t('Context'),
      })
    }
    if (maxOutputText) {
      pills.push({
        key: 'max_output',
        icon: Cpu,
        text: maxOutputText,
        title: t('Max output'),
      })
    }
    return pills
  }, [
    card.audios,
    card.duration,
    card.images,
    card.videos,
    contextText,
    maxOutputText,
    t,
  ])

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
    () => {
      const summary = getDynamicPricingSummary(model, dynamicPriceOptions)
      // Legacy fixed request prices have no task usage quantities. Display
      // only an unambiguous request amount, never reinterpret a usage price.
      if (
        summary?.isSpecialExpression &&
        model.billing_usage_schema?.video_count &&
        !model.billing_plugin_variants?.length
      ) {
        const ordinary = getDynamicPricingSummary(
          withOrdinaryPricing(model),
          dynamicPriceOptions
        )
        if (
          ordinary?.tierCount === 1 &&
          !ordinary.hasRequestRules &&
          ordinary.primaryEntries[0]?.unit === 'request'
        ) {
          return ordinary
        }
      }
      return summary
    },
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

  const resolutionTiers = useMemo((): ReturnType<
    typeof getTaskMatrixDisplayTiers
  > => {
    const schema = model.billing_usage_schema
    if (!schema || Object.keys(schema).length !== 2) {
      return null
    }
    if (
      !schema.resolution?.enum ||
      !(schema.seconds || schema.video_count || schema.image_count)
    ) {
      return null
    }
    // Expand against the full schema before selecting the public model's
    // rows. Otherwise a branch outside the selection can invalidate parsing.
    const tiers = getTaskMatrixDisplayTiers(model.billing_expr, schema)
    if (!tiers || !card.resolutions.length) return tiers
    const selected = new Set(
      card.resolutions.map((value) => value.toLowerCase())
    )
    return [...selected].reverse().flatMap((resolution) => {
      const tier = tiers.find(
        (row) => row.conditions[0]?.value.toLowerCase() === resolution
      )
      return tier ? [tier] : []
    })
  }, [card.resolutions, model.billing_expr, model.billing_usage_schema])
  const resolutionOverrides = useMemo(
    () =>
      getResolutionPriceOverrides(
        card.resolutionPrices,
        model.resolution_prices
      ),
    [card.resolutionPrices, model.resolution_prices]
  )
  const taskMatrixRows = useMemo(() => {
    if (!dynamicSummary?.isTaskUsage || !model.billing_usage_schema) return []
    const tiers =
      resolutionTiers ??
      getTaskPricingDisplayTiers(model.billing_expr, model.billing_usage_schema)
    if (!resolutionTiers && tiers.length < 2) {
      return []
    }
    const rows: MatrixTierCell[] = []
    for (const [index, tier] of tiers.entries()) {
      const pricedEntries = Object.entries(tier.unitPrices).filter(([, val]) =>
        Number.isFinite(val)
      )
      if (pricedEntries.length !== 1 || tier.constant > 0) return []
      const [field, parsedUnitPrice] = pricedEntries[0]
      const resolutionCondition = tier.conditions.find(
        (condition) => condition.field === 'resolution'
      )
      const unitPrice =
        resolutionOverrides.get(
          resolutionCondition?.value.toLowerCase() ?? ''
        ) ?? parsedUnitPrice
      const schemaField = model.billing_usage_schema[field]
      if (!schemaField) return []
      const conditionText = tier.conditions
        .map((cond) =>
          cond.field === 'resolution'
            ? cond.value
            : taskEnumLabel(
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
      const resolution = tier.conditions.find(
        (cond) => cond.field === 'resolution'
      )
      rows.push({
        key: `${index}-${tier.label}-${conditionText}`,
        label: tierTitle,
        price: formattedUnit,
        unit: unitText,
        isFree: unitPrice === 0,
        isPaused: !!resolution && pausedSet.has(resolution.value.toLowerCase()),
        hasResolution: !!resolution,
      })
    }
    return rows
  }, [
    dynamicSummary?.isTaskUsage,
    resolutionTiers,
    model.billing_expr,
    model.billing_usage_schema,
    resolutionOverrides,
    dynamicPriceOptions,
    i18n.language,
    pausedSet,
    t,
  ])
  // Models without per-resolution expression tiers still expose configured
  // resolutions as price columns when they have a single unit/request price
  // or explicit per-resolution price overrides.
  const resolutionStripRows: MatrixTierCell[] = useMemo(() => {
    if (resolutionTiers || taskMatrixRows.length > 0) return []
    if (card.resolutions.length === 0) return []

    let fallbackPrice: number | undefined
    let unitLabel = ''

    if (dynamicSummary?.primaryEntries.length === 1) {
      const entry = dynamicSummary.primaryEntries[0]
      if (
        dynamicSummary.isTaskUsage ||
        entry.unit === 'request' ||
        entry.unit === 'image'
      ) {
        const unitLabelKey = getDynamicPriceUnitLabelKey(entry)
        unitLabel = taskUsageUnitLabel(
          entry,
          i18n.language,
          unitLabelKey ? t(unitLabelKey) : tokenUnitLabel
        )
        fallbackPrice = entry.value
      }
    } else if (!dynamicSummary && !isUnconfiguredTaskUsage && !isTokenBased) {
      unitLabel = t('request')
      fallbackPrice = model.model_price ?? 0
    }

    if (fallbackPrice === undefined) {
      if (resolutionOverrides.size === 0) return []
      unitLabel = t('request')
    }

    return card.resolutions.flatMap((resolution, index) => {
      const key = resolution.toLowerCase()
      const unitPrice = resolutionOverrides.get(key) ?? fallbackPrice
      if (unitPrice === undefined) return []
      return [
        {
          key: `resolution-${index}-${key}`,
          label: resolution,
          price: formatTaskUsageUnitPrice(unitPrice, dynamicPriceOptions),
          unit: unitLabel,
          isFree: unitPrice === 0,
          isPaused: pausedSet.has(key),
          hasResolution: true,
        },
      ]
    })
  }, [
    resolutionTiers,
    taskMatrixRows.length,
    dynamicSummary,
    isUnconfiguredTaskUsage,
    isTokenBased,
    model.model_price,
    card.resolutions,
    resolutionOverrides,
    pausedSet,
    dynamicPriceOptions,
    i18n.language,
    t,
    tokenUnitLabel,
  ])
  const resolutionRowLabels = new Set(
    [...taskMatrixRows, ...resolutionStripRows].map((row) =>
      row.label.toLowerCase()
    )
  )
  const standalonePausedRows: MatrixTierCell[] = card.pausedResolutions
    .filter((resolution) => !resolutionRowLabels.has(resolution.toLowerCase()))
    .map((resolution) => ({
      key: `paused-${resolution.toLowerCase()}`,
      label: resolution,
      price: '—',
      unit: '',
      isFree: false,
      isPaused: true,
      hasResolution: true,
    }))

  // Every pricing breakdown is a single horizontal strip so cards stay the
  // same height no matter how many resolutions or tiers a model exposes.
  const tierCells: PriceStripCell[] = [
    ...taskMatrixRows,
    ...resolutionStripRows,
    ...standalonePausedRows,
  ].map((row) => ({
    key: row.key,
    label: row.label,
    priceValue: row.price,
    priceUnit: row.unit || undefined,
    isFree: row.isFree,
    isPaused: row.isPaused,
  }))
  const preferTierStrip =
    tierCells.length > 0 &&
    (resolutionTiers !== null ||
      taskMatrixRows.some((row) => row.hasResolution) ||
      resolutionStripRows.length > 0)
  const modeCaption = t(getBillingModeLabelKey(model))
  const priceNotes: { key: string; text: string }[] = []
  let pricingContent: ReactNode = null

  if (resolutionTiers && resolutionTiers.length === 0) {
    pricingContent = (
      <div className='bg-background/75 dark:bg-background/30 px-3 py-2.5'>
        <span className='text-muted-foreground text-[11px]'>
          {t('Dynamic Pricing')}
        </span>
      </div>
    )
  } else if (dynamicSummary) {
    const cacheReadEntries = dynamicSummary.secondaryEntries.filter(
      (entry) => entry.field === 'cacheReadPrice' && entry.unit === 'token'
    )
    if (dynamicSummary.isSpecialExpression) {
      pricingContent = (
        <div className='bg-background/75 dark:bg-background/30 px-3 py-2.5'>
          <span className='text-muted-foreground text-[11px]'>
            {t('Dynamic Pricing')}
          </span>
        </div>
      )
    } else if (
      dynamicSummary.primaryEntries.length > 0 ||
      cacheReadEntries.length > 0
    ) {
      const displayEntries = [
        dynamicSummary.primaryEntries.slice(
          0,
          dynamicSummary.providerCount ? 2 : undefined
        ),
        cacheReadEntries,
      ].flat()
      const durationSpec = dynamicSummary.isTaskUsage
        ? card.duration.trim()
        : ''
      if (preferTierStrip) {
        pricingContent = (
          <ModelCardPriceStrip caption={modeCaption} cells={tierCells} />
        )
      } else {
        pricingContent = (
          <ModelCardPriceStrip
            caption={modeCaption}
            cells={displayEntries.map((entry) => {
              const unitLabelKey = getDynamicPriceUnitLabelKey(entry)
              const unitLabel = taskUsageUnitLabel(
                entry,
                i18n.language,
                unitLabelKey ? t(unitLabelKey) : tokenUnitLabel
              )
              const label =
                entry.labelKind === 'schema'
                  ? taskPriceLabel(
                      entry.description,
                      entry.shortLabel,
                      i18n.language
                    )
                  : t(entry.shortLabel)
              const priceValue = entry.formattedRange ?? entry.formatted
              return {
                key: entry.key,
                label,
                spec: durationSpec ? (
                  <span className='text-muted-foreground text-[10px] leading-none font-normal'>
                    {durationSpec}
                  </span>
                ) : undefined,
                priceValue,
                priceUnit: unitLabel,
                isFree: !entry.formattedRange && entry.value === 0,
              }
            })}
          />
        )
      }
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
      if (!preferTierStrip && cardExamplePrice) {
        priceNotes.push({
          key: 'example-price',
          text: `${cardExamplePrice.label} ≈ ${cardExamplePrice.formatted}`,
        })
      }
      if (
        !preferTierStrip &&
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
      pricingContent = (
        <div className='bg-background/75 dark:bg-background/30 px-3 py-2.5'>
          <span className='text-muted-foreground text-[11px] leading-4'>
            {dynamicSummary.hasUnconfiguredProviders
              ? t('Usage-based billing · price not configured')
              : t('Dynamic Pricing')}
          </span>
        </div>
      )
    }
  } else if (isUnconfiguredTaskUsage) {
    pricingContent = (
      <div className='bg-background/75 dark:bg-background/30 px-3 py-2.5'>
        <span className='text-muted-foreground text-[11px] leading-4'>
          {t('Usage-based billing · price not configured')}
        </span>
      </div>
    )
  } else if (isTokenBased) {
    if (preferTierStrip) {
      pricingContent = (
        <ModelCardPriceStrip caption={modeCaption} cells={tierCells} />
      )
    } else {
      const prices: { type: PriceType; label: string }[] = [
        { type: 'input', label: t('Input') },
        { type: 'output', label: t('Output') },
        ...(model.cache_ratio != null
          ? [{ type: 'cache' as const, label: t('Cached') }]
          : []),
      ]
      pricingContent = (
        <ModelCardPriceStrip
          caption={modeCaption}
          cells={prices.map((price) => {
            const formatted = formatPrice(
              model,
              price.type,
              tokenUnit,
              showRechargePrice,
              priceRate,
              usdExchangeRate,
              props.selectedGroup
            )
            const showCacheDiscount =
              price.type === 'cache' && cacheDiscountPct != null
            return {
              key: price.type,
              label: price.label,
              spec: showCacheDiscount ? (
                <span className='rounded bg-emerald-500/12 px-1 py-0.5 font-mono text-[10px] leading-none font-medium text-emerald-600 dark:text-emerald-400'>
                  -{cacheDiscountPct}%
                </span>
              ) : undefined,
              priceValue: formatted,
              priceUnit: tokenUnitLabel,
              isFree: isFreeFormattedPrice(formatted),
            }
          })}
        />
      )
    }
  } else if (preferTierStrip) {
    pricingContent = (
      <ModelCardPriceStrip caption={modeCaption} cells={tierCells} />
    )
  } else {
    const formatted = formatRequestPrice(
      model,
      showRechargePrice,
      priceRate,
      usdExchangeRate,
      props.selectedGroup
    )
    pricingContent = (
      <ModelCardPriceStrip
        caption={modeCaption}
        cells={[
          {
            key: 'fixed-request',
            label: t('Fixed price'),
            priceValue: formatted,
            priceUnit: t('request'),
            isFree: isFreeFormattedPrice(formatted),
          },
        ]}
      />
    )
  }

  const hasDynamicPricingFooter = Boolean(
    card.priceNoteLeft || card.priceNoteCenter || card.priceNoteRight
  )
  const canTryInPlayground =
    Boolean(props.onTryModel) &&
    (modality === MODALITIES.TEXT || modality === MODALITIES.IMAGE)

  let pricingSection = pricingContent
  let pricingFooter: ReactNode = hasDynamicPricingFooter ? (
    <div className='border-border/50 bg-muted/20 grid grid-cols-3 items-center gap-2 border-t px-2.5 py-1 text-[11px] leading-4 wrap-anywhere'>
      <span className='text-muted-foreground min-w-0'>
        {card.priceNoteLeft}
      </span>
      <span className='text-muted-foreground shrink-0 text-center'>
        {card.priceNoteCenter}
      </span>
      <span
        className={cn(
          'min-w-0 text-right',
          isFreeDynamicText(card.priceNoteRight)
            ? 'font-medium text-emerald-600 dark:text-emerald-400'
            : 'text-muted-foreground'
        )}
      >
        {card.priceNoteRight}
      </span>
    </div>
  ) : null
  if (
    !preferTierStrip &&
    !dynamicSummary?.isTaskUsage &&
    !dynamicSummary?.providerCount &&
    tierCells.length > 0
  ) {
    pricingSection = (
      <div aria-label={t('Resolution prices')} className='min-w-0'>
        <ModelCardPriceStrip caption={modeCaption} cells={tierCells} />
        <p className='border-border/50 text-muted-foreground border-t px-2.5 py-1 text-[11px] leading-4'>
          {t('Example: {{value}}', {
            value: `1 ${t(
              getTaskUsageQuantityUnitLabelKey(
                Object.entries(model.billing_usage_schema ?? {}).find(
                  ([field]) => field !== 'resolution'
                )?.[1].unit
              )
            )} = ${formatTaskUsageUnitPrice(1, dynamicPriceOptions)}`,
          })}
        </p>
      </div>
    )
    pricingFooter = null
  }

  return (
    <Card
      data-modality={modality}
      className='catalog-card group/card relative h-full min-w-0 gap-2.5 overflow-hidden rounded-lg py-3.5 ring-1 ring-inset'
      style={{
        borderColor: 'transparent',
        boxShadow: `0 0 12px -3px ${accent.glowColor}`,
        outline: `1px solid ${accent.outlineColor}`,
      }}
    >
      {card.cornerBadge && (
        <div
          className={cn(
            'absolute top-0 right-0 z-10 inline-flex max-w-[calc(100%-1rem)] items-center gap-1 rounded-bl-lg border-b border-l px-2.5 py-1 text-[10.5px] leading-none font-semibold tracking-tight backdrop-blur-xs',
            cornerBadgePresentation.className
          )}
          style={cornerBadgePresentation.style}
          title={card.cornerBadge}
        >
          <HugeiconsIcon
            icon={CheckmarkBadge02Icon}
            strokeWidth={2}
            aria-hidden='true'
            className={cn(
              'size-3 shrink-0',
              cornerBadgePresentation.iconClassName
            )}
          />
          <span className='min-w-0 truncate'>{card.cornerBadge}</span>
        </div>
      )}

      <CardHeader
        className={cn(
          'flex flex-col items-stretch gap-2',
          card.cornerBadge ? 'pt-2.5' : 'pt-0.5'
        )}
      >
        <div className='model-card-heading flex w-full min-w-0 flex-nowrap items-center justify-between gap-2'>
          <div className='flex min-w-0 flex-1 items-center gap-2'>
            {modelIcon && (
              <div
                className='border-border/70 bg-background/90 flex size-7 shrink-0 items-center justify-center rounded-md border shadow-2xs'
                title={vendorName}
              >
                {modelIcon}
              </div>
            )}
            <h3
              className='line-clamp-2 min-w-0 font-mono text-[15px] leading-snug font-semibold tracking-tight wrap-anywhere'
              title={props.model.model_name}
            >
              {props.model.model_name}
            </h3>
          </div>
          <div className='model-card-actions flex shrink-0 flex-nowrap items-center gap-0.5'>
            <CopyButton
              value={props.model.model_name}
              tooltip={t('Copy model name')}
              className='text-muted-foreground hover:text-foreground size-6.5'
              iconClassName='size-3.5'
            />
            <Button
              type='button'
              variant='ghost'
              size='icon'
              className='text-muted-foreground hover:text-foreground size-6.5'
              title={t('View model details')}
              aria-label={t('View model details')}
              onClick={() => props.onClick(props.model.model_name || '')}
            >
              <HugeiconsIcon
                icon={LinkSquare02Icon}
                strokeWidth={1.85}
                aria-hidden='true'
                className='size-3.5'
              />
            </Button>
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
          </div>
        </div>
      </CardHeader>

      <CardContent className='flex flex-1 flex-col gap-2.5'>
        {(props.featured || coloredBadges.length > 0) && (
          <div
            role='group'
            aria-label={t('Tags')}
            className='model-card-tags flex min-w-0 flex-wrap items-center gap-1.5 bg-transparent'
          >
            {props.featured && (
              <span className='inline-flex min-w-0 items-center gap-0.5 rounded-sm bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-medium wrap-anywhere text-amber-700 dark:text-amber-300'>
                <Sparkles className='size-2.5' />
                {t('Featured')}
              </span>
            )}
            <StatusBadgeList
              className='contents'
              empty={null}
              items={coloredBadges}
              max={coloredBadges.length}
              getKey={(item) => item.label}
              renderItem={(item) => (
                <ColoredTagBadge label={item.label} color={item.color} />
              )}
            />
          </div>
        )}

        {specPills.length > 0 && (
          <div
            role='group'
            aria-label={t('Model card specifications')}
            className='flex flex-wrap items-center gap-1.5'
          >
            {specPills.map((pill) => {
              const Icon = pill.icon
              return (
                <span
                  key={pill.key}
                  title={pill.title}
                  className={cn(
                    SPEC_PILL_CLASS,
                    pill.highlight && SPEC_PILL_HIGHLIGHT_CLASS,
                    pill.muted && SPEC_PILL_MUTED_CLASS
                  )}
                >
                  <Icon className='size-3 shrink-0 opacity-75' aria-hidden />
                  <span>{pill.text}</span>
                </span>
              )
            })}
          </div>
        )}

        {/* Structured Pricing Table Box */}
        <div
          role='group'
          aria-label={t('Pricing')}
          className='model-card-pricing border-border/75 bg-muted/15 @container/prices flex min-w-0 flex-col overflow-hidden rounded-md border'
        >
          {(variants.length > 1 || dynamicSummary?.providerCount) && (
            <div className='border-border/55 bg-muted/35 flex min-w-0 flex-wrap items-center justify-between gap-1.5 border-b px-3 py-1.5'>
              <div className='flex min-w-0 flex-wrap items-center gap-1'>
                {variants.length > 1 && (
                  <div
                    className='flex flex-wrap items-center gap-1'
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
                          onClick={() =>
                            setSelectedVariantKey(variant.plugin_key)
                          }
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
            </div>
          )}

          {pricingSection}
          {pricingFooter}
        </div>

        {(card.cardNotice || priceNotes.length > 0) && (
          <Tooltip>
            <TooltipTrigger
              render={
                <div
                  className={cn(
                    'border-border/70 bg-muted/25 text-muted-foreground flex cursor-help gap-2 rounded-sm border px-2.5 py-2 text-[11.5px] leading-4',
                    card.cardNotice && priceNotes.length > 0
                      ? 'items-start'
                      : 'items-center'
                  )}
                />
              }
            >
              <HugeiconsIcon
                icon={BulbIcon}
                strokeWidth={1.85}
                aria-hidden='true'
                className={cn(
                  'size-3.5 shrink-0 text-amber-500 dark:text-amber-400',
                  card.cardNotice && priceNotes.length > 0 && 'mt-0.5'
                )}
              />
              <div className='min-w-0 flex-1 space-y-0.5'>
                {card.cardNotice && (
                  <p className='truncate'>{card.cardNotice}</p>
                )}
                {priceNotes.length > 0 && (
                  <p className='truncate text-[11px] opacity-85'>
                    {priceNotes.map((note) => note.text).join(' · ')}
                  </p>
                )}
              </div>
            </TooltipTrigger>
            <TooltipContent className='max-w-sm flex-col items-start gap-1 text-left'>
              {card.cardNotice && (
                <p className='break-words whitespace-pre-wrap'>
                  {card.cardNotice}
                </p>
              )}
              {priceNotes.length > 0 && (
                <p className='break-words opacity-85'>
                  {priceNotes.map((note) => note.text).join(' · ')}
                </p>
              )}
            </TooltipContent>
          </Tooltip>
        )}

        {(groups.length > 0 || endpoints.length > 0) && (
          <div className='mt-auto flex min-w-0 flex-wrap items-center gap-1.5 pt-0.5'>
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

      <CardFooter className='border-border/60 text-muted-foreground mt-auto items-stretch rounded-none border-t bg-transparent px-4 pt-2.5 pb-3.5'>
        <ModelPerfBadge
          perf={props.perf}
          onDetailsClick={() => props.onClick(props.model.model_name || '')}
        />
      </CardFooter>
    </Card>
  )
})
