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
import { api, getFreshAuthHeaders } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'

import type {
  PelicanEdition,
  PelicanResultsPayload,
  PelicanRunEvent,
} from './types'

export async function getPelicanResults(): Promise<PelicanResultsPayload> {
  const res = await api.get<{
    success: boolean
    message?: string
    data: PelicanResultsPayload
  }>('/api/pelican/results')
  const payload = requireServerSuccess(res.data)
  return payload.data
}

export type PelicanStreamProgress = {
  contentChars: number
  reasoningChars: number
  phase: 'waiting' | 'thinking' | 'generating'
}

export type RunPelicanParams = {
  model: string
  edition: PelicanEdition
  group: string
  signal?: AbortSignal
  onProgress?: (progress: PelicanStreamProgress) => void
}

export type RunPelicanOutcome = {
  event: PelicanRunEvent | null
  needsRefetch: boolean
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>
    const nestedError = record.error
    if (nestedError && typeof nestedError === 'object') {
      const msg = (nestedError as Record<string, unknown>).message
      if (typeof msg === 'string' && msg.trim()) {
        return msg.trim()
      }
    }
    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message.trim()
    }
  }
  return fallback
}

function parseStreamChunk(data: string): {
  contentLen: number
  reasoningLen: number
  errorMessage: string | null
} {
  if (!data || data === '[DONE]') {
    return { contentLen: 0, reasoningLen: 0, errorMessage: null }
  }
  try {
    const parsed = JSON.parse(data) as {
      error?: { message?: string } | string | null
      choices?: Array<{
        delta?: {
          content?: string
          reasoning_content?: string
          reasoning?: string
        }
      }>
    }
    if (parsed.error) {
      const errorMessage =
        typeof parsed.error === 'string'
          ? parsed.error
          : parsed.error.message || 'Stream error'
      return { contentLen: 0, reasoningLen: 0, errorMessage }
    }
    let contentLen = 0
    let reasoningLen = 0
    for (const choice of parsed.choices ?? []) {
      if (typeof choice.delta?.content === 'string') {
        contentLen += choice.delta.content.length
      }
      if (typeof choice.delta?.reasoning_content === 'string') {
        reasoningLen += choice.delta.reasoning_content.length
      } else if (typeof choice.delta?.reasoning === 'string') {
        reasoningLen += choice.delta.reasoning.length
      }
    }
    return { contentLen, reasoningLen, errorMessage: null }
  } catch {
    return { contentLen: 0, reasoningLen: 0, errorMessage: null }
  }
}

export async function runPelicanTestStream(
  params: RunPelicanParams
): Promise<RunPelicanOutcome> {
  const headers = await getFreshAuthHeaders()
  const response = await fetch('/api/pelican/run', {
    method: 'POST',
    credentials: 'include',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: params.model,
      edition: params.edition,
      group: params.group,
    }),
    signal: params.signal,
  })

  if (!response.ok) {
    let message = response.statusText || 'Request failed'
    try {
      const errorPayload = (await response.json()) as unknown
      message = extractErrorMessage(errorPayload, message)
    } catch {
      // Keep status text fallback when response body is not JSON.
    }
    throw new Error(message)
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.toLowerCase().includes('text/event-stream')) {
    return { event: null, needsRefetch: true }
  }

  if (!response.body) {
    return { event: null, needsRefetch: true }
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let currentEvent = ''
  let dataLines: string[] = []
  let contentChars = 0
  let reasoningChars = 0
  let resultEvent: PelicanRunEvent | null = null
  let streamError: string | null = null

  const dispatchEvent = () => {
    if (dataLines.length === 0) {
      currentEvent = ''
      return
    }
    const rawData = dataLines.join('\n').trim()
    const eventName = currentEvent
    currentEvent = ''
    dataLines = []

    if (!rawData) return
    if (eventName === 'pelican_result') {
      try {
        resultEvent = JSON.parse(rawData) as PelicanRunEvent
      } catch {
        // Ignore malformed terminal metadata and fall back to refetch.
      }
      return
    }

    const chunk = parseStreamChunk(rawData)
    if (chunk.errorMessage) {
      streamError = chunk.errorMessage
      return
    }
    if (chunk.contentLen > 0 || chunk.reasoningLen > 0) {
      contentChars += chunk.contentLen
      reasoningChars += chunk.reasoningLen
      const phase = contentChars > 0 ? 'generating' : 'thinking'
      params.onProgress?.({ contentChars, reasoningChars, phase })
    }
  }

  const processLines = (lines: string[]) => {
    for (const rawLine of lines) {
      const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine
      if (line === '') {
        dispatchEvent()
        continue
      }
      if (line.startsWith(':')) continue
      if (line.startsWith('event:')) {
        currentEvent = line.slice(6).trim()
        continue
      }
      if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart())
      }
    }
  }

  while (true) {
    const chunk = await reader.read()
    if (chunk.done) break
    buffer += decoder.decode(chunk.value, { stream: true })
    const parts = buffer.split('\n')
    buffer = parts.pop() ?? ''
    processLines(parts)
  }

  buffer += decoder.decode()
  if (buffer) {
    processLines(buffer.split('\n'))
  }
  dispatchEvent()

  if (streamError && resultEvent === null) {
    throw new Error(streamError)
  }

  return {
    event: resultEvent,
    needsRefetch: resultEvent === null,
  }
}
