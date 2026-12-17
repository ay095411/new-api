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
import {
  AlertCircle,
  ArrowUpRight,
  KeyRound,
  Loader2,
  Plus,
  Sparkles,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { GroupBadge } from '@/components/group-badge'
import { PasswordInput } from '@/components/password-input'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { createApiKey, fetchTokenKey, getApiKeys } from '@/features/keys/api'
import type { ApiKey } from '@/features/keys/types'
import { getPricing } from '@/features/pricing/api'
import type { PricingModel } from '@/features/pricing/types'
import { useStatus } from '@/hooks/use-status'
import { formatQuotaWithCurrency } from '@/lib/currency'
import { resolveGatewayBaseUrl } from '@/lib/gateway-base-url'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import {
  CANVAS_TOKEN_NAME,
  buildCanvasChannel,
  encodeCanvasPayload,
  getUsableCanvasTokens,
  normalizeCanvasApiKey,
  resolveCanvasSetupUrl,
} from './lib/channel-payload'

type KeyMode = 'existing' | 'manual'
const ALL_GROUPS_VALUE = '__all__'

function parseTokenModelLimits(token: ApiKey | undefined): string[] | undefined {
  if (!token?.model_limits_enabled || !token.model_limits) return undefined
  const items = token.model_limits
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  return items.length > 0 ? items : undefined
}

/**
 * Lets the signed-in user pick or paste an API key before handing a complete
 * gateway channel (base URL, `sk-` key, model capabilities, call scripts) to
 * the self-hosted infinite canvas setup page via URL fragment.
 */
export function CanvasLauncher() {
  const { t } = useTranslation()
  const { status } = useStatus()
  const canvasLink =
    typeof status?.canvas_link === 'string' ? status.canvas_link.trim() : ''
  const userGroup = useAuthStore((state) => state.auth.user?.group) ?? ''
  const baseUrl = useMemo(() => resolveGatewayBaseUrl(status), [status])
  const channelName =
    typeof status?.system_name === 'string' && status.system_name
      ? status.system_name
      : t('Infinite canvas')

  const [loading, setLoading] = useState(Boolean(canvasLink))
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  const [tokens, setTokens] = useState<ApiKey[]>([])
  const [models, setModels] = useState<PricingModel[]>([])
  const [usableGroups, setUsableGroups] = useState<string[]>([])

  const [mode, setMode] = useState<KeyMode>('existing')
  const [selectedTokenId, setSelectedTokenId] = useState<number | null>(null)
  const [manualKey, setManualKey] = useState('')
  const [manualGroup, setManualGroup] = useState<string>(ALL_GROUPS_VALUE)
  const [creatingToken, setCreatingToken] = useState(false)
  const [launching, setLaunching] = useState(false)

  const loadData = useCallback(async () => {
    const [list, pricing] = await Promise.all([
      getApiKeys({ p: 1, size: 100 }),
      getPricing(),
    ])
    const usable = getUsableCanvasTokens(
      list.data?.items ?? [],
      Math.floor(Date.now() / 1000)
    )
    const groups = Object.keys(pricing.usable_group ?? {}).filter(
      (group) => group && group !== 'auto'
    )
    return {
      usable,
      pricingModels: pricing.data ?? [],
      groups,
    }
  }, [])

  useEffect(() => {
    if (!canvasLink) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    setLoadError(null)
    setActionError(null)
    const run = async () => {
      try {
        const { usable, pricingModels, groups } = await loadData()
        if (!active) return
        setTokens(usable)
        setModels(pricingModels)
        setUsableGroups(groups)
        setSelectedTokenId((prev) => {
          if (prev != null && usable.some((item) => item.id === prev)) {
            return prev
          }
          return usable[0]?.id ?? null
        })
      } catch (cause: unknown) {
        if (!active) return
        setLoadError(
          cause instanceof Error && cause.message
            ? cause.message
            : t('Could not prepare the canvas')
        )
      } finally {
        if (active) setLoading(false)
      }
    }
    void run()
    return () => {
      active = false
    }
  }, [canvasLink, loadData, t, attempt])

  const selectedToken = useMemo(
    () => tokens.find((item) => item.id === selectedTokenId),
    [tokens, selectedTokenId]
  )

  const previewChannel = useMemo(() => {
    let group = ''
    if (mode === 'existing') {
      group = selectedToken?.group || userGroup
    } else if (manualGroup !== ALL_GROUPS_VALUE) {
      group = manualGroup
    }
    return buildCanvasChannel({
      baseUrl,
      channelName,
      tokenName:
        mode === 'existing'
          ? (selectedToken?.name ?? CANVAS_TOKEN_NAME)
          : CANVAS_TOKEN_NAME,
      apiKey: 'sk-preview',
      group,
      modelLimits:
        mode === 'existing' ? parseTokenModelLimits(selectedToken) : undefined,
      models,
    })
  }, [
    baseUrl,
    channelName,
    manualGroup,
    mode,
    models,
    selectedToken,
    userGroup,
  ])

  const previewCounts = useMemo(() => {
    const list = previewChannel.groups[0]?.models ?? []
    let image = 0
    let video = 0
    let text = 0
    for (const model of list) {
      if (model.capability === 'image') image += 1
      else if (model.capability === 'video') video += 1
      else text += 1
    }
    return { total: list.length, image, video, text }
  }, [previewChannel])

  const handleCreateCanvasToken = async () => {
    setActionError(null)
    setCreatingToken(true)
    try {
      const created = await createApiKey({
        name: CANVAS_TOKEN_NAME,
        remain_quota: 0,
        unlimited_quota: true,
        expired_time: -1,
        model_limits_enabled: false,
        model_limits: '',
        allow_ips: '',
        allow_user_quota_query: false,
        group: '',
        auto_groups: [],
        cross_group_retry: false,
      })
      if (!created.success) {
        throw new Error(created.message || t('Could not prepare the canvas'))
      }
      const refreshed = await getApiKeys({ p: 1, size: 100 })
      const usable = getUsableCanvasTokens(
        refreshed.data?.items ?? [],
        Math.floor(Date.now() / 1000)
      )
      setTokens(usable)
      const createdToken =
        usable.find((item) => item.name.trim() === CANVAS_TOKEN_NAME) ??
        usable[0]
      if (!createdToken) {
        throw new Error(t('Could not prepare the canvas'))
      }
      setSelectedTokenId(createdToken.id)
      setMode('existing')
    } catch (cause: unknown) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : t('Could not prepare the canvas')
      )
    } finally {
      setCreatingToken(false)
    }
  }

  const handleSyncAndOpen = async () => {
    setActionError(null)
    if (previewCounts.total === 0) {
      setActionError(t('No image or text model is available on this site yet.'))
      return
    }

    setLaunching(true)
    try {
      let rawKey = ''
      let tokenName = CANVAS_TOKEN_NAME
      let group = ''
      let modelLimits: string[] | undefined

      if (mode === 'existing') {
        if (!selectedToken) {
          throw new Error(t('Please select an API key first.'))
        }
        const keyResponse = await fetchTokenKey(selectedToken.id)
        if (!keyResponse.success || !keyResponse.data?.key) {
          throw new Error(
            keyResponse.message || t('Could not prepare the canvas')
          )
        }
        rawKey = keyResponse.data.key
        tokenName = selectedToken.name
        group = selectedToken.group || userGroup
        modelLimits = parseTokenModelLimits(selectedToken)
      } else {
        const normalized = normalizeCanvasApiKey(manualKey)
        if (!normalized) {
          throw new Error(t('API key is required'))
        }
        rawKey = normalized
        group = manualGroup === ALL_GROUPS_VALUE ? '' : manualGroup
      }

      const channel = buildCanvasChannel({
        baseUrl,
        channelName,
        tokenName,
        apiKey: rawKey,
        group,
        modelLimits,
        models,
      })
      if (channel.groups[0].models.length === 0) {
        throw new Error(
          t('No image or text model is available on this site yet.')
        )
      }

      window.location.replace(
        resolveCanvasSetupUrl(canvasLink, encodeCanvasPayload(channel))
      )
    } catch (cause: unknown) {
      setActionError(
        cause instanceof Error && cause.message
          ? cause.message
          : t('Could not prepare the canvas')
      )
      setLaunching(false)
    }
  }

  const handleOpenDirectly = () => {
    window.location.replace(canvasLink)
  }

  if (!canvasLink) {
    return (
      <CanvasMessage
        title={t('Canvas address is not configured')}
        description={t(
          'Set the infinite canvas URL in System Settings - Site, then reopen this page.'
        )}
      />
    )
  }

  if (loading) {
    return (
      <div className='mx-auto flex w-full max-w-sm flex-col items-center gap-3 px-4 py-24 text-center'>
        <Loader2
          aria-hidden
          className='text-muted-foreground size-6 animate-spin'
        />
        <p className='text-muted-foreground text-sm'>
          {t('Preparing your canvas')}
        </p>
      </div>
    )
  }

  if (loadError) {
    return (
      <CanvasMessage
        tone='danger'
        title={t('Could not prepare the canvas')}
        description={loadError}
        action={
          <div className='mt-1 flex items-center gap-2'>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => setAttempt((value) => value + 1)}
            >
              {t('Retry')}
            </Button>
            <Button
              type='button'
              variant='ghost'
              size='sm'
              onClick={handleOpenDirectly}
            >
              {t('Open canvas directly')}
              <ArrowUpRight aria-hidden className='size-3.5' />
            </Button>
          </div>
        }
      />
    )
  }

  const canLaunch =
    !launching &&
    !creatingToken &&
    previewCounts.total > 0 &&
    (mode === 'existing'
      ? Boolean(selectedToken)
      : Boolean(manualKey.trim()))

  return (
    <div className='mx-auto flex w-full max-w-xl flex-col px-4 py-10 sm:py-16'>
      <Card>
        <CardHeader className='space-y-1.5'>
          <div className='flex items-center gap-2'>
            <span className='bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-lg'>
              <Sparkles aria-hidden className='size-4' />
            </span>
            <CardTitle className='text-lg'>{t('Infinite canvas')}</CardTitle>
          </div>
          <CardDescription>
            {t(
              'Choose an API key to sync your gateway endpoint and available models to the canvas.'
            )}
          </CardDescription>
        </CardHeader>

        <CardContent className='space-y-5'>
          <div className='bg-muted/35 border-border/70 flex items-center justify-between gap-2 rounded-lg border px-3 py-2'>
            <div className='min-w-0'>
              <div className='text-muted-foreground text-[11px] font-medium'>
                {t('Gateway address')}
              </div>
              <div className='truncate font-mono text-xs'>{baseUrl}</div>
            </div>
            <CopyButton
              value={baseUrl}
              className='text-muted-foreground hover:text-foreground size-7'
              iconClassName='size-3.5'
            />
          </div>

          <Tabs
            value={mode}
            onValueChange={(value) => {
              setMode(value as KeyMode)
              setActionError(null)
            }}
            className='gap-3'
          >
            <TabsList className='grid w-full grid-cols-2'>
              <TabsTrigger value='existing'>
                {t('Select existing key')}
              </TabsTrigger>
              <TabsTrigger value='manual'>
                {t('Enter key manually')}
              </TabsTrigger>
            </TabsList>

            <TabsContent value='existing' className='space-y-3 outline-none'>
              <div className='flex items-center justify-between gap-2'>
                <Label className='text-xs font-medium'>
                  {t('Available API keys')}
                </Label>
                <Button
                  type='button'
                  variant='outline'
                  size='xs'
                  disabled={creatingToken || launching}
                  onClick={handleCreateCanvasToken}
                >
                  {creatingToken ? (
                    <Loader2 aria-hidden className='size-3 animate-spin' />
                  ) : (
                    <Plus aria-hidden className='size-3' />
                  )}
                  {t('Create canvas key')}
                </Button>
              </div>

              {tokens.length > 0 ? (
                <div
                  role='radiogroup'
                  aria-label={t('Available API keys')}
                  className='max-h-60 space-y-2 overflow-y-auto pr-0.5'
                >
                  {tokens.map((token) => {
                    const selected = token.id === selectedTokenId
                    const quotaLabel = token.unlimited_quota
                      ? t('Unlimited')
                      : formatQuotaWithCurrency(token.remain_quota)
                    return (
                      <button
                        key={token.id}
                        type='button'
                        role='radio'
                        aria-checked={selected}
                        onClick={() => {
                          setSelectedTokenId(token.id)
                          setActionError(null)
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors',
                          selected
                            ? 'border-primary bg-primary/5 ring-primary/20 ring-1'
                            : 'border-border/70 hover:bg-muted/40'
                        )}
                      >
                        <div className='flex min-w-0 items-center gap-2.5'>
                          <KeyRound
                            aria-hidden
                            className={cn(
                              'size-4 shrink-0',
                              selected
                                ? 'text-primary'
                                : 'text-muted-foreground'
                            )}
                          />
                          <div className='min-w-0 space-y-1'>
                            <div className='truncate text-sm font-medium'>
                              {token.name}
                            </div>
                            <div className='flex flex-wrap items-center gap-1.5'>
                              <GroupBadge
                                group={token.group || userGroup}
                                size='sm'
                              />
                              <span className='text-muted-foreground font-mono text-[11px] tabular-nums'>
                                {quotaLabel}
                              </span>
                            </div>
                          </div>
                        </div>
                        <span
                          aria-hidden
                          className={cn(
                            'flex size-4 shrink-0 items-center justify-center rounded-full border',
                            selected
                              ? 'border-primary bg-primary'
                              : 'border-muted-foreground/40'
                          )}
                        >
                          {selected && (
                            <span className='bg-primary-foreground size-1.5 rounded-full' />
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className='border-border/70 bg-muted/20 flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center'>
                  <p className='text-muted-foreground text-xs leading-5'>
                    {t(
                      'No usable API key found. Create a dedicated canvas key or enter one manually.'
                    )}
                  </p>
                </div>
              )}
            </TabsContent>

            <TabsContent value='manual' className='space-y-3 outline-none'>
              <div className='space-y-1.5'>
                <Label htmlFor='canvas-manual-key'>{t('API Key')}</Label>
                <PasswordInput
                  id='canvas-manual-key'
                  value={manualKey}
                  onChange={(event) => {
                    setManualKey(event.target.value)
                    setActionError(null)
                  }}
                  placeholder='sk-...'
                  autoComplete='off'
                />
                <p className='text-muted-foreground text-xs'>
                  {t(
                    'Paste any valid API key from this site. The sk- prefix is added automatically if omitted.'
                  )}
                </p>
              </div>

              {usableGroups.length > 0 && (
                <div className='space-y-1.5'>
                  <Label htmlFor='canvas-manual-group'>
                    {t('Model group')}
                  </Label>
                  <Select
                    value={manualGroup}
                    onValueChange={(value) => {
                      if (value) setManualGroup(value)
                    }}
                  >
                    <SelectTrigger
                      id='canvas-manual-group'
                      className='w-full'
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_GROUPS_VALUE}>
                        {t('All available models')}
                      </SelectItem>
                      {usableGroups.map((group) => (
                        <SelectItem key={group} value={group}>
                          {group}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </TabsContent>
          </Tabs>

          <div className='border-border/70 bg-muted/20 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs'>
            <span className='text-muted-foreground font-medium'>
              {t('Models to sync')}
            </span>
            {previewCounts.total > 0 ? (
              <div className='flex flex-wrap items-center gap-1.5'>
                {previewCounts.image > 0 && (
                  <Badge variant='secondary' className='font-mono text-[11px]'>
                    {t('Image')} {previewCounts.image}
                  </Badge>
                )}
                {previewCounts.video > 0 && (
                  <Badge variant='secondary' className='font-mono text-[11px]'>
                    {t('Video')} {previewCounts.video}
                  </Badge>
                )}
                {previewCounts.text > 0 && (
                  <Badge variant='secondary' className='font-mono text-[11px]'>
                    {t('Text')} {previewCounts.text}
                  </Badge>
                )}
              </div>
            ) : (
              <span className='text-amber-600 dark:text-amber-400'>
                {t('No image or text model is available on this site yet.')}
              </span>
            )}
          </div>

          {actionError && (
            <Alert variant='destructive'>
              <AlertCircle aria-hidden className='size-4' />
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          )}
        </CardContent>

        <CardFooter className='flex flex-wrap items-center justify-between gap-2'>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            disabled={launching}
            onClick={handleOpenDirectly}
          >
            {t('Open canvas directly')}
            <ArrowUpRight aria-hidden className='size-3.5' />
          </Button>
          <Button
            type='button'
            disabled={!canLaunch}
            onClick={handleSyncAndOpen}
          >
            {launching && (
              <Loader2 aria-hidden className='size-4 animate-spin' />
            )}
            {t('Sync & open canvas')}
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}

function CanvasMessage(props: {
  title: string
  description: string
  tone?: 'default' | 'danger'
  action?: ReactNode
}) {
  return (
    <div className='mx-auto flex w-full max-w-md flex-col items-center gap-2 px-4 py-24 text-center'>
      <AlertCircle
        aria-hidden
        className={
          props.tone === 'danger'
            ? 'text-destructive size-6'
            : 'text-muted-foreground size-6'
        }
      />
      <p className='text-sm font-medium'>{props.title}</p>
      <p className='text-muted-foreground text-xs leading-5 break-words'>
        {props.description}
      </p>
      {props.action}
    </div>
  )
}
