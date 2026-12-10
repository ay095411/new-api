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
import i18next from 'i18next'
import { useEffect, useState } from 'react'

import { isHttpUrl } from '@/lib/content-format'
import { handleServerError } from '@/lib/handle-server-error'

import { getHomePageContent } from '../api'
import type { HomePageContentResult } from '../types'

const STORAGE_KEY = 'home_page_content'
/** Remembers that this deployment serves the built-in landing page. */
const MODE_KEY = 'home_page_content_mode'

interface HomePageState {
  content: string
  /** True once the page knows what to render, so repeat visits never block. */
  isLoaded: boolean
}

function readStoredState(): HomePageState {
  try {
    const content = localStorage.getItem(STORAGE_KEY) ?? ''
    return {
      content,
      isLoaded: content !== '' || localStorage.getItem(MODE_KEY) === 'default',
    }
  } catch {
    return { content: '', isLoaded: false }
  }
}

function writeStoredState(content: string) {
  try {
    if (content) {
      localStorage.setItem(STORAGE_KEY, content)
      localStorage.setItem(MODE_KEY, 'custom')
      return
    }
    localStorage.removeItem(STORAGE_KEY)
    localStorage.setItem(MODE_KEY, 'default')
  } catch {
    // Storage can be unavailable in private mode; the page still works.
  }
}

/**
 * Hook to load and manage custom home page content
 * Supports both Markdown/HTML content and iframe URLs
 *
 * The persisted snapshot decides the first paint: a deployment whose home
 * page content was already known on the previous visit renders immediately
 * instead of waiting for the API round trip. The request still runs and
 * replaces the snapshot whenever an admin changes it.
 */
export function useHomePageContent(): HomePageContentResult {
  const [state, setState] = useState<HomePageState>(readStoredState)

  useEffect(() => {
    let mounted = true

    const loadContent = async () => {
      try {
        const response = await getHomePageContent()
        const { success, data } = response

        if (!mounted) return

        if (success && data) {
          setState({ content: data, isLoaded: true })
          writeStoredState(data)
        } else {
          setState({ content: '', isLoaded: true })
          writeStoredState('')
        }
      } catch (error) {
        if (!mounted) return
        // Keep whatever was cached: a failed refresh must not blank the page.
        setState((previous) => ({ ...previous, isLoaded: true }))
        handleServerError(error, i18next.t('Failed to load home page content'))
      }
    }

    loadContent()

    return () => {
      mounted = false
    }
  }, [])

  const isUrl = isHttpUrl(state.content)

  return { content: state.content, isLoaded: state.isLoaded, isUrl }
}
