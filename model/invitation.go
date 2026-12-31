package model

import (
	"errors"
	"net/netip"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// One durable row per normalized address/prefix serializes competing
// registrations, including the first two signups when no reward exists yet.
type InvitationIPLock struct {
	IP string `gorm:"primaryKey;type:varchar(45)" json:"-"`
}

// One decision per referred account. No cascading user relation: deleting an
// account must never release the address for another award.
type InvitationReward struct {
	UserID       int    `gorm:"primaryKey;autoIncrement:false"`
	InviterID    int    `gorm:"not null;index:idx_invitation_inviter_grants,priority:1"`
	IP           string `gorm:"type:varchar(45);index:idx_invitation_grants,priority:1" json:"-"`
	Status       string `gorm:"type:varchar(16);not null;index:idx_invitation_grants,priority:2;index:idx_invitation_inviter_grants,priority:2"`
	Reason       string `gorm:"type:varchar(32)" json:"-"`
	InviterQuota int    `gorm:"type:bigint;not null"`
	InviteeQuota int    `gorm:"type:bigint;not null"`
	CreatedAt    int64  `gorm:"autoCreateTime;index:idx_invitation_grants,priority:3;index:idx_invitation_inviter_grants,priority:3"`
}

// InvitationIPKey maps an address to its anti-abuse aggregation key: exact
// canonical IPv4 or /64 prefix for IPv6 (preventing trivial /64 suffix rotation).
func InvitationIPKey(rawIP string) string {
	ip, err := netip.ParseAddr(strings.TrimSpace(rawIP))
	if err != nil || ip.Zone() != "" {
		return ""
	}
	ip = ip.Unmap()
	if ip.IsUnspecified() || ip.IsMulticast() || ip == netip.AddrFrom4([4]byte{255, 255, 255, 255}) {
		return ""
	}
	if ip.Is6() {
		return netip.PrefixFrom(ip, 64).Masked().String()
	}
	return ip.String()
}

// ParseInvitationIPFilter accepts an IPv4/IPv6 address or an IPv6 /64 prefix
// for admin search. exactIP is empty when the caller supplied a CIDR prefix.
func ParseInvitationIPFilter(raw string) (exactIP string, ipKey string, ok bool) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "", "", false
	}
	if ip, err := netip.ParseAddr(trimmed); err == nil && ip.Zone() == "" {
		ip = ip.Unmap()
		if key := InvitationIPKey(ip.String()); key != "" {
			return ip.String(), key, true
		}
		return "", "", false
	}
	prefix, err := netip.ParsePrefix(trimmed)
	if err != nil || !prefix.Addr().Is6() || prefix.Bits() != 64 {
		return "", "", false
	}
	key := InvitationIPKey(prefix.Addr().String())
	if key == "" {
		return "", "", false
	}
	return "", key, true
}

// lockInvitationIP acquires an exclusive row lock on the normalized IP key
// without taking an intermediate shared lock on duplicate keys (which would
// deadlock under MySQL InnoDB S->X upgrades).
func lockInvitationIP(tx *gorm.DB, ipKey string) error {
	anchor := InvitationIPLock{IP: ipKey}
	if err := tx.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "ip"}},
		DoUpdates: clause.Assignments(map[string]any{"ip": anchor.IP}),
	}).Create(&anchor).Error; err != nil {
		return err
	}
	return lockForUpdate(tx).Where("ip = ?", anchor.IP).First(&anchor).Error
}

type registrationRewardPlan struct {
	policy       operation_setting.InvitationSetting
	confirmed    bool
	inviterQuota int
	inviteeQuota int
	ipKey        string
}

func snapshotRegistrationRewardPlan(user *User, inviterID int) registrationRewardPlan {
	common.OptionMapRWMutex.RLock()
	plan := registrationRewardPlan{
		policy:       operation_setting.InvitationSettingLocked(),
		confirmed:    operation_setting.IsPaymentComplianceConfirmed(),
		inviterQuota: max(0, common.QuotaForInviter),
		inviteeQuota: max(0, common.QuotaForInvitee),
	}
	user.Quota = common.QuotaForNewUser
	common.OptionMapRWMutex.RUnlock()

	plan.ipKey = InvitationIPKey(user.RegistrationIP)
	user.InviterId = inviterID
	user.invitation = InvitationReward{
		InviterID: inviterID,
		IP:        plan.ipKey,
		Status:    "disabled",
	}
	return plan
}

func (plan registrationRewardPlan) active(inviterID int) bool {
	return inviterID != 0 && plan.confirmed && (plan.inviterQuota > 0 || plan.inviteeQuota > 0)
}

// Call after lockInvitationIP and lockNormalizedEmail, and before the first
// non-locking read in the transaction so MySQL's repeatable-read snapshot
// observes every grant committed before the IP and inviter locks were acquired.
func (user *User) evaluateRegistrationRewards(tx *gorm.DB, plan registrationRewardPlan) error {
	if !plan.active(user.InviterId) {
		return nil
	}

	blockReason := ""
	var inviter User
	err := lockForUpdate(tx).Unscoped().
		Select("id", "status", "deleted_at", "registration_ip", "aff_quota", "aff_history").
		First(&inviter, user.InviterId).Error
	switch {
	case errors.Is(err, gorm.ErrRecordNotFound) || (err == nil && inviter.DeletedAt.Valid):
		blockReason = "inviter_unavailable"
	case err != nil:
		return err
	case inviter.Status != common.UserStatusEnabled:
		blockReason = "inviter_disabled"
	case plan.policy.Enabled:
		blockReason, err = user.invitationBlockReason(tx, plan, &inviter)
		if err != nil {
			return err
		}
	}
	if blockReason == "" {
		if plan.inviteeQuota > common.MaxWalletQuota || user.Quota > common.MaxWalletQuota-plan.inviteeQuota {
			return ErrWalletQuotaLimitExceeded
		}
		if plan.inviterQuota > common.MaxWalletQuota ||
			inviter.AffQuota > common.MaxWalletQuota-plan.inviterQuota ||
			inviter.AffHistoryQuota > common.MaxWalletQuota-plan.inviterQuota {
			blockReason = "inviter_quota_limit"
		}
	}
	if blockReason != "" {
		user.invitation.Status = "blocked"
		if plan.policy.LogBlocked {
			user.invitation.Reason = blockReason
		}
		return nil
	}

	user.Quota += plan.inviteeQuota
	user.invitation.Status = "granted"
	user.invitation.IP = plan.ipKey
	user.invitation.InviterQuota = plan.inviterQuota
	user.invitation.InviteeQuota = plan.inviteeQuota
	return nil
}

func (user *User) invitationBlockReason(tx *gorm.DB, plan registrationRewardPlan, inviter *User) (string, error) {
	if plan.ipKey == "" {
		return "unknown_ip", nil
	}
	if plan.policy.BlockSameIP {
		// Legacy accounts have no registration IP. Never substitute a login IP.
		if inviterKey := InvitationIPKey(inviter.RegistrationIP); inviterKey != "" && inviterKey == plan.ipKey {
			return "same_ip", nil
		}
	}
	grants := tx.Model(&InvitationReward{}).Where("ip = ? AND status = ?", plan.ipKey, "granted")
	if plan.policy.WindowDays > 0 {
		grants = grants.Where("created_at > ?", common.GetTimestamp()-int64(plan.policy.WindowDays)*86400)
	}
	var count int64
	if err := grants.Count(&count).Error; err != nil {
		return "", err
	}
	if count >= int64(plan.policy.MaxPerIP) {
		return "ip_limit", nil
	}
	if plan.policy.MaxPerInviterPerDay > 0 {
		var dailyCount int64
		if err := tx.Model(&InvitationReward{}).
			Where("inviter_id = ? AND status = ? AND created_at > ?", user.InviterId, "granted", common.GetTimestamp()-86400).
			Count(&dailyCount).Error; err != nil {
			return "", err
		}
		if dailyCount >= int64(plan.policy.MaxPerInviterPerDay) {
			return "inviter_daily_limit", nil
		}
	}
	return "", nil
}

func (reward *InvitationReward) recordWithTx(tx *gorm.DB, userID int) error {
	reward.UserID = userID
	if err := tx.Create(reward).Error; err != nil {
		return err
	}
	if reward.InviterQuota == 0 {
		return nil
	}
	limit := common.MaxWalletQuota - reward.InviterQuota
	result := tx.Model(&User{}).
		Where("id = ? AND status = ? AND aff_quota <= ? AND aff_history <= ?", reward.InviterID, common.UserStatusEnabled, limit, limit).
		Updates(map[string]any{
			"aff_count":   gorm.Expr("aff_count + 1"),
			"aff_quota":   gorm.Expr("aff_quota + ?", reward.InviterQuota),
			"aff_history": gorm.Expr("aff_history + ?", reward.InviterQuota),
		})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected != 1 {
		return ErrWalletQuotaLimitExceeded
	}
	return nil
}

// CountInviteesByInviters counts direct referrals across active/soft-deleted
// users plus hard-deleted invitees whose InvitationReward records remain.
func CountInviteesByInviters(tx *gorm.DB, inviterIDs []int) (map[int]int64, error) {
	result := make(map[int]int64, len(inviterIDs))
	if len(inviterIDs) == 0 {
		return result, nil
	}
	var userCounts []struct {
		InviterID int   `gorm:"column:inviter_id"`
		Count     int64 `gorm:"column:invitee_count"`
	}
	if err := tx.Unscoped().Model(&User{}).
		Select("inviter_id, COUNT(*) AS invitee_count").
		Where("inviter_id IN ?", inviterIDs).
		Group("inviter_id").
		Find(&userCounts).Error; err != nil {
		return nil, err
	}
	for _, row := range userCounts {
		result[row.InviterID] += row.Count
	}
	existingInvitees := tx.Unscoped().Model(&User{}).
		Select("id").
		Where("inviter_id IN ?", inviterIDs)
	var orphanCounts []struct {
		InviterID int   `gorm:"column:inviter_id"`
		Count     int64 `gorm:"column:invitee_count"`
	}
	if err := tx.Model(&InvitationReward{}).
		Select("inviter_id, COUNT(*) AS invitee_count").
		Where("inviter_id IN ? AND user_id NOT IN (?)", inviterIDs, existingInvitees).
		Group("inviter_id").
		Find(&orphanCounts).Error; err != nil {
		return nil, err
	}
	for _, row := range orphanCounts {
		result[row.InviterID] += row.Count
	}
	return result, nil
}
