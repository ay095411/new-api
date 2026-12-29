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
import type { QueryClient } from '@tanstack/react-query'
import { t } from 'i18next'
import { toast } from 'sonner'
import { create } from 'zustand'

import { runPelicanTestStream } from '@/features/pelican/api'
import {
  PELICAN_QUERY_KEY,
  PELICAN_REASON_KEYS,
} from '@/features/pelican/constants'
import type {
  PelicanEdition,
  PelicanResult,
  PelicanResultsPayload,
} from '@/features/pelican/types'
import { handleServerError } from '@/lib/handle-server-error'

export type PelicanRunPhase = 'waiting' | 'thinking' | 'generating'

export type PelicanActiveRun = {
  modelName: string
  edition: PelicanEdition
  group: string
  startedAt: number
  contentChars: number
  reasoningChars: number
  phase: PelicanRunPhase
}

type PelicanRunStoreState = {
  runs: Record<string, PelicanActiveRun>
  lastSavedResult: PelicanResult | null
  startRun: (params: {
    modelName: string
    edition: PelicanEdition
    group: string
    queryClient: QueryClient
  }) => Promise<void>
  cancelRun: (edition: PelicanEdition, modelName: string) => void
  clearAll: () => void
}

const activeControllers = new Map<string, AbortController>()

export function makePelicanRunKey(
  edition: PelicanEdition,
  modelName: string
): string {
  return `${edition}:${modelName}`
}

/**
 * Tracks in-flight pelican generation requests outside route component state so
 * navigating within the SPA (e.g. checking Usage Logs) does not abort a paid
 * generation mid-stream.
 */
export const usePelicanRunStore = create<PelicanRunStoreState>((set) => ({
  runs: {},
  lastSavedResult: null,

  startRun: async ({ modelName, edition, group, queryClient }) => {
    const runKey = makePelicanRunKey(edition, modelName)
    if (activeControllers.has(runKey)) {
      return
    }
    const controller = new AbortController()
    activeControllers.set(runKey, controller)

    set((state) => ({
      runs: {
        ...state.runs,
        [runKey]: {
          modelName,
          edition,
          group,
          startedAt: Date.now(),
          contentChars: 0,
          reasoningChars: 0,
          phase: 'waiting',
        },
      },
    }))

    try {
      const outcome = await runPelicanTestStream({
        model: modelName,
        edition,
        group,
        signal: controller.signal,
        onProgress: (progress) => {
          set((state) => {
            const current = state.runs[runKey]
            if (!current) return state
            return {
              runs: {
                ...state.runs,
                [runKey]: {
                  ...current,
                  contentChars: progress.contentChars,
                  reasoningChars: progress.reasoningChars,
                  phase: progress.phase,
                },
              },
            }
          })
        },
      })

      if (outcome.event) {
        if (outcome.event.saved && outcome.event.result) {
          const savedResult = outcome.event.result
          queryClient.setQueryData<PelicanResultsPayload>(
            PELICAN_QUERY_KEY,
            (previous) => {
              if (!previous) return previous
              const currentList = previous.results[edition] ?? []
              const nextList = [
                ...currentList.filter(
                  (entry) => entry.model_name !== savedResult.model_name
                ),
                savedResult,
              ]
              return {
                ...previous,
                results: {
                  ...previous.results,
                  [edition]: nextList,
                },
              }
            }
          )
          set({ lastSavedResult: savedResult })
          toast.success(
            t('Updated pelican test result for {{model}}', {
              model: modelName,
            })
          )
        } else {
          const reasonKey =
            (outcome.event.reason &&
              PELICAN_REASON_KEYS[outcome.event.reason]) ||
            'The test did not produce a valid animation. Previous result was kept.'
          toast.warning(t(reasonKey))
        }
      } else if (outcome.needsRefetch) {
        await queryClient.invalidateQueries({ queryKey: PELICAN_QUERY_KEY })
        toast.info(t('Test finished. Refreshed the latest results.'))
      }
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        toast.info(
          t('The test was canceled. Previous result was kept.')
        )
        return
      }
      handleServerError(error, t('Failed to run pelican test'))
    } finally {
      activeControllers.delete(runKey)
      set((state) => {
        const nextRuns = { ...state.runs }
        delete nextRuns[runKey]
        return { runs: nextRuns }
      })
    }
  },

  cancelRun: (edition, modelName) => {
    const runKey = makePelicanRunKey(edition, modelName)
    const controller = activeControllers.get(runKey)
    if (controller) {
      controller.abort()
    }
  },

  clearAll: () => {
    for (const controller of activeControllers.values()) {
      controller.abort()
    }
    activeControllers.clear()
    set({ runs: {}, lastSavedResult: null })
  },
}))
