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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { requireServerSuccess } from '@/lib/server-error-message'

import { searchUsers } from '../api'
import type { User } from '../types'

interface UserInviteesDrawerProps {
  inviter: User
  columns: ColumnDef<User>[]
  onClose: () => void
}

export function UserInviteesDrawer(props: UserInviteesDrawerProps) {
  const { t } = useTranslation()
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 10 })
  const columns = useMemo(
    () =>
      props.columns.filter(
        (column) =>
          'accessorKey' in column &&
          ['id', 'username', 'status'].includes(String(column.accessorKey))
      ),
    [props.columns]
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
      <SheetContent className={sideDrawerContentClassName('sm:max-w-[560px]')}>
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
