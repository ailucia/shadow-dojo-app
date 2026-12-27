import type { PipelineSummary, Training } from '../types'

export const DEFAULT_DAILY_FLOOR = 3
export const HEATMAP_WEEKS = 12

export type SeriesKey = 'applied' | 'product' | 'behavioral' | 'admin'

export const SERIES: { key: SeriesKey; name: string; color: string }[] = [
  { key: 'applied', name: 'Roles applied', color: '#ffce4a' },
  { key: 'product', name: 'Product questions', color: '#ff6a3d' },
  { key: 'behavioral', name: 'Behavioral', color: '#c9a0f0' },
  { key: 'admin', name: 'Admin tasks', color: '#5b8db8' },
]

/** Which line a finished rep counts toward. Reflections and recovery count only in the heatmap. */
export function categorize(t: Training): Exclude<SeriesKey, 'applied'> | null {
  if (t.kind === 'outreach' || t.kind === 'scout') return 'admin'
  if (t.kind !== 'drill' && t.kind !== 'spar') return null
  return t.techniqueKey === 'behavioral' || t.techniqueKey === 'storytelling' ? 'behavioral' : 'product'
}

// Dates are YYYY-MM-DD; arithmetic runs in UTC so DST can't shift a day.
export function addDays(date: string, n: number): string {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
/** 0 = Monday … 6 = Sunday */
export function weekdayIndex(date: string): number {
  return (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7
}
export function weekStart(date: string): string {
  return addDays(date, -weekdayIndex(date))
}

function tally(dates: string[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const d of dates) m.set(d, (m.get(d) ?? 0) + 1)
  return m
}

export interface WeekSeries {
  key: SeriesKey
  name: string
  color: string
  thisWeek: number[] // running total, Monday through today
  lastWeek: number[] // running total, Monday through Sunday
  now: number
  lastTotal: number
  lastSameDay: number
  bestBefore: number // best earlier week
}

export function weekSeries(training: Training[], appliedDates: string[], today: string): WeekSeries[] {
  const monday = weekStart(today)
  const lastMonday = addDays(monday, -7)
  const done = training.filter((t) => t.status === 'done')

  return SERIES.map((s) => {
    const dates = s.key === 'applied' ? appliedDates : done.filter((t) => categorize(t) === s.key).map((t) => t.date)
    const byDay = tally(dates)
    const running = (from: string, days: number) => {
      let sum = 0
      return Array.from({ length: days }, (_, i) => (sum += byDay.get(addDays(from, i)) ?? 0))
    }
    const thisWeek = running(monday, weekdayIndex(today) + 1)
    const lastWeek = running(lastMonday, 7)
    const earlier = tally(dates.filter((d) => d < monday).map(weekStart))
    return {
      ...s,
      thisWeek,
      lastWeek,
      now: thisWeek[thisWeek.length - 1],
      lastTotal: lastWeek[6],
      lastSameDay: lastWeek[weekdayIndex(today)],
      bestBefore: Math.max(0, ...earlier.values()),
    }
  })
}

export function repsPerDay(training: Training[]): Map<string, number> {
  return tally(training.filter((t) => t.status === 'done').map((t) => t.date))
}

export interface Consistency {
  days: { date: string; reps: number; future: boolean }[] // 12 weeks, Monday first
  activeDays: number
  trackedDays: number
  longestRun: number
  monthChange: number | null // % vs last month through the same day; null without a baseline
}

export function consistency(training: Training[], today: string, since: string): Consistency {
  const byDay = repsPerDay(training)
  const start = addDays(weekStart(today), -7 * (HEATMAP_WEEKS - 1))
  const days = Array.from({ length: 7 * HEATMAP_WEEKS }, (_, i) => {
    const date = addDays(start, i)
    return { date, reps: byDay.get(date) ?? 0, future: date > today }
  })
  let activeDays = 0
  let trackedDays = 0
  let longestRun = 0
  let run = 0
  for (const d of days) {
    if (d.future || (d.date < since && d.reps === 0)) continue
    trackedDays++
    run = d.reps > 0 ? run + 1 : 0
    if (d.reps > 0) activeDays++
    longestRun = Math.max(longestRun, run)
  }

  const day = Number(today.slice(8))
  const prevMonth = addDays(today.slice(0, 8) + '01', -1).slice(0, 7)
  let current = 0
  let previous = 0
  for (const [date, n] of byDay) {
    if (date.startsWith(today.slice(0, 7)) && date <= today) current += n
    if (date.startsWith(prevMonth) && Number(date.slice(8)) <= day) previous += n
  }
  const monthChange = previous ? Math.round(((current - previous) / previous) * 100) : null
  return { days, activeDays, trackedDays, longestRun, monthChange }
}

export function pipelineTotals(p: PipelineSummary, today: string) {
  const closed = p.closedNoScreen + p.closedAfterScreen
  const applied = p.waiting + p.interviewing + p.offer + closed
  const screened = p.interviewing + p.offer + p.closedAfterScreen
  const pct = (n: number) => (applied ? Math.round((n / applied) * 100) : 0)
  const since = addDays(today, -13)
  return { applied, closed, screened, pct, recent: p.appliedDates.filter((d) => d >= since && d <= today).length }
}
