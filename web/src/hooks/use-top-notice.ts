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
import { useStatus } from '@/hooks/use-status'

export interface TopNotice {
  /** The bar renders only when the administrator enabled it and wrote text. */
  visible: boolean
  text: string
  /** Optional illustration shown before the message; empty falls back to a badge. */
  image: string
  /** Empty when no support QR code is configured yet. */
  qrcode: string
  /** Empty falls back to the localized "Contact support" button label. */
  contactText: string
  /** Empty falls back to the localized "Contact support" dialog title. */
  dialogTitle: string
  /** Empty falls back to the localized QR dialog description. */
  dialogDescription: string
}

/** Read the administrator-configured top notice bar from `/api/status`. */
export function useTopNotice(): TopNotice {
  const { status } = useStatus()

  const text =
    typeof status?.top_notice_text === 'string'
      ? status.top_notice_text.trim()
      : ''
  const image =
    typeof status?.top_notice_image === 'string'
      ? status.top_notice_image.trim()
      : ''
  const qrcode =
    typeof status?.top_notice_qrcode === 'string'
      ? status.top_notice_qrcode.trim()
      : ''
  const contactText =
    typeof status?.top_notice_contact_text === 'string'
      ? status.top_notice_contact_text.trim()
      : ''
  const dialogTitle =
    typeof status?.top_notice_dialog_title === 'string'
      ? status.top_notice_dialog_title.trim()
      : ''
  const dialogDescription =
    typeof status?.top_notice_dialog_description === 'string'
      ? status.top_notice_dialog_description.trim()
      : ''

  return {
    visible: status?.top_notice_enabled === true && text !== '',
    text,
    image,
    qrcode,
    contactText,
    dialogTitle,
    dialogDescription,
  }
}
