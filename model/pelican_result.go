package model

import (
	"errors"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/constant"
	"gorm.io/gorm"
)

const (
	PelicanEditionClassic = "classic"
	PelicanEditionRacing  = "racing"

	PelicanPromptVersionClassic = "classic-v1"
	PelicanPromptVersionRacing  = "racing-v1"

	MaxPelicanHTMLBytes = 512 * 1024

	pelicanClassicPrompt = "创建一个HTML，内容是SVG绘制一个鹈鹕骑自行车的2D动画，你不需要任何测试"
	pelicanRacingPrompt  = "创建一个HTML，内容是SVG绘制一个鹈鹕高速骑自行车的2D动画，在经典骑行基础上增加速度线、动态背景视差、前倾骑行姿态和更快的车轮踏频，你不需要任何测试"
)

type PelicanPreset struct {
	Edition       string `json:"edition"`
	Prompt        string `json:"prompt"`
	PromptVersion string `json:"prompt_version"`
}

var pelicanPresets = []PelicanPreset{
	{
		Edition:       PelicanEditionClassic,
		Prompt:        pelicanClassicPrompt,
		PromptVersion: PelicanPromptVersionClassic,
	},
	{
		Edition:       PelicanEditionRacing,
		Prompt:        pelicanRacingPrompt,
		PromptVersion: PelicanPromptVersionRacing,
	},
}

func GetPelicanPresets() []PelicanPreset {
	out := make([]PelicanPreset, len(pelicanPresets))
	copy(out, pelicanPresets)
	return out
}

func GetPelicanPreset(edition string) (PelicanPreset, bool) {
	for _, preset := range pelicanPresets {
		if preset.Edition == edition {
			return preset, true
		}
	}
	return PelicanPreset{}, false
}

// PelicanResult stores the latest shared HTML/SVG test output per model and edition.
type PelicanResult struct {
	Id             int64    `json:"id"`
	ModelName      string   `json:"model_name" gorm:"size:191;not null;uniqueIndex:uk_pelican_model_edition,priority:1"`
	Edition        string   `json:"edition" gorm:"size:32;not null;uniqueIndex:uk_pelican_model_edition,priority:2"`
	HtmlContent    LongText `json:"html_content" gorm:"not null"`
	PromptVersion  string   `json:"prompt_version" gorm:"size:32;not null"`
	TestedByUserId int      `json:"-" gorm:"not null"`
	DurationMs     int64    `json:"duration_ms" gorm:"not null"`
	UpdatedTime    int64    `json:"updated_time" gorm:"not null"`
}

func ListPelicanResults(edition string) ([]PelicanResult, error) {
	var results []PelicanResult
	query := DB.Model(&PelicanResult{})
	if edition != "" {
		query = query.Where("edition = ?", edition)
	}
	err := query.Order("model_name asc, edition asc").Find(&results).Error
	return results, err
}

// UpsertPelicanResult replaces the stored result for (model_name, edition)
// inside a transaction using cross-dialect row locking.
func UpsertPelicanResult(result *PelicanResult) (*PelicanResult, error) {
	if result == nil {
		return nil, errors.New("pelican result is nil")
	}
	if result.UpdatedTime == 0 {
		result.UpdatedTime = time.Now().Unix()
	}

	var saved PelicanResult
	err := DB.Transaction(func(tx *gorm.DB) error {
		return upsertPelicanResultTx(tx, result, &saved)
	})
	if err != nil && errors.Is(err, gorm.ErrDuplicatedKey) {
		// Concurrent insert race on SQLite/MySQL/PostgreSQL: retry as locked update.
		err = DB.Transaction(func(tx *gorm.DB) error {
			return upsertPelicanResultTx(tx, result, &saved)
		})
	}
	if err != nil {
		return nil, err
	}
	return &saved, nil
}

func upsertPelicanResultTx(tx *gorm.DB, input *PelicanResult, out *PelicanResult) error {
	var existing PelicanResult
	err := lockForUpdate(tx).
		Where("model_name = ? AND edition = ?", input.ModelName, input.Edition).
		First(&existing).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		created := *input
		created.Id = 0
		if err := tx.Create(&created).Error; err != nil {
			return err
		}
		*out = created
		return nil
	}
	if err != nil {
		return err
	}
	updates := map[string]any{
		"html_content":      input.HtmlContent,
		"prompt_version":    input.PromptVersion,
		"tested_by_user_id": input.TestedByUserId,
		"duration_ms":       input.DurationMs,
		"updated_time":      input.UpdatedTime,
	}
	if err := tx.Model(&PelicanResult{}).Where("id = ?", existing.Id).Updates(updates).Error; err != nil {
		return err
	}
	existing.HtmlContent = input.HtmlContent
	existing.PromptVersion = input.PromptVersion
	existing.TestedByUserId = input.TestedByUserId
	existing.DurationMs = input.DurationMs
	existing.UpdatedTime = input.UpdatedTime
	*out = existing
	return nil
}

var (
	pelicanChatEndpoints = []constant.EndpointType{
		constant.EndpointTypeOpenAI,
		constant.EndpointTypeOpenAIResponse,
		constant.EndpointTypeAnthropic,
		constant.EndpointTypeGemini,
	}
	pelicanNanoBananaPattern = regexp.MustCompile(`(?i)nano[-_ ]?banana|nanobanana`)
	pelicanImageNamePattern  = regexp.MustCompile(`(?i)^(gpt-image|dall-e|imagen|flux|midjourney|mj-|recraft|ideogram|sdxl|stable-diffusion)`)
	pelicanAudioTagPattern   = regexp.MustCompile(`(?i)\b(tts|whisper|speech|audio|suno|music|voice)\b`)
	pelicanVideoTagPattern   = regexp.MustCompile(`(?i)\b(video|sora|kling|veo|vidu|hailuo|jimeng|seedance|wan2|wan-)\b`)
	pelicanImageTagPattern   = regexp.MustCompile(`(?i)\b(dall-e|flux|midjourney|imagen|recraft|ideogram|sdxl|stable-diffusion|nano-banana|nano_banana|nanobanana)\b`)
	pelicanEmbedTagPattern   = regexp.MustCompile(`(?i)\b(embed|embedding|bge-|rerank)\b`)
	pelicanFencePattern      = regexp.MustCompile("(?is)```(?:html|htm|svg|xml)?\\s*\\r?\\n?(.*?)```")
	pelicanDocTypePattern    = regexp.MustCompile(`(?i)<!doctype\s+html`)
	pelicanHTMLStartPattern  = regexp.MustCompile(`(?i)<html\b`)
	pelicanHTMLEndPattern    = regexp.MustCompile(`(?i)</html>`)
	pelicanSVGStartPattern   = regexp.MustCompile(`(?i)<svg\b`)
	pelicanSVGEndPattern     = regexp.MustCompile(`(?i)</svg>`)
)

// IsPelicanTextModel matches the Model Square text-modality classification so
// only chat/text models appear and can be tested in Pelican Test.
func IsPelicanTextModel(item Pricing) bool {
	endpoints := item.SupportedEndpointTypes
	schema := item.BillingUsageSchema
	modelNameLower := strings.ToLower(item.ModelName)
	nameAndTags := strings.ToLower(item.ModelName + " " + item.Tags)

	if slices.Contains(endpoints, constant.EndpointTypeOpenAIVideo) {
		return false
	}
	if schema != nil {
		if _, ok := schema["seconds"]; ok {
			return false
		}
		if _, ok := schema["duration"]; ok {
			return false
		}
		if _, ok := schema["image_count"]; ok {
			return false
		}
	}

	hasChatEndpoint := slices.ContainsFunc(endpoints, func(ep constant.EndpointType) bool {
		return slices.Contains(pelicanChatEndpoints, ep)
	})

	if (slices.Contains(endpoints, constant.EndpointTypeImageGeneration) && !hasChatEndpoint) ||
		pelicanNanoBananaPattern.MatchString(modelNameLower) ||
		pelicanImageNamePattern.MatchString(modelNameLower) {
		return false
	}

	if (slices.Contains(endpoints, constant.EndpointTypeEmbeddings) ||
		slices.Contains(endpoints, constant.EndpointTypeJinaRerank)) && !hasChatEndpoint {
		return false
	}

	if !hasChatEndpoint {
		if pelicanAudioTagPattern.MatchString(nameAndTags) ||
			pelicanVideoTagPattern.MatchString(nameAndTags) ||
			pelicanImageTagPattern.MatchString(nameAndTags) ||
			pelicanEmbedTagPattern.MatchString(nameAndTags) {
			return false
		}
	}

	return true
}

// ExtractPelicanHTML pulls a complete HTML document (or wraps a complete SVG)
// from a model's response text. Returns ok=false for truncated or non-HTML output.
func ExtractPelicanHTML(raw string) (string, bool) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "", false
	}

	best := ""
	for _, match := range pelicanFencePattern.FindAllStringSubmatch(trimmed, -1) {
		if len(match) < 2 {
			continue
		}
		if candidate, ok := extractCompleteHTMLOrSVG(match[1]); ok && len(candidate) > len(best) {
			best = candidate
		}
	}
	if best != "" {
		return best, len(best) <= MaxPelicanHTMLBytes
	}

	candidate, ok := extractCompleteHTMLOrSVG(trimmed)
	if !ok || len(candidate) > MaxPelicanHTMLBytes {
		return "", false
	}
	return candidate, true
}

func extractCompleteHTMLOrSVG(text string) (string, bool) {
	trimmed := strings.TrimSpace(text)
	if trimmed == "" {
		return "", false
	}

	start := -1
	if loc := pelicanDocTypePattern.FindStringIndex(trimmed); loc != nil {
		start = loc[0]
	} else if loc := pelicanHTMLStartPattern.FindStringIndex(trimmed); loc != nil {
		start = loc[0]
	}
	if start >= 0 {
		if endLocs := pelicanHTMLEndPattern.FindAllStringIndex(trimmed[start:], -1); len(endLocs) > 0 {
			end := start + endLocs[len(endLocs)-1][1]
			html := strings.TrimSpace(trimmed[start:end])
			return html, html != ""
		}
		return "", false
	}

	if svgStart := pelicanSVGStartPattern.FindStringIndex(trimmed); svgStart != nil {
		if svgEnds := pelicanSVGEndPattern.FindAllStringIndex(trimmed[svgStart[0]:], -1); len(svgEnds) > 0 {
			end := svgStart[0] + svgEnds[len(svgEnds)-1][1]
			svg := strings.TrimSpace(trimmed[svgStart[0]:end])
			if svg == "" {
				return "", false
			}
			wrapped := "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><style>html,body{margin:0;width:100%;height:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#ffffff;}svg{max-width:100%;max-height:100%;}</style></head><body>" + svg + "</body></html>"
			return wrapped, true
		}
	}

	return "", false
}
