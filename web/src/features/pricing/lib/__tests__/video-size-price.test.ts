import { describe, expect, test } from 'vitest'

import { SORT_OPTIONS } from '../../constants'
import type { PricingModel } from '../../types'
import { sortModels } from '../filters'
import {
  getFixedRequestPrice,
  getVideoBasePrice,
  getVideoSizePrice,
  isVideoPricedModel,
  isVideoPerRequestModel,
  isVideoPerSecondModel,
} from '../model-helpers'

function videoModel(overrides: Partial<PricingModel>): PricingModel {
  return {
    id: 1,
    model_name: 'video-model',
    quota_type: 1,
    model_ratio: 0,
    completion_ratio: 0,
    enable_groups: ['default'],
    ...overrides,
  }
}

describe('video size pricing helpers', () => {
  test('detects per-request, per-second and size-priced models', () => {
    const perRequest = videoModel({ billing_mode: 'video_per_request' })
    const perSecond = videoModel({ billing_mode: 'video_per_second' })
    const sizePriced = videoModel({
      video_size_prices: { '1280x720': 0.1 },
    })
    const plain = videoModel({})

    expect(isVideoPerRequestModel(perRequest)).toBe(true)
    expect(isVideoPerSecondModel(perSecond)).toBe(true)
    expect(isVideoPricedModel(perSecond)).toBe(true)
    expect(isVideoPricedModel(sizePriced)).toBe(true)
    expect(isVideoPricedModel(plain)).toBe(false)
    expect(isVideoPerSecondModel(perRequest)).toBe(false)
  })

  test('base price prefers default, then fixed video price, then request price', () => {
    expect(
      getVideoBasePrice(
        videoModel({
          billing_mode: 'video_per_second',
          video_default_price: 0.02,
          video_model_price: 0.5,
          model_price: 9,
        })
      )
    ).toBe(0.02)
    expect(
      getVideoBasePrice(
        videoModel({ billing_mode: 'video_per_request', video_model_price: 0.25 })
      )
    ).toBe(0.25)
    expect(getVideoBasePrice(videoModel({ model_price: 9 }))).toBe(9)
    expect(getVideoBasePrice(videoModel({}))).toBe(0)
  })

  test('looks up configured size prices', () => {
    const model = videoModel({
      video_size_prices: { '1280x720': 0.1, '720p': 0.15 },
    })
    expect(getVideoSizePrice(model, '1280x720')).toBe(0.1)
    expect(getVideoSizePrice(model, '720p')).toBe(0.15)
    expect(getVideoSizePrice(model, '3840x2160')).toBeUndefined()
    expect(getVideoSizePrice(videoModel({}), '720p')).toBeUndefined()
  })

  test('request price resolution uses the video base price', () => {
    expect(
      getFixedRequestPrice(
        videoModel({
          billing_mode: 'video_per_second',
          video_default_price: 0.02,
          model_price: 9,
        })
      )
    ).toBe(0.02)
  })

  test('per-second models sort by their default price', () => {
    const cheap = videoModel({
      model_name: 'cheap',
      billing_mode: 'video_per_second',
      video_default_price: 0.01,
    })
    const pricey = videoModel({
      model_name: 'pricey',
      billing_mode: 'video_per_request',
      video_default_price: 0.5,
    })

    expect(sortModels([pricey, cheap], SORT_OPTIONS.REQUEST_PRICE_LOW)).toEqual([
      cheap,
      pricey,
    ])
  })
})
