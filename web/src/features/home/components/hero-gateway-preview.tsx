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
import { ArrowRight, CheckCircle2, Radio, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePricingData } from '@/features/pricing/hooks/use-pricing-data'
import { useStatus } from '@/hooks/use-status'
import { resolveGatewayBaseUrl } from '@/lib/gateway-base-url'
import { getLobeIcon } from '@/lib/lobe-icon'

import { usePricingModuleAccess } from '../hooks'
import { pickFeaturedModels } from '../lib/featured-models'

type ProtocolId = 'openai' | 'anthropic' | 'gemini'

export function HeroGatewayPreview() {
  const { t } = useTranslation()
  const { status } = useStatus()
  const { dataAvailable } = usePricingModuleAccess()
  const { models, modelOrder } = usePricingData(dataAvailable)
  const [protocol, setProtocol] = useState<ProtocolId>('openai')

  const baseUrl = useMemo(() => resolveGatewayBaseUrl(status), [status])
  const liveModel = useMemo(() => {
    const [featured] = pickFeaturedModels(models, modelOrder, 1)
    return featured?.model_name
  }, [modelOrder, models])

  const presets = useMemo(() => {
    const openaiModel = liveModel ?? 'gpt-4o'
    const anthropicModel = liveModel ?? 'claude-sonnet-4'
    const geminiModel = liveModel ?? 'gemini-2.5-pro'

    return [
      {
        id: 'openai' as const,
        label: 'OpenAI',
        icon: getLobeIcon('OpenAI', 13),
        endpoint: '/v1/chat/completions',
        targetName: 'OpenAI',
        code: `curl ${baseUrl}/v1/chat/completions \\
  -H "Authorization: Bearer sk-your-api-key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${openaiModel}",
    "stream": true,
    "messages": [{ "role": "user", "content": "Hello" }]
  }'`,
      },
      {
        id: 'anthropic' as const,
        label: 'Anthropic',
        icon: getLobeIcon('Claude.Color', 13),
        endpoint: '/v1/messages',
        targetName: 'Anthropic',
        code: `curl ${baseUrl}/v1/messages \\
  -H "x-api-key: sk-your-api-key" \\
  -H "anthropic-version: 2023-06-01" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${anthropicModel}",
    "max_tokens": 1024,
    "messages": [{ "role": "user", "content": "Hello" }]
  }'`,
      },
      {
        id: 'gemini' as const,
        label: 'Gemini',
        icon: getLobeIcon('Gemini.Color', 13),
        endpoint: `/v1beta/models/${geminiModel}:generateContent`,
        targetName: 'Gemini',
        code: `curl ${baseUrl}/v1beta/models/${geminiModel}:generateContent \\
  -H "x-goog-api-key: sk-your-api-key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "contents": [{ "parts": [{ "text": "Hello" }] }]
  }'`,
      },
    ]
  }, [baseUrl, liveModel])

  const activePreset =
    presets.find((item) => item.id === protocol) ?? presets[0]

  return (
    <Tabs
      value={protocol}
      onValueChange={setProtocol}
      className='border-border/80 bg-card/90 dark:bg-card/80 @container/preview relative min-w-0 gap-0 overflow-hidden rounded-2xl border shadow-[0_24px_64px_-32px_rgba(15,23,42,0.22)] backdrop-blur-md dark:shadow-[0_24px_64px_-32px_rgba(0,0,0,0.65)]'
    >
      {/* Window bar */}
      <div className='border-border/60 bg-muted/45 flex items-center justify-between gap-2 border-b px-3.5 py-2.5 @max-sm/preview:flex-col @max-sm/preview:items-stretch @max-sm/preview:px-2'>
        <div className='flex min-w-0 flex-1 items-center gap-2'>
          <span className='relative flex size-2 shrink-0' aria-hidden>
            <span className='absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-70 motion-reduce:hidden' />
            <span className='relative inline-flex size-2 rounded-full bg-emerald-500' />
          </span>
          <span className='text-foreground truncate text-[12px] font-semibold tracking-tight'>
            {t('Gateway')}
          </span>
        </div>

        <TabsList
          activateOnFocus
          aria-label={t('Protocol')}
          className='bg-background/80 border-border/60 shrink-0 gap-0.5 rounded-lg border p-0.5 group-data-horizontal/tabs:h-9 @max-sm/preview:w-full'
        >
          {presets.map((item) => (
            <TabsTrigger
              key={item.id}
              value={item.id}
              className='text-muted-foreground data-active:bg-foreground data-active:text-background dark:data-active:bg-foreground dark:data-active:text-background gap-1 px-2 text-xs transition-colors motion-reduce:transition-none @max-xs/preview:px-0.5 @max-xs/preview:text-[11px]'
            >
              <span aria-hidden className='shrink-0 @max-xs/preview:hidden'>
                {item.icon}
              </span>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>

      {/* Request terminal */}
      <div className='relative bg-[#0b1018] text-slate-200'>
        <div className='flex items-center justify-between gap-2 border-b border-white/8 px-3.5 py-1.5'>
          <div className='flex min-w-0 flex-1 items-center gap-1.5' aria-hidden>
            <span className='size-2 shrink-0 rounded-full bg-white/15' />
            <span className='size-2 shrink-0 rounded-full bg-white/15' />
            <span className='size-2 shrink-0 rounded-full bg-white/15' />
            <span
              className='ml-1.5 min-w-0 truncate font-mono text-[10px] text-slate-400'
              title={`POST ${activePreset.endpoint}`}
            >
              POST {activePreset.endpoint}
            </span>
          </div>
          <CopyButton
            value={activePreset.code}
            tooltip={t('Copy code')}
            variant='ghost'
            size='sm'
            iconClassName='size-3.5 text-slate-400'
            className='size-8 shrink-0 rounded-md px-1.5 hover:bg-white/10'
          />
        </div>
        {presets.map((item) => (
          <TabsContent
            key={item.id}
            value={item.id}
            className='hover-scrollbar min-h-[186px] overflow-x-auto px-4 py-3.5 font-mono text-xs leading-relaxed text-slate-200 focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-inset data-ending-style:hidden'
          >
            <pre className='wrap-anywhere whitespace-pre-wrap'>
              <code>{item.code}</code>
            </pre>
          </TabsContent>
        ))}
      </div>

      {/* Live routing strip */}
      <div className='border-border/60 bg-muted/25 flex flex-wrap items-center justify-between gap-2 border-t px-3.5 py-2.5'>
        <div className='flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] wrap-anywhere'>
          <span className='border-border/60 bg-background/90 text-muted-foreground rounded-md border px-2 py-0.5 font-mono'>
            {t('Client')}
          </span>
          <ArrowRight
            aria-hidden
            className='text-muted-foreground/60 size-3 shrink-0'
          />
          <span className='border-primary/30 bg-primary/10 text-primary rounded-md border px-2 py-0.5 font-mono font-medium'>
            {protocol === 'gemini' ? '/v1beta' : '/v1'}
          </span>
          <ArrowRight
            aria-hidden
            className='text-muted-foreground/60 size-3 shrink-0'
          />
          <span className='border-border/60 bg-background/90 text-foreground inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono font-medium'>
            <span aria-hidden>{activePreset.icon}</span>
            {t('Upstream')}
          </span>
        </div>

        <div className='flex flex-wrap items-center gap-1.5 text-[10.5px]'>
          <span className='inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 font-mono font-medium text-emerald-600 dark:text-emerald-400'>
            <CheckCircle2 aria-hidden className='size-2.5' />
            200 OK
          </span>
          <span className='bg-background/80 border-border/60 text-muted-foreground inline-flex items-center gap-1 rounded-full border px-2 py-0.5'>
            <Radio aria-hidden className='size-2.5 text-sky-500' />
            {t('Streaming')}
          </span>
          <span className='bg-background/80 border-border/60 text-muted-foreground inline-flex items-center gap-1 rounded-full border px-2 py-0.5'>
            <ShieldCheck aria-hidden className='size-2.5 text-emerald-500' />
            {t('Auto Failover')}
          </span>
        </div>
      </div>
    </Tabs>
  )
}
