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
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Label } from '@/components/ui/label'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import { getImageLog } from '../../api'
import { AuditDetailValue } from '../../audit/components/audit-detail-value'
import type { ImageLogData } from '../../types'
import { ImageDialog } from './image-dialog'

function ImageDetailRows(props: {
  entries: Array<{ label: string; value: unknown; copyable?: boolean }>
}) {
  const { t } = useTranslation()
  const rows = props.entries.filter(
    (entry) =>
      entry.value !== null && entry.value !== undefined && entry.value !== ''
  )
  if (rows.length === 0) return null

  return (
    <div className='space-y-1.5'>
      {rows.map((entry) => {
        let text = String(entry.value)
        if (typeof entry.value === 'boolean') {
          text = entry.value ? t('Yes') : t('No')
        }
        return (
          <div
            key={entry.label}
            className='grid min-w-0 grid-cols-[minmax(6rem,8.5rem)_minmax(0,1fr)] gap-2 text-xs sm:grid-cols-[minmax(8.5rem,10.5rem)_minmax(0,1fr)] sm:gap-3'
          >
            <span className='text-muted-foreground min-w-0 wrap-anywhere'>
              {entry.label}
            </span>
            <AuditDetailValue
              label={entry.label}
              value={text}
              copyable={entry.copyable}
            />
          </div>
        )
      })}
    </div>
  )
}

function CollapsibleImageSection(props: {
  label: string
  summary?: ReactNode
  defaultOpen?: boolean
  headerAction?: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(props.defaultOpen ?? false)

  return (
    <Collapsible open={open} onOpenChange={setOpen} className='min-w-0 space-y-1.5'>
      <div className='bg-muted/30 flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-2'>
        <div className='flex min-w-0 flex-1 flex-wrap items-center gap-2'>
          <Label className='shrink-0 text-xs font-semibold'>{props.label}</Label>
          {props.summary}
        </div>
        <div className='flex shrink-0 items-center gap-1'>
          {props.headerAction}
          <CollapsibleTrigger
            render={
              <Button
                variant='ghost'
                size='sm'
                className='h-6 gap-1 px-2 text-xs'
              />
            }
          >
            {open ? (
              <ChevronDown className='size-3.5' aria-hidden='true' />
            ) : (
              <ChevronRight className='size-3.5' aria-hidden='true' />
            )}
            <span>{open ? t('Collapse') : t('Expand')}</span>
          </CollapsibleTrigger>
        </div>
      </div>
      <CollapsibleContent>
        <div className='bg-muted/20 min-w-0 space-y-2.5 overflow-hidden rounded-md border p-2.5 max-sm:p-2'>
          {props.children}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

function ImageResult(props: {
  image: ImageLogData['images'][number]
  requestPrompt: string
}) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const src = props.image.preview
  const isLink = src && /^https:\/\//i.test(src) && URL.canParse(src)
  const safePreview =
    src && (isLink || /^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(src))

  // Providers frequently echo the input prompt verbatim in revised_prompt.
  const revisedPrompt = props.image.revised_prompt?.trim() ?? ''
  const showRevisedPrompt =
    Boolean(revisedPrompt) && revisedPrompt !== props.requestPrompt.trim()

  return (
    <figure className='flex min-w-0 flex-col gap-1.5'>
      {safePreview && !failed ? (
        <>
          <Button
            variant='outline'
            className='h-auto min-h-20 w-full overflow-hidden p-0'
            aria-label={`${t('Click to view image')} ${formatNumber(props.image.position, locale)}`}
            aria-haspopup='dialog'
            onClick={() => setOpen(true)}
          >
            <img
              src={src}
              alt={t('Generated image')}
              referrerPolicy='no-referrer'
              loading='lazy'
              className='max-h-48 w-full object-contain'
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
      <figcaption className='text-muted-foreground space-y-1 text-xs'>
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
        {showRevisedPrompt && (
          <div className='space-y-1 rounded-md border bg-background/70 p-2'>
            <div className='text-muted-foreground font-medium'>
              {t('Revised prompt')}
            </div>
            <div className='max-h-24 overflow-y-auto'>
              <AuditDetailValue
                label={t('Revised prompt')}
                value={revisedPrompt}
                copyable
              />
            </div>
          </div>
        )}
      </figcaption>
    </figure>
  )
}

export function ImageLogDetails(props: { requestId: string; userId: number }) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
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
  const requestPrompt = typeof prompt === 'string' ? prompt : ''
  const parameterEntries = Object.entries(parameters).filter(
    ([, value]) => value !== null && value !== undefined && value !== ''
  )
  const responseStatus = data.response.status
  const imageCount = data.images.length
  const totalTokensRaw = data.response['usage.total_tokens']
  const totalTokens =
    totalTokensRaw !== undefined && totalTokensRaw !== null && totalTokensRaw !== ''
      ? String(totalTokensRaw)
      : ''

  let imageCountLabel = ''
  if (imageCount === 1) {
    imageCountLabel = t('{{count}} image', {
      count: formatNumber(imageCount, locale),
    })
  } else if (imageCount > 1) {
    imageCountLabel = t('{{count}} images', {
      count: formatNumber(imageCount, locale),
    })
  }

  return (
    <>
      <CollapsibleImageSection
        label={t('Request parameters')}
        summary={
          <>
            {requestPrompt && (
              <Badge
                variant='secondary'
                className='rounded-full px-2 py-0 text-[11px] font-normal'
              >
                {t('{{count}} chars', {
                  count: formatNumber(requestPrompt.length, locale),
                })}
              </Badge>
            )}
            {parameterEntries.length > 0 && (
              <Badge
                variant='outline'
                className='text-muted-foreground rounded-full px-2 py-0 text-[11px] font-normal'
              >
                {t('{{count}} params', {
                  count: formatNumber(parameterEntries.length, locale),
                })}
              </Badge>
            )}
          </>
        }
        headerAction={
          requestPrompt ? (
            <CopyButton
              value={requestPrompt}
              className='size-6'
              iconClassName='size-3'
              tooltip={t('Copy prompt')}
              aria-label={t('Copy {{field}}', { field: 'prompt' })}
            />
          ) : null
        }
      >
        {requestPrompt && (
          <div className='space-y-1'>
            <div className='text-muted-foreground text-xs'>prompt</div>
            <div className='bg-background/70 max-h-40 overflow-y-auto rounded-md border p-2'>
              <AuditDetailValue label='prompt' value={requestPrompt} copyable />
            </div>
          </div>
        )}
        <ImageDetailRows
          entries={parameterEntries.map(([label, value]) => ({
            label,
            value,
          }))}
        />
      </CollapsibleImageSection>

      <CollapsibleImageSection
        label={t('Response summary')}
        summary={
          <>
            {responseStatus !== undefined && responseStatus !== null && (
              <Badge
                variant='secondary'
                className='rounded-full px-2 py-0 text-[11px] font-normal'
              >
                HTTP {String(responseStatus)}
              </Badge>
            )}
            {imageCountLabel && (
              <Badge
                variant='outline'
                className='text-muted-foreground rounded-full px-2 py-0 text-[11px] font-normal'
              >
                {imageCountLabel}
              </Badge>
            )}
            {totalTokens && (
              <Badge
                variant='outline'
                className='text-muted-foreground rounded-full px-2 py-0 text-[11px] font-normal tabular-nums'
              >
                {totalTokens} tokens
              </Badge>
            )}
          </>
        }
      >
        <ImageDetailRows
          entries={Object.entries(data.response).map(([label, value]) => ({
            label,
            value,
          }))}
        />
        {data.images.length > 0 ? (
          <div
            className={cn(
              'grid min-w-0 grid-cols-1 gap-3 pt-1',
              data.images.length > 1 && 'sm:grid-cols-2'
            )}
          >
            {data.images.map((image) => (
              <ImageResult
                key={image.position}
                image={image}
                requestPrompt={requestPrompt}
              />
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
      </CollapsibleImageSection>
    </>
  )
}
