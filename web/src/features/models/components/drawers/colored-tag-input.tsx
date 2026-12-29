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
import { Check, Palette, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ColoredTagBadge } from '@/components/colored-tag-badge'
import { TagInput } from '@/components/tag-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  MODEL_TAG_COLOR_PRESETS,
  getModelTagPresentation,
  getModelTagSwatchHex,
  normalizeModelTagColor,
} from '@/lib/model-card-tags'
import { cn } from '@/lib/utils'

export interface ColoredTagInputProps {
  tags: string[]
  tagColors: string[]
  onChange: (tags: string[], tagColors: string[]) => void
  placeholder?: string
  disabled?: boolean
}

export function TagColorSwatchPopover(props: {
  tag: string
  color: string
  disabled?: boolean
  triggerClassName?: string
  iconClassName?: string
  onSelect: (color: string) => void
}) {
  const { t } = useTranslation()
  const normalized = normalizeModelTagColor(props.color)
  const swatchHex = getModelTagSwatchHex(normalized)
  const [hexDraft, setHexDraft] = useState(
    normalized.startsWith('#') ? normalized : (swatchHex ?? '#8b5cf6')
  )
  const [open, setOpen] = useState(false)

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) {
      setHexDraft(
        normalized.startsWith('#') ? normalized : (swatchHex ?? '#8b5cf6')
      )
    }
  }

  const applyHexDraft = (rawValue: string) => {
    setHexDraft(rawValue)
    const candidate = normalizeModelTagColor(rawValue)
    if (candidate.startsWith('#')) {
      props.onSelect(candidate)
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <button
            type='button'
            disabled={props.disabled}
            onClick={(e) => e.stopPropagation()}
            aria-label={t('Choose color for {{tag}}', { tag: props.tag })}
            title={t('Tag color')}
            className={cn(
              'focus-visible:ring-ring inline-flex size-4 shrink-0 items-center justify-center rounded-full border transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:outline-none',
              !swatchHex &&
                'border-border/80 bg-background/80 text-muted-foreground',
              props.triggerClassName
            )}
            style={
              swatchHex
                ? { backgroundColor: swatchHex, borderColor: swatchHex }
                : undefined
            }
          >
            {!swatchHex && (
              <Palette
                className={cn('size-2.5', props.iconClassName)}
                aria-hidden='true'
              />
            )}
          </button>
        }
      />
      <PopoverContent
        align='start'
        className='w-64 gap-3 p-3'
        onClick={(e) => e.stopPropagation()}
      >
        <PopoverHeader className='flex-row items-center justify-between gap-2'>
          <PopoverTitle className='text-xs font-semibold'>
            {t('Tag color')}
          </PopoverTitle>
          <ColoredTagBadge label={props.tag} color={normalized} />
        </PopoverHeader>

        <div className='flex flex-wrap items-center gap-1.5'>
          <button
            type='button'
            onClick={() => {
              props.onSelect('')
              setOpen(false)
            }}
            aria-label={t('Default color')}
            aria-pressed={!normalized}
            title={t('Default color')}
            className={cn(
              'border-border bg-muted/60 text-muted-foreground hover:border-foreground/40 inline-flex size-6 items-center justify-center rounded-full border transition-transform hover:scale-105',
              !normalized && 'ring-primary ring-2 ring-offset-1'
            )}
          >
            <RotateCcw className='size-3' aria-hidden='true' />
          </button>
          {MODEL_TAG_COLOR_PRESETS.map((preset) => {
            const active = normalized === preset.id
            return (
              <button
                key={preset.id}
                type='button'
                onClick={() => {
                  props.onSelect(preset.id)
                  setHexDraft(preset.swatch)
                  setOpen(false)
                }}
                aria-label={t(preset.labelKey)}
                aria-pressed={active}
                title={t(preset.labelKey)}
                className={cn(
                  'inline-flex size-6 items-center justify-center rounded-full border border-black/10 text-white transition-transform hover:scale-105',
                  active && 'ring-primary ring-2 ring-offset-1'
                )}
                style={{ backgroundColor: preset.swatch }}
              >
                {active && <Check className='size-3' aria-hidden='true' />}
              </button>
            )
          })}
        </div>

        <div className='border-border/60 flex items-center gap-2 border-t pt-2.5'>
          <input
            type='color'
            aria-label={t('Custom color picker')}
            value={
              /^#[0-9a-f]{6}$/i.test(hexDraft)
                ? hexDraft
                : (swatchHex ?? '#8b5cf6')
            }
            onChange={(e) => applyHexDraft(e.target.value)}
            className='border-border h-7 w-8 shrink-0 cursor-pointer rounded border bg-transparent p-0.5'
          />
          <Input
            value={hexDraft}
            onChange={(e) => applyHexDraft(e.target.value)}
            placeholder='#8b5cf6'
            aria-label={t('Custom hex color')}
            className='h-7 font-mono text-xs'
          />
          {normalized && (
            <Button
              type='button'
              variant='ghost'
              size='xs'
              onClick={() => props.onSelect('')}
            >
              {t('Reset')}
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function ColoredTagInput(props: ColoredTagInputProps) {
  const handleTagsChange = (nextTags: string[]) => {
    const existingColors = new Map<string, string>()
    for (let i = 0; i < props.tags.length; i++) {
      existingColors.set(props.tags[i], props.tagColors[i] ?? '')
    }
    const nextColors = nextTags.map((tag) => existingColors.get(tag) ?? '')
    props.onChange(nextTags, nextColors)
  }

  const handleColorSelect = (index: number, color: string) => {
    const nextColors = props.tags.map((_, i) =>
      i === index ? color : (props.tagColors[i] ?? '')
    )
    props.onChange(props.tags, nextColors)
  }

  return (
    <TagInput
      value={props.tags}
      onChange={handleTagsChange}
      placeholder={props.placeholder}
      disabled={props.disabled}
      getTagBadgeProps={(tag, index) => {
        const color = props.tagColors[index] ?? ''
        const presentation = getModelTagPresentation(color)
        return {
          className: cn('border', presentation.className),
          style: presentation.style,
          prefix: (
            <TagColorSwatchPopover
              tag={tag}
              color={color}
              disabled={props.disabled}
              onSelect={(nextColor) => handleColorSelect(index, nextColor)}
            />
          ),
        }
      }}
    />
  )
}
