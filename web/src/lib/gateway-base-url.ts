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

/**
 * Resolve the gateway base URL shown in copyable code samples.
 *
 * The console-visible address wins over the address the visitor happens to be
 * browsing, so a deployment behind a proxy still prints the admin-configured
 * endpoint. A trailing slash is dropped because every sample appends `/v1`.
 */
export function resolveGatewayBaseUrl(status: unknown): string {
  const record =
    typeof status === 'object' && status !== null
      ? (status as Record<string, unknown>)
      : null
  const nested =
    typeof record?.data === 'object' && record.data !== null
      ? (record.data as Record<string, unknown>)
      : null

  const candidate =
    record?.server_address ??
    record?.serverAddress ??
    nested?.server_address ??
    nested?.serverAddress

  if (typeof candidate === 'string' && candidate.trim() !== '') {
    return candidate.trim().replace(/\/$/, '')
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin
  }

  return 'https://api.example.com'
}
