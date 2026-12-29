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
import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

import { useHomePageContent } from '../use-home-page-content'

const mocks = vi.hoisted(() => ({ getHomePageContent: vi.fn() }))

vi.mock('../../api', () => ({
  getHomePageContent: mocks.getHomePageContent,
}))

vi.mock('@/lib/handle-server-error', () => ({
  handleServerError: vi.fn(),
}))

beforeEach(() => {
  localStorage.clear()
  mocks.getHomePageContent.mockReset()
})

test('cached custom content renders on the first paint without waiting', () => {
  localStorage.setItem('home_page_content', '# Cached page')
  mocks.getHomePageContent.mockResolvedValue({
    success: true,
    data: '# Refreshed page',
  })

  const { result } = renderHook(() => useHomePageContent())

  expect(result.current.isLoaded).toBe(true)
  expect(result.current.content).toBe('# Cached page')

  return waitFor(() => expect(result.current.content).toBe('# Refreshed page'))
})

test('a deployment that already served the built-in page skips the loading gate', () => {
  localStorage.setItem('home_page_content_mode', 'default')
  mocks.getHomePageContent.mockResolvedValue({ success: true, data: '' })

  const { result } = renderHook(() => useHomePageContent())

  expect(result.current.isLoaded).toBe(true)
  expect(result.current.content).toBe('')
})

test('an unknown visitor waits once, then records that the page is built-in', async () => {
  mocks.getHomePageContent.mockResolvedValue({ success: true, data: '' })

  const { result } = renderHook(() => useHomePageContent())

  expect(result.current.isLoaded).toBe(false)

  await waitFor(() => expect(result.current.isLoaded).toBe(true))
  expect(localStorage.getItem('home_page_content_mode')).toBe('default')
})

test('a failed refresh keeps the cached page instead of blanking it', async () => {
  localStorage.setItem('home_page_content', '# Cached page')
  mocks.getHomePageContent.mockRejectedValue(new Error('network down'))

  const { result } = renderHook(() => useHomePageContent())

  await waitFor(() => expect(result.current.isLoaded).toBe(true))
  expect(result.current.content).toBe('# Cached page')
})
