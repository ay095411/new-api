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

export const MODEL_TAG_COLOR_PRESETS = [
  { id: 'purple', code: 'p', swatch: '#8b5cf6', labelKey: 'Purple' },
  { id: 'green', code: 'g', swatch: '#10b981', labelKey: 'Green' },
  { id: 'blue', code: 'b', swatch: '#3b82f6', labelKey: 'Blue' },
  { id: 'cyan', code: 'c', swatch: '#06b6d4', labelKey: 'Cyan' },
  { id: 'amber', code: 'a', swatch: '#f59e0b', labelKey: 'Amber' },
  { id: 'red', code: 'r', swatch: '#ef4444', labelKey: 'Red' },
  { id: 'pink', code: 'k', swatch: '#ec4899', labelKey: 'Pink' },
  { id: 'slate', code: 's', swatch: '#64748b', labelKey: 'Slate' },
] as const

export type ModelTagPresetColor = (typeof MODEL_TAG_COLOR_PRESETS)[number]['id']

const PRESET_COLOR_SET = new Set<string>(
  MODEL_TAG_COLOR_PRESETS.map((preset) => preset.id)
)

const CODE_TO_PRESET: Record<string, ModelTagPresetColor> = Object.fromEntries(
  MODEL_TAG_COLOR_PRESETS.map((preset) => [preset.code, preset.id])
) as Record<string, ModelTagPresetColor>

const PRESET_TO_CODE: Record<ModelTagPresetColor, string> = Object.fromEntries(
  MODEL_TAG_COLOR_PRESETS.map((preset) => [preset.id, preset.code])
) as Record<ModelTagPresetColor, string>

const PRESET_BADGE_CLASSES: Record<ModelTagPresetColor, string> = {
  purple:
    'border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-500/35 dark:bg-purple-500/15 dark:text-purple-300',
  green:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300',
  blue: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300',
  cyan: 'border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/35 dark:bg-cyan-500/15 dark:text-cyan-300',
  amber:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300',
  red: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300',
  pink: 'border-pink-200 bg-pink-50 text-pink-700 dark:border-pink-500/35 dark:bg-pink-500/15 dark:text-pink-300',
  slate:
    'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-600/50 dark:bg-slate-800/60 dark:text-slate-300',
}

const DEFAULT_BADGE_CLASS =
  'border-border/80 bg-muted/45 text-foreground/85 dark:bg-muted/35'

export type ColoredModelTag = {
  label: string
  color: string
}

export type ModelCardTags = {
  tags: string[]
  tagColors: string[]
  duration: string
  images: string
  audios: string
  videos: string
  resolutions: string[]
  badges: string[]
  badgeColors: string[]
  cornerBadge: string
  cornerBadgeColor: string
  pausedResolutions: string[]
  resolutionPrices: string
  priceNoteLeft: string
  priceNoteCenter: string
  priceNoteRight: string
  cardNotice: string
}

export type ModelCardTagsInput = {
  tags: string[]
  tagColors?: string[]
  duration: string
  images: string
  audios: string
  videos: string
  resolutions: string[]
  badges: string[]
  badgeColors?: string[]
  cornerBadge?: string
  cornerBadgeColor?: string
  pausedResolutions?: string[]
  /** Card display overrides, not billing configuration. */
  resolutionPrices?: string
  priceNoteLeft?: string
  priceNoteCenter?: string
  priceNoteRight?: string
  cardNotice?: string
}

// One versioned comma-separated tag, with six base ~ fields plus optional
// dynamic card fields and + between list items. Keep Unicode readable to
// conserve the model's varchar(255) budget.
const PREFIX = '@mc1:'
const BASE_FIELD_COUNT = 6
const MAX_FIELD_COUNT = 16

export function normalizeModelTagColor(color = ''): string {
  const trimmed = color.trim().toLowerCase()
  if (!trimmed || trimmed === 'default') return ''
  if (trimmed in CODE_TO_PRESET) return CODE_TO_PRESET[trimmed]
  if (PRESET_COLOR_SET.has(trimmed)) return trimmed
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed
    return `#${r}${r}${g}${g}${b}${b}`
  }
  return ''
}

export function getModelTagSwatchHex(color = ''): string | undefined {
  const normalized = normalizeModelTagColor(color)
  if (!normalized) return undefined
  if (normalized.startsWith('#')) return normalized
  return MODEL_TAG_COLOR_PRESETS.find((p) => p.id === normalized)?.swatch
}

export function getModelTagPresentation(color = ''): {
  className: string
  style?: {
    borderColor: string
    backgroundColor: string
    color: string
  }
} {
  const normalized = normalizeModelTagColor(color)
  if (!normalized) {
    return { className: DEFAULT_BADGE_CLASS }
  }
  if (normalized in PRESET_BADGE_CLASSES) {
    return {
      className: PRESET_BADGE_CLASSES[normalized as ModelTagPresetColor],
    }
  }
  const r = Number.parseInt(normalized.slice(1, 3), 16)
  const g = Number.parseInt(normalized.slice(3, 5), 16)
  const b = Number.parseInt(normalized.slice(5, 7), 16)
  return {
    className: '',
    style: {
      borderColor: `rgba(${r}, ${g}, ${b}, 0.38)`,
      backgroundColor: `rgba(${r}, ${g}, ${b}, 0.12)`,
      color: normalized,
    },
  }
}

const DEFAULT_CORNER_BADGE_CLASS =
  'border-blue-200/80 bg-linear-to-r from-blue-50/95 via-sky-50/90 to-blue-100/80 text-blue-700 dark:border-blue-400/25 dark:from-blue-500/20 dark:via-sky-500/15 dark:to-blue-500/25 dark:text-blue-200'

export function getCornerBadgePresentation(color = ''): {
  className: string
  iconClassName: string
  style?: {
    borderColor: string
    backgroundColor: string
    color: string
  }
} {
  const normalized = normalizeModelTagColor(color)
  if (!normalized) {
    return {
      className: DEFAULT_CORNER_BADGE_CLASS,
      iconClassName: 'text-blue-600 dark:text-blue-300',
    }
  }
  const tagPresentation = getModelTagPresentation(normalized)
  return {
    className: tagPresentation.className,
    iconClassName: 'opacity-90',
    style: tagPresentation.style,
  }
}

function encodeValue(value = ''): string {
  return value
    .trim()
    .replaceAll(/[%+,;|~\s]/gu, (c) =>
      c === '~' ? '%7E' : encodeURIComponent(c)
    )
}

function encodeList(values: string[] = []): string {
  return [...new Set(values.map(encodeValue).filter(Boolean))].join('+')
}

function encodeColorToken(color: string): string {
  const normalized = normalizeModelTagColor(color)
  if (!normalized) return ''
  if (normalized in PRESET_TO_CODE) {
    return PRESET_TO_CODE[normalized as ModelTagPresetColor]
  }
  return encodeValue(normalized)
}

function encodePositionalColors(colors: string[] = []): string {
  const encoded = colors.map(encodeColorToken)
  while (encoded.length > 0 && !encoded.at(-1)) {
    encoded.pop()
  }
  if (encoded.length === 0) return ''
  return encoded.join('+')
}

function decodePositionalColors(raw = ''): string[] {
  if (!raw) return []
  return raw
    .split('+')
    .map((item) => normalizeModelTagColor(decodeURIComponent(item)))
}

type ParsedSpecs = Omit<ModelCardTags, 'tags' | 'tagColors'> & {
  tagColors: string[]
}

function readSpecs(tag: string): ParsedSpecs | null {
  if (!tag.startsWith(PREFIX)) return null
  const fields = tag.slice(PREFIX.length).split('~')
  if (
    fields.length < BASE_FIELD_COUNT ||
    fields.length > MAX_FIELD_COUNT ||
    !fields.some(Boolean) ||
    /[;|\s]/u.test(tag)
  ) {
    return null
  }
  try {
    return {
      duration: decodeURIComponent(fields[0]),
      images: decodeURIComponent(fields[1]),
      audios: decodeURIComponent(fields[2]),
      videos: decodeURIComponent(fields[3]),
      resolutions: fields[4].split('+').filter(Boolean).map(decodeURIComponent),
      badges: fields[5].split('+').filter(Boolean).map(decodeURIComponent),
      tagColors: decodePositionalColors(fields[6]),
      badgeColors: decodePositionalColors(fields[7]),
      cornerBadge: decodeURIComponent(fields[8] ?? ''),
      pausedResolutions: (fields[9] ?? '')
        .split('+')
        .filter(Boolean)
        .map(decodeURIComponent),
      priceNoteLeft: decodeURIComponent(fields[10] ?? ''),
      priceNoteCenter: decodeURIComponent(fields[11] ?? ''),
      priceNoteRight: decodeURIComponent(fields[12] ?? ''),
      cardNotice: decodeURIComponent(fields[13] ?? ''),
      resolutionPrices: decodeURIComponent(fields[14] ?? ''),
      cornerBadgeColor: normalizeModelTagColor(
        decodeURIComponent(fields[15] ?? '')
      ),
    }
  } catch {
    // An invalid escape is a legacy tag, never a reason to drop metadata.
    return null
  }
}

function splitCardTags(raw: string) {
  const regular: string[] = []
  let specs: ParsedSpecs | null = null
  for (const part of raw.split(',')) {
    const tag = part.trim()
    const value = readSpecs(tag)
    if (value) specs = value
    else if (/^@@+mc1:/u.test(tag) && readSpecs(tag.replaceAll(/^@+/gu, '@'))) {
      regular.push(part.replace('@', ''))
    } else regular.push(part)
  }
  return { regular, specs }
}

export function stripModelCardTags(raw = ''): string {
  if (!raw.includes(PREFIX)) return raw
  return splitCardTags(raw).regular.join(',')
}

export function parseModelCardTags(raw = ''): ModelCardTags {
  const { regular, specs } = splitCardTags(raw)
  const tags = regular.map((tag) => tag.trim()).filter(Boolean)
  const badges = specs?.badges ?? []
  return {
    tags,
    tagColors: tags.map((_, index) =>
      normalizeModelTagColor(specs?.tagColors[index])
    ),
    duration: specs?.duration ?? '',
    images: specs?.images ?? '',
    audios: specs?.audios ?? '',
    videos: specs?.videos ?? '',
    resolutions: specs?.resolutions ?? [],
    badges,
    badgeColors: badges.map((_, index) =>
      normalizeModelTagColor(specs?.badgeColors[index])
    ),
    cornerBadge: specs?.cornerBadge ?? '',
    cornerBadgeColor: specs?.cornerBadgeColor ?? '',
    pausedResolutions: specs?.pausedResolutions ?? [],
    priceNoteLeft: specs?.priceNoteLeft ?? '',
    priceNoteCenter: specs?.priceNoteCenter ?? '',
    priceNoteRight: specs?.priceNoteRight ?? '',
    cardNotice: specs?.cardNotice ?? '',
    resolutionPrices: specs?.resolutionPrices ?? '',
  }
}

export function getModelCardBadges(raw = ''): ColoredModelTag[] {
  const parsed = parseModelCardTags(raw)
  const result: ColoredModelTag[] = []
  const seen = new Set<string>()
  const pushItem = (label: string, color: string) => {
    const trimmed = label.trim()
    if (!trimmed) return
    const key = trimmed.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    result.push({ label: trimmed, color: normalizeModelTagColor(color) })
  }

  for (let i = 0; i < parsed.tags.length; i++) {
    const tagColor = parsed.tagColors[i] ?? ''
    for (const token of parsed.tags[i].split(/[;|]+/)) {
      pushItem(token, tagColor)
    }
  }
  for (let i = 0; i < parsed.badges.length; i++) {
    pushItem(parsed.badges[i], parsed.badgeColors[i] ?? '')
  }
  return result
}

export function formatModelCardTags(values: ModelCardTagsInput): string {
  const seenTags = new Set<string>()
  const tags: string[] = []
  const tagColors: string[] = []

  for (let i = 0; i < values.tags.length; i++) {
    const color = normalizeModelTagColor(values.tagColors?.[i])
    for (const part of values.tags[i].split(',')) {
      const trimmed = part.trim()
      if (!trimmed || seenTags.has(trimmed)) continue
      seenTags.add(trimmed)
      tags.push(
        readSpecs(trimmed.replaceAll(/^@+/gu, '@')) ? `@${trimmed}` : trimmed
      )
      tagColors.push(color)
    }
  }

  const seenBadges = new Set<string>()
  const badges: string[] = []
  const badgeColors: string[] = []
  for (let i = 0; i < values.badges.length; i++) {
    const trimmed = values.badges[i].trim()
    if (!trimmed || seenBadges.has(trimmed)) continue
    seenBadges.add(trimmed)
    badges.push(trimmed)
    badgeColors.push(normalizeModelTagColor(values.badgeColors?.[i]))
  }

  const fields = [
    encodeValue(values.duration),
    encodeValue(values.images),
    encodeValue(values.audios),
    encodeValue(values.videos),
    encodeList(values.resolutions),
    encodeList(badges),
    encodePositionalColors(tagColors),
    encodePositionalColors(badgeColors),
    encodeValue(values.cornerBadge),
    encodeList(values.pausedResolutions),
    encodeValue(values.priceNoteLeft),
    encodeValue(values.priceNoteCenter),
    encodeValue(values.priceNoteRight),
    encodeValue(values.cardNotice),
    encodeValue(values.resolutionPrices),
    values.cornerBadge?.trim()
      ? encodeColorToken(values.cornerBadgeColor ?? '')
      : '',
  ]

  while (fields.length > BASE_FIELD_COUNT && !fields.at(-1)) {
    fields.pop()
  }

  if (fields.some(Boolean)) {
    tags.push(PREFIX + fields.join('~'))
  }
  const raw = tags.join(',')
  if ([...raw].length > 255) {
    throw new RangeError('Model tags exceed varchar(255)')
  }
  return raw
}
