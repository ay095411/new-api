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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { AnnouncementsSection } from '../announcements-section'

it('saves a maintenance notice without reclassifying existing timeline items', async () => {
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  const user = userEvent.setup()
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  const legacy = {
    id: 1,
    content: 'Earlier notice',
    type: 'default',
    publishDate: '2026-04-01T00:00:00Z',
  }
  render(
    <QueryClientProvider client={client}>
      <AnnouncementsSection enabled data={JSON.stringify([legacy])} />
    </QueryClientProvider>
  )
  await user.click(screen.getByRole('button', { name: 'Add Announcement' }))
  const category = screen.getByRole('combobox', { name: 'Category' })
  expect(category).toHaveDisplayValue('Timeline')
  await user.selectOptions(category, 'maintenance')
  await user.type(
    screen.getByRole('textbox', { name: 'Content' }),
    'Service window'
  )
  await user.click(screen.getByRole('button', { name: 'Add' }))
  await user.click(await screen.findByRole('button', { name: 'Save Settings' }))
  await waitFor(() => expect(put).toHaveBeenCalledOnce())
  const request = put.mock.calls[0][1] as { key: string; value: string }
  expect(request.key).toBe('console_setting.announcements')
  expect(JSON.parse(request.value)).toEqual([
    legacy,
    expect.objectContaining({
      content: 'Service window',
      category: 'maintenance',
    }),
  ])
})
