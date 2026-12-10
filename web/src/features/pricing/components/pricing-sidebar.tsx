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
  AudioLines,
  ChevronDown,
  Clapperboard,
  Image as ImageIcon,
  Layers,
  MessageSquareText,
  Network,
  RotateCcw,
} from 'lucide-react'
import { memo, useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { getLobeIcon } from '@/lib/lobe-icon'
import { cn } from '@/lib/utils'

import {
  FILTER_ALL,
  MODALITIES,
  getModalityLabels,
  type ModalityFilterOption,
} from '../constants'
import { getModelSquareModality } from '../lib/catalog-insights'
import { filterByModality } from '../lib/filters'
import type { PricingModel, PricingVendor } from '../types'

type FilterOption = {
  value: string
  label: string
  count?: number
  suffix?: string
  icon?: ReactNode
}

type FilterSectionProps = {
  title: string
  value: string
  options: FilterOption[]
  onChange: (value: string) => void
  /** Current selection, echoed next to the title so it stays visible when collapsed. */
  activeLabel?: string
  /** Cap the option area and scroll it, for sections with many vendors. */
  scrollable?: boolean
  defaultOpen?: boolean
  hint?: string
}

export interface PricingSidebarProps {
  modalityFilter?: ModalityFilterOption
  onModalityChange?: (value: ModalityFilterOption) => void
  quotaTypeFilter: string
  endpointTypeFilter: string
  vendorFilter: string
  groupFilter: string
  tagFilter: string
  onQuotaTypeChange: (value: string) => void
  onEndpointTypeChange: (value: string) => void
  onVendorChange: (value: string) => void
  onGroupChange: (value: string) => void
  onTagChange: (value: string) => void
  vendors: PricingVendor[]
  groups: string[]
  groupRatios?: Record<string, number>
  tags: string[]
  models: PricingModel[]
  hasActiveFilters: boolean
  onClearFilters: () => void
  className?: string
}

const MODALITY_ICONS: Record<
  ModalityFilterOption,
  React.ComponentType<{ className?: string }>
> = {
  [MODALITIES.ALL]: Layers,
  [MODALITIES.TEXT]: MessageSquareText,
  [MODALITIES.IMAGE]: ImageIcon,
  [MODALITIES.VIDEO]: Clapperboard,
  [MODALITIES.AUDIO]: AudioLines,
  [MODALITIES.EMBEDDING]: Network,
}

const MODALITY_ORDER: ModalityFilterOption[] = [
  MODALITIES.ALL,
  MODALITIES.TEXT,
  MODALITIES.IMAGE,
  MODALITIES.VIDEO,
  MODALITIES.AUDIO,
  MODALITIES.EMBEDDING,
]

function formatGroupRatio(ratio: number | undefined): string | undefined {
  if (ratio == null) return undefined
  const formatted = Number.isInteger(ratio)
    ? ratio.toString()
    : ratio.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
  return `x${formatted}`
}

function FilterChip(props: {
  option: FilterOption
  active: boolean
  onClick: () => void
}) {
  return (
    <Button
      type='button'
      variant={props.active ? 'secondary' : 'outline'}
      size='sm'
      onClick={props.onClick}
      aria-pressed={props.active}
      className={cn(
        'h-auto max-w-full gap-1.5 px-2 py-1 text-xs transition-colors',
        props.active && 'border-primary/40 bg-primary/10 text-primary',
        !props.active && props.option.count === 0 && 'opacity-50'
      )}
      title={props.option.label}
    >
      {props.option.icon && (
        <span className='shrink-0'>{props.option.icon}</span>
      )}
      <span className='truncate'>{props.option.label}</span>
      {(props.option.suffix || props.option.count != null) && (
        <span
          className={cn(
            'rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums',
            props.active
              ? 'bg-background/90 text-foreground'
              : 'bg-muted text-muted-foreground'
          )}
        >
          {props.option.suffix ?? props.option.count}
        </span>
      )}
    </Button>
  )
}

function ModalityRail(props: {
  value: ModalityFilterOption
  counts: Record<ModalityFilterOption, number>
  onChange: (value: ModalityFilterOption) => void
}) {
  const { t } = useTranslation()
  const labels = getModalityLabels(t)
  const visibleModalities = MODALITY_ORDER.filter(
    (item) =>
      item === MODALITIES.ALL ||
      item === props.value ||
      props.counts[item] > 0
  )

  return (
    <div className='border-border/70 border-b pb-3'>
      <div className='flex items-center justify-between py-2'>
        <span className='text-foreground text-xs font-semibold tracking-wider uppercase'>
          {t('Modality')}
        </span>
      </div>
      <div className='space-y-1'>
        {visibleModalities.map((modality) => {
          const Icon = MODALITY_ICONS[modality]
          const active = props.value === modality
          return (
            <button
              key={modality}
              type='button'
              onClick={() => props.onChange(modality)}
              aria-pressed={active}
              className={cn(
                'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-all',
                active
                  ? 'bg-primary/12 text-primary ring-primary/25 ring-1'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
              )}
            >
              <span className='flex min-w-0 items-center gap-2'>
                <Icon className='size-3.5 shrink-0' />
                <span className='truncate'>{labels[modality]}</span>
              </span>
              <span
                className={cn(
                  'rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums',
                  active
                    ? 'bg-background/80 text-primary'
                    : 'bg-muted/80 text-muted-foreground'
                )}
              >
                {props.counts[modality]}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function FilterSection(props: FilterSectionProps) {
  return (
    <Collapsible
      defaultOpen={props.defaultOpen ?? true}
      className='border-border/70 border-b pb-3 last:border-b-0'
    >
      <CollapsibleTrigger className='group flex w-full items-center justify-between gap-2 py-2.5 text-left'>
        <span className='flex min-w-0 items-center gap-1.5'>
          <span className='text-foreground shrink-0 text-xs font-semibold tracking-wider uppercase'>
            {props.title}
          </span>
          {props.activeLabel && (
            <span
              title={props.activeLabel}
              className='bg-primary/10 text-primary max-w-36 truncate rounded-full px-1.5 py-px text-[11px] leading-4 font-medium'
            >
              {props.activeLabel}
            </span>
          )}
        </span>
        <ChevronDown className='text-muted-foreground size-4 shrink-0 transition-transform group-data-[panel-open]:rotate-180' />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div
          className={cn(
            'flex flex-wrap gap-1.5',
            props.scrollable && 'hover-scrollbar max-h-52 overflow-y-auto pr-1'
          )}
        >
          {props.options.map((option) => (
            <FilterChip
              key={option.value}
              option={option}
              active={props.value === option.value}
              onClick={() => props.onChange(option.value)}
            />
          ))}
        </div>
        {props.hint && (
          <p className='text-muted-foreground/80 mt-2 text-[11px] leading-4'>
            {props.hint}
          </p>
        )}
      </CollapsibleContent>
    </Collapsible>
  )
}

export const PricingSidebar = memo(function PricingSidebar(
  props: PricingSidebarProps
) {
  const { t } = useTranslation()
  const modalityFilter = props.modalityFilter ?? MODALITIES.ALL

  const modalityCounts = useMemo(() => {
    const counts: Record<ModalityFilterOption, number> = {
      [MODALITIES.ALL]: props.models.length,
      [MODALITIES.TEXT]: 0,
      [MODALITIES.IMAGE]: 0,
      [MODALITIES.VIDEO]: 0,
      [MODALITIES.AUDIO]: 0,
      [MODALITIES.EMBEDDING]: 0,
    }
    for (const model of props.models) {
      counts[getModelSquareModality(model)]++
    }
    return counts
  }, [props.models])

  const scopedModels = useMemo(
    () => filterByModality(props.models, modalityFilter),
    [props.models, modalityFilter]
  )

  const vendorCounts = useMemo(() => {
    const vendors = new Map<string, number>()
    for (const model of scopedModels) {
      if (model.vendor_name) {
        vendors.set(
          model.vendor_name,
          (vendors.get(model.vendor_name) ?? 0) + 1
        )
      }
    }
    return vendors
  }, [scopedModels])

  const vendorOptions: FilterOption[] = [
    {
      value: FILTER_ALL,
      label: t('All Vendors'),
      count: scopedModels.length,
    },
    ...props.vendors
      .map((vendor) => ({
        value: vendor.name,
        label: vendor.name,
        count: vendorCounts.get(vendor.name) ?? 0,
        icon: vendor.icon ? getLobeIcon(vendor.icon, 14) : undefined,
      }))
      .filter(
        (vendor) => vendor.count > 0 || vendor.value === props.vendorFilter
      ),
  ]

  const groupOptions: FilterOption[] = [
    {
      value: FILTER_ALL,
      label: t('All Groups'),
    },
    ...props.groups.map((group) => ({
      value: group,
      label: group,
      suffix: formatGroupRatio(props.groupRatios?.[group]),
    })),
  ]

  const groupHint =
    props.groupFilter === FILTER_ALL && props.groups.length > 1
      ? t('{{count}} groups available · showing best price', {
          count: props.groups.length,
        })
      : undefined

  return (
    <aside
      className={cn(
        'bg-card/90 ring-foreground/10 rounded-xl p-3.5 shadow-xs ring-1 backdrop-blur-xs',
        props.className
      )}
    >
      <div className='mb-2 flex items-center justify-between gap-2'>
        <div>
          <h2 className='text-foreground text-sm font-bold'>{t('Filter')}</h2>
          <p className='text-muted-foreground mt-0.5 text-[11px]'>
            {t('Refine models by modality, vendor, and group.')}
          </p>
        </div>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          onClick={props.onClearFilters}
          disabled={!props.hasActiveFilters}
          className='h-7 gap-1.5 px-2 text-xs'
        >
          <RotateCcw className='size-3.5' />
          {t('Reset')}
        </Button>
      </div>

      <div className='space-y-1'>
        {props.onModalityChange && (
          <ModalityRail
            value={modalityFilter}
            counts={modalityCounts}
            onChange={props.onModalityChange}
          />
        )}
        <FilterSection
          title={t('All Vendors')}
          value={props.vendorFilter}
          options={vendorOptions}
          onChange={props.onVendorChange}
          activeLabel={
            props.vendorFilter === FILTER_ALL ? undefined : props.vendorFilter
          }
          scrollable={vendorOptions.length > 10}
        />
        <FilterSection
          title={t('Groups')}
          value={props.groupFilter}
          options={groupOptions}
          onChange={props.onGroupChange}
          activeLabel={
            props.groupFilter === FILTER_ALL ? undefined : props.groupFilter
          }
          hint={groupHint}
        />
      </div>
    </aside>
  )
})
