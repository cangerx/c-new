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
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { requireServerSuccess } from '@/lib/server-error-message'
import { getPerfMetricsSummary } from '@/features/performance-metrics/api'
import type { ModelPerfBadgeData } from '@/features/pricing/components/model-perf-badge'

/**
 * Per-model availability stats (success rate + average latency) for the
 * current page of models. Shares the query key with the card grid so both
 * views reuse one request.
 */
export function usePerfSummary(modelNames: string[]) {
  const perfQuery = useQuery({
    queryKey: ['perf-metrics-summary', 24, modelNames],
    queryFn: async () =>
      requireServerSuccess(await getPerfMetricsSummary(24, modelNames)),
    enabled: modelNames.length > 0,
    staleTime: 60 * 1000,
    retry: false,
  })

  return useMemo(() => {
    const map = new Map<string, ModelPerfBadgeData>()
    for (const model of perfQuery.data?.data?.models ?? []) {
      map.set(model.model_name, {
        ...model,
        window_start: perfQuery.data?.data.window_start,
        window_end: perfQuery.data?.data.window_end,
      })
    }
    for (const [name, series] of Object.entries(
      perfQuery.data?.data?.recent_success_series ?? {}
    )) {
      map.set(name, {
        avg_latency_ms: Number.NaN,
        avg_tps: Number.NaN,
        success_rate: Number.NaN,
        ...map.get(name),
        recent_success_series: series,
      })
    }
    return map
  }, [perfQuery.data])
}
