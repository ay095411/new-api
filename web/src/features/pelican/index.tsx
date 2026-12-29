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
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import {
  Bike,
  ChevronLeft,
  ChevronRight,
  Info,
  Lock,
  RotateCcw,
  Search,
  Zap,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { CopyButton } from '@/components/copy-button'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { PublicLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { PageTransition } from '@/components/page-transition'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'
import {
  makePelicanRunKey,
  usePelicanRunStore,
} from '@/stores/pelican-run-store'

import { getPelicanResults } from './api'
import { PelicanModelCard } from './components/pelican-model-card'
import { PelicanPreviewDialog } from './components/pelican-preview-dialog'
import {
  PELICAN_ALL_FILTER,
  PELICAN_EDITION_META,
  PELICAN_EDITIONS,
  PELICAN_PAGE_SIZE,
  PELICAN_QUERY_KEY,
} from './constants'
import { getEligibleGroupsForModel } from './lib/sandbox'
import type {
  PelicanEdition,
  PelicanModelItem,
  PelicanResult,
  PelicanStatusFilter,
} from './types'

const EDITION_AMBIENT_GRADIENTS: Record<PelicanEdition, string> = {
  classic:
    'radial-gradient(ellipse 60% 50% at 15% 15%, oklch(0.72 0.16 245 / 70%) 0%, transparent 70%), radial-gradient(ellipse 50% 40% at 85% 10%, oklch(0.70 0.13 200 / 55%) 0%, transparent 70%)',
  racing:
    'radial-gradient(ellipse 60% 50% at 15% 15%, oklch(0.74 0.17 55 / 65%) 0%, transparent 70%), radial-gradient(ellipse 50% 40% at 85% 10%, oklch(0.68 0.18 25 / 50%) 0%, transparent 70%)',
}

export function PelicanTest() {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const search = useSearch({ from: '/pelican/' })
  const navigate = useNavigate({ from: '/pelican/' })
  const queryClient = useQueryClient()
  const user = useAuthStore((state) => state.auth.user)
  const isAuthenticated = Boolean(user)

  const edition: PelicanEdition =
    search.edition === 'racing' ? 'racing' : 'classic'
  const keyword = search.search ?? ''
  const vendorFilter = search.vendor || PELICAN_ALL_FILTER
  const statusFilter: PelicanStatusFilter =
    search.status === 'tested' || search.status === 'untested'
      ? search.status
      : 'all'
  const currentPage = search.page && search.page > 0 ? search.page : 1

  const resultsQuery = useQuery({
    queryKey: PELICAN_QUERY_KEY,
    queryFn: getPelicanResults,
  })

  const payload = resultsQuery.data
  const usableGroups = useMemo(
    () => payload?.usable_group ?? {},
    [payload?.usable_group]
  )
  const usableGroupKeys = useMemo(
    () => Object.keys(usableGroups),
    [usableGroups]
  )
  const autoGroups = useMemo(
    () => payload?.auto_groups ?? [],
    [payload?.auto_groups]
  )
  const groupRatio = useMemo(
    () => payload?.group_ratio ?? {},
    [payload?.group_ratio]
  )

  const defaultGroup = useMemo(() => {
    if (search.group && usableGroups[search.group] !== undefined) {
      return search.group
    }
    if (user?.group && usableGroups[user.group] !== undefined) {
      return user.group
    }
    return usableGroupKeys[0] ?? ''
  }, [search.group, usableGroups, user?.group, usableGroupKeys])

  const [selectedGroup, setSelectedGroup] = useState('')
  const activeGroup =
    selectedGroup && usableGroups[selectedGroup] !== undefined
      ? selectedGroup
      : defaultGroup

  const [confirmModel, setConfirmModel] = useState<PelicanModelItem | null>(
    null
  )
  const [confirmGroup, setConfirmGroup] = useState('')
  const [previewTarget, setPreviewTarget] = useState<{
    model: PelicanModelItem
    result: PelicanResult
  } | null>(null)
  const runs = usePelicanRunStore((state) => state.runs)
  const startRun = usePelicanRunStore((state) => state.startRun)
  const cancelRun = usePelicanRunStore((state) => state.cancelRun)
  const lastSavedResult = usePelicanRunStore((state) => state.lastSavedResult)

  useEffect(() => {
    if (!lastSavedResult) return
    setPreviewTarget((prev) => {
      if (
        prev &&
        prev.model.model_name === lastSavedResult.model_name &&
        prev.result.edition === lastSavedResult.edition &&
        prev.result.updated_time !== lastSavedResult.updated_time
      ) {
        return { model: prev.model, result: lastSavedResult }
      }
      return prev
    })
  }, [lastSavedResult])

  const updateSearch = useCallback(
    (patch: Partial<typeof search>) => {
      navigate({
        search: (prev) => ({
          ...prev,
          ...patch,
        }),
      })
    },
    [navigate]
  )

  const activePreset = useMemo(() => {
    const presets = payload?.presets ?? []
    return presets.find((item) => item.edition === edition) ?? null
  }, [payload?.presets, edition])

  const resultMap = useMemo(() => {
    const map = new Map<string, PelicanResult>()
    const list = payload?.results?.[edition] ?? []
    for (const item of list) {
      map.set(item.model_name, item)
    }
    return map
  }, [payload?.results, edition])

  const vendors = useMemo(() => {
    const seen = new Map<string, string>()
    for (const model of payload?.models ?? []) {
      const key = model.vendor_name || model.owner_by || ''
      if (key && !seen.has(key)) {
        seen.set(key, key)
      }
    }
    return [...seen.keys()].sort((a, b) => a.localeCompare(b))
  }, [payload?.models])

  const hasActiveFilters =
    Boolean(keyword.trim()) ||
    vendorFilter !== PELICAN_ALL_FILTER ||
    statusFilter !== 'all'

  const filteredModels = useMemo(() => {
    const query = keyword.trim().toLowerCase()
    const allModels = payload?.models ?? []
    const matched = allModels.filter((model) => {
      if (query && !model.model_name.toLowerCase().includes(query)) {
        return false
      }
      if (vendorFilter !== PELICAN_ALL_FILTER) {
        const modelVendor = model.vendor_name || model.owner_by || ''
        if (modelVendor !== vendorFilter) {
          return false
        }
      }
      const hasResult = resultMap.has(model.model_name)
      if (statusFilter === 'tested' && !hasResult) {
        return false
      }
      if (statusFilter === 'untested' && hasResult) {
        return false
      }
      return true
    })
    return matched.sort((a, b) => {
      const aTested = resultMap.has(a.model_name) ? 0 : 1
      const bTested = resultMap.has(b.model_name) ? 0 : 1
      if (aTested !== bTested) return aTested - bTested
      return a.model_name.toLowerCase().localeCompare(b.model_name.toLowerCase())
    })
  }, [payload?.models, keyword, vendorFilter, statusFilter, resultMap])

  const totalPages = Math.max(
    1,
    Math.ceil(filteredModels.length / PELICAN_PAGE_SIZE)
  )
  const safePage = Math.min(currentPage, totalPages)
  const paginatedModels = useMemo(() => {
    const start = (safePage - 1) * PELICAN_PAGE_SIZE
    return filteredModels.slice(start, start + PELICAN_PAGE_SIZE)
  }, [filteredModels, safePage])

  const testedCount = useMemo(() => {
    let count = 0
    for (const model of payload?.models ?? []) {
      if (resultMap.has(model.model_name)) {
        count++
      }
    }
    return count
  }, [payload?.models, resultMap])
  const totalModelsCount = payload?.models.length ?? 0
  const testedPercent =
    totalModelsCount > 0 ? Math.round((testedCount / totalModelsCount) * 100) : 0
  const isRacing = edition === 'racing'

  const eligibleGroupsForConfirm = useMemo(() => {
    if (!confirmModel) return []
    return getEligibleGroupsForModel(
      confirmModel.enable_groups,
      usableGroups,
      autoGroups
    )
  }, [confirmModel, usableGroups, autoGroups])

  const openRunConfirm = useCallback(
    (model: PelicanModelItem) => {
      if (!isAuthenticated) {
        navigate({
          to: '/sign-in',
          search: { redirect: `/pelican?edition=${edition}` },
        })
        return
      }
      const eligible = getEligibleGroupsForModel(
        model.enable_groups,
        usableGroups,
        autoGroups
      )
      const initialGroup = eligible.includes(activeGroup)
        ? activeGroup
        : (eligible[0] ?? activeGroup)
      setConfirmGroup(initialGroup)
      setConfirmModel(model)
    },
    [isAuthenticated, navigate, edition, usableGroups, autoGroups, activeGroup]
  )

  const handleConfirmRun = useCallback(() => {
    if (!confirmModel) return
    const targetModel = confirmModel
    const targetGroup = confirmGroup || activeGroup
    setConfirmModel(null)
    if (targetGroup && targetGroup !== activeGroup) {
      setSelectedGroup(targetGroup)
      updateSearch({ group: targetGroup })
    }
    void startRun({
      modelName: targetModel.model_name,
      edition,
      group: targetGroup,
      queryClient,
    })
  }, [
    confirmModel,
    confirmGroup,
    activeGroup,
    updateSearch,
    startRun,
    edition,
    queryClient,
  ])

  const activeEditionMeta = PELICAN_EDITION_META[edition]
  const activeRunKey = confirmModel
    ? makePelicanRunKey(edition, confirmModel.model_name)
    : ''
  const isConfirmTargetRunning = Boolean(activeRunKey && runs[activeRunKey])
  const confirmRatio =
    confirmGroup && groupRatio[confirmGroup] !== undefined
      ? groupRatio[confirmGroup]
      : undefined
  let confirmGroupLabel = t('Select a group')
  if (confirmGroup) {
    confirmGroupLabel =
      confirmRatio !== undefined
        ? `${confirmGroup} (${formatNumber(confirmRatio, locale)}x)`
        : confirmGroup
  }
  const activeGroupRatio =
    activeGroup && groupRatio[activeGroup] !== undefined
      ? groupRatio[activeGroup]
      : undefined
  const activeGroupLabel =
    activeGroup && activeGroupRatio !== undefined
      ? `${activeGroup} (${formatNumber(activeGroupRatio, locale)}x)`
      : activeGroup

  let mainContent = (
    <EmptyState
      icon={Bike}
      bordered
      title={t('No matching text models')}
      description={t('Try adjusting your search or filter criteria.')}
      action={
        hasActiveFilters ? (
          <Button
            variant='outline'
            size='sm'
            onClick={() => {
              updateSearch({
                search: undefined,
                vendor: undefined,
                status: undefined,
                page: 1,
              })
            }}
          >
            <RotateCcw className='size-3.5' aria-hidden='true' />
            {t('Reset filters')}
          </Button>
        ) : undefined
      }
    />
  )

  if (resultsQuery.isLoading) {
    mainContent = <LoadingState message={t('Loading pelican test results...')} />
  } else if (resultsQuery.isError || !payload) {
    mainContent = (
      <ErrorState
        title={t('Unable to load pelican test results')}
        description={
          resultsQuery.error instanceof Error
            ? resultsQuery.error.message
            : undefined
        }
        onRetry={() => {
          void resultsQuery.refetch()
        }}
      />
    )
  } else if (paginatedModels.length > 0) {
    mainContent = (
      <div className='space-y-6'>
        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'>
          {paginatedModels.map((model) => {
            const runKey = makePelicanRunKey(edition, model.model_name)
            return (
              <PelicanModelCard
                key={`${edition}-${model.model_name}`}
                model={model}
                edition={edition}
                result={resultMap.get(model.model_name)}
                activeRun={runs[runKey]}
                onRunClick={openRunConfirm}
                onCancelClick={(targetModel) => {
                  cancelRun(edition, targetModel.model_name)
                }}
                onPreviewClick={(selectedModel, selectedResult) => {
                  setPreviewTarget({
                    model: selectedModel,
                    result: selectedResult,
                  })
                }}
              />
            )
          })}
        </div>

        {totalPages > 1 ? (
          <div className='flex items-center justify-between gap-3 border-t pt-4'>
            <span className='text-muted-foreground text-sm'>
              {t('Page {{page}} of {{total}}', {
                page: formatNumber(safePage, locale),
                total: formatNumber(totalPages, locale),
              })}
            </span>
            <div className='flex items-center gap-2'>
              <Button
                variant='outline'
                size='sm'
                disabled={safePage <= 1}
                onClick={() => updateSearch({ page: safePage - 1 })}
              >
                <ChevronLeft className='size-4' aria-hidden='true' />
                {t('Previous')}
              </Button>
              <Button
                variant='outline'
                size='sm'
                disabled={safePage >= totalPages}
                onClick={() => updateSearch({ page: safePage + 1 })}
              >
                {t('Next')}
                <ChevronRight className='size-4' aria-hidden='true' />
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <PublicLayout showMainContainer={false}>
      <div className='relative'>
        <div
          aria-hidden='true'
          className='pointer-events-none absolute inset-x-0 top-0 h-[440px] opacity-25 transition-all duration-500 dark:opacity-[0.12]'
          style={{
            background: EDITION_AMBIENT_GRADIENTS[edition],
            maskImage:
              'linear-gradient(to bottom, black 35%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 35%, transparent 100%)',
          }}
        />
        <div
          aria-hidden='true'
          className='pointer-events-none absolute inset-x-0 top-0 h-[340px] opacity-30'
          style={{
            backgroundImage:
              'radial-gradient(color-mix(in srgb, var(--foreground) 12%, transparent) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
            maskImage: 'linear-gradient(to bottom, black 15%, transparent 90%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 15%, transparent 90%)',
          }}
        />

        <PageTransition className='relative mx-auto w-full max-w-[1440px] space-y-5 px-4 pt-[calc(5rem+var(--top-notice-height,0px))] pb-12 sm:px-6 sm:pt-[calc(5.5rem+var(--top-notice-height,0px))] xl:px-8'>
          <header className='flex flex-col gap-4 pt-2 lg:flex-row lg:items-center lg:justify-between'>
            <div className='min-w-0 space-y-1.5'>
              <div className='flex flex-wrap items-center gap-3'>
                <h1 className='font-serif text-2xl font-bold tracking-tight sm:text-3xl'>
                  {t('Pelican test')}
                </h1>
                {payload ? (
                  <div className='bg-background/75 inline-flex items-center gap-2 rounded-full border px-2.5 py-1 shadow-xs backdrop-blur-sm'>
                    <span
                      aria-hidden='true'
                      className='bg-muted h-1.5 w-14 overflow-hidden rounded-full'
                    >
                      <span
                        className={cn(
                          'block h-full rounded-full transition-all duration-500',
                          isRacing ? 'bg-amber-500' : 'bg-sky-500'
                        )}
                        style={{ width: `${testedPercent}%` }}
                      />
                    </span>
                    <span className='text-muted-foreground text-xs font-medium tabular-nums'>
                      {t('{{tested}} / {{total}} tested', {
                        tested: formatNumber(testedCount, locale),
                        total: formatNumber(totalModelsCount, locale),
                      })}
                    </span>
                  </div>
                ) : null}
              </div>
              <p className='text-muted-foreground/90 max-w-3xl text-xs leading-relaxed sm:text-sm'>
                {t(
                  'Compare SVG animation quality across text models. Running a test uses your quota and replaces the previous shared result on success. Use results to check for model degradation and switch models as needed.'
                )}
              </p>
            </div>

            <Tabs
              value={edition}
              onValueChange={(nextValue) => {
                if (nextValue === 'classic' || nextValue === 'racing') {
                  updateSearch({ edition: nextValue, page: 1 })
                }
              }}
              className='shrink-0'
            >
              <TabsList className='bg-muted/70 h-10 rounded-full border p-1 backdrop-blur-sm'>
                {PELICAN_EDITIONS.map((item) => {
                  const Icon = item === 'racing' ? Zap : Bike
                  const active = edition === item
                  return (
                    <TabsTrigger
                      key={item}
                      value={item}
                      className='h-8 gap-1.5 rounded-full px-4 text-sm font-medium'
                    >
                      <Icon
                        className={cn(
                          'size-3.5',
                          active &&
                            (item === 'racing'
                              ? 'text-amber-500'
                              : 'text-sky-500')
                        )}
                        aria-hidden='true'
                      />
                      {t(PELICAN_EDITION_META[item].labelKey)}
                    </TabsTrigger>
                  )
                })}
              </TabsList>
            </Tabs>
          </header>

          <Card className='bg-card/85 gap-0 overflow-hidden rounded-2xl border py-0 shadow-xs backdrop-blur-md'>
            <div className='grid lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]'>
              <div className='flex min-w-0 flex-col justify-center gap-2 p-4 sm:px-5 sm:py-4'>
                <div className='flex items-center justify-between gap-2'>
                  <div className='text-muted-foreground flex items-center gap-1.5 text-xs font-medium'>
                    <Lock className='size-3.5 shrink-0' aria-hidden='true' />
                    <span>{t('Preset prompt (read-only)')}</span>
                  </div>
                  {activePreset ? (
                    <CopyButton
                      value={activePreset.prompt}
                      variant='ghost'
                      size='sm'
                      className='h-7 px-2'
                      tooltip={t('Copy prompt')}
                      successTooltip={t('Copied!')}
                    />
                  ) : null}
                </div>
                <p className='text-foreground text-sm leading-relaxed'>
                  {activePreset ? activePreset.prompt : t('Loading...')}
                </p>
              </div>

              <div
                className={cn(
                  'border-border/60 flex flex-col justify-center gap-2 border-t p-4 sm:px-5 sm:py-4 lg:border-t-0 lg:border-l',
                  isRacing
                    ? 'bg-amber-500/[0.06] dark:bg-amber-400/[0.08]'
                    : 'bg-sky-500/[0.06] dark:bg-sky-400/[0.08]'
                )}
              >
                <div className='flex items-center gap-2 text-xs font-medium'>
                  <span
                    className={cn(
                      'inline-flex size-5 shrink-0 items-center justify-center rounded-md',
                      isRacing
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                    )}
                  >
                    <Info className='size-3.5' aria-hidden='true' />
                  </span>
                  <span>{t('What to look for')}</span>
                </div>
                <p className='text-muted-foreground text-sm leading-relaxed'>
                  {t(activeEditionMeta.hintKey)}
                </p>
              </div>
            </div>
          </Card>

          <div className='bg-card/80 flex flex-col gap-2.5 rounded-xl border p-2.5 shadow-xs backdrop-blur-sm sm:flex-row sm:flex-wrap sm:items-center'>
            <div className='relative min-w-[220px] flex-1'>
              <Search
                className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2'
                aria-hidden='true'
              />
              <Input
                value={keyword}
                onChange={(event) => {
                  updateSearch({
                    search: event.target.value || undefined,
                    page: 1,
                  })
                }}
                placeholder={t('Search text models...')}
                className='bg-background/80 pl-8'
                aria-label={t('Search text models...')}
              />
            </div>

            <Select
              value={vendorFilter}
              onValueChange={(value) => {
                updateSearch({
                  vendor:
                    value === PELICAN_ALL_FILTER || !value ? undefined : value,
                  page: 1,
                })
              }}
            >
              <SelectTrigger className='bg-background/80 w-full sm:w-[170px]'>
                <SelectValue>
                  {vendorFilter === PELICAN_ALL_FILTER
                    ? t('All providers')
                    : vendorFilter}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={PELICAN_ALL_FILTER}>
                  {t('All providers')}
                </SelectItem>
                {vendors.map((vendor) => (
                  <SelectItem key={vendor} value={vendor}>
                    {vendor}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(value) => {
                if (
                  value === 'all' ||
                  value === 'tested' ||
                  value === 'untested'
                ) {
                  updateSearch({
                    status: value === 'all' ? undefined : value,
                    page: 1,
                  })
                }
              }}
            >
              <SelectTrigger className='bg-background/80 w-full sm:w-[145px]'>
                <SelectValue>
                  {statusFilter === 'all' && t('All statuses')}
                  {statusFilter === 'tested' && t('Tested')}
                  {statusFilter === 'untested' && t('No record')}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='all'>{t('All statuses')}</SelectItem>
                <SelectItem value='tested'>{t('Tested')}</SelectItem>
                <SelectItem value='untested'>{t('No record')}</SelectItem>
              </SelectContent>
            </Select>

            {usableGroupKeys.length > 0 ? (
              <Select
                value={activeGroup}
                onValueChange={(value) => {
                  if (value) {
                    setSelectedGroup(value)
                    updateSearch({ group: value })
                  }
                }}
              >
                <SelectTrigger
                  className='bg-background/80 w-full sm:w-[175px]'
                  aria-label={t('Test group')}
                >
                  <SelectValue>
                    {activeGroupLabel || t('Test group')}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {usableGroupKeys.map((groupKey) => {
                    const ratio = groupRatio[groupKey]
                    return (
                      <SelectItem key={groupKey} value={groupKey}>
                        {ratio !== undefined
                          ? `${groupKey} (${formatNumber(ratio, locale)}x)`
                          : groupKey}
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            ) : null}

            {hasActiveFilters ? (
              <Button
                variant='ghost'
                size='sm'
                onClick={() => {
                  updateSearch({
                    search: undefined,
                    vendor: undefined,
                    status: undefined,
                    page: 1,
                  })
                }}
                className='shrink-0'
              >
                <RotateCcw className='size-3.5' aria-hidden='true' />
                {t('Reset filters')}
              </Button>
            ) : null}
          </div>

          {mainContent}

          <ConfirmDialog
            open={Boolean(confirmModel)}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) {
                setConfirmModel(null)
              }
            }}
            title={t('Confirm pelican test')}
            desc={t(
              'Running this test will consume your account quota. The latest shared result for this model and edition will be replaced only if generation succeeds with a complete HTML or SVG animation.'
            )}
            confirmText={t('Confirm & run')}
            isLoading={isConfirmTargetRunning}
            disabled={!confirmGroup || eligibleGroupsForConfirm.length === 0}
            handleConfirm={handleConfirmRun}
          >
            {confirmModel ? (
              <div className='space-y-3 py-2 text-sm'>
                <div className='flex items-center justify-between gap-2'>
                  <span className='text-muted-foreground'>{t('Model')}</span>
                  <span className='font-mono font-medium break-all'>
                    {confirmModel.model_name}
                  </span>
                </div>
                <div className='flex items-center justify-between gap-2'>
                  <span className='text-muted-foreground'>{t('Edition')}</span>
                  <Badge variant='secondary'>
                    {t(activeEditionMeta.labelKey)}
                  </Badge>
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='pelican-confirm-group'>
                    {t('Test group')}
                  </Label>
                  <Select
                    value={confirmGroup}
                    onValueChange={(value) => {
                      if (value) {
                        setConfirmGroup(value)
                      }
                    }}
                  >
                    <SelectTrigger id='pelican-confirm-group' className='w-full'>
                      <SelectValue>{confirmGroupLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {eligibleGroupsForConfirm.map((groupKey) => {
                        const ratio = groupRatio[groupKey]
                        return (
                          <SelectItem key={groupKey} value={groupKey}>
                            {ratio !== undefined
                              ? `${groupKey} (${formatNumber(ratio, locale)}x)`
                              : groupKey}
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                  {confirmRatio !== undefined ? (
                    <p className='text-muted-foreground text-xs'>
                      {t('Group ratio: {{ratio}}x', {
                        ratio: formatNumber(confirmRatio, locale),
                      })}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}
          </ConfirmDialog>

          <PelicanPreviewDialog
            open={Boolean(previewTarget)}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) {
                setPreviewTarget(null)
              }
            }}
            model={previewTarget?.model ?? null}
            result={previewTarget?.result ?? null}
            isRunning={
              previewTarget
                ? Boolean(
                    runs[
                      makePelicanRunKey(
                        previewTarget.result.edition,
                        previewTarget.model.model_name
                      )
                    ]
                  )
                : false
            }
            onRetest={(targetModel) => {
              openRunConfirm(targetModel)
            }}
          />
        </PageTransition>
      </div>
    </PublicLayout>
  )
}
