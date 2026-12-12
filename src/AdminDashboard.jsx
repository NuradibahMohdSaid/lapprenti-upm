/* AdminDashboard.jsx — the admin "Dashboard" page: stat cards, today's reservations,
   things that need attention, charts and chatbot insights. All data comes from one call:
   GET /api/admin/dashboard?range=today|week|month  (server/dashboard.js) */
import { useCallback, useEffect, useState } from 'react'
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  PieChart, Pie, Cell, BarChart, Bar, LabelList,
} from 'recharts'

const RANGES = [['today', 'Today'], ['week', 'This Week'], ['month', 'This Month']]
const C = { maroon: '#4a1b20', brass: '#bd9a4e', brassDeep: '#9c7c38', line: '#e2d8c4', muted: '#6e6a5c' }
const STATUS_COLOR = { confirmed: '#2e7d4f', cancelled: '#b05a4e' }
const rm = n => 'RM ' + Math.round(n || 0).toLocaleString('en-MY')
const shortDate = iso => new Date(iso + 'T00:00:00').toLocaleDateString('en-MY', { day: 'numeric', month: 'short' })
const ago = at => {
  const m = Math.round((Date.now() - new Date(at).getTime()) / 60000)
  if (m < 60) return `${Math.max(m, 1)} min ago`
  if (m < 1440) return `${Math.round(m / 60)} h ago`
  return `${Math.round(m / 1440)} d ago`
}
const time12 = t => {
  if (!t) return '—'
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

export default function AdminDashboard({ api, go }) {
  const [range, setRange] = useState(() => localStorage.getItem('dashRange') || 'week')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api('/api/admin/dashboard?range=' + range)
      const j = await res.json()
      if (!res.ok) throw new Error(j.error || 'Could not load the dashboard')
      setData(j); setError('')
    } catch (e) { setError(e.message) }
    setLoading(false)
  }, [api, range])

  useEffect(() => { load() }, [load])
  useEffect(() => { localStorage.setItem('dashRange', range) }, [range])
  // refresh when staff come back to the tab
  useEffect(() => {
    const onShow = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])

  const vs = data?.compareTo || 'last week'
  return (
    <div className={'dash' + (loading ? ' is-loading' : '')}>
      <div className="dash-bar">
        <div className="seg" role="tablist" aria-label="Period">
          {RANGES.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={range === k} className={range === k ? 'on' : ''} onClick={() => setRange(k)}>{label}</button>
          ))}
        </div>
        <button className="btn btn-xs" onClick={load}>{loading ? 'Loading…' : 'Refresh'}</button>
      </div>

      {error && <div className="panel dash-error">{error} <button className="btn btn-xs" onClick={load}>Try again</button></div>}

      {data && <>
        {/* ---- stat cards ---- */}
        <div className="stats dash-stats">
          <StatCard label="New Bookings" value={data.stats.bookings.value} s={data.stats.bookings} vs={vs} onClick={() => go('bookings')} />
          <StatCard label="Expected Revenue" value={rm(data.stats.revenue.value)} s={data.stats.revenue} vs={vs} onClick={() => go('bookings')}
            hint="Paid at the restaurant on the event day" />
          <StatCard label="Chatbot Questions" value={data.stats.questions.value} s={data.stats.questions} vs={vs} onClick={() => go('inquiries')} />
          <StatCard label="Contact Messages" value={data.stats.messages.value} s={data.stats.messages} vs={vs} onClick={() => go('messages')} />
        </div>

        {/* ---- today + needs attention ---- */}
        <div className="dash-grid wide-left">
          <div className="panel">
            <h3>Today’s Reservations <small className="dash-sub">{new Date(data.today + 'T00:00:00').toLocaleDateString('en-MY', { weekday: 'long', day: 'numeric', month: 'long' })}</small></h3>
            {data.todayList.length ? (
              <ul className="today-list">
                {data.todayList.map(b => (
                  <li key={b.id} onClick={() => go('bookings')}>
                    <span className="tl-time">{time12(b.time)}</span>
                    <span className="tl-main"><b>{b.title}</b>
                      <small>{b.name || b.ref}{b.phone && <> · <a href={'tel:' + b.phone.replace(/[^\d+]/g, '')} onClick={e => e.stopPropagation()}>{b.phone}</a></>}</small>
                      <small>{b.ref} · {b.type}</small></span>
                    <span className="tl-guests">{b.guests} pax</span>
                    <span className={'pill ' + b.status}>{b.status}</span>
                  </li>
                ))}
              </ul>
            ) : <Empty>No reservations today.</Empty>}
          </div>

          <div className="panel attention">
            <h3>Needs Attention</h3>
            <AttentionGroup title="Menu to confirm with customer" count={data.attention.menu?.count || 0} onOpen={() => go('bookings')} empty="Every chef's-menu booking has its menu agreed.">
              {(data.attention.menu?.items || []).slice(0, 3).map(b => (
                <li key={b.id} className={b.confirmBy <= data.today ? 'overdue' : ''} title={b.pkg}><b>{b.title || b.ref}</b> · {b.guests} pax
                  <small>{b.confirmBy <= data.today ? 'Overdue: ' : 'Confirm by '}{shortDate(b.confirmBy)} · event {shortDate(b.date)}{b.name ? ' · ' + b.name : ''}
                    {b.phone && <> · <a href={'tel:' + b.phone.replace(/[^\d+]/g, '')}>{b.phone}</a></>}</small>
                </li>
              ))}
            </AttentionGroup>
            <AttentionGroup title="Coming up (next 3 days)" count={data.attention.upcoming.count} onOpen={() => go('bookings')} empty="No bookings in the next 3 days." calm>
              {data.attention.upcoming.items.slice(0, 3).map(b => (
                <li key={b.id}><b>{b.title || b.ref}</b> · {b.guests} pax
                  <small>{shortDate(b.date)} {b.time ? '· ' + time12(b.time) : ''}{b.name ? ' · ' + b.name : ''}
                    {b.phone && <> · <a href={'tel:' + b.phone.replace(/[^\d+]/g, '')}>{b.phone}</a></>}</small>
                </li>
              ))}
            </AttentionGroup>
            <AttentionGroup title="Unread messages" count={data.attention.messages.count} onOpen={() => go('messages')} empty="All Contact Us messages replied.">
              {data.attention.messages.items.slice(0, 3).map(m => <li key={m.id}><b>{m.name}</b> {m.text}<small>{ago(m.at)}</small></li>)}
            </AttentionGroup>
            <AttentionGroup title="Unanswered questions" count={data.attention.inquiries.count} onOpen={() => go('inquiries')} empty="Léa answered every question.">
              {data.attention.inquiries.items.slice(0, 3).map(q => <li key={q.id}>“{q.question}”<small>{ago(q.at)}</small></li>)}
            </AttentionGroup>
          </div>
        </div>

        {/* ---- charts ---- */}
        <div className="dash-grid wide-left">
          <div className="panel">
            <h3>Bookings Trend <small className="dash-sub">last {data.charts.trendDays} days · by date booked</small></h3>
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.charts.trend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={C.brass} stopOpacity={0.45} />
                      <stop offset="100%" stopColor={C.brass} stopOpacity={0.03} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={C.line} strokeDasharray="3 4" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11, fill: C.muted }} axisLine={false} tickLine={false}
                    interval={data.charts.trendDays > 7 ? 4 : 0} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: C.muted }} axisLine={false} tickLine={false} />
                  <Tooltip content={<TrendTip />} cursor={{ stroke: C.brass, strokeDasharray: '3 3' }} />
                  <Area type="monotone" dataKey="bookings" stroke={C.maroon} strokeWidth={2} fill="url(#trendFill)"
                    dot={data.charts.trendDays > 7 ? false : { r: 2.5, fill: C.maroon }} activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="panel">
            <h3>Booking Status</h3>
            {data.charts.status.some(s => s.count) ? (
              <div className="donut-wrap">
                <div className="chart-box small">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={data.charts.status.filter(s => s.count)} dataKey="count" nameKey="status" innerRadius="62%" outerRadius="92%" paddingAngle={2} stroke="none">
                        {data.charts.status.filter(s => s.count).map(s => <Cell key={s.status} fill={STATUS_COLOR[s.status]} />)}
                      </Pie>
                      <Tooltip formatter={(v, n) => [v + ' booking' + (v === 1 ? '' : 's'), n]} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="donut-center"><b>{data.charts.status.reduce((n, s) => n + s.count, 0)}</b><span>bookings</span></div>
                </div>
                <ul className="legend">
                  {data.charts.status.map(s => <li key={s.status}><i style={{ background: STATUS_COLOR[s.status] }} />{s.status}<b>{s.count}</b></li>)}
                </ul>
              </div>
            ) : <Empty>No bookings in this period.</Empty>}
          </div>
        </div>

        <div className="dash-grid halves">
          <div className="panel">
            <h3>Popular Packages <small className="dash-sub">bookings in this period</small></h3>
            {data.charts.packages.length ? (
              <div className="chart-box" style={{ height: Math.max(150, data.charts.packages.length * 52) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.packages} layout="vertical" margin={{ top: 0, right: 40, left: 4, bottom: 0 }}>
                    <XAxis type="number" hide allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={92} tick={{ fontSize: 12, fill: C.maroon }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v, n, p) => [`${v} booking${v === 1 ? '' : 's'} · ${rm(p.payload.revenue)}`, 'Booked']} cursor={{ fill: '#f6efd9' }} />
                    <Bar dataKey="bookings" fill={C.brass} radius={[0, 6, 6, 0]} barSize={22}>
                      <LabelList dataKey="bookings" position="right" style={{ fontSize: 12, fill: C.maroon }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <Empty>No package bookings in this period.</Empty>}
          </div>

          <div className="panel">
            <h3>Chatbot Insights
              <small className="dash-sub">{data.chatbot.total} question{data.chatbot.total === 1 ? '' : 's'}{data.chatbot.answeredRate !== null ? ` · ${data.chatbot.answeredRate}% answered` : ''}</small>
            </h3>
            <div className="insights">
              <div>
                <h5>Top questions</h5>
                {data.chatbot.topQuestions.length ? (
                  <ol className="top-q">
                    {data.chatbot.topQuestions.map(q => (
                      <li key={q.question}>
                        <span className="q-text">{q.question}</span>
                        <span className="q-bar"><i style={{ width: `${(q.count / data.chatbot.topQuestions[0].count) * 100}%` }} /></span>
                        <b>{q.count}</b>
                      </li>
                    ))}
                  </ol>
                ) : <Empty>No questions in this period.</Empty>}
              </div>
              <div>
                <h5>Couldn’t answer {data.chatbot.unansweredCount ? <span className="pill cancelled">{data.chatbot.unansweredCount}</span> : null}</h5>
                {data.chatbot.unanswered.length ? (
                  <ul className="missed-q">
                    {data.chatbot.unanswered.map(q => <li key={q.id}>“{q.question}”<small>{ago(q.at)}{q.handled ? ' · followed up' : ''}</small></li>)}
                  </ul>
                ) : <Empty>Léa answered everything.</Empty>}
                <button className="btn btn-xs" onClick={() => go('faq')}>Add to Chatbot Knowledge</button>
              </div>
            </div>
          </div>
        </div>
      </>}
    </div>
  )
}

function StatCard({ label, value, s, vs, onClick, hint }) {
  const up = s.change > 0, down = s.change < 0
  const cls = s.change === null ? 'new' : up ? 'up' : down ? 'down' : 'flat'
  const text = s.change === null ? 'New' : `${up ? '▲' : down ? '▼' : '–'} ${Math.abs(s.change)}%`
  return (
    <button type="button" className="stat stat-link" onClick={onClick} title={hint || 'Open ' + label}>
      <span className="stat-label">{label}</span>
      <b>{value}</b>
      <span className="stat-cmp"><em className={'delta ' + cls}>{text}</em> vs {vs}</span>
      <span className="stat-go" aria-hidden="true">→</span>
    </button>
  )
}

function AttentionGroup({ title, count, onOpen, empty, children, calm }) {
  // calm: an information list (upcoming bookings), so no red "needs action" badge
  return (
    <div className={'att-group' + (count ? ' has' : '') + (calm ? ' calm' : '')}>
      <button type="button" className="att-head" onClick={onOpen}>
        <span>{title}</span><b className="att-count">{count}</b><span className="att-go">View →</span>
      </button>
      {count ? <ul className="att-list">{children}</ul> : <p className="att-empty">{empty}</p>}
    </div>
  )
}

function TrendTip({ active, payload }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="chart-tip">
      <b>{new Date(p.date + 'T00:00:00').toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short' })}</b>
      <span>{p.bookings} booking{p.bookings === 1 ? '' : 's'}</span>
      <span>{rm(p.revenue)} expected</span>
    </div>
  )
}

const Empty = ({ children }) => <p className="dash-empty">{children}</p>
