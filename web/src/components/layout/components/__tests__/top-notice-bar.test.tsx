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
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { expect, test, vi } from 'vitest'

import { STATUS_QUERY_KEY } from '@/lib/status-query'

import { TopNoticeBar } from '../top-notice-bar'

type NoticeStatus = {
  top_notice_enabled?: boolean
  top_notice_text?: string
  top_notice_image?: string
  top_notice_qrcode?: string
  top_notice_contact_text?: string
  top_notice_dialog_title?: string
  top_notice_dialog_description?: string
}

/** Render the bar against a seeded `/api/status` payload. */
function renderBar(status: NoticeStatus) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(STATUS_QUERY_KEY, status)

  render(
    <QueryClientProvider client={client}>
      <TopNoticeBar />
    </QueryClientProvider>
  )

  return client
}

test('shows the administrator-configured message with a contact button', () => {
  renderBar({
    top_notice_enabled: true,
    top_notice_text: '量大可谈',
    top_notice_qrcode: '/uploads/qrcode.png',
  })

  expect(screen.getByText('量大可谈')).toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Contact support' })
  ).toBeInTheDocument()
})

test('spans the full viewport width and centres its content', () => {
  renderBar({
    top_notice_enabled: true,
    top_notice_text: '量大可谈',
  })

  expect(screen.getByTestId('top-notice-bar')).toHaveClass(
    'top-notice-surface',
    'fixed',
    'inset-x-0',
    'top-0',
    'w-full',
    'justify-center'
  )
})

test('falls back to the built-in badge when no illustration is configured', () => {
  renderBar({
    top_notice_enabled: true,
    top_notice_text: '量大可谈',
    top_notice_image: '',
  })

  expect(screen.getByTestId('top-notice-badge')).toHaveAttribute(
    'aria-hidden',
    'true'
  )
  expect(screen.getByRole('button', { name: '量大可谈' })).toBeVisible()
  expect(screen.queryByTestId('top-notice-image')).not.toBeInTheDocument()
})

test('shows the configured illustration before the message', () => {
  renderBar({
    top_notice_enabled: true,
    top_notice_text: '量大可谈',
    top_notice_image: '/uploads/notice.png',
  })

  expect(screen.getByTestId('top-notice-image')).toHaveAttribute(
    'src',
    '/uploads/notice.png'
  )
  expect(screen.queryByTestId('top-notice-badge')).not.toBeInTheDocument()
})

test('publishes its footprint so page shells can offset themselves', () => {
  renderBar({
    top_notice_enabled: true,
    top_notice_text: '量大可谈',
  })

  expect(
    document.documentElement.style.getPropertyValue('--top-notice-height')
  ).toBe('2.75rem')
})

test('clears the footprint while it is hidden', () => {
  renderBar({
    top_notice_enabled: false,
    top_notice_text: '量大可谈',
  })

  expect(
    document.documentElement.style.getPropertyValue('--top-notice-height')
  ).toBe('')
})

test('lets keyboard users read a clipped notice without opening the support dialog', async () => {
  const message = 'Announcement '.repeat(20).trim()
  renderBar({ top_notice_enabled: true, top_notice_text: message })
  const user = userEvent.setup()
  const trigger = screen.getByRole('button', { name: message })
  expect(trigger).toHaveClass('min-w-0', 'shrink')
  expect(within(trigger).getByText(message)).toHaveClass('truncate')
  trigger.focus()
  await user.keyboard('{Enter}')
  const detail = await screen.findByRole('dialog')
  expect(within(detail).getByText(message)).toHaveClass('wrap-anywhere')
  await user.keyboard('{Escape}')
  expect(trigger).toHaveFocus()
})

test('falls back to the announcement badge when the supplied illustration cannot load', () => {
  renderBar({
    top_notice_enabled: true,
    top_notice_text: 'News',
    top_notice_image: '/missing.png',
  })
  fireEvent.error(screen.getByTestId('top-notice-image'))
  expect(screen.getByTestId('top-notice-badge')).toBeVisible()
})

test('preserves a white quiet zone and retries the original QR image after a load failure', async () => {
  renderBar({
    top_notice_enabled: true,
    top_notice_text: 'News',
    top_notice_qrcode: '/help.png',
  })
  const user = userEvent.setup()
  const trigger = screen.getByRole('button', { name: 'Contact support' })
  await user.click(trigger)
  const image = await screen.findByRole('img', { name: 'Support QR code' })
  expect(image.parentElement).toHaveClass('bg-white', 'p-4')
  expect(image).toHaveClass('object-contain', 'aspect-square')
  fireEvent.error(image)
  expect(screen.getByRole('alert')).toHaveTextContent('Failed to load image')
  await user.click(screen.getByRole('button', { name: 'Retry' }))
  expect(screen.getByRole('img', { name: 'Support QR code' })).toHaveAttribute(
    'src',
    '/help.png'
  )
  await user.keyboard('{Escape}')
  expect(trigger).toHaveFocus()
})

test('opens the configured support QR code', async () => {
  renderBar({
    top_notice_enabled: true,
    top_notice_text: '量大可谈',
    top_notice_qrcode: '/uploads/qrcode.png',
  })
  const user = userEvent.setup()

  await user.click(screen.getByRole('button', { name: 'Contact support' }))

  const image = await screen.findByAltText('Support QR code')
  expect(image).toHaveAttribute('src', '/uploads/qrcode.png')
})

test('explains that no QR code is configured instead of opening an empty dialog', async () => {
  const notify = vi.spyOn(toast, 'info').mockReturnValue('notice-no-qrcode')
  renderBar({
    top_notice_enabled: true,
    top_notice_text: '量大可谈',
    top_notice_qrcode: '',
  })
  const user = userEvent.setup()

  await user.click(screen.getByRole('button', { name: 'Contact support' }))

  expect(notify).toHaveBeenCalledWith(
    'Customer service QR code is not configured yet'
  )
  expect(screen.queryByAltText('Support QR code')).not.toBeInTheDocument()
  notify.mockRestore()
})

test('stays hidden while the administrator turned the bar off', () => {
  renderBar({
    top_notice_enabled: false,
    top_notice_text: '量大可谈',
    top_notice_qrcode: '/uploads/qrcode.png',
  })

  expect(screen.queryByText('量大可谈')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Contact support' })
  ).not.toBeInTheDocument()
})

test('uses configured button label and dialog copy when provided', async () => {
  renderBar({
    top_notice_enabled: true,
    top_notice_text: '官方交流群开放中',
    top_notice_qrcode: '/uploads/qrcode.png',
    top_notice_contact_text: '加入交流群',
    top_notice_dialog_title: '扫码进群',
    top_notice_dialog_description: '微信扫一扫加入官方交流群',
  })
  const user = userEvent.setup()

  const button = screen.getByRole('button', { name: '加入交流群' })
  expect(button).toBeVisible()
  await user.click(button)

  expect(await screen.findByText('扫码进群')).toBeVisible()
  expect(screen.getByText('微信扫一扫加入官方交流群')).toBeVisible()
})

test('stays hidden while the message is empty', () => {
  renderBar({
    top_notice_enabled: true,
    top_notice_text: '   ',
    top_notice_qrcode: '/uploads/qrcode.png',
  })

  expect(
    screen.queryByRole('button', { name: 'Contact support' })
  ).not.toBeInTheDocument()
})

test('uses configured button label and dialog copy when provided', async () => {
  renderBar({
    top_notice_enabled: true,
    top_notice_text: '官方交流群开放中',
    top_notice_qrcode: '/uploads/qrcode.png',
    top_notice_contact_text: '加入交流群',
    top_notice_dialog_title: '扫码进群',
    top_notice_dialog_description: '微信扫一扫加入官方交流群',
  })
  const user = userEvent.setup()

  const button = screen.getByRole('button', { name: '加入交流群' })
  expect(button).toBeVisible()
  await user.click(button)

  expect(await screen.findByText('扫码进群')).toBeVisible()
  expect(screen.getByText('微信扫一扫加入官方交流群')).toBeVisible()
})
