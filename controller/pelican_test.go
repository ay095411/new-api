package controller

import (
	"bufio"
	"bytes"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/relaykit/types"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func TestExtractPelicanHTML(t *testing.T) {
	largeBody := strings.Repeat("a", model.MaxPelicanHTMLBytes+10)
	cases := []struct {
		name     string
		input    string
		wantOK   bool
		contains string
	}{
		{
			name:     "fenced html document",
			input:    "Here is the animation:\n```html\n<!DOCTYPE html><html><body><svg></svg></body></html>\n```",
			wantOK:   true,
			contains: "<!DOCTYPE html><html><body><svg></svg></body></html>",
		},
		{
			name:     "fenced svg wrapped in html shell",
			input:    "```svg\n<svg viewBox=\"0 0 10 10\"><circle cx=\"5\" cy=\"5\" r=\"3\"/></svg>\n```",
			wantOK:   true,
			contains: "<!DOCTYPE html><html><head>",
		},
		{
			name:     "raw html with commentary",
			input:    "Enjoy!\n<html><body><svg id=\"p\"></svg></body></html>\nDone.",
			wantOK:   true,
			contains: "<html><body><svg id=\"p\"></svg></body></html>",
		},
		{
			name:   "truncated html rejected",
			input:  "```html\n<!DOCTYPE html><html><body><svg>",
			wantOK: false,
		},
		{
			name:   "truncated svg rejected",
			input:  "<svg viewBox=\"0 0 10 10\"><circle cx=\"5\" cy=\"5\" r=\"3\"/>",
			wantOK: false,
		},
		{
			name:   "plain text rejected",
			input:  "I cannot generate SVG animations right now.",
			wantOK: false,
		},
		{
			name:   "oversized html rejected",
			input:  "<html><body>" + largeBody + "</body></html>",
			wantOK: false,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := model.ExtractPelicanHTML(tc.input)
			assert.Equal(t, tc.wantOK, ok)
			if tc.wantOK {
				assert.Contains(t, got, tc.contains)
			}
		})
	}
}

func TestIsPelicanTextModel(t *testing.T) {
	cases := []struct {
		name string
		item model.Pricing
		want bool
	}{
		{
			name: "openai chat model",
			item: model.Pricing{
				ModelName:              "gpt-4o",
				SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeOpenAI},
			},
			want: true,
		},
		{
			name: "video endpoint excluded",
			item: model.Pricing{
				ModelName:              "sora-2",
				SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeOpenAIVideo},
			},
			want: false,
		},
		{
			name: "image only endpoint excluded",
			item: model.Pricing{
				ModelName:              "flux-pro",
				SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeImageGeneration},
			},
			want: false,
		},
		{
			name: "nano banana excluded even with chat endpoint",
			item: model.Pricing{
				ModelName:              "nano-banana-pro",
				SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeGemini},
			},
			want: false,
		},
		{
			name: "embedding only endpoint excluded",
			item: model.Pricing{
				ModelName:              "text-embedding-3-large",
				SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeEmbeddings},
			},
			want: false,
		},
		{
			name: "image_count schema excluded",
			item: model.Pricing{
				ModelName:              "custom-painter",
				SupportedEndpointTypes: []constant.EndpointType{constant.EndpointTypeOpenAI},
				BillingUsageSchema:     map[string]jsplugin.UsageFieldSchema{"image_count": {Type: "number"}},
			},
			want: false,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			assert.Equal(t, tc.want, model.IsPelicanTextModel(tc.item))
		})
	}
}

func TestPelicanResultUpsertDatabaseRoundTrip(t *testing.T) {
	originalDB := model.DB
	originalDBType := common.MainDatabaseType()
	t.Cleanup(func() {
		model.DB = originalDB
		common.SetMainDatabaseType(originalDBType)
	})

	largeHTML := "<!DOCTYPE html><html><body><svg>" + strings.Repeat("<g/>", 20000) + "</svg></body></html>"
	require.Greater(t, len(largeHTML), 65536)

	for _, tc := range []struct {
		dialect string
		dbType  common.DatabaseType
		envKey  string
	}{
		{"sqlite", common.DatabaseTypeSQLite, ""},
		{"mysql", common.DatabaseTypeMySQL, "TEST_MYSQL_DSN"},
		{"postgres", common.DatabaseTypePostgreSQL, "TEST_POSTGRES_DSN"},
	} {
		t.Run(tc.dialect, func(t *testing.T) {
			var dialector gorm.Dialector
			switch tc.dbType {
			case common.DatabaseTypeSQLite:
				dialector = sqlite.Open(filepath.Join(t.TempDir(), "pelican.db"))
			case common.DatabaseTypeMySQL:
				dsn := os.Getenv(tc.envKey)
				if dsn == "" {
					t.Skip("TEST_MYSQL_DSN is not configured")
				}
				dialector = mysql.Open(dsn)
			case common.DatabaseTypePostgreSQL:
				dsn := os.Getenv(tc.envKey)
				if dsn == "" {
					t.Skip("TEST_POSTGRES_DSN is not configured")
				}
				dialector = postgres.New(postgres.Config{DSN: dsn, PreferSimpleProtocol: true})
			}

			db, err := gorm.Open(dialector, &gorm.Config{})
			require.NoError(t, err)
			sqlDB, err := db.DB()
			require.NoError(t, err)
			t.Cleanup(func() { require.NoError(t, sqlDB.Close()) })

			model.DB = db
			common.SetMainDatabaseType(tc.dbType)

			// Verify migration is idempotent across repeated startups.
			require.NoError(t, db.AutoMigrate(&model.PelicanResult{}))
			require.NoError(t, db.AutoMigrate(&model.PelicanResult{}))
			if tc.dbType != common.DatabaseTypeSQLite {
				t.Cleanup(func() { require.NoError(t, db.Migrator().DropTable(&model.PelicanResult{})) })
			}

			first, err := model.UpsertPelicanResult(&model.PelicanResult{
				ModelName:      "gpt-4o",
				Edition:        model.PelicanEditionClassic,
				HtmlContent:    model.LongText("<html><body>v1</body></html>"),
				PromptVersion:  model.PelicanPromptVersionClassic,
				TestedByUserId: 1,
				DurationMs:     1200,
				UpdatedTime:    100,
			})
			require.NoError(t, err)

			updated, err := model.UpsertPelicanResult(&model.PelicanResult{
				ModelName:      "gpt-4o",
				Edition:        model.PelicanEditionClassic,
				HtmlContent:    model.LongText(largeHTML),
				PromptVersion:  model.PelicanPromptVersionClassic,
				TestedByUserId: 2,
				DurationMs:     2400,
				UpdatedTime:    200,
			})
			require.NoError(t, err)
			assert.Equal(t, first.Id, updated.Id)
			assert.Equal(t, model.LongText(largeHTML), updated.HtmlContent)
			assert.Equal(t, int64(2400), updated.DurationMs)

			_, err = model.UpsertPelicanResult(&model.PelicanResult{
				ModelName:      "gpt-4o",
				Edition:        model.PelicanEditionRacing,
				HtmlContent:    model.LongText("<html><body>racing</body></html>"),
				PromptVersion:  model.PelicanPromptVersionRacing,
				TestedByUserId: 3,
				DurationMs:     1800,
				UpdatedTime:    300,
			})
			require.NoError(t, err)

			classicRows, err := model.ListPelicanResults(model.PelicanEditionClassic)
			require.NoError(t, err)
			require.Len(t, classicRows, 1)
			assert.Equal(t, model.LongText(largeHTML), classicRows[0].HtmlContent)

			allRows, err := model.ListPelicanResults("")
			require.NoError(t, err)
			assert.Len(t, allRows, 2)
		})
	}
}

func TestPelicanResponseCapture(t *testing.T) {
	t.Run("parses split sse chunks and ignores reasoning", func(t *testing.T) {
		rec := httptest.NewRecorder()
		w := &pelicanResponseCapture{ResponseWriter: &testGinResponseWriter{ResponseRecorder: rec}}
		w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
		_, err := w.WriteString("data: {\"choices\":[{\"delta\":{\"reasoning_content\":\"think\",\"content\":\"<html><body>\"}}]}\n\n")
		require.NoError(t, err)
		_, err = w.WriteString("data: {\"choices\":[{\"delta\":{\"content\":\"<svg></svg>\"}}")
		require.NoError(t, err)
		_, err = w.WriteString("]}\n\ndata: {\"choices\":[{\"delta\":{\"content\":\"</body></html>\"},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]\n\n")
		require.NoError(t, err)
		w.flushRemainder()

		text, ok := w.assistantText()
		require.True(t, ok)
		assert.Equal(t, "<html><body><svg></svg></body></html>", text)
		assert.False(t, w.hasError)
		assert.False(t, w.badFinishReason)
	})

	t.Run("marks stream error and length truncation", func(t *testing.T) {
		rec := httptest.NewRecorder()
		w := &pelicanResponseCapture{ResponseWriter: &testGinResponseWriter{ResponseRecorder: rec}}
		w.Header().Set("Content-Type", "text/event-stream")
		_, err := w.WriteString("data: {\"error\":{\"message\":\"boom\"}}\n\n")
		require.NoError(t, err)
		assert.True(t, w.hasError)

		rec2 := httptest.NewRecorder()
		w2 := &pelicanResponseCapture{ResponseWriter: &testGinResponseWriter{ResponseRecorder: rec2}}
		w2.Header().Set("Content-Type", "text/event-stream")
		_, err = w2.WriteString("data: {\"choices\":[{\"delta\":{\"content\":\"<html>\"},\"finish_reason\":\"length\"}]}\n\n")
		require.NoError(t, err)
		assert.True(t, w2.badFinishReason)
	})

	t.Run("reads non-sse json fallback", func(t *testing.T) {
		rec := httptest.NewRecorder()
		w := &pelicanResponseCapture{ResponseWriter: &testGinResponseWriter{ResponseRecorder: rec}}
		w.Header().Set("Content-Type", "application/json")
		_, err := w.WriteString(`{"choices":[{"finish_reason":"stop","message":{"content":"<html><body><svg></svg></body></html>"}}]}`)
		require.NoError(t, err)

		text, ok := w.assistantText()
		require.True(t, ok)
		assert.Equal(t, "<html><body><svg></svg></body></html>", text)
	})

	t.Run("reads sse content even when upstream omits done marker", func(t *testing.T) {
		rec := httptest.NewRecorder()
		w := &pelicanResponseCapture{ResponseWriter: &testGinResponseWriter{ResponseRecorder: rec}}
		w.Header().Set("Content-Type", "text/event-stream")
		_, err := w.WriteString("data: {\"choices\":[{\"delta\":{\"content\":\"<html><body><svg></svg></body></html>\"}}]}\n\n")
		require.NoError(t, err)

		text, ok := w.assistantText()
		require.True(t, ok)
		html, valid := model.ExtractPelicanHTML(text)
		require.True(t, valid)
		assert.Equal(t, "<html><body><svg></svg></body></html>", html)
	})
}

func TestPreparePelicanRequestGuards(t *testing.T) {
	gin.SetMode(gin.TestMode)
	require.NoError(t, i18n.Init())
	originalDB := model.DB
	originalRedis := common.RedisEnabled
	originalGroups := setting.UserUsableGroups2JSONString()
	common.RedisEnabled = false
	t.Cleanup(func() {
		model.DB = originalDB
		common.RedisEnabled = originalRedis
		_ = setting.UpdateUserUsableGroupsByJSONString(originalGroups)
		model.InvalidatePricingCache()
	})

	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "prep.db")), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	t.Cleanup(func() { _ = sqlDB.Close() })
	model.DB = db
	require.NoError(t, db.AutoMigrate(&model.User{}, &model.Ability{}, &model.Channel{}, &model.Model{}, &model.Vendor{}))

	user := model.User{Username: "pelican-tester", AffCode: "pt1", Group: "default", Role: common.RoleCommonUser, Status: common.UserStatusEnabled}
	require.NoError(t, db.Create(&user).Error)
	ch := model.Channel{Type: constant.ChannelTypeOpenAI, Name: "c1", Status: common.ChannelStatusEnabled, Models: "gpt-4o", Group: "default"}
	require.NoError(t, db.Create(&ch).Error)
	require.NoError(t, db.Create(&model.Ability{Group: "default", Model: "gpt-4o", ChannelId: ch.Id, Enabled: true}).Error)
	require.NoError(t, setting.UpdateUserUsableGroupsByJSONString(`{"default":"Default"}`))
	model.InvalidatePricingCache()

	runCase := func(body string, useAccessToken bool) (*httptest.ResponseRecorder, string) {
		rec := httptest.NewRecorder()
		var rewrittenBody string
		engine := gin.New()
		engine.POST("/api/pelican/run", func(c *gin.Context) {
			c.Set("id", user.Id)
			if useAccessToken {
				c.Set("use_access_token", true)
			}
			c.Next()
		}, PreparePelicanRequest, func(c *gin.Context) {
			storage, sErr := common.GetBodyStorage(c)
			require.NoError(t, sErr)
			b, rErr := io.ReadAll(storage)
			require.NoError(t, rErr)
			rewrittenBody = string(b)
			c.Status(http.StatusOK)
		})
		req := httptest.NewRequest(http.MethodPost, "/api/pelican/run", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		engine.ServeHTTP(rec, req)
		return rec, rewrittenBody
	}

	t.Run("rejects personal access tokens", func(t *testing.T) {
		rec, _ := runCase(`{"model":"gpt-4o","edition":"classic"}`, true)
		assert.Equal(t, http.StatusForbidden, rec.Code)
	})

	t.Run("rejects custom prompt tampering", func(t *testing.T) {
		rec, _ := runCase(`{"model":"gpt-4o","edition":"classic","prompt":"evil"}`, false)
		assert.Equal(t, http.StatusBadRequest, rec.Code)
	})

	t.Run("rejects invalid edition", func(t *testing.T) {
		rec, _ := runCase(`{"model":"gpt-4o","edition":"turbo"}`, false)
		assert.Equal(t, http.StatusBadRequest, rec.Code)
	})

	t.Run("rejects unauthorized group", func(t *testing.T) {
		rec, _ := runCase(`{"model":"gpt-4o","edition":"classic","group":"vip"}`, false)
		assert.Equal(t, http.StatusForbidden, rec.Code)
	})

	t.Run("rewrites body with immutable preset prompt", func(t *testing.T) {
		rec, rewritten := runCase(`{"model":"gpt-4o","edition":"classic","group":"default"}`, false)
		require.Equal(t, http.StatusOK, rec.Code)
		preset, ok := model.GetPelicanPreset(model.PelicanEditionClassic)
		require.True(t, ok)
		assert.Contains(t, rewritten, `"model":"gpt-4o"`)
		assert.Contains(t, rewritten, `"stream":true`)
		assert.Contains(t, rewritten, preset.Prompt)
	})

	t.Run("gen relay info marks pelican run as playground chat completion", func(t *testing.T) {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Request = httptest.NewRequest(http.MethodPost, "/api/pelican/run", nil)
		c.Set("id", user.Id)
		info, err := relaycommon.GenRelayInfo(c, types.RelayFormatOpenAI, nil, nil)
		require.NoError(t, err)
		assert.True(t, info.IsPlayground)
		assert.Equal(t, "/v1/chat/completions", info.RequestURLPath)
		assert.NoError(t, service.PreConsumeTokenQuota(info, 36))
	})
}

type testGinResponseWriter struct {
	*httptest.ResponseRecorder
}

func (w *testGinResponseWriter) Hijack() (net.Conn, *bufio.ReadWriter, error) { return nil, nil, nil }
func (w *testGinResponseWriter) CloseNotify() <-chan bool                     { return nil }
func (w *testGinResponseWriter) Status() int                                  { return w.Code }
func (w *testGinResponseWriter) Size() int                                    { return w.Body.Len() }
func (w *testGinResponseWriter) WriteString(s string) (int, error)            { return w.Body.WriteString(s) }
func (w *testGinResponseWriter) Written() bool                                { return w.Body.Len() > 0 }
func (w *testGinResponseWriter) WriteHeaderNow()                              {}
func (w *testGinResponseWriter) Pusher() http.Pusher                          { return nil }
