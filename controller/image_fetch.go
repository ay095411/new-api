package controller

import (
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

// canvasImageFetchLimit 单张图片的转发上限：这个出口只用来回源生成结果，
// 加上限是为了不让它变成通用的下载代理。
const canvasImageFetchLimit = 32 << 20

// ImageFetch 把上游返回的图片地址转成同源字节流。
//
// 画布跑在浏览器里，供应商给的图片地址通常不带 CORS 头，直接 fetch 取不到字节，
// 结果就只能留一个外链：预览能看（<img> 不受跨域限制），保存与下载必然失败。
// 这里由服务端回源，让画布拿到真正的图片内容。
// SSRF 校验、Worker 转发都在 service.DoDownloadRequest 内完成。
func ImageFetch(c *gin.Context) {
	raw := strings.TrimSpace(c.Query("url"))
	if raw == "" {
		imageFetchError(c, http.StatusBadRequest, "url is required")
		return
	}
	parsed, err := url.Parse(raw)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		imageFetchError(c, http.StatusBadRequest, "url must be an absolute http(s) address")
		return
	}

	response, err := service.DoDownloadRequest(raw, "canvas image fetch")
	if err != nil {
		logger.LogError(c.Request.Context(), common.LogText("canvas image fetch failed: %s", common.MaskSensitiveInfo(err.Error())))
		imageFetchError(c, http.StatusBadGateway, "failed to download the image")
		return
	}
	defer response.Body.Close()

	if response.StatusCode != http.StatusOK {
		imageFetchError(c, http.StatusBadGateway, fmt.Sprintf("upstream returned %d", response.StatusCode))
		return
	}
	contentType := strings.TrimSpace(response.Header.Get("Content-Type"))
	if !strings.HasPrefix(strings.ToLower(contentType), "image/") {
		imageFetchError(c, http.StatusUnsupportedMediaType, "upstream did not return an image")
		return
	}

	body, err := io.ReadAll(io.LimitReader(response.Body, canvasImageFetchLimit+1))
	if err != nil {
		logger.LogError(c.Request.Context(), common.LogText("canvas image fetch read failed: %s", common.MaskSensitiveInfo(err.Error())))
		imageFetchError(c, http.StatusBadGateway, "failed to read the image")
		return
	}
	if len(body) > canvasImageFetchLimit {
		imageFetchError(c, http.StatusRequestEntityTooLarge, "image exceeds the size limit")
		return
	}

	c.Header("Cache-Control", "public, max-age=86400")
	c.Data(http.StatusOK, contentType, body)
}

func imageFetchError(c *gin.Context, status int, message string) {
	c.Header("Cache-Control", "private, no-store")
	c.JSON(status, gin.H{
		"error": gin.H{
			"message": message,
			"type":    "invalid_request_error",
			"code":    "image_fetch_failed",
		},
	})
}
