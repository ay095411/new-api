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
import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { buttonVariants } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePricingData } from '@/features/pricing/hooks/use-pricing-data'
import { useStatus } from '@/hooks/use-status'
import { resolveGatewayBaseUrl } from '@/lib/gateway-base-url'

import { usePricingModuleAccess } from '../../hooks'
import { pickFeaturedModels } from '../../lib/featured-models'

type TabId = 'rest' | 'sdk' | 'anthropic' | 'clients'

interface HowItWorksProps {
  isAuthenticated?: boolean
}

export function HowItWorks(props: HowItWorksProps) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const { dataAvailable } = usePricingModuleAccess()
  const { models, modelOrder } = usePricingData(dataAvailable)
  const docsUrl =
    (status?.docs_link as string | undefined) || 'https://docs.newapi.pro'
  const [activeTab, setActiveTab] = useState<TabId>('rest')

  const baseUrl = useMemo(() => resolveGatewayBaseUrl(status), [status])
  const sampleModel = useMemo(() => {
    const [featured] = pickFeaturedModels(models, modelOrder, 1)
    return featured?.model_name ?? 'gpt-4o-mini'
  }, [modelOrder, models])

  const steps = [
    {
      num: '01',
      title: t('Create an API key'),
      desc: t(
        'Generate keys per group in the console. One balance covers every model and protocol.'
      ),
    },
    {
      num: '02',
      title: t('Point your base URL at the gateway'),
      desc: t(
        'Swap the base URL and keep your existing SDK. Pick any model ID from the model square.'
      ),
    },
    {
      num: '03',
      title: t('Ship and monitor usage'),
      desc: t(
        'Track real-time status, billing breakdown and per-channel health from the dashboard.'
      ),
    },
  ]

  const tabs: { id: TabId; label: string; code: string }[] = [
    {
      id: 'rest',
      label: t('REST API'),
      code: `curl -X POST ${baseUrl}/v1/chat/completions \\
  -H "Authorization: Bearer sk-your-api-key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${sampleModel}",
    "stream": true,
    "messages": [
      { "role": "user", "content": "Hello" }
    ]
  }'`,
    },
    {
      id: 'sdk',
      label: t('OpenAI SDK'),
      code: `from openai import OpenAI

client = OpenAI(
    base_url="${baseUrl}/v1",
    api_key="sk-your-api-key",
)

stream = client.chat.completions.create(
    model="${sampleModel}",
    messages=[{"role": "user", "content": "Hello"}],
    stream=True,
)`,
    },
    {
      id: 'anthropic',
      label: t('Anthropic'),
      code: `curl -X POST ${baseUrl}/v1/messages \\
  -H "x-api-key: sk-your-api-key" \\
  -H "anthropic-version: 2023-06-01" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${sampleModel}",
    "max_tokens": 1024,
    "messages": [
      { "role": "user", "content": "Hello" }
    ]
  }'`,
    },
    {
      id: 'clients',
      label: t('Compatible clients'),
      code: `# Any OpenAI-compatible client works.
# Set these two values and go:

BASE_URL = ${baseUrl}/v1
API_KEY  = sk-your-api-key

# Works with Cherry Studio, CC Switch,
# LobeChat, NextChat, Cursor and more.`,
    },
  ]

  const actionClassName =
    'h-auto min-h-10 max-w-full rounded-full px-5 py-2 text-center text-sm font-medium whitespace-normal wrap-anywhere'
  const primaryClassName = buttonVariants({
    className: `sky-primary bg-foreground text-background hover:bg-foreground/90 ${actionClassName}`,
  })
  const outlineClassName = buttonVariants({
    variant: 'outline',
    className: `border-border/80 ${actionClassName}`,
  })
  const activeCode = tabs.find((tab) => tab.id === activeTab)?.code ?? ''

  return (
    <section className='home-quickstart relative z-10 px-5 py-12 md:py-16'>
      <div className='mx-auto max-w-6xl'>
        <div className='border-border/70 bg-card rounded-3xl border p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_24px_60px_-48px_rgba(16,24,40,0.35)] sm:p-7 md:p-9'>
          <div className='grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12'>
            <div className='flex min-w-0 flex-col wrap-anywhere'>
              <p className='text-primary flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] uppercase'>
                <span aria-hidden className='bg-primary/60 h-px w-4' />
                {t('Quickstart')}
              </p>
              <h2 className='mt-2 text-[clamp(1.5rem,2.6vw,2rem)] leading-tight font-bold tracking-tight'>
                {t('Integrate in three steps')}
              </h2>
              <p className='text-muted-foreground mt-3 max-w-md text-sm leading-relaxed'>
                {t(
                  'Compatible with native REST calls, downstream API relays and mainstream creative clients.'
                )}
              </p>

              <ol className='relative mt-6 flex flex-col gap-5'>
                {steps.map((step, index) => (
                  <li key={step.num} className='relative flex gap-3.5'>
                    {index < steps.length - 1 && (
                      <span
                        aria-hidden
                        className='bg-border/70 absolute top-7 bottom-[-14px] left-[13px] w-px'
                      />
                    )}
                    <span className='step-number text-foreground border-border/80 bg-muted/50 relative z-10 mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border font-mono text-[10.5px] font-semibold tabular-nums'>
                      {step.num}
                    </span>
                    <div className='min-w-0 pt-0.5'>
                      <p className='text-[13.5px] font-semibold tracking-tight'>
                        {step.title}
                      </p>
                      <p className='text-muted-foreground mt-1 text-[12.5px] leading-relaxed'>
                        {step.desc}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className='mt-7 flex flex-wrap items-center gap-2.5'>
                {/*
                  Signing up is the real first step for a visitor without a
                  session; sending them to the protected key page would only
                  bounce them through the sign-in form.
                */}
                {props.isAuthenticated ? (
                  <>
                    <Link className={primaryClassName} to='/keys'>
                      {t('Create API Key')}
                    </Link>
                    <Link
                      className={outlineClassName}
                      to='/playground'
                      search={{ model: sampleModel }}
                    >
                      {t('Try in Playground')}
                    </Link>
                  </>
                ) : (
                  <Link className={primaryClassName} to='/sign-up'>
                    {t('Get Started')}
                  </Link>
                )}
                <a
                  className={outlineClassName}
                  href={docsUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  {t('Read API Docs')}
                </a>
              </div>
            </div>

            <Tabs
              value={activeTab}
              onValueChange={setActiveTab}
              className='@container/code min-w-0 gap-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0b1018] text-slate-300 shadow-[0_20px_50px_-30px_rgba(2,6,23,0.75)]'
            >
              <div className='flex items-center justify-between gap-2 border-b border-white/8 p-2 @max-md/code:flex-col'>
                <TabsList
                  activateOnFocus
                  aria-label={t('Quickstart')}
                  className='grid w-full min-w-0 grid-cols-2 gap-1 bg-transparent p-0 group-data-horizontal/tabs:h-auto @md/code:flex @md/code:flex-wrap @md/code:justify-start'
                >
                  {tabs.map((tab) => (
                    <TabsTrigger
                      key={tab.id}
                      value={tab.id}
                      className='h-auto min-h-8 flex-none rounded-xl px-2 py-1 text-[11px] wrap-anywhere whitespace-normal text-slate-300 transition-colors hover:text-white data-active:bg-white data-active:text-slate-900 motion-reduce:transition-none dark:text-slate-300 dark:hover:text-white dark:data-active:bg-white dark:data-active:text-slate-900'
                    >
                      {tab.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
                <CopyButton
                  value={activeCode}
                  tooltip={t('Copy code')}
                  variant='ghost'
                  size='sm'
                  iconClassName='size-3.5 text-slate-400'
                  className='size-8 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white @max-md/code:w-full @max-md/code:bg-white/5'
                >
                  <span className='text-xs @md/code:hidden'>
                    {t('Copy code')}
                  </span>
                </CopyButton>
              </div>
              {tabs.map((tab) => (
                <TabsContent
                  key={tab.id}
                  value={tab.id}
                  className='hover-scrollbar min-h-[256px] overflow-x-auto p-4 font-mono text-xs leading-relaxed text-slate-200 focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-inset data-ending-style:hidden'
                >
                  <pre className='wrap-anywhere whitespace-pre-wrap'>
                    <code>{tab.code}</code>
                  </pre>
                </TabsContent>
              ))}
            </Tabs>
          </div>
        </div>
      </div>
    </section>
  )
}
