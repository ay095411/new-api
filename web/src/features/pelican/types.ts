/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
export type PelicanEdition = 'classic' | 'racing'

export type PelicanStatusFilter = 'all' | 'tested' | 'untested'

export type PelicanPreset = {
  edition: PelicanEdition
  prompt: string
  prompt_version: string
}

export type PelicanModelItem = {
  model_name: string
  description?: string
  icon?: string
  tags?: string
  vendor_id?: number
  vendor_name?: string
  vendor_icon?: string
  owner_by?: string
  quota_type: number
  model_ratio: number
  model_price: number
  completion_ratio: number
  enable_groups: string[]
  supported_endpoint_types: string[]
}

export type PelicanResult = {
  id: number
  model_name: string
  edition: PelicanEdition
  html_content: string
  prompt_version: string
  duration_ms: number
  updated_time: number
}

export type PelicanResultsPayload = {
  presets: PelicanPreset[]
  models: PelicanModelItem[]
  results: Record<PelicanEdition, PelicanResult[]>
  usable_group: Record<string, string>
  group_ratio: Record<string, number>
  auto_groups: string[]
  authenticated: boolean
}

export type PelicanRunEvent = {
  saved: boolean
  reason?: string
  result?: PelicanResult
}
