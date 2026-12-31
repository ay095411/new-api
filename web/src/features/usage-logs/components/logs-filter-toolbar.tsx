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
import type { Table } from '@tanstack/react-table'
import { ChevronDown, Filter, Loader2, X } from 'lucide-react'
import { useState, type ComponentProps, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import {
  DataTableMobileFilterPanel,
  DataTableViewOptions,
} from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer'
import { Input } from '@/components/ui/input'
import { useMediaQuery } from '@/hooks'
import { cn } from '@/lib/utils'

interface LogsFilterToolbarProps<TData> {
  table: Table<TData>
  primaryFilters: ReactNode
  advancedFilters?: ReactNode
  quickFilters?: ReactNode
  activeFilters?: ReactNode
  compactMobile?: boolean
  mobilePinnedFilters?: ReactNode
  mobileFilters?: ReactNode
  mobileFilterCount?: number
  stats?: ReactNode
  actionStart?: ReactNode
  actionEnd?: ReactNode
  hasActiveFilters: boolean
  hasAdvancedActiveFilters?: boolean
  hasPendingChanges?: boolean
  advancedFilterCount?: number
  searchLoading?: boolean
  onReset: () => void
  onSearch: () => void
  className?: string
}

interface LogsFilterFieldProps {
  children: ReactNode
  wide?: boolean
  className?: string
}

export function LogsFilterField(props: LogsFilterFieldProps) {
  return (
    <div
      className={cn(
        'min-w-0 [&_[data-slot=select-trigger]]:w-full [&_[data-slot=select-trigger]]:text-sm [&_[data-slot=select-value]]:leading-5',
        props.wide && 'sm:col-span-2',
        props.className
      )}
    >
      {props.children}
    </div>
  )
}

interface LogsFilterInputProps extends ComponentProps<typeof Input> {
  onClear?: () => void
}

export function LogsFilterInput(props: LogsFilterInputProps) {
  const { t } = useTranslation()
  const { onClear, className, value, disabled, ...inputProps } = props
  const hasValue = value != null && String(value) !== ''

  if (!onClear) {
    return (
      <Input
        {...inputProps}
        value={value}
        disabled={disabled}
        autoComplete='off'
        className={cn('h-8 min-w-0 text-sm leading-5', className)}
      />
    )
  }

  return (
    <div className='relative min-w-0'>
      <Input
        {...inputProps}
        value={value}
        disabled={disabled}
        autoComplete='off'
        className={cn(
          'h-8 min-w-0 text-sm leading-5',
          hasValue && 'pr-7',
          className
        )}
      />
      {hasValue && !disabled && (
        <button
          type='button'
          tabIndex={-1}
          aria-label={t('Clear')}
          onClick={onClear}
          className='text-muted-foreground hover:text-foreground absolute top-1/2 right-2 inline-flex size-4 -translate-y-1/2 items-center justify-center rounded-sm transition-colors'
        >
          <X className='size-3.5' aria-hidden='true' />
        </button>
      )}
    </div>
  )
}

export function QuickFilterButton(props: {
  label: string
  onClick: () => void
}) {
  return (
    <button
      type='button'
      aria-label={props.label}
      title={props.label}
      onClick={(e) => {
        e.stopPropagation()
        props.onClick()
      }}
      className='text-muted-foreground/70 hover:bg-muted hover:text-primary focus-visible:ring-ring inline-flex size-5 shrink-0 items-center justify-center rounded-sm opacity-0 transition-opacity group-hover/cell:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:outline-none'
    >
      <Filter className='size-3' aria-hidden='true' />
    </button>
  )
}

export function ActiveFilterChip(props: {
  label: string
  value: string
  onRemove: () => void
  masked?: boolean
}) {
  const { t } = useTranslation()
  const displayValue = props.masked ? '••••' : props.value
  return (
    <span className='border-border/70 bg-muted/40 text-foreground inline-flex max-w-full items-center gap-1 rounded-md border py-0.5 ps-2 pe-1 text-xs'>
      <span className='text-muted-foreground shrink-0'>{props.label}:</span>
      <span className='max-w-44 truncate font-mono font-medium'>
        {displayValue}
      </span>
      <button
        type='button'
        onClick={props.onRemove}
        aria-label={t('Remove filter {{label}}', { label: props.label })}
        className='text-muted-foreground hover:bg-muted hover:text-foreground inline-flex size-4 shrink-0 items-center justify-center rounded-sm transition-colors'
      >
        <X className='size-3' aria-hidden='true' />
      </button>
    </span>
  )
}

export function LogsFilterToolbar<TData>(props: LogsFilterToolbarProps<TData>) {
  const { t } = useTranslation()
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const isMobile = useMediaQuery('(max-width: 640px)')

  const hasAdvancedFilters = props.advancedFilters != null
  const activeAdvancedCount =
    props.advancedFilterCount ?? (props.hasAdvancedActiveFilters ? 1 : 0)
  const activeMobileFilterCount = props.mobileFilterCount ?? activeAdvancedCount

  const handleMobileReset = () => {
    props.onReset()
    setMobileFiltersOpen(false)
  }

  const handleMobileSearch = () => {
    props.onSearch()
    setMobileFiltersOpen(false)
  }

  const advancedToggle = hasAdvancedFilters ? (
    <Button
      type='button'
      variant='ghost'
      onClick={() => setAdvancedOpen((open) => !open)}
      aria-expanded={advancedOpen}
      className={cn(
        'text-muted-foreground hover:text-foreground gap-1 px-2',
        props.hasAdvancedActiveFilters &&
          !advancedOpen &&
          'text-primary hover:text-primary'
      )}
    >
      {advancedOpen ? t('Collapse') : t('Expand')}
      {activeAdvancedCount > 0 && (
        <Badge className='ml-0.5 size-5 justify-center p-0 text-[10px]'>
          {activeAdvancedCount}
        </Badge>
      )}
      <ChevronDown
        className={cn(
          'size-3.5 transition-transform duration-200',
          advancedOpen && 'rotate-180'
        )}
      />
    </Button>
  ) : null

  if (isMobile && props.mobilePinnedFilters != null) {
    return (
      <Drawer open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
        <DataTableMobileFilterPanel
          compact={props.compactMobile}
          className={props.className}
          actions={
            <>
              {props.actionStart}
              <DrawerTrigger asChild>
                <Button
                  type='button'
                  variant='ghost'
                  aria-label={t('Filter')}
                  className={cn(
                    'text-muted-foreground hover:text-foreground gap-1 px-2',
                    props.compactMobile && 'min-h-9 gap-1.5',
                    activeMobileFilterCount > 0 &&
                      'text-primary hover:text-primary'
                  )}
                >
                  {t('Filter')}
                  {activeMobileFilterCount > 0 && (
                    <Badge
                      className={cn(
                        !props.compactMobile &&
                          'ml-0.5 size-5 justify-center p-0 text-[10px]'
                      )}
                    >
                      {activeMobileFilterCount}
                    </Badge>
                  )}
                </Button>
              </DrawerTrigger>
              <Button
                type='button'
                onClick={props.onSearch}
                disabled={props.searchLoading}
                aria-busy={props.searchLoading}
              >
                {props.searchLoading && <Loader2 className='animate-spin' />}
                {t('Search')}
              </Button>
              {props.actionEnd}
              <DataTableViewOptions table={props.table} />
            </>
          }
        >
          {props.compactMobile ? (
            <div className='flex min-w-0 flex-col gap-2.5'>
              {props.stats}
              <div className='w-full min-w-0 [&_button]:min-h-9'>
                {props.mobilePinnedFilters}
              </div>
              {props.activeFilters && (
                <div
                  role='region'
                  aria-label={t('Active filters')}
                  className='flex flex-wrap items-center gap-1.5'
                >
                  {props.activeFilters}
                </div>
              )}
            </div>
          ) : (
            <div className='grid gap-2'>
              <div className='grid gap-2'>{props.mobilePinnedFilters}</div>
              {props.activeFilters && (
                <div
                  role='region'
                  aria-label={t('Active filters')}
                  className='flex flex-wrap items-center gap-1.5'
                >
                  {props.activeFilters}
                </div>
              )}
              {props.stats}
            </div>
          )}
        </DataTableMobileFilterPanel>

        <DrawerContent className='max-h-[85dvh] p-0'>
          <div className='mx-auto flex w-full max-w-md flex-1 flex-col overflow-hidden'>
            <DrawerHeader className='border-border/70 border-b px-4 py-3 text-left'>
              <DrawerTitle>{t('Filter')}</DrawerTitle>
              <DrawerDescription>
                {t('Adjust filters, then search to refresh the logs.')}
              </DrawerDescription>
            </DrawerHeader>
            <div className='flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 py-3'>
              {props.quickFilters && (
                <div className='flex flex-wrap items-center gap-1.5 pb-1'>
                  {props.quickFilters}
                </div>
              )}
              {props.mobileFilters ?? (
                <>
                  {props.primaryFilters}
                  {props.advancedFilters}
                </>
              )}
            </div>
            <DrawerFooter className='border-border/70 grid grid-cols-2 gap-2 border-t px-4 py-3'>
              <Button
                type='button'
                variant='outline'
                onClick={handleMobileReset}
                disabled={!props.hasActiveFilters}
              >
                {t('Reset')}
              </Button>
              <Button
                type='button'
                onClick={handleMobileSearch}
                disabled={props.searchLoading}
              >
                {props.searchLoading && <Loader2 className='animate-spin' />}
                {t('Search')}
              </Button>
            </DrawerFooter>
          </div>
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <div
      className={cn(
        'bg-card/50 rounded-lg border p-2.5 sm:p-3',
        props.className
      )}
    >
      <div className='flex flex-wrap items-start gap-2'>
        <div className='grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]'>
          {props.primaryFilters}
        </div>
        {advancedToggle && (
          <div className='flex shrink-0 items-center justify-end'>
            {advancedToggle}
          </div>
        )}
      </div>

      {advancedOpen && props.advancedFilters && (
        <div className='mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]'>
          {props.advancedFilters}
        </div>
      )}

      {(props.quickFilters || props.activeFilters) && (
        <div className='mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5'>
          {props.quickFilters && (
            <div className='flex flex-wrap items-center gap-1'>
              {props.quickFilters}
            </div>
          )}
          {props.activeFilters && (
            <div
              role='region'
              aria-label={t('Active filters')}
              className='flex flex-wrap items-center gap-1.5'
            >
              {props.activeFilters}
            </div>
          )}
        </div>
      )}

      <div className='mt-2 flex flex-wrap items-center gap-2'>
        {props.stats}
        <div className='ms-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2'>
          {props.actionStart}
          <Button
            type='button'
            variant='outline'
            onClick={props.onReset}
            disabled={!props.hasActiveFilters}
          >
            {t('Reset')}
          </Button>
          <Button
            type='button'
            onClick={props.onSearch}
            disabled={props.searchLoading}
            className='relative'
          >
            {props.searchLoading && <Loader2 className='animate-spin' />}
            {t('Search')}
            {props.hasPendingChanges && !props.searchLoading && (
              <span
                aria-hidden='true'
                className='bg-primary-foreground/90 ms-1 size-1.5 rounded-full'
              />
            )}
          </Button>
          {props.actionEnd}
          <DataTableViewOptions table={props.table} />
        </div>
      </div>
    </div>
  )
}
