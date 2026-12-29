package plugins_test

import (
	"net/http"
	"os"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
	"github.com/QuantumNous/new-api/pluginkit"
	"github.com/QuantumNous/new-api/relay/channel"
	taskplugin "github.com/QuantumNous/new-api/relay/channel/task/jsplugin"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func TestSuanliVideo(t *testing.T) {
	source, err := os.ReadFile("thirdparty/suanliai/plugin.js")
	require.NoError(t, err)
	registry := jsplugin.NewRegistry()
	plugin, err := registry.RegisterFactory(string(source), jsplugin.Options{Key: "suanliai"})
	require.NoError(t, err)
	const (
		perVideo            = "suanliai-video"
		perSecond           = "suanliai-video-second"
		perResolution       = "suanliai-video-resolution"
		perSecondResolution = "suanliai-video-second-resolution"
		vendor              = "任意厂商/未收录视频-v9"
		base                = "https://suanliai.top"
		image               = "https://assets.example/1.jpg"
		signed              = "https://cdn.example/video.mp4?signature=private"
	)
	ctx := t.Context()
	require.ElementsMatch(t, []string{perVideo, perSecond, perResolution, perSecondResolution}, plugin.Meta.Models)
	for _, profile := range []string{perResolution, perSecondResolution} {
		schema, _ := plugin.Meta.UsageForModels(profile)
		assert.Subset(t, schema["resolution"].Enum, []string{"480p", "720p", "1080p", "1440p", "2160p", "2k", "4k", "768p", "540p", "8k"})
	}
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	conn, err := db.DB()
	require.NoError(t, err)
	t.Cleanup(func() { assert.NoError(t, conn.Close()) })
	require.NoError(t, db.AutoMigrate(&model.Channel{}))
	mapping, err := common.Marshal(map[string]string{vendor: perVideo, "local-alias": perSecond, "hd": perResolution, "vidu-q4": perSecondResolution})
	require.NoError(t, err)
	require.NoError(t, db.Create(&model.Channel{Type: constant.ChannelTypeTaskPlugin, Status: common.ChannelStatusEnabled,
		Models: vendor + ",local-alias,hd,vidu-q4", ModelMapping: common.GetPointer(string(mapping)), Key: "test",
		Setting: common.GetPointer(`{"task_plugin_key":"suanliai"}`)}).Error)
	previousDB, previousRegistry, cached := model.DB, jsplugin.DefaultRegistry, common.MemoryCacheEnabled
	model.DB, jsplugin.DefaultRegistry, common.MemoryCacheEnabled = db, registry, false
	t.Cleanup(func() {
		model.DB, jsplugin.DefaultRegistry = previousDB, previousRegistry
		model.InitChannelCache()
		common.MemoryCacheEnabled = cached
	})
	model.InitChannelCache()
	_, ok := model.ResolveTaskModelAlias(registry.Generation(), "unconfigured")
	assert.False(t, ok)
	for _, tc := range []struct {
		model, upstream, action string
		params, expected, usage map[string]any
	}{
		{vendor, vendor, "text_to_video", map[string]any{"resolution": "12K", "size": "32:9"},
			map[string]any{"resolution": "12k", "aspect_ratio": "32:9"}, map[string]any{"video_count": int64(1)}},
		{"local-alias", "新系列/型号一", "video_to_video", map[string]any{"videos": []any{signed}, "duration": "3600"},
			map[string]any{"videos": []any{signed}, "seconds": 3600.0}, map[string]any{"seconds": int64(3600)}},
		{"local-alias", "新系列/型号二", "image_to_video", map[string]any{"images": []any{image}, "prompt_extend": false},
			map[string]any{"images": []any{image}, "prompt_extend": false, "seconds": 5.0}, map[string]any{"seconds": int64(5)}},
		{"hd", "custom-hd", "text_to_video", map[string]any{"seconds": 12, "resolution": "1080P"},
			map[string]any{"seconds": 12.0, "resolution": "1080p"}, map[string]any{"resolution": "1080p", "video_count": int64(1)}},
		{"hd", "custom-hd", "text_to_video", map[string]any{},
			map[string]any{"resolution": "540p"}, map[string]any{"resolution": "540p", "video_count": int64(1)}},
		{"vidu-q4", "vendor-q4", "text_to_video", map[string]any{},
			map[string]any{"resolution": "768p", "seconds": 5.0}, map[string]any{"resolution": "768p", "seconds": int64(5)}},
		{"vidu-q4", "vendor-q4", "text_to_video", map[string]any{"duration": "12", "resolution": "720P"},
			map[string]any{"resolution": "720p", "seconds": 12.0}, map[string]any{"resolution": "720p", "seconds": int64(12)}},
	} {
		t.Run(tc.model, func(t *testing.T) {
			target, ok := model.ResolveTaskModelAlias(registry.Generation(), tc.model)
			require.True(t, ok)
			binding, ok := registry.Generation().LookupEndpoint("POST", "/v1/videos", target.Declared)
			require.True(t, ok)
			assert.Equal(t, "openai_video", binding.Protocol)
			tc.params["prompt"], tc.params["model"] = "a flower", tc.model
			decoded, err := plugin.CallProtocolDecode(ctx, jsplugin.DefaultCallTimeout, "openai_video", pluginkit.ProtocolRequestContext{
				RouteRequestContext: pluginkit.RouteRequestContext{Body: map[string]any{"kind": "json", "value": tc.params}},
				Model:               target.Alias, UpstreamModel: target.Declared, Protocol: binding.Protocol, Operation: "create",
			})
			require.NoError(t, err)
			assert.Equal(t, tc.model, decoded.Result["model"])
			assert.Equal(t, tc.action, decoded.Result["action"])
			driver := map[string]any{"baseUrl": base + "/", "apiKey": "test", "model": target.Alias, "upstreamModel": target.Declared, "requestBody": decoded.Result["requestBody"]}
			if tc.model != tc.upstream {
				raw, err := common.Marshal(map[string]any{
					"upstreamModels": map[string]string{tc.model: tc.upstream},
					"resolutions":    map[string]string{"hd": "540P,1080p", "vidu-q4": "768P, 720p,480p"},
				})
				require.NoError(t, err)
				stored, err := plugin.ValidateChannelConfig(raw)
				require.NoError(t, err)
				driver["config"] = plugin.ChannelConfigFor(stored)
			}
			req, err := plugin.CallRequestDescriptor(ctx, "buildSubmitRequest", driver)
			require.NoError(t, err)
			assert.Equal(t, base+"/v1/videos", req.URL)
			assert.Equal(t, "POST", req.Method)
			assert.Equal(t, "Bearer test", req.Headers["Authorization"])
			assert.Empty(t, req.Model)
			tc.expected["model"], tc.expected["prompt"] = tc.upstream, "a flower"
			assert.Equal(t, tc.expected, req.Body)
			facts, err := plugin.CallUsage(ctx, "extractUsage", driver)
			require.NoError(t, err)
			assert.Equal(t, tc.usage, facts)
			schema, _ := plugin.Meta.UsageForModels(target.Declared, target.Alias)
			assert.Len(t, schema, len(facts))
			for field := range facts {
				assert.Contains(t, schema, field)
			}
		})
	}
	t.Run("resolution defaults and restrictions apply to both submission and billing", func(t *testing.T) {
		for _, profile := range []string{perResolution, perSecondResolution} {
			driver := map[string]any{"baseUrl": base, "apiKey": "test", "model": "hd", "upstreamModel": profile,
				"requestBody": map[string]any{"prompt": "flower"}}
			facts, err := plugin.CallUsage(ctx, "extractUsage", driver)
			require.NoError(t, err)
			assert.Equal(t, "480p", facts["resolution"])
			for _, list := range []string{"720p,768p", "720p,1080p,99k", "1080p,,720p"} {
				input := map[string]any{"baseUrl": base, "apiKey": "test", "model": "hd", "upstreamModel": profile,
					"config":      map[string]any{"resolutions": map[string]any{"hd": list}},
					"requestBody": map[string]any{"prompt": "flower", "resolution": "1080P"}}
				_, err = plugin.CallUsage(ctx, "extractUsage", input)
				assert.Error(t, err, list)
				_, err = plugin.CallRequestDescriptor(ctx, "buildSubmitRequest", input)
				assert.Error(t, err, list)
			}
		}
		_, err := plugin.ValidateChannelConfig([]byte(`{"resolutions":{"hd":"1080p,99k"}}`))
		assert.Error(t, err)
	})
	t.Run("only the channel can choose an upstream model", func(t *testing.T) {
		_, err := plugin.ValidateChannelConfig([]byte(`{"upstreamModels":{"hd":42}}`))
		assert.Error(t, err)
		driver := map[string]any{"baseUrl": base, "apiKey": "test", "model": vendor, "upstreamModel": perVideo,
			"requestBody": map[string]any{"prompt": "flower", "model": "forged-id"}}
		req, err := plugin.CallRequestDescriptor(ctx, "buildSubmitRequest", driver)
		require.NoError(t, err)
		assert.Equal(t, map[string]any{"model": vendor, "prompt": "flower"}, req.Body)
		driver["model"] = perVideo
		_, err = plugin.CallRequestDescriptor(ctx, "buildSubmitRequest", driver)
		assert.Error(t, err)
	})
	t.Run("rejects ambiguous or unsupported input before submission", func(t *testing.T) {
		for _, tc := range []struct {
			model  string
			params map[string]any
		}{
			{perVideo, map[string]any{"n": 2}}, {perVideo, map[string]any{"metadata": map[string]any{"resolution": "720p"}}},
			{perSecond, map[string]any{"seconds": 4.5}}, {perSecond, map[string]any{"duration": 1e30}},
			{perSecond, map[string]any{"seconds": 3601}}, {perSecond, map[string]any{"duration": -1}},
			{perVideo, map[string]any{"images": []any{"http://example.org/a"}}}, {perResolution, map[string]any{"resolution": "12k"}},
			{perSecondResolution, map[string]any{"resolution": "12k"}}, {perSecondResolution, map[string]any{"seconds": 0}},
			{perSecond, map[string]any{"seconds": 10, "duration": 5}}, {"unknown", map[string]any{}},
		} {
			tc.params["prompt"] = "a flower"
			driver := map[string]any{"baseUrl": base, "apiKey": "test", "model": vendor, "upstreamModel": tc.model, "requestBody": tc.params}
			_, err := plugin.CallRequestDescriptor(ctx, "buildSubmitRequest", driver)
			assert.Error(t, err, tc.params)
			_, err = plugin.CallUsage(ctx, "extractUsage", driver)
			assert.Error(t, err, tc.params)
		}
		_, err := plugin.Engine.CallPath(ctx, "protocols", []string{"openai_video", "decodeRequest"}, map[string]any{"model": vendor, "upstreamModel": perVideo, "body": map[string]any{"kind": "multipart"}})
		assert.Error(t, err)
	})
	t.Run("poll and download", func(t *testing.T) {
		query := map[string]any{"baseUrl": base, "apiKey": "test", "taskId": "task_private", "upstreamModel": perSecond}
		submitted, err := plugin.CallParseSubmitResponse(ctx, query, pluginkit.SubmitResponse{StatusCode: 200, Body: map[string]any{"task_id": "task_private", "status": "queued"}})
		require.NoError(t, err)
		assert.Equal(t, "task_private", submitted.TaskID)
		_, err = plugin.CallParseSubmitResponse(ctx, query, pluginkit.SubmitResponse{StatusCode: 200, Body: map[string]any{"status": "queued"}})
		assert.Error(t, err)
		poll, err := plugin.CallRequestDescriptor(ctx, "buildQueryRequest", query)
		require.NoError(t, err)
		assert.Equal(t, base+"/v1/videos/task_private", poll.URL)
		assert.Equal(t, "Bearer test", poll.Headers["Authorization"])
		for _, tc := range []struct {
			body             map[string]any
			status, progress string
		}{
			{map[string]any{"status": "queued"}, "QUEUED", ""},
			{map[string]any{"status": "NOT_START"}, "QUEUED", ""},
			{map[string]any{"status": "pending"}, "QUEUED", ""},
			{map[string]any{"status": "in_progress", "progress": 42}, "IN_PROGRESS", "42%"},
			{map[string]any{"status": "processing", "progress": 55}, "IN_PROGRESS", "55%"},
			{map[string]any{"status": "completed", "delivery_status": "archiving", "progress": 100}, "IN_PROGRESS", "99%"},
			{map[string]any{"status": "completed", "delivery_status": "ready", "download_url": signed}, "SUCCESS", ""},
			{map[string]any{"status": "completed", "delivery_status": "local_ready", "download_url": signed}, "SUCCESS", ""},
			{map[string]any{"status": "succeeded", "delivery_status": "remote_ready", "download_url": signed}, "SUCCESS", ""},
			{map[string]any{"status": "completed", "delivery_status": "unexpected"}, "UNKNOWN", ""},
			{map[string]any{"status": "failed", "error": map[string]any{"message": signed}}, "FAILURE", ""},
			{map[string]any{"status": "completed", "task_id": "other"}, "UNKNOWN", ""},
			{map[string]any{"status": "unexpected"}, "UNKNOWN", ""},
		} {
			result, err := plugin.CallParseTaskResult(ctx, query, tc.body, nil)
			require.NoError(t, err)
			assert.Equal(t, tc.status, result.Status)
			assert.Equal(t, tc.progress, result.Progress)
			assert.NotContains(t, result.Reason, signed)
			assert.Empty(t, result.URL)
		}
		for _, duration := range []any{7, 0, 3601, 1e30, nil} {
			facts, err := plugin.CallUsage(ctx, "extractUsageOnComplete", query, map[string]any{"status": "SUCCESS"}, map[string]any{"seconds": duration})
			require.NoError(t, err)
			if duration == 7 {
				assert.Equal(t, map[string]any{"seconds": int64(7)}, facts)
			} else {
				assert.Empty(t, facts)
			}
		}
		// Completion facts overlay frozen submission facts. Only seconds can change.
		query["upstreamModel"] = perSecondResolution
		delta, err := plugin.CallUsage(ctx, "extractUsageOnComplete", query, map[string]any{"status": "SUCCESS"}, map[string]any{"duration": "9", "resolution": "4k"})
		require.NoError(t, err)
		assert.Equal(t, map[string]any{"seconds": int64(9)}, delta)
		query["upstreamModel"] = perVideo
		facts, err := plugin.CallUsage(ctx, "extractUsageOnComplete", query, map[string]any{"status": "SUCCESS"}, map[string]any{"seconds": 7})
		require.NoError(t, err)
		assert.Empty(t, facts)
		query["baseUrl"] = "http://suanliai.top"
		_, err = plugin.CallRequestDescriptor(ctx, "buildQueryRequest", query)
		assert.Error(t, err)
	})
	t.Run("host keeps upstream identifiers and download credentials private", func(t *testing.T) {
		adaptor := taskplugin.New(plugin)
		adaptor.Init(&relaycommon.RelayInfo{ChannelMeta: &relaycommon.ChannelMeta{
			ChannelType: constant.ChannelTypeTaskPlugin, ChannelBaseUrl: base, ApiKey: "test",
		}})
		data, err := common.Marshal(map[string]any{"task_id": "task_private", "status": "completed", "download_url": signed, "seconds": 8})
		require.NoError(t, err)
		task := &model.Task{
			TaskID: "task_local", Data: data, Status: model.TaskStatusSuccess,
			PrivateData: model.TaskPrivateData{UpstreamTaskID: "task_private"},
			Properties:  model.Properties{OriginModelName: "local-alias", UpstreamModelName: perSecond},
		}
		parsed, err := adaptor.ParseTaskResult(task, &http.Response{StatusCode: http.StatusOK}, data)
		require.NoError(t, err)
		assert.EqualValues(t, 8, parsed.UsageFacts["seconds"])
		artifacts, err := adaptor.ListArtifacts(task)
		require.NoError(t, err)
		require.Len(t, artifacts, 1)
		rendered, err := adaptor.ConvertToOpenAIVideo(task)
		require.NoError(t, err)
		assert.Contains(t, string(rendered), "task_local")
		assert.Contains(t, string(rendered), "local-alias")
		assert.NotContains(t, string(rendered), "private")
		file, err := adaptor.BuildContentRequest(ctx, task, artifacts[0].Key, channel.TaskArtifactClientRequest{Method: http.MethodHead})
		require.NoError(t, err)
		require.NotNil(t, file)
		assert.Equal(t, signed, file.URL)
		assert.Equal(t, http.MethodHead, file.Method)
		assert.True(t, file.Credentialless)
		assert.Empty(t, file.Headers)
		task.Data = []byte(`{"download_url":"https://user:pass@cdn.example/file"}`)
		file, err = adaptor.BuildContentRequest(ctx, task, artifacts[0].Key, channel.TaskArtifactClientRequest{Method: http.MethodGet})
		require.NoError(t, err)
		require.NotNil(t, file)
		assert.Equal(t, base+"/v1/videos/task_private/content", file.URL)
		assert.Equal(t, "Bearer test", file.Headers["Authorization"])
		task.Status = model.TaskStatusFailure
		task.FailReason = signed
		rendered, err = adaptor.ConvertToOpenAIVideo(task)
		require.NoError(t, err)
		assert.Contains(t, string(rendered), "video_generation_failed")
		assert.NotContains(t, string(rendered), "private")
		artifacts, err = adaptor.ListArtifacts(task)
		require.NoError(t, err)
		assert.Empty(t, artifacts)
	})
}
