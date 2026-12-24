package controller

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/jpeg"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/pkg/cachex"

	"github.com/MoeForge/moego/ojson"
	"github.com/gin-gonic/gin"
	"github.com/samber/hot"
	"golang.org/x/image/draw"
)

const (
	imageLogTTL             = 24 * time.Hour
	maxImageLogBody         = 24 << 20
	maxImageLogPreviewBytes = 512 << 10
	maxImageLogPreviews     = 8
)

// Limit simultaneous full-resolution decodes across all requests.
var imageLogDecoders = make(chan struct{}, 2)

// Prompts and results stay out of the usage list, exports and token log API.
// Only the dashboard session of the owner or an administrator can read them.
var imageLogs = sync.OnceValue(func() *cachex.HybridCache[string] {
	return cachex.NewHybridCache(cachex.HybridCacheConfig[string]{
		Namespace:    "new-api:image-log:v1",
		Redis:        common.RDB,
		RedisEnabled: func() bool { return common.RedisEnabled },
		RedisCodec:   cachex.StringCodec{},
		Memory: func() *hot.HotCache[string, string] {
			return hot.NewHotCache[string, string](hot.LRU, 128).WithTTL(imageLogTTL).WithJanitor().Build()
		},
	})
})

func GetImageLog(c *gin.Context) {
	owner, err := strconv.Atoi(c.Query("user_id"))
	requestID := c.Param("request_id")
	allowed := c.GetInt("id") == owner || c.GetInt("role") >= common.RoleAdminUser
	if !allowed || !constant.ImageLogEnabled || !common.LogConsumeEnabled ||
		err != nil || owner <= 0 || requestID == "" || len(requestID) > 64 {
		common.ApiSuccess(c, nil)
		return
	}
	record, found, err := imageLogs().Get(strconv.Itoa(owner) + ":" + requestID)
	if err != nil {
		common.ApiErrorT(c, "Failed to load image details")
		return
	}
	if !found {
		common.ApiSuccess(c, nil)
		return
	}
	common.ApiSuccess(c, json.RawMessage(record))
}

// Observe the response sent to the client, including adaptor conversions and
// reply filtering. Never block a write on decoding or change its result.
type imageLogCapture struct {
	gin.ResponseWriter
	body      []byte
	truncated bool
}

func (w *imageLogCapture) Unwrap() http.ResponseWriter { return w.ResponseWriter }

func (w *imageLogCapture) Write(p []byte) (int, error) {
	n, err := w.ResponseWriter.Write(p)
	w.capture(p[:n])
	return n, err
}

func (w *imageLogCapture) WriteString(s string) (int, error) {
	n, err := w.ResponseWriter.WriteString(s)
	w.capture(common.StringToByteSlice(s[:n]))
	return n, err
}

func (w *imageLogCapture) capture(data []byte) {
	if w.truncated {
		return
	}
	if len(data) > maxImageLogBody-len(w.body) {
		w.truncated = true
		return
	}
	w.body = append(w.body, data...)
}

type imageLogResult struct {
	Position      int    `json:"position"`
	Format        string `json:"format"`
	Preview       string `json:"preview,omitempty"`
	RevisedPrompt string `json:"revised_prompt,omitempty"`
}

type imageLogDetails struct {
	Request      map[string]any   `json:"request"`
	Response     map[string]any   `json:"response"`
	Images       []imageLogResult `json:"images"`
	Truncated    bool             `json:"truncated,omitempty"`
	previewBytes int
}

// Only scalar generation parameters are eligible. Never copy arbitrary
// provider fields, uploaded media, masks, headers or file names.
var imageLogFields = []string{
	"model", "prompt", "negative_prompt", "n", "size", "quality", "style", "response_format",
	"background", "moderation", "output_format", "output_compression", "partial_images",
	"stream", "input_fidelity", "watermark", "seed", "aspect_ratio", "resolution",
}

func imageLogText(value string, limit int) string {
	if strings.Contains(strings.ToLower(value[:min(len(value), limit)]), "data:image/") {
		return "…"
	}
	if len(value) > limit {
		value = strings.ToValidUTF8(value[:limit], "") + "…"
	}
	return common.MaskSensitiveInfo(value)
}

func (w *imageLogCapture) save(c *gin.Context, owner int, requestID string) {
	if w.Status() < 200 || w.Status() >= 300 {
		return
	}
	log := imageLogDetails{
		Request:   make(map[string]any),
		Response:  map[string]any{"status": w.Status()},
		Images:    []imageLogResult{},
		Truncated: w.truncated,
	}
	stored, _ := c.Get(common.KeyBodyStorage)
	if c.Request.MultipartForm != nil {
		for _, key := range imageLogFields {
			if c.Request.PostForm.Has(key) {
				log.Request[key] = imageLogText(c.Request.PostForm.Get(key), 8192)
			}
		}
	} else if storage, ok := stored.(common.BodyStorage); ok {
		values, err := common.ReadBodyJSONFields(storage, imageLogFields...)
		if err == nil {
			for i, v := range values {
				key := imageLogFields[i]
				switch v.Type {
				case ojson.String:
					log.Request[key] = imageLogText(v.String(), 8192)
				case ojson.Number, ojson.True, ojson.False:
					log.Request[key] = v.Value()
				}
			}
		}
	}

	if strings.HasPrefix(w.Header().Get("Content-Type"), "text/event-stream") {
		for line := range bytes.Lines(w.body) {
			raw, ok := bytes.CutPrefix(line, []byte("data:"))
			if !ok {
				continue
			}
			eventType := ojson.GetBytesNoCopy(raw, "type").String()
			if eventType != "image_generation.completed" && eventType != "image_edit.completed" {
				continue
			}
			log.addResponseFields(raw)
			log.addImage(ojson.ParseBytes(bytes.TrimSpace(raw)))
			if log.Truncated {
				break
			}
		}
	} else if !w.truncated {
		log.addResponseFields(w.body)
		data := ojson.GetBytesNoCopy(w.body, "data")
		if data.IsObject() {
			log.addImage(data)
		} else if data.IsArray() {
			data.ForEach(func(_, item ojson.Result) bool {
				log.addImage(item)
				return !log.Truncated
			})
		}
	}
	w.body = nil
	record, err := common.Marshal(log)
	if err == nil {
		err = imageLogs().SetWithTTL(strconv.Itoa(owner)+":"+requestID, string(record), imageLogTTL)
	}
	if err != nil {
		logger.LogWarn(c, common.LogText("Failed to cache image log details"))
	}
}

func (log *imageLogDetails) addResponseFields(body []byte) {
	keys := []string{"created", "created_at", "size", "quality", "output_format", "background",
		"usage.input_tokens", "usage.output_tokens", "usage.total_tokens"}
	for i, value := range ojson.GetManyBytesNoCopy(nil, body, keys...) {
		if value.Type == ojson.Number || value.Type == ojson.String {
			log.Response[keys[i]] = imageLogText(value.String(), 128)
		}
	}
}

func (log *imageLogDetails) addImage(item ojson.Result) {
	if len(log.Images) >= maxImageLogPreviews {
		log.Truncated = true
		return
	}
	result := imageLogResult{Position: len(log.Images) + 1}
	if prompt := item.Get("revised_prompt"); prompt.Type == ojson.String {
		result.RevisedPrompt = imageLogText(prompt.String(), 4096)
	}
	rawURL, b64 := item.Get("url"), item.Get("b64_json")
	switch {
	case b64.Type == ojson.String && b64.String() != "":
		result.Format = "b64_json"
		result.Preview = imageLogThumbnail(b64.String())
	case rawURL.Type == ojson.String && rawURL.String() != "":
		result.Format = "url"
		value := rawURL.String()
		if strings.HasPrefix(value, "data:image/") {
			result.Preview = imageLogThumbnail(value)
		} else if isImageLogURL(value) {
			result.Preview = value
		}
	default:
		return
	}
	log.previewBytes += len(result.Preview)
	if log.previewBytes > maxImageLogPreviewBytes {
		result.Preview = ""
		log.Truncated = true
	}
	log.Images = append(log.Images, result)
}

// Short-lived CDN signatures are part of the image result. Do not retain
// account credentials, userinfo, or links to local addresses.
func isImageLogURL(value string) bool {
	if len(value) > 4096 {
		return false
	}
	u, err := url.Parse(value)
	if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil {
		return false
	}
	host := strings.TrimSuffix(strings.ToLower(u.Hostname()), ".")
	if host == "localhost" || strings.HasSuffix(host, ".localhost") {
		return false
	}
	if ip := net.ParseIP(host); ip != nil && (!ip.IsGlobalUnicast() || ip.IsPrivate()) {
		return false
	}
	query, err := url.ParseQuery(u.RawQuery)
	if err != nil {
		return false
	}
	for key := range query {
		switch strings.ToLower(key) {
		case "key", "api_key", "api-key", "apikey", "x-api-key", "access_token", "refresh_token", "id_token", "authorization", "auth", "client_secret", "password":
			return false
		}
	}
	return true
}

// Bound decoded pixel memory even for highly compressed inputs. Store only
// the resized JPEG without the upstream file's metadata or original base64.
func imageLogThumbnail(encoded string) string {
	select {
	case imageLogDecoders <- struct{}{}:
		defer func() { <-imageLogDecoders }()
	default:
		return ""
	}
	if strings.HasPrefix(encoded, "data:") {
		_, encoded, _ = strings.Cut(encoded, ",")
	}
	data, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return ""
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > (16<<20)/cfg.Height {
		return ""
	}
	switch format {
	case "jpeg", "png", "webp", "gif":
	default:
		return ""
	}
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return ""
	}
	longEdge := max(cfg.Width, cfg.Height, 512)
	dst := image.NewRGBA(image.Rect(0, 0, max(1, cfg.Width*512/longEdge), max(1, cfg.Height*512/longEdge)))
	draw.Draw(dst, dst.Bounds(), image.White, image.Point{}, draw.Src)
	draw.ApproxBiLinear.Scale(dst, dst.Bounds(), src, src.Bounds(), draw.Over, nil)
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, dst, &jpeg.Options{Quality: 80}); err != nil {
		return ""
	}
	return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(buf.Bytes())
}
