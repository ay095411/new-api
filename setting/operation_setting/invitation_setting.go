package operation_setting

import "github.com/QuantumNous/new-api/setting/config"

type InvitationSetting struct {
	Enabled             bool `json:"enabled"`
	BlockSameIP         bool `json:"block_same_ip"`
	MaxPerIP            int  `json:"max_per_ip"`
	WindowDays          int  `json:"window_days"`             // Zero counts all grants since tracking began.
	MaxPerInviterPerDay int  `json:"max_per_inviter_per_day"` // Zero allows unlimited daily rewards per inviter.
	LogBlocked          bool `json:"log_blocked"`
}

var invitationSetting = InvitationSetting{
	Enabled: true, BlockSameIP: true, MaxPerIP: 1, LogBlocked: true,
}

func init() {
	config.GlobalConfig.Register("invitation_setting", &invitationSetting)
}

// InvitationSettingLocked returns a snapshot while the caller holds OptionMapRWMutex.
func InvitationSettingLocked() InvitationSetting {
	return invitationSetting
}
