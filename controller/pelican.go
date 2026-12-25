package controller

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/relaykit/types"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/ratio_setting"

	"github.com/gin-gonic/gin"
)

const (
	maxPelicanRequestBytes = 4096
	maxPelicanRawBytes     = 2 * 1024 * 1024
	maxPelicanSSELineBytes = 256 * 1024
	maxPelicanContentBytes = 1024 * 1024
	pelicanCtxModelKey     = "pelican_model"
	pelicanCtxEditionKey   = "pelican_edition"
	pelicanCtxVersionKey   = "pelican_prompt_version"
	pelicanCtxStartKey     = "pelican_start_time"
	pelicanCtxUserIDKey    = "pelican_user_id"
)

type pelicanModelItem struct {
	ModelName              string                  `json:"model_name"`
	Description            string                  `json:"description,omitempty"`
	Icon                   string                  `json:"icon,omitempty"`
	Tags                   string                  `json:"tags,omitempty"`
	VendorID               int                     `json:"vendor_id,omitempty"`
	VendorName             string                  `json:"vendor_name,omitempty"`
	VendorIcon             string                  `json:"vendor_icon,omitempty"`
	OwnerBy                string                  `json:"owner_by,omitempty"`
	QuotaType              int                     `json:"quota_type"`
	ModelRatio             float64                 `json:"model_ratio"`
	ModelPrice             float64                 `json:"model_price"`
	CompletionRatio        float64                 `json:"completion_ratio"`
	EnableGroups           []string                `json:"enable_groups"`
	SupportedEndpointTypes []constant.EndpointType `json:"supported_endpoint_types"`
}

func GetPelicanResults(c *gin.Context) {
	edition := strings.TrimSpace(c.Query("edition"))
	if edition != "" {
		if _, ok := model.GetPelicanPreset(edition); !ok {
			common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid pelican test edition"))
			return
		}
	}

	userGroup := common.GetContextKeyString(c, constant.ContextKeyUserGroup)
	usableGroup := service.GetUserUsableGroups(userGroup)
	visiblePricing := filterPricingByUsableGroups(model.GetPricing(), usableGroup)

	vendorByID := make(map[int]model.PricingVendor)
	for _, vendor := range model.GetVendors() {
		vendorByID[vendor.ID] = vendor
	}

	models := make([]pelicanModelItem, 0, len(visiblePricing))
	for _, item := range visiblePricing {
		if !model.IsPelicanTextModel(item) {
			continue
		}
		vendor := vendorByID[item.VendorID]
		models = append(models, pelicanModelItem{
			ModelName:              item.ModelName,
			Description:            item.Description,
			Icon:                   item.Icon,
			Tags:                   item.Tags,
			VendorID:               item.VendorID,
			VendorName:             vendor.Name,
			VendorIcon:             vendor.Icon,
			OwnerBy:                item.OwnerBy,
			QuotaType:              item.QuotaType,
			ModelRatio:             item.ModelRatio,
			ModelPrice:             item.ModelPrice,
			CompletionRatio:        item.CompletionRatio,
			EnableGroups:           item.EnableGroup,
			SupportedEndpointTypes: item.SupportedEndpointTypes,
		})
	}
	slices.SortFunc(models, func(a, b pelicanModelItem) int {
		return strings.Compare(strings.ToLower(a.ModelName), strings.ToLower(b.ModelName))
	})

	rows, err := model.ListPelicanResults(edition)
	if err != nil {
		common.ApiError(c, err)
		return
	}

	resultsByEdition := make(map[string][]model.PelicanResult)
	for _, preset := range model.GetPelicanPresets() {
		if edition == "" || preset.Edition == edition {
			resultsByEdition[preset.Edition] = []model.PelicanResult{}
		}
	}
	for _, row := range rows {
		resultsByEdition[row.Edition] = append(resultsByEdition[row.Edition], row)
	}

	groupRatio := ratio_setting.GetGroupRatioCopy()
	for group := range groupRatio {
		if _, ok := usableGroup[group]; !ok {
			delete(groupRatio, group)
			continue
		}
		if userGroup != "" {
			if ratio, ok := ratio_setting.GetGroupGroupRatio(userGroup, group); ok {
				groupRatio[group] = ratio
			}
		}
	}

	common.ApiSuccess(c, gin.H{
		"presets":       model.GetPelicanPresets(),
		"models":        models,
		"results":       resultsByEdition,
		"usable_group":  usableGroup,
		"group_ratio":   groupRatio,
		"auto_groups":   service.GetUserAutoGroup(userGroup),
		"authenticated": c.GetInt("id") > 0,
	})
}

type pelicanRunRequest struct {
	Model    string          `json:"model"`
	Edition  string          `json:"edition"`
	Group    string          `json:"group"`
	Prompt   json.RawMessage `json:"prompt"`
	Messages json.RawMessage `json:"messages"`
}

func PreparePelicanRequest(c *gin.Context) {
	if c.GetBool("use_access_token") {
		abortPelicanError(c, http.StatusForbidden, i18n.T(c, i18n.MsgRelayAccessTokenUnsupported))
		return
	}

	rawBody, err := io.ReadAll(io.LimitReader(c.Request.Body, maxPelicanRequestBytes+1))
	_ = c.Request.Body.Close()
	if err != nil {
		abortPelicanError(c, http.StatusBadRequest, "Failed to read request body")
		return
	}
	if len(rawBody) > maxPelicanRequestBytes {
		abortPelicanError(c, http.StatusRequestEntityTooLarge, "Request body is too large")
		return
	}

	var req pelicanRunRequest
	if err := common.Unmarshal(rawBody, &req); err != nil {
		abortPelicanError(c, http.StatusBadRequest, "Invalid request payload")
		return
	}
	if len(bytes.TrimSpace(req.Prompt)) > 0 || len(bytes.TrimSpace(req.Messages)) > 0 {
		abortPelicanError(c, http.StatusBadRequest, "Custom prompts are not allowed")
		return
	}

	modelName := strings.TrimSpace(req.Model)
	edition := strings.TrimSpace(req.Edition)
	requestedGroup := strings.TrimSpace(req.Group)
	if modelName == "" {
		abortPelicanError(c, http.StatusBadRequest, "Model name cannot be empty")
		return
	}
	preset, ok := model.GetPelicanPreset(edition)
	if !ok {
		abortPelicanError(c, http.StatusBadRequest, "Invalid pelican test edition")
		return
	}

	userId := c.GetInt("id")
	userCache, err := model.GetUserCache(userId)
	if err != nil {
		abortPelicanError(c, http.StatusInternalServerError, err.Error())
		return
	}
	userCache.WriteContext(c)

	userGroup := userCache.Group
	usableGroups := service.GetUserUsableGroups(userGroup)
	usingGroup := userGroup
	if requestedGroup != "" {
		if requestedGroup != userGroup && !service.GroupInUserUsableGroups(userGroup, requestedGroup) {
			abortPelicanError(c, http.StatusForbidden, i18n.T(c, i18n.MsgDistributorGroupAccessDenied))
			return
		}
		if _, ok := usableGroups[requestedGroup]; !ok && requestedGroup != userGroup {
			abortPelicanError(c, http.StatusForbidden, i18n.T(c, i18n.MsgDistributorGroupAccessDenied))
			return
		}
		usingGroup = requestedGroup
	}
	if usingGroup == "" {
		abortPelicanError(c, http.StatusForbidden, i18n.T(c, i18n.MsgDistributorGroupAccessDenied))
		return
	}

	allowedGroups := []string{usingGroup}
	if usingGroup == "auto" {
		allowedGroups = append(allowedGroups, service.GetUserAutoGroup(userGroup)...)
	}
	visiblePricing := filterPricingByUsableGroups(model.GetPricing(), usableGroups)
	modelFound := false
	for _, item := range visiblePricing {
		if item.ModelName != modelName {
			continue
		}
		if !model.IsPelicanTextModel(item) {
			abortPelicanError(c, http.StatusBadRequest, "Only text models can be tested")
			return
		}
		for _, g := range item.EnableGroup {
			if g == "all" || slices.Contains(allowedGroups, g) {
				modelFound = true
				break
			}
		}
		break
	}
	if !modelFound {
		abortPelicanError(c, http.StatusForbidden, "Model is not available in the selected group")
		return
	}

	chatPayload := map[string]any{
		"model": modelName,
		"group": usingGroup,
		"messages": []map[string]string{
			{"role": "user", "content": preset.Prompt},
		},
		"stream": true,
	}
	payloadBytes, err := common.Marshal(chatPayload)
	if err != nil {
		abortPelicanError(c, http.StatusInternalServerError, err.Error())
		return
	}

	common.CleanupBodyStorage(c)
	storage, err := common.CreateBodyStorageFromReader(bytes.NewReader(payloadBytes), int64(len(payloadBytes)), 1<<20)
	if err != nil {
		abortPelicanError(c, http.StatusInternalServerError, err.Error())
		return
	}
	c.Set(common.KeyBodyStorage, storage)
	c.Request.Body = io.NopCloser(bytes.NewReader(payloadBytes))
	c.Request.ContentLength = int64(len(payloadBytes))
	c.Request.Header.Set("Content-Type", "application/json")

	common.SetContextKey(c, constant.ContextKeyUsingGroup, usingGroup)
	tempToken := &model.Token{
		UserId: userId,
		Name:   fmt.Sprintf("pelican-%s", usingGroup),
		Group:  usingGroup,
	}
	_ = middleware.SetupContextForToken(c, tempToken)

	c.Set(pelicanCtxModelKey, modelName)
	c.Set(pelicanCtxEditionKey, preset.Edition)
	c.Set(pelicanCtxVersionKey, preset.PromptVersion)
	c.Set(pelicanCtxStartKey, time.Now())
	c.Set(pelicanCtxUserIDKey, userId)
	c.Next()
}

func RunPelicanTest(c *gin.Context) {
	modelName := c.GetString(pelicanCtxModelKey)
	edition := c.GetString(pelicanCtxEditionKey)
	promptVersion := c.GetString(pelicanCtxVersionKey)
	userId := c.GetInt(pelicanCtxUserIDKey)
	startTimeValue, _ := c.Get(pelicanCtxStartKey)
	startTime, _ := startTimeValue.(time.Time)
	if startTime.IsZero() {
		startTime = time.Now()
	}

	origWriter := c.Writer
	capture := &pelicanResponseCapture{ResponseWriter: origWriter}
	c.Writer = capture

	Relay(c, types.RelayFormatOpenAI)

	c.Writer = origWriter
	capture.flushRemainder()

	event := pelicanResultEvent{Saved: false}
	if capture.Status() < 200 || capture.Status() >= 300 {
		event.Reason = "upstream_error"
	} else if c.Request.Context().Err() != nil {
		event.Reason = "request_canceled"
	} else if capture.hasError {
		event.Reason = "stream_error"
	} else if capture.truncated {
		event.Reason = "response_too_large"
	} else if capture.badFinishReason {
		event.Reason = "incomplete_output"
	} else {
		assistantText, ok := capture.assistantText()
		if !ok {
			event.Reason = "empty_output"
		} else if html, valid := model.ExtractPelicanHTML(assistantText); !valid {
			event.Reason = "invalid_html"
		} else {
			saved, err := model.UpsertPelicanResult(&model.PelicanResult{
				ModelName:      modelName,
				Edition:        edition,
				HtmlContent:    model.LongText(html),
				PromptVersion:  promptVersion,
				TestedByUserId: userId,
				DurationMs:     max(time.Since(startTime).Milliseconds(), int64(0)),
				UpdatedTime:    time.Now().Unix(),
			})
			if err != nil {
				event.Reason = "save_failed"
			} else {
				event.Saved = true
				event.Result = saved
			}
		}
	}

	if capture.isSSE() && c.Request.Context().Err() == nil {
		if encoded, err := common.Marshal(event); err == nil {
			_, _ = io.WriteString(origWriter, "event: pelican_result\ndata: "+string(encoded)+"\n\n")
			origWriter.Flush()
		}
	}
}

type pelicanResultEvent struct {
	Saved  bool                 `json:"saved"`
	Reason string               `json:"reason,omitempty"`
	Result *model.PelicanResult `json:"result,omitempty"`
}

func abortPelicanError(c *gin.Context, status int, message string) {
	c.AbortWithStatusJSON(status, gin.H{
		"success": false,
		"message": message,
		"error": gin.H{
			"message": message,
			"type":    "pelican_request_error",
		},
	})
}

type pelicanResponseCapture struct {
	gin.ResponseWriter
	lineBuf         []byte
	rawJSON         []byte
	content         strings.Builder
	sawDone         bool
	sawStopFinish   bool
	badFinishReason bool
	hasError        bool
	truncated       bool
}

func (w *pelicanResponseCapture) Unwrap() http.ResponseWriter { return w.ResponseWriter }

func (w *pelicanResponseCapture) isSSE() bool {
	return strings.HasPrefix(strings.ToLower(w.Header().Get("Content-Type")), "text/event-stream")
}

func (w *pelicanResponseCapture) Write(p []byte) (int, error) {
	n, err := w.ResponseWriter.Write(p)
	if n > 0 {
		w.capture(p[:n])
	}
	return n, err
}

func (w *pelicanResponseCapture) WriteString(s string) (int, error) {
	n, err := w.ResponseWriter.WriteString(s)
	if n > 0 {
		w.capture(common.StringToByteSlice(s[:n]))
	}
	return n, err
}

func (w *pelicanResponseCapture) capture(data []byte) {
	if w.truncated {
		return
	}
	if w.isSSE() {
		w.lineBuf = append(w.lineBuf, data...)
		for {
			idx := bytes.IndexByte(w.lineBuf, '\n')
			if idx < 0 {
				break
			}
			line := w.lineBuf[:idx]
			w.lineBuf = w.lineBuf[idx+1:]
			w.processSSELine(line)
			if w.truncated {
				return
			}
		}
		if len(w.lineBuf) > maxPelicanSSELineBytes {
			w.truncated = true
		}
		return
	}
	if len(w.rawJSON)+len(data) > maxPelicanRawBytes {
		w.truncated = true
		return
	}
	w.rawJSON = append(w.rawJSON, data...)
}

func (w *pelicanResponseCapture) flushRemainder() {
	if w.isSSE() && len(w.lineBuf) > 0 {
		w.processSSELine(w.lineBuf)
		w.lineBuf = nil
	}
}

type pelicanStreamChunk struct {
	Error   json.RawMessage `json:"error"`
	Choices []struct {
		FinishReason *string `json:"finish_reason"`
		Delta        struct {
			Content string `json:"content"`
		} `json:"delta"`
		Message struct {
			Content string `json:"content"`
		} `json:"message"`
	} `json:"choices"`
}

func (w *pelicanResponseCapture) processSSELine(line []byte) {
	trimmed := strings.TrimSpace(string(line))
	if trimmed == "" || strings.HasPrefix(trimmed, ":") {
		return
	}
	data, ok := strings.CutPrefix(trimmed, "data:")
	if !ok {
		return
	}
	data = strings.TrimSpace(data)
	if data == "" {
		return
	}
	if data == "[DONE]" {
		w.sawDone = true
		return
	}

	var chunk pelicanStreamChunk
	if err := common.UnmarshalJsonStr(data, &chunk); err != nil {
		return
	}
	if len(bytes.TrimSpace(chunk.Error)) > 0 && string(bytes.TrimSpace(chunk.Error)) != "null" {
		w.hasError = true
		return
	}
	for _, choice := range chunk.Choices {
		if choice.Delta.Content != "" {
			if w.content.Len()+len(choice.Delta.Content) > maxPelicanContentBytes {
				w.truncated = true
				return
			}
			w.content.WriteString(choice.Delta.Content)
		}
		if choice.FinishReason != nil {
			switch *choice.FinishReason {
			case "stop":
				w.sawStopFinish = true
			case "length", "content_filter":
				w.badFinishReason = true
			}
		}
	}
}

func (w *pelicanResponseCapture) assistantText() (string, bool) {
	if w.isSSE() {
		text := w.content.String()
		return text, strings.TrimSpace(text) != ""
	}
	var payload pelicanStreamChunk
	if err := common.Unmarshal(w.rawJSON, &payload); err != nil {
		return "", false
	}
	if len(bytes.TrimSpace(payload.Error)) > 0 && string(bytes.TrimSpace(payload.Error)) != "null" {
		return "", false
	}
	var builder strings.Builder
	for _, choice := range payload.Choices {
		if choice.FinishReason != nil && (*choice.FinishReason == "length" || *choice.FinishReason == "content_filter") {
			w.badFinishReason = true
			return "", false
		}
		if choice.Message.Content != "" {
			builder.WriteString(choice.Message.Content)
		}
	}
	text := builder.String()
	return text, strings.TrimSpace(text) != ""
}
