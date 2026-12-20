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
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CTA } from '../sections/cta'
import { FeaturedModels } from '../sections/featured-models'
import { Features } from '../sections/features'
import { Hero } from '../sections/hero'
import { HowItWorks } from '../sections/how-it-works'
import { Stats } from '../sections/stats'

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  pricingData: {
    models: [
      {
        id: 1,
        model_name: 'gpt-4o',
        vendor_name: 'OpenAI',
        quota_type: 0,
        model_ratio: 1,
        completion_ratio: 3,
        enable_groups: ['default'],
        group_ratio: { default: 1 },
        supported_endpoint_types: ['openai'],
      },
    ],
    vendors: [{ id: 1, name: 'OpenAI' }],
    groupRatio: { default: 1 },
    usableGroup: { default: { desc: 'Default', ratio: 1 } },
    endpointMap: { openai: {} },
    autoGroups: [],
    modelOrder: { recommended: ['gpt-4o'], requests: [], tokens: [] },
    isLoading: false,
    priceRate: 1,
    usdExchangeRate: 1,
  },
}))

vi.mock('@visactor/react-vchart', () => ({ VChart: () => null }))

vi.mock('@tanstack/react-router', () => ({
  Link: (props: {
    to: string
    children: React.ReactNode
    className?: string
  }) => (
    <a href={props.to} className={props.className}>
      {props.children}
    </a>
  ),
  useNavigate: () => mocks.navigate,
}))

vi.mock('@/features/pricing/hooks/use-pricing-data', () => ({
  usePricingData: () => mocks.pricingData,
}))

vi.mock('../../hooks', () => ({
  usePricingModuleAccess: () => ({ enabled: true, dataAvailable: true }),
  useHomePageContent: () => ({ content: '', isLoaded: true, isUrl: false }),
}))

vi.mock('@/hooks/use-status', () => ({
  useStatus: () => ({ status: {} }),
}))

let queryClient: QueryClient

beforeEach(() => {
  mocks.navigate.mockReset()
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
})

afterEach(() => {
  queryClient.clear()
})

describe('home sections', () => {
  it('renders FeaturedModels in a 4-column grid with only model name and 24h status', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <FeaturedModels />
      </QueryClientProvider>
    )

    expect(screen.getByRole('heading', { name: 'gpt-4o' })).toBeVisible()
    expect(
      screen.getByLabelText('Performance metrics for the last 24 hours')
    ).toBeVisible()
    expect(
      screen.queryByRole('group', { name: 'Pricing' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Try in Playground' })
    ).not.toBeInTheDocument()

    const grid = screen
      .getByRole('heading', { name: 'gpt-4o' })
      .closest('[data-slot="card"]')?.parentElement
    expect(grid).toHaveClass('xl:grid-cols-4')
  })

  it('switches Quickstart code samples including Anthropic and shows Playground CTA when authenticated', async () => {
    const user = userEvent.setup()
    render(<HowItWorks isAuthenticated />)

    expect(
      screen.getByRole('link', { name: 'Try in Playground' })
    ).toHaveAttribute('href', '/playground')

    await user.click(screen.getByRole('tab', { name: 'Anthropic' }))
    expect(screen.getByRole('tabpanel')).toHaveTextContent('/v1/messages')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('x-api-key')
  })

  it('keeps long translated setup actions within the available card width', () => {
    render(<HowItWorks />)
    expect(screen.getByRole('link', { name: 'Read API Docs' })).toHaveClass(
      'max-w-full',
      'whitespace-normal'
    )
  })

  it('keeps the illustrated sign-up prompt decorative and hides it after sign-in', () => {
    const { rerender } = render(<CTA />)
    expect(screen.getByRole('link', { name: 'Get Started' })).toHaveAttribute(
      'href',
      '/sign-up'
    )
    expect(
      screen.getByRole('link', { name: 'Browse models & pricing' })
    ).toHaveClass('whitespace-normal')
    const illustration = document.querySelector('img')
    expect(illustration).toHaveAttribute('alt', '')
    expect(illustration).toHaveAttribute('loading', 'lazy')
    rerender(<CTA isAuthenticated />)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('lets keyboard users switch Quickstart samples and scroll the selected code', async () => {
    const user = userEvent.setup()
    render(<HowItWorks />)
    screen.getByRole('tab', { name: 'REST API' }).focus()
    await user.keyboard('{ArrowRight}')
    expect(
      screen.getByRole('tab', { name: 'OpenAI SDK', selected: true })
    ).toHaveFocus()
    const code = screen.getByRole('tabpanel', { name: 'OpenAI SDK' })
    expect(code).toHaveTextContent('from openai import OpenAI')
    expect(code).toHaveAttribute('tabindex', '0')
    expect(code).toHaveClass('overflow-x-auto')
    expect(code.querySelector('pre')).toHaveClass(
      'whitespace-pre-wrap',
      'wrap-anywhere'
    )
  })

  it('stacks the three capability values in narrow cards and wraps long translations', () => {
    render(<Features />)
    const example =
      screen.getByText('Dynamic Pricing').parentElement?.parentElement
    expect(example).toHaveClass(
      'grid-cols-1',
      '@xs:grid-cols-3',
      'wrap-anywhere'
    )
  })

  it('switches Hero gateway protocol preview tabs and updates auth CTA', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<Hero isAuthenticated={false} />)

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: "Welcome to Naifufu's little AI world!",
      })
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Get Started' })).toHaveAttribute(
      'href',
      '/sign-up'
    )
    expect(screen.getByRole('tabpanel')).toHaveTextContent(
      '/v1/chat/completions'
    )
    expect(screen.getByRole('tabpanel')).toHaveTextContent('"model": "gpt-4o"')

    await user.click(screen.getByRole('tab', { name: 'Anthropic' }))
    expect(screen.getByRole('tabpanel')).toHaveTextContent('/v1/messages')

    await user.click(screen.getByRole('tab', { name: 'Gemini' }))
    expect(screen.getByRole('tabpanel')).toHaveTextContent(
      '/v1beta/models/gpt-4o:generateContent'
    )
    const protocolTablist = screen.getByRole('tablist', { name: 'Protocol' })
    expect(protocolTablist).toHaveClass('shrink-0')
    expect(protocolTablist.parentElement).not.toHaveClass('flex-wrap')

    rerender(<Hero isAuthenticated />)
    expect(
      screen.getByRole('link', { name: 'Go to Dashboard' })
    ).toHaveAttribute('href', '/dashboard')
  })

  it('allows long metric labels to wrap instead of crowding the next statistic', () => {
    render(<Stats />)
    const label = screen.getByText('upstream providers')
    expect(label.parentElement).toHaveClass('min-w-0', 'wrap-anywhere')
    expect(label.parentElement?.parentElement).toHaveClass('flex-wrap')
  })

  it('renders the capability bento cards with platform highlights', () => {
    render(<Features />)

    expect(screen.getByText('Switch models with one field')).toBeVisible()
    expect(
      screen.getByText('Channel health and automatic failover')
    ).toBeVisible()
    expect(screen.getByText('Transparent, usage-based billing')).toBeVisible()
    expect(screen.getByText('Every protocol, every modality')).toBeVisible()
  })
})
