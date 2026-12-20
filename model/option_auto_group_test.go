package model

import (
	"maps"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestValidateOptionValueRejectsInvalidMaxTokenAutoGroups(t *testing.T) {
	for _, value := range []string{"", "0", "-1", "1.5", "invalid"} {
		t.Run(value, func(t *testing.T) {
			assert.Error(t, validateOptionValue("MaxTokenAutoGroups", value))
		})
	}
	require.NoError(t, validateOptionValue("MaxTokenAutoGroups", "999999"))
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
				require.NoError(t, db.Migrator().DropTable(&Option{}, &Log{}, &User{}))
			})
			common.SetMainDatabaseType(common.DatabaseType(dialect))
			initCol()
			LOG_DB = db
			require.NoError(t, db.AutoMigrate(&Option{}, &User{}, &Log{}))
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
			for _, name := range []string{"friend1", "friend2"} {
				friend := User{Username: name, InviterId: inviter.Id}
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
