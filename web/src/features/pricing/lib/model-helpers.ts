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
import { EXCLUDED_GROUPS, FILTER_ALL, QUOTA_TYPE_VALUES } from '../constants'
import type { PricingModel } from '../types'

// ----------------------------------------------------------------------------
// Model Helper Utilities
// ----------------------------------------------------------------------------

/**
 * Get available groups for a model
 */
export function getAvailableGroups(
  model: PricingModel,
  usableGroup: Record<string, { desc: string; ratio: number }>
): string[] {
  const modelEnableGroups = Array.isArray(model.enable_groups)
    ? model.enable_groups
    : []

  return Object.keys(usableGroup)
    .filter((g) => !EXCLUDED_GROUPS.includes(g))
    .filter((g) => modelEnableGroups.includes(g))
}

/**
 * Read a configured group ratio while preserving valid zero ratios.
 */
export function getConfiguredGroupRatio(
  groupRatio: Record<string, number>,
  group: string
): number {
  const ratio = groupRatio[group]
  return typeof ratio === 'number' && Number.isFinite(ratio) ? ratio : 1
}

/**
 * Resolve the group ratio used by model square summary prices.
 *
 * When no specific group is selected, the model square shows the best price
 * available to the viewer. When a group filter is active, it shows that
 * group's price instead.
 */
export function getDisplayGroupRatio(
  model: PricingModel,
  selectedGroup?: string
): number {
  const modelEnableGroups = Array.isArray(model.enable_groups)
    ? model.enable_groups
    : []
  const groupRatio = model.group_ratio || {}

  if (
    selectedGroup &&
    selectedGroup !== FILTER_ALL &&
    modelEnableGroups.includes(selectedGroup)
  ) {
    return getConfiguredGroupRatio(groupRatio, selectedGroup)
  }

  if (modelEnableGroups.length === 0) {
    return 1
  }

  let minRatio = Number.POSITIVE_INFINITY

  for (const group of modelEnableGroups) {
    const ratio = groupRatio[group]
    if (
      typeof ratio === 'number' &&
      Number.isFinite(ratio) &&
      ratio < minRatio
    ) {
      minRatio = ratio
    }
  }

  return minRatio === Number.POSITIVE_INFINITY ? 1 : minRatio
}

/**
 * Replace model placeholder in endpoint path
 */
export function replaceModelInPath(path: string, modelName: string): string {
  return path.replaceAll('{model}', modelName)
}

/**
 * Check if model is token-based pricing
 */
export function isTokenBasedModel(model: PricingModel): boolean {
  return model.quota_type === QUOTA_TYPE_VALUES.TOKEN
}

/** Check whether this model uses the dedicated fixed video-task price. */
export function isVideoPerRequestModel(model: PricingModel): boolean {
  return model.billing_mode === 'video_per_request'
}

/** Check whether this model is priced per second of generated video. */
export function isVideoPerSecondModel(model: PricingModel): boolean {
  return model.billing_mode === 'video_per_second'
}

/** Check whether this model carries any dedicated video pricing (fixed or size). */
export function isVideoPricedModel(model: PricingModel): boolean {
  return (
    isVideoPerRequestModel(model) ||
    isVideoPerSecondModel(model) ||
    (model.video_size_prices !== undefined &&
      Object.keys(model.video_size_prices).length > 0)
  )
}

/** The base price the backend charges when the request has no priced size. */
export function getVideoBasePrice(model: PricingModel): number {
  const price =
    model.video_default_price ?? model.video_model_price ?? model.model_price
  return typeof price === 'number' && Number.isFinite(price) ? price : 0
}

/** Price configured for one video size/resolution key, if any. */
export function getVideoSizePrice(
  model: PricingModel,
  size: string
): number | undefined {
  return model.video_size_prices?.[size]
}

/** Price for one size when the request carries a reference video. */
export function getVideoReferencePrice(
  model: PricingModel,
  size: string
): number | undefined {
  return model.video_reference_prices?.[size]
}

/** Resolve the fixed price that the backend actually uses for this request mode. */
export function getFixedRequestPrice(model: PricingModel): number {
  const price = isVideoPricedModel(model)
    ? getVideoBasePrice(model)
    : model.model_price

  return typeof price === 'number' && Number.isFinite(price) ? price : 0
}
