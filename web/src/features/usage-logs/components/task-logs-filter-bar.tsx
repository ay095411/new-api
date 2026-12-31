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
import { useQueryClient, useIsFetching, useQuery } from '@tanstack/react-query'
import { useNavigate, getRouteApi } from '@tanstack/react-router'
import type { Table } from '@tanstack/react-table'
import { useState, useEffect, useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Combobox } from '@/components/ui/combobox'
import type { ComboboxInputOption } from '@/components/ui/combobox-input'
import { api } from '@/lib/api'

import { buildSearchParams } from '../lib/filter'
import { getDefaultTimeRange, isDefaultTodayRange } from '../lib/utils'
import type { DrawingLogFilters, LogCategory, TaskLogFilters } from '../types'
import { CompactDateTimeRangePicker } from './compact-date-time-range-picker'
import {
  ActiveFilterChip,
  LogsFilterField,
  LogsFilterInput,
  LogsFilterToolbar,
} from './logs-filter-toolbar'
import { useLogsViewScope } from './usage-logs-provider'

const route = getRouteApi('/_authenticated/usage-logs/$section')

type TaskLikeLogCategory = Extract<LogCategory, 'drawing' | 'task'>
type TaskLogsFilters = DrawingLogFilters | TaskLogFilters

interface TaskLogsFilterBarProps<TData> {
  table: Table<TData>
  logCategory: TaskLikeLogCategory
}

function getFilterValue(
  filters: TaskLogsFilters,
  logCategory: TaskLikeLogCategory
): string {
  if (logCategory === 'drawing') {
    return (filters as DrawingLogFilters).mjId || ''
  }
  return (filters as TaskLogFilters).taskId || ''
}

function setFilterValue(
  filters: TaskLogsFilters,
  logCategory: TaskLikeLogCategory,
  value: string
): TaskLogsFilters {
  if (logCategory === 'drawing') {
    return { ...filters, mjId: value }
  }
  return { ...filters, taskId: value }
}

export function TaskLogsFilterBar<TData>(props: TaskLogsFilterBarProps<TData>) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const searchParams = route.useSearch()
  const { isAdminView: isAdmin } = useLogsViewScope()
  const fetchingLogs = useIsFetching({ queryKey: ['logs'] })

  const { data: adminChannels } = useQuery({
    queryKey: ['usage-logs-filter-channels'],
    queryFn: async () => {
      const res = await api.get<{
        success?: boolean
        data?: { items?: Array<{ id?: unknown; name?: unknown }> }
      }>('/api/channel?p=1&page_size=100', { skipErrorHandler: true })
      const items = res.data?.data?.items
      if (!Array.isArray(items)) return []
      return items
        .filter(
          (item): item is { id: number; name?: string } =>
            typeof item?.id === 'number' && item.id > 0
        )
        .map((item) => ({
          id: String(item.id),
          name: typeof item.name === 'string' ? item.name.trim() : '',
        }))
    },
    enabled: isAdmin,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })

  const channelOptions = useMemo<ComboboxInputOption[]>(
    () =>
      (adminChannels ?? []).map((item) => ({
        value: item.id,
        label: item.name ? `#${item.id} · ${item.name}` : `#${item.id}`,
      })),
    [adminChannels]
  )

  const channelLabelMap = useMemo(
    () => new Map(channelOptions.map((item) => [item.value, item.label])),
    [channelOptions]
  )

  const [filters, setFilters] = useState<TaskLogsFilters>(() => {
    const { start, end } = getDefaultTimeRange()
    return { startTime: start, endTime: end }
  })

  useEffect(() => {
    const { start, end } = getDefaultTimeRange()
    const baseFilters = {
      startTime: searchParams.startTime
        ? new Date(searchParams.startTime)
        : start,
      endTime: searchParams.endTime ? new Date(searchParams.endTime) : end,
      ...(searchParams.channel
        ? { channel: String(searchParams.channel) }
        : {}),
    }
    const filterText =
      searchParams.filter != null && String(searchParams.filter) !== ''
        ? String(searchParams.filter)
        : undefined
    const next: TaskLogsFilters =
      props.logCategory === 'drawing'
        ? {
            ...baseFilters,
            ...(filterText ? { mjId: filterText } : {}),
          }
        : {
            ...baseFilters,
            ...(filterText ? { taskId: filterText } : {}),
          }

    setFilters(next)
  }, [
    props.logCategory,
    searchParams.startTime,
    searchParams.endTime,
    searchParams.channel,
    searchParams.filter,
  ])

  const handleChange = useCallback(
    (field: keyof TaskLogsFilters, value: Date | string | undefined) => {
      setFilters((prev) => ({ ...prev, [field]: value }))
    },
    []
  )

  const handleApply = useCallback(
    (nextFilters: TaskLogsFilters = filters) => {
      const filterParams = buildSearchParams(nextFilters, props.logCategory)
      navigate({
        to: '/usage-logs/$section',
        params: { section: props.logCategory },
        search: {
          ...filterParams,
          page: 1,
        },
      })
      queryClient.invalidateQueries({ queryKey: ['logs'] })
    },
    [filters, navigate, props.logCategory, queryClient]
  )

  const handleReset = useCallback(() => {
    const { start, end } = getDefaultTimeRange()
    const resetFilters: TaskLogsFilters = { startTime: start, endTime: end }
    setFilters(resetFilters)

    navigate({
      to: '/usage-logs/$section',
      params: { section: props.logCategory },
      search: {
        page: 1,
        startTime: start.getTime(),
        endTime: end.getTime(),
      },
    })
    queryClient.invalidateQueries({ queryKey: ['logs'] })
  }, [navigate, props.logCategory, queryClient])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') handleApply()
    },
    [handleApply]
  )

  const handleFilterChange = useCallback(
    (value: string) => {
      setFilters((prev) => setFilterValue(prev, props.logCategory, value))
    },
    [props.logCategory]
  )

  const filterValue = getFilterValue(filters, props.logCategory)
  const placeholder =
    props.logCategory === 'drawing'
      ? t('Filter by MjProxy task ID')
      : t('Filter by task ID')
  const hasCustomTimeRange =
    (searchParams.startTime != null || searchParams.endTime != null) &&
    !isDefaultTodayRange(filters.startTime, filters.endTime)
  const hasAdditionalFilters =
    !!filterValue || !!filters.channel || hasCustomTimeRange
  const hasPendingChanges =
    String(filterValue).trim() !== String(searchParams.filter ?? '').trim() ||
    (isAdmin &&
      String(filters.channel ?? '').trim() !==
        String(searchParams.channel ?? '').trim())

  const activeFilterChips: Array<{
    key: string
    label: string
    value: string
    onRemove: () => void
  }> = []
  if (searchParams.filter != null && String(searchParams.filter) !== '') {
    activeFilterChips.push({
      key: 'taskId',
      label: t('Task ID'),
      value: String(searchParams.filter),
      onRemove: () =>
        handleApply(setFilterValue(filters, props.logCategory, '')),
    })
  }
  if (isAdmin && searchParams.channel) {
    const channelId = String(searchParams.channel)
    activeFilterChips.push({
      key: 'channel',
      label: t('Channel'),
      value: channelLabelMap.get(channelId) ?? `#${channelId}`,
      onRemove: () => handleApply({ ...filters, channel: undefined }),
    })
  }

  const dateRangeFilter = (
    <LogsFilterField wide>
      <CompactDateTimeRangePicker
        start={filters.startTime}
        end={filters.endTime}
        onChange={({ start, end }) => {
          const nextFilters = { ...filters, startTime: start, endTime: end }
          handleChange('startTime', start)
          handleChange('endTime', end)
          handleApply(nextFilters)
        }}
      />
    </LogsFilterField>
  )
  const taskIdFilter = (
    <LogsFilterField>
      <LogsFilterInput
        aria-label={t('Task ID')}
        placeholder={placeholder}
        value={filterValue}
        onChange={(e) => handleFilterChange(e.target.value)}
        onClear={() => handleFilterChange('')}
        onKeyDown={handleKeyDown}
      />
    </LogsFilterField>
  )
  const channelFilter = isAdmin ? (
    <LogsFilterField>
      <Combobox
        options={channelOptions}
        allowCustomValue
        clearable
        aria-label={t('Channel ID')}
        emptyText={t('No channel found.')}
        placeholder={t('Channel ID')}
        className='h-8 min-w-0 text-sm leading-5'
        value={filters.channel || ''}
        onValueChange={(value) => handleChange('channel', value ?? '')}
        onKeyDown={handleKeyDown}
      />
    </LogsFilterField>
  ) : null

  return (
    <LogsFilterToolbar
      table={props.table}
      primaryFilters={
        <>
          {dateRangeFilter}
          {taskIdFilter}
          {channelFilter}
        </>
      }
      activeFilters={
        activeFilterChips.length > 0
          ? activeFilterChips.map((chip) => (
              <ActiveFilterChip
                key={chip.key}
                label={chip.label}
                value={chip.value}
                onRemove={chip.onRemove}
              />
            ))
          : undefined
      }
      mobilePinnedFilters={dateRangeFilter}
      mobileFilters={
        <>
          {taskIdFilter}
          {channelFilter}
        </>
      }
      mobileFilterCount={[filterValue, filters.channel].filter(Boolean).length}
      hasActiveFilters={hasAdditionalFilters}
      hasPendingChanges={hasPendingChanges}
      onSearch={() => handleApply()}
      searchLoading={fetchingLogs > 0}
      onReset={handleReset}
    />
  )
}
