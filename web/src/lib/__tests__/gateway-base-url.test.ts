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
import { expect, test } from 'vitest'

import { resolveGatewayBaseUrl } from '../gateway-base-url'

test('the configured server address wins and loses its trailing slash', () => {
  expect(
    resolveGatewayBaseUrl({ server_address: 'https://gateway.example.com/' })
  ).toBe('https://gateway.example.com')
})

test('a server address nested under data is still honoured', () => {
  expect(
    resolveGatewayBaseUrl({
      data: { server_address: 'https://proxied.example.com' },
    })
  ).toBe('https://proxied.example.com')
})

test('without a configured address the current origin is used', () => {
  expect(resolveGatewayBaseUrl(null)).toBe(window.location.origin)
  expect(resolveGatewayBaseUrl({ server_address: '   ' })).toBe(
    window.location.origin
  )
})
