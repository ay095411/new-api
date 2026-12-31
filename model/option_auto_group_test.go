package model

import (
	"errors"
	"maps"
	"sync"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/config"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func TestValidateOptionValueRejectsInvalidMaxTokenAutoGroups(t *testing.T) {
	for _, value := range []string{"", "0", "-1", "1.5", "invalid"} {
		t.Run(value, func(t *testing.T) {
			assert.Error(t, validateOptionValue("MaxTokenAutoGroups", value))
		})
	}
	require.NoError(t, validateOptionValue("MaxTokenAutoGroups", "999999"))
}

func TestInvitationRewardsDatabaseMatrix(t *testing.T) {
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			db := useSystemTaskMatrixDB(t, dialect)
			sqlDB, err := db.DB()
			require.NoError(t, err)
			if dialect != "sqlite" {
				sqlDB.SetMaxOpenConns(4)
			}
			tables := []any{&User{}, &InvitationReward{}, &InvitationIPLock{}, &Option{}, &Log{}}
			require.NoError(t, db.AutoMigrate(tables...))
			oldType, oldLogDB, oldOptions := common.MainDatabaseType(), LOG_DB, common.OptionMap
			oldSignup, oldInviter, oldInvitee := common.QuotaForNewUser, common.QuotaForInviter, common.QuotaForInvitee
			payment := operation_setting.GetPaymentSetting()
			oldPayment := *payment
			setting := config.GlobalConfig.Get("invitation_setting")
			oldPolicy, err := config.ConfigToMap(setting)
			require.NoError(t, err)
			t.Cleanup(func() {
				common.SetMainDatabaseType(oldType)
				initCol()
				LOG_DB, common.OptionMap, *payment = oldLogDB, oldOptions, oldPayment
				common.QuotaForNewUser, common.QuotaForInviter, common.QuotaForInvitee = oldSignup, oldInviter, oldInvitee
				require.NoError(t, config.UpdateConfigFromMap(setting, oldPolicy))
				require.NoError(t, db.Migrator().DropTable(tables...))
			})
			common.SetMainDatabaseType(common.DatabaseType(dialect))
			initCol()
			LOG_DB, common.OptionMap = db, make(map[string]string)
			payment.ComplianceConfirmed, payment.ComplianceTermsVersion = true, operation_setting.CurrentComplianceTermsVersion
			common.QuotaForNewUser, common.QuotaForInviter, common.QuotaForInvitee = 30, 10, 5
			for key, value := range map[string]string{"enabled": "1", "max_per_ip": "0", "window_days": "-1", "max_per_inviter_per_day": "-1"} {
				require.Error(t, UpdateOption("invitation_setting."+key, value))
			}
			require.Error(t, UpdateOption("invitation_setting.max_per_inviter_per_day", "10001"))
			a := User{Username: "inv-a", RegistrationIP: "192.0.2.1"}
			b := User{Username: "inv-b", RegistrationIP: "192.0.2.2"}
			v6 := User{Username: "inv-v6", RegistrationIP: "2001:db8:aaaa:bbbb::1"}
			disabledInviter := User{Username: "inv-disabled", RegistrationIP: "198.51.100.1", Status: common.UserStatusDisabled}
			maxedInviter := User{Username: "inv-maxed", RegistrationIP: "198.51.100.2"}
			require.NoError(t, a.Insert(0))
			require.NoError(t, b.Insert(0))
			require.NoError(t, v6.Insert(0))
			require.NoError(t, disabledInviter.Insert(0))
			require.NoError(t, db.Model(&disabledInviter).Update("status", common.UserStatusDisabled).Error)
			require.NoError(t, maxedInviter.Insert(0))
			require.NoError(t, db.Model(&maxedInviter).Update("aff_quota", common.MaxWalletQuota).Error)
			for _, tc := range []struct {
				name, ip       string
				inviter        int
				status, reason string
				balance        int
			}{
				{"same", a.RegistrationIP, a.Id, "blocked", "same_ip", 30},
				{"same-v6-slash64", "2001:db8:aaaa:bbbb::9999", v6.Id, "blocked", "same_ip", 30},
				{"missing", "", a.Id, "blocked", "unknown_ip", 30},
				{"disabled-inviter", "198.51.100.10", disabledInviter.Id, "blocked", "inviter_disabled", 30},
				{"deleted-inviter", "198.51.100.11", 999999, "blocked", "inviter_unavailable", 30},
				{"maxed-inviter", "198.51.100.12", maxedInviter.Id, "blocked", "inviter_quota_limit", 30},
				{"first", a.RegistrationIP, b.Id, "granted", "", 35},
				{"after-delete", a.RegistrationIP, b.Id, "blocked", "ip_limit", 30},
				{"other", "2001:db8::1", a.Id, "granted", "", 35},
				{"different-inviter-same-v6-slash64", "2001:db8::9999", b.Id, "blocked", "ip_limit", 30},
				{"different-v6-slash64", "2001:db8:0:1::1", a.Id, "granted", "", 35},
			} {
				user := User{Username: tc.name, RegistrationIP: tc.ip}
				require.NoError(t, user.Insert(tc.inviter))
				var saved User
				require.NoError(t, db.First(&saved, user.Id).Error)
				assert.Equal(t, tc.inviter, saved.InviterId)
				assert.Equal(t, tc.balance, saved.Quota)
				var reward InvitationReward
				require.NoError(t, db.First(&reward, "user_id = ?", user.Id).Error)
				assert.Equal(t, tc.status, reward.Status)
				assert.Equal(t, tc.reason, reward.Reason)
				if tc.name == "first" {
					require.NoError(t, db.Unscoped().Delete(&user).Error)
				}
			}
			// CountInviteesByInviters must retain hard-deleted invitees so total >= valid.
			counts, err := CountInviteesByInviters(db, []int{b.Id})
			require.NoError(t, err)
			assert.EqualValues(t, 3, counts[b.Id])
			// A failed provider binding rolls back the account, both credits and the IP reservation.
			bindingFailure := errors.New("binding rejected")
			require.ErrorIs(t, db.Transaction(func(tx *gorm.DB) error {
				user := User{Username: "rolled-back", RegistrationIP: "192.0.2.3"}
				if err := user.InsertWithTx(tx, a.Id); err != nil {
					return err
				}
				return bindingFailure
			}), bindingFailure)
			start := make(chan struct{})
			var wg sync.WaitGroup
			var results [2]error
			for i, inviter := range []int{a.Id, b.Id} {
				wg.Go(func() {
					<-start
					user := User{Username: []string{"racer-a", "racer-b"}[i], RegistrationIP: "192.0.2.3"}
					results[i] = user.Insert(inviter)
				})
			}
			close(start)
			wg.Wait()
			for _, err := range results {
				require.NoError(t, err)
			}
			// Compete again on the already-persisted anchor row to guard against S->X lock deadlocks.
			startExisting := make(chan struct{})
			var existingResults [2]error
			for i, inviter := range []int{a.Id, b.Id} {
				wg.Go(func() {
					<-startExisting
					user := User{Username: []string{"racer-existing-a", "racer-existing-b"}[i], RegistrationIP: "192.0.2.3"}
					existingResults[i] = user.Insert(inviter)
				})
			}
			close(startExisting)
			wg.Wait()
			for _, err := range existingResults {
				require.NoError(t, err)
			}
			require.NoError(t, db.First(&a, a.Id).Error)
			require.NoError(t, db.First(&b, b.Id).Error)
			assert.Equal(t, 4, a.AffCount+b.AffCount)
			assert.Equal(t, 40, a.AffQuota+b.AffQuota)
			assert.Equal(t, 40, a.AffHistoryQuota+b.AffHistoryQuota)
			var records []InvitationReward
			require.NoError(t, db.Where("ip = ? AND status = ?", "192.0.2.3", "granted").Find(&records).Error)
			require.Len(t, records, 1)
			require.NoError(t, db.Model(&records[0]).Update("created_at", common.GetTimestamp()-90000).Error)
			require.NoError(t, UpdateOption("invitation_setting.window_days", "1"))
			recent := User{Username: "recent", RegistrationIP: "192.0.2.3"}
			require.NoError(t, recent.Insert(b.Id))
			assert.Equal(t, 35, recent.Quota)
			// Per-inviter 24h cap serializes concurrent signups from distinct IPs.
			capInviter := User{Username: "inv-cap", RegistrationIP: "198.51.100.3"}
			require.NoError(t, capInviter.Insert(0))
			require.NoError(t, UpdateOption("invitation_setting.max_per_inviter_per_day", "1"))
			startCap := make(chan struct{})
			var capResults [2]error
			for i, ip := range []string{"198.51.100.21", "198.51.100.22"} {
				wg.Go(func() {
					<-startCap
					user := User{Username: []string{"cap-a", "cap-b"}[i], RegistrationIP: ip}
					capResults[i] = user.Insert(capInviter.Id)
				})
			}
			close(startCap)
			wg.Wait()
			for _, err := range capResults {
				require.NoError(t, err)
			}
			require.NoError(t, db.First(&capInviter, capInviter.Id).Error)
			assert.Equal(t, 1, capInviter.AffCount)
			var capBlocked InvitationReward
			require.NoError(t, db.First(&capBlocked, "inviter_id = ? AND status = ?", capInviter.Id, "blocked").Error)
			assert.Equal(t, "inviter_daily_limit", capBlocked.Reason)
			require.NoError(t, db.Model(&InvitationReward{}).Where("inviter_id = ? AND status = ?", capInviter.Id, "granted").
				Update("created_at", common.GetTimestamp()-90000).Error)
			afterDay := User{Username: "cap-after-day", RegistrationIP: "198.51.100.23"}
			require.NoError(t, afterDay.Insert(capInviter.Id))
			assert.Equal(t, 35, afterDay.Quota)
			require.NoError(t, UpdateOptionsBulk(map[string]string{
				"invitation_setting.block_same_ip":           "false",
				"invitation_setting.max_per_ip":              "2",
				"invitation_setting.max_per_inviter_per_day": "0",
				"invitation_setting.log_blocked":             "false",
			}))
			allowed := User{Username: "allowed", RegistrationIP: a.RegistrationIP}
			require.NoError(t, allowed.Insert(a.Id))
			assert.Equal(t, 35, allowed.Quota)
			blocked := User{Username: "no-reason", RegistrationIP: a.RegistrationIP}
			require.NoError(t, blocked.Insert(a.Id))
			var decision InvitationReward
			require.NoError(t, db.First(&decision, "user_id = ?", blocked.Id).Error)
			assert.Equal(t, "blocked", decision.Status)
			assert.Empty(t, decision.Reason)
			require.NoError(t, UpdateOption("invitation_setting.enabled", "false"))
			unguarded := User{Username: "unguarded", RegistrationIP: a.RegistrationIP}
			require.NoError(t, unguarded.Insert(a.Id))
			assert.Equal(t, 35, unguarded.Quota)
			// Even with IP policy disabled, a banned inviter cannot receive rewards.
			stillDisabled := User{Username: "still-disabled", RegistrationIP: "198.51.100.30"}
			require.NoError(t, stillDisabled.Insert(disabledInviter.Id))
			assert.Equal(t, 30, stillDisabled.Quota)
			require.NoError(t, db.First(&disabledInviter, disabledInviter.Id).Error)
			assert.Zero(t, disabledInviter.AffCount)
		})
	}
}

func TestValidateOptionValueRejectsSystemTaskRetentionBelowOneDay(t *testing.T) {
	for _, value := range []string{"", "0", "-1", "1.5", "invalid"} {
		t.Run(value, func(t *testing.T) {
			assert.Error(t, validateOptionValue("system_task_setting.retention_days", value))
		})
	}
	require.NoError(t, validateOptionValue("system_task_setting.retention_days", "1"))
	require.NoError(t, validateOptionValue("system_task_setting.retention_days", "30"))
}

func TestStarlightRewardsDatabaseMatrix(t *testing.T) {
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			db := useSystemTaskMatrixDB(t, dialect)
			previousOptions, previousPolicy := common.OptionMap, CurrentRequestPolicy()
			oldType, oldLogDB := common.MainDatabaseType(), LOG_DB
			oldUnit, oldRate := common.QuotaPerUnit, operation_setting.USDExchangeRate
			oldSignup, oldInviter, oldInvitee := common.QuotaForNewUser, common.QuotaForInviter, common.QuotaForInvitee
			general, payment := operation_setting.GetGeneralSetting(), operation_setting.GetPaymentSetting()
			oldGeneral, oldPayment, oldRegister := *general, *payment, common.RegisterEnabled
			t.Cleanup(func() {
				common.OptionMap, LOG_DB = previousOptions, oldLogDB
				requestPolicySnapshot.Store(previousPolicy)
				common.SetMainDatabaseType(oldType)
				initCol()
				common.QuotaPerUnit, operation_setting.USDExchangeRate = oldUnit, oldRate
				common.QuotaForNewUser, common.QuotaForInviter, common.QuotaForInvitee = oldSignup, oldInviter, oldInvitee
				*general, *payment, common.RegisterEnabled = oldGeneral, oldPayment, oldRegister
				require.NoError(t, db.Migrator().DropTable(&Option{}, &Log{}, &User{}, &InvitationReward{}, &InvitationIPLock{}))
			})
			common.SetMainDatabaseType(common.DatabaseType(dialect))
			initCol()
			LOG_DB = db
			require.NoError(t, db.AutoMigrate(&Option{}, &User{}, &Log{}, &InvitationReward{}, &InvitationIPLock{}))
			common.OptionMap = maps.Clone(previousPolicy.Options)
			common.QuotaPerUnit, operation_setting.USDExchangeRate = 500000, 1
			common.RegisterEnabled, common.QuotaForInvitee = true, 0
			general.StarlightEnabled, general.StarlightPostCNY, general.StarlightLikesCNY = true, 2, 1
			payment.ComplianceConfirmed = false
			payment.ComplianceTermsVersion = operation_setting.CurrentComplianceTermsVersion
			require.NoError(t, LoadOptionsFromDatabase())
			assert.Equal(t, 250000, common.QuotaForNewUser)
			assert.Zero(t, common.QuotaForInviter)
			assert.Equal(t, map[string]int{"signup": 50, "post": 200, "likes": 100}, StarlightRewardsLocked())
			assert.Error(t, UpdateOption("general_setting.starlight_enabled", "invalid"))
			assert.True(t, general.StarlightEnabled)
			require.NoError(t, UpdateOption("payment_setting.compliance_confirmed", "true"))
			assert.Equal(t, 250000, common.QuotaForInviter)
			inviter := User{Username: "inviter"}
			require.NoError(t, inviter.Insert(0))
			for name, ip := range map[string]string{"friend1": "192.0.2.1", "friend2": "192.0.2.2"} {
				friend := User{Username: name, RegistrationIP: ip}
				require.NoError(t, friend.Insert(inviter.Id))
				assert.Equal(t, 250000, friend.Quota)
			}
			require.NoError(t, db.First(&inviter, inviter.Id).Error)
			assert.Equal(t, 250000, inviter.Quota)
			assert.Equal(t, 500000, inviter.AffQuota)
			assert.Equal(t, 500000, inviter.AffHistoryQuota)
			assert.Equal(t, 2, inviter.AffCount)
			require.NoError(t, UpdateOption("USDExchangeRate", "7.3"))
			assert.Equal(t, 34247, common.QuotaForInviter)
			assert.Equal(t, 50, StarlightRewardsLocked()["inviter"])
			require.NoError(t, UpdateOption("general_setting.starlight_enabled", "false"))
			assert.Nil(t, StarlightRewardsLocked())
			assert.Zero(t, common.QuotaForNewUser)
			assert.Zero(t, common.QuotaForInviter)
			require.NoError(t, UpdateOptionsBulk(map[string]string{
				"QuotaForNewUser": "0", "QuotaForInviter": "100000", "USDExchangeRate": "1",
				"general_setting.starlight_post_cny": "2.15", "general_setting.starlight_likes_cny": "0.05",
			}))
			assert.Equal(t, 100000, common.QuotaForInviter)
			require.NoError(t, UpdateOption("general_setting.starlight_enabled", "true"))
			for _, bad := range []string{"0", "-2", "NaN", "Inf", "0.001", "10001", ""} {
				assert.Error(t, UpdateOption("general_setting.starlight_post_cny", bad))
			}
			for range 2 {
				require.NoError(t, LoadOptionsFromDatabase())
				assert.Equal(t, map[string]int{"inviter": 20, "post": 215, "likes": 5}, StarlightRewardsLocked())
				assert.Zero(t, common.QuotaForNewUser)
			}
			common.RegisterEnabled = false
			assert.Equal(t, map[string]int{"post": 215, "likes": 5}, StarlightRewardsLocked())
			common.RegisterEnabled = true
			require.NoError(t, UpdateOption("payment_setting.compliance_confirmed", "false"))
			assert.NotContains(t, StarlightRewardsLocked(), "inviter")
			require.NoError(t, UpdateOption("USDExchangeRate", "0"))
			assert.Equal(t, map[string]int{"post": 215, "likes": 5}, StarlightRewardsLocked())
			require.NoError(t, db.Migrator().DropTable(&Option{}))
			assert.Error(t, UpdateOption("general_setting.starlight_enabled", "false"))
			assert.True(t, general.StarlightEnabled, "a failed save must not change live rewards")
		})
	}
}
