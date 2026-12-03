/* App.jsx — Lapprenti UPM customer site: shared state, short pages, footer */
import { useCallback, useEffect, useRef, useState } from 'react'
import { LangContext, makeT, useLang } from './i18n.js'
import Nav from './components/Nav.jsx'
import Formpage, { defaultR } from './components/Formpage.jsx'
import { LoginModal, CalendarModal, AiModal } from './components/Popup.jsx'
import Chatbot from './components/Chatbot.jsx'
import Profile from './components/Profile.jsx'
import EventPage, { fmtTime } from './components/EventPage.jsx'
import { customer } from './auth.js'

const asList = x => (Array.isArray(x) ? x : [])
const getJSON = url => fetch(url).then(r => r.json())

export default function App() {
  const [lang, setLangState] = useState(() => localStorage.getItem('lang') || 'en')
  const [data, setData] = useState({ menu: [], eventTypes: [], packages: [], meals: {}, events: [] })
  const [page, setPage] = useState('home')
  const [eventId, setEventId] = useState(null)   // event shown on the 'event' page
  const [menuTab, setMenuTab] = useState(0)
  const [user, setUser] = useState(null)
  const [loginLabel, setLoginLabel] = useState('')
  const [R, setR] = useState(defaultR)
  const [modal, setModal] = useState(null) // 'login' | 'cal' | 'ai' | null
  const [toastMsg, setToastMsg] = useState('')
  const [toastOn, setToastOn] = useState(false)
  const toastTimer = useRef(null)

  const setLang = l => { setLangState(l); localStorage.setItem('lang', l) }
  const t = makeT(lang)

  const toast = useCallback(msg => {
    setToastMsg(msg); setToastOn(true)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastOn(false), 2600)
  }, [])

  /* boot: load the catalogue from the API */
  useEffect(() => {
    Promise.all([
      getJSON('/api/menu'), getJSON('/api/event-types'), getJSON('/api/packages'),
      getJSON('/api/meals'), getJSON('/api/events'),
    ]).then(([menu, eventTypes, packages, meals, events]) => {
      setData({
        menu: asList(menu), eventTypes: asList(eventTypes), packages: asList(packages),
        meals: meals && !meals.error ? meals : {}, events: asList(events),
      })
    }).catch(() => {})
  }, [])
  /* seats left change after a reservation */
  const reloadEvents = () => getJSON('/api/events').then(ev => setData(d => ({ ...d, events: asList(ev) }))).catch(() => {})

  const go = p => {
    setPage(p)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const scrollToWizard = () =>
    setTimeout(() => document.getElementById('wizard')?.scrollIntoView({ behavior: 'smooth' }), 80)

  /* calendar -> reservation */
  const pickDate = iso => {
    setModal(null)
    toast((lang === 'en' ? 'Date selected: ' : 'Tarikh dipilih: ') + iso)
    go('reservation')
    setR(r => ({ ...r, date: iso, step: 0, booking: null, eventType: r.eventType || data.eventTypes[0]?.id || null }))
    scrollToWizard()
  }
  /* AI set -> pick its three courses in the meal step, leaving only the drinks */
  const applyAiSet = rec => {
    setModal(null)
    const pick = course => {
      const list = data.meals[course] || []
      const i = list.findIndex(d => d.name === rec[course].name)
      return i >= 0 ? i : list.length   // not on the list: it is added as an extra card
    }
    setR(r => ({
      ...r, aiSet: rec, mealTab: 'drinks',
      meal: { ...r.meal, appetizer: pick('appetizer'), main: pick('main'), dessert: pick('dessert') },
    }))
    scrollToWizard()
    toast(lang === 'en' ? 'Set selected — now choose your drinks' : 'Set dipilih — sila pilih minuman anda')
  }
  const onLogin = (u, email) => {
    setUser(u)
    setLoginLabel((lang === 'en' ? 'Hi, ' : 'Hai, ') + email.split('@')[0])
    setModal(null)
    toast(lang === 'en' ? 'Signed in successfully' : 'Berjaya log masuk')
  }
  /* back to the home page with the plain Login button */
  const onLogout = () => {
    customer.signOut()   // ends the Supabase session
    setUser(null)
    setLoginLabel('')
    go('home')
    toast(t('signed_out'))
  }

  return (
    <LangContext.Provider value={{ lang, setLang, t }}>
      {/* signed in: the "Hi, name" button opens the profile */}
      <Nav page={page} go={go} loginLabel={loginLabel} onLogin={() => (user ? go('profile') : setModal('login'))} />

      <main className={page === 'home' ? 'on-home' : ''}>
        {page === 'home' && <Home go={go} menu={data.menu} toast={toast} openMenu={i => { setMenuTab(i); go('menu') }} />}
        {page === 'about' && <About />}
        {page === 'menu' && <MenuPage menu={data.menu} tab={menuTab} setTab={setMenuTab} />}
        {page === 'events' && <EventsPage events={data.events} openEvent={id => { setEventId(id); go('event') }} />}
        {page === 'event' && (
          <EventPage eventId={eventId} user={user} go={go} toast={toast}
            openLogin={() => setModal('login')} onReserved={reloadEvents} />
        )}
        {page === 'reservation' && (
          <Formpage
            R={R} setR={setR} data={data} user={user} toast={toast}
            onScrollToWizard={scrollToWizard}
            openCalendar={() => setModal('cal')} openAi={() => setModal('ai')}
          />
        )}
        {page === 'contact' && <Contact toast={toast} />}
        {page === 'profile' && user && <Profile user={user} eventTypes={data.eventTypes} go={go} onLogout={onLogout} />}
      </main>

      <Footer />

      <LoginModal open={modal === 'login'} onClose={() => setModal(null)} onLogin={onLogin} toast={toast} />
      <CalendarModal open={modal === 'cal'} onClose={() => setModal(null)} onPick={pickDate} />
      <AiModal open={modal === 'ai'} onClose={() => setModal(null)} onUse={page === 'reservation' && R.step === 2 && !R.booking ? applyAiSet : null} toast={toast} />

      <Chatbot />

      <div className={'toast' + (toastOn ? ' show' : '')}>{toastMsg}</div>
    </LangContext.Provider>
  )
}

/* ---------- service photo card (home + events) ---------- */
const EVENT_PHOTOS = ['/images/events.jpg', '/images/event-wedding.jpg', '/images/event-birthday.jpg']
const CATERING_PHOTOS = ['/images/catering.jpg', '/images/catering-buffet.jpg', '/images/catering-plated.jpg']

function ServiceCard({ photos, title, text }) {
  const [shown, setShown] = useState(0)
  const [paused, setPaused] = useState(false)

  // change photo every few seconds, except while the card is hovered
  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => setShown(n => (n + 1) % photos.length), 4000)
    return () => clearInterval(timer)
  }, [paused, photos.length])

  return (
    <div className="item" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {photos.map((src, n) => <img key={src} src={src} alt={title} className={n === shown ? 'on' : ''} />)}
      <div className="slide-dots">
        {photos.map((src, n) => <button key={src} className={n === shown ? 'on' : ''} aria-label={`${title} ${n + 1}`} onClick={() => setShown(n)} />)}
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  )
}

/* ---------- home ---------- */
function Home({ go, menu, toast, openMenu }) {
  const { t } = useLang()
  return (
    <section className="page show" id="page-home">
      <div className="hero">
        <div className="hero-content">
          <div className="hero-welcome">{t('welcome')}</div>
          <h1>L'apprenti UPM</h1>
          <div className="hero-rule" />
          <p className="lead">{t('hero_lead')}</p>
          <div className="hero-actions">
            <button className="btn" style={{ color: 'var(--cream)', borderColor: 'var(--brass)' }} onClick={() => go('about')}>{t('find_more')}</button>
            <button className="btn btn-solid btn-float" onClick={() => go('reservation')}>{t('reserve_now')}</button>
          </div>
        </div>
        <button className="scroll-cue" aria-label={t('scroll_down')} onClick={() => document.getElementById('story').scrollIntoView()}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
        </button>
      </div>
      <div className="story-strip" id="story">
        <div className="container">
          <StoryLayout />
        </div>
      </div>
      <div className="section container">
        <h2 className="rule-title">{t('great_services')}</h2>
        <div className="trio">
          <ServiceCard photos={EVENT_PHOTOS} title={t('svc_events')} text={t('svc_events_d')} />
          <ServiceCard photos={CATERING_PHOTOS} title={t('svc_catering')} text={t('svc_catering_d')} />
        </div>
        <div className="home-cta">
          <button className="btn btn-solid" onClick={() => go('reservation')}>{t('book_now')}</button>
        </div>
      </div>
      <div className="section container">
        <h2 className="rule-title">{t('discover_menu')}</h2>
        <div className="menu-cats">
          {MENU_CATS.map((k, i) => (
            <div className="menu-cat" key={k}>
              <h3>{t(k)}</h3>
              <ul>{menu.filter(m => m.category === k).slice(0, 3).map(d => <li key={d.id}>{d.name}</li>)}</ul>
              <button className="btn btn-sm" onClick={() => openMenu(i)}>{t('view_menu')}</button>
            </div>
          ))}
        </div>
      </div>
      <div className="home-contact">
        <img className="contact-photo" src="/images/home.jpeg" alt="" />
        <div className="container">
          <h2 className="rule-title">{t('contact_us')}</h2>
          <div className="contact-form-wrap">
            <ContactForm toast={toast} compact />
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------- our story (shared by home + about) ---------- */
function StoryLayout() {
  const { t } = useLang()
  return (
    <div className="about-wrap story-layout">
      <div className="section-head">
        <div className="eyebrow">{t('since_1989')}</div>
        <h2>{t('our_story')}</h2>
      </div>
      <div className="about-figure">
        <div className="photo">
          <img src="/images/restaurant.jpg" alt="Lapprenti UPM" />
        </div>
      </div>
      <div className="about-text">
        <p>{t('about_p1')}</p>
        <p>{t('about_p2')}</p>
        <div className="about-stats">
          <div><b>35+</b><span>{t('stat_years')}</span></div>
          <div><b>500+</b><span>{t('stat_events')}</span></div>
          <div><b>3</b><span>{t('stat_courses')}</span></div>
        </div>
      </div>
    </div>
  )
}

/* ---------- about ---------- */
function About() {
  return (
    <section className="page show" id="page-about">
      <div className="section container">
        <StoryLayout />
      </div>
    </section>
  )
}

/* ---------- menu ---------- */
const MENU_CATS = ['starters', 'mains', 'desserts', 'beverages']
function MenuPage({ menu, tab, setTab }) {
  const { t } = useLang()
  const items = menu.filter(m => m.category === MENU_CATS[tab])
  return (
    <section className="page show" id="page-menu">
      <div className="section container">
        <div className="section-head">
          <div className="eyebrow">{t('ala_carte')}</div>
          <h2>{t('exquisite_menu')}</h2>
          <p>{t('menu_sub')}</p>
        </div>
        <div className="menu-tabs">
          {MENU_CATS.map((k, i) => (
            <button key={k} className={i === tab ? 'on' : ''} onClick={() => setTab(i)}>{t(k)}</button>
          ))}
        </div>
        <div className="menu-grid">
          {items.map(d => (
            <div className="menu-item" key={d.id}>
              <div><div className="mi-name">{d.name}</div><div className="mi-desc">{d.desc}</div></div>
              <div className="dots"></div><div className="mi-price">RM {d.price}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ---------- events ---------- */
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function EventsPage({ events, openEvent }) {
  const { t } = useLang()
  const upcoming = events.filter(e => e.date && e.closed !== 'over')   // finished events drop off the list
  return (
    <section className="page show" id="page-events">
      <div className="section container">
        <div className="section-head">
          <div className="eyebrow">{t('what_we_offer')}</div>
          <h2>{t('great_services')}</h2>
        </div>
        <div className="trio">
          <ServiceCard photos={EVENT_PHOTOS} title={t('svc_events')} text={t('ev_hall')} />
          <ServiceCard photos={CATERING_PHOTOS} title={t('svc_catering')} text={t('ev_cat')} />
        </div>
        <div className="section-head" style={{ marginTop: 70 }}>
          <div className="eyebrow">{t('discover')}</div>
          <h2>{t('upcoming')}</h2>
        </div>
        <div className="events-grid">
          {upcoming.map(e => (
            <div className="event-card event-link" key={e.id} role="button" tabIndex={0}
              onClick={() => openEvent(e.id)} onKeyDown={k => { if (k.key === 'Enter') openEvent(e.id) }}>
              <div className="event-date"><b>{Number(e.date.slice(8, 10))}</b><span>{MONTHS_SHORT[Number(e.date.slice(5, 7)) - 1]}</span></div>
              <div className="ev-card-body">
                <h3>{e.title}</h3>
                <div className="ev-meta">{fmtTime(e.start)}{e.end ? ' – ' + fmtTime(e.end) : ''} · {e.venue}</div>
                <div className="ev-meta ev-price">
                  RM{e.price} {t('per_pax')} · {e.closed === 'full' ? t('ev_full_short') : e.closed === 'deadline' ? t('ev_closed') : `${e.seatsLeft} ${t('ev_seats_left')}`}
                </div>
                <button className="btn btn-sm">{t('join_now')}</button>
              </div>
              {e.poster && <img className="ev-thumb" src={e.poster} alt="" />}
            </div>
          ))}
        </div>
        {upcoming.length === 0 && <p className="bk-empty">{t('ev_none')}</p>}
      </div>
    </section>
  )
}

/* ---------- contact (form shared by home + contact) ---------- */
function ContactForm({ toast, compact }) {
  const { lang, t } = useLang()
  const hint = k => compact ? t(k) : undefined
  const en = lang === 'en'
  const [sending, setSending] = useState(false)
  // save the message for the staff (admin dashboard > Messages), then clear the form
  const send = async e => {
    e.preventDefault()
    const form = e.currentTarget
    const f = Object.fromEntries(new FormData(form))
    if (!f.name.trim()) { toast(en ? 'Please enter your name' : 'Sila masukkan nama anda'); return }
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) { toast(en ? 'Please enter a valid email' : 'Sila masukkan e-mel yang sah'); return }
    if (!f.message.trim()) { toast(en ? 'Please write your message' : 'Sila tulis mesej anda'); return }
    setSending(true)
    try {
      const res = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, lang }) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { toast(json.error || (en ? 'Could not send your message' : 'Mesej tidak dapat dihantar')); return }
      toast(en ? 'Message sent — we will reply soon!' : 'Mesej dihantar — kami akan balas!')
      form.reset()
    } catch {
      toast(en ? 'No connection — please try again' : 'Tiada sambungan — sila cuba lagi')
    } finally {
      setSending(false)
    }
  }
  return (
    <form className="about-text" onSubmit={send} noValidate>
      <h3 style={{ fontSize: '1.7rem' }}>{t('send_msg')}</h3>
      <div className="form-grid" style={{ marginTop: 16 }}>
        <div className="field"><label>{t('f_name')}</label><input name="name" type="text" placeholder={hint('f_name')} /></div>
        <div className="field"><label>{t('f_phone')}</label><input name="phone" type="tel" placeholder={hint('f_phone')} /></div>
        <div className="field full"><label>{t('f_email')}</label><input name="email" type="email" placeholder={hint('f_email')} /></div>
        <div className="field full"><label>{t('f_msg')}</label><textarea name="message" placeholder={hint('f_msg')}></textarea></div>
      </div>
      <button type="submit" className="btn btn-solid" style={{ marginTop: 16 }} disabled={sending}>
        {sending ? (en ? 'Sending…' : 'Menghantar…') : t('send')}
      </button>
    </form>
  )
}

function Contact({ toast }) {
  const { t } = useLang()
  return (
    <section className="page show" id="page-contact">
      <div className="section container">
        <div className="section-head">
          <div className="eyebrow">{t('get_in_touch')}</div>
          <h2>{t('contact_us')}</h2>
          <p>{t('contact_sub')}</p>
        </div>
        <div className="about-wrap" style={{ alignItems: 'flex-start' }}>
          <div className="about-text">
            <h3 style={{ fontSize: '1.7rem' }}>{t('contacts')}</h3>
            <p style={{ marginTop: 10 }}>+60 3-1234 5678<br />events@lapprenti-upm.my<br />Faculty of Hospitality, UPM Serdang, Selangor</p>
            <h3 style={{ fontSize: '1.7rem', marginTop: 26 }}>{t('working_hours')}</h3>
            <p style={{ marginTop: 10 }}>
              <span>{t('mon_thu')}</span>: 10am – 9pm<br />
              <span>{t('friday')}</span>: 2pm – 11pm<br />
              <span>{t('weekend')}</span>: 10am – 8pm
            </p>
          </div>
          <ContactForm toast={toast} />
        </div>
      </div>
    </section>
  )
}

/* ---------- footer ---------- */
function Footer() {
  const { t } = useLang()
  return (
    <footer>
      <div className="container foot-grid">
        <div>
          <div className="logo">LAPPRENTI<small style={{ color: 'var(--brass)' }}>Restaurant · Catering · UPM</small></div>
          <p style={{ marginTop: 14, maxWidth: 240 }}>{t('foot_about')}</p>
        </div>
        <div><h4>{t('contacts')}</h4><ul><li>+60 3-1234 5678</li><li>events@lapprenti-upm.my</li><li>UPM Serdang, Selangor</li></ul></div>
        <div><h4>{t('working_hours')}</h4><ul><li>Mon–Thu · 10am–9pm</li><li>Fri · 2pm–11pm</li><li>Sat–Sun · 10am–8pm</li></ul></div>
        <div><h4>{t('socials')}</h4><ul><li>Instagram</li><li>Facebook</li><li>Website</li></ul></div>
      </div>
      <div className="foot-bottom">© 1989–2026 Lapprenti UPM · <span>{t('foot_rights')}</span> · <a href="/admin" style={{ color: 'var(--brass)' }}>Admin</a></div>
    </footer>
  )
}
