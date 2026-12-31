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
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTablePage, useDataTable } from '@/components/data-table'
import {
  sideDrawerContentClassName,
  sideDrawerFormClassName,
  sideDrawerHeaderClassName,
} from '@/components/drawer-layout'
import { ErrorState } from '@/components/error-state'
import { StatusBadge } from '@/components/status-badge'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { formatQuota } from '@/lib/format'
import { requireServerSuccess } from '@/lib/server-error-message'

import { searchUsers } from '../api'
import type { User } from '../types'

interface UserInviteesDrawerProps {
  inviter: User
  columns: ColumnDef<User>[]
  onClose: () => void
}

function InvitationRewardStatus(props: { user: User }) {
  const { t } = useTranslation()
  const status = props.user.invitation_reward_status
  if (status === 'granted') {
    return (
      <StatusBadge variant='success' label={t('Granted')} copyable={false} />
    )
  }
  if (status !== 'blocked') {
    return (
      <span className='text-muted-foreground'>
        {status === 'disabled' ? t('Rewards disabled') : t('Not recorded')}
      </span>
    )
  }

  const reasons: Record<string, string> = {
    same_ip: t('Same signup IP as the inviter'),
    ip_limit: t('IP reward limit reached'),
    unknown_ip: t('Signup IP unavailable'),
    inviter_disabled: t('Inviter account is disabled'),
    inviter_unavailable: t('Inviter account is unavailable'),
    inviter_daily_limit: t('Inviter 24-hour reward limit reached'),
    inviter_quota_limit: t('Inviter wallet quota limit reached'),
  }
  const reason = reasons[props.user.invitation_reward_reason ?? '']
  return (
    <div className='flex max-w-52 flex-col items-start gap-1'>
      <StatusBadge variant='danger' label={t('Blocked')} copyable={false} />
      {reason && (
        <span className='text-muted-foreground text-xs wrap-anywhere whitespace-normal'>
          {reason}
        </span>
      )}
    </div>
  )
}

export function UserInviteesDrawer(props: UserInviteesDrawerProps) {
  const { t } = useTranslation()
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 10 })
  const columns = useMemo<ColumnDef<User>[]>(
    () => [
      ...props.columns.filter(
        (column) =>
          'accessorKey' in column &&
          ['id', 'username', 'status'].includes(String(column.accessorKey))
      ),
      {
        accessorKey: 'registration_ip',
        header: t('Signup IP'),
        cell: ({ row }) => {
          const ip = row.original.registration_ip
          if (!ip) {
            return <span className='text-muted-foreground'>—</span>
          }
          return (
            <Link
              to='/users'
              search={{ registration_ip: ip }}
              onClick={props.onClose}
              className='text-primary inline-block max-w-40 rounded-sm font-mono text-xs wrap-anywhere whitespace-normal hover:underline focus-visible:ring-2'
            >
              {ip}
            </Link>
          )
        },
        size: 180,
      },
      {
        accessorKey: 'invitation_reward_status',
        header: t('Reward status'),
        cell: ({ row }) => <InvitationRewardStatus user={row.original} />,
        size: 184,
      },
      {
        accessorKey: 'invitation_reward_quota',
        header: t('Inviter Reward'),
        cell: ({ row }) => {
          const user = row.original
          if (
            !user.invitation_reward_status ||
            user.invitation_reward_quota == null
          ) {
            return '—'
          }
          const inviteeQuota = user.invitation_reward_invitee_quota ?? 0
          return (
            <div className='flex flex-col gap-0.5 tabular-nums'>
              <span className='wrap-anywhere whitespace-normal'>
                {formatQuota(user.invitation_reward_quota)}
              </span>
              {inviteeQuota > 0 && (
                <span className='text-muted-foreground text-xs wrap-anywhere whitespace-normal'>
                  {t('Invitee: {{amount}}', {
                    amount: formatQuota(inviteeQuota),
                  })}
                </span>
              )}
            </div>
          )
        },
        size: 140,
      },
    ],
    [props.columns, props.onClose, t]
  )

  const params = {
    inviter_id: props.inviter.id,
    p: pagination.pageIndex + 1,
    page_size: pagination.pageSize,
  }
  const query = useQuery({
    queryKey: ['users', 'invitees', params],
    queryFn: async () => requireServerSuccess(await searchUsers(params)).data,
  })
  const { table } = useDataTable({
    data: query.data?.items ?? [],
    columns,
    pagination,
    onPaginationChange: setPagination,
    totalCount: query.data?.total ?? 0,
    manualPagination: true,
    enableSorting: false,
    enableRowSelection: false,
  })

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
    >
      <SheetContent className={sideDrawerContentClassName('sm:max-w-5xl')}>
        <SheetHeader className={sideDrawerHeaderClassName('pe-12')}>
          <SheetTitle>{t('Invited Users')}</SheetTitle>
          <SheetDescription className='break-words'>
            {t('Inviter')}: {props.inviter.username} #{props.inviter.id}
            {' · '}
            {t('Includes deleted users')}
          </SheetDescription>
        </SheetHeader>
        <div className={sideDrawerFormClassName('gap-1')}>
          {query.isError ? (
            <ErrorState
              title={t('Failed to load users')}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <DataTablePage
              table={table}
              columns={columns}
              toolbarProps={null}
              isLoading={query.isLoading}
              isFetching={query.isFetching}
              emptyTitle={t('No Users Found')}
              paginationInFooter={false}
              compactPagination
              className='flex-1'
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
