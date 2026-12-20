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
import { Activity, ArrowRight, Layers, Receipt, Waypoints } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { getLobeIcon } from '@/lib/lobe-icon'
import { cn } from '@/lib/utils'

interface Capability {
  id: string
  spanClassName: string
  icon: ReactNode
  iconClassName: string
  tag: string
  tagClassName: string
  title: string
  desc: string
  visual: ReactNode
}

function CapabilityCard(props: { capability: Capability }) {
  const { capability } = props

  return (
    <div
      className={cn(
        'hover:border-foreground/15 border-border/70 bg-card flex flex-col justify-between gap-4 rounded-2xl border p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors duration-200',
        capability.spanClassName
      )}
    >
      <div>
        <div className='flex items-start justify-between gap-2.5'>
          <div
            aria-hidden
            className={cn(
              'flex size-8.5 shrink-0 items-center justify-center rounded-lg',
              capability.iconClassName
            )}
          >
            {capability.icon}
          </div>
          <span
            className={cn(
              'min-w-0 wrap-anywhere rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium',
              capability.tagClassName
            )}
          >
            {capability.tag}
          </span>
        </div>

        <h3 className='mt-4 text-[15.5px] font-semibold tracking-tight'>
          {capability.title}
        </h3>
        <p className='text-muted-foreground mt-1.5 text-[13px] leading-relaxed'>
          {capability.desc}
        </p>
      </div>

      {capability.visual}
    </div>
  )
}

export function Features() {
  const { t } = useTranslation()

  const capabilities: Capability[] = [
    {
      id: 'unified',
      spanClassName: 'md:col-span-7',
      icon: <Waypoints className='size-4' strokeWidth={1.8} />,
      iconClassName: 'bg-foreground text-background',
      tag: t('Unified /v1 endpoint'),
      tagClassName:
        'border-blue-500/20 bg-blue-500/8 text-blue-600 dark:border-blue-400/25 dark:bg-blue-400/10 dark:text-blue-300',
      title: t('Switch models with one field'),
      desc: t(
        'One OpenAI-compatible interface covers chat, responses, embeddings, images and task models — change only the model field to route across channels.'
      ),
      visual: (
        <div
          aria-hidden
          className='border-border/60 bg-muted/35 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5'
        >
          <div className='flex items-center gap-1.5 font-mono text-[11px]'>
            <span className='border-border/70 bg-background text-muted-foreground rounded-md border px-2 py-1'>
              POST /v1
            </span>
            <ArrowRight className='text-muted-foreground/60 size-3.5 shrink-0' />
            <span className='border-primary/30 bg-primary/10 text-primary rounded-md border px-2 py-1 font-medium'>
              &quot;model&quot;: ...
            </span>
          </div>
          <div className='flex flex-wrap items-center gap-1.5 text-[11px]'>
            {[
              t('Chat'),
              t('Response'),
              t('Embeddings'),
              t('Image'),
              t('Video'),
            ].map((item) => (
              <span
                key={item}
                className='border-border/60 bg-background/85 text-muted-foreground rounded-md border px-2 py-0.5 font-medium'
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      ),
    },
    {
      id: 'health',
      spanClassName: 'md:col-span-5',
      icon: <Activity className='size-4' strokeWidth={1.8} />,
      iconClassName:
        'bg-sky-500/10 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300',
      tag: t('Live channel health'),
      tagClassName:
        'border-sky-500/20 bg-sky-500/8 text-sky-600 dark:border-sky-400/25 dark:bg-sky-400/10 dark:text-sky-300',
      title: t('Channel health and automatic failover'),
      desc: t(
        'Weights, priorities, retries and automatic channel disabling keep requests flowing when an upstream degrades.'
      ),
      visual: (
        <div
          aria-hidden
          className='border-border/60 bg-muted/35 flex flex-col gap-1.5 rounded-xl border p-2.5'
        >
          <div className='border-border/50 bg-background/85 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]'>
            <span className='flex items-center gap-1.5 font-medium'>
              <span className='size-1.5 rounded-full bg-emerald-500' />
              {t('Primary')}
            </span>
            <span className='flex items-center gap-2 font-mono text-[10.5px] text-emerald-600 dark:text-emerald-400'>
              <span>99.9%</span>
              <span className='flex h-2.5 items-center gap-0.5'>
                <span className='h-full w-1 rounded-[1px] bg-emerald-500' />
                <span className='h-full w-1 rounded-[1px] bg-emerald-500' />
                <span className='h-full w-1 rounded-[1px] bg-emerald-500' />
                <span className='h-full w-1 rounded-[1px] bg-emerald-500' />
              </span>
            </span>
          </div>
          <div className='border-border/50 bg-background/70 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]'>
            <span className='text-muted-foreground flex items-center gap-1.5 font-medium'>
              <span className='size-1.5 rounded-full bg-sky-500' />
              {t('Standby')}
            </span>
            <span className='text-muted-foreground font-mono text-[10.5px]'>
              {t('Auto Failover')}
            </span>
          </div>
        </div>
      ),
    },
    {
      id: 'billing',
      spanClassName: 'md:col-span-5',
      icon: <Receipt className='size-4' strokeWidth={1.8} />,
      iconClassName:
        'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-300',
      tag: t('Billing you can audit'),
      tagClassName:
        'border-emerald-500/20 bg-emerald-500/8 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300',
      title: t('Transparent, usage-based billing'),
      desc: t(
        'Per-token, per-request and dynamic expressions settled on actual usage, with group ratios visible before you spend.'
      ),
      visual: (
        <div
          aria-hidden
          className='border-border/60 bg-muted/25 @container overflow-hidden rounded-xl border'
        >
          <div className='divide-border/50 bg-background/80 grid grid-cols-1 divide-y text-left wrap-anywhere @xs:grid-cols-3 @xs:divide-x @xs:divide-y-0'>
            <div className='flex items-center justify-between gap-2 px-2.5 py-2 @xs:block'>
              <div className='text-muted-foreground text-[10px]'>
                {t('Token-based')}
              </div>
              <div className='text-foreground text-right font-mono text-[11px] font-semibold @xs:mt-0.5 @xs:text-left'>
                {t('Usage')}
              </div>
            </div>
            <div className='flex items-center justify-between gap-2 px-2.5 py-2 @xs:block'>
              <div className='text-muted-foreground text-[10px]'>
                {t('Per Request')}
              </div>
              <div className='text-foreground text-right font-mono text-[11px] font-semibold @xs:mt-0.5 @xs:text-left'>
                {t('Dynamic Pricing')}
              </div>
            </div>
            <div className='flex items-center justify-between gap-2 px-2.5 py-2 @xs:block'>
              <div className='text-muted-foreground text-[10px]'>
                {t('Group Ratio')}
              </div>
              <div className='text-right font-mono text-[11px] font-semibold text-emerald-600 @xs:mt-0.5 @xs:text-left dark:text-emerald-400'>
                x1.0
              </div>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'coverage',
      spanClassName: 'md:col-span-7',
      icon: <Layers className='size-4' strokeWidth={1.8} />,
      iconClassName:
        'bg-blue-500/10 text-blue-600 dark:bg-blue-400/15 dark:text-blue-300',
      tag: t('Full protocol coverage'),
      tagClassName:
        'border-border/70 bg-muted/60 text-muted-foreground dark:bg-muted/40',
      title: t('Every protocol, every modality'),
      desc: t(
        'OpenAI, Anthropic and Gemini compatible routes, with text, image, audio and task endpoints behind the same key and the same billing.'
      ),
      visual: (
        <div
          aria-hidden
          className='border-border/60 bg-muted/35 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5'
        >
          <div className='flex flex-wrap items-center gap-1.5'>
            {[
              { label: 'OpenAI', icon: 'OpenAI' },
              { label: 'Anthropic', icon: 'Claude.Color' },
              { label: 'Gemini', icon: 'Gemini.Color' },
              { label: 'DeepSeek', icon: 'DeepSeek.Color' },
            ].map((item) => (
              <span
                key={item.label}
                className='border-border/60 bg-background/90 text-foreground inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium'
              >
                {getLobeIcon(item.icon, 13)}
                <span>{item.label}</span>
              </span>
            ))}
          </div>
          <div className='flex flex-wrap items-center gap-1.5 text-[10.5px]'>
            {[t('Image'), t('Audio'), t('Video')].map((modality) => (
              <span
                key={modality}
                className='bg-background/70 text-muted-foreground rounded-full px-2 py-0.5 font-medium'
              >
                {modality}
              </span>
            ))}
          </div>
        </div>
      ),
    },
  ]

  return (
    <section className='home-capabilities relative z-10 px-5 py-12 md:py-16'>
      <div className='mx-auto max-w-6xl'>
        <div className='mb-6 flex flex-col gap-3 md:mb-8 md:flex-row md:items-end md:justify-between md:gap-12'>
          <div>
            <p className='text-primary flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] uppercase'>
              <span aria-hidden className='bg-primary/60 h-px w-4' />
              {t('Platform capabilities')}
            </p>
            <h2 className='mt-2 text-[clamp(1.5rem,2.6vw,2rem)] leading-tight font-bold tracking-tight text-balance'>
              {t('Built for production, not for demos')}
            </h2>
          </div>
          <p className='text-muted-foreground max-w-md text-sm leading-relaxed md:text-right'>
            {t(
              'Abstract upstream protocol quirks, rate limits and pricing differences into one observable, predictable gateway.'
            )}
          </p>
        </div>

        <div className='grid grid-cols-1 gap-3.5 md:grid-cols-12'>
          {capabilities.map((capability) => (
            <CapabilityCard key={capability.id} capability={capability} />
          ))}
        </div>
      </div>
    </section>
  )
}
