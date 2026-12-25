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
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { buildPelicanSrcDoc, PELICAN_IFRAME_SANDBOX } from '../lib/sandbox'

const THUMBNAIL_VIEWPORT_WIDTH = 1280
const THUMBNAIL_VIEWPORT_HEIGHT = 800

type PelicanPreviewProps = {
  html: string
  title: string
  className?: string
  lazy?: boolean
  bordered?: boolean
  /** Scales a 1280x800 virtual viewport into card thumbnails without scrollbars. */
  thumbnail?: boolean
}

export function PelicanPreview(props: PelicanPreviewProps) {
  const { t } = useTranslation()
  const lazy = props.lazy ?? true
  const bordered = props.bordered ?? true
  const thumbnail = props.thumbnail ?? false
  const containerRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(
    () => !lazy || typeof IntersectionObserver === 'undefined'
  )
  const [scale, setScale] = useState<number | null>(null)

  useEffect(() => {
    if (!lazy || visible) return
    const target = containerRef.current
    if (!target || typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '200px' }
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [lazy, visible])

  useEffect(() => {
    if (!thumbnail) return
    const target = containerRef.current
    if (!target || typeof ResizeObserver === 'undefined') return

    const updateScale = () => {
      const width = target.clientWidth
      if (width > 0) {
        setScale(width / THUMBNAIL_VIEWPORT_WIDTH)
      }
    }
    updateScale()
    const observer = new ResizeObserver(updateScale)
    observer.observe(target)
    return () => observer.disconnect()
  }, [thumbnail])

  const srcDoc = useMemo(
    () => buildPelicanSrcDoc(props.html, { thumbnail }),
    [props.html, thumbnail]
  )

  const useScaledViewport = thumbnail && scale !== null

  return (
    <div
      ref={containerRef}
      className={cn(
        'bg-muted/30 relative overflow-hidden rounded-lg',
        bordered && 'border',
        props.className
      )}
    >
      {visible ? (
        <iframe
          title={props.title}
          srcDoc={srcDoc}
          sandbox={PELICAN_IFRAME_SANDBOX}
          referrerPolicy='no-referrer'
          loading='lazy'
          scrolling={thumbnail ? 'no' : undefined}
          tabIndex={thumbnail ? -1 : undefined}
          style={
            useScaledViewport
              ? {
                  width: `${THUMBNAIL_VIEWPORT_WIDTH}px`,
                  height: `${THUMBNAIL_VIEWPORT_HEIGHT}px`,
                  transform: `scale(${scale})`,
                  transformOrigin: 'top left',
                }
              : undefined
          }
          className={cn(
            'border-0 bg-white',
            useScaledViewport
              ? 'pointer-events-none absolute top-0 left-0'
              : 'size-full',
            thumbnail && 'pointer-events-none'
          )}
        />
      ) : (
        <div className='text-muted-foreground flex size-full items-center justify-center text-xs'>
          {t('Loading preview...')}
        </div>
      )}
    </div>
  )
}
