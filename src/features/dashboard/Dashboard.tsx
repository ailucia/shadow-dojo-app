import { Link } from 'react-router-dom'
import { useDojo } from '../../store/dojo'
import { currentGateIndex, gatesOf, hasCampaign } from '../../domain/content/campaign'
import {
  DEFAULT_DAILY_FLOOR,
  consistency,
  pipelineTotals,
  repsPerDay,
  weekSeries,
  weekStart,
  addDays,
  weekdayIndex,
  type WeekSeries,
} from '../../domain/dashboard'
import { todayStr } from '../../lib/date'
import type { PipelineSummary } from '../../types'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const faint = { color: 'var(--ink-faint)' }
const dim = { color: 'var(--ink-dim)' }

export function Dashboard() {
  const dojo = useDojo((s) => s.dojo)
  const training = useDojo((s) => s.training)
  if (!dojo) return null

  const today = todayStr()
  const pipeline = dojo.pipeline
  const series = weekSeries(training, pipeline?.appliedDates ?? [], today)
  const todays = training.filter((t) => t.date === today)
  const doneToday = todays.filter((t) => t.status === 'done').length
  const dateLabel = new Date(today + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end gap-4">
        <div className="min-w-0" style={{ flex: '999 1 320px' }}>
          <div className="eyebrow">
            {dateLabel}
            {hasCampaign(dojo) && ` · Gate ${currentGateIndex(dojo) + 1} of ${gatesOf(dojo).length}`}
          </div>
          <h1 className="display text-3xl mt-1 mb-1">Your week in the dojo</h1>
          <div className="text-sm" style={faint}>
            {pipeline
              ? `Notion synced ${new Date(pipeline.syncedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
              : 'Notion not synced yet'}
          </div>
        </div>
        <div className="panel p-4 flex items-center gap-4" style={{ flex: '1 1 260px' }}>
          <div className="flex-1 min-w-0">
            <div className="text-xs" style={dim}>Today</div>
            <div className="text-xl font-extrabold mb-2">
              {doneToday} of {todays.length} reps
            </div>
            <div className="h-1.5 rounded" style={{ background: 'var(--panel-2)' }}>
              <div className="h-1.5 rounded" style={{ width: `${todays.length ? (doneToday / todays.length) * 100 : 0}%`, background: 'var(--ki-2)' }} />
            </div>
          </div>
          <Link to="/dojo" className="btn btn-sm whitespace-nowrap" style={{ background: 'var(--gold)', color: '#2a0c0c' }}>
            Open dojo →
          </Link>
        </div>
      </header>

      <section aria-label="This week at a glance" className="flex flex-wrap gap-3">
        {series.map((s) => (
          <StatCard key={s.key} s={s} unknown={s.key === 'applied' && !pipeline} />
        ))}
      </section>

      <div className="flex flex-wrap gap-4 items-stretch">
        <WeekChart series={series.filter((s) => pipeline || s.key !== 'applied')} today={today} />
        <Pipeline pipeline={pipeline} today={today} />
      </div>

      <ShowingUp />
    </div>
  )
}

function StatCard({ s, unknown }: { s: WeekSeries; unknown: boolean }) {
  const delta = s.now - s.lastTotal
  const newBest = s.bestBefore > 0 && s.now > s.bestBefore
  return (
    <div className="panel p-4" style={{ flex: '1 1 150px', borderColor: newBest ? 'var(--gold)' : undefined }}>
      <div className="text-xs flex items-center gap-2" style={dim}>
        <Swatch color={s.color} />
        {s.name}
      </div>
      <div className="text-3xl font-extrabold my-1">{unknown ? '—' : s.now}</div>
      {!unknown && (
        <>
          <div className="text-xs font-bold" style={{ color: delta > 0 ? 'var(--gold)' : 'var(--calm)' }}>
            {delta > 0 ? `+${delta} vs last week` : delta === 0 ? 'even with last week' : `${-delta} short of last week`}
          </div>
          <div className="text-xs mt-0.5" style={newBest ? { color: 'var(--gold)', fontWeight: 700 } : faint}>
            {newBest ? '★ New best week' : `Best week: ${Math.max(s.bestBefore, s.now)}`}
          </div>
        </>
      )}
    </div>
  )
}

function Swatch({ color }: { color: string }) {
  return <span aria-hidden="true" className="inline-block shrink-0" style={{ width: 10, height: 10, borderRadius: 3, background: color }} />
}

function WeekChart({ series, today }: { series: WeekSeries[]; today: string }) {
  const todayIdx = weekdayIndex(today)
  const dojo = useDojo((s) => s.dojo)
  const training = useDojo((s) => s.training)
  const floor = dojo?.dailyFloor ?? DEFAULT_DAILY_FLOOR
  const byDay = repsPerDay(training)
  const max = Math.ceil(Math.max(2, ...series.flatMap((s) => [s.now, s.lastTotal])) / 2) * 2
  const y = (v: number) => 100 - (v / max) * 92
  const points = (values: number[]) => values.map((v, i) => `${50 + i * 100},${y(v)}`).join(' ')
  const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round', vectorEffect: 'non-scaling-stroke' } as const
  const grid = { strokeWidth: 1, vectorEffect: 'non-scaling-stroke' } as const
  const summary = series.map((s) => `${s.name}: ${s.now} so far, ${s.lastSameDay} by this day last week`).join('. ')

  return (
    <section aria-label="This week vs last week" className="panel p-4 min-w-0" style={{ flex: '7 1 480px' }}>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-base font-extrabold m-0">This week vs last week</h2>
        <span className="text-xs" style={faint}>running total</span>
      </div>
      <ul className="flex flex-col gap-1.5 mt-3 list-none p-0">
        {series.map((s) => {
          const d = s.now - s.lastSameDay
          return (
            <li key={s.key} className="flex items-center gap-2 text-xs" style={dim}>
              <Swatch color={s.color} />
              {s.name}
              <span className="text-base font-extrabold" style={{ color: 'var(--ink)' }}>{s.now}</span>
              <span className="font-bold" style={{ color: d > 0 ? 'var(--gold)' : 'var(--calm)' }}>
                {d > 0 ? `+${d} vs last ${WEEKDAYS[todayIdx]}` : d === 0 ? `even with last ${WEEKDAYS[todayIdx]}` : `${-d} behind last ${WEEKDAYS[todayIdx]}`}
              </span>
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap gap-x-4 mt-2 text-[11px]" style={faint}>
        <span>━ this week</span>
        <span>┅ last week</span>
        <span><span style={{ color: 'var(--gold)' }}>◆</span> daily floor met ({floor} reps)</span>
      </div>
      <div className="flex gap-1.5 mt-3">
        <div aria-hidden="true" className="relative text-right text-[11px]" style={{ ...faint, width: 20, height: 210 }}>
          {[max, max / 2, 0].map((v) => (
            <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(v)}%` }}>{v}</span>
          ))}
        </div>
        <div className="flex-1 min-w-0">
          <div className="relative" style={{ height: 210 }}>
            <svg viewBox="0 0 700 100" preserveAspectRatio="none" width="100%" height="210" role="img" aria-label={summary} className="block overflow-visible">
              {[max, max / 2, 0].map((v) => (
                <line key={v} x1="0" x2="700" y1={y(v)} y2={y(v)} stroke="var(--line)" {...grid} />
              ))}
              {series.map((s) => (
                <polyline key={s.key} points={points(s.lastWeek)} stroke={s.color} strokeOpacity={0.6} strokeWidth={2} strokeDasharray="5 5" {...line} />
              ))}
              {series.map((s) => (
                <polyline key={s.key} points={points(s.thisWeek)} stroke={s.color} strokeWidth={3} {...line} />
              ))}
            </svg>
            {series.map((s) => (
              <div
                key={s.key}
                title={`${s.name}: ${s.now} this week, ${s.lastSameDay} by this day last week, ${s.lastTotal} all of last week`}
                className="absolute rounded-full"
                style={{ left: `${(50 + todayIdx * 100) / 7}%`, top: `${y(s.now)}%`, width: 11, height: 11, margin: '-5.5px 0 0 -5.5px', background: s.color, boxShadow: '0 0 0 2px var(--panel)' }}
              />
            ))}
          </div>
          <div className="grid grid-cols-7 mt-2 text-center text-[11px]" style={faint}>
            {WEEKDAYS.map((d, i) => (
              <span key={d} style={i === todayIdx ? { color: 'var(--ink)', fontWeight: 700 } : undefined}>{d}</span>
            ))}
            {WEEKDAYS.map((d, i) => {
              if (i > todayIdx) return <span key={d + 'f'} />
              const met = (byDay.get(addDays(weekStart(today), i)) ?? 0) >= floor
              const label = met ? 'Daily floor met' : i === todayIdx ? 'Today, in progress' : 'Daily floor missed'
              return (
                <span key={d + 'f'} title={label} aria-label={`${d}: ${label}`} style={met ? { color: 'var(--gold)' } : undefined}>
                  {met ? '◆' : i === todayIdx ? '…' : '◇'}
                </span>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}

function Pipeline({ pipeline: p, today }: { pipeline: PipelineSummary | undefined; today: string }) {
  const shell = (children: React.ReactNode) => (
    <section aria-label="Pipeline" className="panel p-4 min-w-0" style={{ flex: '5 1 340px' }}>
      <div className="flex items-baseline gap-2">
        <h2 className="text-base font-extrabold m-0">Pipeline</h2>
        <span className="text-xs" style={faint}>from Notion</span>
      </div>
      {children}
    </section>
  )
  if (!p) return shell(<p className="text-sm mt-3" style={dim}>No pipeline yet. Run /kata with your sensei, then click Sync sensei.</p>)

  const t = pipelineTotals(p, today)
  const parts = [
    { label: 'Waiting to hear', n: p.waiting, color: '#7fa8c9' },
    { label: 'Interviewing', n: p.interviewing, color: '#ffce4a' },
    ...(p.offer ? [{ label: 'Offer', n: p.offer, color: '#ff6a3d' }] : []),
  ]
  const closed = [
    { label: 'no screen', n: p.closedNoScreen, color: '#6b5a55' },
    { label: 'after a screen', n: p.closedAfterScreen, color: '#c4707a' },
  ]
  const row = (label: string, n: number | string, share: number | null, indent = 0, color?: string) => (
    <tr key={label} style={{ borderTop: '1px solid var(--line)' }}>
      <th scope="row" className="text-left font-normal py-1.5" style={{ paddingLeft: indent }}>
        <span className="flex items-center gap-2">
          {color && <Swatch color={color} />}
          {label}
        </span>
      </th>
      <td className="text-right">{n}</td>
      <td className="text-right" style={faint}>{share === null ? '—' : `${share}%`}</td>
    </tr>
  )

  return shell(
    <>
      <table className="w-full text-sm mt-2 border-collapse">
        <thead>
          <tr className="eyebrow">
            <th scope="col" className="text-left">Status</th>
            <th scope="col" className="text-right">Count</th>
            <th scope="col" className="text-right">Of applied</th>
          </tr>
        </thead>
        <tbody>
          {row('Applied to', t.applied, t.applied ? 100 : 0)}
          {parts.map((x) => row(x.label, x.n, t.pct(x.n), 14, x.color))}
          {row('Rejected or ghosted', t.closed, t.pct(t.closed), 14, '#6b5a55')}
          {closed.map((x) => row(x.label, x.n, t.pct(x.n), 30, x.color))}
          {row('Open for referral', p.waitingOnReferral, null)}
          {row('To apply · passed', `${p.toApply} · ${p.passed}`, null)}
        </tbody>
      </table>
      <div className="text-xs mt-3 mb-2" style={dim}>Status of {t.applied} applications</div>
      <div
        role="img"
        aria-label={[...parts, ...closed].map((x) => `${x.label}: ${t.pct(x.n)}%`).join(', ')}
        className="flex gap-0.5 rounded overflow-hidden"
        style={{ height: 14 }}
      >
        {[...parts, ...closed].filter((x) => x.n > 0).map((x) => (
          <div key={x.label} title={`${x.label}: ${x.n}`} style={{ flex: `${x.n} 0 0`, minWidth: 3, background: x.color }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-3 mt-3">
        <Stat value={`${t.pct(t.screened)}%`} label={`got a screen (${t.screened} of ${t.applied})`} />
        <Stat value={`${t.pct(p.heardBack)}%`} label="heard back" />
        <Stat value={`+${t.recent}`} label="applied, last 14 days" />
      </div>
    </>,
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <div className="text-2xl font-extrabold">{value}</div>
      <div className="text-xs" style={faint}>{label}</div>
    </div>
  )
}

const HEAT = ['var(--panel-2)', '#5a2a1c', '#a8461f', '#ff6a3d', '#ffce4a']
const heat = (n: number) => HEAT[n === 0 ? 0 : n < 3 ? 1 : n < 5 ? 2 : n < 7 ? 3 : 4]

function ShowingUp() {
  const dojo = useDojo((s) => s.dojo)
  const training = useDojo((s) => s.training)
  if (!dojo) return null
  const c = consistency(training, todayStr(), dojo.campaignStartDate ?? dojo.createdAt.slice(0, 10))
  return (
    <section aria-label="Showing up" className="panel p-4">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-base font-extrabold m-0">Showing up</h2>
        <span className="text-xs" style={faint}>reps per day, 12 weeks</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-14 gap-y-5 mt-3">
        <div className="min-w-0 flex flex-col gap-2" style={{ flex: '1 1 420px' }}>
          <div className="flex gap-2">
            <div aria-hidden="true" className="grid gap-1 text-[11px]" style={{ ...faint, gridTemplateRows: 'repeat(7, 14px)', lineHeight: '14px' }}>
              {['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((d, i) => <span key={i}>{d}</span>)}
            </div>
            <div role="img" aria-label={`${c.activeDays} active days of ${c.trackedDays}`} className="flex-1 min-w-0 grid grid-flow-col gap-1" style={{ gridTemplateRows: 'repeat(7, 14px)', gridAutoColumns: 'minmax(0, 1fr)' }}>
              {c.days.map((d) => (
                <div
                  key={d.date}
                  title={d.future ? 'still open' : `${d.date}: ${d.reps} reps`}
                  className="rounded-[3px]"
                  style={{ background: d.future ? 'transparent' : heat(d.reps), border: d.future ? '1px dashed var(--line)' : d.reps ? 'none' : '1px solid var(--line)' }}
                />
              ))}
            </div>
          </div>
          <div aria-hidden="true" className="flex items-center justify-end gap-1 text-[11px]" style={faint}>
            Less
            {HEAT.map((color) => <Swatch key={color} color={color} />)}
            More
          </div>
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-4">
          <Stat value={`${c.activeDays} of ${c.trackedDays}`} label="active days" />
          <Stat value={`${c.longestRun} days`} label="longest run" />
          <Stat value={c.monthChange === null ? '—' : `${c.monthChange > 0 ? '+' : ''}${c.monthChange}%`} label="reps vs last month to date" />
        </div>
      </div>
    </section>
  )
}
