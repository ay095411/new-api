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
import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useStatus } from '@/hooks/use-status'

import { AuthLayout } from '../auth-layout'
import { ForgotPasswordForm } from './components/forgot-password-form'

export function ForgotPassword() {
  const { t } = useTranslation()
  const { status } = useStatus()
  const canRegister =
    !status?.self_use_mode_enabled && status?.register_enabled !== false

  return (
    <AuthLayout appearance='account'>
      <div className='sign-in-panel w-full space-y-8'>
        <div className='sign-in-heading space-y-2'>
          <h2 className='text-3xl font-semibold tracking-tight'>
            {t('Forgot password')}
          </h2>
          <p className='text-muted-foreground text-left text-sm sm:text-base'>
            {t(
              'Enter your registered email and we will send you a link to reset your password.'
            )}
          </p>
          <div className='text-muted-foreground flex flex-wrap items-center justify-between gap-2 pt-1 text-sm'>
            <Link
              to='/sign-in'
              className='hover:text-primary inline-flex items-center gap-1.5 font-medium underline underline-offset-4'
            >
              <ArrowLeft className='size-3.5' aria-hidden='true' />
              {t('Back to login')}
            </Link>
            {canRegister && (
              <span>
                {t("Don't have an account?")}{' '}
                <Link
                  to='/sign-up'
                  className='hover:text-primary font-medium underline underline-offset-4'
                >
                  {t('Sign up')}
                </Link>
              </span>
            )}
          </div>
        </div>

        <ForgotPasswordForm />
      </div>
    </AuthLayout>
  )
}
