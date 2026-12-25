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
import type { PelicanEdition } from './types'

export const PELICAN_QUERY_KEY = ['pelican', 'results'] as const

export const PELICAN_PAGE_SIZE = 12

export const PELICAN_EDITIONS: PelicanEdition[] = ['classic', 'racing']

export const PELICAN_EDITION_META: Record<
  PelicanEdition,
  { labelKey: string; hintKey: string }
> = {
  classic: {
    labelKey: 'Pelican Classic',
    hintKey:
      'Focus on wheel rotation, pedal linkage, wing motion, and road movement.',
  },
  racing: {
    labelKey: 'Pelican Racing',
    hintKey: 'Builds on the classic edition with a high-speed riding scene.',
  },
}

export const PELICAN_REASON_KEYS: Record<string, string> = {
  upstream_error:
    'The upstream model returned an error. Previous result was kept.',
  request_canceled: 'The test was canceled. Previous result was kept.',
  stream_error: 'The stream ended with an error. Previous result was kept.',
  response_too_large:
    'The generated response exceeded the size limit. Previous result was kept.',
  incomplete_output:
    'The model output was truncated before finishing. Previous result was kept.',
  empty_output: 'The model returned empty content. Previous result was kept.',
  invalid_html:
    'No complete HTML or SVG animation was found in the output. Previous result was kept.',
  save_failed: 'Failed to save the new result. Previous result was kept.',
}

export const PELICAN_ALL_FILTER = '__all__'
