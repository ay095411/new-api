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
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import type { UsageLog } from '../../data/schema'
import { getDefaultTimeRange, isDefaultTodayRange } from '../../lib/utils'
import { useCommonLogsColumns } from '../columns/common-logs-columns'
import { CommonLogsFilterBar } from '../common-logs-filter-bar'
import { CompactDateTimeRangePicker } from '../compact-date-time-range-picker'
import { DetailsDialog } from '../dialogs/details-dialog'
import { UsageLogsProvider, useLogsViewScope } from '../usage-logs-provider'

const sampleLog: UsageLog = {
  id: 1,
  user_id: 42,
  created_at: 1798700000,
  type: 2,
  content: '',
  username: 'alice',
  token_name: 'prod-key',
  model_name: 'gpt-5-mini',
  quota: 1000,
  prompt_tokens: 100,
  completion_tokens: 50,
  use_time: 2,
  is_stream: true,
  channel: 12,
  channel_name: 'OpenAI Main',
  token_id: 7,
  group: 'premium',
  ip: '192.0.2.1',
  request_id: 'req-abc-123',
  upstream_request_id: 'up-xyz-789',
  other: '',
}

const sampleLogs: UsageLog[] = [sampleLog]

function TableAndFilterFixture(props: { showDetails?: boolean }) {
  const { isAdminView, isRootView } = useLogsViewScope()
  const columns = useCommonLogsColumns(isAdminView, isRootView, false)
  const [detailsOpen, setDetailsOpen] = useState(Boolean(props.showDetails))
  const table = useReactTable({
    data: sampleLogs,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <div>
      <CommonLogsFilterBar table={table} />
      <table>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {detailsOpen && (
        <DetailsDialog
          log={sampleLog}
          isAdmin={isAdminView}
          isRoot={isRootView}
          open={detailsOpen}
          onOpenChange={setDetailsOpen}
        />
      )}
    </div>
  )
}

async function renderQuickFilters(options?: {
  initialEntry?: string
  role?: number
  showDetails?: boolean
}) {
  if (options?.role != null) {
    useAuthStore
      .getState()
      .auth.setUser({ id: 1, username: 'viewer', role: options.role })
  }
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/user/self/groups') {
      return {
        data: {
          success: true,
          data: {
            default: { desc: '', ratio: 1 },
            premium: { desc: '', ratio: 2 },
          },
        },
      }
    }
    if (url === '/api/group/') {
      return { data: { success: true, data: ['default', 'premium'] } }
    }
    if (url === '/api/user/models') {
      return { data: { success: true, data: ['claude-sonnet', 'gpt-5-mini'] } }
    }
    if (url === '/api/token/?p=1&size=100') {
      return {
        data: {
          success: true,
          data: { items: [{ name: 'prod-key' }, { name: 'dev-key' }] },
        },
      }
    }
    if (url === '/api/channel?p=1&page_size=100') {
      return {
        data: {
          success: true,
          data: {
            items: [
              { id: 12, name: 'OpenAI Main' },
              { id: 25, name: 'Anthropic Backup' },
            ],
          },
        },
      }
    }
    return { data: { success: true, data: { quota: 0, rpm: 0, tpm: 0 } } }
  })

  const root = createRootRoute()
  const auth = createRoute({ getParentRoute: () => root, id: '_authenticated' })
  const logs = createRoute({
    getParentRoute: () => auth,
    path: '/usage-logs/$section',
    component: () => (
      <UsageLogsProvider>
        <TableAndFilterFixture showDetails={options?.showDetails} />
      </UsageLogsProvider>
    ),
    validateSearch: (search: Record<string, unknown>) => search,
  })
  const router = createRouter({
    routeTree: root.addChildren([auth.addChildren([logs])]),
    history: createMemoryHistory({
      initialEntries: [options?.initialEntry ?? '/usage-logs/common'],
    }),
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  if (options?.showDetails) {
    await screen.findByRole('dialog')
  } else {
    await screen.findByRole('combobox', { name: 'Model Name' })
  }
  return router
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
  useAuthStore.getState().auth.setUser(null)
})

it('switches common log types immediately with one click on quick type pills', async () => {
  const router = await renderQuickFilters({
    initialEntry: '/usage-logs/common?page=3&model=gpt-5-mini',
  })
  const errorButton = screen.getByRole('button', { name: 'Error' })
  expect(errorButton).toHaveAttribute('aria-pressed', 'false')
  await userEvent.click(errorButton)
  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({
      page: 1,
      type: ['5'],
      model: 'gpt-5-mini',
    })
  )
  expect(screen.getByRole('button', { name: 'Error' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
})

it('displays active filter chips including collapsed advanced filters, masks sensitive values, and removes individual chips', async () => {
  const router = await renderQuickFilters({
    role: 10,
    initialEntry:
      '/usage-logs/common?type=%5B%225%22%5D&model=gpt-5-mini&username=alice&channel=12',
  })
  const chips = await screen.findByRole('region', { name: 'Active filters' })
  expect(within(chips).getByText('Error')).toBeVisible()
  expect(within(chips).getByText('gpt-5-mini')).toBeVisible()
  expect(within(chips).getByText('alice')).toBeVisible()
  expect(within(chips).getByText('#12 · OpenAI Main')).toBeVisible()

  await userEvent.click(screen.getByRole('button', { name: 'Hide' }))
  expect(within(chips).queryByText('alice')).not.toBeInTheDocument()
  expect(within(chips).getByText('#12')).toBeVisible()

  await userEvent.click(
    within(chips).getByRole('button', { name: 'Remove filter Username' })
  )
  await waitFor(() => {
    expect(router.state.location.search).not.toHaveProperty('username')
    expect(router.state.location.search).toMatchObject({
      model: 'gpt-5-mini',
      channel: '12',
      type: ['5'],
    })
  })
})

it('offers searchable Model, Token, and Channel combobox choices, trims pasted spaces, and clears individual inputs', async () => {
  const router = await renderQuickFilters({ role: 10 })
  const modelInput = screen.getByRole('combobox', { name: 'Model Name' })
  await userEvent.click(modelInput)
  expect(
    await screen.findByRole('option', { name: 'claude-sonnet' })
  ).toBeVisible()
  await userEvent.type(modelInput, '  gpt-5-mini  ')
  await userEvent.click(screen.getByRole('button', { name: 'Expand' }))
  const channelInput = screen.getByRole('combobox', { name: 'Channel ID' })
  await userEvent.click(channelInput)
  await userEvent.type(channelInput, 'Anthropic')
  await userEvent.click(
    await screen.findByRole('option', { name: '#25 · Anthropic Backup' })
  )
  await userEvent.click(screen.getByRole('button', { name: 'Search' }))
  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({
      model: 'gpt-5-mini',
      channel: '25',
    })
  )

  const clearButtons = screen.getAllByRole('button', { name: 'Clear' })
  await userEvent.click(clearButtons[0])
  expect(modelInput).toHaveValue('')
})

it('applies desktop date range presets immediately and enables Reset for custom ranges', async () => {
  const router = await renderQuickFilters()
  expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: /^\d{4}-\d{2}/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Last 1 hour' }))
  await waitFor(() => {
    expect(router.state.location.search).toHaveProperty('startTime')
    expect(router.state.location.search).toHaveProperty('endTime')
  })
  expect(screen.getByRole('button', { name: 'Reset' })).toBeEnabled()
})

it('rejects an inverted custom date range before applying', async () => {
  const onChange = vi.fn()
  render(
    <CompactDateTimeRangePicker
      start={new Date(2026, 8, 8, 10, 0, 0)}
      end={new Date(2026, 8, 8, 12, 0, 0)}
      onChange={onChange}
    />
  )
  await userEvent.click(screen.getByRole('button', { name: /^2026/ }))
  fireEvent.change(screen.getByLabelText('End Time'), {
    target: { value: '2026-09-08T08:00:00' },
  })
  expect(screen.getByRole('alert')).toHaveTextContent(
    'End time must be after start time.'
  )
  expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
  expect(onChange).not.toHaveBeenCalled()
})

it('drills down into filtered logs directly from table row quick-filter buttons and DetailsDialog', async () => {
  const router = await renderQuickFilters({ role: 10, showDetails: true })
  const dialog = await screen.findByRole('dialog')
  await userEvent.click(
    within(dialog).getByRole('button', { name: 'Filter by request ID' })
  )
  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({
      requestId: 'req-abc-123',
      page: 1,
    })
  )
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  )

  await userEvent.click(
    screen.getByRole('button', { name: 'Filter by channel #12' })
  )
  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({
      requestId: 'req-abc-123',
      channel: '12',
      page: 1,
    })
  )
})

it('defaults to full current day even late at night and supports stepping previous/next day', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 31, 23, 30, 0))

  const defaults = getDefaultTimeRange()
  expect(defaults.start).toEqual(new Date(2026, 11, 31, 0, 0, 0, 0))
  expect(defaults.end).toEqual(new Date(2026, 11, 31, 23, 59, 59, 999))
  expect(isDefaultTodayRange(defaults.start, defaults.end)).toBe(true)

  const router = await renderQuickFilters()
  const trigger = screen.getByRole('button', {
    name: '2026-12-31 00:00:00 ~ 2026-12-31 23:59:59',
  })
  expect(trigger).toBeVisible()
  expect(within(trigger).getByText('Today')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Next period' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled()

  await userEvent.click(screen.getByRole('button', { name: 'Previous period' }))
  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({
      startTime: new Date(2026, 11, 30, 0, 0, 0, 0).getTime(),
      endTime: new Date(2026, 11, 30, 23, 59, 59, 999).getTime(),
    })
  )
  expect(screen.getByRole('button', { name: 'Reset' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Next period' })).toBeEnabled()

  await userEvent.click(screen.getByRole('button', { name: 'Next period' }))
  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({
      startTime: new Date(2026, 11, 31, 0, 0, 0, 0).getTime(),
      endTime: new Date(2026, 11, 31, 23, 59, 59, 999).getTime(),
    })
  )
  expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled()
})

it('supports visual calendar range selection, full-day snap, and clearing optional ranges', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 8, 20, 12, 0, 0))
  const onChange = vi.fn()
  render(
    <CompactDateTimeRangePicker
      clearable
      start={new Date(2026, 8, 7, 9, 30, 15)}
      end={new Date(2026, 8, 8, 17, 45, 59)}
      onChange={onChange}
    />
  )

  await userEvent.click(screen.getByRole('button', { name: /^2026/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Full day' }))
  await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
  expect(onChange).toHaveBeenLastCalledWith({
    start: new Date(2026, 8, 7, 0, 0, 0),
    end: new Date(2026, 8, 8, 23, 59, 59),
  })

  await userEvent.click(screen.getByRole('button', { name: /^2026/ }))
  await userEvent.click(screen.getByRole('button', { name: /September 10/i }))
  await userEvent.click(screen.getByRole('button', { name: /September 12/i }))
  await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
  expect(onChange).toHaveBeenLastCalledWith({
    start: new Date(2026, 8, 10, 0, 0, 0),
    end: new Date(2026, 8, 12, 23, 59, 59),
  })

  await userEvent.click(screen.getByRole('button', { name: /^2026/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
  expect(onChange).toHaveBeenLastCalledWith({
    start: undefined,
    end: undefined,
  })
})
