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
import { expect, it } from 'vitest'

import {
  formatModelCardTags,
  parseModelCardTags,
  stripModelCardTags,
} from '@/lib/model-card-tags'

import { parseModelTags } from '../lib/model-utils'

it('keeps the original separators and malformed or unrelated tags when stripping card data', () => {
  const tags = 'Text, Video|Image;HD,@mc1:bad,@mc1:%XX~~~~~,@mc2:1~~~~~'
  expect(stripModelCardTags(tags)).toBe(tags)
  expect(stripModelCardTags(`${tags},@mc1:5s~~~~~`)).toBe(tags)
  expect(parseModelTags('Text, Video|Image;HD,@mc1:5s~~~~~')).toEqual([
    'Text',
    'Video|Image;HD',
  ])
})

it('round-trips spaces, delimiters and a regular tag that looks like card data', () => {
  const values = {
    tags: ['Video', '@mc1:5s~~~~~'],
    tagColors: ['', ''],
    duration: '2 ~ 16 秒',
    images: '10, max',
    audios: '3+1',
    videos: '无',
    resolutions: ['480p', '768p'],
    badges: ['人脸 | 增强;100%', 'HD +'],
    badgeColors: ['', ''],
    cornerBadge: '官方',
    cornerBadgeColor: 'amber',
    pausedResolutions: ['768p'],
    priceNoteLeft: '参考视频',
    priceNoteCenter: '≤ 10s',
    priceNoteRight: '免费',
    cardNotice: 'A,B ~ C',
    resolutionPrices: '480p=0.2,720p=0.5',
  }
  const stored = formatModelCardTags(values)
  expect(stored.split(',')).toHaveLength(3)
  expect(stored).not.toMatch(/[\s;|]/)
  expect(parseModelCardTags(stored)).toEqual(values)
  expect(stripModelCardTags(stored)).toBe('Video,@mc1:5s~~~~~')
})

it('round-trips preset and custom hex tag colors without polluting tag labels', () => {
  const stored = formatModelCardTags({
    ...parseModelCardTags(),
    tags: ['满血', '不卡人脸', '720P', '官方'],
    tagColors: ['purple', 'green', '#7c3aed', ''],
    duration: '5-30s',
    images: '30',
  })
  expect(stripModelCardTags(stored)).toBe('满血,不卡人脸,720P,官方')
  expect(parseModelCardTags(stored)).toMatchObject({
    tags: ['满血', '不卡人脸', '720P', '官方'],
    tagColors: ['purple', 'green', '#7c3aed', ''],
    duration: '5-30s',
    images: '30',
  })
})

it('round-trips preset and custom hex corner badge colors and omits them when badge text is blank', () => {
  const withHex = formatModelCardTags({
    ...parseModelCardTags(),
    cornerBadge: '疯狂星期四',
    cornerBadgeColor: '#ef4444',
  })
  expect(parseModelCardTags(withHex)).toMatchObject({
    cornerBadge: '疯狂星期四',
    cornerBadgeColor: '#ef4444',
  })

  const withoutBadge = formatModelCardTags({
    ...parseModelCardTags(),
    cornerBadge: '',
    cornerBadgeColor: 'red',
  })
  expect(withoutBadge).toBe('')
})

it('clears blank specifications without adding a token to old models', () => {
  expect(
    formatModelCardTags({
      ...parseModelCardTags('Tools,Vision'),
      images: ' ',
      badges: [''],
    })
  ).toBe('Tools,Vision')
  expect(formatModelCardTags(parseModelCardTags())).toBe('')
})

it('round-trips resolution price overrides without changing a saved malformed legacy value', () => {
  const values = parseModelCardTags()
  expect(
    parseModelCardTags(
      formatModelCardTags({ ...values, resolutionPrices: '480p=0.2,720p=0.5' })
    )
  ).toMatchObject({ resolutionPrices: '480p=0.2,720p=0.5' })
  expect(
    parseModelCardTags(
      formatModelCardTags({ ...values, resolutionPrices: 'invalid' })
    ).resolutionPrices
  ).toBe('invalid')
})

it('counts Unicode characters and escaped delimiters against the tags column limit', () => {
  const data = { ...parseModelCardTags(), tags: ['😀'.repeat(255)] }
  expect(formatModelCardTags(data)).toBe(data.tags[0])
  expect(() =>
    formatModelCardTags({ ...data, tags: [], duration: '%'.repeat(90) })
  ).toThrow(RangeError)
})
