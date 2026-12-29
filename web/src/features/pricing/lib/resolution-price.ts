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
import type { ResolutionPrice } from '../types'

export function parseResolutionPriceEntries(
  raw: string | undefined
): ResolutionPrice[] {
  const entries = new Map<string, ResolutionPrice>()
  for (const part of (raw ?? '').split(/[,，;；\n]+/u)) {
    const match =
      /^\s*([^=＝]+?)\s*[=＝]\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*$/u.exec(part)
    if (!match) continue
    const resolution = match[1].trim()
    const price = Number(match[2])
    if (!resolution || !Number.isFinite(price) || price < 0) continue
    const key = resolution.toLowerCase()
    if (!entries.has(key)) entries.set(key, { resolution, price })
  }
  return [...entries.values()]
}

export function parseResolutionPrices(raw: string | undefined): string {
  return parseResolutionPriceEntries(raw)
    .map((entry) => `${entry.resolution}=${entry.price}`)
    .join(',')
}

/** Explicit per-tier card prices replace only matching expression prices. */
export function getResolutionPriceOverrides(
  editorPrice: string | undefined,
  value: ResolutionPrice[] | undefined
): Map<string, number> {
  const overrides = new Map<string, number>()
  for (const entry of parseResolutionPriceEntries(editorPrice)) {
    overrides.set(entry.resolution.toLowerCase(), entry.price)
  }
  if (overrides.size > 0) return overrides
  for (const entry of value ?? []) {
    if (!entry.resolution || !Number.isFinite(entry.price) || entry.price < 0) {
      continue
    }
    overrides.set(entry.resolution.toLowerCase(), entry.price)
  }
  return overrides
}

export type ResolutionPriceTier = {
  unitPrices: Record<string, number>
  conditions: readonly { field: string; value: string }[]
}

/**
 * Match a task tier with one priced usage field and a resolution condition
 * against the configured display overrides.
 */
export function getResolutionPriceOverride(
  tier: ResolutionPriceTier | null | undefined,
  overrides: Map<string, number> | undefined
): { field: string; price: number } | null {
  if (!tier || !overrides || overrides.size === 0) return null
  const priced = Object.entries(tier.unitPrices).filter(([, value]) =>
    Number.isFinite(value)
  )
  if (priced.length !== 1) return null
  const resolution = tier.conditions.find(
    (condition) => condition.field === 'resolution'
  )
  if (!resolution) return null
  const price = overrides.get(resolution.value.toLowerCase())
  if (price === undefined) return null
  return { field: priced[0][0], price }
}
