import { describe, expect, it } from 'vitest'
import type { Training } from '../types'
import { categorize, consistency, pipelineTotals, weekSeries } from './dashboard'

const rep = (date: string, over: Partial<Training> = {}): Training => ({
  id: date + Math.random(), date, title: 'x', detail: '', kind: 'drill', techniqueKey: 'metrics',
  status: 'done', xp: 1, focusReward: 1, source: 'auto', createdAt: date, completedAt: date, ...over,
})

describe('dashboard', () => {
  it('sorts reps into lines', () => {
    expect(categorize(rep('2026-12-07'))).toBe('product')
    expect(categorize(rep('2026-12-07', { techniqueKey: 'storytelling' }))).toBe('behavioral')
    expect(categorize(rep('2026-12-07', { kind: 'scout', techniqueKey: 'aiFluency' }))).toBe('admin')
    expect(categorize(rep('2026-12-07', { kind: 'reflect' }))).toBeNull()
  })

  it('builds running totals for this week and last week', () => {
    // 2026-12-10 is a Thursday
    const training = [rep('2026-12-07'), rep('2026-12-09'), rep('2026-12-01'), rep('2026-12-06'), rep('2026-12-08', { status: 'pending' })]
    const product = weekSeries(training, ['2026-12-08'], '2026-12-10')[1]
    expect(product.thisWeek).toEqual([1, 1, 2, 2])
    expect(product.lastWeek).toEqual([0, 1, 1, 1, 1, 1, 2])
    expect([product.now, product.lastSameDay, product.lastTotal, product.bestBefore]).toEqual([2, 1, 2, 2])
  })

  it('counts runs and compares months to date', () => {
    const c = consistency([rep('2026-11-02'), rep('2026-12-01'), rep('2026-12-02')], '2026-12-07', '2026-11-01')
    expect(c.longestRun).toBe(2)
    expect(c.activeDays).toBe(3)
    expect(c.monthChange).toBe(100)
    expect(c.days).toHaveLength(84)
  })

  it('totals the pipeline', () => {
    const t = pipelineTotals(
      { syncedAt: '', waiting: 20, interviewing: 2, offer: 0, closedNoScreen: 61, closedAfterScreen: 7, heardBack: 35, waitingOnReferral: 13, toApply: 82, passed: 59, appliedDates: ['2026-12-01', '2026-11-01'] },
      '2026-12-07',
    )
    expect([t.applied, t.screened, t.pct(t.screened), t.recent]).toEqual([90, 9, 10, 1])
  })
})
