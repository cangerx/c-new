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
import { splitBillingExprAndRequestRules } from '@/features/pricing/lib/billing-expr'
import { splitPluginBillingExprKey } from '@/features/pricing/lib/plugin-pricing'

import { safeJsonParse } from '../utils/json-parser'
import { formatPricingNumber } from './pricing-format'

export type ModelPricingSnapshotInput = {
  modelPrice: string
  videoModelPrice: string
  videoSizePrice: string
  modelRatio: string
  cacheRatio: string
  createCacheRatio: string
  completionRatio: string
  imageRatio: string
  audioRatio: string
  audioCompletionRatio: string
  billingMode: string
  billingExpr: string
  pluginBillingExpr?: string
}

/** One model's entry of the VideoModelSizePrice option. */
export type VideoSizePriceEntry = {
  mode?: string
  default_price?: number
  size_prices?: Record<string, number>
  reference_prices?: Record<string, number>
}

export type ModelPricingSnapshot = {
  pluginBillingExpr?: Record<string, string>
  name: string
  price?: string
  videoPrice?: string
  videoSizePrice?: string
  ratio?: string
  cacheRatio?: string
  createCacheRatio?: string
  completionRatio?: string
  imageRatio?: string
  audioRatio?: string
  audioCompletionRatio?: string
  billingMode?: string
  billingExpr?: string
  requestRuleExpr?: string
  hasConflict: boolean
}

export type ModelRow = ModelPricingSnapshot & {
  saved?: ModelPricingSnapshot
  draft?: ModelPricingSnapshot
  isDraftChanged: boolean
  isDraftDeleted: boolean
  isDraftNew: boolean
}

export const hasPricingValue = (value?: string) =>
  value !== undefined && value !== ''

export const isBasePricingUnset = (snapshot?: ModelPricingSnapshot) =>
  !snapshot ||
  (snapshot.billingMode !== 'tiered_expr' &&
    !hasPricingValue(snapshot.price) &&
    !hasPricingValue(snapshot.videoPrice) &&
    !hasPricingValue(snapshot.videoSizePrice) &&
    !hasPricingValue(snapshot.ratio))

const toNumberOrNull = (value?: string) => {
  if (!hasPricingValue(value)) return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

const ratioToPrice = (ratio?: string, denominator?: string) => {
  const ratioNumber = toNumberOrNull(ratio)
  const denominatorNumber = denominator ? toNumberOrNull(denominator) : 2
  if (ratioNumber === null || denominatorNumber === null) return ''
  return formatPricingNumber(ratioNumber * denominatorNumber)
}

export const parseVideoSizeEntry = (
  value?: string
): VideoSizePriceEntry | null => {
  if (!hasPricingValue(value)) return null
  const parsed = safeJsonParse<VideoSizePriceEntry | null>(value, {
    fallback: null,
    context: 'video size prices',
  })
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null
  }
  return parsed
}

export const hasVideoSizeEntryPrice = (entry: VideoSizePriceEntry) =>
  (typeof entry.default_price === 'number' && entry.default_price > 0) ||
  (entry.size_prices !== undefined &&
    Object.values(entry.size_prices).some((price) => price > 0))

const videoSizeModeIsPerSecond = (entry: VideoSizePriceEntry) =>
  entry.mode === 'per_second'

/** Canonical JSON for snapshots, so equal configs compare equal. */
const canonicalVideoSizePrice = (entry: VideoSizePriceEntry) =>
  JSON.stringify({
    mode: entry.mode ?? '',
    default_price: entry.default_price ?? '',
    size_prices: Object.fromEntries(
      Object.entries(entry.size_prices ?? {}).sort(([a], [b]) =>
        a.localeCompare(b)
      )
    ),
    reference_prices: Object.fromEntries(
      Object.entries(entry.reference_prices ?? {}).sort(([a], [b]) =>
        a.localeCompare(b)
      )
    ),
  })

export type VideoSizePriceFormValues = {
  videoMode: 'per_request' | 'per_second'
  videoDefaultPrice: string
  videoSizes: { size: string; price: string; refPrice?: string }[]
}

/** Converts one model's stored size pricing JSON into editor form values. */
export const videoSizePriceToForm = (json?: string): VideoSizePriceFormValues => {
  const entry = parseVideoSizeEntry(json)
  if (!entry) {
    return { videoMode: 'per_request', videoDefaultPrice: '', videoSizes: [] }
  }
  return {
    videoMode: videoSizeModeIsPerSecond(entry) ? 'per_second' : 'per_request',
    videoDefaultPrice:
      entry.default_price !== undefined ? String(entry.default_price) : '',
    videoSizes: Object.entries(entry.size_prices ?? {}).map(([size, price]) => ({
      size,
      price: String(price),
      refPrice:
        entry.reference_prices?.[size] !== undefined
          ? String(entry.reference_prices[size])
          : '',
    })),
  }
}

export const getModeLabel = (mode?: string) => {
  if (mode === 'per-request') return 'Per-request (deprecated)'
  if (mode === 'video-per-request') return 'Video per-request'
  if (mode === 'video-per-second') return 'Video per-second'
  if (mode === 'tiered_expr') return 'Expression'
  return 'Per-token (deprecated)'
}

export const getModeVariant = (
  mode?: string
): 'warning' | 'info' | 'success' => {
  if (mode === 'per-request') return 'warning'
  if (mode === 'video-per-request') return 'info'
  if (mode === 'video-per-second') return 'info'
  if (mode === 'tiered_expr') return 'info'
  return 'success'
}

const getExpressionSummary = (
  row: ModelPricingSnapshot,
  t: (key: string) => string
) => {
  const tierCount = (row.billingExpr?.match(/tier\(/g) || []).length
  if (tierCount > 0) {
    return `${t('Tiered pricing')} · ${tierCount} ${t('tiers')}`
  }
  return t('Expression pricing')
}

const getVideoSizeSummary = (
  row: ModelPricingSnapshot,
  t: (key: string) => string
) => {
  const perSecond = row.billingMode === 'video-per-second'
  const entry = parseVideoSizeEntry(row.videoSizePrice)
  if (entry && hasVideoSizeEntryPrice(entry)) {
    const unit = perSecond ? t('second') : t('video request')
    const sizeCount = Object.keys(entry.size_prices ?? {}).length
    const suffix = sizeCount > 0 ? ` · ${sizeCount} ${t('sizes')}` : ''
    const price =
      entry.default_price !== undefined && entry.default_price > 0
        ? formatPricingNumber(entry.default_price)
        : ''
    if (price) return `$${price} / ${unit}${suffix}`
  }
  return row.videoPrice
    ? `$${row.videoPrice} / ${t('video request')}`
    : t('Unset price')
}

export const getPriceSummary = (
  row: ModelPricingSnapshot,
  t: (key: string) => string
) => {
  if (row.billingMode === 'tiered_expr') {
    return getExpressionSummary(row, t)
  }
  if (row.billingMode === 'per-request') {
    return row.price ? `$${row.price} / ${t('request')}` : t('Unset price')
  }
  if (
    row.billingMode === 'video-per-request' ||
    row.billingMode === 'video-per-second'
  ) {
    return getVideoSizeSummary(row, t)
  }

  const inputPrice = ratioToPrice(row.ratio)
  if (!inputPrice) return t('Unset price')

  return `${t('Input')} $${inputPrice}`
}

export const getPriceDetail = (
  row: ModelPricingSnapshot,
  t: (key: string) => string
) => {
  if (row.billingMode === 'tiered_expr') {
    return row.requestRuleExpr
      ? t('Includes request rules')
      : t('Expression based')
  }
  if (row.billingMode === 'per-request') {
    return t('Fixed request price')
  }
  if (row.billingMode === 'video-per-second') {
    return t('Video per-second size pricing')
  }
  if (row.billingMode === 'video-per-request') {
    return t('Fixed video request price')
  }

  const inputPrice = ratioToPrice(row.ratio)
  if (!inputPrice) return t('No base input price')

  const details = [
    row.completionRatio &&
      `${t('Output')} $${ratioToPrice(row.completionRatio, inputPrice)}`,
    row.cacheRatio &&
      `${t('Cache')} $${ratioToPrice(row.cacheRatio, inputPrice)}`,
    row.createCacheRatio &&
      `${t('Cache write')} $${ratioToPrice(row.createCacheRatio, inputPrice)}`,
  ]
    .filter(Boolean)
    .slice(0, 2)

  return details.length > 0 ? details.join(' · ') : t('Base input price only')
}

export const buildModelSnapshots = ({
  modelPrice,
  videoModelPrice,
  videoSizePrice,
  modelRatio,
  cacheRatio,
  createCacheRatio,
  completionRatio,
  imageRatio,
  audioRatio,
  audioCompletionRatio,
  billingMode,
  billingExpr,
  pluginBillingExpr = '{}',
}: ModelPricingSnapshotInput): ModelPricingSnapshot[] => {
  const priceMap = safeJsonParse<Record<string, number>>(modelPrice, {
    fallback: {},
    context: 'model prices',
  })
  const videoPriceMap = safeJsonParse<Record<string, number>>(videoModelPrice, {
    fallback: {},
    context: 'video model prices',
  })
  const videoSizePriceMap = safeJsonParse<
    Record<string, VideoSizePriceEntry>
  >(videoSizePrice, {
    fallback: {},
    context: 'video size prices',
  })
  const ratioMap = safeJsonParse<Record<string, number>>(modelRatio, {
    fallback: {},
    context: 'model ratios',
  })
  const cacheMap = safeJsonParse<Record<string, number>>(cacheRatio, {
    fallback: {},
    context: 'cache ratios',
  })
  const createCacheMap = safeJsonParse<Record<string, number>>(
    createCacheRatio,
    { fallback: {}, context: 'create cache ratios' }
  )
  const completionMap = safeJsonParse<Record<string, number>>(completionRatio, {
    fallback: {},
    context: 'completion ratios',
  })
  const imageMap = safeJsonParse<Record<string, number>>(imageRatio, {
    fallback: {},
    context: 'image ratios',
  })
  const audioMap = safeJsonParse<Record<string, number>>(audioRatio, {
    fallback: {},
    context: 'audio ratios',
  })
  const audioCompletionMap = safeJsonParse<Record<string, number>>(
    audioCompletionRatio,
    { fallback: {}, context: 'audio completion ratios' }
  )
  const billingModeMap = safeJsonParse<Record<string, string>>(billingMode, {
    fallback: {},
    context: 'billing mode',
  })
  const billingExprMap = safeJsonParse<Record<string, string>>(billingExpr, {
    fallback: {},
    context: 'billing expression',
  })

  const pluginExprMap = safeJsonParse<Record<string, string>>(
    pluginBillingExpr,
    { fallback: {}, context: 'plugin billing expressions' }
  )
  const pluginExpressionsByModel = new Map<string, Record<string, string>>()
  for (const [key, expression] of Object.entries(pluginExprMap)) {
    const parts = splitPluginBillingExprKey(key)
    if (!parts) continue
    const [plugin, model] = parts
    pluginExpressionsByModel.set(model, {
      ...pluginExpressionsByModel.get(model),
      [plugin]: expression,
    })
  }
  const modelNames = new Set([
    ...pluginExpressionsByModel.keys(),
    ...Object.keys(priceMap),
    ...Object.keys(videoPriceMap),
    ...Object.keys(videoSizePriceMap),
    ...Object.keys(ratioMap),
    ...Object.keys(cacheMap),
    ...Object.keys(createCacheMap),
    ...Object.keys(completionMap),
    ...Object.keys(imageMap),
    ...Object.keys(audioMap),
    ...Object.keys(audioCompletionMap),
    ...Object.keys(billingModeMap),
    ...Object.keys(billingExprMap),
  ])

  return [...modelNames].map((name) => {
    const price = priceMap[name]?.toString() || ''
    const videoPrice = videoPriceMap[name]?.toString() || ''
    const sizeEntry = parseVideoSizeEntry(
      videoSizePriceMap[name]
        ? JSON.stringify(videoSizePriceMap[name])
        : undefined
    )
    const videoSizePrice =
      sizeEntry && hasVideoSizeEntryPrice(sizeEntry)
        ? canonicalVideoSizePrice(sizeEntry)
        : ''
    const ratio = ratioMap[name]?.toString() || ''
    const cache = cacheMap[name]?.toString() || ''
    const createCache = createCacheMap[name]?.toString() || ''
    const completion = completionMap[name]?.toString() || ''
    const image = imageMap[name]?.toString() || ''
    const audio = audioMap[name]?.toString() || ''
    const audioCompletion = audioCompletionMap[name]?.toString() || ''

    const modeForModel = billingModeMap[name]
    if (modeForModel === 'tiered_expr') {
      const fullExpr = billingExprMap[name] || ''
      const { billingExpr: pureExpr, requestRuleExpr } =
        splitBillingExprAndRequestRules(fullExpr)
      return {
        name,
        pluginBillingExpr: pluginExpressionsByModel.get(name),
        billingMode: 'tiered_expr',
        billingExpr: pureExpr,
        requestRuleExpr,
        price,
        videoPrice,
        videoSizePrice,
        ratio,
        cacheRatio: cache,
        createCacheRatio: createCache,
        completionRatio: completion,
        imageRatio: image,
        audioRatio: audio,
        audioCompletionRatio: audioCompletion,
        hasConflict: false,
      }
    }

    let resolvedBillingMode = 'per-token'
    if (videoSizePrice !== '' && sizeEntry) {
      resolvedBillingMode = videoSizeModeIsPerSecond(sizeEntry)
        ? 'video-per-second'
        : 'video-per-request'
    } else if (videoPrice !== '') {
      resolvedBillingMode = 'video-per-request'
    } else if (price !== '') {
      resolvedBillingMode = 'per-request'
    }

    return {
      name,
      pluginBillingExpr: pluginExpressionsByModel.get(name),
      price,
      videoPrice,
      videoSizePrice,
      ratio,
      cacheRatio: cache,
      createCacheRatio: createCache,
      completionRatio: completion,
      imageRatio: image,
      audioRatio: audio,
      audioCompletionRatio: audioCompletion,
      billingMode: resolvedBillingMode,
      hasConflict:
        [price, ratio].filter((value) => value !== '').length +
          (videoPrice !== '' || videoSizePrice !== '' ? 1 : 0) >
          1 ||
        ((price !== '' || videoPrice !== '' || videoSizePrice !== '') &&
          (completion !== '' ||
            cache !== '' ||
            createCache !== '' ||
            image !== '' ||
            audio !== '' ||
            audioCompletion !== '')),
    }
  })
}

export const getSnapshotSignature = (snapshot?: ModelPricingSnapshot) => {
  if (!snapshot) return ''
  return JSON.stringify({
    price: snapshot.price || '',
    videoPrice: snapshot.videoPrice || '',
    videoSizePrice: snapshot.videoSizePrice || '',
    ratio: snapshot.ratio || '',
    cacheRatio: snapshot.cacheRatio || '',
    createCacheRatio: snapshot.createCacheRatio || '',
    completionRatio: snapshot.completionRatio || '',
    imageRatio: snapshot.imageRatio || '',
    audioRatio: snapshot.audioRatio || '',
    audioCompletionRatio: snapshot.audioCompletionRatio || '',
    billingMode: snapshot.billingMode || 'per-token',
    billingExpr: snapshot.billingExpr || '',
    requestRuleExpr: snapshot.requestRuleExpr || '',
    pluginBillingExpr: Object.entries(snapshot.pluginBillingExpr ?? {}).sort(
      ([a], [b]) => a.localeCompare(b)
    ),
  })
}

/** One model's saved price next to its draft; the saved price is shown first. */
export const buildModelRow = (
  name: string,
  saved?: ModelPricingSnapshot,
  draft?: ModelPricingSnapshot
): ModelRow => ({
  ...(saved ?? draft ?? { name, billingMode: 'per-token', hasConflict: false }),
  saved,
  draft,
  isDraftChanged: getSnapshotSignature(saved) !== getSnapshotSignature(draft),
  isDraftDeleted: Boolean(saved && !draft),
  isDraftNew: Boolean(!saved && draft),
})

export type PriceChangeKind = 'added' | 'modified' | 'deleted'

export const getPriceChangeKind = (row: ModelRow): PriceChangeKind | null => {
  if (row.isDraftDeleted) return 'deleted'
  if (row.isDraftNew) return 'added'
  if (row.isDraftChanged) return 'modified'
  return null
}
