/* Formpage.jsx — Reservation page: hero + the 5-step booking wizard */
import { useLang } from '../i18n.js'
import { customer as session } from '../auth.js'
import DateTimePicker from './DateTimePicker.jsx'
import { AddToCalendar } from '../gcal.jsx'

/* the whole booking state lives in App (so the calendar and AI pop-ups can fill it in) */
export const defaultR = () => ({
  step: 0, eventType: null, customEvent: '', eventName: '', date: '', time: '', duration: '4', guests: 80, special: '',
  service: 'hall', venue: '', serviceStyle: 'buffet', budget: '', seating: 'notsure', equipment: [], vip: '', vegetarian: '',
  pkgId: 'exec-lunch-serve', meal: { appetizer: 0, main: 0, dessert: 0, drinks: 0 }, mealTab: 'appetizer', aiSet: null,
  billing: false, payment: 'counter', agreed: false, customer: {}, booking: null,
})

const STEP_KEYS = ['st_event', 'st_package', 'st_meal', 'st_customer', 'st_payment']

/* booking rules from the staff Q&A (the server checks the same ones: server/catalogue.js RULES) */
const RULES = { noticeDays: 14, finalPaxDays: 3, minGuests: 10, minDeliveryGuests: 20 }
const SEATING = ['notsure', 'theatre', 'classroom', 'banquet', 'ushape', 'boardroom', 'cocktail']
const EQUIPMENT = ['projector', 'mic', 'pa', 'rostrum', 'board', 'wifi']
const STYLES = ['dropoff', 'buffet', 'served']
/* what the team sees (always English, like the rest of the admin dashboard) */
const EN = {
  seat_notsure: 'Not sure yet: please advise', seat_theatre: 'Theatre', seat_classroom: 'Classroom', seat_banquet: 'Banquet (round tables)',
  seat_ushape: 'U-shape', seat_boardroom: 'Boardroom', seat_cocktail: 'Cocktail (standing)',
  eq_projector: 'Projector & screen', eq_mic: 'Microphone', eq_pa: 'PA / sound system', eq_rostrum: 'Rostrum / podium', eq_board: 'Whiteboard / flipchart', eq_wifi: 'Wi-Fi access',
  style_dropoff: 'Drop-off only', style_buffet: 'Buffet set-up', style_served: 'Served by our staff',
}
/* YYYY-MM-DD n days after today (local date) */
const isoIn = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA') }
const isoMinus = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA') }

export default function Formpage({ R, setR, data, user, toast, onScrollToWizard, openCalendar, openAi, openLogin }) {
  const { lang, t } = useLang()
  const en = lang === 'en'

  const set = patch => setR(r => ({ ...r, ...patch }))
  const setCustomer = patch => setR(r => ({ ...r, customer: { ...r.customer, ...patch } }))

  const startWizard = () => { set({ step: 0, booking: null }); onScrollToWizard() }
  /* "Others" is only ready once the customer has typed their event */
  const isOther = R.eventType === 'other'
  const customEvent = (R.customEvent || '').trim()
  const eventReady = isOther ? !!customEvent : !!R.eventType
  const delivery = R.service === 'delivery'
  const minGuests = delivery ? RULES.minDeliveryGuests : RULES.minGuests

  /* what is still missing before the customer may leave a step ('' = nothing) */
  const stepProblem = step => {
    if (step === 0) {
      if (!R.eventType) return en ? 'Please choose an event type' : 'Sila pilih jenis acara'
      if (!eventReady) return en ? 'Please type your event' : 'Sila taip acara anda'
      if (!R.date) return en ? 'Please pick an event date' : 'Sila pilih tarikh acara'
      if (!R.time) return en ? 'Please pick a start time' : 'Sila pilih masa mula'
      if (R.date < isoIn(RULES.noticeDays)) return en ? 'Bookings must be made at least 2 weeks before the event. Please pick a later date or contact us.' : 'Tempahan mesti dibuat sekurang-kurangnya 2 minggu sebelum acara. Sila pilih tarikh lain atau hubungi kami.'
      if (delivery && !R.venue.trim()) return en ? 'Please tell us the venue to deliver to' : 'Sila nyatakan lokasi penghantaran'
      const guests = parseInt(R.guests) || 0
      if (guests < minGuests) return en ? `Please enter at least ${minGuests} guests` : `Sila masukkan sekurang-kurangnya ${minGuests} tetamu`
      if ((parseInt(R.vip) || 0) > guests || (parseInt(R.vegetarian) || 0) > guests)
        return en ? 'VIP guests and vegetarian meals cannot be more than the total guests' : 'Tetamu VIP dan hidangan vegetarian tidak boleh melebihi jumlah tetamu'
    }
    if (step === 3) {
      if (!customer.name.trim()) return en ? 'Please enter your name' : 'Sila masukkan nama anda'
      if (!customer.phone.trim()) return en ? 'Please enter your phone number' : 'Sila masukkan nombor telefon anda'
      if (!/^\S+@\S+\.\S+$/.test(customer.email.trim())) return en ? 'Please enter a valid email' : 'Sila masukkan e-mel yang sah'
      if (!customer.company.trim()) return en ? 'Please enter your department or organisation' : 'Sila masukkan jabatan atau organisasi anda'
      if (!customer.address.trim()) return en ? 'Please enter your address' : 'Sila masukkan alamat anda'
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

  const pkg = data.packages.find(p => p.id === R.pkgId) || data.packages[0] || { price: 0, name: '—' }
  const pickMeal = pkg.pickMeal !== false   // buffet / hi-tea packages: the chef sets the menu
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

  /* the customer fields fall back to the logged-in user; a signed-in customer's email is always
     their account's (checked by the sign-in code), so the reminder reaches the right inbox */
  const c = R.customer
  const customer = {
    name: c.name ?? '', phone: c.phone ?? user?.phone ?? '', email: user?.email || (c.email ?? ''),
    ic: c.ic ?? '', company: c.company ?? '', address: c.address ?? '',   // department / organisation and address (staff Q9)
    // invoice extras only when "Need a billing invoice?" is ticked (names match the database: job, bill)
    ...(R.billing ? { job: c.jobId ?? '', bill: c.billAddr ?? '' } : {}),
  }

  const confirmBooking = async () => {
    for (let s = 0; s < 4; s++) {
      const problem = stepProblem(s)
      if (problem) { toast(problem); set({ step: s }); return }
    }
    if (!R.agreed) { toast(t('agree_needed')); return }
    if (!user) { toast(t('signin_to_book')); openLogin(); return }   // everything filled in stays; they come back here
    const payload = {
      eventType: isOther ? customEvent : R.eventType, eventName: R.eventName, date: R.date, time: R.time, duration: R.duration,
      guests: R.guests, special: R.special, packageId: pkg.id,
      meal: pickMeal ? { appetizer: mealName('appetizer'), main: mealName('main'), dessert: mealName('dessert'), drinks: mealName('drinks') } : {},
      service: R.service, vip: R.vip, vegetarian: R.vegetarian,
      ...(delivery
        ? { venue: R.venue, serviceStyle: EN['style_' + R.serviceStyle], budget: R.budget }
        : { seating: EN['seat_' + R.seating], equipment: R.equipment.map(k => EN['eq_' + k]) }),
      invoice: !!R.billing,
      customer, payment: 'counter', agreePolicy: true,   // paid at the restaurant; the account is taken from the Supabase session
    }
    try {
      const res = await session.authFetch('/api/bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      if (res.status === 401) { toast(en ? 'Your session ended. Please sign in again.' : 'Sesi tamat. Sila log masuk semula.'); openLogin(); return }
      const json = await res.json()
      if (!res.ok) { toast(json.error || (en ? 'Could not save the booking' : 'Tempahan tidak dapat disimpan')); return }
      set({ booking: json.booking })
    } catch {
      toast(en ? 'Could not reach the server. Check your connection and try again.' : 'Tidak dapat hubungi pelayan. Semak sambungan dan cuba lagi.')
    }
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
              <div className="type-card" key={e.id} onClick={() => set({ eventType: e.id, ...(e.id === 'meeting-full' ? { duration: '8' } : e.id === 'meeting-half' ? { duration: '4' } : {}) })}>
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
        <div className="wiz-q small">{t('q_where')}</div>
        <div className="where-grid">
          {[['hall', 'where_hall'], ['delivery', 'where_delivery']].map(([k, key]) => (
            <button type="button" key={k} className={'where-card' + (R.service === k ? ' sel' : '')} aria-pressed={R.service === k} onClick={() => set({ service: k })}>
              <b>{t(key)}</b><span>{t(key + '_d')}</span>
            </button>
          ))}
        </div>
        <div className="form-grid">
          <div className="field"><label>{t('st_event')}</label>
            {isOther
              ? <input autoFocus value={R.customEvent || ''} placeholder={t('f_customevent')} onChange={e => set({ customEvent: e.target.value })} />
              : <input value={et ? et.name : ''} disabled style={{ fontWeight: 500, color: 'var(--maroon-800)' }} />}
          </div>
          <div className="field"><label>{t('f_eventname')}</label><input value={R.eventName} placeholder="e.g. Faculty Research Seminar 2027" onChange={e => set({ eventName: e.target.value })} /></div>
          <div className="field full">
            <DateTimePicker date={R.date} time={R.time} onDate={date => set({ date })} onTime={time => set({ time })} />
          </div>
          <div className="field"><label>{t('f_duration')}</label>
            <select value={R.duration} onChange={e => set({ duration: e.target.value })}>
              <option value="2">{t('dur_2')}</option>
              <option value="3">{t('dur_3')}</option>
              <option value="4">{t('dur_half')}</option>
              <option value="8">{t('dur_full')}</option>
            </select></div>
          <div className="field"><label>{t('f_guests')}</label><input type="number" min={minGuests} value={R.guests} onChange={e => set({ guests: e.target.value })} /></div>
          <div className="field"><label>{t('f_vip')}</label><input type="number" min="0" placeholder="0" value={R.vip} onChange={e => set({ vip: e.target.value })} /></div>
          <div className="field"><label>{t('f_veg')}</label><input type="number" min="0" placeholder="0" value={R.vegetarian} onChange={e => set({ vegetarian: e.target.value })} /></div>
          {delivery ? (
            <>
              <div className="field full"><label>{t('f_venue')}</label><input value={R.venue} placeholder={t('f_venue_ph')} onChange={e => set({ venue: e.target.value })} /></div>
              <div className="field"><label>{t('f_style')}</label>
                <select value={R.serviceStyle} onChange={e => set({ serviceStyle: e.target.value })}>
                  {STYLES.map(k => <option key={k} value={k}>{t('style_' + k)}</option>)}
                </select></div>
              <div className="field"><label>{t('f_budget')}</label><input value={R.budget} placeholder={t('f_budget_ph')} onChange={e => set({ budget: e.target.value })} /></div>
            </>
          ) : (
            <>
              <div className="field"><label>{t('f_seating')}</label>
                <select value={R.seating} onChange={e => set({ seating: e.target.value })}>
                  {SEATING.map(k => <option key={k} value={k}>{t('seat_' + k)}</option>)}
                </select></div>
              <div className="field full"><label>{t('f_equipment')}</label>
                <div className="check-grid">
                  {EQUIPMENT.map(k => (
                    <label key={k} className="check-chip">
                      <input type="checkbox" checked={R.equipment.includes(k)}
                        onChange={e => set({ equipment: e.target.checked ? [...R.equipment, k] : R.equipment.filter(x => x !== k) })} />
                      <span>{t('eq_' + k)}</span>
                    </label>
                  ))}
                </div></div>
            </>
          )}
          <div className="field full"><label>{t('f_special')}</label><textarea placeholder={en ? 'Allergies, halal or other food needs, decoration, anything else' : 'Alahan, halal atau keperluan makanan lain, hiasan, lain-lain'} value={R.special} onChange={e => set({ special: e.target.value })}></textarea></div>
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
          <div key={p.id} className={'pkg' + (pkg.id === p.id ? ' sel' : '') + (p.featured ? ' feat' : '')} onClick={() => set({ pkgId: p.id })}>
            <h3>{p.name}</h3><div className="price">RM {p.price} <small>/ {t('per_pax')}</small></div>
            <ul>{p.includes.map(x => <li key={x}>{x}</li>)}</ul>
          </div>
        ))}
      </div>
    </>
  )

  /* ---------- step 2: meal ---------- */
  const stepMeal = () => {
    if (!pickMeal) return (
      <div className="chef-menu">
        <div className="wiz-q">{t('chef_menu')}</div>
        <h4>{pkg.name}</h4>
        <ul>{(pkg.includes || []).map(x => <li key={x}>{x}</li>)}</ul>
        <p>{t('chef_menu_d')}</p>
      </div>
    )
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
        <div className="field"><label>{t('f_email')}</label>
          {user
            ? <input type="email" value={customer.email} readOnly className="locked" title={t('email_from_account')} />
            : <input type="email" value={customer.email} placeholder="you@email.com" onChange={e => setCustomer({ email: e.target.value })} />}
          <small className="field-note">{user ? t('email_from_account') : t('email_signin_note')}</small>
        </div>
        <div className="field"><label>{t('f_ic_opt')}</label><input value={customer.ic} placeholder="000000-00-0000" onChange={e => setCustomer({ ic: e.target.value })} /></div>
        <div className="field"><label>{t('f_company')}</label><input value={customer.company} placeholder={t('f_company_ph')} onChange={e => setCustomer({ company: e.target.value })} /></div>
        <div className="field full"><label>{t('f_address')}</label><textarea placeholder={t('f_address_ph')} value={customer.address} onChange={e => setCustomer({ address: e.target.value })}></textarea></div>
        <div className="field full" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <input type="checkbox" style={{ width: 'auto' }} checked={R.billing} onChange={e => set({ billing: e.target.checked })} />
          <label style={{ textTransform: 'none', letterSpacing: 0, fontSize: '.9rem' }}>{t('need_invoice')}</label>
        </div>
        {R.billing && (
          <>
            <div className="field"><label>{t('f_jobid')}</label><input value={c.jobId ?? ''} placeholder="Cost centre ID" onChange={e => setCustomer({ jobId: e.target.value })} /></div>
            <div className="field full"><label>{t('f_billaddr')}</label><textarea placeholder="Billing address" value={c.billAddr ?? ''} onChange={e => setCustomer({ billAddr: e.target.value })}></textarea></div>
          </>
        )}
      </div>
    </>
  )

  /* ---------- step 4: payment (paid at the restaurant) + policy ---------- */
  const stepPayment = () => (
    <>
      <div className="wiz-q">{t('q_payment')}</div>
      <div className="summary-box">
        <h4>{t('summary')}</h4>
        <div className="summary-row"><span>{t('sm_event')}</span><span>{et ? et.name : '—'}{R.eventName ? ' · ' + R.eventName : ''}</span></div>
        <div className="summary-row"><span>{t('sm_date')}</span><span>{R.date || '—'} {R.time || ''}</span></div>
        <div className="summary-row"><span>{t('sm_where')}</span><span>{delivery ? `${t('where_delivery')}: ${R.venue} (${t('style_' + R.serviceStyle)})` : t('where_hall')}</span></div>
        <div className="summary-row"><span>{t('sm_guests')}</span><span>{R.guests} pax{parseInt(R.vip) ? ` · VIP ${R.vip}` : ''}{parseInt(R.vegetarian) ? ` · ${en ? 'vegetarian' : 'vegetarian'} ${R.vegetarian}` : ''}</span></div>
        {!delivery && <div className="summary-row"><span>{t('sm_seating')}</span><span>{t('seat_' + R.seating)}</span></div>}
        {!delivery && R.equipment.length > 0 && <div className="summary-row"><span>{t('sm_equipment')}</span><span>{R.equipment.map(k => t('eq_' + k)).join(', ')}</span></div>}
        <div className="summary-row"><span>{t('sm_package')}</span><span>{pkg.name} (RM {pkg.price}/pax)</span></div>
        {pickMeal
          ? <div className="summary-row"><span>{t('m_appetizer')} / {t('m_main')} / {t('m_dessert')}</span><span>{mealName('appetizer')}, {mealName('main')}, {mealName('dessert')}</span></div>
          : <div className="summary-row"><span>{en ? 'Menu' : 'Menu'}</span><span>{t('chef_menu')}</span></div>}
        <div className="summary-row"><span>{t('sm_total')}</span><span>RM {total.toLocaleString()}</span></div>
      </div>
      <div className="pay-detail pay-later">
        <h4>{t('pay_at_restaurant')}</h4>
        <p>{t('pay_at_restaurant_d')}</p>
      </div>
      {!user && <p className="signin-note">{t('signin_book_note')}</p>}
      <div className="policy-box">
        <h4>{t('policy_title')}</h4>
        <ul>{['policy_1', 'policy_2', 'policy_3', 'policy_4'].map(k => <li key={k}>{t(k)}</li>)}</ul>
      </div>
      <label className="policy-check">
        <input type="checkbox" checked={!!R.agreed} onChange={e => set({ agreed: e.target.checked })} />
        <span>{t('agree_policy')}</span>
      </label>
      <div className="wiz-nav">
        <button className="btn btn-ghost" onClick={wizBack}>‹ {t('back')}</button>
        <button className="btn btn-solid" disabled={!R.agreed} onClick={confirmBooking}>{user ? t('confirm_booking') : t('signin_to_book_btn')}</button>
      </div>
    </>
  )

  /* ---------- confirmation ---------- */
  const confirmation = () => (
    <div className="confirm">
      <h2>{t('confirmed')}</h2>
      <div className="ref">{t('ref_no')}: {R.booking.ref}</div>
      <p style={{ maxWidth: 420, margin: '0 auto', color: 'var(--muted)' }}>{t('confirm_msg')}</p>
      <p className="pay-note">{t('pay_note')}</p>
      {R.date && <p className="pay-note">{t('final_pax_by')} <b>{isoMinus(R.date, RULES.finalPaxDays)}</b>.</p>}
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
