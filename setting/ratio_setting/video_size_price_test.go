package ratio_setting

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func resetVideoModelSizePrice(t *testing.T, jsonStr string) {
	t.Helper()
	saved := VideoModelSizePrice2JSONString()
	require.NoError(t, UpdateVideoModelSizePriceByJSONString(saved))
	if jsonStr != "" {
		require.NoError(t, UpdateVideoModelSizePriceByJSONString(jsonStr))
	}
}

func TestResolveVideoSizePrice(t *testing.T) {
	resetVideoModelSizePrice(t, `{"video-size-model":{"mode":"per_request","default_price":0.2,"size_prices":{"1280x720":0.1,"1920x1080":0.25,"720p":0.15},"reference_prices":{"1280x720":0.12}}}`)
	t.Cleanup(func() { resetVideoModelSizePrice(t, "") })

	tests := []struct {
		name       string
		size       string
		resolution string
		hasRef     bool
		wantPrice  float64
		wantFound  bool
	}{
		{name: "exact size", size: "1280x720", wantPrice: 0.1, wantFound: true},
		{name: "size is case-insensitive", size: " 1920X1080 ", wantPrice: 0.25, wantFound: true},
		{name: "resolution label fallback", size: "", resolution: "720p", wantPrice: 0.15, wantFound: true},
		{name: "unknown size falls back to default", size: "3840x2160", wantPrice: 0.2, wantFound: true},
		{name: "no size uses default", wantPrice: 0.2, wantFound: true},
		{name: "reference price hit", size: "1280x720", hasRef: true, wantPrice: 0.12, wantFound: true},
		{name: "reference falls back to plain size price", size: "1920x1080", hasRef: true, wantPrice: 0.25, wantFound: true},
		{name: "reference with unknown size falls to default", size: "3840x2160", hasRef: true, wantPrice: 0.2, wantFound: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			price, found := ResolveVideoSizePrice("video-size-model", tt.size, tt.resolution, tt.hasRef)
			assert.Equal(t, tt.wantFound, found)
			assert.InDelta(t, tt.wantPrice, price, 1e-9)
		})
	}

	t.Run("unconfigured model", func(t *testing.T) {
		price, found := ResolveVideoSizePrice("other-model", "1280x720", "", false)
		assert.False(t, found)
		assert.Zero(t, price)
	})
}

func TestVideoSizeTaskPricePerSecond(t *testing.T) {
	resetVideoModelSizePrice(t, `{"video-per-second":{"mode":"per_second","default_price":0.01,"size_prices":{"1920x1080":0.02}}}`)
	t.Cleanup(func() { resetVideoModelSizePrice(t, "") })

	price, found := ResolveVideoSizePrice("video-per-second", "1920x1080", "", false)
	require.True(t, found)
	assert.InDelta(t, 0.02, price, 1e-9)
	assert.InDelta(t, 0.1, VideoSizeTaskPrice("video-per-second", price, 5), 1e-9)
	// zero or negative duration charges one second
	assert.InDelta(t, 0.02, VideoSizeTaskPrice("video-per-second", price, 0), 1e-9)
	// per_request mode ignores seconds entirely
	resetVideoModelSizePrice(t, `{"video-per-second":{"mode":"per_request","default_price":0.2,"size_prices":{}}}`)
	assert.InDelta(t, 0.2, VideoSizeTaskPrice("video-per-second", 0.2, 120), 1e-9)
}

func TestResolveVideoSizePriceMatchesModelNameSuffix(t *testing.T) {
	resetVideoModelSizePrice(t, `{"minimax-h3-f-fast-480p":{"mode":"per_second","default_price":0.01,"size_prices":{"480p":0.01},"reference_prices":{"480p":0.02}}}`)
	t.Cleanup(func() { resetVideoModelSizePrice(t, "") })

	// The client sends no size field; the resolution rides on the model name.
	price, found := ResolveVideoSizePrice("minimax-h3-f-fast-480p", "", "", false)
	require.True(t, found)
	assert.InDelta(t, 0.01, price, 1e-9)

	price, found = ResolveVideoSizePrice("minimax-h3-f-fast-480p", "", "", true)
	require.True(t, found)
	assert.InDelta(t, 0.02, price, 1e-9)

	// A longer key wins over a shorter overlapping one.
	resetVideoModelSizePrice(t, `{"m-480p-raw":{"mode":"per_second","default_price":0.01,"size_prices":{"8k":0.5,"480p":0.1,"480p-raw":0.2}}}`)
	price, found = ResolveVideoSizePrice("m-480p-raw", "", "", false)
	require.True(t, found)
	assert.InDelta(t, 0.2, price, 1e-9)
}

func TestResolveVideoSizePriceReferenceTable(t *testing.T) {
	resetVideoModelSizePrice(t, `{"video-ref":{"mode":"per_second","default_price":0.01,"size_prices":{"720p":0.341},"reference_prices":{"720p":0.5}}}`)
	t.Cleanup(func() { resetVideoModelSizePrice(t, "") })

	price, found := ResolveVideoSizePrice("video-ref", "720p", "", true)
	require.True(t, found)
	assert.InDelta(t, 0.5, price, 1e-9)
	assert.InDelta(t, 3.5, VideoSizeTaskPrice("video-ref", price, 7), 1e-9)

	price, found = ResolveVideoSizePrice("video-ref", "720p", "", false)
	require.True(t, found)
	assert.InDelta(t, 0.341, price, 1e-9)
}

func TestUpdateVideoModelSizePriceRejectsInvalidConfig(t *testing.T) {
	tests := []struct {
		name    string
		jsonStr string
	}{
		{name: "bad mode", jsonStr: `{"m":{"mode":"hourly","default_price":0.1,"size_prices":{}}}`},
		{name: "negative default", jsonStr: `{"m":{"mode":"per_request","default_price":-1,"size_prices":{}}}`},
		{name: "negative size price", jsonStr: `{"m":{"mode":"per_request","default_price":0.1,"size_prices":{"720x1280":-0.5}}}`},
		{name: "empty size key", jsonStr: `{"m":{"mode":"per_request","default_price":0.1,"size_prices":{" ":0.5}}}`},
		{name: "negative reference price", jsonStr: `{"m":{"mode":"per_request","default_price":0.1,"size_prices":{},"reference_prices":{"720p":-1}}}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			require.Error(t, UpdateVideoModelSizePriceByJSONString(tt.jsonStr))
			_, ok := GetVideoModelSizePriceConfig("m")
			assert.False(t, ok, "invalid update must not leave the model configured")
		})
	}

	t.Run("malformed json", func(t *testing.T) {
		require.Error(t, UpdateVideoModelSizePriceByJSONString(`{`))
	})

	t.Run("missing size_prices is an empty size table", func(t *testing.T) {
		require.NoError(t, UpdateVideoModelSizePriceByJSONString(`{"m":{"mode":"per_request","default_price":0.1}}`))
		price, found := ResolveVideoSizePrice("m", "999x999", "", false)
		assert.True(t, found)
		assert.InDelta(t, 0.1, price, 1e-9)
	})
}

func TestHasVideoModelSizePrice(t *testing.T) {
	resetVideoModelSizePrice(t, `{"with-default":{"mode":"per_request","default_price":0.2,"size_prices":{}},"sizes-only":{"mode":"per_second","default_price":0,"size_prices":{"720p":0.01}},"empty":{"mode":"per_request","default_price":0,"size_prices":{}}}`)
	t.Cleanup(func() { resetVideoModelSizePrice(t, "") })

	assert.True(t, HasVideoModelSizePrice("with-default"))
	assert.True(t, HasVideoModelSizePrice("sizes-only"))
	assert.False(t, HasVideoModelSizePrice("empty"))
	assert.False(t, HasVideoModelSizePrice("missing"))
}

func TestIsVideoSizeBillingPerSecond(t *testing.T) {
	resetVideoModelSizePrice(t, `{"per-sec":{"mode":"per_second","default_price":0.01,"size_prices":{}},"per-req":{"mode":"per_request","default_price":0.1,"size_prices":{}}}`)
	t.Cleanup(func() { resetVideoModelSizePrice(t, "") })

	assert.True(t, IsVideoSizeBillingPerSecond("per-sec"))
	assert.False(t, IsVideoSizeBillingPerSecond("per-req"))
	assert.False(t, IsVideoSizeBillingPerSecond("missing"))
}
