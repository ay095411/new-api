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
import { Layers, Monitor, Moon, Sparkles, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useThemeCustomization } from '@/context/theme-customization-provider'
import { useTheme } from '@/context/theme-provider'

export function ThemeSwitch() {
  const { t } = useTranslation()
  const { theme, setTheme } = useTheme()
  const { customization, setPreset } = useThemeCustomization()

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={<Button variant='ghost' size='icon' className='h-9 w-9' />}
      >
        <Sun
          aria-hidden
          className='size-[1.2rem] scale-100 rotate-0 motion-safe:transition-all dark:scale-0 dark:-rotate-90'
        />
        <Moon
          aria-hidden
          className='absolute size-[1.2rem] scale-0 rotate-90 motion-safe:transition-all dark:scale-100 dark:rotate-0'
        />
        <span className='sr-only'>{t('Toggle theme')}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align='end'
        className='min-w-44 **:data-[slot=dropdown-menu-radio-item]:min-h-9'
      >
        <DropdownMenuRadioGroup
          aria-label={t('Theme')}
          value={theme}
          onValueChange={(value) => {
            if (value === 'light' || value === 'dark' || value === 'system') {
              setTheme(value)
            }
          }}
        >
          <DropdownMenuRadioItem value='light'>
            <Sun aria-hidden />
            {t('Light')}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value='dark'>
            <Moon aria-hidden />
            {t('Dark')}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value='system'>
            <Monitor aria-hidden />
            {t('System')}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          aria-label={t('Select color preset')}
          value={customization.preset}
          onValueChange={(value) => {
            if (value === 'default' || value === 'classic') setPreset(value)
          }}
        >
          <DropdownMenuRadioItem value='default'>
            <Sparkles aria-hidden />
            {t('preset.default')}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value='classic'>
            <Layers aria-hidden />
            {t('preset.classic')}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
