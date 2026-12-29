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
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { AnnouncementDetailModal } from '../announcement-detail-dialog'

it('keeps the announcement heading, Markdown and extra information accessible in a single scrollable dialog', async () => {
  const user = userEvent.setup()
  const onOpenChange = vi.fn()
  render(
    <AnnouncementDetailModal
      open
      onOpenChange={onOpenChange}
      announcement={{
        title: 'Service update',
        content: '**Highlights**',
        extra: 'Next steps',
        publishDate: 'invalid',
      }}
    />
  )
  expect(screen.getByRole('heading', { name: 'Service update' })).toHaveClass(
    'wrap-anywhere'
  )
  expect(screen.getByText('Highlights')).toBeVisible()
  expect(screen.getByText('Next steps')).toBeVisible()
  expect(screen.queryByText(/Invalid Date/)).toBeNull()
  await user.keyboard('{Escape}')
  expect(onOpenChange.mock.calls[0]?.[0]).toBe(false)
})
