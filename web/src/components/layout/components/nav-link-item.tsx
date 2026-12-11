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
import { Link } from '@tanstack/react-router'

import { cn } from '@/lib/utils'

import type { TopNavLink } from '../types'

interface NavLinkItemProps {
  link: TopNavLink
  className?: string
}

/**
 * Renders a single navigation link (internal or external)
 * Handles routing and proper link attributes
 */
export function NavLinkItem({ link, className }: NavLinkItemProps) {
  const linkClassName = cn(
    'text-muted-foreground hover:text-foreground transition-colors',
    link.disabled && 'cursor-default text-muted-foreground/80',
    className
  )

  if (link.disabled) {
    return (
      <button
        type='button'
        aria-disabled='true'
        onClick={(event) => event.preventDefault()}
        className={cn('inline-flex items-center select-none', linkClassName)}
      >
        <span>{link.title}</span>
        {link.badge && (
          <span className='-mt-2 ml-1 inline-flex shrink-0 items-center rounded-full border border-amber-500/25 bg-amber-500/12 px-1.5 py-[1.5px] text-[9.5px] leading-none font-medium whitespace-nowrap text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/15 dark:text-amber-300'>
            {link.badge}
          </span>
        )}
      </button>
    )
  }

  if (link.external || link.newTab) {
    return (
      <a
        href={link.href}
        target='_blank'
        rel='noopener noreferrer'
        className={linkClassName}
      >
        {link.title}
      </a>
    )
  }

  return (
    <Link to={link.href} className={linkClassName}>
      {link.title}
    </Link>
  )
}

interface NavLinkListProps {
  links: TopNavLink[]
  className?: string
  itemClassName?: string
}

/**
 * Renders a list of navigation links
 * Used in both desktop and mobile navigation
 */
export function NavLinkList({
  links,
  className,
  itemClassName,
}: NavLinkListProps) {
  return (
    <>
      {links.map((link) => (
        <NavLinkItem
          key={`${link.title}:${link.href}`}
          link={link}
          className={cn(className, itemClassName)}
        />
      ))}
    </>
  )
}
