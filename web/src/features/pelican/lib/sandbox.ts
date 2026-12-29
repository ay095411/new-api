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

export const PELICAN_IFRAME_SANDBOX = 'allow-scripts'

const PELICAN_CSP_META =
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:;">'

const PELICAN_THUMBNAIL_STYLE =
  '<style>html,body{overflow:hidden!important;scrollbar-width:none!important;}::-webkit-scrollbar{display:none!important;}</style>'

/**
 * Wraps AI-generated HTML/SVG output with a strict CSP meta tag so the
 * sandboxed iframe (opaque origin, no allow-same-origin) cannot issue network
 * requests or touch parent cookies/storage.
 */
export function buildPelicanSrcDoc(
  rawHtml: string,
  options?: { thumbnail?: boolean }
): string {
  const headInject = options?.thumbnail
    ? `${PELICAN_CSP_META}${PELICAN_THUMBNAIL_STYLE}`
    : PELICAN_CSP_META
  const html = rawHtml.trim()
  if (!html) {
    return `<!DOCTYPE html><html><head><meta charset="utf-8">${headInject}</head><body></body></html>`
  }

  const headOpenMatch = /<head\b[^>]*>/i.exec(html)
  if (headOpenMatch) {
    const insertAt = headOpenMatch.index + headOpenMatch[0].length
    return `${html.slice(0, insertAt)}${headInject}${html.slice(insertAt)}`
  }

  const htmlOpenMatch = /<html\b[^>]*>/i.exec(html)
  if (htmlOpenMatch) {
    const insertAt = htmlOpenMatch.index + htmlOpenMatch[0].length
    return `${html.slice(0, insertAt)}<head><meta charset="utf-8">${headInject}</head>${html.slice(insertAt)}`
  }

  return `<!DOCTYPE html><html><head><meta charset="utf-8">${headInject}</head><body>${html}</body></html>`
}

export function getEligibleGroupsForModel(
  enableGroups: string[],
  usableGroups: Record<string, string>,
  autoGroups: string[]
): string[] {
  const usableKeys = Object.keys(usableGroups)
  if (usableKeys.length === 0) return []
  const allowsAll = enableGroups.includes('all')

  return usableKeys.filter((groupKey) => {
    if (allowsAll || enableGroups.includes(groupKey)) return true
    if (groupKey === 'auto') {
      return autoGroups.some((autoGroup) => enableGroups.includes(autoGroup))
    }
    return false
  })
}
