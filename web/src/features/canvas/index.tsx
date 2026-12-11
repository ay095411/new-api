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
import { AlertCircle, ArrowUpRight, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { createApiKey, fetchTokenKey, getApiKeys } from '@/features/keys/api'
import { getPricing } from '@/features/pricing/api'
import { useStatus } from '@/hooks/use-status'
import { resolveGatewayBaseUrl } from '@/lib/gateway-base-url'
import { useAuthStore } from '@/stores/auth-store'

import {
  CANVAS_TOKEN_NAME,
  buildCanvasChannel,
  encodeCanvasPayload,
  pickCanvasToken,
  resolveCanvasSetupUrl,
} from './lib/channel-payload'

/**
 * Boots the infinite canvas with a channel that points back at this gateway.
 *
 * The canvas runs on its own origin and keeps channels in its own IndexedDB, so
 * it cannot read this site's session. This page mints a dedicated gateway token
 * for the signed-in user instead and hands the ready-made channel to the canvas
 * setup page through the URL fragment, which never reaches a server.
 */
export function CanvasLauncher() {
  const { t } = useTranslation()
  const { status } = useStatus()
  const canvasLink =
    typeof status?.canvas_link === 'string' ? status.canvas_link.trim() : ''
  const userGroup = useAuthStore((state) => state.auth.user?.group) ?? ''
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  const launch = useCallback(async () => {
    const list = await getApiKeys({ p: 1, size: 100 })
    let token = pickCanvasToken(
      list.data?.items ?? [],
      Math.floor(Date.now() / 1000)
    )
    if (!token) {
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
      // Creation only acknowledges the write, so read the token back.
      const refreshed = await getApiKeys({ p: 1, size: 100 })
      token = pickCanvasToken(
        refreshed.data?.items ?? [],
        Math.floor(Date.now() / 1000)
      )
      if (!token) {
        throw new Error(t('Could not prepare the canvas'))
      }
    }

    const keyResponse = await fetchTokenKey(token.id)
    const apiKey = keyResponse.data?.key
    if (!keyResponse.success || !apiKey) {
      throw new Error(keyResponse.message || t('Could not prepare the canvas'))
    }

    const pricing = await getPricing()
    const channel = buildCanvasChannel({
      baseUrl: resolveGatewayBaseUrl(status),
      channelName:
        typeof status?.system_name === 'string' && status.system_name
          ? status.system_name
          : t('Infinite canvas'),
      tokenName: token.name,
      apiKey,
      group: token.group || userGroup,
      models: pricing.data ?? [],
    })
    if (channel.groups[0].models.length === 0) {
      throw new Error(
        t('No image or text model is available on this site yet.')
      )
    }

    window.location.replace(
      resolveCanvasSetupUrl(canvasLink, encodeCanvasPayload(channel))
    )
  }, [canvasLink, status, t, userGroup])

  useEffect(() => {
    if (!canvasLink) return
    let active = true
    setError(null)
    launch().catch((cause: unknown) => {
      if (!active) return
      setError(
        cause instanceof Error && cause.message
          ? cause.message
          : t('Could not prepare the canvas')
      )
    })
    return () => {
      active = false
    }
  }, [canvasLink, launch, t, attempt])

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

  if (error) {
    return (
      <CanvasMessage
        tone='danger'
        title={t('Could not prepare the canvas')}
        description={error}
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
              variant='ghost'
              size='sm'
              onClick={() => window.open(canvasLink, '_blank', 'noopener')}
            >
              {t('Open canvas')}
              <ArrowUpRight aria-hidden className='size-3.5' />
            </Button>
          </div>
        }
      />
    )
  }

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
