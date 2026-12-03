package model

import (
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/relaykit/dto"
	"github.com/QuantumNous/new-api/setting/ratio_setting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestPricingExposesDedicatedVideoFixedPrice(t *testing.T) {
	resetPricingEndpointTestTables(t)

	savedVideoPrices := ratio_setting.VideoModelPrice2JSONString()
	t.Cleanup(func() {
		require.NoError(t, ratio_setting.UpdateVideoModelPriceByJSONString(savedVideoPrices))
		InvalidatePricingCache()
	})

	require.NoError(t, ratio_setting.UpdateVideoModelPriceByJSONString(`{"video-marketplace-model":0.25}`))
	insertPricingEndpointChannel(t, 501, constant.ChannelTypeOpenAI, dto.ChannelOtherSettings{})
	insertPricingEndpointAbility(t, 501, "video-marketplace-model")
	InitChannelCache()

	var got *Pricing
	for _, pricing := range GetPricing() {
		if pricing.ModelName == "video-marketplace-model" {
			pricingCopy := pricing
			got = &pricingCopy
			break
		}
	}

	require.NotNil(t, got)
	assert.Equal(t, 1, got.QuotaType)
	assert.Equal(t, "video_per_request", got.BillingMode)
	require.NotNil(t, got.VideoModelPrice)
	assert.Equal(t, 0.25, *got.VideoModelPrice)
	assert.Zero(t, got.ModelPrice)
}

func TestPricingExposesVideoSizePriceConfig(t *testing.T) {
	resetPricingEndpointTestTables(t)

	savedSizePrices := ratio_setting.VideoModelSizePrice2JSONString()
	t.Cleanup(func() {
		require.NoError(t, ratio_setting.UpdateVideoModelSizePriceByJSONString(savedSizePrices))
		InvalidatePricingCache()
	})

	require.NoError(t, ratio_setting.UpdateVideoModelSizePriceByJSONString(`{"video-size-model":{"mode":"per_second","default_price":0.01,"size_prices":{"1280x720":0.005,"1920x1080":0.02},"reference_prices":{"1280x720":0.004}}}`))
	insertPricingEndpointChannel(t, 502, constant.ChannelTypeOpenAI, dto.ChannelOtherSettings{})
	insertPricingEndpointAbility(t, 502, "video-size-model")
	InitChannelCache()

	var got *Pricing
	for _, pricing := range GetPricing() {
		if pricing.ModelName == "video-size-model" {
			pricingCopy := pricing
			got = &pricingCopy
			break
		}
	}

	require.NotNil(t, got)
	assert.Equal(t, 1, got.QuotaType)
	assert.Equal(t, "video_per_second", got.BillingMode)
	require.NotNil(t, got.VideoDefaultPrice)
	assert.InDelta(t, 0.01, *got.VideoDefaultPrice, 1e-9)
	require.NotNil(t, got.VideoSizePrices)
	assert.InDelta(t, 0.005, got.VideoSizePrices["1280x720"], 1e-9)
	assert.InDelta(t, 0.02, got.VideoSizePrices["1920x1080"], 1e-9)
	require.NotNil(t, got.VideoReferencePrices)
	assert.InDelta(t, 0.004, got.VideoReferencePrices["1280x720"], 1e-9)
	assert.Zero(t, got.ModelPrice)
}

func TestModelPricingConfigPersistsVideoPriceKeys(t *testing.T) {
	require.NoError(t, DB.AutoMigrate(&Option{}))
	common.OptionMapRWMutex.Lock()
	if common.OptionMap == nil {
		common.OptionMap = make(map[string]string)
	}
	common.OptionMapRWMutex.Unlock()
	savedVideoPrices := ratio_setting.VideoModelPrice2JSONString()
	savedSizePrices := ratio_setting.VideoModelSizePrice2JSONString()
	t.Cleanup(func() {
		DB.Where(commonKeyCol+" IN ?", []string{"VideoModelPrice", "VideoModelSizePrice"}).Delete(&Option{})
		require.NoError(t, ratio_setting.UpdateVideoModelPriceByJSONString(savedVideoPrices))
		require.NoError(t, ratio_setting.UpdateVideoModelSizePriceByJSONString(savedSizePrices))
		InvalidatePricingCache()
	})

	const modelName = "video-config-model"
	before, err := GetModelPricingSnapshot([]string{modelName})
	require.NoError(t, err)

	change := ModelPricingChange{
		ModelName:       modelName,
		ExpectedVersion: before.EmptyVersion,
		Pricing: PricingValues{
			"VideoModelPrice": float64(0.25),
			"VideoModelSizePrice": map[string]any{
				"mode":          "per_second",
				"default_price": float64(0.01),
				"size_prices":   map[string]any{"1280x720": float64(0.005)},
			},
		},
	}
	require.NoError(t, UpdateModelPricing([]ModelPricingChange{change}))

	videoPrice, ok := ratio_setting.GetVideoModelPrice(modelName, false)
	require.True(t, ok)
	assert.InDelta(t, 0.25, videoPrice, 1e-9)
	sizeConfig, ok := ratio_setting.GetVideoModelSizePriceConfig(modelName)
	require.True(t, ok)
	assert.Equal(t, "per_second", sizeConfig.Mode)
	assert.InDelta(t, 0.005, sizeConfig.SizePrices["1280x720"], 1e-9)

	t.Run("rejects invalid size config", func(t *testing.T) {
		after, err := GetModelPricingSnapshot([]string{modelName})
		require.NoError(t, err)
		require.NotEmpty(t, after.Entries)
		bad := ModelPricingChange{
			ModelName:       modelName,
			ExpectedVersion: after.Entries[0].Version,
			Pricing: PricingValues{
				"VideoModelSizePrice": map[string]any{"mode": "hourly"},
			},
		}
		require.Error(t, UpdateModelPricing([]ModelPricingChange{bad}))
		badType := ModelPricingChange{
			ModelName:       modelName,
			ExpectedVersion: after.Entries[0].Version,
			Pricing: PricingValues{
				"VideoModelSizePrice": "not-an-object",
			},
		}
		require.Error(t, UpdateModelPricing([]ModelPricingChange{badType}))
		sizeConfig, ok := ratio_setting.GetVideoModelSizePriceConfig(modelName)
		require.True(t, ok)
		assert.Equal(t, "per_second", sizeConfig.Mode, "rejected updates must not change stored pricing")
	})
}
