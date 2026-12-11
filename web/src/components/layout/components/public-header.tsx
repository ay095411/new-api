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
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { LanguageSwitcher } from '@/components/language-switcher'
import { NotificationPopover } from '@/components/notification-popover'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { SystemUpdateAction } from '@/features/system-update/system-update-action'
import { useNotifications } from '@/hooks/use-notifications'
import { useSystemConfig } from '@/hooks/use-system-config'
import { useTopNavLinks } from '@/hooks/use-top-nav-links'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import { defaultTopNavLinks } from '../config/top-nav.config'
import type { TopNavLink } from '../types'
import { HeaderLogo } from './header-logo'

const AUTH_PROMPT_SECONDS = 5

type AuthPromptTarget = {
  title: string
  href: string
}

export interface PublicHeaderProps {
  navLinks?: TopNavLink[]
  mobileLinks?: TopNavLink[]
  navContent?: React.ReactNode
  showThemeSwitch?: boolean
  showLanguageSwitcher?: boolean
  logo?: React.ReactNode
  siteName?: string
  homeUrl?: string
  leftContent?: React.ReactNode
  rightContent?: React.ReactNode
  showNavigation?: boolean
  showAuthButtons?: boolean
  showNotifications?: boolean
  className?: string
}

export function PublicHeader(props: PublicHeaderProps) {
  const {
    navLinks = defaultTopNavLinks,
    showThemeSwitch = true,
    showLanguageSwitcher = true,
    logo: customLogo,
    siteName: customSiteName,
    homeUrl = '/',
    showAuthButtons = true,
    showNotifications = true,
  } = props

  const { t } = useTranslation()
  const navigate = useNavigate()
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [authPromptTarget, setAuthPromptTarget] =
    useState<AuthPromptTarget | null>(null)
  const [authPromptSecondsLeft, setAuthPromptSecondsLeft] =
    useState(AUTH_PROMPT_SECONDS)
  const { auth } = useAuthStore()
  const {
    systemName,
    logo: systemLogo,
    loading,
    logoLoaded,
  } = useSystemConfig()
  const dynamicLinks = useTopNavLinks()
  const notifications = useNotifications()
  const routerState = useRouterState()
  const pathname = routerState.location.pathname
  const links = dynamicLinks.length > 0 ? dynamicLinks : navLinks

  const navRef = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<(HTMLElement | null)[]>([])
  const [indicator, setIndicator] = useState<{
    left: number
    width: number
  } | null>(null)

  // A tab stays selected on its own sub-pages (`/pricing/xxx` keeps
  // "Model Square" highlighted) instead of dropping back to no selection.
  const isActivePath = useCallback(
    (href: string) => {
      if (href === '/') return pathname === '/'
      return pathname === href || pathname.startsWith(`${href}/`)
    },
    [pathname]
  )

  const activeTabIndex = links.findIndex(
    (link) => !link.disabled && !link.external && isActivePath(link.href)
  )
  // The nav regenerates its link objects on every render, so the effect below
  // keys off this content signature rather than the array identity.
  const tabSignature = links
    .map((link) => `${link.title}:${link.href}`)
    .join('|')

  useLayoutEffect(() => {
    const container = navRef.current
    if (!container) return

    const measure = () => {
      const active =
        activeTabIndex >= 0 ? tabRefs.current[activeTabIndex] : null
      const next = active
        ? { left: active.offsetLeft, width: active.offsetWidth }
        : null
      setIndicator((previous) => {
        if (!previous && !next) return previous
        if (
          previous &&
          next &&
          previous.left === next.left &&
          previous.width === next.width
        ) {
          return previous
        }
        return next
      })
    }

    measure()
    // Language switches, font loads and the compact scrolled header all resize
    // the row without re-rendering this component.
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [activeTabIndex, tabSignature])

  const user = auth.user
  const isAuthenticated = !!user
  const displaySiteName = customSiteName || systemName

  let logoContent: ReactNode = (
    <HeaderLogo
      src={systemLogo}
      loading={loading}
      logoLoaded={logoLoaded}
      className='size-full rounded-lg object-contain'
    />
  )
  if (customLogo) logoContent = customLogo
  if (loading) logoContent = <Skeleton className='size-full rounded-lg' />

  let authContent = (
    <Button
      size='sm'
      className='bg-foreground text-background hover:bg-foreground/90 h-8 rounded-full px-3.5 text-xs font-medium'
      render={<Link to='/sign-in' />}
    >
      {t('Sign in')}
    </Button>
  )
  if (isAuthenticated) authContent = <ProfileDropdown />
  if (loading) authContent = <Skeleton className='h-8 w-20 rounded-lg' />

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [mobileOpen])

  useEffect(() => {
    if (!authPromptTarget) return

    const intervalId = window.setInterval(() => {
      setAuthPromptSecondsLeft((seconds) => Math.max(seconds - 1, 0))
    }, 1000)

    const timeoutId = window.setTimeout(() => {
      const redirect = authPromptTarget.href
      setAuthPromptTarget(null)
      navigate({ to: '/sign-in', search: { redirect } })
    }, AUTH_PROMPT_SECONDS * 1000)

    return () => {
      window.clearInterval(intervalId)
      window.clearTimeout(timeoutId)
    }
  }, [authPromptTarget, navigate])

  const closeAuthPrompt = useCallback(() => {
    setAuthPromptTarget(null)
    setAuthPromptSecondsLeft(AUTH_PROMPT_SECONDS)
  }, [])

  const navigateToSignIn = useCallback(() => {
    const redirect = authPromptTarget?.href || '/'
    setAuthPromptTarget(null)
    navigate({ to: '/sign-in', search: { redirect } })
  }, [authPromptTarget?.href, navigate])

  const handleNavLinkClick = useCallback(
    (
      event: React.MouseEvent<HTMLAnchorElement>,
      link: TopNavLink,
      closeMobile = false
    ) => {
      if (link.disabled) {
        event.preventDefault()
        return
      }

      if (link.requiresAuth) {
        event.preventDefault()
        if (closeMobile) {
          setMobileOpen(false)
        }
        setAuthPromptSecondsLeft(AUTH_PROMPT_SECONDS)
        setAuthPromptTarget({
          title: t(link.title),
          href: link.href,
        })
        return
      }

      if (closeMobile) {
        setMobileOpen(false)
      }
    },
    [t]
  )

  return (
    <>
      <header className='pointer-events-none fixed inset-x-0 top-[var(--top-notice-height,0px)] z-50'>
        <div
          className={cn(
            'pointer-events-auto mx-auto transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
            scrolled ? 'max-w-[58rem] px-3 pt-3' : 'max-w-7xl px-4 pt-0 md:px-6'
          )}
        >
          <nav
            className={cn(
              'flex items-center justify-between gap-2 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
              scrolled
                ? 'bg-background/60 ring-border/50 h-12 rounded-2xl pr-1.5 pl-4 shadow-[0_2px_16px_-6px_rgba(0,0,0,0.08),0_0_0_0.5px_rgba(0,0,0,0.02)] ring-[0.5px] backdrop-blur-2xl dark:shadow-[0_2px_16px_-6px_rgba(0,0,0,0.4)]'
                : 'h-16 px-2'
            )}
          >
            {/* Logo */}
            <div className='@container/system-brand flex min-w-0 flex-1 items-center gap-1 lg:min-w-36'>
              <Link
                to={homeUrl}
                className='group flex min-w-0 items-center gap-2.5'
              >
                <div className='flex size-7 shrink-0 items-center justify-center transition-all duration-300 group-hover:scale-105'>
                  {logoContent}
                </div>
                <span
                  className='max-w-48 truncate text-sm font-semibold tracking-tight'
                  title={displaySiteName}
                >
                  {loading ? (
                    <Skeleton className='h-4 w-16' />
                  ) : (
                    displaySiteName
                  )}
                </span>
              </Link>
              <SystemUpdateAction presentation='version' />
            </div>

            {/* Desktop nav */}
            <div
              ref={navRef}
              data-testid='nav-tabs'
              className='relative hidden min-w-0 items-center gap-0.5 lg:flex'
            >
              {/* One shared pill glides between tabs, so switching reads as a
                  single movement instead of two independent backgrounds. */}
              <span
                aria-hidden
                data-testid='nav-active-indicator'
                data-visible={indicator ? 'true' : 'false'}
                className={cn(
                  'bg-background ring-border/70 pointer-events-none absolute inset-y-0 my-auto h-8 rounded-full shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none',
                  indicator ? 'opacity-100' : 'opacity-0'
                )}
                style={{
                  transform: `translateX(${indicator?.left ?? 0}px)`,
                  width: indicator?.width ?? 0,
                }}
              />
              {links.map((link, index) => {
                if (link.disabled) {
                  return (
                    <button
                      key={`${link.title}:${link.href}`}
                      type='button'
                      aria-disabled='true'
                      title={
                        link.badge
                          ? `${t(link.title)} · ${t(link.badge)}`
                          : t(link.title)
                      }
                      onClick={(event) => event.preventDefault()}
                      className='text-muted-foreground/80 relative inline-flex shrink-0 cursor-default items-center rounded-full px-3 py-1.5 text-sm font-medium select-none'
                    >
                      <span>{t(link.title)}</span>
                      {link.badge && (
                        <span className='-mt-2.5 ml-1 inline-flex shrink-0 items-center rounded-full border border-amber-500/25 bg-amber-500/12 px-1.5 py-[1.5px] text-[9.5px] leading-none font-medium whitespace-nowrap text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/15 dark:text-amber-300'>
                          {t(link.badge)}
                        </span>
                      )}
                    </button>
                  )
                }
                const isActive = !link.external && isActivePath(link.href)
                const tabClassName = cn(
                  'relative min-w-0 truncate rounded-full px-3 py-1.5 text-sm font-medium transition-colors duration-200',
                  isActive
                    ? 'text-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                )
                if (link.external || link.newTab) {
                  return (
                    <a
                      key={`${link.title}:${link.href}`}
                      ref={(element) => {
                        tabRefs.current[index] = element
                      }}
                      href={link.href}
                      title={t(link.title)}
                      target='_blank'
                      rel='noopener noreferrer'
                      onClick={(event) => handleNavLinkClick(event, link)}
                      className={tabClassName}
                    >
                      {t(link.title)}
                      {link.badge && (
                        <span className='ml-1 inline-flex shrink-0 items-center rounded-full border border-amber-500/25 bg-amber-500/12 px-1.5 py-[1.5px] text-[9.5px] leading-none font-medium whitespace-nowrap align-middle text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/15 dark:text-amber-300'>
                          {t(link.badge)}
                        </span>
                      )}
                    </a>
                  )
                }
                return (
                  <Link
                    key={`${link.title}:${link.href}`}
                    ref={(element) => {
                      tabRefs.current[index] = element
                    }}
                    to={link.href}
                    title={t(link.title)}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={(event) => handleNavLinkClick(event, link)}
                    className={tabClassName}
                  >
                    {t(link.title)}
                    {link.badge && (
                      <span className='ml-1 inline-flex shrink-0 items-center rounded-full border border-amber-500/25 bg-amber-500/12 px-1.5 py-[1.5px] text-[9.5px] leading-none font-medium whitespace-nowrap align-middle text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/15 dark:text-amber-300'>
                        {t(link.badge)}
                      </span>
                    )}
                  </Link>
                )
              })}

              {(showLanguageSwitcher ||
                showThemeSwitch ||
                showNotifications) && (
                <div className='bg-border/40 mx-2 h-4 w-px' />
              )}

              {showLanguageSwitcher && <LanguageSwitcher />}
              {showThemeSwitch && <ThemeSwitch />}
              {showNotifications && (
                <NotificationPopover
                  open={notifications.popoverOpen}
                  onOpenChange={notifications.setPopoverOpen}
                  unreadCount={notifications.unreadCount}
                  activeTab={notifications.activeTab}
                  onTabChange={notifications.setActiveTab}
                  notice={notifications.notice}
                  announcements={notifications.announcements}
                  loading={notifications.loading}
                />
              )}

              {showAuthButtons && (
                <>
                  <div className='bg-border/40 mx-1 h-4 w-px' />
                  {authContent}
                </>
              )}
            </div>

            {/* Mobile: compact actions + hamburger */}
            <div className='flex shrink-0 items-center gap-2 lg:hidden'>
              {showThemeSwitch && <ThemeSwitch />}
              {showAuthButtons && !loading && isAuthenticated && (
                <ProfileDropdown />
              )}
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='size-9'
                onClick={() => setMobileOpen((v) => !v)}
                aria-label={t('Toggle navigation menu')}
              >
                <div className='relative size-4'>
                  <span
                    className={cn(
                      'absolute inset-x-0 block h-[1.5px] origin-center rounded-full bg-current transition-all duration-300',
                      mobileOpen ? 'top-[7px] rotate-45' : 'top-[3px]'
                    )}
                  />
                  <span
                    className={cn(
                      'absolute inset-x-0 top-[7px] block h-[1.5px] rounded-full bg-current transition-all duration-300',
                      mobileOpen ? 'scale-x-0 opacity-0' : 'opacity-100'
                    )}
                  />
                  <span
                    className={cn(
                      'absolute inset-x-0 block h-[1.5px] origin-center rounded-full bg-current transition-all duration-300',
                      mobileOpen ? 'top-[7px] -rotate-45' : 'top-[11px]'
                    )}
                  />
                </div>
              </Button>
            </div>
          </nav>
        </div>
      </header>

      {/* Mobile full-screen overlay */}
      <div
        className={cn(
          'bg-background/98 fixed inset-0 z-40 backdrop-blur-2xl transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] lg:pointer-events-none lg:hidden',
          mobileOpen
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0'
        )}
      >
        <div className='flex h-full flex-col justify-between px-8 pt-20 pb-10'>
          <nav className='flex flex-col gap-1'>
            {links.map((link, i) => {
              const transitionStyle = {
                transitionDelay: mobileOpen ? `${100 + i * 50}ms` : '0ms',
              }
              if (link.disabled) {
                return (
                  <button
                    key={`${link.title}:${link.href}`}
                    type='button'
                    aria-disabled='true'
                    onClick={(event) => event.preventDefault()}
                    className={cn(
                      'text-muted-foreground/80 flex cursor-default items-center gap-3 py-3 text-left text-base font-medium tracking-tight transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] select-none',
                      mobileOpen
                        ? 'translate-y-0 opacity-100'
                        : 'translate-y-4 opacity-0'
                    )}
                    style={transitionStyle}
                  >
                    <span
                      aria-hidden
                      className='bg-foreground h-5 w-0.5 shrink-0 rounded-full opacity-0'
                    />
                    <span className='min-w-0 truncate'>{t(link.title)}</span>
                    {link.badge && (
                      <span className='inline-flex shrink-0 items-center rounded-full border border-amber-500/25 bg-amber-500/12 px-2 py-0.5 text-[11px] leading-none font-medium text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/15 dark:text-amber-300'>
                        {t(link.badge)}
                      </span>
                    )}
                  </button>
                )
              }
              const isActive = !link.external && isActivePath(link.href)
              const linkClassName = cn(
                'flex items-center gap-3 py-3 text-base font-medium tracking-tight transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]',
                mobileOpen
                  ? 'translate-y-0 opacity-100'
                  : 'translate-y-4 opacity-0',
                isActive ? 'text-foreground' : 'text-muted-foreground'
              )
              const tabContent = (
                <>
                  <span
                    aria-hidden
                    className={cn(
                      'bg-foreground h-5 w-0.5 shrink-0 rounded-full transition-opacity duration-300',
                      isActive ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  <span className='min-w-0 truncate'>{t(link.title)}</span>
                </>
              )
              if (link.external || link.newTab) {
                return (
                  <a
                    key={`${link.title}:${link.href}`}
                    href={link.href}
                    target='_blank'
                    rel='noopener noreferrer'
                    onClick={(event) => handleNavLinkClick(event, link, true)}
                    className={linkClassName}
                    style={transitionStyle}
                  >
                    {tabContent}
                  </a>
                )
              }
              return (
                <Link
                  key={`${link.title}:${link.href}`}
                  to={link.href}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={(event) => handleNavLinkClick(event, link, true)}
                  className={linkClassName}
                  style={transitionStyle}
                >
                  {tabContent}
                </Link>
              )
            })}
          </nav>

          <div
            className={cn(
              'flex flex-col gap-3 transition-all duration-500',
              mobileOpen
                ? 'translate-y-0 opacity-100'
                : 'translate-y-4 opacity-0'
            )}
            style={{ transitionDelay: mobileOpen ? '250ms' : '0ms' }}
          >
            {showAuthButtons && (
              <Link
                to={isAuthenticated ? '/dashboard' : '/sign-in'}
                onClick={() => setMobileOpen(false)}
                className='bg-foreground text-background inline-flex h-10 items-center justify-center rounded-lg text-sm font-medium transition-opacity hover:opacity-90 active:opacity-80'
              >
                {isAuthenticated ? t('Go to Dashboard') : t('Sign in')}
              </Link>
            )}
          </div>
        </div>
      </div>

      <Dialog
        open={!!authPromptTarget}
        onOpenChange={(open) => {
          if (!open) {
            closeAuthPrompt()
          }
        }}
        title={t('Sign in required')}
        description={t('Please sign in to view {{module}}.', {
          module: authPromptTarget?.title || '',
        })}
        contentClassName='sm:max-w-md'
        contentHeight='auto'
        footer={
          <>
            <Button variant='outline' onClick={closeAuthPrompt}>
              {t('Cancel')}
            </Button>
            <Button onClick={navigateToSignIn}>{t('Sign in now')}</Button>
          </>
        }
      >
        <div className='bg-muted/40 text-muted-foreground rounded-lg px-3 py-2 text-sm'>
          {t('Redirecting to sign in in {{seconds}} seconds.', {
            seconds: authPromptSecondsLeft,
          })}
        </div>
      </Dialog>
    </>
  )
}
