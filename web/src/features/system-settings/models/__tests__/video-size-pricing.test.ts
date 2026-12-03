import { describe, expect, it } from 'vitest'

import {
  parseVideoSizePriceDraft,
  pricingFromDraft,
  type PricingValues,
} from '@/features/model-pricing/pricing'

import { buildModelSnapshots } from '../model-pricing-snapshots'

const baseInput = {
  modelPrice: '{}',
  videoModelPrice: '{}',
  videoSizePrice: '{}',
  modelRatio: '{}',
  cacheRatio: '{}',
  createCacheRatio: '{}',
  completionRatio: '{}',
  imageRatio: '{}',
  audioRatio: '{}',
  audioCompletionRatio: '{}',
  billingMode: '{}',
  billingExpr: '{}',
}

describe('video size pricing snapshots', () => {
  it('derives the per-second mode from the size config', () => {
    const rows = buildModelSnapshots({
      ...baseInput,
      videoSizePrice: JSON.stringify({
        'video-second': {
          mode: 'per_second',
          default_price: 0.01,
          size_prices: { '1280x720': 0.005 },
        },
        'video-request': {
          mode: 'per_request',
          default_price: 0.2,
          size_prices: { '1920x1080': 0.25 },
        },
      }),
    })

    const second = rows.find((row) => row.name === 'video-second')
    expect(second?.billingMode).toBe('video-per-second')
    expect(second?.videoSizePrice).toContain('per_second')
    expect(second?.hasConflict).toBe(false)

    const request = rows.find((row) => row.name === 'video-request')
    expect(request?.billingMode).toBe('video-per-request')

    expect(
      buildModelSnapshots({ ...baseInput }).find(
        (row) => row.name === 'missing'
      )
    ).toBeUndefined()
  })

  it('does not flag a size config together with its fallback fixed price', () => {
    const rows = buildModelSnapshots({
      ...baseInput,
      videoModelPrice: '{"video-both":0.25}',
      videoSizePrice: JSON.stringify({
        'video-both': { mode: 'per_request', default_price: 0.2, size_prices: {} },
      }),
      modelRatio: '{"video-both":3}',
    })

    const row = rows.find((entry) => entry.name === 'video-both')
    expect(row?.billingMode).toBe('video-per-request')
    expect(row?.hasConflict).toBe(true)

    const coexist = buildModelSnapshots({
      ...baseInput,
      videoModelPrice: '{"video-both":0.25}',
      videoSizePrice: JSON.stringify({
        'video-both': { mode: 'per_request', default_price: 0.2, size_prices: {} },
      }),
    }).find((entry) => entry.name === 'video-both')
    expect(coexist?.hasConflict).toBe(false)
  })

  it('treats size pricing as a configured base price', () => {
    const rows = buildModelSnapshots({
      ...baseInput,
      videoSizePrice: JSON.stringify({
        'video-only': { mode: 'per_second', default_price: 0.01 },
      }),
    })
    const row = rows.find((entry) => entry.name === 'video-only')
    expect(row?.billingMode).toBe('video-per-second')
  })
})

describe('video size pricing drafts', () => {
  it('parses a valid draft into its stored object form', () => {
    expect(
      parseVideoSizePriceDraft(
        JSON.stringify({
          mode: 'per_second',
          default_price: '0.01',
          size_prices: { '1280x720': '0.005' },
        })
      )
    ).toEqual({
      mode: 'per_second',
      default_price: 0.01,
      size_prices: { '1280x720': 0.005 },
    })
  })

  it.each([
    ['not json', '{'],
    ['not an object', '[]'],
    ['missing mode', JSON.stringify({ default_price: 0.1 })],
    ['bad mode', JSON.stringify({ mode: 'hourly' })],
    ['negative price', JSON.stringify({ mode: 'per_request', default_price: -1 })],
    [
      'non-object sizes',
      JSON.stringify({ mode: 'per_request', size_prices: [1] }),
    ],
  ])('rejects %s', (_name, draft) => {
    expect(() => parseVideoSizePriceDraft(draft)).toThrow()
  })

  it('round-trips reference prices through the draft', () => {
    const values = pricingFromDraft({
      name: 'video-model',
      billingMode: 'video-per-second',
      videoSizePrice: JSON.stringify({
        mode: 'per_second',
        default_price: 0.01,
        size_prices: { '720p': 0.341 },
        reference_prices: { '720p': 0.5 },
      }),
    })
    expect(values['VideoModelSizePrice']).toEqual({
      mode: 'per_second',
      default_price: 0.01,
      size_prices: { '720p': 0.341 },
      reference_prices: { '720p': 0.5 },
    })
  })

  it('rejects an invalid reference price table', () => {
    expect(() =>
      parseVideoSizePriceDraft(
        JSON.stringify({ mode: 'per_request', reference_prices: 'x' })
      )
    ).toThrow()
    expect(() =>
      parseVideoSizePriceDraft(
        JSON.stringify({ mode: 'per_request', reference_prices: { '720p': -1 } })
      )
    ).toThrow()
  })

  it('keeps both video keys for video modes and drops them elsewhere', () => {
    const values = pricingFromDraft({
      name: 'video-model',
      billingMode: 'video-per-second',
      videoPrice: '0.25',
      videoSizePrice: JSON.stringify({ mode: 'per_second', default_price: 0.01 }),
    })
    expect(values['VideoModelPrice']).toBe(0.25)
    expect(values['VideoModelSizePrice']).toEqual({
      mode: 'per_second',
      default_price: 0.01,
    })
    expect(values['ModelRatio']).toBeUndefined()

    const tokenValues: PricingValues = pricingFromDraft({
      name: 'video-model',
      billingMode: 'per-token',
      videoPrice: '',
      videoSizePrice: JSON.stringify({ mode: 'per_second', default_price: 0.01 }),
      ratio: '2.5',
    })
    expect(tokenValues['VideoModelPrice']).toBeUndefined()
    expect(tokenValues['VideoModelSizePrice']).toBeUndefined()
    expect(tokenValues['ModelRatio']).toBe(2.5)
  })

  it('propagates invalid size drafts as pricing errors', () => {
    expect(() =>
      pricingFromDraft({
        name: 'video-model',
        billingMode: 'video-per-request',
        videoPrice: '',
        videoSizePrice: '{',
      })
    ).toThrow()
  })
})
