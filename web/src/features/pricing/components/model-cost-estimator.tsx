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
import { Calculator, Minus, Plus } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { parseModelCardTags } from '@/lib/model-card-tags'
import { cn } from '@/lib/utils'

import { splitBillingExprAndRequestRules } from '../lib/billing-expr'
import { evaluateBillingExpression } from '../lib/billing-expression/runtime'
import {
  formatTaskUsageUnitPrice,
  isTaskUsagePricingModel,
  isUnconfiguredTaskUsageModel,
} from '../lib/dynamic-price'
import { getDisplayGroupRatio, isTokenBasedModel } from '../lib/model-helpers'
import { withBasePricing } from '../lib/plugin-pricing'
import { calculateTokenPrice } from '../lib/price'
import {
  getResolutionPriceOverride,
  getResolutionPriceOverrides,
} from '../lib/resolution-price'
import { getTaskEnumFields, getTaskNumberFields } from '../lib/task-expr'
import { getTaskPricingDisplayTiers } from '../lib/task-matrix-display'
import {
  taskEnumLabel,
  taskPriceLabel,
  taskUsageUnitLabel,
} from '../lib/task-price-display'
import type { PricingModel, TokenUnit } from '../types'

export interface ModelCostEstimatorProps {
  model: PricingModel
  priceRate: number
  usdExchangeRate: number
  tokenUnit: TokenUnit
  showRechargePrice: boolean
  selectedGroup?: string
}

const INPUT_PRESETS = [
  { label: '1K', value: 1_000 },
  { label: '10K', value: 10_000 },
  { label: '50K', value: 50_000 },
  { label: '200K', value: 200_000 },
]

const OUTPUT_PRESETS = [
  { label: '500', value: 500 },
  { label: '2K', value: 2_000 },
  { label: '8K', value: 8_000 },
  { label: '32K', value: 32_000 },
]

const CACHE_HIT_PRESETS = [0, 50, 80]

function getDefaultTaskUsageValue(unit: string | undefined): number {
  if (unit === 'second') return 5
  if (unit === 'token') return 10_000
  return 1
}

function getNumericPresetsForUnit(unit: string | undefined): number[] {
  if (unit === 'second') return [5, 10, 15, 30]
  if (unit === 'token') return [10_000, 50_000, 100_000]
  return [1, 2, 4, 8]
}

const taskChoiceStyle =
  'rounded-full bg-background text-muted-foreground aria-pressed:border-blue-600 aria-pressed:bg-blue-600 aria-pressed:text-white aria-pressed:hover:bg-blue-700'

function parseOutputDuration(duration: string) {
  const range =
    /^(\d+)\s*(?:s|秒)?(?:\s*[-–—~～至]\s*(\d+)\s*(?:s|秒)?)?$/i.exec(
      duration.trim()
    )
  if (!range) return null
  const min = Number(range[1])
  const max = Number(range[2] ?? range[1])
  if (min < 1 || max < min || !Number.isSafeInteger(max)) return null
  return { min, max }
}

function OutputDuration(props: {
  min: number
  max: number
  value: number
  onChange: (value: number) => void
}) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const seconds = (value: number) =>
    t('{{value}}s', { value: formatNumber(value, locale) })
  const presets = [
    props.min,
    ...[5, 15, 20].filter((value) => value > props.min && value < props.max),
    props.max,
  ]
  return (
    <div className='grid gap-2 sm:col-span-2'>
      <div className='flex items-center justify-between gap-2 text-xs'>
        <span className='text-muted-foreground'>
          <span id={id}>{t('Output duration')}</span>
          {props.min !== props.max &&
            ` (${formatNumber(props.min, locale)}–${seconds(props.max)})`}
        </span>
        <span className='font-mono font-medium tabular-nums'>
          {seconds(props.value)}
        </span>
      </div>
      {props.min !== props.max && (
        <>
          <Slider
            thumbAlignment='center'
            aria-labelledby={id}
            min={props.min}
            max={props.max}
            step={1}
            value={[props.value]}
            onValueChange={(value) =>
              props.onChange(Array.isArray(value) ? value[0] : value)
            }
            className='**:data-[slot=slider-track]:bg-border **:data-[slot=slider-range]:bg-blue-600 **:data-[slot=slider-thumb]:border-blue-600 **:data-[slot=slider-thumb]:bg-blue-600'
          />
          <div className='flex flex-wrap gap-1.5'>
            {presets.map((preset) => (
              <Button
                key={preset}
                type='button'
                variant='outline'
                size='xs'
                className={taskChoiceStyle}
                aria-pressed={props.value === preset}
                onClick={() => props.onChange(preset)}
              >
                {seconds(preset)}
              </Button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export function ModelCostEstimator(props: ModelCostEstimatorProps) {
  return (
    <CostEstimator
      key={`${props.model.id}:${props.model.model_name}`}
      {...props}
    />
  )
}

function CostEstimator(props: ModelCostEstimatorProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const id = useId()
  const model = useMemo(() => withBasePricing(props.model), [props.model])
  const isTaskUsage = isTaskUsagePricingModel(model)
  const isUnconfiguredTask = isUnconfiguredTaskUsageModel(model)
  const isTokenModel = isTokenBasedModel(model)
  const isDynamicToken =
    !isTaskUsage &&
    model.billing_mode === 'tiered_expr' &&
    Boolean(model.billing_expr)

  const numberFields = useMemo(
    () => getTaskNumberFields(model.billing_usage_schema),
    [model.billing_usage_schema]
  )
  const card = useMemo(() => parseModelCardTags(model.tags ?? ''), [model.tags])
  const resolutionOverrides = useMemo(
    () =>
      getResolutionPriceOverrides(
        card.resolutionPrices,
        model.resolution_prices
      ),
    [card.resolutionPrices, model.resolution_prices]
  )
  const duration = useMemo(
    () => parseOutputDuration(card.duration),
    [card.duration]
  )
  const secondsFields = numberFields.filter(([, def]) => def.unit === 'second')
  const outputField =
    secondsFields.find(
      ([name]) => name === 'seconds' || name === 'output_seconds'
    )?.[0] ?? (secondsFields.length === 1 ? secondsFields[0][0] : undefined)
  const enumFields = useMemo(() => {
    const paused = new Set(
      card.pausedResolutions.map((item) => item.toLowerCase())
    )
    return getTaskEnumFields(model.billing_usage_schema).map(([field, def]) => {
      let values = def.enum ?? []
      if (field === 'resolution' && card.resolutions.length) {
        // Card labels can differ in case; pass only exact schema keys to u().
        const keys = new Map(
          values.map((value) => [value.toLowerCase(), value])
        )
        values = [
          ...new Set(card.resolutions.map((value) => value.toLowerCase())),
        ].flatMap((name) => keys.get(name) ?? [])
      }
      const choices = values.map((value) => ({
        value,
        disabled: field === 'resolution' && paused.has(value.toLowerCase()),
      }))
      return { field, def, choices }
    })
  }, [card, model.billing_usage_schema])
  const boolFields = useMemo(
    () =>
      Object.entries(model.billing_usage_schema ?? {})
        .filter(([, def]) => def.type === 'boolean')
        .sort(([a], [b]) => a.localeCompare(b)),
    [model.billing_usage_schema]
  )

  const [inputTokens, setInputTokens] = useState<number>(10_000)
  const [outputTokens, setOutputTokens] = useState<number>(2_000)
  const [cacheHitPct, setCacheHitPct] = useState<number>(0)
  const [quantity, setQuantity] = useState(1)

  const [taskUsageOverrides, setTaskUsageOverrides] = useState<
    Record<string, string | number | boolean>
  >({})

  const taskFacts = useMemo(() => {
    const facts: Record<string, string | number | boolean> = {}
    const exampleFacts = model.billing_usage_examples?.[0]?.facts ?? {}
    for (const [field, def] of numberFields) {
      const fromExample = exampleFacts[field]
      const fallback =
        typeof fromExample === 'number'
          ? fromExample
          : getDefaultTaskUsageValue(def.unit)
      const override = taskUsageOverrides[field]
      const value = typeof override === 'number' ? override : fallback
      facts[field] =
        field === outputField && duration
          ? Math.max(duration.min, Math.min(duration.max, Math.round(value)))
          : value
    }
    for (const { field, choices } of enumFields) {
      const available = choices.filter((choice) => !choice.disabled)
      const preferred = taskUsageOverrides[field] ?? exampleFacts[field]
      const selected =
        available.find((choice) => choice.value === preferred) ?? available[0]
      if (selected) facts[field] = selected.value
    }
    for (const [field] of boolFields) {
      facts[field] =
        typeof taskUsageOverrides[field] === 'boolean'
          ? taskUsageOverrides[field]
          : false
    }
    return facts
  }, [
    model.billing_usage_examples,
    duration,
    outputField,
    numberFields,
    enumFields,
    boolFields,
    taskUsageOverrides,
  ])

  const groupRatioMultiplier = useMemo(
    () => getDisplayGroupRatio(model, props.selectedGroup),
    [model, props.selectedGroup]
  )

  const hasCacheSupport = useMemo(() => {
    if (model.cache_ratio != null) return true
    if (isDynamicToken && model.billing_expr) {
      return /\bcr\b/.test(model.billing_expr)
    }
    return false
  }, [model.cache_ratio, isDynamicToken, model.billing_expr])

  const estimateResult = useMemo(() => {
    const options = {
      tokenUnit: props.tokenUnit,
      showRechargePrice: props.showRechargePrice,
      priceRate: props.priceRate,
      usdExchangeRate: props.usdExchangeRate,
      groupRatioMultiplier,
    }

    if (isUnconfiguredTask) return null

    if (isTaskUsage) {
      if (
        !model.billing_expr ||
        enumFields.some(({ field }) => !Object.hasOwn(taskFacts, field))
      ) {
        return null
      }
      const { billingExpr } = splitBillingExprAndRequestRules(
        model.billing_expr
      )
      const evalResult = evaluateBillingExpression(billingExpr, {
        usage: taskFacts,
        now: new Date(),
      })
      if (
        evalResult.status !== 'success' ||
        !Number.isFinite(evalResult.cost * quantity)
      ) {
        return null
      }
      let cost = evalResult.cost
      const resolutionValue = taskFacts.resolution
      if (
        typeof resolutionValue === 'string' &&
        resolutionOverrides.size > 0 &&
        model.billing_usage_schema
      ) {
        const tier = getTaskPricingDisplayTiers(
          billingExpr,
          model.billing_usage_schema
        ).find((candidate) =>
          candidate.conditions.some(
            (condition) =>
              condition.field === 'resolution' &&
              condition.value.toLowerCase() === resolutionValue.toLowerCase()
          )
        )
        const override = getResolutionPriceOverride(tier, resolutionOverrides)
        if (tier && override) {
          const quantityOfField = Number(taskFacts[override.field] ?? 0)
          const basePrice = Number(tier.unitPrices[override.field] ?? 0)
          if (Math.abs(evalResult.cost - basePrice * quantityOfField) < 1e-9) {
            cost = override.price * quantityOfField
          }
        }
      }
      return {
        formatted: formatTaskUsageUnitPrice(cost * quantity, options),
        perThousand: null,
        tierLabel: evalResult.matchedTier,
      }
    }

    if (!isTokenModel && !isDynamicToken) {
      return null
    }

    const clampedInput = Math.max(0, inputTokens)
    const clampedOutput = Math.max(0, outputTokens)
    const effectiveCachePct = hasCacheSupport
      ? Math.min(100, Math.max(0, cacheHitPct))
      : 0
    const cachedTokens = Math.round((clampedInput * effectiveCachePct) / 100)
    const uncachedTokens = Math.max(0, clampedInput - cachedTokens)

    if (isDynamicToken && model.billing_expr) {
      const { billingExpr } = splitBillingExprAndRequestRules(
        model.billing_expr
      )
      const evalResult = evaluateBillingExpression(billingExpr, {
        tokens: {
          p: uncachedTokens,
          cr: cachedTokens,
          c: clampedOutput,
          len: clampedInput,
        },
        now: new Date(),
      })
      if (evalResult.status !== 'success') return null
      const usdCost = evalResult.cost / 1_000_000
      return {
        formatted: formatTaskUsageUnitPrice(usdCost, options),
        perThousand: formatTaskUsageUnitPrice(usdCost * 1000, options),
        tierLabel: evalResult.matchedTier,
      }
    }

    const inputPerMillion = calculateTokenPrice(model, 'input', 1)
    const outputPerMillion = calculateTokenPrice(model, 'output', 1)
    const cachePerMillion = calculateTokenPrice(model, 'cache', 1)
    const effectiveCacheRate = Number.isFinite(cachePerMillion)
      ? cachePerMillion
      : inputPerMillion

    const usdCost =
      (uncachedTokens * inputPerMillion +
        cachedTokens * effectiveCacheRate +
        clampedOutput * outputPerMillion) /
      1_000_000

    if (!Number.isFinite(usdCost)) return null
    return {
      formatted: formatTaskUsageUnitPrice(usdCost, options),
      perThousand: formatTaskUsageUnitPrice(usdCost * 1000, options),
      tierLabel: undefined,
    }
  }, [
    props.tokenUnit,
    props.showRechargePrice,
    props.priceRate,
    props.usdExchangeRate,
    groupRatioMultiplier,
    isUnconfiguredTask,
    isTaskUsage,
    isTokenModel,
    isDynamicToken,
    model,
    taskFacts,
    enumFields,
    resolutionOverrides,
    quantity,
    inputTokens,
    outputTokens,
    hasCacheSupport,
    cacheHitPct,
  ])

  const shouldShowEstimator =
    !isUnconfiguredTask &&
    ((isTaskUsage &&
      numberFields.length + enumFields.length + boolFields.length > 0) ||
      isTokenModel ||
      isDynamicToken)

  if (!shouldShowEstimator) {
    return null
  }

  return (
    <section
      aria-label={t('Cost estimator')}
      className={
        isTaskUsage
          ? 'bg-muted/30 grid gap-3 rounded-2xl border p-4'
          : 'bg-card/60 space-y-4 rounded-xl border p-4 shadow-sm'
      }
    >
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex items-center gap-2'>
          <Calculator
            aria-hidden='true'
            className={cn(
              'size-4',
              isTaskUsage
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-muted-foreground'
            )}
          />
          <h2
            className={cn(
              'text-xs font-semibold',
              !isTaskUsage && 'text-muted-foreground tracking-wider uppercase'
            )}
          >
            {t('Cost estimator')}
          </h2>
        </div>
        {isTaskUsage && (
          <output
            aria-label={t('Estimated cost')}
            className='font-mono text-base font-bold text-blue-700 tabular-nums dark:text-blue-400'
          >
            {estimateResult?.formatted ?? t('Unavailable')}
          </output>
        )}
        {!isTaskUsage && estimateResult && (
          <div className='flex items-baseline gap-2'>
            <span className='text-muted-foreground text-xs'>
              {t('Estimated cost')}
            </span>
            <span className='text-foreground font-mono text-lg font-bold tabular-nums'>
              {estimateResult.formatted}
            </span>
            {estimateResult.perThousand && (
              <span className='text-muted-foreground font-mono text-xs tabular-nums'>
                ({estimateResult.perThousand} / 1K req)
              </span>
            )}
          </div>
        )}
      </div>

      {isTaskUsage ? (
        <div className='grid min-w-0 gap-3'>
          {enumFields.map(({ field, def, choices }) => (
            <fieldset key={field} className='min-w-0'>
              <legend
                className={
                  field === 'resolution'
                    ? 'sr-only'
                    : 'text-muted-foreground mb-1.5 text-xs'
                }
              >
                {field === 'resolution'
                  ? t('Resolution')
                  : taskPriceLabel(def.description, field, i18n.language)}
              </legend>
              <div className='flex flex-wrap gap-1.5'>
                {choices.map(({ value: opt, disabled }) => {
                  const selected = taskFacts[field] === opt
                  return (
                    <Button
                      key={opt}
                      type='button'
                      size='sm'
                      variant='outline'
                      disabled={disabled}
                      aria-pressed={selected}
                      onClick={() =>
                        setTaskUsageOverrides((prev) => ({
                          ...prev,
                          [field]: opt,
                        }))
                      }
                      className={cn(
                        taskChoiceStyle,
                        'h-auto min-h-7 max-w-full flex-wrap px-2.5 py-1 text-xs whitespace-normal',
                        disabled &&
                          'border-amber-300 bg-amber-50 text-amber-800 disabled:opacity-100 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200'
                      )}
                    >
                      <span className='wrap-anywhere'>
                        {taskEnumLabel(def, opt, i18n.language)}
                        {disabled && ` ${t('Paused')}`}
                      </span>
                    </Button>
                  )
                })}
              </div>
            </fieldset>
          ))}

          <div className='grid gap-3 sm:grid-cols-2'>
            {numberFields.map(([field, def]) => {
              const currentValue = Number(taskFacts[field] ?? 1)
              const unitText = taskUsageUnitLabel(def, i18n.language, '')
              if (field === outputField && duration) {
                return (
                  <OutputDuration
                    key={field}
                    {...duration}
                    value={currentValue}
                    onChange={(value) =>
                      setTaskUsageOverrides((prev) => ({
                        ...prev,
                        [field]: value,
                      }))
                    }
                  />
                )
              }
              return (
                <div key={field} className='space-y-1.5'>
                  <Label
                    htmlFor={`${id}-${field}`}
                    className='text-muted-foreground flex items-center justify-between text-xs'
                  >
                    <span>
                      {taskPriceLabel(def.description, field, i18n.language)}
                    </span>
                    {unitText && (
                      <span className='font-mono text-[11px] opacity-75'>
                        {unitText}
                      </span>
                    )}
                  </Label>
                  <Input
                    id={`${id}-${field}`}
                    type='number'
                    min={0}
                    step={1}
                    value={currentValue}
                    onChange={(e) => {
                      const next = Number(e.target.value)
                      setTaskUsageOverrides((prev) => ({
                        ...prev,
                        [field]: Number.isFinite(next) && next >= 0 ? next : 0,
                      }))
                    }}
                    className='h-8 font-mono text-xs tabular-nums'
                  />
                  <div className='flex flex-wrap gap-1'>
                    {getNumericPresetsForUnit(def.unit).map((preset) => (
                      <Button
                        key={preset}
                        type='button'
                        size='xs'
                        variant='outline'
                        aria-pressed={currentValue === preset}
                        onClick={() =>
                          setTaskUsageOverrides((prev) => ({
                            ...prev,
                            [field]: preset,
                          }))
                        }
                        className={taskChoiceStyle}
                      >
                        {formatNumber(preset, locale)}
                      </Button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>

          {boolFields.length > 0 && (
            <div className='flex flex-wrap gap-4'>
              {boolFields.map(([field, def]) => {
                const checked = Boolean(taskFacts[field])
                return (
                  <div key={field} className='flex items-center gap-2'>
                    <Switch
                      id={`${id}-bool-${field}`}
                      checked={checked}
                      onCheckedChange={(val) =>
                        setTaskUsageOverrides((prev) => ({
                          ...prev,
                          [field]: val,
                        }))
                      }
                    />
                    <Label htmlFor={`${id}-bool-${field}`} className='text-xs'>
                      {taskPriceLabel(def.description, field, i18n.language)}
                    </Label>
                  </div>
                )
              })}
            </div>
          )}
          <div className='flex flex-wrap items-center justify-between gap-2 border-t pt-2.5'>
            <span className='text-muted-foreground text-xs'>
              {t('Quantity')}
            </span>
            <ButtonGroup
              aria-label={t('Quantity')}
              className='bg-background items-center rounded-full border px-0.5'
            >
              <Button
                type='button'
                variant='ghost'
                size='icon-sm'
                disabled={quantity <= 1}
                aria-label={t('Decrease quantity')}
                onClick={() =>
                  setQuantity((previous) => Math.max(1, previous - 1))
                }
              >
                <Minus aria-hidden='true' />
              </Button>
              <span
                className='min-w-10 text-center text-xs font-medium tabular-nums'
                aria-live='polite'
              >
                {t('Tasks: {{value}}', {
                  value: formatNumber(quantity, locale),
                })}
              </span>
              <Button
                type='button'
                variant='ghost'
                size='icon-sm'
                disabled={quantity >= Number.MAX_SAFE_INTEGER}
                aria-label={t('Increase quantity')}
                onClick={() => setQuantity((previous) => previous + 1)}
              >
                <Plus aria-hidden='true' />
              </Button>
            </ButtonGroup>
          </div>
        </div>
      ) : (
        <div className='grid gap-3 sm:grid-cols-2'>
          <div className='space-y-1.5'>
            <Label
              htmlFor='estimator-input-tokens'
              className='text-muted-foreground text-xs'
            >
              {t('Input tokens')}
            </Label>
            <Input
              id='estimator-input-tokens'
              type='number'
              min={0}
              step={500}
              value={inputTokens}
              onChange={(e) => {
                const next = Number(e.target.value)
                setInputTokens(Number.isFinite(next) && next >= 0 ? next : 0)
              }}
              className='h-8 font-mono text-xs tabular-nums'
            />
            <div className='flex flex-wrap gap-1'>
              {INPUT_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type='button'
                  onClick={() => setInputTokens(preset.value)}
                  className={cn(
                    'rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors',
                    inputTokens === preset.value
                      ? 'border-primary/40 bg-primary/10 text-primary'
                      : 'border-border/70 text-muted-foreground hover:text-foreground'
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className='space-y-1.5'>
            <Label
              htmlFor='estimator-output-tokens'
              className='text-muted-foreground text-xs'
            >
              {t('Output tokens')}
            </Label>
            <Input
              id='estimator-output-tokens'
              type='number'
              min={0}
              step={250}
              value={outputTokens}
              onChange={(e) => {
                const next = Number(e.target.value)
                setOutputTokens(Number.isFinite(next) && next >= 0 ? next : 0)
              }}
              className='h-8 font-mono text-xs tabular-nums'
            />
            <div className='flex flex-wrap gap-1'>
              {OUTPUT_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type='button'
                  onClick={() => setOutputTokens(preset.value)}
                  className={cn(
                    'rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors',
                    outputTokens === preset.value
                      ? 'border-primary/40 bg-primary/10 text-primary'
                      : 'border-border/70 text-muted-foreground hover:text-foreground'
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {hasCacheSupport && (
            <div className='space-y-1.5 sm:col-span-2'>
              <div className='flex items-center justify-between'>
                <Label
                  htmlFor='estimator-cache-hit'
                  className='text-muted-foreground text-xs'
                >
                  {t('Cache hit ratio')}
                </Label>
                <span className='font-mono text-xs tabular-nums'>
                  {cacheHitPct}%
                </span>
              </div>
              <div className='flex flex-wrap items-center gap-1.5'>
                {CACHE_HIT_PRESETS.map((pct) => (
                  <button
                    key={pct}
                    type='button'
                    onClick={() => setCacheHitPct(pct)}
                    className={cn(
                      'rounded border px-2 py-0.5 font-mono text-[11px] transition-colors',
                      cacheHitPct === pct
                        ? 'border-primary/40 bg-primary/10 text-primary'
                        : 'border-border/70 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
