package controller

import (
	"net/http"
	"regexp"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/gin-gonic/gin"
	"github.com/shopspring/decimal"
)

var (
	xunhuTradeNo = regexp.MustCompile("^XH[TS][0-9a-f]{29}$")
	xunhuMoney   = regexp.MustCompile("^[0-9]{1,16}([.][0-9]{1,2})?$")
)

func xunhuFee(raw string) (decimal.Decimal, bool) {
	if !xunhuMoney.MatchString(raw) {
		return decimal.Zero, false
	}
	amount, err := decimal.NewFromString(raw)
	return amount, err == nil && amount.IsPositive()
}

// Money is stored in the existing float64 column. Reject a price if storing
// it could change the cents sent to the gateway or exceed DECIMAL(18,2).
func validXunhuPrice(fee decimal.Decimal) bool {
	return fee.IsPositive() && fee.LessThan(decimal.New(1, 16)) && decimal.NewFromFloat(fee.InexactFloat64()).Equal(fee)
}

type xunhuQuote struct {
	Money         decimal.Decimal `json:"money"`
	ProcessingFee decimal.Decimal `json:"processing_fee"`
}

// Round the discounted CNY price to cents before applying the fee. Only
// the payment total includes the fee, never the wallet or subscription quota.
func (x xunhuClient) quote(base decimal.Decimal) *xunhuQuote {
	if !x.enabled || !(x.feePercent >= 0 && x.feePercent <= 100) {
		return nil
	}
	base = base.Round(2)
	fee := base.Mul(decimal.NewFromFloat(x.feePercent)).Shift(-2).Round(2)
	total := base.Add(fee)
	if !validXunhuPrice(total) {
		return nil
	}
	return &xunhuQuote{Money: total, ProcessingFee: fee}
}

func (x xunhuClient) subscriptionQuote(plan *model.SubscriptionPlan) *xunhuQuote {
	if !plan.Enabled || plan.PriceAmount < 0.01 {
		return nil
	}
	price := decimal.NewFromFloat(plan.PriceAmount)
	switch plan.Currency {
	case "", "USD":
		price = price.Mul(decimal.NewFromFloat(operation_setting.Price))
	case "CNY":
	default:
		return nil
	}
	return x.quote(price)
}

// The browser's displayed total can only reject a stale quote. It is never
// the source of the amount sent to the payment gateway.
func (q *xunhuQuote) matches(expected string) bool {
	if expected == "" {
		return true
	}
	amount, ok := xunhuFee(expected)
	return ok && q.Money.Equal(amount)
}

func RequestXunhuAmount(c *gin.Context) {
	xunhuTopUp(c, false)
}

func RequestXunhuPay(c *gin.Context) {
	xunhuTopUp(c, true)
}

// Quotes and checkout use the same server-side price and wallet limits.
func xunhuTopUp(c *gin.Context, checkout bool) {
	x := currentXunhu()
	if !x.enabled {
		common.ApiErrorT(c, "Payment information has not been configured by administrator")
		return
	}
	var req struct {
		Amount        int64  `json:"amount"`
		ExpectedMoney string `json:"expected_money"`
	}
	if c.ShouldBindJSON(&req) != nil || req.Amount <= 0 || common.QuotaPerUnit <= 0 {
		common.ApiErrorT(c, "Invalid top-up amount")
		return
	}
	if req.Amount < getMinTopup() {
		common.ApiErrorT(c, "Top-up amount cannot be less than {{min}}", map[string]any{"min": getMinTopup()})
		return
	}
	id := c.GetInt("id")
	if req.Amount > getMaxTopUpAmount() {
		common.ApiErrorT(c, "Top-up amount cannot exceed {{max}}", map[string]any{"max": getMaxTopUpAmount()})
		return
	}
	stored := req.Amount
	if operation_setting.GetQuotaDisplayType() == operation_setting.QuotaDisplayTypeTokens {
		// Existing top-up orders store whole wallet units. Never silently truncate
		// tokens while charging the caller for the full amount.
		units := decimal.NewFromInt(req.Amount)
		unitSize := decimal.NewFromFloat(common.QuotaPerUnit)
		if !units.Mod(unitSize).IsZero() {
			common.ApiErrorT(c, "Top up in multiples of {{unit}} tokens", map[string]any{"unit": unitSize.String()})
			return
		}
		stored = units.Div(unitSize).IntPart()
	}
	if rejectInvalidTopUpQuota(c, id, req.Amount) {
		return
	}
	group, err := model.GetUserGroup(id, true)
	if err != nil {
		common.ApiErrorT(c, "Failed to get the user group")
		return
	}
	quote := x.quote(getPayMoneyDecimal(req.Amount, group))
	if quote == nil {
		common.ApiErrorT(c, "Invalid top-up amount")
		return
	}
	if !checkout {
		c.JSON(http.StatusOK, gin.H{"success": true, "data": quote.Money.StringFixed(2), "processing_fee": quote.ProcessingFee.StringFixed(2)})
		return
	}
	if !quote.matches(req.ExpectedMoney) {
		common.ApiErrorT(c, "The payment amount has changed. Refresh the page and try again.")
		return
	}
	order := model.TopUp{
		UserId:          id,
		Amount:          stored,
		Money:           quote.Money.InexactFloat64(),
		TradeNo:         "XHT" + common.GetUUID()[:29],
		PaymentMethod:   model.PaymentMethodXunhuAlipay,
		PaymentProvider: model.PaymentProviderXunhu,
		CreateTime:      common.GetTimestamp(),
		Status:          common.TopUpStatusPending,
	}
	if order.Insert() != nil {
		common.ApiErrorT(c, "Failed to create order")
		return
	}
	payment, err := x.checkout(c.Request.Context(), order.TradeNo, "账户充值", quote)
	if err != nil {
		_ = model.UpdatePendingTopUpStatus(order.TradeNo, model.PaymentProviderXunhu, common.TopUpStatusExpired)
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, payment)
}

func SubscriptionRequestXunhuPay(c *gin.Context) {
	x := currentXunhu()
	if !x.enabled {
		common.ApiErrorT(c, "Payment information has not been configured by administrator")
		return
	}
	var req struct {
		PlanID        int    `json:"plan_id"`
		ExpectedMoney string `json:"expected_money"`
	}
	if c.ShouldBindJSON(&req) != nil || req.PlanID <= 0 {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	plan, err := model.GetSubscriptionPlanById(req.PlanID)
	if err != nil || !plan.Enabled {
		common.ApiErrorT(c, "Subscription plan is not enabled")
		return
	}
	quote := x.subscriptionQuote(plan)
	if quote == nil {
		common.ApiErrorT(c, "Plan amount is too low")
		return
	}
	if !quote.matches(req.ExpectedMoney) {
		common.ApiErrorT(c, "The payment amount has changed. Refresh the page and try again.")
		return
	}
	id := c.GetInt("id")
	if plan.MaxPurchasePerUser > 0 {
		count, err := model.CountUserSubscriptionsByPlan(id, plan.Id)
		if err != nil {
			common.ApiErrorT(c, "Failed to create order")
			return
		}
		if count >= int64(plan.MaxPurchasePerUser) {
			common.ApiErrorT(c, "Purchase limit for this plan has been reached")
			return
		}
	}
	order := model.SubscriptionOrder{
		UserId:          id,
		PlanId:          plan.Id,
		Money:           quote.Money.InexactFloat64(),
		TradeNo:         "XHS" + common.GetUUID()[:29],
		PaymentMethod:   model.PaymentMethodXunhuAlipay,
		PaymentProvider: model.PaymentProviderXunhu,
		CreateTime:      common.GetTimestamp(),
		Status:          common.TopUpStatusPending,
	}
	if order.Insert() != nil {
		common.ApiErrorT(c, "Failed to create order")
		return
	}
	payment, err := x.checkout(c.Request.Context(), order.TradeNo, "订阅套餐", quote)
	if err != nil {
		_ = model.ExpireSubscriptionOrder(order.TradeNo, model.PaymentProviderXunhu)
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, payment)
}

type xunhuOrder struct {
	userID int
	status string
	money  float64
}

func findXunhuOrder(no string) *xunhuOrder {
	if !xunhuTradeNo.MatchString(no) {
		return nil
	}
	if strings.HasPrefix(no, "XHS") {
		order := model.GetSubscriptionOrderByTradeNo(no)
		if order == nil || order.TradeNo != no || order.PaymentProvider != model.PaymentProviderXunhu || order.PaymentMethod != model.PaymentMethodXunhuAlipay {
			return nil
		}
		return &xunhuOrder{order.UserId, order.Status, order.Money}
	}
	order := model.GetTopUpByTradeNo(no)
	if order == nil || order.TradeNo != no || order.PaymentProvider != model.PaymentProviderXunhu || order.PaymentMethod != model.PaymentMethodXunhuAlipay {
		return nil
	}
	return &xunhuOrder{order.UserId, order.Status, order.Money}
}

// Browsers can observe only their own persisted status, never trigger a credit.
func XunhuStatus(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	order := findXunhuOrder(c.Query("trade_no"))
	if order == nil || order.userID != c.GetInt("id") {
		common.ApiErrorT(c, "Invalid parameters")
		return
	}
	common.ApiSuccess(c, gin.H{"status": order.status})
}

func XunhuNotify(c *gin.Context) {
	x := currentXunhu()
	if !x.enabled || c.Request.Method != http.MethodPost || c.Request.ParseForm() != nil {
		c.String(http.StatusOK, "fail")
		return
	}
	fields := make(map[string]string, len(c.Request.PostForm))
	for k, v := range c.Request.PostForm {
		if len(v) != 1 {
			c.String(http.StatusOK, "fail")
			return
		}
		fields[k] = v[0]
	}
	if fields["appid"] != x.appID || fields["status"] != "OD" ||
		fields["open_order_id"] == "" || fields["transaction_id"] == "" ||
		fields["time"] == "" || fields["nonce_str"] == "" || !x.verified(fields) {
		c.String(http.StatusOK, "fail")
		return
	}
	no := fields["trade_order_id"]
	paid, ok := xunhuFee(fields["total_fee"])
	if !ok || !xunhuTradeNo.MatchString(no) {
		c.String(http.StatusOK, "fail")
		return
	}
	LockOrder(no)
	defer UnlockOrder(no)
	order := findXunhuOrder(no)
	if order == nil || !paid.Equal(decimal.NewFromFloat(order.money)) {
		c.String(http.StatusOK, "fail")
		return
	}
	if order.status == common.TopUpStatusSuccess {
		c.String(http.StatusOK, "success")
		return
	}
	if order.status != common.TopUpStatusPending || !x.confirmed(c.Request.Context(), fields) {
		c.String(http.StatusOK, "fail")
		return
	}
	var err error
	if strings.HasPrefix(no, "XHS") {
		err = model.CompleteXunhuSubscription(no, fields["transaction_id"], paid)
	} else {
		_, err = model.RechargeXunhu(no, paid, c.ClientIP())
	}
	if err != nil {
		common.SysError(common.LogText("XunhuPay settlement failed trade_no=%s: %s", no, err.Error()))
		c.String(http.StatusOK, "fail")
		return
	}
	c.String(http.StatusOK, "success")
}
