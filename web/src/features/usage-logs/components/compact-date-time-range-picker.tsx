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
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { enUS, fr, ja, ru, vi, zhCN, zhTW } from 'react-day-picker/locale'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useMediaQuery } from '@/hooks'
import dayjs from '@/lib/dayjs'
import { cn } from '@/lib/utils'

interface CompactDateTimeRangePickerProps {
  start?: Date
  end?: Date
  onChange: (range: { start?: Date; end?: Date }) => void
  clearable?: boolean
  className?: string
}

type RollingPreset = '1h' | '6h' | '24h'
type CalendarPreset = 'today' | 'yesterday' | '7d' | 'week' | '30d' | 'month'
type DateRangePreset = RollingPreset | CalendarPreset

const calendarLocales = {
  en: enUS,
  zh: zhCN,
  zhCN,
  'zh-CN': zhCN,
  zhTW,
  'zh-TW': zhTW,
  fr,
  ru,
  ja,
  vi,
} as const

function toInputValue(date?: Date): string {
  return date ? dayjs(date).format('YYYY-MM-DDTHH:mm:ss') : ''
}

function fromInputValue(value: string): Date | undefined {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date
}

function isFullDayBounds(start: Date, end: Date): boolean {
  return (
    start.getHours() === 0 &&
    start.getMinutes() === 0 &&
    start.getSeconds() === 0 &&
    end.getHours() === 23 &&
    end.getMinutes() === 59 &&
    end.getSeconds() === 59
  )
}

function isFullCalendarMonth(start: Date, end: Date): boolean {
  if (!isFullDayBounds(start, end)) return false
  const s = dayjs(start)
  const e = dayjs(end)
  return (
    s.isSame(e, 'month') &&
    s.isSame(s.startOf('month'), 'day') &&
    e.isSame(e.endOf('month'), 'day')
  )
}

function detectCalendarPreset(start?: Date, end?: Date): CalendarPreset | null {
  if (!start || !end || !isFullDayBounds(start, end)) return null
  const now = dayjs()
  const s = dayjs(start)
  const e = dayjs(end)

  if (s.isSame(now, 'day') && e.isSame(now, 'day')) return 'today'
  const yesterday = now.subtract(1, 'day')
  if (s.isSame(yesterday, 'day') && e.isSame(yesterday, 'day')) {
    return 'yesterday'
  }
  if (s.isSame(now.subtract(6, 'day'), 'day') && e.isSame(now, 'day')) {
    return '7d'
  }
  if (s.isSame(now.subtract(29, 'day'), 'day') && e.isSame(now, 'day')) {
    return '30d'
  }
  if (
    s.isSame(now.startOf('week'), 'day') &&
    e.isSame(now.endOf('week'), 'day')
  ) {
    return 'week'
  }
  if (
    s.isSame(now.startOf('month'), 'day') &&
    e.isSame(now.endOf('month'), 'day')
  ) {
    return 'month'
  }
  return null
}

function stepDateRange(
  start: Date,
  end: Date,
  direction: -1 | 1
): { start: Date; end: Date } {
  const s = dayjs(start)
  const e = dayjs(end)
  if (isFullCalendarMonth(start, end)) {
    const shifted = s.add(direction, 'month')
    return {
      start: shifted.startOf('month').toDate(),
      end: shifted.endOf('month').toDate(),
    }
  }
  if (isFullDayBounds(start, end)) {
    const daySpan = Math.max(
      e.startOf('day').diff(s.startOf('day'), 'day') + 1,
      1
    )
    const offset = direction * daySpan
    return {
      start: s.add(offset, 'day').startOf('day').toDate(),
      end: e.add(offset, 'day').endOf('day').toDate(),
    }
  }
  const spanMs = Math.max(end.getTime() - start.getTime(), 60_000)
  return {
    start: new Date(start.getTime() + direction * spanMs),
    end: new Date(end.getTime() + direction * spanMs),
  }
}

function resolveInitialMonth(
  start: Date | undefined,
  end: Date | undefined,
  numberOfMonths: number
): Date {
  const anchor = end ?? start ?? new Date()
  if (numberOfMonths === 2) {
    if (start && end && !dayjs(start).isSame(end, 'month')) {
      return dayjs(start).startOf('month').toDate()
    }
    if (dayjs(anchor).isSame(dayjs(), 'month')) {
      return dayjs(anchor).subtract(1, 'month').startOf('month').toDate()
    }
  }
  return dayjs(anchor).startOf('month').toDate()
}

export function CompactDateTimeRangePicker(
  props: CompactDateTimeRangePickerProps
) {
  const { t, i18n } = useTranslation()
  const isWide = useMediaQuery('(min-width: 768px)')
  const numberOfMonths = isWide ? 2 : 1
  const currentYear = new Date().getFullYear()
  const langKey = (i18n.resolvedLanguage ||
    i18n.language) as keyof typeof calendarLocales
  const calendarLocale = calendarLocales[langKey] ?? enUS

  const [open, setOpen] = useState(false)
  const [draftStart, setDraftStart] = useState(() => toInputValue(props.start))
  const [draftEnd, setDraftEnd] = useState(() => toInputValue(props.end))
  const [calendarRange, setCalendarRange] = useState<DateRange | undefined>(
    () =>
      props.start || props.end
        ? { from: props.start, to: props.end }
        : undefined
  )
  const [displayMonth, setDisplayMonth] = useState<Date>(() =>
    resolveInitialMonth(props.start, props.end, numberOfMonths)
  )

  const fullLabel = useMemo(() => {
    if (!props.start && !props.end) return t('Date Range')
    const startText = props.start
      ? dayjs(props.start).format('YYYY-MM-DD HH:mm:ss')
      : '-'
    const endText = props.end
      ? dayjs(props.end).format('YYYY-MM-DD HH:mm:ss')
      : '-'
    return `${startText} ~ ${endText}`
  }, [props.end, props.start, t])

  const desktopLabel = useMemo(() => {
    if (!props.start || !props.end) return fullLabel
    if (dayjs(props.start).isSame(props.end, 'day')) {
      return `${dayjs(props.start).format('YYYY-MM-DD HH:mm:ss')} ~ ${dayjs(props.end).format('HH:mm:ss')}`
    }
    return fullLabel
  }, [fullLabel, props.end, props.start])

  const mobileLabel = useMemo(() => {
    if (!props.start || !props.end) return fullLabel
    if (dayjs(props.start).isSame(props.end, 'day')) {
      return `${dayjs(props.start).format('MM/DD HH:mm:ss')}–${dayjs(props.end).format('HH:mm:ss')}`
    }
    return fullLabel
  }, [fullLabel, props.end, props.start])

  const activePreset = useMemo(
    () => detectCalendarPreset(props.start, props.end),
    [props.end, props.start]
  )

  const rollingPresets: Array<{ kind: RollingPreset; label: string }> = [
    { kind: '1h', label: t('Last 1 hour') },
    { kind: '6h', label: t('Last 6 hours') },
    { kind: '24h', label: t('24 Hours') },
  ]
  const calendarPresets: Array<{ kind: CalendarPreset; label: string }> = [
    { kind: 'today', label: t('Today') },
    { kind: 'yesterday', label: t('Yesterday') },
    { kind: '7d', label: t('7 Days') },
    { kind: 'week', label: t('This week') },
    { kind: '30d', label: t('30 Days') },
    { kind: 'month', label: t('Current month') },
  ]

  const activePresetLabel = activePreset
    ? calendarPresets.find((item) => item.kind === activePreset)?.label
    : undefined

  const parsedDraftStart = fromInputValue(draftStart)
  const parsedDraftEnd = fromInputValue(draftEnd)
  const isInvalidRange =
    parsedDraftStart != null &&
    parsedDraftEnd != null &&
    parsedDraftEnd.getTime() < parsedDraftStart.getTime()
  const isDraftFullDay =
    parsedDraftStart != null &&
    parsedDraftEnd != null &&
    isFullDayBounds(parsedDraftStart, parsedDraftEnd)

  const hasBothBounds = props.start != null && props.end != null
  const canStepNext = useMemo(() => {
    if (!props.start || !props.end) return false
    if (isFullDayBounds(props.start, props.end)) {
      return props.end.getTime() < dayjs().endOf('day').valueOf()
    }
    return props.end.getTime() < Date.now()
  }, [props.end, props.start])

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraftStart(toInputValue(props.start))
      setDraftEnd(toInputValue(props.end))
      setCalendarRange(
        props.start || props.end
          ? { from: props.start, to: props.end }
          : undefined
      )
      setDisplayMonth(
        resolveInitialMonth(props.start, props.end, numberOfMonths)
      )
    }
    setOpen(nextOpen)
  }

  const handleStep = (direction: -1 | 1) => {
    if (!props.start || !props.end) return
    const nextRange = stepDateRange(props.start, props.end, direction)
    setDraftStart(toInputValue(nextRange.start))
    setDraftEnd(toInputValue(nextRange.end))
    setCalendarRange({ from: nextRange.start, to: nextRange.end })
    props.onChange(nextRange)
  }

  const handleCalendarSelect = (
    _nextRange: DateRange | undefined,
    selectedDay: Date
  ) => {
    if (!selectedDay) return
    const anchorStart = calendarRange?.from
    if (!anchorStart || calendarRange?.to != null) {
      const dayStart = dayjs(selectedDay).startOf('day').toDate()
      const dayEnd = dayjs(selectedDay).endOf('day').toDate()
      setCalendarRange({ from: dayStart, to: undefined })
      setDraftStart(toInputValue(dayStart))
      setDraftEnd(toInputValue(dayEnd))
      return
    }
    const [firstDay, secondDay] =
      selectedDay.getTime() < anchorStart.getTime()
        ? [selectedDay, anchorStart]
        : [anchorStart, selectedDay]
    const rangeStart = dayjs(firstDay).startOf('day').toDate()
    const rangeEnd = dayjs(secondDay).endOf('day').toDate()
    setCalendarRange({ from: rangeStart, to: rangeEnd })
    setDraftStart(toInputValue(rangeStart))
    setDraftEnd(toInputValue(rangeEnd))
  }

  const handleDraftStartChange = (value: string) => {
    setDraftStart(value)
    const nextStart = fromInputValue(value)
    if (!nextStart) return
    setCalendarRange((prev) => ({
      from: nextStart,
      to: parsedDraftEnd ?? prev?.to,
    }))
    setDisplayMonth(dayjs(nextStart).startOf('month').toDate())
  }

  const handleDraftEndChange = (value: string) => {
    setDraftEnd(value)
    const nextEnd = fromInputValue(value)
    if (!nextEnd) return
    setCalendarRange((prev) => ({
      from: parsedDraftStart ?? prev?.from,
      to: nextEnd,
    }))
  }

  const handleSnapFullDay = () => {
    const startAnchor = parsedDraftStart ?? parsedDraftEnd
    const endAnchor = parsedDraftEnd ?? parsedDraftStart
    if (!startAnchor || !endAnchor) return
    const [first, second] =
      endAnchor.getTime() < startAnchor.getTime()
        ? [endAnchor, startAnchor]
        : [startAnchor, endAnchor]
    const nextStart = dayjs(first).startOf('day').toDate()
    const nextEnd = dayjs(second).endOf('day').toDate()
    setDraftStart(toInputValue(nextStart))
    setDraftEnd(toInputValue(nextEnd))
    setCalendarRange({ from: nextStart, to: nextEnd })
  }

  const applyDraft = () => {
    if (isInvalidRange) return
    props.onChange({
      start: parsedDraftStart,
      end: parsedDraftEnd,
    })
    setOpen(false)
  }

  const handleClear = () => {
    setDraftStart('')
    setDraftEnd('')
    setCalendarRange(undefined)
    props.onChange({ start: undefined, end: undefined })
    setOpen(false)
  }

  const applyPreset = (kind: DateRangePreset) => {
    const now = dayjs()
    const presets: Record<DateRangePreset, { start: Date; end: Date }> = {
      '1h': {
        start: now.subtract(1, 'hour').toDate(),
        end: now.toDate(),
      },
      '6h': {
        start: now.subtract(6, 'hour').toDate(),
        end: now.toDate(),
      },
      '24h': {
        start: now.subtract(24, 'hour').toDate(),
        end: now.toDate(),
      },
      today: {
        start: now.startOf('day').toDate(),
        end: now.endOf('day').toDate(),
      },
      yesterday: {
        start: now.subtract(1, 'day').startOf('day').toDate(),
        end: now.subtract(1, 'day').endOf('day').toDate(),
      },
      '7d': {
        start: now.subtract(6, 'day').startOf('day').toDate(),
        end: now.endOf('day').toDate(),
      },
      week: {
        start: now.startOf('week').toDate(),
        end: now.endOf('week').toDate(),
      },
      '30d': {
        start: now.subtract(29, 'day').startOf('day').toDate(),
        end: now.endOf('day').toDate(),
      },
      month: {
        start: now.startOf('month').toDate(),
        end: now.endOf('month').toDate(),
      },
    }
    const range = presets[kind]
    setDraftStart(toInputValue(range.start))
    setDraftEnd(toInputValue(range.end))
    setCalendarRange({ from: range.start, to: range.end })
    props.onChange(range)
    setOpen(false)
  }

  return (
    <div className={cn('flex w-full min-w-0 items-center', props.className)}>
      {hasBothBounds && (
        <Button
          type='button'
          variant='outline'
          size='icon'
          aria-label={t('Previous period')}
          title={t('Previous period')}
          onClick={() => handleStep(-1)}
          className='text-muted-foreground hover:text-foreground h-8 w-7 shrink-0 rounded-r-none border-r-0 px-0'
        >
          <ChevronLeft className='size-3.5' aria-hidden='true' />
        </Button>
      )}
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger
          render={
            <Button
              type='button'
              variant='outline'
              aria-label={fullLabel}
              className={cn(
                'h-8 min-w-0 flex-1 justify-start gap-1.5 px-2.5 text-sm leading-5 font-normal tabular-nums',
                hasBothBounds && 'rounded-none',
                !props.start && !props.end && 'text-muted-foreground'
              )}
            />
          }
        >
          <CalendarDays
            className='text-muted-foreground size-4 shrink-0'
            aria-hidden='true'
          />
          {activePresetLabel && (
            <span className='bg-primary/10 text-primary shrink-0 rounded px-1.5 py-0.5 text-[11px] leading-none font-medium'>
              {activePresetLabel}
            </span>
          )}
          <span className='hidden truncate sm:block'>{desktopLabel}</span>
          <span className='min-w-0 [overflow-wrap:anywhere] whitespace-normal sm:hidden'>
            {mobileLabel}
          </span>
        </PopoverTrigger>
        <PopoverContent
          align='start'
          className='max-h-[85dvh] w-[min(660px,calc(100vw-2rem))] overflow-y-auto p-3'
        >
          <div className='flex flex-col gap-3 md:flex-row'>
            <div className='border-border/70 flex flex-wrap gap-1 border-b pb-2.5 md:w-32 md:shrink-0 md:flex-col md:border-r md:border-b-0 md:pr-3 md:pb-0'>
              {rollingPresets.map((preset) => (
                <Button
                  key={preset.kind}
                  type='button'
                  variant='ghost'
                  size='sm'
                  className='h-7 justify-start px-2 text-xs font-normal'
                  onClick={() => applyPreset(preset.kind)}
                >
                  {preset.label}
                </Button>
              ))}
              <div className='border-border/70 my-1 hidden border-t md:block' />
              {calendarPresets.map((preset) => {
                const isActive = activePreset === preset.kind
                return (
                  <Button
                    key={preset.kind}
                    type='button'
                    variant={isActive ? 'secondary' : 'ghost'}
                    size='sm'
                    aria-pressed={isActive}
                    className={cn(
                      'h-7 justify-start px-2 text-xs',
                      isActive
                        ? 'bg-primary/10 text-primary hover:bg-primary/15 font-medium'
                        : 'font-normal'
                    )}
                    onClick={() => applyPreset(preset.kind)}
                  >
                    {preset.label}
                  </Button>
                )
              })}
            </div>

            <div className='flex min-w-0 flex-1 flex-col gap-3'>
              <div className='flex justify-center'>
                <Calendar
                  mode='range'
                  numberOfMonths={numberOfMonths}
                  captionLayout='dropdown'
                  locale={calendarLocale}
                  month={displayMonth}
                  onMonthChange={setDisplayMonth}
                  selected={calendarRange}
                  onSelect={handleCalendarSelect}
                  startMonth={new Date(currentYear - 10, 0)}
                  endMonth={new Date(currentYear + 1, 11)}
                  className='p-0'
                />
              </div>

              <div className='border-border/70 grid gap-2 border-t pt-2.5 sm:grid-cols-[1fr_auto_1fr] sm:items-end'>
                <div className='space-y-1'>
                  <div className='text-muted-foreground text-xs'>
                    {t('Start Time')}
                  </div>
                  <Input
                    type='datetime-local'
                    step={1}
                    value={draftStart}
                    aria-label={t('Start Time')}
                    aria-invalid={isInvalidRange || undefined}
                    onChange={(e) => handleDraftStartChange(e.target.value)}
                    className='h-8 text-xs leading-5 tabular-nums sm:text-sm'
                  />
                </div>
                <span className='text-muted-foreground hidden pb-2 text-xs sm:block'>
                  ~
                </span>
                <div className='space-y-1'>
                  <div className='text-muted-foreground text-xs'>
                    {t('End Time')}
                  </div>
                  <Input
                    type='datetime-local'
                    step={1}
                    value={draftEnd}
                    aria-label={t('End Time')}
                    aria-invalid={isInvalidRange || undefined}
                    onChange={(e) => handleDraftEndChange(e.target.value)}
                    className='h-8 text-xs leading-5 tabular-nums sm:text-sm'
                  />
                </div>
              </div>

              {isInvalidRange && (
                <p role='alert' className='text-destructive text-xs'>
                  {t('End time must be after start time.')}
                </p>
              )}

              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='flex items-center gap-1.5'>
                  <Button
                    type='button'
                    variant='ghost'
                    size='sm'
                    className='h-7 px-2 text-xs'
                    onClick={handleSnapFullDay}
                    disabled={
                      (!parsedDraftStart && !parsedDraftEnd) || isDraftFullDay
                    }
                  >
                    {t('Full day')}
                  </Button>
                  {props.clearable && (props.start || props.end) && (
                    <Button
                      type='button'
                      variant='ghost'
                      size='sm'
                      className='text-muted-foreground h-7 px-2 text-xs'
                      onClick={handleClear}
                    >
                      {t('Clear')}
                    </Button>
                  )}
                </div>
                <div className='flex items-center gap-1.5'>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    className='h-8'
                    onClick={() => setOpen(false)}
                  >
                    {t('Cancel')}
                  </Button>
                  <Button
                    type='button'
                    size='sm'
                    className='h-8'
                    onClick={applyDraft}
                    disabled={isInvalidRange}
                  >
                    {t('Confirm')}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </PopoverContent>
      </Popover>
      {hasBothBounds && (
        <Button
          type='button'
          variant='outline'
          size='icon'
          aria-label={t('Next period')}
          title={t('Next period')}
          disabled={!canStepNext}
          onClick={() => handleStep(1)}
          className='text-muted-foreground hover:text-foreground h-8 w-7 shrink-0 rounded-l-none border-l-0 px-0'
        >
          <ChevronRight className='size-3.5' aria-hidden='true' />
        </Button>
      )}
    </div>
  )
}
