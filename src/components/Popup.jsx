/* Popup.jsx — modal windows: login (OTP), availability calendar, AI menu recommendation */
import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n.js'
import { customer, staff } from '../auth.js'

/* name@domain.tld — no spaces, one @, a dot in the domain */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const post = (url, body) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

/* overlay + white box; clicking the dark background closes it */
function Modal({ open, onClose, wide, children }) {
  const { lang } = useLang()
  return (
    <div className={'overlay' + (open ? ' show' : '')} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className={'modal' + (wide ? ' wide' : '')}>
        <button className="x" onClick={onClose} aria-label={lang === 'en' ? 'Close' : 'Tutup'} title={lang === 'en' ? 'Close' : 'Tutup'}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>
        {children}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------
   LOGIN — Supabase Auth
   customers: email -> 6-digit code from Supabase · staff email -> password
--------------------------------------------------------- */
const CODE_LEN = 6
const blank = () => Array(CODE_LEN).fill('')

export function LoginModal({ open, onClose, onLogin, toast }) {
  const { lang, t } = useLang()
  const en = lang === 'en'
  const [step, setStep] = useState('email')     // 'email' | 'otp' | 'admin'
  const [guestEmail, setGuestEmail] = useState('')
  const [otpEmail, setOtpEmail] = useState('')
  const [otp, setOtp] = useState(blank)
  const [pass, setPass] = useState('')
  const [busy, setBusy] = useState(false)
  const otpRefs = useRef([])

  // every time the pop-up opens, start from the email screen
  useEffect(() => {
    if (open) setStep('email')
  }, [open])

  const offline = () => toast(en ? 'Could not reach the server' : 'Tidak dapat hubungi pelayan')

  const sendOtp = async () => {
    const em = guestEmail.trim()
    if (!em) { toast(en ? 'Enter your email address' : 'Masukkan alamat emel'); return }
    if (!EMAIL_RE.test(em)) { toast(en ? 'Enter a valid email, e.g. name@gmail.com' : 'Masukkan emel yang sah, cth. nama@gmail.com'); return }
    setOtpEmail(em)
    setBusy(true)
    try {
      const res = await post('/api/auth/guest/send-otp', { email: em })
      const json = await res.json()
      if (json.admin) { setPass(''); setStep('admin'); return }   // staff email -> password step
      if (!res.ok) { toast(json.error || (en ? 'Could not send the code' : 'Kod tidak dapat dihantar')); return }
      setOtp(blank())
      setStep('otp')
      toast(en ? 'Code sent to your email' : 'Kod dihantar ke emel anda')
    } catch { offline() } finally { setBusy(false) }
  }

  const verifyOtp = async () => {
    const code = otp.join('')
    if (code.length < CODE_LEN) { toast(t('enter_otp')); return }
    setBusy(true)
    try {
      const res = await post('/api/auth/guest/verify', { email: otpEmail, code })
      const json = await res.json()
      if (res.ok && json.verified) {
        customer.set(json.session)   // Supabase session, sent with later API calls
        // clear the form so the next login (after logging out) starts empty
        setGuestEmail(''); setOtp(blank())
        onLogin(json.user, json.user.email)
      } else toast(json.error || (en ? 'Invalid code' : 'Kod salah'))
    } catch { offline() } finally { setBusy(false) }
  }

  /* admin / marketing team: Supabase checks the password, then open the admin dashboard */
  const adminLogin = async e => {
    e.preventDefault()
    if (!pass) { toast(en ? 'Enter your password' : 'Masukkan kata laluan'); return }
    setBusy(true)
    try {
      const res = await post('/api/admin/login', { email: otpEmail, password: pass })
      if (!res.ok) { toast(en ? 'Wrong password' : 'Kata laluan salah'); return }
      const json = await res.json()
      // Admin.jsx picks this session up and skips its own login
      staff.set({ access_token: json.token, refresh_token: json.refresh_token, expires_at: json.expires_at, name: json.admin.name })
      setGuestEmail(''); setPass('')
      window.location.href = '/admin'
    } catch { offline() } finally { setBusy(false) }
  }

  /* one digit per box; pasting the whole code into a box fills them all */
  const setDigit = (i, v) => {
    const digits = v.replace(/D/g, '')
    if (digits.length > 1) {
      const next = blank().map((_, j) => digits[j] || '')
      setOtp(next)
      otpRefs.current[Math.min(digits.length, CODE_LEN) - 1]?.focus()
      return
    }
    setOtp(o => o.map((d, j) => (j === i ? digits : d)))
    if (digits && i < CODE_LEN - 1) otpRefs.current[i + 1]?.focus()
  }

  return (
    <Modal open={open} onClose={onClose}>
      <h3>{t('welcome')}</h3>
      <p className="sub">{t('login_sub')}</p>

      {step === 'email' ? (
        <div>
          <div className="field"><label>{t('f_email')}</label>
            <input type="email" placeholder="you@email.com" value={guestEmail} onChange={e => setGuestEmail(e.target.value)} /></div>
          <p className="note" style={{ margin: '12px 0', display: 'block' }}>{t('otp_info')}</p>
          <button className="btn btn-solid" style={{ width: '100%', justifyContent: 'center' }} disabled={busy} onClick={sendOtp}>{t('send_otp')}</button>
        </div>
      ) : step === 'admin' ? (
        <form onSubmit={adminLogin}>
          <p className="note" style={{ margin: '0 0 12px', display: 'block' }}>
            {en ? 'This is a staff account. Enter your password to open the admin dashboard.' : 'Ini akaun staf. Masukkan kata laluan untuk membuka papan pemuka admin.'}
          </p>
          <div className="field"><label>{t('f_email')}</label><input type="email" value={otpEmail} readOnly /></div>
          <div className="field"><label>{en ? 'Password' : 'Kata Laluan'}</label>
            <input type="password" autoFocus value={pass} onChange={e => setPass(e.target.value)} /></div>
          <button type="submit" disabled={busy} className="btn btn-solid" style={{ width: '100%', justifyContent: 'center', marginTop: 12 }}>
            {en ? 'Open Admin Dashboard' : 'Buka Papan Pemuka Admin'}
          </button>
          <p style={{ textAlign: 'center', marginTop: 12 }}>
            <a style={{ cursor: 'pointer', fontSize: '.8rem', color: 'var(--muted)' }} onClick={() => setStep('email')}>‹ {en ? 'Use another email' : 'Guna emel lain'}</a>
          </p>
        </form>
      ) : (
        <div>
          <p className="sub">{t('enter_otp')}</p>
          <div className="otp-inputs">
            {otp.map((d, i) => (
              <input key={i} maxLength={i === 0 ? CODE_LEN : 1} inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} value={d}
                ref={el => { otpRefs.current[i] = el }}
                onChange={e => setDigit(i, e.target.value)} />
            ))}
          </div>
          <button className="btn btn-solid" style={{ width: '100%', justifyContent: 'center' }} disabled={busy} onClick={verifyOtp}>{t('verify')}</button>
        </div>
      )}
    </Modal>
  )
}

/* ---------------------------------------------------------
   AVAILABILITY CALENDAR
--------------------------------------------------------- */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MONTHS_BM = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember']

export function CalendarModal({ open, onClose, onPick }) {
  const { lang, t } = useLang()
  const en = lang === 'en'
  const [cal, setCal] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() } })
  const [avail, setAvail] = useState({})

  // always start from the current month when opened
  useEffect(() => {
    if (open) { const d = new Date(); setCal({ y: d.getFullYear(), m: d.getMonth() }) }
  }, [open])

  // load that month's availability from the server
  useEffect(() => {
    if (!open) return
    let alive = true
    fetch(`/api/availability?year=${cal.y}&month=${cal.m}`)
      .then(r => r.json()).then(j => { if (alive) setAvail(j && !j.error ? j : {}) })
      .catch(() => { if (alive) setAvail({}) })
    return () => { alive = false }
  }, [open, cal])

  const move = n => setCal(c => { const d = new Date(c.y, c.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() } })

  const { y, m } = cal
  const first = new Date(y, m, 1).getDay()
  const days = new Date(y, m + 1, 0).getDate()
  const dow = en ? ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] : ['Ah', 'Is', 'Se', 'Ra', 'Kh', 'Ju', 'Sa']
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const soon = new Date(today); soon.setDate(soon.getDate() + 14)   // bookings need 2 weeks' notice (staff rule)

  const cells = []
  for (let i = 0; i < first; i++) cells.push(<div className="cal-cell empty" key={'e' + i}></div>)
  for (let d = 1; d <= days; d++) {
    const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    const status = avail[iso]
    let cls = 'avail', clickable = true
    if (new Date(y, m, d) < today) { cls = 'empty'; clickable = false }
    else if (new Date(y, m, d) < soon) { cls = 'soon'; clickable = false }
    else if (status === 'booked') { cls = 'booked'; clickable = false }
    else if (status === 'closed') { cls = 'closed'; clickable = false }
    else if (status === 'pending') cls = 'pending'
    cells.push(
      <div key={d} className={'cal-cell ' + cls} onClick={clickable ? () => onPick(iso) : undefined}>{d}</div>
    )
  }

  return (
    <Modal open={open} onClose={onClose} wide>
      <h3>{t('hall_avail')}</h3>
      <div className="sync-badge"><i></i><span>{t('synced')}</span></div>
      <div className="cal-head">
        <button onClick={() => move(-1)}>‹</button>
        <h4 style={{ color: 'var(--maroon-800)' }}>{(en ? MONTHS : MONTHS_BM)[m]} {y}</h4>
        <button onClick={() => move(1)}>›</button>
      </div>
      <div className="cal-grid">
        {dow.map(d => <div className="dow" key={d}>{d}</div>)}
        {cells}
      </div>
      <div className="cal-legend">
        <span><i style={{ background: 'var(--cream-2)', border: '1px solid var(--line)' }}></i><span>{t('lg_avail')}</span></span>
        <span><i style={{ background: '#f3e3e0' }}></i><span>{t('lg_booked')}</span></span>
        <span><i style={{ background: '#f6efd9' }}></i><span>{t('lg_pending')}</span></span>
        <span><i style={{ background: '#e9e4da' }}></i><span>{t('lg_closed')}</span></span>
        <span><i className="lg-soon"></i><span>{t('lg_soon')}</span></span>
      </div>
      <p className="cal-note">{t('soon_note')}</p>
    </Modal>
  )
}

/* ---------------------------------------------------------
   AI MENU RECOMMENDATION
--------------------------------------------------------- */
export function AiModal({ open, onClose, onUse, toast }) {
  const { lang, t } = useLang()
  const en = lang === 'en'
  const [theme, setTheme] = useState('')
  const [phase, setPhase] = useState(null)   // null | 'loading' | { rec, theme }

  useEffect(() => {
    if (open) { setTheme(''); setPhase(null) }
  }, [open])

  const run = async () => {
    const th = theme.trim()
    if (!th) { toast(en ? 'Enter a theme' : 'Masukkan tema'); return }
    setPhase('loading')
    try {
      const rec = await post('/api/recommend', { theme: th }).then(r => r.json())
      if (!rec.appetizer) throw new Error('bad reply')
      setTimeout(() => setPhase({ rec, theme: th }), 700)
    } catch {
      setPhase(null)
      toast(en ? 'Could not get a recommendation' : 'Tidak dapat cadangan')
    }
  }

  const row = (course, d) => (
    <div className="ai-dish">
      <div><div className="course">{course}</div><h4>{d.name}</h4><p style={{ fontSize: '.78rem', color: 'var(--muted)' }}>{d.desc}</p></div>
    </div>
  )

  return (
    <Modal open={open} onClose={onClose}>
      <h3>{t('ai_rec_title')}</h3>
      <p className="sub">{t('ai_rec_sub')}</p>
      <div className="field"><label>{t('event_theme')}</label>
        <input type="text" placeholder="e.g. Traditional Malay, Hawaiian, Garden Party" value={theme} onChange={e => setTheme(e.target.value)} /></div>
      <button className="btn btn-solid" style={{ width: '100%', justifyContent: 'center', marginTop: 16 }} onClick={run}>{t('get_rec')}</button>
      <div className="ai-result">
        {phase === 'loading' && (
          <div className="ai-loading">{en ? 'Curating the perfect menu for you…' : 'Menyusun menu sempurna untuk anda…'}</div>
        )}
        {phase && phase !== 'loading' && (
          <>
            <p className="note" style={{ display: 'block', marginBottom: 12 }}>
              {en ? 'Suggested three-course menu for' : 'Cadangan menu tiga hidangan untuk'} "<b style={{ color: 'var(--brass-deep)' }}>{phase.theme}</b>"
            </p>
            {row(t('m_appetizer'), phase.rec.appetizer)}
            {row(t('m_main'), phase.rec.main)}
            {row(t('m_dessert'), phase.rec.dessert)}
            {onUse && <button className="btn btn-solid btn-sm" style={{ marginTop: 8, width: '100%', justifyContent: 'center' }} onClick={() => onUse(phase.rec)}>{t('use_set')}</button>}
          </>
        )}
      </div>
    </Modal>
  )
}
