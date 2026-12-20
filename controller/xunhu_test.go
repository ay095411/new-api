package controller

import (
	"bytes"
	"crypto/md5"
	"fmt"
	"io"
	"maps"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-gonic/gin"
	"github.com/shopspring/decimal"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

type xunhuTestTransport func(*http.Request) (*http.Response, error)

func (fn xunhuTestTransport) RoundTrip(r *http.Request) (*http.Response, error) { return fn(r) }

func TestXunhuPayment(t *testing.T) {
	for _, dialect := range []struct{ kind, env string }{{"sqlite", ""}, {"mysql", "TEST_MYSQL_DSN"}, {"postgres", "TEST_POSTGRES_DSN"}} {
		t.Run(dialect.kind, func(t *testing.T) {
			if dialect.env != "" && os.Getenv(dialect.env) == "" {
				t.Skip("set " + dialect.env + " to run this database")
			}
			db := modelManagementDB(t, dialect.kind, os.Getenv(dialect.env))
			require.NoError(t, db.AutoMigrate(&model.TopUp{}, &model.SubscriptionPlan{}, &model.SubscriptionOrder{}, &model.UserSubscription{}, &model.Log{}, &model.SystemTask{}))
			cfg := operation_setting.GetPaymentSetting()
			previous := *cfg
			unit, price, minimum := common.QuotaPerUnit, operation_setting.Price, operation_setting.MinTopUp
			server, callback := system_setting.ServerAddress, operation_setting.CustomCallbackAddress
			display := operation_setting.GetGeneralSetting().QuotaDisplayType
			transport := xunhuHTTPClient.Transport
			xunhuHTTPClient.Transport = xunhuTestTransport(func(*http.Request) (*http.Response, error) {
				t.Fatal("invalid payment reached the gateway")
				return nil, nil
			})
			t.Cleanup(func() {
				*cfg = previous
				common.QuotaPerUnit, operation_setting.Price, operation_setting.MinTopUp = unit, price, minimum
				system_setting.ServerAddress, operation_setting.CustomCallbackAddress = server, callback
				operation_setting.GetGeneralSetting().QuotaDisplayType = display
				xunhuHTTPClient.Transport = transport
			})
			common.QuotaPerUnit, operation_setting.Price, operation_setting.MinTopUp = 500000, 7.3, 1
			operation_setting.GetGeneralSetting().QuotaDisplayType = operation_setting.QuotaDisplayTypeUSD
			system_setting.ServerAddress, operation_setting.CustomCallbackAddress = "https://shop.example.org", "https://callback.example.org/"
			cfg.AmountDiscount = map[int]float64{10: 0.9}
			cfg.ComplianceConfirmed = false
			for key, value := range map[string]string{"payment_setting.xunhu_app_id": "merchant", "payment_setting.xunhu_app_secret": "fixture-secret", "payment_setting.xunhu_enabled": "true"} {
				var result struct{ Success bool }
				modelManagementRequest(t, UpdateOption, http.MethodPut, "/api/option/", OptionUpdateRequest{Key: key, Value: value}, &result)
				require.True(t, result.Success)
			}
			options := modelManagementRequest(t, GetOptions, http.MethodGet, "/api/option/", nil, nil).Body.String()
			assert.NotContains(t, options, "fixture-secret")
			assert.Contains(t, options, "XunhuSecretConfigured")
			user := model.User{Username: "buyer", Group: "default", Quota: 123}
			require.NoError(t, db.Create(&user).Error)
			request := func(handler gin.HandlerFunc, id int, path, body string) string {
				t.Helper()
				w := httptest.NewRecorder()
				c, _ := gin.CreateTestContext(w)
				method := http.MethodPost
				if body == "" {
					method = http.MethodGet
				}
				c.Request = httptest.NewRequest(method, path, strings.NewReader(body))
				c.Request.Header.Set("Content-Type", "application/json")
				c.Set("id", id)
				handler(c)
				require.NotContains(t, w.Body.String(), "fixture-secret")
				return w.Body.String()
			}
			const topUp = `{"amount":10}`
			assert.Contains(t, request(RequestXunhuPay, user.Id, "/", topUp), `"success":false`)
			confirmPaymentComplianceForTest(t)
			x := currentXunhu()
			require.True(t, x.enabled)
			info := request(GetTopUpInfo, user.Id, "/", "")
			assert.Contains(t, info, `"name":"Alipay"`)
			assert.NotContains(t, info, "XunhuPay")
			assert.Contains(t, info, `"xunhu_fee_percent":1.6`)
			operation_setting.Price = 5
			fullPrice := request(RequestXunhuAmount, user.Id, "/", `{"amount":20}`)
			assert.Contains(t, fullPrice, `"data":"101.60"`)
			assert.Contains(t, fullPrice, `"processing_fee":"1.60"`)
			operation_setting.Price = 7.3
			quote := request(RequestXunhuAmount, user.Id, "/", topUp)
			assert.Contains(t, quote, `"66.75"`)
			assert.Contains(t, quote, `"processing_fee":"1.05"`)
			for _, invalid := range []string{"-0.1", "101", "NaN", "Inf", "1.234"} {
				assert.Error(t, model.UpdateOption("payment_setting.xunhu_fee_percent", invalid))
			}
			require.NoError(t, model.UpdateOption("payment_setting.xunhu_fee_percent", "0"))
			assert.Contains(t, request(RequestXunhuAmount, user.Id, "/", topUp), `"65.70"`)
			require.NoError(t, model.UpdateOption("payment_setting.xunhu_fee_percent", "1.6"))
			assert.Contains(t, request(RequestXunhuPay, user.Id, "/", `{"amount":10,"expected_money":"65.70"}`), `"success":false`)
			assert.Contains(t, request(RequestXunhuPay, user.Id, "/", `{"amount":9223372036854775807}`), `"success":false`)
			operation_setting.GetGeneralSetting().QuotaDisplayType = operation_setting.QuotaDisplayTypeTokens
			assert.Contains(t, request(RequestXunhuPay, user.Id, "/", `{"amount":500001}`), `"success":false`)
			assert.Contains(t, request(RequestXunhuAmount, user.Id, "/", `{"amount":500000}`), `"7.42"`)
			operation_setting.GetGeneralSetting().QuotaDisplayType = operation_setting.QuotaDisplayTypeUSD

			var no string
			expectedFee := "66.75"
			badSignature := true
			upstreamStatus := "WP"
			queries := 0
			xunhuHTTPClient.Transport = xunhuTestTransport(func(r *http.Request) (*http.Response, error) {
				require.Equal(t, http.MethodPost, r.Method)
				var response any
				switch r.URL.String() {
				case "https://api.xunhupay.com/payment/do.html":
					var fields map[string]string
					require.NoError(t, common.DecodeJson(r.Body, &fields))
					no = fields["trade_order_id"]
					assert.Len(t, no, 32)
					assert.Equal(t, "merchant", fields["appid"])
					assert.Equal(t, "https://callback.example.org/api/xunhu/notify", fields["notify_url"])
					assert.Equal(t, expectedFee, fields["total_fee"])
					assert.True(t, x.verified(fields))
					const link = "https://api.xunhupay.com/pay?id=1&v=2"
					const qr = "https://api.xunhupay.com/qr"
					sig := fmt.Sprintf("%x", md5.Sum([]byte("errcode=0&url="+link+"&url_qrcode="+qr+"fixture-secret")))
					if badSignature {
						sig = "invalid"
					}
					response = gin.H{"errcode": 0, "url": link, "url_qrcode": qr, "hash": sig, "extra": ""}
				case "https://api.xunhupay.com/payment/query.html":
					require.NoError(t, r.ParseForm())
					assert.Equal(t, no, r.PostForm.Get("out_trade_order"))
					assert.Equal(t, "merchant", r.PostForm.Get("appid"))
					queries++
					response = gin.H{"errcode": 0, "data": gin.H{"status": upstreamStatus, "open_order_id": "remote", "total_fee": expectedFee}}
				default:
					t.Fatalf("unexpected destination %v", r.URL)
				}
				raw, err := common.Marshal(response)
				require.NoError(t, err)
				return &http.Response{StatusCode: 200, Body: io.NopCloser(bytes.NewReader(raw))}, nil
			})
			assert.Contains(t, request(RequestXunhuPay, user.Id, "/", topUp), `"success":false`)
			require.Equal(t, common.TopUpStatusExpired, model.GetTopUpByTradeNo(no).Status)
			expiredNo := no
			badSignature = false
			response := request(RequestXunhuPay, user.Id, "/", `{"amount":10,"expected_money":"66.75","processing_fee":"0"}`)
			assert.Contains(t, response, `"processing_fee":"1.05"`)
			require.Contains(t, response, `"url_qrcode":"https://api.xunhupay.com/qr"`)
			require.Contains(t, response, no)
			path := "/api/user/xunhu/status?trade_no=" + no
			assert.Contains(t, request(XunhuStatus, user.Id+1, path, ""), `"success":false`)
			assert.Contains(t, request(XunhuStatus, user.Id, path, ""), `"pending"`)
			notify := func(changes map[string]string, extra string) string {
				data := map[string]string{"trade_order_id": no, "status": "OD", "appid": "merchant", "open_order_id": "remote", "transaction_id": "trade", "time": "1700000000", "nonce_str": "nonce", "total_fee": expectedFee}
				maps.Copy(data, changes)
				form := url.Values{}
				for k, v := range data {
					form.Set(k, v)
				}
				if data["hash"] == "" {
					form.Set("hash", x.sign(data))
				}
				w := httptest.NewRecorder()
				c, _ := gin.CreateTestContext(w)
				c.Request = httptest.NewRequest(http.MethodPost, "/api/xunhu/notify", strings.NewReader(form.Encode()+extra))
				c.Request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
				XunhuNotify(c)
				return w.Body.String()
			}
			for _, change := range []map[string]string{{"hash": "bad"}, {"total_fee": "0.01"}, {"total_fee": "66.7501"}, {"total_fee": "65.70"}, {"appid": "other"}, {"status": "CD"}, {"trade_order_id": "unknown"}, {"transaction_id": ""}} {
				assert.Equal(t, "fail", notify(change, ""))
			}
			assert.Equal(t, "fail", notify(map[string]string{"trade_order_id": expiredNo}, ""))
			assert.Equal(t, "fail", notify(nil, "&total_fee=65.70"))
			cfg.XunhuEnabled = false
			assert.Equal(t, "fail", notify(nil, ""))
			cfg.XunhuEnabled = true
			require.Zero(t, queries)
			assert.Equal(t, "fail", notify(nil, ""))
			upstreamStatus = "OD"
			assert.Equal(t, "fail", notify(map[string]string{"open_order_id": "other"}, ""))
			_, err := model.RechargeXunhu(no, decimal.NewFromInt(1), "")
			assert.ErrorIs(t, err, model.ErrPaymentMethodMismatch)
			_, err = model.RechargeEpay(no, "alipay", "")
			assert.ErrorIs(t, err, model.ErrPaymentMethodMismatch)
			// A balance change between checkout and payment must roll back the
			// success flag with the credit. A later retry can then settle once.
			require.NoError(t, db.Model(&user).Update("quota", common.MaxWalletQuota).Error)
			assert.Equal(t, "fail", notify(nil, ""))
			assert.Equal(t, common.TopUpStatusPending, model.GetTopUpByTradeNo(no).Status)
			require.NoError(t, db.Model(&user).Update("quota", 123).Error)
			require.NoError(t, model.UpdateOption("payment_setting.xunhu_fee_percent", "2"))
			require.Equal(t, "success", notify(nil, ""))
			require.NoError(t, model.UpdateOption("payment_setting.xunhu_fee_percent", "1.6"))
			assert.Equal(t, "success", notify(nil, ""))
			assert.Equal(t, 4, queries)
			assert.Contains(t, request(XunhuStatus, user.Id, path, ""), `"status":"success"`)
			plan := model.SubscriptionPlan{Id: 81523, Title: "monthly", Currency: "USD", PriceAmount: 2.5, Enabled: true, DurationUnit: "month", DurationValue: 1, MaxPurchasePerUser: 1}
			require.NoError(t, db.Create(&plan).Error)
			model.InvalidateSubscriptionPlanCache(plan.Id)
			t.Cleanup(func() { model.InvalidateSubscriptionPlanCache(plan.Id) })
			expectedFee = "18.54"
			plans := request(GetSubscriptionPlans, user.Id, "/", "")
			assert.Contains(t, plans, `"money":"18.54"`)
			assert.Contains(t, plans, `"processing_fee":"0.29"`)
			assert.Contains(t, request(SubscriptionRequestXunhuPay, user.Id, "/", `{"plan_id":81523,"expected_money":"18.25"}`), `"success":false`)
			const purchase = `{"plan_id":81523,"amount":1,"expected_money":"18.54"}`
			require.Contains(t, request(SubscriptionRequestXunhuPay, user.Id, "/", purchase), `"money":"18.54"`)
			assert.ErrorIs(t, model.CompleteXunhuSubscription(no, "trade", decimal.NewFromInt(1)), model.ErrPaymentMethodMismatch)
			require.Equal(t, "success", notify(nil, ""))
			assert.Equal(t, "success", notify(nil, ""))
			count, err := model.CountUserSubscriptionsByPlan(user.Id, plan.Id)
			require.NoError(t, err)
			assert.Equal(t, int64(1), count)
			assert.Contains(t, request(SubscriptionRequestXunhuPay, user.Id, "/", purchase), `"success":false`)
			require.NoError(t, db.First(&user, user.Id).Error)
			assert.Equal(t, 5000123, user.Quota)
		})
	}
}
