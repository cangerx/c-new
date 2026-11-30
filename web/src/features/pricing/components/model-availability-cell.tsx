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
import { memo } from 'react'
import { useTranslation } from 'react-i18next'

import {
  formatLatency,
  getSuccessRateDotClass,
} from '@/features/performance-metrics/lib/format'
import type { ModelPerfBadgeData } from './model-perf-badge'
import { cn } from '@/lib/utils'

export interface ModelAvailabilityCellProps {
  perf?: ModelPerfBadgeData
  /** Video tasks report their generation time as latency. */
  isVideo?: boolean
}

/** Availability dot + success rate; video models also show avg generation time. */
export const ModelAvailabilityCell = memo(function ModelAvailabilityCell(
  props: ModelAvailabilityCellProps
) {
  const { t } = useTranslation()
  const successRate = props.perf?.success_rate
  const hasRate =
    Number.isFinite(successRate) &&
    successRate !== undefined &&
    successRate >= 0 &&
    successRate <= 100
  if (!hasRate || props.perf === undefined) {
    return <span className='text-muted-foreground text-xs'>—</span>
  }
  const latencyText = formatLatency(props.perf.avg_latency_ms ?? 0)
  const hasLatency = Number.isFinite(props.perf.avg_latency_ms)
  return (
    <div className='flex min-w-0 flex-col gap-0.5'>
      <span
        className='flex items-center gap-1.5 text-xs'
        title={t(
          'Success rate excludes business rejections and includes the current partial hour.'
        )}
      >
        <span
          aria-hidden
          className={cn(
            'size-2 shrink-0 rounded-full',
            getSuccessRateDotClass(successRate)
          )}
        />
        <span className='font-mono tabular-nums'>
          {successRate.toFixed(1)}%
        </span>
      </span>
      {props.isVideo && hasLatency && (
        <span
          className='text-muted-foreground/70 text-[10px] whitespace-nowrap'
          title={t('Average generation time')}
        >
          {t('Avg gen')} ~{latencyText}
        </span>
      )}
    </div>
  )
})
