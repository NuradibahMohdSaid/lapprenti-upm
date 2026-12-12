/* DateTimePicker.jsx — reservation "when": a month calendar that shows which days are free,
   plus simple time-slot buttons instead of the browser's date/time boxes */
import { useEffect, useState } from 'react'
import { useLang } from '../i18n.js'
import { fmtDate, fmtTime } from './EventPage.jsx'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MONTHS_BM = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember']
const pad = n => String(n).padStart(2, '0')
const isoOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`

/* ---------- month calendar ---------- */
export function DateCalendar({ value, onChange, onInfo }) {
  const { lang, t } = useLang()
  const en = lang === 'en'
  const now = new Date()
  const todayIso = isoOf(now.getFullYear(), now.getMonth(), now.getDate())

  // open on the chosen date's month, otherwise this month
  const startOf = v => (v ? { y: +v.slice(0, 4), m: +v.slice(5, 7) - 1 } : { y: now.getFullYear(), m: now.getMonth() })
  const [cal, setCal] = useState(() => startOf(value))
  const [avail, setAvail] = useState({})
  const [notes, setNotes] = useState({})   // staff reasons, e.g. "Emergency closing"
  const [notice, setNotice] = useState(14)  // days of notice a booking needs (staff rule: 2 weeks)
  const soonIso = (() => { const d = new Date(); d.setDate(d.getDate() + notice); return isoOf(d.getFullYear(), d.getMonth(), d.getDate()) })()

  // a date picked elsewhere (e.g. the "See availability" pop-up) jumps the calendar there
  useEffect(() => { if (value) setCal(startOf(value)) }, [value]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true
    fetch(`/api/availability?year=${cal.y}&month=${cal.m}&details=1`)
      .then(r => r.json()).then(j => {
        if (!alive) return
        const ok = j && !j.error
        setAvail(ok ? j.days || {} : {})
        setNotes(ok ? j.notes || {} : {})
        if (ok && j.noticeDays >= 0) setNotice(j.noticeDays)
        if (ok && onInfo) onInfo(j)   // hall hours + part-day closures, for the time slots
      })
      .catch(() => { if (alive) { setAvail({}); setNotes({}) } })
    return () => { alive = false }
  }, [cal]) // eslint-disable-line react-hooks/exhaustive-deps

  const move = n => setCal(c => { const d = new Date(c.y, c.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() } })
  const isThisMonth = cal.y === now.getFullYear() && cal.m === now.getMonth()

  const { y, m } = cal
  const first = new Date(y, m, 1).getDay()
  const days = new Date(y, m + 1, 0).getDate()
  const dow = en ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['Ahd', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab']
  const label = { booked: en ? 'Full' : 'Penuh', pending: en ? 'Pending' : 'Menunggu', closed: en ? 'Closed' : 'Tutup', soon: en ? 'Too soon' : 'Terlalu awal' }

  const cells = []
  for (let i = 0; i < first; i++) cells.push(<div className="dc-cell blank" key={'b' + i} />)
  for (let d = 1; d <= days; d++) {
    const iso = isoOf(y, m, d)
    const past = iso < todayIso
    const soon = !past && iso < soonIso   // under 2 weeks away: can't be booked online
    const status = past ? 'past' : soon ? 'soon' : (avail[iso] || 'available')
    const canPick = !past && !soon && status !== 'booked' && status !== 'closed'
    const tip = status === 'soon' ? t('soon_tip')
      : status === 'booked' ? (en ? 'Fully booked' : 'Penuh')
      : status === 'closed' ? (en ? 'Closed' : 'Tutup') + (notes[iso] ? ': ' + notes[iso] : '')
      : notes[iso] || undefined
    const cls = ['dc-cell', status, iso === value && 'sel', iso === todayIso && 'today'].filter(Boolean).join(' ')
    cells.push(
      <button type="button" key={d} className={cls} disabled={!canPick} onClick={() => onChange(iso)}
        title={tip}>
        <span className="dc-num">{d}</span>
        {label[status] && <span className="dc-tag">{label[status]}</span>}
      </button>
    )
  }

  return (
    <div className="date-cal">
      <div className="dc-head">
        <h4>{(en ? MONTHS : MONTHS_BM)[m]} {y}</h4>
        <div className="dc-nav">
          <button type="button" className="dc-today" disabled={isThisMonth} onClick={() => setCal(startOf(''))}>{en ? 'Today' : 'Hari ini'}</button>
          <button type="button" aria-label="Previous month" disabled={isThisMonth} onClick={() => move(-1)}>‹</button>
          <button type="button" aria-label="Next month" onClick={() => move(1)}>›</button>
        </div>
      </div>
      <div className="dc-grid">
        {dow.map(d => <div className="dc-dow" key={d}>{d}</div>)}
        {cells}
      </div>
      <div className="cal-legend dc-legend">
        <span><i className="lg-avail"></i>{t('lg_avail')}</span>
        <span><i className="lg-pending"></i>{t('lg_pending')}</span>
        <span><i className="lg-booked"></i>{t('lg_booked')}</span>
        <span><i className="lg-closed"></i>{t('lg_closed')}</span>
        <span><i className="lg-soon"></i>{t('lg_soon')}</span>
      </div>
      <p className="dc-soon-note">{t('soon_note')}</p>
      {value && notes[value] && <p className="dc-note">{fmtDate(value)}: {notes[value]}</p>}
    </div>
  )
}

/* ---------- time slots: 8:00 am – 10:00 pm, every 30 minutes ---------- */
const SLOTS = []
for (let h = 8; h <= 22; h++) for (const mm of [0, 30]) if (!(h === 22 && mm)) SLOTS.push(`${pad(h)}:${pad(mm)}`)
const GROUPS = [
  ['morning', s => s < '12:00'],
  ['afternoon', s => s >= '12:00' && s < '17:00'],
  ['evening', s => s >= '17:00'],
]

/* why a start time can't be picked on that day ('' = it can) */
export function slotProblem(s, info, date) {
  if (!info) return ''
  if (info.openFrom && s < info.openFrom) return 'early'
  if (info.openTo && s > info.openTo) return 'late'
  const b = date && info.blocks && info.blocks[date]
  if (b && s >= b[0] && s < b[1]) return 'blocked'
  return ''
}

export function TimeSlots({ value, onChange, info, date }) {
  const { lang } = useLang()
  const en = lang === 'en'
  const names = en
    ? { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' }
    : { morning: 'Pagi', afternoon: 'Tengah hari', evening: 'Petang / Malam' }
  return (
    <div className="time-slots">
      {GROUPS.map(([key, test]) => (
        <div className="ts-group" key={key}>
          <div className="ts-label">{names[key]}</div>
          <div className="ts-grid">
            {SLOTS.filter(test).map(s => {
              const no = slotProblem(s, info, date)
              return (
                <button type="button" key={s} className={s === value ? 'on' : ''} disabled={!!no}
                  title={no === 'blocked' ? (en ? 'Not available on this day' : 'Tidak tersedia pada hari ini') : no ? (en ? 'Outside hall hours' : 'Di luar waktu dewan') : undefined}
                  onClick={() => onChange(s)}>{fmtTime(s)}</button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

/* ---------- date + time together, with a summary line ---------- */
export default function DateTimePicker({ date, time, onDate, onTime }) {
  const { lang, t } = useLang()
  const en = lang === 'en'
  const [info, setInfo] = useState(null)   // hall hours + part-day closures from the server
  // a start time that isn't allowed on the newly picked day is cleared, so it can't be booked by mistake
  useEffect(() => { if (time && slotProblem(time, info, date)) onTime('') }, [date, info]) // eslint-disable-line react-hooks/exhaustive-deps
  const block = date && info && info.blocks && info.blocks[date]
  return (
    <div className="when-picker">
      <div className="when-col">
        <label>{t('f_date')}</label>
        <DateCalendar value={date} onChange={onDate} onInfo={setInfo} />
      </div>
      <div className="when-col">
        <label>{t('f_time')}</label>
        <TimeSlots value={time} onChange={onTime} info={info} date={date} />
        {block && <p className="dc-note">{en ? `No events can start ${fmtTime(block[0])} – ${fmtTime(block[1])} on this day.` : `Tiada acara boleh bermula ${fmtTime(block[0])} – ${fmtTime(block[1])} pada hari ini.`}</p>}
        <div className={'when-summary' + (date && time ? ' ok' : '')}>
          {date || time
            ? <>{date ? fmtDate(date) : (en ? 'Pick a date' : 'Pilih tarikh')} · {time ? fmtTime(time) : (en ? 'pick a time' : 'pilih masa')}</>
            : (en ? 'Pick a date and a start time' : 'Pilih tarikh dan masa mula')}
        </div>
      </div>
    </div>
  )
}
