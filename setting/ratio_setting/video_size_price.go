package ratio_setting

import (
	"fmt"
	"math"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/types"
)

// Video task billing modes for size-priced models.
const (
	VideoBillingModePerRequest = "per_request"
	VideoBillingModePerSecond  = "per_second"
)

// VideoModelSizePriceConfig prices one video model by its requested size or
// resolution. SizePrices keys may hold either a frame size ("1280x720") or a
// resolution label ("720p"); a miss falls back to DefaultPrice, and a model
// without a usable price falls back to the VideoModelPrice chain.
type VideoModelSizePriceConfig struct {
	Mode         string             `json:"mode"`
	DefaultPrice float64            `json:"default_price"`
	SizePrices   map[string]float64 `json:"size_prices"`
}

func (c VideoModelSizePriceConfig) validate(model string) error {
	switch c.Mode {
	case VideoBillingModePerRequest, VideoBillingModePerSecond:
	default:
		return fmt.Errorf("model %s: video size price mode must be per_request or per_second", model)
	}
	if math.IsNaN(c.DefaultPrice) || math.IsInf(c.DefaultPrice, 0) || c.DefaultPrice < 0 {
		return fmt.Errorf("model %s: video size default price must be a finite, non-negative number", model)
	}
	for size, price := range c.SizePrices {
		if strings.TrimSpace(size) == "" {
			return fmt.Errorf("model %s: video size price keys must not be empty", model)
		}
		if math.IsNaN(price) || math.IsInf(price, 0) || price < 0 {
			return fmt.Errorf("model %s: video size price for %s must be a finite, non-negative number", model, size)
		}
	}
	return nil
}

var videoModelSizePriceMap = types.NewRWMap[string, VideoModelSizePriceConfig]()

func VideoModelSizePrice2JSONString() string {
	return videoModelSizePriceMap.MarshalJSONString()
}

func UpdateVideoModelSizePriceByJSONString(jsonStr string) error {
	// Validate into a temporary map first so a malformed entry cannot leave
	// half-updated state behind, then swap atomically via UnmarshalJSON.
	var entries map[string]VideoModelSizePriceConfig
	if err := common.Unmarshal([]byte(jsonStr), &entries); err != nil {
		return err
	}
	for model, config := range entries {
		if err := config.validate(model); err != nil {
			return err
		}
	}
	if err := videoModelSizePriceMap.UnmarshalJSON([]byte(jsonStr)); err != nil {
		return err
	}
	InvalidateExposedDataCache()
	return nil
}

func GetVideoModelSizePriceConfig(name string) (VideoModelSizePriceConfig, bool) {
	name = FormatMatchingModelName(name)
	config, ok := videoModelSizePriceMap.Get(name)
	if !ok {
		return VideoModelSizePriceConfig{}, false
	}
	return config, true
}

func GetVideoModelSizePriceCopy() map[string]VideoModelSizePriceConfig {
	return videoModelSizePriceMap.ReadAll()
}

// HasVideoModelSizePrice reports whether the model carries a size price with a
// usable fallback price, so callers can decide between the size chain and the
// fixed VideoModelPrice chain.
func HasVideoModelSizePrice(name string) bool {
	config, ok := GetVideoModelSizePriceConfig(name)
	return ok && (config.DefaultPrice > 0 || len(config.SizePrices) > 0)
}

// ResolveVideoSizePrice picks the price for one video task. size is the frame
// size ("1280x720"), resolution an optional label ("720p"). Lookup order:
// exact size → resolution → default price. The second return value reports
// whether a configured price was found at all.
func ResolveVideoSizePrice(name, size, resolution string) (float64, bool) {
	config, ok := GetVideoModelSizePriceConfig(name)
	if !ok {
		return 0, false
	}
	if price, ok := lookupVideoSizePrice(config, size); ok {
		return price, true
	}
	if price, ok := lookupVideoSizePrice(config, resolution); ok {
		return price, true
	}
	if config.DefaultPrice > 0 {
		return config.DefaultPrice, true
	}
	return 0, false
}

func lookupVideoSizePrice(config VideoModelSizePriceConfig, key string) (float64, bool) {
	if key == "" {
		return 0, false
	}
	if price, ok := config.SizePrices[key]; ok && price > 0 {
		return price, true
	}
	normalized := strings.ToLower(strings.TrimSpace(key))
	for size, price := range config.SizePrices {
		if strings.ToLower(strings.TrimSpace(size)) == normalized && price > 0 {
			return price, true
		}
	}
	return 0, false
}

// VideoSizeTaskPrice returns the USD charge for one video task on a
// size-priced model. seconds only matters in per_second mode; the caller must
// bound it (request validation caps it at relaycommon.MaxTaskDurationSeconds)
// before calling, so this stays a pure multiplication.
func VideoSizeTaskPrice(name string, price float64, seconds int) float64 {
	config, ok := GetVideoModelSizePriceConfig(name)
	if !ok {
		return price
	}
	if config.Mode != VideoBillingModePerSecond {
		return price
	}
	if seconds <= 0 {
		seconds = 1
	}
	return price * float64(seconds)
}

// IsVideoSizeBillingPerSecond reports the billing mode of the size-priced
// model, for the pricing API and the billing context snapshot.
func IsVideoSizeBillingPerSecond(name string) bool {
	config, ok := GetVideoModelSizePriceConfig(name)
	return ok && config.Mode == VideoBillingModePerSecond
}
