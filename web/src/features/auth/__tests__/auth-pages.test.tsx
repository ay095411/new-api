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
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import en from '@/i18n/locales/en.json'
import zh from '@/i18n/locales/zh.json'
import { STATUS_QUERY_KEY } from '@/lib/status-query'

import { ForgotPassword } from '../forgot-password'
import { SignIn } from '../sign-in'
import { SignUp } from '../sign-up'
import type { SystemStatus } from '../types'

async function renderAuthRoute(
  initialPath: '/sign-in' | '/sign-up' | '/forgot-password',
  status: SystemStatus
) {
  const i18n = createInstance()
  await i18n.use(initReactI18next).init({
    lng: 'zh',
    fallbackLng: false,
    nsSeparator: false,
    resources: { en, zh },
    interpolation: { escapeValue: false },
  })

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  queryClient.setQueryData(STATUS_QUERY_KEY, status)

  const root = createRootRoute({ component: Outlet })
  const auth = createRoute({ getParentRoute: () => root, id: '(auth)' })
  const routes = [
    createRoute({ getParentRoute: () => root, path: '/', component: Outlet }),
    auth.addChildren([
      createRoute({
        getParentRoute: () => auth,
        path: '/sign-in',
        component: SignIn,
      }),
    ]),
    createRoute({
      getParentRoute: () => root,
      path: '/sign-up',
      component: SignUp,
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/forgot-password',
      component: ForgotPassword,
    }),
  ]
  const router = createRouter({
    routeTree: root.addChildren(routes),
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  })
  await router.load()

  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>
  )

  return { queryClient, i18n }
}

describe('auth entry pages', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    cleanup()
  })

  it('shows language/theme switchers, places credentials before OAuth with bg-card divider, and uses autocomplete on sign-in', async () => {
    await renderAuthRoute('/sign-in', {
      github_oauth: true,
      user_agreement_enabled: true,
    })

    expect(
      await screen.findByRole('button', { name: '更改语言' })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '切换主题' })).toBeInTheDocument()

    const usernameInput = screen.getByPlaceholderText(
      '输入您的用户名或电子邮件'
    )
    expect(usernameInput).toHaveAttribute('autocomplete', 'username')
    const passwordInput = screen.getByPlaceholderText('输入密码')
    expect(passwordInput).toHaveAttribute('autocomplete', 'current-password')

    const signInButton = screen.getByRole('button', { name: '登录' })
    const githubButton = screen.getByRole('button', {
      name: /使用 GitHub 继续/,
    })
    expect(
      Boolean(
        signInButton.compareDocumentPosition(githubButton) &
        Node.DOCUMENT_POSITION_FOLLOWING
      )
    ).toBe(true)

    expect(screen.getByText('或继续使用')).toHaveClass('bg-card')
  })

  it('keeps credential labels and password visibility accessible when registration is closed', async () => {
    const user = userEvent.setup()
    await renderAuthRoute('/sign-in', { register_enabled: false })
    expect(await screen.findByRole('heading', { name: '登录' })).toBeVisible()
    expect(screen.queryByRole('link', { name: '注册' })).toBeNull()
    expect(screen.getByLabelText('用户名或电子邮件')).toBeVisible()
    const password = screen.getByLabelText('密码')
    expect(password).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: '显示密码' }))
    expect(password).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: '隐藏密码' }))
    expect(password).toHaveAttribute('type', 'password')
  })

  it('translates Email label, offers Back to login, and hides Sign up when registration is closed on forgot-password', async () => {
    await renderAuthRoute('/forgot-password', {
      register_enabled: false,
    })

    const emailInput = await screen.findByLabelText('邮箱')
    expect(emailInput).toHaveAttribute('type', 'email')
    expect(emailInput).toHaveAttribute('autocomplete', 'email')

    expect(screen.getByRole('link', { name: '返回登录' })).toHaveAttribute(
      'href',
      '/sign-in'
    )
    expect(screen.queryByRole('link', { name: '注册' })).toBeNull()
  })

  it('shows a closed registration notice when registration is disabled and opens shared WeChat dialog when enabled', async () => {
    const user = userEvent.setup()
    await renderAuthRoute('/sign-up', {
      register_enabled: false,
    })

    expect(await screen.findByText('当前暂未开放新用户注册。')).toBeVisible()
    expect(screen.getByRole('link', { name: '返回登录' })).toHaveAttribute(
      'href',
      '/sign-in'
    )
    expect(screen.queryByPlaceholderText('输入您的用户名')).toBeNull()

    cleanup()
    window.history.replaceState(null, '', '/sign-up?aff=INVITE99')
    await renderAuthRoute('/sign-up', {
      register_enabled: true,
      wechat_login: true,
      wechat_qrcode: '/uploads/wechat.png',
    })

    expect(await screen.findByText('INVITE99')).toBeVisible()
    await user.click(screen.getByRole('button', { name: /使用 微信 继续/ }))
    expect(await screen.findByAltText('微信登录二维码')).toHaveAttribute(
      'src',
      '/uploads/wechat.png'
    )
  })

  it('keeps sign-up labels, email verification fields, and password visibility accessible', async () => {
    const user = userEvent.setup()
    await renderAuthRoute('/sign-up', {
      register_enabled: true,
      email_verification: true,
    })

    expect(
      await screen.findByRole('heading', { name: '创建一个账户' })
    ).toBeVisible()
    expect(screen.getByLabelText('用户名')).toHaveAttribute(
      'autocomplete',
      'username'
    )
    const password = screen.getByLabelText('密码')
    const confirmPassword = screen.getByLabelText('确认密码')
    expect(password).toHaveAttribute('type', 'password')
    expect(confirmPassword).toHaveAttribute('type', 'password')

    const toggleButtons = screen.getAllByRole('button', { name: '显示密码' })
    expect(toggleButtons).toHaveLength(2)
    await user.click(toggleButtons[0])
    expect(password).toHaveAttribute('type', 'text')
    await user.click(toggleButtons[1])
    expect(confirmPassword).toHaveAttribute('type', 'text')

    expect(screen.getByLabelText('电子邮件（验证必需）')).toHaveAttribute(
      'autocomplete',
      'email'
    )
    expect(screen.getByLabelText('验证码')).toHaveAttribute(
      'autocomplete',
      'one-time-code'
    )
  })
})
