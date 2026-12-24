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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import { getImageLog } from '../../api'
import { AuditDetailFields } from '../../audit/components/audit-detail-fields'
import { AuditDetailValue } from '../../audit/components/audit-detail-value'
import type { ImageLogData } from '../../types'
import { ImageDialog } from './image-dialog'
import { DetailSection } from './log-detail-layout'

function ImageResult(props: { image: ImageLogData['images'][number] }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const src = props.image.preview
  const isLink = src && /^https:\/\//i.test(src) && URL.canParse(src)
  const safePreview =
    src && (isLink || /^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(src))

  return (
    <figure className='flex min-w-0 flex-col gap-1.5'>
      {safePreview && !failed ? (
        <>
          <Button
            variant='outline'
            className='h-auto min-h-24 w-full overflow-hidden p-0'
            aria-label={`${t('Click to view image')} ${formatNumber(props.image.position)}`}
            aria-haspopup='dialog'
            onClick={() => setOpen(true)}
          >
            <img
              src={src}
              alt={t('Generated image')}
              referrerPolicy='no-referrer'
              loading='lazy'
              className='max-h-64 w-full object-contain'
              onError={() => setFailed(true)}
            />
          </Button>
          {open && (
            <ImageDialog
              imageUrl={src}
              showUrl={false}
              open={open}
              onOpenChange={setOpen}
            />
          )}
        </>
      ) : (
        <p className='text-muted-foreground rounded-md border border-dashed p-3 text-center text-xs'>
          {failed ? t('Failed to load image') : t('Preview unavailable')}
        </p>
      )}
      <figcaption className='text-muted-foreground text-xs'>
        <div className='flex min-w-0 items-center gap-1'>
          <span className='font-mono'>{props.image.format}</span>
          {isLink && (
            <>
              <span className='min-w-0 flex-1 truncate'>
                {src.split(/[?#]/, 1)[0]}
              </span>
              <CopyButton
                value={src}
                className='size-6'
                tooltip={t('Copy URL')}
              />
            </>
          )}
        </div>
        {props.image.revised_prompt && (
          <>
            <span>{t('Revised prompt')}</span>
            <AuditDetailValue
              label={t('Revised prompt')}
              value={props.image.revised_prompt}
              copyable
            />
          </>
        )}
      </figcaption>
    </figure>
  )
}

export function ImageLogDetails(props: { requestId: string; userId: number }) {
  const { t } = useTranslation()
  const query = useQuery({
    queryKey: ['usage-logs', 'image', props.userId, props.requestId],
    queryFn: () => getImageLog(props.requestId, props.userId),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    meta: { errorToast: false },
  })

  if (query.isPending) {
    return <LoadingState size='sm' inline message={t('Loading...')} />
  }
  if (query.isError) {
    return (
      <ErrorState
        className='min-h-0 p-3'
        title={t('Failed to load image details')}
        onRetry={() => void query.refetch()}
      />
    )
  }
  const data = query.data
  if (!data) {
    return (
      <p className='text-muted-foreground text-xs'>
        {t('Image details were not saved or have expired.')}
      </p>
    )
  }
  const { prompt, ...parameters } = data.request
  return (
    <>
      <DetailSection label={t('Request parameters')}>
        <AuditDetailFields
          fields={[
            { label: 'prompt', value: prompt, copyable: true },
            ...Object.entries(parameters).map(([label, value]) => ({
              label,
              value,
            })),
          ]}
        />
      </DetailSection>
      <DetailSection label={t('Response summary')}>
        <AuditDetailFields
          fields={Object.entries(data.response).map(([label, value]) => ({
            label,
            value,
          }))}
        />
        {data.images.length > 0 ? (
          <div
            className={cn(
              'grid min-w-0 grid-cols-1 gap-3 pt-2',
              data.images.length > 1 && 'sm:grid-cols-2'
            )}
          >
            {data.images.map((image) => (
              <ImageResult key={image.position} image={image} />
            ))}
          </div>
        ) : (
          <p className='text-muted-foreground text-xs'>
            {t('Preview unavailable')}
          </p>
        )}
        {data.truncated && (
          <p className='text-muted-foreground pt-1 text-xs'>
            {t('Only part of the image response was retained.')}
          </p>
        )}
      </DetailSection>
    </>
  )
}
