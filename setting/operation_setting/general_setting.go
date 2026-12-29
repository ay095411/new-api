package operation_setting

import "github.com/QuantumNous/new-api/setting/config"

// 额度展示类型
const (
	QuotaDisplayTypeUSD    = "USD"
	QuotaDisplayTypeCNY    = "CNY"
	QuotaDisplayTypeTokens = "TOKENS"
	QuotaDisplayTypeCustom = "CUSTOM"
)

type GeneralSetting struct {
	DocsLink string `json:"docs_link"`
	// 无限画布站点源地址，例如 https://canvas.example.com；留空表示未接入画布
	CanvasLink          string `json:"canvas_link"`
	PingIntervalEnabled bool   `json:"ping_interval_enabled"`
	PingIntervalSeconds int    `json:"ping_interval_seconds"`
	// 当前站点额度展示类型：USD / CNY / TOKENS
	QuotaDisplayType string `json:"quota_display_type"`
	// 自定义货币符号，用于 CUSTOM 展示类型
	CustomCurrencySymbol string `json:"custom_currency_symbol"`
	// 自定义货币与美元汇率（1 USD = X Custom）
	CustomCurrencyExchangeRate float64 `json:"custom_currency_exchange_rate"`
	// 顶部常驻通知栏：是否显示、文案、配图、联系客服二维码及按钮/弹窗文案
	TopNoticeEnabled           bool   `json:"top_notice_enabled"`
	TopNoticeText              string `json:"top_notice_text"`
	TopNoticeImage             string `json:"top_notice_image"`
	TopNoticeQrcode            string `json:"top_notice_qrcode"`
	TopNoticeContactText       string `json:"top_notice_contact_text"`
	TopNoticeDialogTitle       string `json:"top_notice_dialog_title"`
	TopNoticeDialogDescription string `json:"top_notice_dialog_description"`

	StarlightEnabled  bool    `json:"starlight_enabled"`
	StarlightPostCNY  float64 `json:"starlight_post_cny"`
	StarlightLikesCNY float64 `json:"starlight_likes_cny"`
}

// 默认配置
var generalSetting = GeneralSetting{
	DocsLink:                   "https://docs.newapi.pro",
	CanvasLink:                 "",
	PingIntervalEnabled:        false,
	PingIntervalSeconds:        60,
	QuotaDisplayType:           QuotaDisplayTypeUSD,
	CustomCurrencySymbol:       "¤",
	CustomCurrencyExchangeRate: 1.0,
	TopNoticeEnabled:           true,
	TopNoticeText:              "量大可谈",
	TopNoticeImage:             "",
	TopNoticeQrcode:            "",
	TopNoticeContactText:       "",
	TopNoticeDialogTitle:       "",
	TopNoticeDialogDescription: "",
	StarlightEnabled:           true,
	StarlightPostCNY:           2,
	StarlightLikesCNY:          1,
}

func init() {
	// 注册到全局配置管理器
	config.GlobalConfig.Register("general_setting", &generalSetting)
}

func GetGeneralSetting() *GeneralSetting {
	return &generalSetting
}

// IsCurrencyDisplay 是否以货币形式展示（美元或人民币）
func IsCurrencyDisplay() bool {
	return generalSetting.QuotaDisplayType != QuotaDisplayTypeTokens
}

// IsCNYDisplay 是否以人民币展示
func IsCNYDisplay() bool {
	return generalSetting.QuotaDisplayType == QuotaDisplayTypeCNY
}

// GetQuotaDisplayType 返回额度展示类型
func GetQuotaDisplayType() string {
	return generalSetting.QuotaDisplayType
}

// GetCurrencySymbol 返回当前展示类型对应符号
func GetCurrencySymbol() string {
	switch generalSetting.QuotaDisplayType {
	case QuotaDisplayTypeUSD:
		return "$"
	case QuotaDisplayTypeCNY:
		return "¥"
	case QuotaDisplayTypeCustom:
		if generalSetting.CustomCurrencySymbol != "" {
			return generalSetting.CustomCurrencySymbol
		}
		return "¤"
	default:
		return ""
	}
}

// GetUsdToCurrencyRate 返回 1 USD = X <currency> 的 X（TOKENS 不适用）
func GetUsdToCurrencyRate(usdToCny float64) float64 {
	switch generalSetting.QuotaDisplayType {
	case QuotaDisplayTypeUSD:
		return 1
	case QuotaDisplayTypeCNY:
		return usdToCny
	case QuotaDisplayTypeCustom:
		if generalSetting.CustomCurrencyExchangeRate > 0 {
			return generalSetting.CustomCurrencyExchangeRate
		}
		return 1
	default:
		return 1
	}
}
