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

import { Alert, AlertDescription } from '@/components/ui/alert'
import { buttonVariants } from '@/components/ui/button'
import { useStatus } from '@/hooks/use-status'
import { cn } from '@/lib/utils'

import { AuthLayout } from '../auth-layout'
import { SignUpForm } from './components/sign-up-form'

export function SignUp() {
  const { t } = useTranslation()
  const { status } = useStatus()

  const passwordRegisterEnabled =
    (status?.password_register_enabled ??
      status?.data?.password_register_enabled ??
      true) !== false
  const oauthRegisterEnabled =
    status?.oauth_register_enabled ??
    status?.data?.oauth_register_enabled ??
    true
  const registrationClosed =
    Boolean(status?.self_use_mode_enabled) ||
    status?.register_enabled === false ||
    (!passwordRegisterEnabled && !oauthRegisterEnabled)

  return (
    <AuthLayout appearance='account'>
      <div className='sign-in-panel w-full space-y-8'>
        <div className='sign-in-heading space-y-2'>
          <h2 className='text-3xl font-semibold tracking-tight'>
            {t('Create an account')}
          </h2>
          <p className='text-muted-foreground text-left text-sm sm:text-base'>
            {t('Already have an account?')}{' '}
            <Link
              to='/sign-in'
              className='hover:text-primary font-medium underline underline-offset-4'
            >
              {t('Sign in')}
            </Link>
            .
          </p>
        </div>

        {registrationClosed ? (
          <div className='space-y-4'>
            <Alert>
              <AlertDescription className='space-y-1'>
                <p className='text-foreground font-medium'>
                  {t('New user registration is currently disabled.')}
                </p>
                <p>
                  {t('Please contact an administrator or return to sign in.')}
                </p>
              </AlertDescription>
            </Alert>
            <Link
              to='/sign-in'
              className={cn(
                buttonVariants({ variant: 'default' }),
                'h-11 w-full justify-center gap-2 rounded-xl'
              )}
            >
              <ArrowLeft className='size-4' aria-hidden='true' />
              {t('Back to login')}
            </Link>
          </div>
        ) : (
          <SignUpForm />
        )}
      </div>
    </AuthLayout>
  )
}
