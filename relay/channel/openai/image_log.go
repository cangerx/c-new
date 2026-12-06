package openai

import (
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/gin-gonic/gin"
)

// captureImageLog stores the image generation's request snapshot and the
// result image URLs into the request context; PostTextConsumeQuota promotes
// both into the consume log's public other fields so the 绘图 surfaces can
// show what the user asked for and what the upstream returned.
func captureImageLog(c *gin.Context, responseBody []byte) {
	if c == nil {
		return
	}
	if snapshot := relaycommon.BuildRequestLogSnapshot(c); snapshot != "" {
		common.SetContextKey(c, constant.ContextKeyImageRequestSnapshot, snapshot)
	}
	urls := imageResultURLs(responseBody)
	if len(urls) > 0 {
		common.SetContextKey(c, constant.ContextKeyImageResultURLs, urls)
	}
}

// imageResultURLs extracts the directly fetchable result image URLs from an
// OpenAI-format image response. Entries carrying b64_json only contribute
// nothing: their payloads stay out of the log.
func imageResultURLs(responseBody []byte) []string {
	var resp struct {
		Data []struct {
			URL string `json:"url"`
		} `json:"data"`
	}
	if err := common.Unmarshal(responseBody, &resp); err != nil {
		return nil
	}
	urls := make([]string, 0, len(resp.Data))
	for _, item := range resp.Data {
		trimmed := strings.TrimSpace(item.URL)
		if strings.HasPrefix(trimmed, "http://") || strings.HasPrefix(trimmed, "https://") {
			urls = append(urls, trimmed)
		}
	}
	if len(urls) == 0 {
		return nil
	}
	return urls
}

// captureImageStreamURLs accumulates result URLs seen on completed stream
// frames into the request context.
func captureImageStreamURLs(c *gin.Context, urls []string) {
	if c == nil || len(urls) == 0 {
		return
	}
	existing, _ := common.GetContextKeyType[[]string](c, constant.ContextKeyImageResultURLs)
	merged := append(existing, urls...)
	common.SetContextKey(c, constant.ContextKeyImageResultURLs, merged)
}
