package router

import (
	"bytes"
	"encoding/base64"
	"fmt"
	"image/jpeg"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
	"github.com/QuantumNous/new-api/plugins"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestListModelsSupportsOpenAIAndGeminiAuthentication(t *testing.T) {
	setupRelayRouterTestDB(t)

	user := model.User{
		Username: "models-user",
		Status:   common.UserStatusEnabled,
		Group:    "default",
		Quota:    100,
	}
	require.NoError(t, model.DB.Create(&user).Error)
	require.NoError(t, model.DB.Create(&model.Token{
		UserId:         user.Id,
		Key:            "modelstestkey",
		Status:         common.TokenStatusEnabled,
		ExpiredTime:    -1,
		UnlimitedQuota: true,
	}).Error)

	engine := gin.New()
	SetRelayRouter(engine)

	tests := []struct {
		name           string
		path           string
		headerName     string
		expectedObject string
		expectedField  string
	}{
		{
			name:           "OpenAI bearer token",
			path:           "/v1/models",
			headerName:     "Authorization",
			expectedObject: "list",
			expectedField:  "data",
		},
		{
			name:          "Gemini API key header",
			path:          "/v1/models",
			headerName:    "x-goog-api-key",
			expectedField: "models",
		},
		{
			name:          "Gemini API key query",
			path:          "/v1/models?key=modelstestkey",
			expectedField: "models",
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			request := httptest.NewRequest(http.MethodGet, test.path, nil)
			if test.headerName != "" {
				value := "modelstestkey"
				if test.headerName == "Authorization" {
					value = "Bearer " + value
				}
				request.Header.Set(test.headerName, value)
			}

			engine.ServeHTTP(recorder, request)

			require.Equal(t, http.StatusOK, recorder.Code)
			var payload map[string]any
			require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &payload))
			assert.Contains(t, payload, test.expectedField)
			assert.NotContains(t, payload, "error")
			if test.expectedObject != "" {
				assert.Equal(t, test.expectedObject, payload["object"])
			}
		})
	}
}

func TestGeminiRelayHandsLongRunningPredictionToPluginRoute(t *testing.T) {
	setupRelayRouterTestDB(t)
	require.NoError(t, i18n.Init())
	user := model.User{Username: "veo-user", Status: common.UserStatusEnabled, Group: "default", Quota: 100}
	require.NoError(t, model.DB.Create(&user).Error)
	require.NoError(t, model.DB.Create(&model.Token{UserId: user.Id, Key: "veotestkey", Status: common.TokenStatusEnabled, ExpiredTime: -1, UnlimitedQuota: true}).Error)

	engine := gin.New()
	SetRelayRouter(engine)
	source, err := plugins.Source("google")
	require.NoError(t, err)
	registry := jsplugin.NewRegistry()
	_, err = registry.RegisterFactory(source, jsplugin.Options{Key: "google"})
	require.NoError(t, err)
	// The plugin route authenticates as in production, then names itself.
	handlers := func(generation *jsplugin.RoutingGeneration, group jsplugin.RouteGroup) []gin.HandlerFunc {
		production := productionPluginRouteHandlers(generation, group)
		return []gin.HandlerFunc{production[0], production[1], production[2], func(c *gin.Context) {
			c.String(http.StatusOK, "plugin %s for user %d", group.Bindings[0].Plugin.Meta.Key, c.GetInt("id"))
		}}
	}
	require.NoError(t, registry.SetGenerationPreparer(newPluginGenerationBuilder(engine.Routes(), nil, handlers).prepare))
	require.Empty(t, registry.RoutingErrors())
	previousRegistry := defaultPluginDispatcher.registry
	defaultPluginDispatcher.registry = registry
	t.Cleanup(func() { defaultPluginDispatcher.registry = previousRegistry })
	engine.NoRoute(defaultPluginDispatcher.dispatch)

	for _, testCase := range []struct {
		method   string
		path     string
		toPlugin bool
	}{
		{method: http.MethodPost, path: "/v1beta/models/veo-3.1-generate-preview:predictLongRunning", toPlugin: true},
		{method: http.MethodGet, path: "/v1beta/models/veo-3.1-generate-preview/operations/task_sample", toPlugin: true},
		{method: http.MethodPost, path: "/v1beta/models/gemini-2.5-flash:generateContent"},
	} {
		t.Run(testCase.path, func(t *testing.T) {
			request := httptest.NewRequest(testCase.method, testCase.path, strings.NewReader(`{}`))
			request.Header.Set("x-goog-api-key", "veotestkey")
			recorder := httptest.NewRecorder()
			engine.ServeHTTP(recorder, request)

			if testCase.toPlugin {
				assert.Equal(t, fmt.Sprintf("plugin google for user %d", user.Id), recorder.Body.String())
				return
			}
			// The relay looks for a Gemini channel serving the model; there is none.
			assert.Equal(t, http.StatusNotFound, recorder.Code)
			assert.Contains(t, recorder.Body.String(), `"code":"model_not_found"`)
		})
	}
}

func setupRelayRouterTestDB(t *testing.T) {
	t.Helper()

	gin.SetMode(gin.TestMode)
	originalIsMasterNode := common.IsMasterNode
	originalRedisEnabled := common.RedisEnabled
	originalSQLitePath := common.SQLitePath
	originalMainDatabaseType := common.MainDatabaseType()
	originalLogDatabaseType := common.LogDatabaseType()
	originalSQLDSN, hadSQLDSN := os.LookupEnv("SQL_DSN")

	common.IsMasterNode = false
	common.RedisEnabled = false
	common.SQLitePath = fmt.Sprintf("file:%s?mode=memory&cache=shared", strings.ReplaceAll(t.Name(), "/", "_"))
	common.SetDatabaseTypes(common.DatabaseTypeSQLite, common.DatabaseTypeSQLite)
	require.NoError(t, os.Setenv("SQL_DSN", "local"))
	require.NoError(t, model.InitDB())
	model.LOG_DB = model.DB
	require.NoError(t, model.DB.AutoMigrate(&model.User{}, &model.Token{}, &model.Ability{}))

	t.Cleanup(func() {
		if sqlDB, err := model.DB.DB(); err == nil {
			_ = sqlDB.Close()
		}
		common.IsMasterNode = originalIsMasterNode
		common.RedisEnabled = originalRedisEnabled
		common.SQLitePath = originalSQLitePath
		common.SetDatabaseTypes(originalMainDatabaseType, originalLogDatabaseType)
		if hadSQLDSN {
			require.NoError(t, os.Setenv("SQL_DSN", originalSQLDSN))
		} else {
			require.NoError(t, os.Unsetenv("SQL_DSN"))
		}
	})
}

func TestImageUsageLog(t *testing.T) {
	h := newRelayHarness(t)
	previous := constant.ImageLogEnabled
	constant.ImageLogEnabled = true
	t.Cleanup(func() { constant.ImageLogEnabled = previous })
	channel := h.newChannel(constant.ChannelTypeOpenAI, "upstream-secret")
	channel.Models = "gpt-image-1"
	h.install(t, channel)
	engine := gin.New()
	engine.Use(middleware.RequestId())
	SetRelayRouter(engine)
	SetTaskPluginProtocolRouter(engine)

	const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
	const response = `{"created":123,"data":[{"url":"https://cdn.example.org/art","revised_prompt":"a blue sail"},{"b64_json":"` + png + `","url":"https://cdn.example.org/b"},{"revised_prompt":"no image"}],"private":"secret"}`
	h.upstream.respond = func(w http.ResponseWriter, _ int, req capturedRequest) {
		if strings.Contains(req.Body, `"stream":true`) {
			w.Header().Set("Content-Type", "text/event-stream")
			fmt.Fprint(w, "data: {\"type\":\"image_generation.partial_image\",\"url\":\"https://cdn.example.org/partial\"}\n\n"+
				"data: {\"type\":\"image_generation.completed\",\"url\":\"https://cdn.example.org/final\"}\n\ndata: [DONE]\n\n")
			return
		}
		w.Header().Set("Content-Type", "application/json")
		if req.URL == "/v1/images/edits" {
			fmt.Fprint(w, `{"data":{"url":"https://cdn.example.org/edit?api_key=private","revised_prompt":"edited sail"}}`)
			return
		}
		fmt.Fprint(w, response)
	}
	send := func(path, contentType, body string) (string, string) {
		t.Helper()
		req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+relayTestToken)
		req.Header.Set("Content-Type", contentType)
		out := httptest.NewRecorder()
		engine.ServeHTTP(out, req)
		require.Equal(t, http.StatusOK, out.Code, out.Body.String())
		requestID := out.Header().Get(common.RequestIdKey)
		require.NotEmpty(t, requestID)
		var log model.Log
		require.NoError(t, model.LOG_DB.Where("request_id = ? AND type = ?", requestID, model.LogTypeConsume).First(&log).Error)
		assert.Equal(t, h.userID, log.UserId)
		assert.Contains(t, log.Other, path)
		assert.NotContains(t, log.Other, "sailboat")
		assert.NotContains(t, log.Other, png)
		return requestID, out.Body.String()
	}
	read := func(id string, viewer, role int) string {
		t.Helper()
		out := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(out)
		c.Request = httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/log/image/%s?user_id=%d", id, h.userID), nil)
		c.Params = gin.Params{{Key: "request_id", Value: id}}
		c.Set("id", viewer)
		c.Set("role", role)
		controller.GetImageLog(c)
		require.Equal(t, http.StatusOK, out.Code)
		return out.Body.String()
	}

	const generations = "/v1/images/generations"
	id, body := send(generations, gin.MIMEJSON, `{"model":"gpt-image-1","prompt":"sailboat","n":2,"stream":false,"output_compression":0,"api_key":"secret","user":"private"}`)
	assert.Equal(t, response, body)
	owner := read(id, h.userID, common.RoleCommonUser)
	assert.JSONEq(t, owner, read(id, h.userID+1, common.RoleAdminUser))
	assert.NotContains(t, owner, "secret")
	assert.NotContains(t, owner, "private")
	assert.NotContains(t, owner, png)
	var details struct {
		Data struct {
			Request map[string]any
			Images  []struct {
				Preview string
				Revised string `json:"revised_prompt"`
			}
		}
	}
	require.NoError(t, common.UnmarshalJsonStr(owner, &details))
	assert.Equal(t, map[string]any{"model": "gpt-image-1", "prompt": "sailboat", "n": float64(2), "stream": false, "output_compression": float64(0)}, details.Data.Request)
	require.Len(t, details.Data.Images, 2)
	assert.Equal(t, "a blue sail", details.Data.Images[0].Revised)
	assert.Equal(t, "https://cdn.example.org/art", details.Data.Images[0].Preview)
	thumbnail, ok := strings.CutPrefix(details.Data.Images[1].Preview, "data:image/jpeg;base64,")
	require.True(t, ok)
	decoded, err := base64.StdEncoding.DecodeString(thumbnail)
	require.NoError(t, err)
	_, err = jpeg.Decode(bytes.NewReader(decoded))
	require.NoError(t, err)
	const unavailable = `{"success":true,"message":"","data":null}`
	assert.JSONEq(t, unavailable, read(id, h.userID+1, common.RoleCommonUser))
	assert.JSONEq(t, unavailable, read("expired", h.userID, common.RoleCommonUser))

	streamID, stream := send(generations, gin.MIMEJSON, `{"model":"gpt-image-1","prompt":"sailboat","stream":true}`)
	assert.Contains(t, stream, "partial_image")
	streamDetails := read(streamID, h.userID, common.RoleCommonUser)
	assert.Contains(t, streamDetails, "https://cdn.example.org/final")
	assert.NotContains(t, streamDetails, "partial")

	var form bytes.Buffer
	writer := multipart.NewWriter(&form)
	require.NoError(t, writer.WriteField("model", "gpt-image-1"))
	require.NoError(t, writer.WriteField("prompt", "edit sailboat"))
	part, err := writer.CreateFormFile("image", "private.png")
	require.NoError(t, err)
	source, err := base64.StdEncoding.DecodeString(png)
	require.NoError(t, err)
	_, err = part.Write(source)
	require.NoError(t, err)
	require.NoError(t, writer.Close())
	editID, _ := send("/v1/images/edits", writer.FormDataContentType(), form.String())
	edit := read(editID, h.userID, common.RoleCommonUser)
	assert.Contains(t, edit, "edit sailboat")
	assert.Contains(t, edit, "edited sail")
	assert.NotContains(t, edit, "private")
	assert.NotContains(t, edit, png)

	constant.ImageLogEnabled = false
	disabledID, _ := send(generations, gin.MIMEJSON, `{"model":"gpt-image-1","prompt":"sailboat"}`)
	constant.ImageLogEnabled = true
	assert.JSONEq(t, unavailable, read(disabledID, h.userID, common.RoleCommonUser))
}
