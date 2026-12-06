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
import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { useTranslation } from 'react-i18next'

import { DataTableColumnHeader } from '@/components/data-table'
import { formatLogQuota, formatTimestampToDate } from '@/lib/format'
import { parseLogOther } from '../../lib/format'

import { DetailsDialog } from '../dialogs/details-dialog'
import type { UsageLog } from '../../data/schema'

/** Image-generation row: a consume log carrying the request snapshot and
 * result image URLs in `other` (public fields written by the relay). */
function ImageGenerationDetailsCell(props: {
  log: UsageLog
  isAdmin: boolean
  isRoot: boolean
}) {
  const { t } = useTranslation()
  const [dialogOpen, setDialogOpen] = useState(false)
  return (
    <>
      <button
        type='button'
        className='text-muted-foreground hover:text-foreground text-xs underline-offset-2 hover:underline'
        onClick={() => setDialogOpen(true)}
      >
        {t('View details')}
      </button>
      <DetailsDialog
        log={props.log}
        isAdmin={props.isAdmin}
        isRoot={props.isRoot}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </>
  )
}

function requestPrompt(raw?: string): string {
  if (!raw) return ''
  try {
    const parsed = JSON.parse(raw) as { prompt?: string }
    return typeof parsed.prompt === 'string' ? parsed.prompt : ''
  } catch {
    return ''
  }
}

export function useImageGenerationColumns(
  isAdmin: boolean,
  isRoot: boolean
): ColumnDef<UsageLog>[] {
  const { t } = useTranslation()

  return useMemo<ColumnDef<UsageLog>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('Submit Time')} />
        ),
        cell: ({ row }) => (
          <span className='text-muted-foreground text-xs whitespace-nowrap'>
            {formatTimestampToDate(row.original.created_at, 'seconds')}
          </span>
        ),
      },
      {
        accessorKey: 'model_name',
        meta: { label: t('Model') },
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('Model')} />
        ),
        cell: ({ row }) => (
          <span className='max-w-[180px] truncate font-mono text-xs'>
            {row.original.model_name}
          </span>
        ),
      },
      {
        id: 'prompt',
        header: t('Prompt'),
        cell: ({ row }) => {
          const other = parseLogOther(row.original.other)
          const prompt = requestPrompt(other?.request_snapshot)
          if (!prompt) {
            return <span className='text-muted-foreground text-xs'>-</span>
          }
          return (
            <span
              className='line-clamp-2 max-w-[280px] text-xs whitespace-pre-wrap'
              title={prompt}
            >
              {prompt}
            </span>
          )
        },
      },
      {
        id: 'images',
        header: t('Generated Images'),
        enableSorting: false,
        cell: ({ row }) => {
          const other = parseLogOther(row.original.other)
          const urls = other?.image_result_urls ?? []
          if (urls.length === 0) {
            return <span className='text-muted-foreground text-xs'>-</span>
          }
          return (
            <div className='flex items-center gap-1'>
              {urls.slice(0, 3).map((url: string) => (
                <img
                  key={url}
                  src={url}
                  alt=''
                  loading='lazy'
                  className='h-10 w-14 rounded border object-cover'
                />
              ))}
              {urls.length > 3 && (
                <span className='text-muted-foreground text-[10px]'>
                  +{urls.length - 3}
                </span>
              )}
            </div>
          )
        },
      },
      {
        accessorKey: 'quota',
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('Quota')} />
        ),
        cell: ({ row }) => (
          <span className='font-mono text-xs tabular-nums'>
            {formatLogQuota(row.original.quota)}
          </span>
        ),
      },
      {
        id: 'details',
        header: t('Details'),
        enableSorting: false,
        cell: ({ row }) => (
          <ImageGenerationDetailsCell
            log={row.original}
            isAdmin={isAdmin}
            isRoot={isRoot}
          />
        ),
      },
    ],
    [t, isAdmin, isRoot]
  )
}
