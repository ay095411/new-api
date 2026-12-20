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
import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { Footer } from '@/components/layout/components/footer'
import { RichContent } from '@/components/rich-content'
import { SkipToMain } from '@/components/skip-to-main'
import { Skeleton } from '@/components/ui/skeleton'
import { useThemeCustomization } from '@/context/theme-customization-provider'
import { useTheme } from '@/context/theme-provider'
import { isLikelyHtml } from '@/lib/content-format'
import { useAuthStore } from '@/stores/auth-store'

import {
  CTA,
  FeaturedModels,
  Features,
  Hero,
  HowItWorks,
  Stats,
} from './components'
import { SkyHero } from './components/sections/sky-hero'
import { StarlightDialog } from './components/starlight-dialog'
import { useHomePageContent } from './hooks'

export function Home() {
  return (
    <>
      <HomeContent />
      <StarlightDialog />
    </>
  )
}

function HomeContent() {
  const { i18n, t } = useTranslation()
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const { resolvedTheme } = useTheme()
  const { customization } = useThemeCustomization()
  const showSky = customization.preset === 'default'
  const isAuthenticated = useAuthStore((state) => Boolean(state.auth.user))
  const { content, isLoaded, isUrl } = useHomePageContent()

  const syncIframePreferences = useCallback(() => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { themeMode: resolvedTheme },
        '*'
      )
      iframeRef.current?.contentWindow?.postMessage(
        { lang: i18n.language },
        '*'
      )
    } catch {
      // Cross-origin frames may reject access while navigating.
    }
  }, [i18n.language, resolvedTheme])

  useEffect(() => {
    if (isUrl) {
      syncIframePreferences()
    }
  }, [isUrl, syncIframePreferences])

  if (!isLoaded) {
    if (showSky) {
      return (
        <PublicLayout showMainContainer={false}>
          <main
            aria-busy='true'
            aria-label={t('Loading...')}
            className='sky-hero'
          >
            <div className='sky-hero-copy mx-auto max-w-6xl'>
              <Skeleton className='h-14 w-2/3 max-w-sm' />
              <Skeleton className='mt-4 h-5 w-3/4 max-w-md' />
              <Skeleton className='mt-7 h-11 w-40 rounded-full' />
            </div>
          </main>
        </PublicLayout>
      )
    }
    return (
      <PublicLayout showMainContainer={false}>
        <main
          aria-busy='true'
          aria-label={t('Loading...')}
          className='mx-auto min-h-screen max-w-6xl px-5 pt-[calc(5.25rem+var(--top-notice-height,0px))]'
        >
          <div className='grid grid-cols-1 items-center gap-9 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-10'>
            <div className='flex flex-col items-center lg:items-start'>
              <Skeleton className='mb-5 h-7 w-64 rounded-full' />
              <Skeleton className='h-12 w-full max-w-md' />
              <Skeleton className='mt-3 h-12 w-3/4 max-w-sm' />
              <Skeleton className='mt-5 h-5 w-full max-w-lg' />
              <div className='mt-7 flex gap-3'>
                <Skeleton className='h-11 w-36 rounded-full' />
                <Skeleton className='h-11 w-44 rounded-full' />
              </div>
            </div>
            <Skeleton className='h-[300px] w-full rounded-2xl' />
          </div>
        </main>
      </PublicLayout>
    )
  }

  if (content) {
    if (isUrl) {
      return (
        <PublicLayout showMainContainer={false}>
          {/*
            allow-top-navigation-by-user-activation: the custom home page URL is
            admin-configured (trusted); this lets its target="_top" nav/menu links
            navigate the top-level window on user click. The default sandbox blocks
            this on desktop, while some mobile browsers allow it via allow-popups,
            causing inconsistent behavior. This token only permits user-activated
            top-level navigation and does NOT grant same-origin access.
          */}
          <iframe
            ref={iframeRef}
            src={content}
            className='h-screen w-full border-none'
            title={t('Custom Home Page')}
            sandbox='allow-forms allow-popups allow-popups-to-escape-sandbox allow-scripts allow-top-navigation-by-user-activation'
            onLoad={syncIframePreferences}
          />
        </PublicLayout>
      )
    }

    const contentIsHtml = isLikelyHtml(content)

    if (contentIsHtml) {
      return (
        <PublicLayout showMainContainer={false}>
          <RichContent
            mode='html'
            htmlVariant='isolated'
            content={content}
            className='custom-home-content'
          />
        </PublicLayout>
      )
    }

    return (
      <PublicLayout>
        <div className='mx-auto max-w-6xl px-4 py-8'>
          <RichContent
            mode='markdown'
            content={content}
            className='custom-home-content'
          />
        </div>
      </PublicLayout>
    )
  }

  return (
    <>
      <SkipToMain />
      <PublicLayout showMainContainer={false}>
        <main id='content' tabIndex={-1} className='outline-none'>
          {showSky ? (
            <SkyHero isAuthenticated={isAuthenticated} />
          ) : (
            <Hero isAuthenticated={isAuthenticated} />
          )}
          <FeaturedModels />
          {showSky && (
            <div className='mx-auto max-w-[74.5rem] px-5 pt-8'>
              <Stats />
            </div>
          )}
          <Features />
          <HowItWorks isAuthenticated={isAuthenticated} />
          <CTA isAuthenticated={isAuthenticated} />
        </main>
        <Footer />
      </PublicLayout>
    </>
  )
}
