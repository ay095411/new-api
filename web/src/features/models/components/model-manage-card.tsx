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
import { flexRender, type Row } from '@tanstack/react-table'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { getVendorAccent } from '@/features/pricing/lib/catalog-insights'
import { cn } from '@/lib/utils'

import type { Model, Vendor } from '../types'

export interface ModelManageCardProps {
  row: Row<Model>
  isSelected: boolean
  vendors: Vendor[]
}

const LABEL_CLASS = 'text-muted-foreground text-[11px] font-medium select-none'

export function ModelManageCard(props: ModelManageCardProps) {
  const { t } = useTranslation()
  const model = props.row.original
  const cells = props.row.getAllCells()

  const vendorName = useMemo(() => {
    if (!model.vendor_id) return undefined
    return props.vendors.find((v) => v.id === model.vendor_id)?.name
  }, [model.vendor_id, props.vendors])

  const accent = useMemo(
    () => getVendorAccent(vendorName, model.model_name),
    [vendorName, model.model_name]
  )

  const renderCell = (id: string) => {
    const cell = cells.find((c) => c.column.id === id)
    if (!cell || !cell.column.columnDef.cell) {
      return null
    }
    return flexRender(cell.column.columnDef.cell, cell.getContext())
  }

  const selectCell = renderCell('select')
  const modelNameCell = renderCell('model_name')
  const squareStateCell = renderCell('square_state')
  const pricingCell = renderCell('pricing')
  const connectionsCell = renderCell('connections')
  const syncCell = renderCell('sync_official')
  const tagsCell = renderCell('tags')
  const updatedCell = renderCell('updated_time')
  const actionsCell = renderCell('actions')

  return (
    <div
      data-state={props.isSelected ? 'selected' : undefined}
      className='relative flex h-full min-w-0 flex-col gap-3'
    >
      <div
        aria-hidden
        className={cn(
          'pointer-events-none -mx-4 -mt-4 mb-0.5 h-[2.5px] bg-linear-to-r opacity-90 transition-opacity group-hover/model-card:opacity-100',
          accent.barClass
        )}
      />
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute -top-10 -right-10 size-24 rounded-full opacity-45 blur-2xl transition-opacity duration-300 group-hover/model-card:opacity-85',
          accent.glowClass
        )}
      />

      {/* Header: checkbox + icon/model name/vendor + square visibility */}
      <div className='relative flex items-start justify-between gap-2.5'>
        <div className='flex min-w-0 flex-1 items-start gap-2.5'>
          {selectCell && <span className='mt-1.5 shrink-0'>{selectCell}</span>}
          <div className='min-w-0 flex-1'>{modelNameCell}</div>
        </div>
        {squareStateCell && (
          <div className='mt-0.5 shrink-0'>{squareStateCell}</div>
        )}
      </div>

      {/* Optional description */}
      {model.description && (
        <p
          className='text-muted-foreground/85 line-clamp-2 text-[12px] leading-[1.45] break-words'
          title={model.description}
        >
          {model.description}
        </p>
      )}

      {/* Soft Pricing & Routing Surface */}
      <div className='border-border/55 from-muted/35 to-muted/15 dark:from-muted/30 dark:to-background/40 mt-auto grid grid-cols-1 gap-3 rounded-xl border bg-linear-to-b px-3 py-2.5 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]'>
        <div className='flex min-w-0 flex-col gap-1'>
          <span className={LABEL_CLASS}>{t('Pricing')}</span>
          <div className='min-w-0'>{pricingCell}</div>
        </div>

        <div className='border-border/40 flex min-w-0 flex-col gap-1.5 border-t pt-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3'>
          <div className='flex min-w-0 flex-col gap-0.5'>
            <span className={LABEL_CLASS}>{t('Channels and groups')}</span>
            <div className='min-w-0'>{connectionsCell}</div>
          </div>
          {model.id > 0 && (
            <div className='flex min-w-0 items-center gap-1.5 text-xs'>
              <span className={cn(LABEL_CLASS, 'shrink-0')}>
                {t('Sync policy')}:
              </span>
              <div className='min-w-0 truncate'>{syncCell}</div>
            </div>
          )}
        </div>
      </div>

      {/* Tags & Timestamp */}
      {(model.tags || model.id > 0) && (
        <div className='flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs'>
          <div className='min-w-0 flex-1'>{tagsCell}</div>
          {model.id > 0 && updatedCell && (
            <span className='text-muted-foreground/80 shrink-0 font-mono text-[11px] tabular-nums'>
              {t('Updated')}: {updatedCell}
            </span>
          )}
        </div>
      )}

      {/* Footer Actions */}
      <div className='border-border/45 flex items-center justify-between gap-2 border-t pt-2.5'>
        <span className='text-muted-foreground/75 font-mono text-[11px]'>
          {model.id > 0 ? `#${model.id}` : t('Channel')}
        </span>
        <div className='min-w-0'>{actionsCell}</div>
      </div>
    </div>
  )
}
