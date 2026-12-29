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
import naifufuWordmarkUrl from '@/assets/sky/naifufu-wordmark.svg'
import { cn } from '@/lib/utils'

const NAIFUFU_TEXT = '奈芙芙'

export function renderHeroTitleLine(text: string, className?: string) {
  const index = text.indexOf(NAIFUFU_TEXT)
  if (index === -1) {
    return text
  }
  const prefix = text.slice(0, index)
  const suffix = text.slice(index + NAIFUFU_TEXT.length)

  return (
    <>
      {prefix}
      <img
        src={naifufuWordmarkUrl}
        alt={NAIFUFU_TEXT}
        decoding='async'
        className={cn(
          'naifufu-wordmark inline-block h-[1.42em] w-auto shrink-0 align-[-0.24em] select-none',
          className
        )}
      />
      {suffix}
    </>
  )
}
