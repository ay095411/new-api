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
import type { BillingUsageSchema } from '../types'
import {
  parseTaskTiersFromExpr,
  splitBillingExprAndRequestRules,
  type ParsedTaskTier,
  type TaskTierCondition,
} from './billing-expr'
import { readConditionalTaskPricing } from './billing-expression/task-display'
import {
  getTaskEnumFields,
  taskMatrixRowLabel,
  tryParseTaskMatrixConfig,
} from './task-expr'

/**
 * Marketplace display helper: expand a recognized task matrix (flat/uniform
 * or a full enum partition) into one row per combination. Returns null when
 * the schema has no enum fields or the expression is not a recognized matrix,
 * so callers keep the raw parsed-tier display.
 */
export function getTaskMatrixDisplayTiers(
  expression: string | null | undefined,
  schema: BillingUsageSchema | null | undefined
): ParsedTaskTier[] | null {
  if (!schema) return null
  if (getTaskEnumFields(schema).length === 0) return null

  const matrix = tryParseTaskMatrixConfig(expression, schema)
  if (!matrix) return null

  return matrix.rows.map((row) => ({
    label: taskMatrixRowLabel(row.combination),
    conditions: Object.entries(row.combination)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([field, value]) => ({ field, value })),
    constant: row.constant,
    unitPrices: { ...row.unitPrices },
  }))
}

/** A usage price that is zero in every tier is left out while another usage
 * price is set, so a plugin field the model does not bill on is not listed as
 * free. A model priced at zero throughout keeps its zero prices.
 */
export function getTaskPricingDisplayTiers(
  expression: string | null | undefined,
  schema: BillingUsageSchema | null | undefined,
  configuredResolutions?: readonly string[]
): ParsedTaskTier[] {
  const tiers = filterConfiguredResolutionTiers(
    readTaskPricingTiers(expression, schema),
    expression,
    schema,
    configuredResolutions
  )
  const pricedFields = new Set(
    tiers.flatMap((tier) =>
      Object.keys(tier.unitPrices).filter((field) => tier.unitPrices[field] > 0)
    )
  )
  if (pricedFields.size === 0) return tiers
  return tiers.map((tier) => ({
    ...tier,
    unitPrices: Object.fromEntries(
      Object.entries(tier.unitPrices).filter(([field]) =>
        pricedFields.has(field)
      )
    ),
  }))
}

/**
 * When a model declares its supported resolutions in card specs, restrict
 * detail pricing rows to those resolutions so shared plugin schemas do not
 * advertise unsupported resolutions.
 */
function filterConfiguredResolutionTiers(
  tiers: ParsedTaskTier[],
  expression: string | null | undefined,
  schema: BillingUsageSchema | null | undefined,
  configuredResolutions: readonly string[] | undefined
): ParsedTaskTier[] {
  if (!schema?.resolution?.enum?.length || !configuredResolutions?.length) {
    return tiers
  }
  const selectedOrder = [
    ...new Set(
      configuredResolutions
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean)
    ),
  ]
  if (selectedOrder.length === 0) return tiers
  const selected = new Set(selectedOrder)

  const matrixTiers = getTaskMatrixDisplayTiers(expression, schema)
  const source =
    matrixTiers &&
    matrixTiers.some((tier) =>
      tier.conditions.some((cond) => cond.field === 'resolution')
    )
      ? matrixTiers
      : tiers
  const hasResolutionCondition = source.some((tier) =>
    tier.conditions.some((cond) => cond.field === 'resolution')
  )
  if (!hasResolutionCondition) return tiers

  const filtered = source.filter((tier) => {
    const resolutionCond = tier.conditions.find(
      (cond) => cond.field === 'resolution'
    )
    if (!resolutionCond) return false
    return selected.has(resolutionCond.value.toLowerCase())
  })
  if (filtered.length === 0) return tiers

  const orderIndex = new Map(
    selectedOrder.map((value, index) => [value, index])
  )
  return [...filtered].sort((left, right) => {
    const leftRes =
      left.conditions
        .find((cond) => cond.field === 'resolution')
        ?.value.toLowerCase() ?? ''
    const rightRes =
      right.conditions
        .find((cond) => cond.field === 'resolution')
        ?.value.toLowerCase() ?? ''
    return (
      (orderIndex.get(leftRes) ?? Number.MAX_SAFE_INTEGER) -
      (orderIndex.get(rightRes) ?? Number.MAX_SAFE_INTEGER)
    )
  })
}

/** Display explicit conditions for a fallback only when its complement is unique.
 * Unlike the editor matrix, unrelated schema fields do not expand the price table.
 */
function readTaskPricingTiers(
  expression: string | null | undefined,
  schema: BillingUsageSchema | null | undefined
): ParsedTaskTier[] {
  const tiers = parseTaskTiersFromExpr(expression || '', schema, true)
  if (tiers.length === 0 && expression && schema) {
    const { billingExpr } = splitBillingExprAndRequestRules(expression)
    return readConditionalTaskPricing(billingExpr, schema) ?? []
  }
  const fallback = tiers.at(-1)
  if (!schema || tiers.length < 2 || !fallback) return tiers
  const previous = tiers.slice(0, -1)
  const fields = [
    ...new Set(
      previous.flatMap((tier) =>
        tier.conditions.map((condition) => condition.field)
      )
    ),
  ].sort()
  let combinations: TaskTierCondition[][] = [[]]
  for (const field of fields) {
    const definition = schema[field]
    const values =
      definition?.type === 'boolean' ? ['false', 'true'] : definition?.enum
    // Avoid expanding large plugin schemas merely to name a fallback row.
    if (!values?.length || combinations.length * values.length > 256) {
      return tiers
    }
    combinations = combinations.flatMap((combination) =>
      values.map((value) => [...combination, { field, value }])
    )
  }
  const remaining = combinations.filter(
    (combination) =>
      !previous.some((tier) =>
        tier.conditions.every((condition) =>
          combination.some(
            (value) =>
              value.field === condition.field && value.value === condition.value
          )
        )
      )
  )
  if (remaining.length !== 1) return tiers
  return [...previous, { ...fallback, conditions: remaining[0] }]
}
