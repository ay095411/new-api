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
import { Code2, Eye, FileText, Info, PenLine, Table2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { RichContent } from '@/components/rich-content'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import { MAX_MODEL_DOC_BYTES } from '../../lib/model-form'

export interface ModelDocEditorProps {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

const PARAM_TABLE_SNIPPET = `### 参数说明

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| \`model\` | string | 是 | 模型名称 |
| \`prompt\` | string | 是 | 生成提示词 |
| \`resolution\` | string | 否 | 分辨率，如 \`720p\`、\`1080p\` |
| \`seconds\` | number | 否 | 生成时长（秒） |`

const REQUEST_EXAMPLE_SNIPPET = `### 请求示例

\`\`\`json
{
  "model": "model-name",
  "prompt": "A cinematic scene at sunset",
  "resolution": "1080p",
  "seconds": 5
}
\`\`\``

const NOTES_SNIPPET = `### 注意事项

- 参考素材需使用公网可访问的 HTTPS 链接。
- 未传分辨率时默认使用首项配置。`

export function ModelDocEditor(props: ModelDocEditorProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const [tab, setTab] = useState<'write' | 'preview'>('write')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const byteCount = useMemo(
    () => new TextEncoder().encode(props.value).length,
    [props.value]
  )
  const isOverLimit = byteCount > MAX_MODEL_DOC_BYTES

  const insertSnippet = (snippet: string) => {
    const current = props.value
    const el = textareaRef.current
    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart
      const end = el.selectionEnd ?? start
      const prefix = current.slice(0, start)
      const suffix = current.slice(end)
      const lead = prefix && !prefix.endsWith('\n\n') ? '\n\n' : ''
      const trail = suffix && !suffix.startsWith('\n\n') ? '\n\n' : ''
      const next = `${prefix}${lead}${snippet}${trail}${suffix}`
      props.onChange(next)
      return
    }
    const separator = current.trim() ? '\n\n' : ''
    props.onChange(`${current}${separator}${snippet}`)
  }

  return (
    <div className='border-border/80 bg-background overflow-hidden rounded-lg border'>
      <Tabs
        value={tab}
        onValueChange={(next) => setTab(next as 'write' | 'preview')}
        className='gap-0'
      >
        <div className='border-border/60 bg-muted/30 flex flex-wrap items-center justify-between gap-2 border-b px-2.5 py-1.5'>
          <TabsList className='h-7 p-0.5'>
            <TabsTrigger value='write' className='h-6 gap-1 px-2 text-xs'>
              <PenLine aria-hidden className='size-3' />
              {t('Write')}
            </TabsTrigger>
            <TabsTrigger value='preview' className='h-6 gap-1 px-2 text-xs'>
              <Eye aria-hidden className='size-3' />
              {t('Preview')}
            </TabsTrigger>
          </TabsList>

          {tab === 'write' && (
            <div className='flex flex-wrap items-center gap-1'>
              <Button
                type='button'
                variant='ghost'
                size='xs'
                disabled={props.disabled}
                onClick={() => insertSnippet(PARAM_TABLE_SNIPPET)}
                className='h-6 gap-1 px-2 text-[11px]'
              >
                <Table2 aria-hidden className='size-3' />
                {t('Insert parameter table')}
              </Button>
              <Button
                type='button'
                variant='ghost'
                size='xs'
                disabled={props.disabled}
                onClick={() => insertSnippet(REQUEST_EXAMPLE_SNIPPET)}
                className='h-6 gap-1 px-2 text-[11px]'
              >
                <Code2 aria-hidden className='size-3' />
                {t('Insert request example')}
              </Button>
              <Button
                type='button'
                variant='ghost'
                size='xs'
                disabled={props.disabled}
                onClick={() => insertSnippet(NOTES_SNIPPET)}
                className='h-6 gap-1 px-2 text-[11px]'
              >
                <Info aria-hidden className='size-3' />
                {t('Insert notes')}
              </Button>
            </div>
          )}
        </div>

        <TabsContent value='write' className='m-0 outline-none'>
          <Textarea
            ref={textareaRef}
            value={props.value}
            onChange={(event) => props.onChange(event.target.value)}
            disabled={props.disabled}
            rows={10}
            aria-label={t('Parameter documentation')}
            placeholder={t(
              'Write parameter tables, request examples, and usage notes in Markdown...'
            )}
            className='min-h-[220px] resize-y rounded-none border-0 font-mono text-xs leading-relaxed shadow-none focus-visible:ring-0'
          />
        </TabsContent>

        <TabsContent value='preview' className='m-0 outline-none'>
          <div className='min-h-[220px] max-h-[420px] overflow-y-auto px-4 py-3'>
            {props.value.trim() ? (
              <RichContent
                mode='markdown'
                content={props.value}
                className='text-sm'
              />
            ) : (
              <div className='text-muted-foreground flex min-h-[180px] flex-col items-center justify-center gap-1.5 text-center text-xs'>
                <FileText aria-hidden className='size-5 opacity-50' />
                <span>{t('No documentation yet. Switch to Write to add parameter details.')}</span>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <div className='border-border/60 bg-muted/20 flex items-center justify-between gap-2 border-t px-3 py-1.5 text-[11px]'>
        <span className='text-muted-foreground'>
          {t('Supports Markdown tables, code blocks, and links.')}
        </span>
        <span
          className={cn(
            'shrink-0 font-mono tabular-nums',
            isOverLimit ? 'text-destructive font-medium' : 'text-muted-foreground'
          )}
        >
          {formatNumber(byteCount, locale)} /{' '}
          {formatNumber(MAX_MODEL_DOC_BYTES, locale)} B
        </span>
      </div>
    </div>
  )
}
