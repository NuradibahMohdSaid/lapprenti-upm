/* Formpage.jsx — Reservation page: hero + the 5-step booking wizard */
import { useLang } from '../i18n.js'
import { customer as session } from '../auth.js'
import DateTimePicker from './DateTimePicker.jsx'
import { AddToCalendar } from '../gcal.jsx'

/* the whole booking state lives in App (so the calendar and AI pop-ups can fill it in) */
export const defaultR = () => ({
  step: 0, eventType: null, customEvent: '', eventName: '', date: '', time: '', duration: '4', guests: 80, special: '',
  pkgId: 'gold', meal: { appetizer: 0, main: 0, dessert: 0, drinks: 0 }, mealTab: 'appetizer', aiSet: null,
  billing: false, payment: 'qr', customer: {}, booking: null,
})

const STEP_KEYS = ['st_event', 'st_package', 'st_meal', 'st_customer', 'st_payment']

export default function Formpage({ R, setR, data, user, toast, onScrollToWizard, openCalendar, openAi }) {
  const { lang, t } = useLang()
  const en = lang === 'en'

  const set = patch => setR(r => ({ ...r, ...patch }))
  const setCustomer = patch => setR(r => ({ ...r, customer: { ...r.customer, ...patch } }))

  const startWizard = () => { set({ step: 0, booking: null }); onScrollToWizard() }
  /* "Others" is only ready once the customer has typed their event */
  const isOther = R.eventType === 'other'
  const customEvent = (R.customEvent || '').trim()
  const eventReady = isOther ? !!customEvent : !!R.eventType

  /* what is still missing before the customer may leave a step ('' = nothing) */
  const stepProblem = step => {
    if (step === 0) {
      if (!R.eventType) return en ? 'Please choose an event type' : 'Sila pilih jenis acara'
      if (!eventReady) return en ? 'Please type your event' : 'Sila taip acara anda'
      if (!R.date) return en ? 'Please pick an event date' : 'Sila pilih tarikh acara'
      if (!R.time) return en ? 'Please pick a start time' : 'Sila pilih masa mula'
      if (!(parseInt(R.guests) >= 10)) return en ? 'Please enter at least 10 guests' : 'Sila masukkan sekurang-kurangnya 10 tetamu'
    }
    if (step === 3) {
      if (!customer.name.trim()) return en ? 'Please enter your name' : 'Sila masukkan nama anda'
      if (!customer.phone.trim()) return en ? 'Please enter your phone number' : 'Sila masukkan nombor telefon anda'
      if (!/^\S+@\S+\.\S+$/.test(customer.email.trim())) return en ? 'Please enter a valid email' : 'Sila masukkan e-mel yang sah'
    }
    return ''
  }
  /* jumping ahead with the step bar must pass the same checks as Next */
  const gotoStep = i => {
    if (i > R.step) {
      for (let s = R.step; s < i; s++) {
        const problem = stepProblem(s)
        if (problem) { toast(problem); if (s !== R.step) set({ step: s }); return }
      }
    }
    set({ step: i, booking: null })
  }
  const wizBack = () => {
    if (R.step === 0) { if (R.eventType) set({ eventType: null }) }
    else set({ step: R.step - 1 })
  }
  const wizNext = () => {
    const problem = stepProblem(R.step)
    if (problem) { toast(problem); return }
    if (R.step < 4) set({ step: R.step + 1 })
  }

  const pkg = data.packages.find(p => p.id === R.pkgId) || { price: 0, name: '—' }
  const total = pkg.price * (parseInt(R.guests) || 0)
  const et = isOther ? { name: customEvent } : data.eventTypes.find(e => e.id === R.eventType)
  const meals = data.meals
  /* a dish from the AI set that isn't on the list joins it as an extra card */
  const mealList = course => {
    const list = meals[course] || []
    const ai = R.aiSet?.[course]
    return ai && !list.some(d => d.name === ai.name) ? [...list, ai] : list
  }
  const mealName = course => mealList(course)[R.meal[course]]?.name || '—'

  /* the customer fields fall back to the logged-in user */
  const c = R.customer
  const customer = {
    name: c.name ?? '', phone: c.phone ?? user?.phone ?? '', email: c.email ?? user?.email ?? '',
    ic: c.ic ?? '', company: c.company, jobId: c.jobId, billAddr: c.billAddr,
  }

  const confirmBooking = async () => {
    for (let s = 0; s < 4; s++) {
      const problem = stepProblem(s)
      if (problem) { toast(problem); set({ step: s }); return }
    }
    const payload = {
      eventType: isOther ? customEvent : R.eventType, eventName: R.eventName, date: R.date, time: R.time, duration: R.duration,
      guests: R.guests, special: R.special, packageId: R.pkgId,
      meal: { appetizer: mealName('appetizer'), main: mealName('main'), dessert: mealName('dessert'), drinks: mealName('drinks') },
      customer, payment: R.payment,   // the account is taken from the Supabase session
    }
    let booking
    try {
      const res = await session.authFetch('/api/bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const json = await res.json()
      if (!res.ok) { toast(json.error || (en ? 'Could not save the booking' : 'Tempahan tidak dapat disimpan')); return }
      booking = json.booking
    } catch {
      booking = { ref: 'LAP-LOCAL' }
    }
    set({ booking })
  }

  const navBtns = nextLabel => (
    <div className="wiz-nav">
      <button className="btn btn-ghost" onClick={wizBack}>‹ {t('back')}</button>
      <span className="note">{et ? et.name : ''}</span>
      <button className="btn btn-solid" onClick={wizNext}>{nextLabel || t('next')} ›</button>
    </div>
  )

  /* ---------- step 0: event ---------- */
  const stepEvent = () => {
    if (!R.eventType) {
      return (
        <>
          <div className="wiz-q">{t('q_event')}</div>
          <div className="type-grid">
            {data.eventTypes.map(e => (
              <div className="type-card" key={e.id} onClick={() => set({ eventType: e.id })}>
                <h4>{e.name}</h4><p>{e.desc}</p>
              </div>
            ))}
          </div>
          <div className="other-event"><button type="button" onClick={() => set({ eventType: 'other' })}>{t('other_event')} ›</button></div>
        </>
      )
    }
    return (
      <>
        <span className="chooser-back" onClick={() => set({ eventType: null })}>‹ {t('change_event')}</span>
        <div className="form-grid">
          <div className="field"><label>{t('st_event')}</label>
            {isOther
              ? <input autoFocus value={R.customEvent || ''} placeholder={t('f_customevent')} onChange={e => set({ customEvent: e.target.value })} />
              : <input value={et ? et.name : ''} disabled style={{ fontWeight: 500, color: 'var(--maroon-800)' }} />}
          </div>
          <div className="field"><label>{t('f_eventname')}</label><input value={R.eventName} placeholder="e.g. Sarah's 25th Birthday" onChange={e => set({ eventName: e.target.value })} /></div>
          <div className="field full">
            <DateTimePicker date={R.date} time={R.time} onDate={date => set({ date })} onTime={time => set({ time })} />
          </div>
          <div className="field"><label>{t('f_duration')}</label>
            <select value={R.duration} onChange={e => set({ duration: e.target.value })}>
              <option value="2">2 hours</option>
              <option value="4">4 hours</option>
              <option value="6">6 hours</option>
              <option value="8">Full day</option>
            </select></div>
          <div className="field"><label>{t('f_guests')}</label><input type="number" min="10" value={R.guests} onChange={e => set({ guests: e.target.value })} /></div>
          <div className="field full"><label>{t('f_special')}</label><textarea placeholder="Dietary needs, layout, etc." value={R.special} onChange={e => set({ special: e.target.value })}></textarea></div>
        </div>
      </>
    )
  }

  /* ---------- step 1: package ---------- */
  const stepPackage = () => (
    <>
      <div className="wiz-q">{t('q_package')}</div>
      <div className="pkg-grid">
        {data.packages.map(p => (
          <div key={p.id} className={'pkg' + (R.pkgId === p.id ? ' sel' : '') + (p.featured ? ' feat' : '')} onClick={() => set({ pkgId: p.id })}>
            <h3>{p.name}</h3><div className="price">RM {p.price} <small>/ {t('per_pax')}</small></div>
            <ul>{p.includes.map(x => <li key={x}>{x}</li>)}</ul>
          </div>
        ))}
      </div>
    </>
  )

  /* ---------- step 2: meal ---------- */
  const stepMeal = () => {
    const tabs = ['appetizer', 'main', 'dessert', 'drinks']
    const lbl = { appetizer: t('m_appetizer'), main: t('m_main'), dessert: t('m_dessert'), drinks: t('m_drinks') }
    const mealTab = R.mealTab
    const dishes = mealList(mealTab)
    return (
      <>
        <div className="wiz-q">{t('q_meal')}</div>
        <div style={{ textAlign: 'center', marginBottom: 18 }}><button className="btn btn-sm" onClick={openAi}>{t('ai_menu_rec')}</button></div>
        <div className="meal-tabs">
          {tabs.map(k => <button key={k} className={mealTab === k ? 'on' : ''} onClick={() => set({ mealTab: k })}>{lbl[k]}</button>)}
        </div>
        <p style={{ textAlign: 'center', color: 'var(--muted)', fontSize: '.8rem', marginBottom: 18 }}>{t('choose_one')} · {lbl[mealTab]}</p>
        <div className="meal-cards">
          {dishes.map((d, i) => (
            <div key={d.id || d.name} className={'dish' + (R.meal[mealTab] === i ? ' sel' : '')} onClick={() => set({ meal: { ...R.meal, [mealTab]: i } })}>
              <h4>{d.name}</h4><p>{d.desc}</p><div className="radio"></div>
            </div>
          ))}
        </div>
      </>
    )
  }

  /* ---------- step 3: customer ---------- */
  const stepCustomer = () => (
    <>
      <div className="wiz-q">{t('q_customer')}</div>
      <div className="form-grid">
        <div className="field"><label>{t('f_name')}</label><input value={customer.name} placeholder="Your full name" onChange={e => setCustomer({ name: e.target.value })} /></div>
        <div className="field"><label>{t('f_phone')}</label><input type="tel" value={customer.phone} placeholder="+60…" onChange={e => setCustomer({ phone: e.target.value })} /></div>
        <div className="field"><label>{t('f_email')}</label><input type="email" value={customer.email} placeholder="you@email.com" onChange={e => setCustomer({ email: e.target.value })} /></div>
        <div className="field"><label>{t('f_ic')}</label><input value={customer.ic} placeholder="000000-00-0000" onChange={e => setCustomer({ ic: e.target.value })} /></div>
        <div className="field full" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <input type="checkbox" style={{ width: 'auto' }} checked={R.billing} onChange={e => set({ billing: e.target.checked })} />
          <label style={{ textTransform: 'none', letterSpacing: 0, fontSize: '.9rem' }}>{t('need_invoice')}</label>
        </div>
        {R.billing && (
          <>
            <div className="field"><label>{t('f_company')}</label><input value={c.company ?? ''} placeholder="UPM / department" onChange={e => setCustomer({ company: e.target.value })} /></div>
            <div className="field"><label>{t('f_jobid')}</label><input value={c.jobId ?? ''} placeholder="Cost centre ID" onChange={e => setCustomer({ jobId: e.target.value })} /></div>
            <div className="field full"><label>{t('f_billaddr')}</label><textarea placeholder="Billing address" value={c.billAddr ?? ''} onChange={e => setCustomer({ billAddr: e.target.value })}></textarea></div>
          </>
        )}
      </div>
    </>
  )

  /* ---------- step 4: payment ---------- */
  const qrSvg = () => {
    const rects = []
    for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) {
      if ((x * y + x + y) % 3 === 0 || (x < 3 && y < 3) || (x > 7 && y < 3) || (x < 3 && y > 7))
        rects.push(<rect key={x + '-' + y} x={x * 13} y={y * 13} width="12" height="12" fill="#341215" />)
    }
    return <svg viewBox="0 0 143 143" width="140" height="140">{rects}</svg>
  }
  const stepPayment = () => {
    const pm = [['qr', t('pay_qr')], ['bank', t('pay_bank')], ['journal', t('pay_journal')]]
    return (
      <>
        <div className="wiz-q">{t('q_payment')}</div>
        <div className="summary-box">
          <h4>{t('summary')}</h4>
          <div className="summary-row"><span>{t('sm_event')}</span><span>{et ? et.name : '—'}{R.eventName ? ' · ' + R.eventName : ''}</span></div>
          <div className="summary-row"><span>{t('sm_date')}</span><span>{R.date || '—'} {R.time || ''}</span></div>
          <div className="summary-row"><span>{t('sm_guests')}</span><span>{R.guests} pax</span></div>
          <div className="summary-row"><span>{t('sm_package')}</span><span>{pkg.name} (RM {pkg.price}/pax)</span></div>
          <div className="summary-row"><span>{t('m_appetizer')} / {t('m_main')} / {t('m_dessert')}</span><span>{mealName('appetizer')}, {mealName('main')}, {mealName('dessert')}</span></div>
          <div className="summary-row"><span>{t('sm_total')}</span><span>RM {total.toLocaleString()}</span></div>
        </div>
        <div className="pay-methods">
          {pm.map(p => (
            <div key={p[0]} className={'pay-opt' + (R.payment === p[0] ? ' sel' : '')} onClick={() => set({ payment: p[0] })}>
              <h4>{p[1]}</h4>
            </div>
          ))}
        </div>
        {R.payment === 'qr' && (
          <div className="pay-detail" style={{ textAlign: 'center' }}>
            <div className="qr-box">{qrSvg()}</div>
            <p className="note" style={{ marginTop: 12, display: 'block' }}>{t('qr_hint')}</p>
          </div>
        )}
        {R.payment === 'bank' && (
          <div className="pay-detail">
            <p style={{ fontSize: '.9rem' }}>{t('bank_hint')}</p>
            <div className="field" style={{ marginTop: 12 }}><label>Upload Receipt</label><input type="file" /></div>
          </div>
        )}
        {R.payment === 'journal' && (
          <div className="pay-detail">
            <p style={{ fontSize: '.9rem' }}>{t('journal_hint')}</p>
            <div className="form-grid" style={{ marginTop: 12 }}>
              <div className="field"><label>{t('f_company')}</label><input placeholder="Faculty / Dept" /></div>
              <div className="field"><label>{t('f_jobid')}</label><input placeholder="Cost centre" /></div>
            </div>
          </div>
        )}
        <div className="wiz-nav">
          <button className="btn btn-ghost" onClick={wizBack}>‹ {t('back')}</button>
          <button className="btn btn-solid" onClick={confirmBooking}>{t('confirm_booking')}</button>
        </div>
      </>
    )
  }

  /* ---------- confirmation ---------- */
  const confirmation = () => (
    <div className="confirm">
      <h2>{t('confirmed')}</h2>
      <div className="ref">{t('ref_no')}: {R.booking.ref}</div>
      <p style={{ maxWidth: 420, margin: '0 auto', color: 'var(--muted)' }}>{t('confirm_msg')}</p>
      <div style={{ marginTop: 24, display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
        <AddToCalendar label={t('add_gcal')} date={R.date} time={R.time} hours={R.duration} bookingRef={R.booking.ref} guests={R.guests}
          title={`${R.eventName || et?.name || t('book_your_event')} – L'apprenti`} />
        <button className="btn btn-solid" onClick={() => setR(defaultR())}>{t('new_booking')}</button>
      </div>
    </div>
  )

  const body = R.booking ? confirmation() : (
    <>
      {[stepEvent, stepPackage, stepMeal, stepCustomer, stepPayment][R.step]()}
      {R.step < 4 && navBtns()}
    </>
  )

  return (
    <section className="page show" id="page-reservation">
      <div className="resv-hero">
        <div className="inner container">
          <div className="eyebrow" style={{ color: 'var(--brass-soft)' }}>{t('reserve_eyebrow')}</div>
          <h1>{t('book_your_event')}</h1>
          <p>{t('resv_lead')}</p>
          <div className="resv-actions">
            <button className="btn btn-solid" onClick={startWizard}>{t('make_resv')}</button>
            <button className="btn" onClick={openCalendar}>{t('see_avail')}</button>
            <button className="btn" onClick={openAi}>{t('ai_menu_rec')}</button>
          </div>
        </div>
      </div>
      <div className="wizard" id="wizard">
        <div className="wiz-head">
          <div className="eyebrow">{t('secure')}</div>
          <h2>{t('your_reservation')}</h2>
        </div>
        <div className="steps">
          {STEP_KEYS.map((k, i) => {
            const cls = R.booking ? 'done' : i === R.step ? 'active' : i < R.step ? 'done' : ''
            return (
              <div key={k} className={'step ' + cls} onClick={() => gotoStep(i)}>
                <div className="num">{i + 1}</div><span>{t(k)}</span>
              </div>
            )
          })}
        </div>
        <div className="wiz-body">{body}</div>
      </div>
      <div style={{ height: 80 }}></div>
    </section>
  )
}
