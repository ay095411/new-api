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
import { Calculator } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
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
import { getTaskEnumFields, getTaskNumberFields } from '../lib/task-expr'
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

export function ModelCostEstimator(props: ModelCostEstimatorProps) {
  const { t, i18n } = useTranslation()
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
  const enumFields = useMemo(
    () => getTaskEnumFields(model.billing_usage_schema),
    [model.billing_usage_schema]
  )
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
      facts[field] =
        typeof taskUsageOverrides[field] === 'number'
          ? taskUsageOverrides[field]
          : fallback
    }
    for (const [field, def] of enumFields) {
      const fromExample = exampleFacts[field]
      const fallback =
        typeof fromExample === 'string'
          ? fromExample
          : (def.enum?.[0] ?? '')
      facts[field] =
        typeof taskUsageOverrides[field] === 'string'
          ? taskUsageOverrides[field]
          : fallback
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

    if (isTaskUsage && model.billing_expr) {
      const { billingExpr } = splitBillingExprAndRequestRules(model.billing_expr)
      const evalResult = evaluateBillingExpression(billingExpr, {
        usage: taskFacts,
        now: new Date(),
      })
      if (evalResult.status !== 'success') return null
      return {
        formatted: formatTaskUsageUnitPrice(evalResult.cost, options),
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
      const { billingExpr } = splitBillingExprAndRequestRules(model.billing_expr)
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
      className='bg-card/60 space-y-4 rounded-xl border p-4 shadow-sm'
    >
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex items-center gap-2'>
          <Calculator className='text-muted-foreground size-4' />
          <h2 className='text-muted-foreground text-xs font-semibold tracking-wider uppercase'>
            {t('Cost estimator')}
          </h2>
        </div>
        {estimateResult && (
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
        <div className='space-y-3'>
          {enumFields.map(([field, def]) => (
            <div key={field} className='space-y-1.5'>
              <Label className='text-muted-foreground text-xs'>
                {taskPriceLabel(def.description, field, i18n.language)}
              </Label>
              <div className='flex flex-wrap gap-1.5'>
                {(def.enum ?? []).map((opt) => {
                  const selected = taskFacts[field] === opt
                  return (
                    <Button
                      key={opt}
                      type='button'
                      size='sm'
                      variant={selected ? 'secondary' : 'outline'}
                      aria-pressed={selected}
                      onClick={() =>
                        setTaskUsageOverrides((prev) => ({
                          ...prev,
                          [field]: opt,
                        }))
                      }
                      className={cn(
                        'h-7 px-2.5 text-xs',
                        selected &&
                          'border-primary/40 bg-primary/10 text-primary'
                      )}
                    >
                      {taskEnumLabel(def, opt, i18n.language)}
                    </Button>
                  )
                })}
              </div>
            </div>
          ))}

          <div className='grid gap-3 sm:grid-cols-2'>
            {numberFields.map(([field, def]) => {
              const currentValue = Number(taskFacts[field] ?? 1)
              const unitText = taskUsageUnitLabel(def, i18n.language, '')
              return (
                <div key={field} className='space-y-1.5'>
                  <Label
                    htmlFor={`estimator-${field}`}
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
                    id={`estimator-${field}`}
                    type='number'
                    min={0}
                    step={def.unit === 'second' ? 1 : 1}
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
                      <button
                        key={preset}
                        type='button'
                        onClick={() =>
                          setTaskUsageOverrides((prev) => ({
                            ...prev,
                            [field]: preset,
                          }))
                        }
                        className={cn(
                          'rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors',
                          currentValue === preset
                            ? 'border-primary/40 bg-primary/10 text-primary'
                            : 'border-border/70 text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {preset.toLocaleString()}
                      </button>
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
                      id={`estimator-bool-${field}`}
                      checked={checked}
                      onCheckedChange={(val) =>
                        setTaskUsageOverrides((prev) => ({
                          ...prev,
                          [field]: val,
                        }))
                      }
                    />
                    <Label
                      htmlFor={`estimator-bool-${field}`}
                      className='text-xs'
                    >
                      {taskPriceLabel(def.description, field, i18n.language)}
                    </Label>
                  </div>
                )
              })}
            </div>
          )}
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
