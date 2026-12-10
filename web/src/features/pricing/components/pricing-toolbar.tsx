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
import { ArrowUpDown, Check, Filter, Sparkles, X } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTableViewModeToggle } from '@/components/data-table'
import {
  sideDrawerContentClassName,
  sideDrawerFormClassName,
  sideDrawerHeaderClassName,
} from '@/components/drawer-layout'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'

import {
  ENDPOINT_TYPES,
  FILTER_ALL,
  MODALITIES,
  MODEL_ORDER_SORTS,
  QUOTA_TYPES,
  getEndpointTypeLabels,
  getModalityLabels,
  getQuotaTypeLabels,
  getSortLabels,
  type ModalityFilterOption,
  type SortOption,
  type ViewMode,
} from '../constants'
import { filterByModality, parseTags } from '../lib/filters'
import type { PricingModel, PricingVendor, TokenUnit } from '../types'
import { PricingSidebar } from './pricing-sidebar'

export interface PricingToolbarProps {
  filteredCount: number
  totalCount?: number
  sortBy: string
  onSortChange: (value: string) => void
  tokenUnit: TokenUnit
  onTokenUnitChange: (value: TokenUnit) => void
  showRechargePrice: boolean
  onRechargePriceChange: (value: boolean) => void
  viewMode: ViewMode
  onViewModeChange: (value: ViewMode) => void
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
  activeFilterCount: number
  onClearFilters: () => void
}

const MAX_QUICK_TAGS = 10

export function PricingToolbar(props: PricingToolbarProps) {
  const { t } = useTranslation()
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const sortLabels = getSortLabels(t)
  const modalityLabels = getModalityLabels(t)
  const modalityFilter = props.modalityFilter ?? MODALITIES.ALL

  const sortEntries = Object.entries(sortLabels)
  const sortGroups = [
    {
      id: 'order',
      entries: sortEntries.filter(([value]) => MODEL_ORDER_SORTS.has(value)),
    },
    {
      id: 'other',
      entries: sortEntries.filter(([value]) => !MODEL_ORDER_SORTS.has(value)),
    },
  ]

  const quickTags = useMemo(() => {
    const scoped = filterByModality(props.models, modalityFilter)
    const freq = new Map<string, { label: string; count: number }>()
    for (const model of scoped) {
      for (const raw of parseTags(model.tags)) {
        const key = raw.toLowerCase()
        const existing = freq.get(key)
        if (existing) {
          existing.count++
        } else {
          freq.set(key, { label: raw, count: 1 })
        }
      }
    }
    return [...freq.entries()]
      .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
      .slice(0, MAX_QUICK_TAGS)
      .map(([key, item]) => ({
        value: key,
        label: item.label,
        count: item.count,
      }))
  }, [props.models, modalityFilter])

  // Each applied filter becomes a chip, so the current scope stays visible and
  // any single condition can be dropped without reopening the filter panel.
  const activeChips: {
    key: string
    label: string
    value: string
    clear: () => void
  }[] = []
  if (modalityFilter !== MODALITIES.ALL && props.onModalityChange) {
    activeChips.push({
      key: 'modality',
      label: t('Modality'),
      value: modalityLabels[modalityFilter],
      clear: () => props.onModalityChange?.(MODALITIES.ALL),
    })
  }
  if (props.groupFilter !== FILTER_ALL) {
    activeChips.push({
      key: 'group',
      label: t('Groups'),
      value: props.groupFilter,
      clear: () => props.onGroupChange(FILTER_ALL),
    })
  }
  if (props.vendorFilter !== FILTER_ALL) {
    activeChips.push({
      key: 'vendor',
      label: t('Vendor'),
      value: props.vendorFilter,
      clear: () => props.onVendorChange(FILTER_ALL),
    })
  }
  if (props.tagFilter !== FILTER_ALL) {
    activeChips.push({
      key: 'tag',
      label: t('Tag'),
      value: props.tagFilter,
      clear: () => props.onTagChange(FILTER_ALL),
    })
  }
  if (props.quotaTypeFilter !== QUOTA_TYPES.ALL) {
    activeChips.push({
      key: 'quota',
      label: t('Pricing Type'),
      value: (getQuotaTypeLabels(t) as Record<string, string>)[
        props.quotaTypeFilter
      ],
      clear: () => props.onQuotaTypeChange(QUOTA_TYPES.ALL),
    })
  }
  if (props.endpointTypeFilter !== ENDPOINT_TYPES.ALL) {
    activeChips.push({
      key: 'endpoint',
      label: t('Endpoint Type'),
      value: (getEndpointTypeLabels(t) as Record<string, string>)[
        props.endpointTypeFilter
      ],
      clear: () => props.onEndpointTypeChange(ENDPOINT_TYPES.ALL),
    })
  }

  return (
    <div className='bg-card/90 ring-foreground/10 rounded-xl p-3 shadow-xs ring-1 backdrop-blur-xs'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='flex items-center gap-2'>
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() => setMobileFiltersOpen(true)}
            className='gap-1.5 xl:hidden'
          >
            <Filter className='size-4' />
            {t('Filter')}
            {props.activeFilterCount > 0 && (
              <Badge className='ml-0.5 size-5 justify-center p-0 text-[10px]'>
                {props.activeFilterCount}
              </Badge>
            )}
          </Button>

          <div className='text-muted-foreground flex items-baseline gap-1 text-sm'>
            <span className='text-foreground font-mono font-semibold tabular-nums'>
              {props.filteredCount.toLocaleString()}
            </span>
            <span>{props.filteredCount === 1 ? t('model') : t('models')}</span>
            {props.totalCount != null &&
              props.filteredCount !== props.totalCount && (
                <span className='text-muted-foreground/60 font-mono text-xs tabular-nums'>
                  / {props.totalCount.toLocaleString()}
                </span>
              )}
          </div>
        </div>

        <div className='flex min-w-0 flex-wrap items-center gap-2'>
          <ToggleGroup
            value={[props.showRechargePrice ? 'recharge' : 'standard']}
            onValueChange={(values) => {
              if (values.length > 0) {
                props.onRechargePriceChange(values[0] === 'recharge')
              }
            }}
            variant='outline'
            size='sm'
            aria-label={t('Price display mode')}
          >
            <ToggleGroupItem value='standard'>{t('Standard')}</ToggleGroupItem>
            <ToggleGroupItem value='recharge'>{t('Recharge')}</ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup
            value={[props.tokenUnit]}
            onValueChange={(values) => {
              if (values[0] === 'M' || values[0] === 'K') {
                props.onTokenUnitChange(values[0])
              }
            }}
            variant='outline'
            size='sm'
            aria-label={t('Token unit')}
          >
            <ToggleGroupItem value='M'>/1M</ToggleGroupItem>
            <ToggleGroupItem value='K'>/1K</ToggleGroupItem>
          </ToggleGroup>

          <DropdownMenu modal={false}>
            <DropdownMenuTrigger
              render={
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  className='h-8 gap-1.5 px-3 text-xs'
                />
              }
            >
              <ArrowUpDown className='size-3.5' />
              <span>{sortLabels[props.sortBy as SortOption] || t('Sort')}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-44'>
              {sortGroups.map((group, index) => (
                <Fragment key={group.id}>
                  {index > 0 && <DropdownMenuSeparator />}
                  <DropdownMenuGroup>
                    {group.entries.map(([value, label]) => (
                      <DropdownMenuItem
                        key={value}
                        onClick={() => props.onSortChange(value)}
                        className='gap-2'
                      >
                        <Check
                          className={cn(
                            'size-4 shrink-0',
                            props.sortBy === value ? 'opacity-100' : 'opacity-0'
                          )}
                        />
                        {label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </Fragment>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DataTableViewModeToggle
            value={props.viewMode}
            onChange={props.onViewModeChange}
          />
        </div>
      </div>

      {quickTags.length > 0 && (
        <div
          aria-label={t('Quick filters')}
          className='border-border/50 mt-2.5 flex items-center gap-1.5 overflow-x-auto border-t pt-2.5 pb-0.5'
        >
          <span className='text-muted-foreground inline-flex shrink-0 items-center gap-1 text-[11px] font-medium'>
            <Sparkles className='size-3 opacity-70' />
            {t('Quick filters')}
          </span>
          <button
            type='button'
            onClick={() => props.onTagChange(FILTER_ALL)}
            aria-pressed={props.tagFilter === FILTER_ALL}
            className={cn(
              'shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
              props.tagFilter === FILTER_ALL
                ? 'border-primary/40 bg-primary/12 text-primary'
                : 'border-border/70 bg-background/60 text-muted-foreground hover:text-foreground'
            )}
          >
            {t('All')}
          </button>
          {quickTags.map((tag) => {
            const active =
              props.tagFilter.toLowerCase() === tag.value.toLowerCase()
            return (
              <button
                key={tag.value}
                type='button'
                onClick={() =>
                  props.onTagChange(active ? FILTER_ALL : tag.value)
                }
                aria-pressed={active}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                  active
                    ? 'border-primary/40 bg-primary/12 text-primary'
                    : 'border-border/70 bg-background/60 text-muted-foreground hover:border-border hover:text-foreground'
                )}
              >
                <span>{tag.label}</span>
                <span className='font-mono text-[10px] opacity-65 tabular-nums'>
                  {tag.count}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {activeChips.length > 0 && (
        <div className='border-border/60 mt-2.5 flex flex-wrap items-center gap-1.5 border-t pt-2.5'>
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type='button'
              onClick={chip.clear}
              title={`${chip.label}: ${chip.value}`}
              aria-label={`${chip.label}: ${chip.value} · ${t('Remove')}`}
              className='bg-primary/10 text-primary hover:bg-primary/15 group/chip inline-flex max-w-56 items-center gap-1 rounded-full py-0.5 pr-1 pl-2 text-xs font-medium transition-colors'
            >
              <span className='truncate'>
                {chip.label}: {chip.value}
              </span>
              <X className='size-3 shrink-0 opacity-60 transition-opacity group-hover/chip:opacity-100' />
            </button>
          ))}
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={props.onClearFilters}
            className='text-muted-foreground h-6 px-2 text-xs'
          >
            {t('Clear all filters')}
          </Button>
        </div>
      )}

      <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
        <SheetContent
          side='left'
          className={sideDrawerContentClassName('sm:max-w-md')}
        >
          <SheetHeader className={sideDrawerHeaderClassName()}>
            <SheetTitle>{t('Filter')}</SheetTitle>
            <SheetDescription>
              {t('Refine models by modality, vendor, and group.')}
            </SheetDescription>
          </SheetHeader>
          <div className={sideDrawerFormClassName('gap-0')}>
            <PricingSidebar
              modalityFilter={props.modalityFilter}
              onModalityChange={props.onModalityChange}
              quotaTypeFilter={props.quotaTypeFilter}
              endpointTypeFilter={props.endpointTypeFilter}
              vendorFilter={props.vendorFilter}
              groupFilter={props.groupFilter}
              tagFilter={props.tagFilter}
              onQuotaTypeChange={props.onQuotaTypeChange}
              onEndpointTypeChange={props.onEndpointTypeChange}
              onVendorChange={props.onVendorChange}
              onGroupChange={props.onGroupChange}
              onTagChange={props.onTagChange}
              vendors={props.vendors}
              groups={props.groups}
              groupRatios={props.groupRatios}
              tags={props.tags}
              models={props.models}
              hasActiveFilters={props.hasActiveFilters}
              onClearFilters={props.onClearFilters}
              className='border-0 bg-transparent p-0 shadow-none ring-0'
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
