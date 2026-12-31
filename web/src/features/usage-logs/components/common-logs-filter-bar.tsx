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
import { Eye, EyeOff } from 'lucide-react'
import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import type { ComboboxInputOption } from '@/components/ui/combobox-input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { getGroups } from '@/features/users/api'
import { api, getUserGroups } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'
import { cn } from '@/lib/utils'

import { LOG_TYPE_ALL_VALUE, LOG_TYPE_FILTERS } from '../constants'
import { buildSearchParams } from '../lib/filter'
import { getDefaultTimeRange, isDefaultTodayRange } from '../lib/utils'
import type { CommonLogFilters } from '../types'
import { CommonLogsStats } from './common-logs-stats'
import { CompactDateTimeRangePicker } from './compact-date-time-range-picker'
import { ExportLogsDialog } from './dialogs/export-logs-dialog'
import {
  ActiveFilterChip,
  LogsFilterField,
  LogsFilterInput,
  LogsFilterToolbar,
} from './logs-filter-toolbar'
import {
  type CommonLogQuickFilterPatch,
  useLogsViewScope,
  useUsageLogsContext,
} from './usage-logs-provider'

const route = getRouteApi('/_authenticated/usage-logs/$section')

type LogTypeValue = (typeof LOG_TYPE_FILTERS)[number]['value']
const logTypeValueSet = new Set<string>(
  LOG_TYPE_FILTERS.map((type) => type.value)
)

const QUICK_LOG_TYPE_VALUES: readonly LogTypeValue[] = [
  LOG_TYPE_ALL_VALUE,
  '2',
  '5',
  '1',
  '6',
]

type CommonLogDraft = {
  sourceKey: string
  filters: CommonLogFilters
  logType: LogTypeValue
}

interface FilterOptionLogRow {
  model_name?: unknown
  token_name?: unknown
  channel?: unknown
  channel_name?: unknown
}

function isLogTypeValue(value: string): value is LogTypeValue {
  return logTypeValueSet.has(value)
}

function getLogTypeValue(value: unknown): LogTypeValue {
  return Array.isArray(value) &&
    value.length === 1 &&
    typeof value[0] === 'string' &&
    isLogTypeValue(value[0])
    ? value[0]
    : LOG_TYPE_ALL_VALUE
}

function buildSearchSourceKey(values: {
  startTime?: unknown
  endTime?: unknown
  channel?: unknown
  model?: unknown
  token?: unknown
  group?: unknown
  username?: unknown
  requestId?: unknown
  upstreamRequestId?: unknown
  type?: unknown
}) {
  return [
    values.startTime,
    values.endTime,
    values.channel,
    values.model,
    values.token,
    values.group,
    values.username,
    values.requestId,
    values.upstreamRequestId,
    Array.isArray(values.type) ? values.type.join(',') : values.type,
  ]
    .map((value) => String(value ?? ''))
    .join('\u001f')
}

function normalizeDraftValue(value?: unknown): string {
  return value == null ? '' : String(value).trim()
}

function toOptionalFilterString(value: unknown): string | undefined {
  if (value == null) return undefined
  const text = String(value)
  return text === '' ? undefined : text
}

interface CommonLogsFilterBarProps<TData> {
  table: Table<TData>
}

export function CommonLogsFilterBar<TData>(
  props: CommonLogsFilterBarProps<TData>
) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const searchParams = route.useSearch()
  const { isAdminView: isAdmin } = useLogsViewScope()
  const { sensitiveVisible, setSensitiveVisible, registerQuickFilter } =
    useUsageLogsContext()
  const fetchingLogs = useIsFetching({ queryKey: ['logs'] })

  const { data: adminGroups } = useQuery({
    queryKey: ['groups'],
    queryFn: async () => requireServerSuccess(await getGroups()),
    enabled: isAdmin,
  })
  const { data: userGroups } = useQuery({
    queryKey: ['user-groups'],
    queryFn: async () => requireServerSuccess(await getUserGroups()),
    enabled: !isAdmin,
  })
  const { data: availableModels } = useQuery({
    queryKey: ['usage-logs-filter-models'],
    queryFn: async () => {
      const res = await api.get<{ success?: boolean; data?: unknown }>(
        '/api/user/models',
        { skipErrorHandler: true }
      )
      return Array.isArray(res.data?.data)
        ? res.data.data.filter(
            (item): item is string => typeof item === 'string'
          )
        : []
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
  const { data: selfTokens } = useQuery({
    queryKey: ['usage-logs-filter-tokens'],
    queryFn: async () => {
      const res = await api.get<{
        success?: boolean
        data?: { items?: Array<{ name?: unknown }> }
      }>('/api/token/?p=1&size=100', { skipErrorHandler: true })
      const items = res.data?.data?.items
      if (!Array.isArray(items)) return []
      return items
        .map((item) => (typeof item?.name === 'string' ? item.name.trim() : ''))
        .filter(Boolean)
    },
    enabled: !isAdmin,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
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

  const tableRows = props.table.options.data as FilterOptionLogRow[]

  const groupOptions = useMemo(() => {
    const groups = isAdmin
      ? (adminGroups?.data ?? [])
      : Object.keys(userGroups?.data ?? {})
    return groups
      .filter((group) => group !== 'auto')
      .map((group) => ({ label: group, value: group }))
  }, [isAdmin, adminGroups, userGroups])

  const modelOptions = useMemo<ComboboxInputOption[]>(() => {
    const names = new Set<string>(availableModels ?? [])
    for (const row of tableRows) {
      if (typeof row?.model_name === 'string' && row.model_name.trim()) {
        names.add(row.model_name.trim())
      }
    }
    return [...names]
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({ value: name, label: name }))
  }, [availableModels, tableRows])

  const tokenOptions = useMemo<ComboboxInputOption[]>(() => {
    const names = new Set<string>(isAdmin ? [] : (selfTokens ?? []))
    for (const row of tableRows) {
      if (typeof row?.token_name === 'string' && row.token_name.trim()) {
        names.add(row.token_name.trim())
      }
    }
    return [...names]
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({ value: name, label: name }))
  }, [isAdmin, selfTokens, tableRows])

  const channelLabelMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of adminChannels ?? []) {
      map.set(item.id, item.name ? `#${item.id} · ${item.name}` : `#${item.id}`)
    }
    for (const row of tableRows) {
      if (typeof row?.channel === 'number' && row.channel > 0) {
        const id = String(row.channel)
        if (!map.has(id)) {
          const name =
            typeof row.channel_name === 'string' ? row.channel_name.trim() : ''
          map.set(id, name ? `#${id} · ${name}` : `#${id}`)
        }
      }
    }
    return map
  }, [adminChannels, tableRows])

  const channelOptions = useMemo<ComboboxInputOption[]>(
    () =>
      [...channelLabelMap.entries()]
        .sort(([a], [b]) => Number(a) - Number(b))
        .map(([value, label]) => ({
          value,
          label: sensitiveVisible ? label : `#${value}`,
        })),
    [channelLabelMap, sensitiveVisible]
  )

  const searchState = useMemo<CommonLogDraft>(() => {
    const { start, end } = getDefaultTimeRange()
    const sourceValues = {
      startTime: searchParams.startTime,
      endTime: searchParams.endTime,
      channel: searchParams.channel,
      model: searchParams.model,
      token: searchParams.token,
      group: searchParams.group,
      username: searchParams.username,
      requestId: searchParams.requestId,
      upstreamRequestId: searchParams.upstreamRequestId,
      type: searchParams.type,
    }
    const filters: CommonLogFilters = {
      startTime: searchParams.startTime
        ? new Date(searchParams.startTime)
        : start,
      endTime: searchParams.endTime ? new Date(searchParams.endTime) : end,
      channel: toOptionalFilterString(searchParams.channel),
      model: toOptionalFilterString(searchParams.model),
      token: toOptionalFilterString(searchParams.token),
      group: toOptionalFilterString(searchParams.group),
      username: toOptionalFilterString(searchParams.username),
      requestId: toOptionalFilterString(searchParams.requestId),
      upstreamRequestId: toOptionalFilterString(searchParams.upstreamRequestId),
    }
    return {
      sourceKey: buildSearchSourceKey(sourceValues),
      filters,
      logType: getLogTypeValue(searchParams.type),
    }
  }, [
    searchParams.startTime,
    searchParams.endTime,
    searchParams.channel,
    searchParams.model,
    searchParams.token,
    searchParams.group,
    searchParams.username,
    searchParams.requestId,
    searchParams.upstreamRequestId,
    searchParams.type,
  ])
  const [draft, setDraft] = useState<CommonLogDraft>(() => searchState)
  const activeDraft =
    draft.sourceKey === searchState.sourceKey ? draft : searchState
  const filters = activeDraft.filters
  const logType = activeDraft.logType

  const handleChange = useCallback(
    (field: keyof CommonLogFilters, value: Date | string | undefined) => {
      setDraft((current) => {
        const base =
          current.sourceKey === searchState.sourceKey ? current : searchState
        return {
          sourceKey: searchState.sourceKey,
          filters: { ...base.filters, [field]: value },
          logType: base.logType,
        }
      })
    },
    [searchState]
  )

  const handleApply = useCallback(
    (
      nextFilters: CommonLogFilters = filters,
      nextLogType: LogTypeValue = logType
    ) => {
      const scopedFilters = isAdmin
        ? nextFilters
        : {
            ...nextFilters,
            channel: undefined,
            username: undefined,
            upstreamRequestId: undefined,
          }
      const filterParams = buildSearchParams(scopedFilters, 'common')
      navigate({
        to: '/usage-logs/$section',
        params: { section: 'common' },
        search: {
          ...filterParams,
          type: [nextLogType],
          page: 1,
        },
      })
      queryClient.invalidateQueries({ queryKey: ['logs'] })
      queryClient.invalidateQueries({ queryKey: ['usage-logs-stats'] })
    },
    [filters, isAdmin, logType, navigate, queryClient]
  )

  const handleQuickFilter = useCallback(
    (patch: CommonLogQuickFilterPatch) => {
      const nextFilters: CommonLogFilters = {
        ...searchState.filters,
        ...(patch.model !== undefined ? { model: patch.model } : {}),
        ...(patch.token !== undefined ? { token: patch.token } : {}),
        ...(patch.group !== undefined ? { group: patch.group } : {}),
        ...(patch.username !== undefined ? { username: patch.username } : {}),
        ...(patch.channel !== undefined ? { channel: patch.channel } : {}),
        ...(patch.requestId !== undefined
          ? { requestId: patch.requestId }
          : {}),
        ...(patch.upstreamRequestId !== undefined
          ? { upstreamRequestId: patch.upstreamRequestId }
          : {}),
      }
      const nextType =
        patch.type != null && isLogTypeValue(patch.type)
          ? patch.type
          : searchState.logType
      handleApply(nextFilters, nextType)
    },
    [handleApply, searchState.filters, searchState.logType]
  )

  const quickFilterRef = useRef(handleQuickFilter)
  useEffect(() => {
    quickFilterRef.current = handleQuickFilter
  }, [handleQuickFilter])

  useEffect(() => {
    registerQuickFilter((patch) => quickFilterRef.current(patch))
    return () => registerQuickFilter(undefined)
  }, [registerQuickFilter])

  const handleReset = useCallback(() => {
    const { start, end } = getDefaultTimeRange()
    const resetFilters: CommonLogFilters = { startTime: start, endTime: end }
    const resetSearch = {
      type: [LOG_TYPE_ALL_VALUE],
      startTime: start.getTime(),
      endTime: end.getTime(),
    }
    setDraft({
      sourceKey: buildSearchSourceKey(resetSearch),
      filters: resetFilters,
      logType: LOG_TYPE_ALL_VALUE,
    })

    navigate({
      to: '/usage-logs/$section',
      params: { section: 'common' },
      search: {
        page: 1,
        ...resetSearch,
      },
    })
    queryClient.invalidateQueries({ queryKey: ['logs'] })
    queryClient.invalidateQueries({ queryKey: ['usage-logs-stats'] })
  }, [navigate, queryClient])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') handleApply()
    },
    [handleApply]
  )

  const hasExpandedFilters =
    !!filters.token ||
    (isAdmin && !!filters.username) ||
    (isAdmin && !!filters.channel) ||
    !!filters.requestId ||
    (isAdmin && !!filters.upstreamRequestId)

  const hasTypeFilter = logType !== LOG_TYPE_ALL_VALUE
  const hasCustomTimeRange =
    (searchParams.startTime != null || searchParams.endTime != null) &&
    !isDefaultTodayRange(filters.startTime, filters.endTime)
  const hasAdditionalFilters =
    !!filters.model ||
    !!filters.group ||
    hasTypeFilter ||
    hasExpandedFilters ||
    hasCustomTimeRange

  const hasPendingChanges =
    logType !== searchState.logType ||
    normalizeDraftValue(filters.model) !==
      normalizeDraftValue(searchState.filters.model) ||
    normalizeDraftValue(filters.group) !==
      normalizeDraftValue(searchState.filters.group) ||
    normalizeDraftValue(filters.token) !==
      normalizeDraftValue(searchState.filters.token) ||
    (isAdmin &&
      normalizeDraftValue(filters.username) !==
        normalizeDraftValue(searchState.filters.username)) ||
    (isAdmin &&
      normalizeDraftValue(filters.channel) !==
        normalizeDraftValue(searchState.filters.channel)) ||
    normalizeDraftValue(filters.requestId) !==
      normalizeDraftValue(searchState.filters.requestId) ||
    (isAdmin &&
      normalizeDraftValue(filters.upstreamRequestId) !==
        normalizeDraftValue(searchState.filters.upstreamRequestId))

  const expandedFilterCount = [
    filters.token,
    isAdmin ? filters.username : undefined,
    isAdmin ? filters.channel : undefined,
    filters.requestId,
    isAdmin ? filters.upstreamRequestId : undefined,
  ].filter(Boolean).length
  const sensitiveInputClass = sensitiveVisible
    ? undefined
    : '[-webkit-text-security:disc]'
  const logTypeItems = useMemo(
    () =>
      LOG_TYPE_FILTERS.map((type) => ({
        value: type.value,
        label: t(type.label),
        deprecated: type.deprecated,
      })),
    [t]
  )
  const selectedLogType = logTypeItems.find((type) => type.value === logType)
  const appliedLogType = logTypeItems.find(
    (type) => type.value === searchState.logType
  )
  const deprecatedTypeDescription = t(
    'Only used to find historical logs. New records are available in Audit Logs.'
  )

  const activeFilterChips: Array<{
    key: string
    label: string
    value: string
    masked?: boolean
    onRemove: () => void
  }> = []
  if (searchState.logType !== LOG_TYPE_ALL_VALUE && appliedLogType) {
    activeFilterChips.push({
      key: 'type',
      label: t('Type'),
      value: appliedLogType.label,
      onRemove: () => handleApply(searchState.filters, LOG_TYPE_ALL_VALUE),
    })
  }
  if (searchState.filters.model) {
    activeFilterChips.push({
      key: 'model',
      label: t('Model'),
      value: searchState.filters.model,
      onRemove: () =>
        handleApply(
          { ...searchState.filters, model: undefined },
          searchState.logType
        ),
    })
  }
  if (searchState.filters.group) {
    activeFilterChips.push({
      key: 'group',
      label: t('Group'),
      value: searchState.filters.group,
      masked: !sensitiveVisible,
      onRemove: () =>
        handleApply(
          { ...searchState.filters, group: undefined },
          searchState.logType
        ),
    })
  }
  if (searchState.filters.token) {
    activeFilterChips.push({
      key: 'token',
      label: t('Token'),
      value: searchState.filters.token,
      masked: !sensitiveVisible,
      onRemove: () =>
        handleApply(
          { ...searchState.filters, token: undefined },
          searchState.logType
        ),
    })
  }
  if (isAdmin && searchState.filters.username) {
    activeFilterChips.push({
      key: 'username',
      label: t('Username'),
      value: searchState.filters.username,
      masked: !sensitiveVisible,
      onRemove: () =>
        handleApply(
          { ...searchState.filters, username: undefined },
          searchState.logType
        ),
    })
  }
  if (isAdmin && searchState.filters.channel) {
    const channelId = searchState.filters.channel
    const channelDisplay = sensitiveVisible
      ? (channelLabelMap.get(channelId) ?? `#${channelId}`)
      : `#${channelId}`
    activeFilterChips.push({
      key: 'channel',
      label: t('Channel'),
      value: channelDisplay,
      onRemove: () =>
        handleApply(
          { ...searchState.filters, channel: undefined },
          searchState.logType
        ),
    })
  }
  if (searchState.filters.requestId) {
    activeFilterChips.push({
      key: 'requestId',
      label: t('Request ID'),
      value: searchState.filters.requestId,
      onRemove: () =>
        handleApply(
          { ...searchState.filters, requestId: undefined },
          searchState.logType
        ),
    })
  }
  if (isAdmin && searchState.filters.upstreamRequestId) {
    activeFilterChips.push({
      key: 'upstreamRequestId',
      label: t('Upstream Request ID'),
      value: searchState.filters.upstreamRequestId,
      onRemove: () =>
        handleApply(
          { ...searchState.filters, upstreamRequestId: undefined },
          searchState.logType
        ),
    })
  }

  const statsBar = <CommonLogsStats />
  const sensitiveToggle = (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant='ghost'
            size='icon'
            onClick={() => setSensitiveVisible(!sensitiveVisible)}
            aria-label={sensitiveVisible ? t('Hide') : t('Show')}
            className='text-muted-foreground hover:text-foreground size-7 max-sm:size-11'
          />
        }
      >
        {sensitiveVisible ? <Eye /> : <EyeOff />}
      </TooltipTrigger>
      <TooltipContent>
        {sensitiveVisible ? t('Hide') : t('Show')}
      </TooltipContent>
    </Tooltip>
  )

  const dateRangeFilter = (
    <LogsFilterField wide>
      <CompactDateTimeRangePicker
        start={filters.startTime}
        end={filters.endTime}
        onChange={({ start, end }) => {
          const nextFilters = { ...filters, startTime: start, endTime: end }
          handleChange('startTime', start)
          handleChange('endTime', end)
          handleApply(nextFilters, logType)
        }}
      />
    </LogsFilterField>
  )
  const modelFilter = (
    <LogsFilterField>
      <Combobox
        options={modelOptions}
        allowCustomValue
        clearable
        aria-label={t('Model Name')}
        emptyText={t('No model found.')}
        placeholder={t('Model Name')}
        className='h-8 min-w-0 text-sm leading-5'
        value={filters.model || ''}
        onValueChange={(value) => handleChange('model', value ?? '')}
        onKeyDown={handleKeyDown}
      />
    </LogsFilterField>
  )
  const groupFilter = (
    <LogsFilterField className={sensitiveInputClass}>
      <Combobox
        options={groupOptions}
        allowCustomValue
        clearable
        aria-label={t('Group')}
        emptyText={t('No group found.')}
        placeholder={t('Group')}
        className='h-8 min-w-0 text-sm leading-5'
        popupClassName={sensitiveInputClass}
        value={filters.group || ''}
        onValueChange={(value) => handleChange('group', value ?? '')}
        onKeyDown={handleKeyDown}
      />
    </LogsFilterField>
  )
  const typeFilter = (
    <LogsFilterField>
      <Select
        items={logTypeItems}
        value={logType}
        onValueChange={(value) => {
          const nextLogType =
            value !== null && isLogTypeValue(value) ? value : LOG_TYPE_ALL_VALUE
          setDraft((current) => {
            const base =
              current.sourceKey === searchState.sourceKey
                ? current
                : searchState
            return {
              sourceKey: searchState.sourceKey,
              filters: base.filters,
              logType: nextLogType,
            }
          })
        }}
      >
        <SelectTrigger
          aria-label={t('Type')}
          aria-description={
            selectedLogType?.deprecated ? deprecatedTypeDescription : undefined
          }
        >
          <SelectValue className='min-w-0'>
            <span className='truncate'>
              {selectedLogType?.label ?? t('All Types')}
            </span>
            {selectedLogType?.deprecated && (
              <Badge
                variant='secondary'
                className='h-4 px-1.5 text-[10px] font-normal'
                title={deprecatedTypeDescription}
              >
                {t('Deprecated')}
              </Badge>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent
          alignItemWithTrigger={false}
          className='max-w-[calc(100vw-2rem)] min-w-52'
        >
          <SelectGroup>
            {LOG_TYPE_FILTERS.map((type) => (
              <SelectItem
                key={type.value}
                value={type.value}
                className='[&_[data-slot=select-item-text]]:items-center'
                aria-description={
                  type.deprecated ? deprecatedTypeDescription : undefined
                }
              >
                {t(type.label)}
                {type.deprecated && (
                  <Badge
                    variant='secondary'
                    className='h-4 px-1.5 text-[10px] font-normal'
                    title={deprecatedTypeDescription}
                  >
                    {t('Deprecated')}
                  </Badge>
                )}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </LogsFilterField>
  )
  const quickTypeFilters = QUICK_LOG_TYPE_VALUES.map((value) => {
    const item = logTypeItems.find((entry) => entry.value === value)
    if (!item) return null
    const active = searchState.logType === value
    return (
      <Button
        key={value}
        type='button'
        size='sm'
        variant={active ? 'secondary' : 'ghost'}
        aria-pressed={active}
        onClick={() => handleApply(filters, value)}
        className={cn(
          'h-7 px-2 text-xs font-normal',
          active
            ? 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/15 border font-medium'
            : 'text-muted-foreground hover:text-foreground'
        )}
      >
        {item.label}
      </Button>
    )
  })
  const advancedFilters = (
    <>
      <LogsFilterField className={sensitiveInputClass}>
        <Combobox
          options={tokenOptions}
          allowCustomValue
          clearable
          aria-label={t('Token Name')}
          emptyText={t('No token found.')}
          placeholder={t('Token Name')}
          className={cn('h-8 min-w-0 text-sm leading-5', sensitiveInputClass)}
          popupClassName={sensitiveInputClass}
          value={filters.token || ''}
          onValueChange={(value) => handleChange('token', value ?? '')}
          onKeyDown={handleKeyDown}
        />
      </LogsFilterField>
      {isAdmin && (
        <LogsFilterField>
          <LogsFilterInput
            aria-label={t('Username')}
            placeholder={t('Username')}
            className={sensitiveInputClass}
            value={filters.username || ''}
            onChange={(e) => handleChange('username', e.target.value)}
            onClear={() => handleChange('username', '')}
            onKeyDown={handleKeyDown}
          />
        </LogsFilterField>
      )}
      {isAdmin && (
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
      )}
      <LogsFilterField>
        <LogsFilterInput
          aria-label={t('Request ID')}
          placeholder={t('Request ID')}
          value={filters.requestId || ''}
          onChange={(e) => handleChange('requestId', e.target.value)}
          onClear={() => handleChange('requestId', '')}
          onKeyDown={handleKeyDown}
        />
      </LogsFilterField>
      {isAdmin && (
        <LogsFilterField>
          <LogsFilterInput
            aria-label={t('Upstream Request ID')}
            placeholder={t('Upstream Request ID')}
            value={filters.upstreamRequestId || ''}
            onChange={(e) => handleChange('upstreamRequestId', e.target.value)}
            onClear={() => handleChange('upstreamRequestId', '')}
            onKeyDown={handleKeyDown}
          />
        </LogsFilterField>
      )}
    </>
  )

  return (
    <LogsFilterToolbar
      table={props.table}
      compactMobile
      stats={statsBar}
      actionStart={sensitiveToggle}
      actionEnd={<ExportLogsDialog />}
      primaryFilters={
        <>
          {dateRangeFilter}
          {modelFilter}
          {groupFilter}
          {typeFilter}
        </>
      }
      quickFilters={quickTypeFilters}
      activeFilters={
        activeFilterChips.length > 0
          ? activeFilterChips.map((chip) => (
              <ActiveFilterChip
                key={chip.key}
                label={chip.label}
                value={chip.value}
                masked={chip.masked}
                onRemove={chip.onRemove}
              />
            ))
          : undefined
      }
      advancedFilters={advancedFilters}
      mobilePinnedFilters={dateRangeFilter}
      mobileFilters={
        <>
          {modelFilter}
          {groupFilter}
          {typeFilter}
          {advancedFilters}
        </>
      }
      mobileFilterCount={
        [filters.model, filters.group, hasTypeFilter].filter(Boolean).length +
        expandedFilterCount
      }
      hasAdvancedActiveFilters={hasExpandedFilters}
      hasPendingChanges={hasPendingChanges}
      advancedFilterCount={expandedFilterCount}
      hasActiveFilters={hasAdditionalFilters}
      onSearch={() => handleApply()}
      searchLoading={fetchingLogs > 0}
      onReset={handleReset}
    />
  )
}
