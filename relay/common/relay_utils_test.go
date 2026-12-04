package common

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestSanitizeURLForLogMasksSensitiveQueryValues(t *testing.T) {
	rawURL := "https://example.test/v1beta/models/gemini:streamGenerateContent?alt=sse&key=sk-secret&access_token=ya29-secret&api-version=2024-02-01"

	got := SanitizeURLForLog(rawURL)

	assert.NotContains(t, got, "sk-secret")
	assert.NotContains(t, got, "ya29-secret")
	parsedURL, err := url.Parse(got)
	require.NoError(t, err)
	query := parsedURL.Query()
	assert.Equal(t, "***masked***", query.Get("key"))
	assert.Equal(t, "***masked***", query.Get("access_token"))
	assert.Equal(t, "sse", query.Get("alt"))
	assert.Equal(t, "2024-02-01", query.Get("api-version"))
}

func TestSanitizeURLForLogMasksAWSAndSecretLikeQueryKeys(t *testing.T) {
	rawURL := "https://example.test/path?X-Amz-Credential=credential&X-Amz-Signature=signature&session_token=session&client_secret=secret&model=gpt-test"

	got := SanitizeURLForLog(rawURL)

	assert.NotContains(t, got, "X-Amz-Credential=credential")
	assert.NotContains(t, got, "X-Amz-Signature=signature")
	assert.NotContains(t, got, "session_token=session")
	assert.NotContains(t, got, "client_secret=secret")
	parsedURL, err := url.Parse(got)
	require.NoError(t, err)
	query := parsedURL.Query()
	assert.Equal(t, "***masked***", query.Get("X-Amz-Credential"))
	assert.Equal(t, "***masked***", query.Get("X-Amz-Signature"))
	assert.Equal(t, "***masked***", query.Get("session_token"))
	assert.Equal(t, "***masked***", query.Get("client_secret"))
	assert.Equal(t, "gpt-test", query.Get("model"))
}

func TestSanitizeURLForLogKeepsURLWithoutSensitiveQuery(t *testing.T) {
	rawURL := "https://example.test/v1/chat/completions?api-version=2024-02-01&alt=sse"

	got := SanitizeURLForLog(rawURL)

	assert.Equal(t, rawURL, got)
}

func TestValidateMultipartDirectNormalizesImageField(t *testing.T) {
	gin.SetMode(gin.TestMode)
	body := strings.NewReader(`{"model":"wan2.7-i2v","prompt":"animate","image":" https://example.com/first.png "}`)
	request := httptest.NewRequest(http.MethodPost, "/v1/video/generations", body)
	request.Header.Set("Content-Type", "application/json")
	recorder := httptest.NewRecorder()
	context, _ := gin.CreateTestContext(recorder)
	context.Request = request
	info := &RelayInfo{
		TaskRelayInfo: &TaskRelayInfo{},
	}

	taskErr := ValidateMultipartDirect(context, info)

	require.Nil(t, taskErr)
	storedReq, err := GetTaskRequest(context)
	require.NoError(t, err)
	require.Equal(t, []string{"https://example.com/first.png"}, storedReq.Images)
	require.Equal(t, constant.TaskActionImageToVideo, info.Action)
}

// TestTaskDurationBounds guards the billing invariant that user-supplied
// video duration (a quota multiplier via OtherRatio "seconds") is bounded, so
// it can never overflow quota calculation into a negative charge.
func TestTaskDurationBounds(t *testing.T) {
	gin.SetMode(gin.TestMode)

	newContext := func(t *testing.T, body string) (*gin.Context, *RelayInfo) {
		request := httptest.NewRequest(http.MethodPost, "/v1/video/generations", strings.NewReader(body))
		request.Header.Set("Content-Type", "application/json")
		context, _ := gin.CreateTestContext(httptest.NewRecorder())
		context.Request = request
		return context, &RelayInfo{TaskRelayInfo: &TaskRelayInfo{}}
	}

	tests := []struct {
		name    string
		body    string
		wantErr bool
	}{
		{
			name:    "huge duration is rejected",
			body:    `{"model":"sora-2","prompt":"a cat","duration":9999999999}`,
			wantErr: true,
		},
		{
			name:    "huge seconds string is rejected",
			body:    `{"model":"sora-2","prompt":"a cat","seconds":"9999999999"}`,
			wantErr: true,
		},
		{
			name:    "negative duration is rejected",
			body:    `{"model":"sora-2","prompt":"a cat","duration":-8}`,
			wantErr: true,
		},
		{
			name: "normal duration is accepted",
			body: `{"model":"sora-2","prompt":"a cat","seconds":"8"}`,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name+" (multipart direct)", func(t *testing.T) {
			context, info := newContext(t, tt.body)
			taskErr := ValidateMultipartDirect(context, info)
			if tt.wantErr {
				require.NotNil(t, taskErr)
				require.Equal(t, "invalid_seconds", taskErr.Code)
			} else {
				require.Nil(t, taskErr)
			}
		})
		t.Run(tt.name+" (basic task request)", func(t *testing.T) {
			context, info := newContext(t, tt.body)
			taskErr := ValidateBasicTaskRequest(context, info, constant.TaskActionImageToVideo)
			if tt.wantErr {
				require.NotNil(t, taskErr)
				require.Equal(t, "invalid_seconds", taskErr.Code)
			} else {
				require.Nil(t, taskErr)
			}
		})
	}
}

func TestTaskSubmitReqPreservesUnknownMembers(t *testing.T) {
	raw := `{"model":"minimax-h3-f-fast-480p","prompt":"p","seconds":"4","aspect_ratio":"16:9","camera_fixed":true,"callback_url":"https://cb.example.com","custom_params":{"nested":1},"resolution":"1080p"}`

	var req TaskSubmitReq
	require.NoError(t, common.Unmarshal([]byte(raw), &req))
	require.Equal(t, "minimax-h3-f-fast-480p", req.Model)
	require.Equal(t, "4", req.Seconds)
	require.Equal(t, "1080p", req.Extra["resolution"])
	require.Equal(t, "16:9", req.Extra["aspect_ratio"])
	require.Equal(t, true, req.Extra["camera_fixed"])
	require.Equal(t, "https://cb.example.com", req.Extra["callback_url"])
	require.Equal(t, map[string]any{"nested": float64(1)}, req.Extra["custom_params"])

	rebuilt, err := common.Marshal(req)
	require.NoError(t, err)
	var round map[string]any
	require.NoError(t, common.Unmarshal(rebuilt, &round))
	assert.Equal(t, "minimax-h3-f-fast-480p", round["model"])
	assert.Equal(t, "4", round["seconds"])
	assert.Equal(t, "16:9", round["aspect_ratio"])
	assert.Equal(t, true, round["camera_fixed"])
	assert.Equal(t, map[string]any{"nested": float64(1)}, round["custom_params"])
	assert.NotContains(t, round, "Extra")

	t.Run("seconds accepts number and string", func(t *testing.T) {
		var numeric TaskSubmitReq
		require.NoError(t, common.Unmarshal([]byte(`{"model":"m","seconds":4}`), &numeric))
		assert.Equal(t, "4", numeric.Seconds)
		var str TaskSubmitReq
		require.NoError(t, common.Unmarshal([]byte(`{"model":"m","seconds":"6"}`), &str))
		assert.Equal(t, "6", str.Seconds)
	})

	var plain TaskSubmitReq
	require.NoError(t, common.Unmarshal([]byte(`{"model":"m","prompt":"p"}`), &plain))
	require.Nil(t, plain.Extra)
	rebuiltPlain, err := common.Marshal(plain)
	require.NoError(t, err)
	assert.JSONEq(t, `{"model":"m","prompt":"p"}`, string(rebuiltPlain))
}

func TestTaskSubmitHasVideoReference(t *testing.T) {
	gin.SetMode(gin.TestMode)
	newCtx := func() *gin.Context {
		ctx, _ := gin.CreateTestContext(httptest.NewRecorder())
		return ctx
	}

	tests := []struct {
		name string
		req  TaskSubmitReq
		want bool
	}{
		{
			name: "camelCase referenceVideos array",
			req: TaskSubmitReq{Extra: map[string]any{
				"referenceVideos": []any{"https://oss.example.com/ref.mp4"},
			}},
			want: true,
		},
		{
			name: "snake_case metadata reference_videos",
			req: TaskSubmitReq{Metadata: map[string]any{
				"reference_videos": []any{"https://oss.example.com/ref.mp4"},
			}},
			want: true,
		},
		{
			name: "metadata content video_url item",
			req: TaskSubmitReq{Metadata: map[string]any{
				"content": []any{map[string]any{"type": "video_url", "video_url": map[string]any{"url": "https://x/ref.mp4"}}},
			}},
			want: true,
		},
		{
			name: "image references only do not count",
			req: TaskSubmitReq{Extra: map[string]any{
				"referenceImages": []any{"https://oss.example.com/ref.png"},
			}},
			want: false,
		},
		{
			name: "plain prompt request",
			req:  TaskSubmitReq{Prompt: "p"},
			want: false,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			ctx := newCtx()
			ctx.Request = httptest.NewRequest("POST", "/v1/videos", nil)
			assert.Equal(t, tt.want, TaskSubmitHasVideoReference(ctx, tt.req))
		})
	}
}
