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
import { useQuery } from '@tanstack/react-query'
import { FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { CopyButton } from '@/components/copy-button'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { RichContent } from '@/components/rich-content'
import { requireServerSuccess } from '@/lib/server-error-message'

import { getPricingModelDoc } from '../api'

export function ModelDetailsDoc(props: {
  modelName: string
  enabled: boolean
}) {
  const { t } = useTranslation()
  const docQuery = useQuery({
    queryKey: ['pricing-doc', props.modelName],
    queryFn: async () =>
      requireServerSuccess(await getPricingModelDoc(props.modelName)),
    enabled: props.enabled && Boolean(props.modelName),
    staleTime: 5 * 60 * 1000,
    retry: false,
    meta: { errorToast: false },
  })

  if (docQuery.isLoading) {
    return (
      <div className='bg-card/60 rounded-xl border p-4 shadow-sm'>
        <LoadingState />
      </div>
    )
  }

  if (docQuery.isError) {
    return (
      <div className='bg-card/60 rounded-xl border p-4 shadow-sm'>
        <ErrorState
          className='min-h-[220px]'
          title={t('Failed to load parameter documentation')}
          onRetry={() => {
            void docQuery.refetch()
          }}
        />
      </div>
    )
  }

  const doc = docQuery.data?.data?.doc?.trim() ?? ''
  if (!doc) {
    return (
      <div className='bg-card/60 rounded-xl border p-4 shadow-sm'>
        <EmptyState
          className='min-h-[200px]'
          icon={FileText}
          title={t('No parameter documentation')}
        />
      </div>
    )
  }

  return (
    <section
      aria-label={t('Parameter documentation')}
      className='bg-card/60 rounded-xl border p-4 shadow-sm sm:p-5'
    >
      <div className='mb-3 flex items-center justify-end'>
        <CopyButton
          value={doc}
          tooltip={t('Copy Markdown')}
          successTooltip={t('Copied!')}
          variant='outline'
          size='sm'
          className='h-7 gap-1.5 px-2.5 text-xs'
          iconClassName='size-3.5'
        >
          {t('Copy Markdown')}
        </CopyButton>
      </div>
      <RichContent mode='markdown' content={doc} className='text-sm' />
    </section>
  )
}
