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
import { Play } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Dialog } from '@/components/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatTimestamp, formatUseTime } from '@/lib/format'

import { PELICAN_EDITION_META } from '../constants'
import type { PelicanModelItem, PelicanResult } from '../types'
import { PelicanPreview } from './pelican-preview'

type PelicanPreviewDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  model: PelicanModelItem | null
  result: PelicanResult | null
  isRunning: boolean
  onRetest: (model: PelicanModelItem) => void
}

export function PelicanPreviewDialog(props: PelicanPreviewDialogProps) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<'preview' | 'source'>('preview')

  if (!props.model || !props.result) {
    return null
  }

  const model = props.model
  const result = props.result
  const editionMeta = PELICAN_EDITION_META[result.edition]
  const durationLabel = formatUseTime(result.duration_ms / 1000)

  return (
    <Dialog
      open={props.open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setTab('preview')
        }
        props.onOpenChange(nextOpen)
      }}
      title={
        <div className='flex flex-wrap items-center gap-2'>
          <span className='font-mono text-base break-all'>
            {model.model_name}
          </span>
          <Badge variant='secondary'>{t(editionMeta.labelKey)}</Badge>
        </div>
      }
      description={
        <span className='flex flex-wrap items-center gap-x-4 gap-y-1 text-xs'>
          <span>
            {t('Updated')}: {formatTimestamp(result.updated_time)}
          </span>
          <span>
            {t('Duration')}: {durationLabel}
          </span>
        </span>
      }
      contentClassName='sm:max-w-5xl'
      footer={
        <div className='flex w-full flex-wrap items-center justify-between gap-2'>
          <CopyButton
            value={result.html_content}
            variant='outline'
            size='sm'
            tooltip={t('Copy HTML source')}
            successTooltip={t('Copied!')}
          >
            <span>{t('Copy source')}</span>
          </CopyButton>
          <div className='flex items-center gap-2'>
            <Button
              variant='default'
              size='sm'
              disabled={props.isRunning}
              onClick={() => props.onRetest(model)}
            >
              <Play className='size-3.5' aria-hidden='true' />
              {props.isRunning ? t('Generating...') : t('Retest')}
            </Button>
          </div>
        </div>
      }
    >
      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (value === 'preview' || value === 'source') {
            setTab(value)
          }
        }}
      >
        <TabsList className='mb-3'>
          <TabsTrigger value='preview'>{t('Animation preview')}</TabsTrigger>
          <TabsTrigger value='source'>{t('HTML source')}</TabsTrigger>
        </TabsList>
        <TabsContent value='preview'>
          <PelicanPreview
            html={result.html_content}
            title={t('{{model}} pelican animation preview', {
              model: model.model_name,
            })}
            lazy={false}
            className='h-[60vh] min-h-[360px] w-full'
          />
        </TabsContent>
        <TabsContent value='source'>
          <pre className='bg-muted/50 max-h-[60vh] overflow-auto rounded-lg border p-4 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap'>
            <code>{result.html_content}</code>
          </pre>
        </TabsContent>
      </Tabs>
    </Dialog>
  )
}
