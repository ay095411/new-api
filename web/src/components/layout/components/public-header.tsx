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
import { ArrowUpRight, ChevronRight, Menu, X } from 'lucide-react'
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
import {
  sideDrawerContentClassName,
  sideDrawerFormClassName,
  sideDrawerHeaderClassName,
} from '@/components/drawer-layout'
import { LanguageSwitcher } from '@/components/language-switcher'
import { NotificationPopover } from '@/components/notification-popover'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { SystemUpdateAction } from '@/features/system-update/system-update-action'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useSystemConfig } from '@/hooks/use-system-config'
import { useTopNavLinks } from '@/hooks/use-top-nav-links'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import { defaultTopNavLinks } from '../config/top-nav.config'
import { NAV_BADGE_VARIANT_CLASSES } from '../constants'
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
  const desktop = useMediaQuery('(min-width: 64rem)')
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
    if (desktop) setMobileOpen(false)
  }, [desktop])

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
      <header
        data-scrolled={scrolled}
        className='public-header pointer-events-none fixed inset-x-0 top-[var(--top-notice-height,0px)] z-50'
      >
        <div
          className={cn(
            'pointer-events-auto mx-auto motion-safe:transition-all motion-safe:duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
            scrolled ? 'max-w-[58rem] px-3 pt-3' : 'max-w-7xl px-4 pt-0 md:px-6'
          )}
        >
          <nav
            className={cn(
              'flex items-center justify-between gap-2 motion-safe:transition-all motion-safe:duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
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
                data-slot='nav-indicator'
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
                      className={cn(
                        'text-muted-foreground/80 relative inline-flex h-8 shrink-0 cursor-default items-center rounded-full px-3 text-sm font-medium whitespace-nowrap select-none',
                        link.badge && 'mr-1.5'
                      )}
                    >
                      <span>{t(link.title)}</span>
                      {link.badge && (
                        <span
                          className={cn(
                            'pointer-events-none absolute -top-1.5 -right-1 z-10 inline-flex h-3.5 shrink-0 items-center justify-center rounded-full border px-1 text-[9px] leading-none font-medium whitespace-nowrap shadow-[0_1px_2px_rgba(0,0,0,0.06)]',
                            NAV_BADGE_VARIANT_CLASSES[
                              link.badgeVariant ?? 'amber'
                            ]
                          )}
                        >
                          {t(link.badge)}
                        </span>
                      )}
                    </button>
                  )
                }
                const isActive = !link.external && isActivePath(link.href)
                const tabClassName = cn(
                  'relative inline-flex h-8 min-w-0 shrink-0 items-center rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors duration-200',
                  link.badge && 'mr-1.5',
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
                      <span className='truncate leading-none'>
                        {t(link.title)}
                      </span>
                      {link.badge && (
                        <span
                          className={cn(
                            'pointer-events-none absolute -top-1.5 -right-1 z-10 inline-flex h-3.5 shrink-0 items-center justify-center rounded-full border px-1 text-[9px] leading-none font-medium whitespace-nowrap shadow-[0_1px_2px_rgba(0,0,0,0.06)]',
                            NAV_BADGE_VARIANT_CLASSES[
                              link.badgeVariant ?? 'amber'
                            ]
                          )}
                        >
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
                    <span className='truncate leading-none'>
                      {t(link.title)}
                    </span>
                    {link.badge && (
                      <span
                        className={cn(
                          'pointer-events-none absolute -top-1.5 -right-1 z-10 inline-flex h-3.5 shrink-0 items-center justify-center rounded-full border px-1 text-[9px] leading-none font-medium whitespace-nowrap shadow-[0_1px_2px_rgba(0,0,0,0.06)]',
                          NAV_BADGE_VARIANT_CLASSES[
                            link.badgeVariant ?? 'amber'
                          ]
                        )}
                      >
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
            </div>

            {showNotifications && <NotificationPopover />}
            {showAuthButtons && (
              <div className='hidden shrink-0 items-center gap-1 lg:flex'>
                <div className='bg-border/40 me-1 h-4 w-px' />
                {authContent}
              </div>
            )}

            {/* Mobile: compact actions + hamburger */}
            <div className='flex shrink-0 items-center gap-0.5 sm:gap-2 lg:hidden'>
              {showThemeSwitch && <ThemeSwitch />}
              {showAuthButtons && !loading && isAuthenticated && (
                <ProfileDropdown />
              )}
              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetTrigger
                  render={
                    <Button
                      variant='ghost'
                      size='icon'
                      className='size-10'
                      aria-label={t('Toggle navigation menu')}
                    />
                  }
                >
                  <Menu aria-hidden />
                </SheetTrigger>
                <SheetContent
                  showCloseButton={false}
                  className={sideDrawerContentClassName(
                    'public-mobile-sheet w-[min(92vw,23rem)] motion-reduce:transition-none'
                  )}
                >
                  <SheetHeader
                    className={sideDrawerHeaderClassName(
                      'flex-row items-center gap-2'
                    )}
                  >
                    <div className='size-7 shrink-0' aria-hidden>
                      {logoContent}
                    </div>
                    <SheetTitle className='min-w-0 flex-1 truncate'>
                      {displaySiteName}
                    </SheetTitle>
                    {showLanguageSwitcher && <LanguageSwitcher />}
                    <SheetClose
                      render={
                        <Button
                          size='icon'
                          variant='ghost'
                          aria-label={t('Close menu')}
                        />
                      }
                    >
                      <X aria-hidden />
                    </SheetClose>
                  </SheetHeader>
                  <nav
                    aria-label={t('Header navigation')}
                    className={sideDrawerFormClassName('gap-1')}
                  >
                    {links.map((link) => {
                      const external = link.external || link.newTab
                      const active =
                        !link.disabled &&
                        !link.external &&
                        isActivePath(link.href)
                      const key = `${link.title}:${link.href}`
                      const icon = external ? (
                        <ArrowUpRight aria-hidden className='size-4 shrink-0' />
                      ) : (
                        <ChevronRight aria-hidden className='size-4 shrink-0' />
                      )
                      const label = (
                        <>
                          <span className='min-w-0 flex-1 text-start wrap-anywhere'>
                            {t(link.title)}
                          </span>
                          {link.badge && (
                            <span
                              className={cn(
                                'rounded-full border px-2 py-0.5 text-xs font-medium',
                                link.badgeVariant
                                  ? NAV_BADGE_VARIANT_CLASSES[link.badgeVariant]
                                  : 'bg-muted text-muted-foreground border-transparent'
                              )}
                            >
                              {t(link.badge)}
                            </span>
                          )}
                          {!link.disabled && icon}
                        </>
                      )
                      const className = cn(
                        'flex min-h-12 shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-base font-medium focus-visible:ring-2 focus-visible:ring-ring',
                        active
                          ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                          : 'hover:bg-muted',
                        link.disabled && 'text-muted-foreground'
                      )
                      if (link.disabled) {
                        return (
                          <Button
                            key={key}
                            disabled
                            variant='ghost'
                            className={className}
                          >
                            {label}
                          </Button>
                        )
                      }
                      if (external) {
                        return (
                          <a
                            key={key}
                            href={link.href}
                            target='_blank'
                            rel='noopener noreferrer'
                            className={className}
                            onClick={(event) =>
                              handleNavLinkClick(event, link, true)
                            }
                          >
                            {label}
                          </a>
                        )
                      }
                      return (
                        <Link
                          key={key}
                          to={link.href}
                          aria-current={active ? 'page' : undefined}
                          className={className}
                          onClick={(event) =>
                            handleNavLinkClick(event, link, true)
                          }
                        >
                          {label}
                        </Link>
                      )
                    })}
                  </nav>
                  {showAuthButtons && (
                    <div className='border-border shrink-0 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]'>
                      <Button
                        className='sky-primary h-11 w-full rounded-xl'
                        render={
                          <Link
                            to={isAuthenticated ? '/dashboard' : '/sign-in'}
                            onClick={() => setMobileOpen(false)}
                          />
                        }
                      >
                        {isAuthenticated ? t('Go to Dashboard') : t('Sign in')}
                      </Button>
                    </div>
                  )}
                </SheetContent>
              </Sheet>
            </div>
          </nav>
        </div>
      </header>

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
