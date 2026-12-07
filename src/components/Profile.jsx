/* Profile.jsx — logged-in customer page: account card, my bookings (upcoming + past), logout */
import { useEffect, useState } from 'react'
import { useLang } from '../i18n.js'
import { customer } from '../auth.js'
import { AddToCalendar } from '../gcal.jsx'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/* when the event starts; a booking without a date counts as upcoming */
const startOf = b => (b.date ? new Date(`${b.date}T${b.time || '00:00'}`) : null)

/* live "starts in" timer, ticking every second */
function Countdown({ to }) {
  const { t } = useLang()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const left = Math.max(0, to - now)
  const parts = [
    [Math.floor(left / 86400000), t('cd_days')],
    [Math.floor(left / 3600000) % 24, t('cd_hours')],
    [Math.floor(left / 60000) % 60, t('cd_mins')],
    [Math.floor(left / 1000) % 60, t('cd_secs')],
  ]
  return (
    <div className="countdown" aria-label={t('starts_in')}>
      <span className="cd-label">{t('starts_in')}</span>
      {parts.map(([n, label]) => (
        <div className="cd-part" key={label}><b>{String(n).padStart(2, '0')}</b><span>{label}</span></div>
      ))}
    </div>
  )
}

function BookingCard({ b, eventTypes, upcoming }) {
  const { t } = useLang()
  const start = startOf(b)
  const type = eventTypes.find(e => e.id === b.eventType)
  const typeName = type ? type.name : b.eventType
  return (
    <div className={'event-card booking-card' + (upcoming ? '' : ' past')}>
      <div className="event-date">
        {start
          ? <><b>{start.getDate()}</b><span>{MONTHS[start.getMonth()]} {start.getFullYear()}</span></>
          : <><b>—</b><span>TBC</span></>}
      </div>
      <div className="bk-body">
        <h3>{b.eventName || typeName}</h3>
        <div className="ev-meta">
          {b.eventName && typeName ? typeName + ' · ' : ''}
          {b.time ? b.time + ' · ' : ''}{b.venue ? b.venue + ' · ' : ''}{b.guests} pax · {t('ref_no')} {b.ref}
          {b.status === 'cancelled' && <span className="bk-status">{t('cancelled')}</span>}
        </div>
        {upcoming && start && b.status !== 'cancelled' && <Countdown to={start.getTime()} />}
        {upcoming && b.status !== 'cancelled' && (
          <AddToCalendar label={t('add_gcal')} className="bk-gcal" date={b.date} time={b.time} hours={b.duration}
            title={`${b.eventName || typeName || 'Booking'} – L'apprenti`} venue={b.venue} bookingRef={b.ref} guests={b.guests} />
        )}
      </div>
    </div>
  )
}

export default function Profile({ user, eventTypes, go, onLogout }) {
  const { t } = useLang()
  const [bookings, setBookings] = useState(null)   // null = still loading
  const [tab, setTab] = useState('upcoming')
  const [now] = useState(() => Date.now())          // split upcoming / past as of opening the page

  useEffect(() => {
    // the server reads who you are from your Supabase session, so you only get your own bookings
    customer.authFetch('/api/my-bookings')
      .then(r => r.json())
      .then(list => setBookings(Array.isArray(list) ? list : []))
      .catch(() => setBookings([]))
  }, [user.email])

  const list = bookings || []
  const upcoming = list.filter(b => !startOf(b) || startOf(b) >= now)
    .sort((a, b) => (startOf(a) || Infinity) - (startOf(b) || Infinity))
  const past = list.filter(b => startOf(b) && startOf(b) < now)
    .sort((a, b) => startOf(b) - startOf(a))
  const shown = tab === 'upcoming' ? upcoming : past

  const name = user.email.split('@')[0]
  return (
    <section className="page show" id="page-profile">
      <div className="section container profile">
        <div className="profile-card">
          <div className="avatar">{name.charAt(0).toUpperCase()}</div>
          <div className="profile-id">
            <h2>{name}</h2>
            <div className="profile-email">{user.email}</div>
            <span className="profile-type">{t('verified_acc')}</span>
          </div>
          <button className="btn btn-ghost profile-logout" onClick={onLogout}>{t('logout')}</button>
        </div>

        <div className="section-head" style={{ marginBottom: 28 }}>
          <h2>{t('my_bookings')}</h2>
        </div>
        <div className="menu-tabs">
          <button className={tab === 'upcoming' ? 'on' : ''} onClick={() => setTab('upcoming')}>{t('bk_upcoming')} ({upcoming.length})</button>
          <button className={tab === 'past' ? 'on' : ''} onClick={() => setTab('past')}>{t('bk_past')} ({past.length})</button>
        </div>

        {bookings === null
          ? <p className="bk-empty">…</p>
          : shown.length === 0
            ? (
              <div className="bk-empty">
                <p>{tab === 'upcoming' ? t('no_upcoming') : t('no_past')}</p>
                {tab === 'upcoming' && <button className="btn btn-solid" onClick={() => go('reservation')}>{t('book_now')}</button>}
              </div>
            )
            : (
              <div className="bookings-list">
                {shown.map(b => <BookingCard key={b.id || b.ref} b={b} eventTypes={eventTypes} upcoming={tab === 'upcoming'} />)}
              </div>
            )}
      </div>
    </section>
  )
}
