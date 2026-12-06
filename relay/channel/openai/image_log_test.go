package openai

import (
	"net/http/httptest"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestImageResultURLs(t *testing.T) {
	body := []byte(`{"data":[
		{"url":"https://oss.example.com/a.png?sig=1"},
		{"b64_json":"AAAA"},
		{"url":"https://oss.example.com/b.png"}
	]}`)
	urls := imageResultURLs(body)
	require.Len(t, urls, 2)
	assert.Equal(t, "https://oss.example.com/a.png?sig=1", urls[0])
	assert.Equal(t, "https://oss.example.com/b.png", urls[1])
	assert.Nil(t, imageResultURLs([]byte(`{"data":[{"b64_json":"AAAA"}]}`)))
	assert.Nil(t, imageResultURLs([]byte(`{`)))
}

func TestCaptureImageLogStoresContext(t *testing.T) {
	gin.SetMode(gin.TestMode)
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	body := []byte(`{"data":[{"url":"https://oss.example.com/a.png"}]}`)

	// Body storage is absent for a bare test context: the snapshot degrades
	// to empty and only the URL list is captured.
	captureImageLog(c, body)

	urls, ok := common.GetContextKeyType[[]string](c, constant.ContextKeyImageResultURLs)
	require.True(t, ok)
	assert.Equal(t, []string{"https://oss.example.com/a.png"}, urls)
}
