package controller

import (
	"bytes"
	"context"
	"crypto/md5"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"io"
	"maps"
	"net"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/operation_setting"
)

// XunhuPay v1.1: https://www.xunhupay.com/doc/api/pay.html
const xunhuGateway = "https://api.xunhupay.com/payment/"

var xunhuHTTPClient = &http.Client{
	Timeout:       10 * time.Second,
	CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
}

type xunhuClient struct {
	appID, secret string
	feePercent    float64
	enabled       bool
}

func currentXunhu() xunhuClient {
	common.OptionMapRWMutex.RLock()
	defer common.OptionMapRWMutex.RUnlock()
	cfg := operation_setting.GetPaymentSetting()
	id, secret := strings.TrimSpace(cfg.XunhuAppID), strings.TrimSpace(cfg.XunhuAppSecret)
	return xunhuClient{
		appID:      id,
		secret:     secret,
		feePercent: cfg.XunhuFeePercent,
		enabled:    cfg.XunhuEnabled && operation_setting.IsPaymentComplianceConfirmed() && id != "" && secret != "",
	}
}

func (x xunhuClient) sign(fields map[string]string) string {
	// The gateway signs the raw values before URL encoding, including "0".
	parts := make([]string, 0, len(fields))
	for _, key := range slices.Sorted(maps.Keys(fields)) {
		if key != "hash" && fields[key] != "" {
			parts = append(parts, key+"="+fields[key])
		}
	}
	sum := md5.Sum([]byte(strings.Join(parts, "&") + x.secret))
	return hex.EncodeToString(sum[:])
}

func (x xunhuClient) verified(fields map[string]string) bool {
	return x.enabled && subtle.ConstantTimeCompare([]byte(fields["hash"]), []byte(x.sign(fields))) == 1
}

func (x xunhuClient) post(ctx context.Context, endpoint string, fields map[string]string) (map[string]common.RawMessage, error) {
	fields["appid"] = x.appID
	fields["time"] = strconv.FormatInt(common.GetTimestamp(), 10)
	fields["nonce_str"] = common.GetUUID()
	fields["hash"] = x.sign(fields)
	var body []byte
	contentType := "application/json"
	if endpoint == "query.html" {
		// The official SDK submits order lookups as a form.
		form := url.Values{}
		for k, v := range fields {
			form.Set(k, v)
		}
		body = []byte(form.Encode())
		contentType = "application/x-www-form-urlencoded"
	} else {
		encoded, err := common.Marshal(fields)
		if err != nil {
			return nil, err
		}
		body = encoded
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, xunhuGateway+endpoint, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", contentType)
	resp, err := xunhuHTTPClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	const maxBody = 64 << 10
	raw, err := io.ReadAll(io.LimitReader(resp.Body, maxBody+1))
	var result map[string]common.RawMessage
	if err != nil || len(raw) > maxBody || resp.StatusCode != http.StatusOK || common.Unmarshal(raw, &result) != nil || common.JsonRawMessageToString(result["errcode"]) != "0" {
		return nil, errors.New("XunhuPay request failed")
	}
	return result, nil
}

func xunhuSiteURL(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && len(raw) <= 128 && u.Scheme == "https" && u.User == nil && strings.Contains(u.Hostname(), ".") && net.ParseIP(u.Hostname()) == nil && u.Fragment == ""
}

func xunhuPaymentURL(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.User != nil {
		return ""
	}
	host := strings.ToLower(u.Hostname())
	for _, domain := range []string{"xunhupay.com", "dpweixin.com", "alipay.com"} {
		if host == domain || strings.HasSuffix(host, "."+domain) {
			return raw
		}
	}
	return ""
}

type xunhuCheckout struct {
	ProcessingFee string `json:"processing_fee"`
	TradeNo       string `json:"trade_no"`
	Money         string `json:"money"`
	QRCode        string `json:"url_qrcode"`
	URL           string `json:"url"`
}

func (x xunhuClient) checkout(ctx context.Context, tradeNo, title string, quote *xunhuQuote) (*xunhuCheckout, error) {
	fee := quote.Money.StringFixed(2)
	notify := strings.TrimRight(service.GetCallbackAddress(), "/") + "/api/xunhu/notify"
	success := paymentReturnPath("/wallet?show_history=true")
	cancel := paymentReturnPath("/wallet")
	if !xunhuSiteURL(notify) || !xunhuSiteURL(success) || !xunhuSiteURL(cancel) {
		return nil, common.NewMessage("Callback URL configuration error")
	}
	response, err := x.post(ctx, "do.html", map[string]string{
		"version": "1.1", "trade_order_id": tradeNo, "total_fee": fee, "title": title,
		"notify_url": notify, "return_url": success, "callback_url": cancel,
	})
	if err != nil {
		return nil, common.NewMessage("Failed to start payment")
	}
	fields := make(map[string]string, len(response))
	for k, v := range response {
		if string(v) != "null" {
			fields[k] = common.JsonRawMessageToString(v)
		}
	}
	if !x.verified(fields) {
		return nil, common.NewMessage("Failed to start payment")
	}
	qr, link := xunhuPaymentURL(fields["url_qrcode"]), xunhuPaymentURL(fields["url"])
	if qr == "" && link == "" {
		return nil, common.NewMessage("Failed to start payment")
	}
	return &xunhuCheckout{ProcessingFee: quote.ProcessingFee.StringFixed(2), TradeNo: tradeNo, Money: fee, QRCode: qr, URL: link}, nil
}

// A signed notification must also agree with a direct HTTPS lookup using
// our own merchant order number. The query endpoint returns nested data.
func (x xunhuClient) confirmed(ctx context.Context, notify map[string]string) bool {
	result, err := x.post(ctx, "query.html", map[string]string{"out_trade_order": notify["trade_order_id"]})
	if err != nil {
		return false
	}
	var data map[string]common.RawMessage
	if common.Unmarshal(result["data"], &data) != nil {
		return false
	}
	if common.JsonRawMessageToString(data["status"]) != "OD" || common.JsonRawMessageToString(data["open_order_id"]) != notify["open_order_id"] {
		return false
	}
	for _, k := range []string{"appid", "trade_order_id", "transaction_id", "out_trade_order", "total_fee"} {
		value, ok := data[k]
		if !ok {
			continue
		}
		expected := notify[k]
		if k == "out_trade_order" {
			expected = notify["trade_order_id"]
		}
		actual := common.JsonRawMessageToString(value)
		if k == "total_fee" {
			a, okA := xunhuFee(actual)
			b, okB := xunhuFee(expected)
			if !okA || !okB || !a.Equal(b) {
				return false
			}
		} else if actual != expected {
			return false
		}
	}
	return true
}
