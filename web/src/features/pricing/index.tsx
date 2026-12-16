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
import { useNavigate } from '@tanstack/react-router'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { PageTransition } from '@/components/page-transition'
import { useIsSidebarModuleVisible } from '@/hooks/use-sidebar-config'

import {
  LoadingSkeleton,
  EmptyState,
  SearchBar,
  PricingTable,
  PricingSidebar,
  PricingToolbar,
  ModelCardGrid,
  ModelDetailsDrawer,
} from './components'
import {
  EXCLUDED_GROUPS,
  FILTER_ALL,
  SORT_OPTIONS,
  VIEW_MODES,
} from './constants'
import { useFilters } from './hooks/use-filters'
import { usePricingData } from './hooks/use-pricing-data'
import { getModalityAmbientGradient } from './lib/catalog-insights'

const MAX_SPOTLIGHT_MODELS = 5

export function Pricing() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [selectedModelName, setSelectedModelName] = useState<string | null>(
    null
  )

  const {
    models,
    vendors,
    groupRatio,
    usableGroup,
    endpointMap,
    autoGroups,
    modelOrder,
    isLoading,
    priceRate,
    usdExchangeRate,
  } = usePricingData()

  const {
    searchInput,
    modalityFilter,
    sortBy,
    vendorFilter,
    groupFilter,
    quotaTypeFilter,
    endpointTypeFilter,
    tagFilter,
    tokenUnit,
    viewMode,
    showRechargePrice,
    setSearchInput,
    setModalityFilter,
    setSortBy,
    setVendorFilter,
    setGroupFilter,
    setQuotaTypeFilter,
    setEndpointTypeFilter,
    setTagFilter,
    setTokenUnit,
    setViewMode,
    setShowRechargePrice,
    filteredModels,
    hasActiveFilters,
    activeFilterCount,
    availableTags,
    clearFilters,
    clearSearch,
  } = useFilters(models || [], modelOrder)

  const handleModelClick = useCallback((modelName: string) => {
    setSelectedModelName(modelName)
  }, [])

  const isPlaygroundVisible = useIsSidebarModuleVisible('/playground')

  const handleTryModel = useCallback(
    (modelName: string) => {
      if (!modelName) return
      navigate({
        to: '/playground',
        search: { model: modelName },
      })
    },
    [navigate]
  )

  const selectedModel = useMemo(
    () =>
      selectedModelName
        ? (models || []).find(
            (model) => model.model_name === selectedModelName
          ) || null
        : null,
    [models, selectedModelName]
  )

  const availableGroups = useMemo(
    () =>
      Object.keys(usableGroup || {}).filter(
        (g) => !EXCLUDED_GROUPS.includes(g)
      ),
    [usableGroup]
  )

  const recommendedNames = useMemo(
    () => new Set(modelOrder?.recommended ?? []),
    [modelOrder?.recommended]
  )

  const spotlightModels = useMemo(() => {
    if (
      sortBy !== SORT_OPTIONS.RECOMMENDED ||
      Boolean(searchInput.trim()) ||
      vendorFilter !== FILTER_ALL ||
      tagFilter !== FILTER_ALL ||
      recommendedNames.size === 0
    ) {
      return []
    }
    return filteredModels
      .filter((model) => recommendedNames.has(model.model_name))
      .slice(0, MAX_SPOTLIGHT_MODELS)
  }, [
    sortBy,
    searchInput,
    vendorFilter,
    tagFilter,
    recommendedNames,
    filteredModels,
  ])

  const handleClearAll = useCallback(() => {
    clearFilters()
    clearSearch()
  }, [clearFilters, clearSearch])

  const renderPricingContent = () => {
    if (filteredModels.length === 0) {
      return (
        <EmptyState
          searchQuery={searchInput}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={handleClearAll}
        />
      )
    }

    if (viewMode === VIEW_MODES.CARD) {
      return (
        <ModelCardGrid
          models={filteredModels}
          spotlightModels={spotlightModels}
          recommendedNames={recommendedNames}
          onModelClick={handleModelClick}
          onTryModel={isPlaygroundVisible ? handleTryModel : undefined}
          priceRate={priceRate}
          usdExchangeRate={usdExchangeRate}
          tokenUnit={tokenUnit}
          showRechargePrice={showRechargePrice}
          selectedGroup={groupFilter}
        />
      )
    }

    return (
      <PricingTable
        models={filteredModels}
        priceRate={priceRate}
        usdExchangeRate={usdExchangeRate}
        tokenUnit={tokenUnit}
        showRechargePrice={showRechargePrice}
        selectedGroup={groupFilter}
        onModelClick={handleModelClick}
      />
    )
  }

  if (isLoading) {
    return (
      <PublicLayout showMainContainer={false}>
        <div className='mx-auto w-full max-w-[1800px] px-3 pt-[calc(4.75rem+var(--top-notice-height,0px))] pb-8 sm:px-6 sm:pt-[calc(5.25rem+var(--top-notice-height,0px))] sm:pb-10 xl:px-8'>
          <LoadingSkeleton viewMode={viewMode} />
        </div>
      </PublicLayout>
    )
  }

  return (
    <PublicLayout showMainContainer={false}>
      <div className='relative'>
        <div
          aria-hidden
          className='pointer-events-none absolute inset-x-0 top-0 h-[440px] opacity-20 transition-all duration-500 dark:opacity-[0.11]'
          style={{
            background: getModalityAmbientGradient(modalityFilter),
            maskImage:
              'linear-gradient(to bottom, black 40%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 40%, transparent 100%)',
          }}
        />
        <div
          aria-hidden
          className='pointer-events-none absolute inset-x-0 top-0 h-[360px] opacity-35'
          style={{
            backgroundImage:
              'radial-gradient(color-mix(in srgb, var(--foreground) 12%, transparent) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
            maskImage: 'linear-gradient(to bottom, black 15%, transparent 90%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 15%, transparent 90%)',
          }}
        />

        <PageTransition className='relative mx-auto w-full max-w-[1800px] px-3 pt-[calc(4.75rem+var(--top-notice-height,0px))] pb-8 sm:px-6 sm:pt-[calc(5.25rem+var(--top-notice-height,0px))] sm:pb-10 xl:px-8'>
          <header className='mb-5 flex flex-col gap-3 pt-2 lg:flex-row lg:items-end lg:justify-between lg:gap-6'>
            <div className='min-w-0 space-y-1'>
              <h1 className='font-serif text-2xl font-bold tracking-tight sm:text-3xl'>
                {t('Model Square')}
              </h1>
              <p className='text-muted-foreground/80 max-w-2xl text-xs leading-relaxed sm:text-sm'>
                {t(
                  'Discover curated AI models, compare capabilities, and inspect live pricing and availability.'
                )}
              </p>
            </div>
            <SearchBar
              value={searchInput}
              onChange={setSearchInput}
              onClear={clearSearch}
              placeholder={t(
                'Search model name, provider, endpoint, or tag...'
              )}
              className='w-full shrink-0 lg:w-96 xl:w-[440px]'
            />
          </header>

          <div className='grid gap-4 xl:grid-cols-[272px_minmax(0,1fr)]'>
            <PricingSidebar
              modalityFilter={modalityFilter}
              onModalityChange={setModalityFilter}
              quotaTypeFilter={quotaTypeFilter}
              endpointTypeFilter={endpointTypeFilter}
              vendorFilter={vendorFilter}
              groupFilter={groupFilter}
              tagFilter={tagFilter}
              onQuotaTypeChange={setQuotaTypeFilter}
              onEndpointTypeChange={setEndpointTypeFilter}
              onVendorChange={setVendorFilter}
              onGroupChange={setGroupFilter}
              onTagChange={setTagFilter}
              vendors={vendors || []}
              groups={availableGroups}
              groupRatios={groupRatio}
              tags={availableTags}
              models={models || []}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={clearFilters}
              className='hover-scrollbar sticky top-[calc(5rem+var(--top-notice-height,0px))] hidden max-h-[calc(100dvh-6rem-var(--top-notice-height,0px))] self-start overflow-y-auto xl:block'
            />

            <main className='min-w-0 space-y-4'>
              <PricingToolbar
                filteredCount={filteredModels.length}
                totalCount={models?.length}
                sortBy={sortBy}
                onSortChange={setSortBy}
                tokenUnit={tokenUnit}
                onTokenUnitChange={setTokenUnit}
                showRechargePrice={showRechargePrice}
                onRechargePriceChange={setShowRechargePrice}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                modalityFilter={modalityFilter}
                onModalityChange={setModalityFilter}
                quotaTypeFilter={quotaTypeFilter}
                endpointTypeFilter={endpointTypeFilter}
                vendorFilter={vendorFilter}
                groupFilter={groupFilter}
                tagFilter={tagFilter}
                onQuotaTypeChange={setQuotaTypeFilter}
                onEndpointTypeChange={setEndpointTypeFilter}
                onVendorChange={setVendorFilter}
                onGroupChange={setGroupFilter}
                onTagChange={setTagFilter}
                vendors={vendors || []}
                groups={availableGroups}
                groupRatios={groupRatio}
                tags={availableTags}
                models={models || []}
                hasActiveFilters={hasActiveFilters}
                activeFilterCount={activeFilterCount}
                onClearFilters={clearFilters}
              />

              {renderPricingContent()}
            </main>
          </div>

          {selectedModel && (
            <ModelDetailsDrawer
              open={Boolean(selectedModel)}
              onOpenChange={(open) => {
                if (!open) setSelectedModelName(null)
              }}
              model={selectedModel}
              selectedGroup={groupFilter}
              groupRatio={groupRatio || {}}
              usableGroup={usableGroup || {}}
              endpointMap={
                (endpointMap as Record<
                  string,
                  { path?: string; method?: string }
                >) || {}
              }
              autoGroups={autoGroups || []}
              priceRate={priceRate ?? 1}
              usdExchangeRate={usdExchangeRate ?? 1}
              tokenUnit={tokenUnit}
              showRechargePrice={showRechargePrice}
              onTryModel={isPlaygroundVisible ? handleTryModel : undefined}
            />
          )}
        </PageTransition>
      </div>
    </PublicLayout>
  )
}
