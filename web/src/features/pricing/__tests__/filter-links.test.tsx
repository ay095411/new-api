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
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'

import { MODALITIES } from '../constants'
import { useFilters } from '../hooks/use-filters'

function FilterControls() {
  const filters = useFilters([])
  return (
    <>
      <output aria-label='Category'>{filters.modalityFilter}</output>
      <input
        aria-label='Search'
        value={filters.searchInput}
        onChange={(event) => filters.setSearchInput(event.target.value)}
      />
      <button
        type='button'
        onClick={() => filters.setModalityFilter(MODALITIES.VIDEO)}
      >
        Video
      </button>
      <button type='button' onClick={filters.clearFilters}>
        Clear filters
      </button>
      <button type='button' onClick={filters.clearAll}>
        Clear all
      </button>
      <button type='button' onClick={filters.clearSearch}>
        Clear search
      </button>
    </>
  )
}

async function openCatalog(url: string) {
  const root = createRootRoute()
  const pricing = createRoute({ getParentRoute: () => root, path: 'pricing' })
  const index = createRoute({
    getParentRoute: () => pricing,
    path: '/',
    component: FilterControls,
  })
  const router = createRouter({
    routeTree: root.addChildren([pricing.addChildren([index])]),
    history: createMemoryHistory({ initialEntries: [url] }),
  })
  await router.load()
  render(<RouterProvider router={router} />)
  return router
}

it('removes cleared homepage filters from the link on reload while keeping view preferences', async () => {
  const user = userEvent.setup()
  const router = await openCatalog(
    '/pricing?modality=image&vendor=example&view=table'
  )
  expect(screen.getByLabelText('Category')).toHaveTextContent('image')
  await user.click(screen.getByRole('button', { name: 'Clear filters' }))
  await waitFor(() =>
    expect(router.state.location.search).toEqual({ view: 'table' })
  )
  expect(screen.getByLabelText('Category')).toHaveTextContent('all')
  expect(router.history.length).toBe(1)
})

it('resets category and search together when an empty result is cleared', async () => {
  const user = userEvent.setup()
  const router = await openCatalog(
    '/pricing?modality=image&search=sample&sort=name'
  )
  await user.click(screen.getByRole('button', { name: 'Clear all' }))
  await waitFor(() =>
    expect(router.state.location.search).toEqual({ sort: 'name' })
  )
  expect(screen.getByLabelText('Category')).toHaveTextContent('all')
  expect(screen.getByRole('textbox')).toHaveValue('')
})

it('replaces a linked category without recording newly typed search text', async () => {
  const user = userEvent.setup()
  const router = await openCatalog('/pricing?modality=image&search=sample')
  await user.click(screen.getByRole('button', { name: 'Video' }))
  await waitFor(() =>
    expect(router.state.location.search).toEqual({
      modality: 'video',
      search: 'sample',
    })
  )
  const input = screen.getByRole('textbox')
  await user.type(input, ' new')
  expect(input).toHaveValue('sample new')
  await waitFor(() =>
    expect(router.state.location.search).toEqual({ modality: 'video' })
  )
  await user.click(screen.getByRole('button', { name: 'Clear search' }))
  expect(input).toHaveValue('')
  expect(router.state.location.search).toEqual({ modality: 'video' })
})
