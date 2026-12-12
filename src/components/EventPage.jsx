/* EventPage.jsx — one public event: poster, details, menu, and the seat reservation form */
import { useCallback, useEffect, useState } from 'react'
import { useLang } from '../i18n.js'
import { customer } from '../auth.js'
import { AddToCalendar } from '../gcal.jsx'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/* '2026-11-18' -> 'Wed, 18 Nov 2026'; '14:00' -> '2:00 pm' */
export const fmtDate = iso => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  return `${DAYS[new Date(y, m - 1, d).getDay()]}, ${d} ${MONTHS[m - 1]} ${y}`
}
export const fmtTime = hm => {
  if (!hm) return ''
  const [h, m] = hm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}
const menuLines = text => String(text || '').split('\n').map(l => l.trim()).filter(Boolean)
  .map(l => { const i = l.indexOf(':'); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : ['', l] })

export default function EventPage({ eventId, user, go, toast, openLogin, onReserved }) {
  const { lang, t } = useLang()
  const en = lang === 'en'
  const [ev, setEv] = useState(null)          // null = loading, false = not found
  const [form, setForm] = useState({ name: '', phone: '', email: '', guests: 1, dietary: '', payment: 'counter', agreed: false })
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)       // the saved booking
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    fetch('/api/events/' + encodeURIComponent(eventId))
      .then(r => (r.ok ? r.json() : false)).then(setEv).catch(() => setEv(false))
  }, [eventId])
  useEffect(load, [load])

  // fill the email from the signed-in account
  const email = form.email || user?.email || ''
  const set = patch => { setForm(f => ({ ...f, ...patch })); setError('') }

  if (ev === null) return <section className="page show"><div className="section container"><p className="bk-empty">…</p></div></section>
  if (ev === false) {
    return (
      <section className="page show"><div className="section container bk-empty">
        <p>{t('ev_not_found')}</p>
        <button className="btn" onClick={() => go('events')}>‹ {t('ev_back')}</button>
      </div></section>
    )
  }

  const max = Math.max(1, ev.seatsLeft)
  const total = (Number(ev.price) || 0) * form.guests
  const closedMsg = { over: t('ev_over'), deadline: t('ev_deadline_passed'), full: t('ev_full') }[ev.closed]

  const reserve = async () => {
    if (!user) { toast(t('ev_login_first')); openLogin(); return }
    if (!form.name.trim() || !form.phone.trim()) return setError(t('ev_need_name'))
    if (!EMAIL_RE.test(email)) return setError(en ? 'Enter a valid email, e.g. name@gmail.com' : 'Masukkan emel yang sah, cth. nama@gmail.com')
    if (!form.agreed) return setError(t('agree_needed'))
    setBusy(true)
    try {
      const res = await customer.authFetch(`/api/events/${ev.id}/reserve`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, email, payment: 'counter', agreePolicy: true }),   // the account comes from the Supabase session
      })
      if (res.status === 401) { toast(en ? 'Your session ended. Please sign in again.' : 'Sesi tamat. Sila log masuk semula.'); openLogin(); return }
      const json = await res.json()
      if (!res.ok) { setError(json.error || t('ev_failed')); load(); return }
      setDone(json.booking)
      load()            // refresh seats left on this page
      onReserved()      // ...and on the events list
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setError(en ? 'Could not reach the server' : 'Tidak dapat hubungi pelayan')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="page show" id="page-event">
      <div className="section container">
        <span className="chooser-back" onClick={() => go('events')}>‹ {t('ev_back')}</span>

        <div className="ev-layout">
          <div className="ev-main">
            {ev.poster && <img className="ev-poster" src={ev.poster} alt={ev.title} />}
            <div className="ev-card">
              <div className="ev-tags">
                {ev.organiser && <span className="ev-tag">{t('ev_by')} {ev.organiser}</span>}
                {!ev.closed && <span className={'ev-tag' + (ev.seatsLeft <= 10 ? ' warn' : '')}>{ev.seatsLeft} {t('ev_seats_left')}</span>}
              </div>
              <h2>{ev.title}</h2>
              <ul className="ev-facts">
                <li><span>{t('sm_date')}</span>{fmtDate(ev.date)}</li>
                <li><span>{t('ev_time')}</span>{fmtTime(ev.start)}{ev.end ? ' – ' + fmtTime(ev.end) : ''}</li>
                {ev.venue && <li><span>{t('ev_venue')}</span>{ev.venue}</li>}
                <li><span>{t('ev_price')}</span>RM{ev.price} {t('per_pax')}</li>
                {ev.deadline && <li><span>{t('ev_reserve_by')}</span>{fmtDate(ev.deadline.slice(0, 10))}, {fmtTime(ev.deadline.slice(11, 16))}</li>}
                {ev.contact && <li><span>{t('ev_contact')}</span>{ev.contact}</li>}
              </ul>
              {ev.description && <p className="ev-desc">{ev.description}</p>}
            </div>
            {menuLines(ev.menu).length > 0 && (
              <div className="ev-card">
                <h3>{t('ev_menu')}</h3>
                <dl className="ev-menu">
                  {menuLines(ev.menu).map(([course, dish], i) => (
                    <div key={i}>{course && <dt>{course}</dt>}<dd>{dish}</dd></div>
                  ))}
                </dl>
              </div>
            )}
          </div>

          <aside className="ev-card reserve-card">
            {done ? (
              <div className="ev-done">
                <h3>{t('ev_reserved')}</h3>
                <p>{done.guests} × RM{ev.price} = <b>RM{done.total}</b></p>
                <p className="ref">{t('ref_no')} <b>{done.ref}</b></p>
                <p className="pay-note">{t('pay_note')}</p>
                <p className="note">{t('ev_reserved_note')}</p>
                <AddToCalendar label={t('add_gcal')} className="btn btn-solid" date={ev.date} time={ev.start} end={ev.end}
                  title={ev.title} venue={ev.venue} bookingRef={done.ref} guests={done.guests} />
                <button className="btn btn-ghost" onClick={() => go('profile')}>{t('my_bookings')}</button>
                <button className="btn btn-ghost" onClick={() => go('events')}>{t('ev_back')}</button>
              </div>
            ) : closedMsg ? (
              <div className="ev-closed">
                <h3>{t('ev_closed')}</h3>
                <p>{closedMsg}</p>
                <button className="btn" onClick={() => go('events')}>{t('ev_back')}</button>
              </div>
            ) : (
              <>
                <h3>{t('ev_reserve_title')}</h3>
                {!user && <p className="note ev-login-note">{t('ev_login_note')}</p>}
                <div className="field"><label>{t('f_name')}</label><input value={form.name} onChange={e => set({ name: e.target.value })} /></div>
                <div className="field"><label>{t('f_phone')}</label><input type="tel" value={form.phone} placeholder="012-345 6789" onChange={e => set({ phone: e.target.value })} /></div>
                <div className="field"><label>{t('f_email')}</label><input type="email" value={email} placeholder="you@email.com" onChange={e => set({ email: e.target.value })} /></div>
                <div className="field"><label>{t('sm_guests')}</label>
                  <div className="stepper">
                    <button type="button" aria-label="−" onClick={() => set({ guests: Math.max(1, form.guests - 1) })}>−</button>
                    <b>{form.guests}</b>
                    <button type="button" aria-label="+" onClick={() => set({ guests: Math.min(max, form.guests + 1) })}>+</button>
                    <span>{t('ev_max')} {ev.seatsLeft}</span>
                  </div>
                </div>
                <div className="field"><label>{t('ev_dietary')}</label><input value={form.dietary} placeholder={t('ev_dietary_ph')} onChange={e => set({ dietary: e.target.value })} /></div>
                <div className="field"><label>{t('st_payment')}</label>
                  <p className="ev-pay-note">{t('pay_at_restaurant_d')}</p>
                </div>
                <div className="ev-total"><span>{form.guests} × RM{ev.price}</span><b>RM{total}</b></div>
                <label className="policy-check">
                  <input type="checkbox" checked={form.agreed} onChange={e => set({ agreed: e.target.checked })} />
                  <span>{t('agree_policy')}</span>
                </label>
                {error && <p className="ev-error">{error}</p>}
                <button className="btn btn-solid ev-submit" disabled={busy || (user && !form.agreed)} onClick={reserve}>{user ? t('ev_confirm') : t('ev_login_confirm')}</button>
                <p className="note">{t('ev_reminder_note')}</p>
              </>
            )}
          </aside>
        </div>
      </div>
    </section>
  )
}
