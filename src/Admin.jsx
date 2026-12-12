/* Admin.jsx — L'apprenti UPM marketing-team dashboard (login gate + 8 views) */
import { Fragment, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
// the Dashboard (and its chart library) loads as its own file, so the rest of the admin page stays small
const AdminDashboard = lazy(() => import('./AdminDashboard.jsx'))
import { staff } from './auth.js'

const VIEWS = [
  ['dashboard', 'Dashboard', 'Dashboard'],
  ['bookings', 'Bookings', 'Booking Schedule'],
  ['availability', 'Availability', 'Hall Availability'],
  ['menu', 'Menus & Prices', 'Menus & Prices'],
  ['events', 'Events', 'Events'],
  ['packages', 'Packages', 'Packages'],
  ['faq', 'Chatbot Knowledge', 'FAQ & Chatbot Knowledge'],
  ['inquiries', 'Inquiries', 'Customer Inquiries'],
  ['messages', 'Messages', 'Contact Us Messages'],
]

const inp = { border: '1px solid var(--line)', borderRadius: 6, padding: 6, fontFamily: "'Jost'" }

export default function Admin() {
  const [loggedIn, setLoggedIn] = useState(false)
  const [adminName, setAdminName] = useState(() => staff.get()?.name || 'Marketing Team')
  const [view, setView] = useState('dashboard')
  const [email, setEmail] = useState('lapprentirestaurant.upm@gmail.com')
  const [pass, setPass] = useState('admin123')
  const [toastMsg, setToastMsg] = useState('')
  const [toastOn, setToastOn] = useState(false)
  const toastTimer = useRef(null)

  const toast = useCallback(m => {
    setToastMsg(m); setToastOn(true)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastOn(false), 2400)
  }, [])

  /* fetch with the staff's Supabase session (refreshed automatically); back to the login when it ends */
  const api = useCallback(async (path, method = 'GET', body) => {
    const res = await staff.authFetch(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (res.status === 401) { staff.set(null); setLoggedIn(false); toast('Your session ended — please sign in again') }
    return res
  }, [toast])

  /* auto-resume an earlier session (e.g. after signing in from the customer pop-up) */
  useEffect(() => {
    if (!staff.get()) return
    staff.authFetch('/api/admin/stats').then(r => {
      if (r.ok) setLoggedIn(true)
      else staff.set(null)
    }).catch(() => {})
  }, [])

  const login = async () => {
    const res = await fetch('/api/admin/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password: pass }),
    })
    if (!res.ok) { toast('Invalid credentials'); return }
    const json = await res.json()
    staff.set({ access_token: json.token, refresh_token: json.refresh_token, expires_at: json.expires_at, name: json.admin.name })
    setAdminName(json.admin.name)
    setLoggedIn(true)
  }
  const logout = async () => { await staff.signOut(); location.reload() }

  const delItem = async (col, id, reload) => {
    if (!confirm('Delete this item?')) return
    await api(`/api/admin/${col}/${id}`, 'DELETE')
    toast('Deleted'); reload()
  }

  /* ---------- "new" badges in the sidebar ----------
     bookings / inquiries: made since this browser last opened that section (saved in localStorage)
     messages: Contact Us messages not marked as replied yet */
  const [counts, setCounts] = useState({ bookings: 0, inquiries: 0, messages: 0 })
  const lastCounts = useRef(null)
  const seenTime = key => {
    const seen = JSON.parse(localStorage.getItem('lapAdminSeen') || '{}')
    if (!seen[key]) { seen[key] = new Date().toISOString(); localStorage.setItem('lapAdminSeen', JSON.stringify(seen)) }
    return seen[key]
  }
  const markSeen = key => {
    const seen = JSON.parse(localStorage.getItem('lapAdminSeen') || '{}')
    seen[key] = new Date().toISOString()
    localStorage.setItem('lapAdminSeen', JSON.stringify(seen))
  }
  const refreshCounts = useCallback(async () => {
    const q = `bookings=${encodeURIComponent(seenTime('bookings'))}&inquiries=${encodeURIComponent(seenTime('inquiries'))}`
    const res = await api('/api/admin/new-counts?' + q).catch(() => null)
    if (!res || !res.ok) return
    const c = await res.json()
    // tell the team when something new has come in since the last check
    const before = lastCounts.current
    if (before) {
      const news = [
        c.bookings > before.bookings && `${c.bookings - before.bookings} booking${c.bookings - before.bookings > 1 ? 's' : ''}`,
        c.messages > before.messages && `${c.messages - before.messages} message${c.messages - before.messages > 1 ? 's' : ''}`,
        c.inquiries > before.inquiries && `${c.inquiries - before.inquiries} chatbot inquir${c.inquiries - before.inquiries > 1 ? 'ies' : 'y'}`,
      ].filter(Boolean)
      if (news.length) toast('New: ' + news.join(', '))
    }
    lastCounts.current = c
    setCounts(c)
  }, [api, toast])

  /* check now, every 30 seconds while signed in, and straight away when staff come back to this tab
     (browsers slow timers down in background tabs, so a booking made in another tab shows up at once) */
  useEffect(() => {
    if (!loggedIn) return
    refreshCounts()
    const timer = setInterval(refreshCounts, 30000)
    const onBack = () => { if (document.visibilityState === 'visible') refreshCounts() }
    document.addEventListener('visibilitychange', onBack)
    window.addEventListener('focus', onBack)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onBack); window.removeEventListener('focus', onBack) }
  }, [loggedIn, refreshCounts])

  /* the browser tab shows the total too, e.g. "(3) L'apprenti UPM — Admin Dashboard" */
  useEffect(() => {
    const total = counts.bookings + counts.inquiries + counts.messages
    const base = document.title.replace(/^\(\d+\) /, '')
    document.title = total ? `(${total}) ${base}` : base
  }, [counts])

  /* opening Bookings or Inquiries clears its badge; the rows that were new keep a NEW tag while the page is open */
  const [newSince, setNewSince] = useState({})
  const openView = key => {
    setView(key)
    if (key === 'bookings' || key === 'inquiries') {
      if (view !== key) { const last = seenTime(key); setNewSince(n => ({ ...n, [key]: last })) }   // the last visit, read before it is reset
      markSeen(key)
      lastCounts.current = lastCounts.current && { ...lastCounts.current, [key]: 0 }
      setCounts(c => ({ ...c, [key]: 0 }))
    }
  }

  const title = VIEWS.find(v => v[0] === view)[2]
  const props = { api, toast, delItem, refreshCounts }

  return (
    <>
      {!loggedIn && (
        <div className="gate">
          <div className="card">
            <h1>L'apprenti UPM</h1>
            <p className="sub">Marketing Team · Admin Dashboard</p>
            <div className="hint">Demo login — lapprentirestaurant.upm@gmail.com / admin123</div>
            <div className="field"><label>Email</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
            <div className="field"><label>Password</label>
              <input type="password" value={pass} onChange={e => setPass(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') login() }} /></div>
            <button className="btn btn-solid" style={{ width: '100%', marginTop: 8 }} onClick={login}>Sign In</button>
            <p style={{ marginTop: 18, fontSize: '.76rem' }}><a href="/" style={{ color: 'var(--brass-deep)' }}>← Back to customer site</a></p>
          </div>
        </div>
      )}

      <div className={'shell' + (loggedIn ? ' show' : '')}>
        <aside className="side">
          <div className="brand">L'APPRENTI<small>Admin Console</small></div>
          <nav>
            {VIEWS.map(([key, label]) => (
              <a key={key} className={view === key ? 'on' : ''} onClick={() => openView(key)}>
                {label}
                {counts[key] > 0 && <span className="badge" title={key === 'messages' ? 'Waiting for a reply' : 'New since you last looked'}>{counts[key] > 99 ? '99+' : counts[key]}</span>}
              </a>
            ))}
          </nav>
          <button className="btn logout" onClick={logout}>Log Out</button>
        </aside>

        <div className="main">
          <div className="top">
            <h2>{title}</h2>
            <div className="who">Signed in as <b>{adminName}</b></div>
          </div>
          {loggedIn && (
            <section className="view show">
              {view === 'dashboard' && <Suspense fallback={<p className="dash-empty">Loading dashboard…</p>}><AdminDashboard api={api} go={openView} /></Suspense>}
              {view === 'bookings' && <Bookings {...props} newSince={newSince.bookings} newCount={counts.bookings} />}
              {view === 'menu' && <MenuView {...props} />}
              {view === 'events' && <EventsView {...props} />}
              {view === 'packages' && <PackagesView {...props} />}
              {view === 'faq' && <FaqView {...props} />}
              {view === 'inquiries' && <Inquiries {...props} />}
              {view === 'messages' && <Messages {...props} />}
              {view === 'availability' && <Availability {...props} />}
            </section>
          )}
        </div>
      </div>

      <div className={'toast' + (toastOn ? ' show' : '')}>{toastMsg}</div>
    </>
  )
}

/* load a JSON list and give back a reload function */
function useLoad(api, path) {
  const [data, setData] = useState(null)
  const [n, setN] = useState(0)
  useEffect(() => {
    let alive = true
    api(path).then(r => r.json()).then(j => { if (alive) setData(j) }).catch(() => {})
    return () => { alive = false }
  }, [api, path, n])
  return [data, () => setN(x => x + 1)]
}

/* ---------- dashboard ---------- */
/* ---------- bookings ---------- */
function Bookings({ api, toast, newSince, newCount }) {
  const [list, reload] = useLoad(api, '/api/bookings')
  const [pkgList] = useLoad(api, '/api/packages')
  const [typeList] = useLoad(api, '/api/event-types')
  /* show names, not ids (e.g. "Executive Lunch – Buffet" instead of exec-lunch-buffet) */
  const names = {
    pkg: Object.fromEntries((Array.isArray(pkgList) ? pkgList : []).map(p => [p.id, p.name])),
    type: Object.fromEntries((Array.isArray(typeList) ? typeList : []).map(e => [e.id, e.name])),
  }
  /* a booking that arrives while this page is open: load the table again so it appears at the top */
  const firstCount = useRef(true)
  useEffect(() => {
    if (firstCount.current) { firstCount.current = false; return }
    if (newCount > 0) reload()
  }, [newCount])   // eslint-disable-line react-hooks/exhaustive-deps
  const isNew = b => newSince && b.createdAt && new Date(b.createdAt) > new Date(newSince)
  const setStatus = async (id, status) => {
    await api('/api/bookings/' + id, 'PUT', { status })
    toast('Booking ' + status); reload()
  }
  const [open, setOpen] = useState(null)   // id of the booking whose details are shown
  /* only bookings that are over (date passed) or cancelled can be deleted; the server checks this too */
  const canDelete = b => b.status === 'cancelled' || (b.date && b.date < todayIso())
  const remove = async b => {
    if (!confirm(`Delete booking ${b.ref}${b.customer?.name ? ' (' + b.customer.name + ')' : ''}?\n\nThis removes it for good and it will no longer count in the dashboard totals.`)) return
    const res = await api('/api/bookings/' + b.id, 'DELETE')
    const j = await res.json().catch(() => ({}))
    if (!res.ok) return toast(j.error || 'Could not delete')
    if (open === b.id) setOpen(null)
    toast('Booking ' + b.ref + ' deleted'); reload()
  }
  const all = Array.isArray(list) ? list.slice().reverse() : []
  const isPast = b => !!(b.date && b.date < todayIso())
  const doneCount = all.filter(canDelete).length
  /* All / Upcoming / Past & cancelled (the ones the team can remove) */
  const [show, setShow] = useState('all')
  const rows = show === 'done' ? all.filter(canDelete) : show === 'upcoming' ? all.filter(b => !canDelete(b)) : all
  return (
    <div className="panel">
      <h3>Booking Schedule <button className="btn btn-xs" onClick={reload}>Refresh</button></h3>
      <div className="sched-bar">
        <div className="seg" role="tablist" aria-label="Show bookings">
          {[['all', `All (${all.length})`], ['upcoming', `Upcoming (${all.length - doneCount})`], ['done', `Past & cancelled (${doneCount})`]].map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={show === k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{label}</button>
          ))}
        </div>
        {doneCount > 0 && show !== 'done' && (
          <p className="sched-hint"><b>{doneCount}</b> booking{doneCount === 1 ? ' is' : 's are'} past or cancelled (highlighted) and can be removed with <b>Delete</b>.</p>
        )}
      </div>
      <div className="table-wrap">
      <table className="bookings-table">
        <thead><tr><th>Ref</th><th>Event</th><th>Date / Time</th><th>Guests</th><th>Package</th><th>Payment</th><th>Status</th><th>Actions</th><th aria-label="Details"></th></tr></thead>
        <tbody>
          {rows.map(b => (
            <Fragment key={b.id}>
              <tr className={(isNew(b) ? 'is-new' : '') + (open === b.id ? ' is-open' : '') + (canDelete(b) ? ' can-remove' : '') + (isPast(b) ? ' is-past' : '')}>
                <td><b>{b.ref}</b>{isNew(b) && <span className="pill new">New</span>}{needsInvoice(b) && <span className="pill invoice" title="Billing invoice requested">Invoice</span>}{menuTodo(b) && <span className="pill menu-todo" title="Chef's-menu package: contact the customer to confirm the menu">Menu to confirm</span>}</td>
                <td>{b.kind === 'event' ? 'Event seats' : names.type[b.eventType] || b.eventType}{b.service === 'delivery' && <span className="pill delivery" title={'Catering delivered to ' + (b.venue || 'the customer')}>Delivery</span>}{b.eventName ? <><br /><small style={{ color: 'var(--muted)' }}>{b.eventName}</small></> : null}</td>
                <td>{b.date || '—'} {b.time || ''}</td>
                <td>{b.guests} pax</td>
                <td>{b.kind === 'event' ? 'Per pax' : names.pkg[b.packageId] || b.packageId || '—'} · RM {(b.total || 0).toLocaleString()}</td>
                <td>{b.payment}</td>
                <td><span className={'pill ' + b.status}>{b.status}</span>{isPast(b) && <span className="pill past" title="The event date has passed: settled, can be removed">Past</span>}</td>
                <td className="actions">
                  {b.status !== 'confirmed' && <button className="btn btn-xs" onClick={() => setStatus(b.id, 'confirmed')}>Confirm</button>}
                  {b.status !== 'cancelled' && !canDelete(b) && <button className="btn btn-xs btn-danger" onClick={() => setStatus(b.id, 'cancelled')}>Cancel</button>}
                  {canDelete(b) && <button className="btn btn-xs btn-danger btn-del" title="Remove this past or cancelled booking" onClick={() => remove(b)}>Delete</button>}
                </td>
                <td className="info-cell">
                  <button className={'info-btn' + (open === b.id ? ' on' : '')} title="Customer details" aria-label={'Details for ' + b.ref}
                    aria-expanded={open === b.id} onClick={() => setOpen(open === b.id ? null : b.id)}>i</button>
                </td>
              </tr>
              {open === b.id && <tr className="detail-row"><td colSpan="9"><BookingDetails b={b} names={names} api={api} toast={toast} onSaved={reload} /></td></tr>}
            </Fragment>
          ))}
          {list && rows.length === 0 && (
            <tr><td colSpan="9" style={{ textAlign: 'center', color: 'var(--muted)', padding: 30 }}>{show === 'done' ? 'No past or cancelled bookings to remove.' : show === 'upcoming' ? 'No upcoming bookings.' : 'No bookings yet. Create one from the customer site.'}</td></tr>
          )}
        </tbody>
      </table>
      </div>
    </div>
  )
}

/* everything the team needs to contact the customer about a booking */
function BookingDetails({ b, names = { pkg: {}, type: {} }, api, toast, onSaved }) {
  const c = b.customer || {}
  const m = b.meal || {}
  const phone = String(c.phone || '').replace(/[^\d+]/g, '')
  const wa = phone.replace(/^\+/, '').replace(/^0/, '60')   // WhatsApp needs the country code (Malaysia 60)
  const row = (label, value) => value ? <div className="d-row"><span>{label}</span><b>{value}</b></div> : null
  return (
    <div className="booking-details">
      <div className="d-col">
        <h4>Customer</h4>
        {row('Name', c.name)}
        {row('Phone', c.phone && <><a href={'tel:' + phone}>{c.phone}</a> · <a href={'https://wa.me/' + wa} target="_blank" rel="noopener noreferrer">WhatsApp</a></>)}
        {row('Email', c.email && <a href={'mailto:' + c.email + '?subject=' + encodeURIComponent('Your booking ' + b.ref + " at L'apprenti")}>{c.email}</a>)}
        {row('Signed-in account', b.account && b.account !== c.email ? b.account : '')}
        {row('Department / Organisation', c.company)}
        {row('Address', c.address && <span className="multiline">{c.address}</span>)}
        {row('IC / Passport', c.ic)}
      </div>
      <div className="d-col">
        <h4>Booking</h4>
        {row('Reference', b.ref)}
        {b.kind !== 'event' && row('Where', b.service === 'delivery'
          ? <span className="multiline"><b className="tag-delivery">Catering delivery</b>{'\n'}{b.venue}{b.serviceStyle ? '\n' + b.serviceStyle : ''}</span>
          : "At the L'apprenti hall")}
        {row('Event type', b.kind !== 'event' ? (names.type[b.eventType] || b.eventType) : '')}
        {row('Date & time', `${b.date || '—'} ${b.time || ''}${b.duration ? ` · ${durationLabel(b.duration)}` : ''}`)}
        {row('Guests', b.guests + ' pax' + (b.vip ? ` · VIP ${b.vip}` : '') + (b.vegetarian ? ` · vegetarian ${b.vegetarian}` : ''))}
        {row('Seating', b.seating)}
        {row('Equipment', (b.equipment || []).join(', '))}
        {row('Package', b.kind !== 'event' ? (names.pkg[b.packageId] || b.packageId) : '')}
        {row('Budget', b.budget)}
        {row('Total', 'RM ' + (b.total || 0).toLocaleString() + ' · pay at the restaurant')}
        {b.kind !== 'event' && row('Meal', [m.appetizer, m.main, m.dessert, m.drinks].filter(Boolean).join(' · ') || 'Set by the chef (buffet / hi-tea)')}
        {row(b.kind === 'event' ? 'Dietary needs' : 'Food & other requests', b.special)}
        {row('Booked on', b.createdAt ? new Date(b.createdAt).toLocaleString('en-MY', { dateStyle: 'medium', timeStyle: 'short' }) : '')}
      </div>
      {chefMenu(b) && <MenuConfirm b={b} api={api} toast={toast} onSaved={onSaved} />}
      {needsInvoice(b) && <InvoiceDetails b={b} names={names} />}
    </div>
  )
}

/* the customer ticked "Need a billing invoice?" (older bookings: filled in one of its fields) */
const needsInvoice = b => { const c = b.customer || {}; return !!(b.invoice || c.job || c.bill || (c.company && !c.address)) }
/* buffet / hi-tea packages: no 3-course choice, so the team agrees the menu with the customer */
const chefMenu = b => b.kind === 'hall' && !(b.meal && b.meal.main)
const menuTodo = b => chefMenu(b) && !b.menuConfirmed && b.status !== 'cancelled' && !(b.date && b.date < todayIso())
const minusDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA') }

/* reminder + record of the menu agreed with the customer */
function MenuConfirm({ b, api, toast, onSaved }) {
  const [note, setNote] = useState(b.menuNote || '')
  const [busy, setBusy] = useState(false)
  const by = b.date ? minusDays(b.date, 3) : ''
  const overdue = by && by <= todayIso()
  const save = async confirmed => {
    if (!api) return
    setBusy(true)
    const res = await api('/api/bookings/' + b.id, 'PUT', { menuConfirmed: confirmed, menuNote: note })
    setBusy(false)
    if (!res.ok) { toast?.('Could not save'); return }
    toast?.(confirmed ? 'Menu confirmed for ' + b.ref : 'Saved')
    onSaved?.()
  }
  return (
    <div className={'menu-confirm' + (b.menuConfirmed ? ' done' : overdue ? ' overdue' : '')}>
      <div className="mc-head">
        <h5>Menu confirmation</h5>
        <span className={'pill ' + (b.menuConfirmed ? 'confirmed' : 'menu-todo')}>{b.menuConfirmed ? 'Confirmed' : 'To confirm'}</span>
      </div>
      {!b.menuConfirmed && (
        <p className="mc-reminder">
          This is a chef's-menu package (buffet / hi-tea). Please contact the customer to agree the menu
          {by && <> by <b>{by}</b>{overdue ? ' (overdue)' : ''}</>}, the same day the final number of guests is due.
          {b.vegetarian ? ` Remember the ${b.vegetarian} vegetarian meal${b.vegetarian === 1 ? '' : 's'}.` : ''}
        </p>
      )}
      <label className="mc-label" htmlFor={'mn-' + b.id}>Agreed menu / notes</label>
      <textarea id={'mn-' + b.id} rows="3" value={note} placeholder="e.g. Nasi minyak, ayam masak merah, kuih, teh tarik. 6 vegetarian sets." onChange={e => setNote(e.target.value)} />
      <div className="mc-actions">
        {b.menuConfirmed
          ? <><button className="btn btn-xs" disabled={busy} onClick={() => save(true)}>Save notes</button>
              <button className="btn btn-xs btn-ghost" disabled={busy} onClick={() => save(false)}>Undo confirmation</button></>
          : <><button className="btn btn-xs btn-solid" disabled={busy} onClick={() => save(true)}>Mark menu confirmed</button>
              <button className="btn btn-xs" disabled={busy} onClick={() => save(false)}>Save notes</button></>}
      </div>
    </div>
  )
}
const durationLabel = d => ({ 4: 'half day (4 hours)', 8: 'full day (8 hours)' }[d] || `${d} hours`)

/* everything needed to prepare the customer's invoice, plus a button to copy it as text */
function InvoiceDetails({ b, names = { pkg: {}, type: {} } }) {
  const c = b.customer || {}
  const pax = b.guests || 0
  const unit = pax ? (b.total || 0) / pax : 0
  const cap = s => String(s || '').replace(/^./, x => x.toUpperCase())
  const item = b.kind === 'event'
    ? `Event seats: ${b.eventName || 'Event'}`
    : `${names.pkg[b.packageId] || cap(b.packageId) || 'Catering'}${b.service === 'delivery' ? ' (delivered)' : ''}: ${names.type[b.eventType] || cap(b.eventType)}${b.eventName ? ' (' + b.eventName + ')' : ''}`
  const money = n => 'RM ' + Number(n || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const billTo = [
    ['Bill to', c.company && c.company.toLowerCase() !== 'individual' ? c.company : c.name],
    ['Attention', c.name],
    ['IC / Passport', c.ic],
    ['Job / Cost centre ID', c.job],
    ['Billing address', c.bill || c.address],
    ['Email', c.email],
    ['Phone', c.phone],
  ]
  const charges = [
    ['Booking reference', b.ref],
    ['Event date', `${b.date || '—'}${b.time ? ' ' + b.time : ''}`],
    ...(b.service === 'delivery' ? [['Delivered to', b.venue]] : []),
    ['Item', `${item} × ${pax} pax @ ${money(unit)}`],
    ['Total', money(b.total)],
    ['Payment', 'At the restaurant counter on the event day (QR payment or bank transfer)'],
  ]
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    const text = 'INVOICE DETAILS\n' + [...billTo, ...charges].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n')
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { /* clipboard blocked */ }
  }
  return (
    <div className="d-col invoice-box">
      <h4>Billing Invoice <span className="pill new">Requested</span>
        <button className="btn btn-xs" onClick={copy}>{copied ? 'Copied ✓' : 'Copy details'}</button>
      </h4>
      <div className="invoice-grid">
        {[['Bill to', billTo], ['Charges', charges]].map(([title, list]) => (
          <div key={title}>
            <h5>{title}</h5>
            {list.map(([k, v]) => (
              <div className={'d-row' + (k === 'Billing address' ? ' multiline' : '') + (k === 'Total' ? ' total' : '')} key={k}>
                <span>{k}</span><b>{v || <em className="missing">not given</em>}</b>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- availability: hall hours, weekly closed days, closures for a date ---------- */
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const HALF_HOURS = []
for (let h = 6; h <= 23; h++) for (const mm of ['00', '30']) HALF_HOURS.push(`${String(h).padStart(2, '0')}:${mm}`)
const STATUS_LABEL = { closed: 'Closed', booked: 'Fully booked', pending: 'Pending', available: 'Open' }
const todayIso = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)   // Malaysia date
const addDay = iso => new Date(new Date(iso + 'T00:00:00Z').getTime() + 86400000).toISOString().slice(0, 10)

function Availability({ api, toast }) {
  const [data, reload] = useLoad(api, '/api/admin/availability')
  const [hrs, setHrs] = useState(null)
  const [form, setForm] = useState({ from: todayIso(), to: '', kind: 'closed', blockFrom: '08:00', blockTo: '12:00', note: '' })
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (data && !data.error) setHrs({ openFrom: data.openFrom, openTo: data.openTo, closedDays: data.closedDays || [] }) }, [data])
  const setF = patch => setForm(f => ({ ...f, ...patch }))

  const saveHours = async () => {
    const res = await api('/api/admin/hall-hours', 'PUT', hrs)
    const j = await res.json().catch(() => ({}))
    if (!res.ok) return toast(j.error || 'Could not save')
    toast('Hall hours saved'); reload()
  }
  const toggleDay = d => setHrs(h => ({ ...h, closedDays: h.closedDays.includes(d) ? h.closedDays.filter(x => x !== d) : [...h.closedDays, d].sort() }))

  const saveDates = async () => {
    const last = form.to && form.to >= form.from ? form.to : form.from
    if (!form.from) return toast('Pick a date')
    const list = []
    for (let d = form.from; d <= last && list.length < 62; d = addDay(d)) list.push(d)
    const body = form.kind === 'partial'
      ? { blockFrom: form.blockFrom, blockTo: form.blockTo, note: form.note }
      : { status: form.kind, note: form.note }
    setBusy(true)
    for (const d of list) {
      const res = await api('/api/admin/availability/' + d, 'PUT', body)
      if (!res.ok) { const j = await res.json().catch(() => ({})); setBusy(false); return toast(j.error || 'Could not save ' + d) }
    }
    setBusy(false)
    toast(list.length > 1 ? `${list.length} dates saved` : 'Date saved')
    setF({ note: '' }); reload()
  }
  const remove = async date => {
    await api('/api/admin/availability/' + date, 'DELETE')
    toast('Back to normal: ' + date); reload()
  }

  /* public holidays: closed automatically; staff can open one (a date setting beats the holiday) */
  const [syncing, setSyncing] = useState(false)
  const syncHolidays = async () => {
    setSyncing(true)
    const res = await api('/api/admin/holidays/sync', 'POST')
    const j = await res.json().catch(() => ({}))
    setSyncing(false)
    toast(res.ok ? `${j.count} public holiday${j.count === 1 ? '' : 's'} loaded from Google` : (j.error || 'Could not load holidays'))
    if (res.ok) reload()
  }
  const openHoliday = async h => {
    const res = await api('/api/admin/availability/' + h.date, 'PUT', { status: 'available', note: 'Open on ' + h.name })
    if (res.ok) { toast(`${h.name}: the hall is open for bookings`); reload() }
  }
  const overrideFor = date => (data && data.overrides || []).find(o => o.date === date)

  const upcoming = (data && data.overrides || []).filter(o => o.date >= todayIso())
  return (
    <>
      <div className="panel">
        <h3>Hall Hours</h3>
        <p className="panel-note">The start times customers can choose, and the days the hall is normally closed.</p>
        {hrs && (
          <div className="inline-edit avail-form">
            <div className="field"><label>Earliest start</label>
              <select value={hrs.openFrom} onChange={e => { const v = e.target.value; setHrs(h => ({ ...h, openFrom: v })) }}>{HALF_HOURS.map(t => <option key={t}>{t}</option>)}</select></div>
            <div className="field"><label>Latest start</label>
              <select value={hrs.openTo} onChange={e => { const v = e.target.value; setHrs(h => ({ ...h, openTo: v })) }}>{HALF_HOURS.map(t => <option key={t}>{t}</option>)}</select></div>
            <div className="field"><label>Closed every</label>
              <div className="day-chips">
                {DAYS.map((d, i) => (
                  <button type="button" key={d} className={hrs.closedDays.includes(i) ? 'on' : ''} onClick={() => toggleDay(i)}>{d}</button>
                ))}
              </div>
            </div>
            <button className="btn btn-solid" onClick={saveHours}>Save hours</button>
          </div>
        )}
      </div>

      <div className="panel">
        <h3>Public Holidays
          {data && data.holidaysConnected && <button className="btn btn-xs" disabled={syncing} onClick={syncHolidays}>{syncing ? 'Syncing…' : 'Sync now'}</button>}
        </h3>
        <p className="panel-note">
          From Google’s “Holidays in Malaysia” calendar: national holidays plus {data?.holidayState || 'Selangor'}’s. The hall is closed on these days
          automatically; press <b>Open this day</b> if it will work that day.
          {data?.holidaysSyncedAt && <> Last updated {new Date(data.holidaysSyncedAt).toLocaleString('en-MY', { dateStyle: 'medium', timeStyle: 'short' })} (refreshes weekly).</>}
        </p>
        {data && !data.holidaysConnected && (
          <p className="dash-empty">Google is not connected yet. Add the GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY settings to load holidays automatically. Until then, close holidays below.</p>
        )}
        {data && data.holidaysConnected && (
          <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Holiday</th><th>Hall</th><th>Actions</th></tr></thead>
            <tbody>
              {(data.holidays || []).map(h => {
                const o = overrideFor(h.date)
                return (
                  <tr key={h.date}>
                    <td style={{ whiteSpace: 'nowrap' }}><b>{h.date}</b> <small style={{ color: 'var(--muted)' }}>{DAYS[new Date(h.date + 'T00:00:00Z').getUTCDay()]}</small></td>
                    <td>{h.name}</td>
                    <td>{o
                      ? <span className={'pill ' + (o.blockFrom ? 'partial' : o.status)}>{o.blockFrom ? 'Part closed' : (o.status === 'available' ? 'Open (staff)' : STATUS_LABEL[o.status])}</span>
                      : <span className="pill closed">Closed</span>}</td>
                    <td className="actions">{o
                      ? <button className="btn btn-xs" onClick={() => remove(h.date)}>Close for holiday</button>
                      : <button className="btn btn-xs" onClick={() => openHoliday(h)}>Open this day</button>}</td>
                  </tr>
                )
              })}
              {(data.holidays || []).length === 0 && (
                <tr><td colSpan="4" style={{ textAlign: 'center', color: 'var(--muted)', padding: 24 }}>No holidays loaded yet. Press “Sync now”.</td></tr>
              )}
            </tbody>
          </table>
          </div>
        )}
      </div>

      <div className="panel">
        <h3>Close or Change Dates</h3>
        <p className="panel-note">For emergency closing, public holidays, staff training or private use. Customers can't book a closed date or time, and Léa tells them the reason.</p>
        <div className="inline-edit avail-form">
          <div className="field"><label>From</label><input type="date" value={form.from} min={todayIso()} onChange={e => setF({ from: e.target.value })} /></div>
          <div className="field"><label>To (optional)</label><input type="date" value={form.to} min={form.from} onChange={e => setF({ to: e.target.value })} /></div>
          <div className="field"><label>What happens</label>
            <select value={form.kind} onChange={e => setF({ kind: e.target.value })}>
              <option value="closed">Closed all day</option>
              <option value="partial">Closed part of the day</option>
              <option value="booked">Mark fully booked</option>
              <option value="pending">Mark pending (on hold)</option>
              <option value="available">Open (even on a normal closed day)</option>
            </select>
          </div>
          {form.kind === 'partial' && <>
            <div className="field"><label>Closed from</label>
              <select value={form.blockFrom} onChange={e => setF({ blockFrom: e.target.value })}>{HALF_HOURS.map(t => <option key={t}>{t}</option>)}</select></div>
            <div className="field"><label>Until</label>
              <select value={form.blockTo} onChange={e => setF({ blockTo: e.target.value })}>{HALF_HOURS.map(t => <option key={t}>{t}</option>)}</select></div>
          </>}
          <div className="field grow"><label>Reason (customers see this)</label>
            <input value={form.note} maxLength={120} placeholder="e.g. Emergency closing, Public holiday" onChange={e => setF({ note: e.target.value })} /></div>
          <button className="btn btn-solid" disabled={busy} onClick={saveDates}>{busy ? 'Saving…' : 'Save'}</button>
        </div>

        <div className="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Status</th><th>Hours</th><th>Reason</th><th>Actions</th></tr></thead>
          <tbody>
            {upcoming.map(o => (
              <tr key={o.date}>
                <td><b>{o.date}</b> <small style={{ color: 'var(--muted)' }}>{DAYS[new Date(o.date + 'T00:00:00Z').getUTCDay()]}</small></td>
                <td><span className={'pill ' + (o.blockFrom ? 'partial' : o.status)}>{o.blockFrom ? 'Part closed' : STATUS_LABEL[o.status] || o.status}</span></td>
                <td>{o.blockFrom ? `Closed ${o.blockFrom} – ${o.blockTo}` : o.status === 'closed' ? 'All day' : '—'}</td>
                <td>{o.note || <span style={{ color: 'var(--muted)' }}>—</span>}</td>
                <td className="actions"><button className="btn btn-xs btn-danger" onClick={() => remove(o.date)}>Remove</button></td>
              </tr>
            ))}
            {data && upcoming.length === 0 && (
              <tr><td colSpan="5" style={{ textAlign: 'center', color: 'var(--muted)', padding: 24 }}>No closures or changes coming up. Every date follows the normal hours.</td></tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
    </>
  )
}

/* ---------- menu ---------- */
function MenuRow({ item, api, toast, onDelete }) {
  const [name, setName] = useState(item.name)
  const [desc, setDesc] = useState(item.desc)
  const [price, setPrice] = useState(item.price)
  const save = async () => {
    await api('/api/admin/menu/' + item.id, 'PUT', { name, desc, price: parseFloat(price) })
    toast('Menu item updated')
  }
  return (
    <tr>
      <td>{item.category}</td>
      <td><input value={name} onChange={e => setName(e.target.value)} style={{ ...inp, width: '100%' }} /></td>
      <td><input value={desc} onChange={e => setDesc(e.target.value)} style={{ ...inp, width: '100%' }} /></td>
      <td><input type="number" value={price} onChange={e => setPrice(e.target.value)} style={{ ...inp, width: 80 }} /></td>
      <td className="actions">
        <button className="btn btn-xs" onClick={save}>Save</button>
        <button className="btn btn-xs btn-danger" onClick={onDelete}>Delete</button>
      </td>
    </tr>
  )
}
function MenuView({ api, toast, delItem }) {
  const [items, reload] = useLoad(api, '/api/menu')
  const [cat, setCat] = useState('starters')
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [price, setPrice] = useState('')
  const add = async () => {
    if (!name) return toast('Enter a name')
    await api('/api/admin/menu', 'POST', { category: cat, name, desc, price: parseFloat(price) || 0 })
    setName(''); setDesc(''); setPrice('')
    toast('Menu item added'); reload()
  }
  return (
    <>
      <div className="panel">
        <h3>Add Menu Item</h3>
        <div className="inline-edit">
          <div className="field"><label>Category</label>
            <select value={cat} onChange={e => setCat(e.target.value)}>
              <option value="starters">Starters</option><option value="mains">Main Courses</option>
              <option value="desserts">Desserts</option><option value="beverages">Beverages</option>
            </select></div>
          <div className="field"><label>Name</label><input placeholder="Dish name" value={name} onChange={e => setName(e.target.value)} /></div>
          <div className="field"><label>Description</label><input placeholder="Short description" value={desc} onChange={e => setDesc(e.target.value)} /></div>
          <div className="field"><label>Price (RM)</label><input type="number" style={{ width: 90 }} value={price} onChange={e => setPrice(e.target.value)} /></div>
          <button className="btn btn-solid" onClick={add}>Add</button>
        </div>
      </div>
      <div className="panel">
        <h3>À la Carte Menu</h3>
        <table>
          <thead><tr><th>Category</th><th>Name</th><th>Description</th><th>Price</th><th>Actions</th></tr></thead>
          <tbody>
            {Array.isArray(items) && items.map(m => (
              <MenuRow key={m.id} item={m} api={api} toast={toast} onDelete={() => delItem('menu', m.id, reload)} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

/* ---------- events ---------- */
const EMPTY_EVENT = {
  title: '', organiser: 'L\'apprenti UPM', date: '', start: '12:00', end: '14:00', venue: '',
  price: '', seats: '', deadline: '', description: '', menu: '', contact: '', poster: '',
}
const PAY = { qr: 'QR', bank: 'Bank transfer', counter: 'At counter' }

/* who reserved seats for one event */
function EventReservations({ list }) {
  if (list.length === 0) return <p style={{ color: 'var(--muted)', padding: '6px 0' }}>No reservations yet.</p>
  return (
    <table className="sub-table">
      <thead><tr><th>Ref</th><th>Name</th><th>Phone</th><th>Email</th><th>Pax</th><th>Dietary</th><th>Payment</th><th>Total</th><th>Status</th></tr></thead>
      <tbody>
        {list.map(b => (
          <tr key={b.id}>
            <td><b>{b.ref}</b></td><td>{b.customer?.name}</td><td>{b.customer?.phone}</td><td>{b.customer?.email}</td>
            <td>{b.guests}</td><td>{b.special || '—'}</td><td>{PAY[b.payment] || b.payment}</td>
            <td>RM {(b.total || 0).toLocaleString()}</td><td><span className={'pill ' + b.status}>{b.status}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function EventsView({ api, toast, delItem }) {
  const [items, reload] = useLoad(api, '/api/events')
  const [bookings] = useLoad(api, '/api/bookings')
  const [f, setF] = useState(EMPTY_EVENT)
  const [editing, setEditing] = useState(null)   // id of the event being edited
  const [open, setOpen] = useState(null)         // id whose reservations are shown
  const [uploading, setUploading] = useState(false)
  const formRef = useRef(null)
  const ch = k => e => setF(s => ({ ...s, [k]: e.target.value }))

  /* poster: read the file, send it as a data URL, keep the returned link */
  const upload = e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 3 * 1024 * 1024) return toast('Poster must be 3 MB or smaller')
    const reader = new FileReader()
    reader.onload = async () => {
      setUploading(true)
      try {
        const res = await api('/api/admin/upload', 'POST', { dataUrl: reader.result })
        const json = await res.json()
        if (!res.ok) return toast(json.error || 'Upload failed')
        setF(s => ({ ...s, poster: json.url }))
        toast('Poster uploaded')
      } finally { setUploading(false) }
    }
    reader.readAsDataURL(file)
  }

  const reset = () => { setEditing(null); setF(EMPTY_EVENT) }
  const save = async () => {
    if (!f.title.trim() || !f.date || !f.start) return toast('Enter the event name, date and start time')
    if (!(Number(f.price) >= 0) || f.price === '') return toast('Enter the price per pax')
    if (!(parseInt(f.seats) > 0)) return toast('Enter the number of seats')
    if (f.deadline && f.deadline > `${f.date}T${f.start}`) return toast('The reservation deadline must be before the event starts')
    const body = { ...f, title: f.title.trim(), price: Number(f.price), seats: parseInt(f.seats) }
    const res = await api('/api/admin/events' + (editing ? '/' + editing : ''), editing ? 'PUT' : 'POST', body)
    if (!res.ok) return toast('Could not save the event')
    toast(editing ? 'Event updated' : 'Event published')
    reset(); reload()
  }
  const edit = ev => {
    setEditing(ev.id)
    setF(Object.fromEntries(Object.keys(EMPTY_EVENT).map(k => [k, ev[k] ?? ''])))
    formRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const reservationsOf = id => (Array.isArray(bookings) ? bookings : []).filter(b => b.kind === 'event' && b.eventId === id).reverse()
  const status = e => ({ over: 'Finished', deadline: 'Closed', full: 'Full' }[e.closed] || 'Open')

  return (
    <>
      <div className="panel" ref={formRef}>
        <h3>{editing ? 'Edit Event' : 'Publish Event'}{editing && <button className="btn btn-xs" onClick={reset}>Cancel edit</button>}</h3>
        <div className="ev-form">
          <div className="ev-poster-field">
            {f.poster
              ? <img src={f.poster} alt="Poster preview" />
              : <div className="ev-poster-empty">No poster yet</div>}
            <label className="btn btn-xs">
              {uploading ? 'Uploading…' : f.poster ? 'Change poster' : 'Upload poster'}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={upload} disabled={uploading} />
            </label>
          </div>
          <div className="ev-fields">
            <div className="field wide"><label>Event name *</label><input placeholder="Lumière Garden Luncheon" value={f.title} onChange={ch('title')} /></div>
            <div className="field wide"><label>Organiser</label><input placeholder="L'apprenti UPM or faculty name" value={f.organiser} onChange={ch('organiser')} /></div>
            <div className="field"><label>Date *</label><input type="date" value={f.date} onChange={ch('date')} /></div>
            <div className="field"><label>Start *</label><input type="time" value={f.start} onChange={ch('start')} /></div>
            <div className="field"><label>End</label><input type="time" value={f.end} onChange={ch('end')} /></div>
            <div className="field wide"><label>Venue</label><input placeholder="L'apprenti Restaurant, Food 6, UPM" value={f.venue} onChange={ch('venue')} /></div>
            <div className="field"><label>Price per pax (RM) *</label><input type="number" min="0" value={f.price} onChange={ch('price')} /></div>
            <div className="field"><label>Total seats *</label><input type="number" min="1" value={f.seats} onChange={ch('seats')} /></div>
            <div className="field"><label>Reserve by</label><input type="datetime-local" value={f.deadline} onChange={ch('deadline')} /></div>
            <div className="field wide"><label>Contact person</label><input placeholder="Farah · 019-892 2459" value={f.contact} onChange={ch('contact')} /></div>
            <div className="field full"><label>Description</label><textarea rows="4" placeholder="You are warmly invited to…" value={f.description} onChange={ch('description')} /></div>
            <div className="field full"><label>Menu — one course per line, as "Course: Dish"</label>
              <textarea rows="5" placeholder={'Appetizer: Blooming Garden Nicoise Salad\nMain Course: Aromatic Chicken Roulade'} value={f.menu} onChange={ch('menu')} /></div>
          </div>
        </div>
        <button className="btn btn-solid" style={{ marginTop: 14 }} onClick={save}>{editing ? 'Save Changes' : 'Publish Event'}</button>
      </div>

      <div className="panel">
        <h3>All Events</h3>
        <table>
          <thead><tr><th>Poster</th><th>Event</th><th>Date / Time</th><th>Price</th><th>Seats</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {Array.isArray(items) && items.map(e => {
              const res = reservationsOf(e.id)
              return [
                <tr key={e.id}>
                  <td>{e.poster ? <img className="ev-mini" src={e.poster} alt="" /> : '—'}</td>
                  <td><b>{e.title}</b><br /><small style={{ color: 'var(--muted)' }}>{e.organiser}</small></td>
                  <td>{e.date}<br /><small style={{ color: 'var(--muted)' }}>{e.start}{e.end ? '–' + e.end : ''}</small></td>
                  <td>RM {e.price}</td>
                  <td>{e.seatsTaken} / {e.seats}</td>
                  <td><span className={'pill ' + (e.closed ? 'cancelled' : 'confirmed')}>{status(e)}</span></td>
                  <td className="actions">
                    <button className="btn btn-xs" onClick={() => edit(e)}>Edit</button>
                    <button className="btn btn-xs" onClick={() => setOpen(open === e.id ? null : e.id)}>Reservations ({res.length})</button>
                    <button className="btn btn-xs btn-danger" onClick={() => delItem('events', e.id, reload)}>Delete</button>
                  </td>
                </tr>,
                open === e.id && (
                  <tr key={e.id + '-res'} className="sub-row"><td colSpan="7"><EventReservations list={res} /></td></tr>
                ),
              ]
            })}
            {Array.isArray(items) && items.length === 0 && (
              <tr><td colSpan="7" style={{ textAlign: 'center', color: 'var(--muted)', padding: 30 }}>No events yet. Publish one above.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}

/* ---------- packages ---------- */
function PackageRow({ item, api, toast }) {
  const [price, setPrice] = useState(item.price)
  const [inc, setInc] = useState(item.includes.join(', '))
  const [pickMeal, setPickMeal] = useState(item.pickMeal !== false)
  const save = async () => {
    await api('/api/admin/packages/' + item.id, 'PUT', {
      price: parseFloat(price), includes: inc.split(',').map(s => s.trim()).filter(Boolean), pickMeal,
    })
    toast('Package updated')
  }
  return (
    <tr>
      <td><b>{item.name}</b></td>
      <td><input type="number" value={price} onChange={e => setPrice(e.target.value)} style={{ ...inp, width: 80 }} /></td>
      <td><input value={inc} onChange={e => setInc(e.target.value)} style={{ ...inp, width: '100%' }} /></td>
      <td><select value={pickMeal ? 'pick' : 'chef'} onChange={e => setPickMeal(e.target.value === 'pick')} style={inp}>
        <option value="pick">Customer picks 3 courses</option>
        <option value="chef">Chef's menu (buffet / hi-tea)</option>
      </select></td>
      <td><button className="btn btn-xs" onClick={save}>Save</button></td>
    </tr>
  )
}
function PackagesView({ api, toast }) {
  const [items] = useLoad(api, '/api/packages')
  return (
    <div className="panel">
      <h3>Packages & Pricing</h3>
      <table>
        <thead><tr><th>Package</th><th>Price / pax</th><th>Includes (comma-separated)</th><th>Meal</th><th>Actions</th></tr></thead>
        <tbody>
          {Array.isArray(items) && items.map(p => <PackageRow key={p.id} item={p} api={api} toast={toast} />)}
        </tbody>
      </table>
    </div>
  )
}

/* ---------- FAQ / chatbot knowledge ---------- */
function FaqRow({ item, api, toast, onDelete }) {
  const [keywords, setKeywords] = useState(item.keywords)
  const [en, setEn] = useState(item.answer_en)
  const [bm, setBm] = useState(item.answer_bm || '')
  const save = async () => {
    await api('/api/admin/faq/' + item.id, 'PUT', { keywords, answer_en: en, answer_bm: bm })
    toast('Knowledge updated — chatbot will use it instantly')
  }
  const ta = { ...inp, width: '100%', minHeight: 50 }
  return (
    <tr>
      <td><input value={keywords} onChange={e => setKeywords(e.target.value)} style={{ ...inp, width: '100%' }} /></td>
      <td><textarea value={en} onChange={e => setEn(e.target.value)} style={ta}></textarea></td>
      <td><textarea value={bm} onChange={e => setBm(e.target.value)} style={ta}></textarea></td>
      <td className="actions">
        <button className="btn btn-xs" onClick={save}>Save</button>
        <button className="btn btn-xs btn-danger" onClick={onDelete}>Delete</button>
      </td>
    </tr>
  )
}
function FaqView({ api, toast, delItem }) {
  const [items, reload] = useLoad(api, '/api/faq')
  const [keys, setKeys] = useState('')
  const [en, setEn] = useState('')
  const [bm, setBm] = useState('')
  const add = async () => {
    if (!keys) return toast('Enter keywords')
    await api('/api/admin/faq', 'POST', { keywords: keys, answer_en: en, answer_bm: bm })
    setKeys(''); setEn(''); setBm('')
    toast('FAQ added'); reload()
  }
  return (
    <>
      <div className="panel">
        <h3>Add Chatbot Knowledge</h3>
        <div className="inline-edit">
          <div className="field" style={{ flex: 1 }}><label>Trigger keywords (space-separated)</label><input placeholder="parking location map" value={keys} onChange={e => setKeys(e.target.value)} /></div>
          <div className="field" style={{ flex: 1 }}><label>Answer (EN)</label><textarea value={en} onChange={e => setEn(e.target.value)}></textarea></div>
          <div className="field" style={{ flex: 1 }}><label>Answer (BM)</label><textarea value={bm} onChange={e => setBm(e.target.value)}></textarea></div>
          <button className="btn btn-solid" onClick={add}>Add</button>
        </div>
      </div>
      <div className="panel">
        <h3>Knowledge Base</h3>
        <table>
          <thead><tr><th>Keywords</th><th>Answer (EN)</th><th>Answer (BM)</th><th>Actions</th></tr></thead>
          <tbody>
            {Array.isArray(items) && items.map(f => (
              <FaqRow key={f.id} item={f} api={api} toast={toast} onDelete={() => delItem('faq', f.id, reload)} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

/* ---------- messages (Contact Us form) ---------- */
function Messages({ api, toast, delItem, refreshCounts }) {
  const [items, reload] = useLoad(api, '/api/admin/messages')
  const rows = Array.isArray(items) ? items.slice().reverse() : []   // newest first
  const waiting = rows.filter(m => !m.replied).length
  const setReplied = async (id, replied) => {
    const res = await api(`/api/admin/messages/${id}`, 'PUT', { replied })
    toast(res.ok ? (replied ? 'Marked as replied' : 'Marked as not replied') : 'Could not update the message')
    reload(); refreshCounts()
  }
  return (
    <div className="panel">
      <h3>Contact Us Messages ({waiting} waiting for a reply) <button className="btn btn-xs" onClick={reload}>Refresh</button></h3>
      <table>
        <thead><tr><th>When</th><th>From</th><th>Message</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {rows.map(m => (
            <tr key={m.id}>
              <td>{new Date(m.at).toLocaleString()}</td>
              <td><b>{m.name}</b><br /><a href={`mailto:${m.email}`}>{m.email}</a>{m.phone && <><br />{m.phone}</>}</td>
              <td style={{ whiteSpace: 'pre-wrap', minWidth: 240, maxWidth: 420 }}>{m.message}</td>
              <td><span className={'pill ' + (m.replied ? 'confirmed' : 'pending')}>{m.replied ? 'Replied' : 'New'}</span></td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {m.replied
                  ? <button className="btn btn-xs" onClick={() => setReplied(m.id, false)}>Undo</button>
                  : <button className="btn btn-xs" onClick={() => setReplied(m.id, true)}>Mark replied</button>}
                {' '}<button className="btn btn-xs btn-danger" onClick={() => delItem('messages', m.id, () => { reload(); refreshCounts() })}>Delete</button>
              </td>
            </tr>
          ))}
          {items && rows.length === 0 && (
            <tr><td colSpan="5" style={{ textAlign: 'center', color: 'var(--muted)', padding: 30 }}>No messages yet. They appear here when someone uses the Contact Us form.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

/* ---------- inquiries (chatbot log) ---------- */
function Inquiries({ api, toast }) {
  const [items, reload] = useLoad(api, '/api/admin/inquiries')
  const [onlyMissed, setOnlyMissed] = useState(false)
  const all = Array.isArray(items) ? items.slice().reverse() : []
  const rows = onlyMissed ? all.filter(q => q.answered === false) : all
  const setHandled = async (q, handled) => {
    await api('/api/admin/inquiries/' + q.id, 'PUT', { handled })
    toast(handled ? 'Marked as followed up' : 'Marked as not followed up'); reload()
  }
  return (
    <div className="panel">
      <h3>Customer Inquiries (Chatbot Log)
        <span className="actions">
          <button className={'btn btn-xs' + (onlyMissed ? ' btn-solid' : '')} onClick={() => setOnlyMissed(v => !v)}>{onlyMissed ? 'Show all' : 'Only unanswered'}</button>
          <button className="btn btn-xs" onClick={reload}>Refresh</button>
        </span>
      </h3>
      <div className="table-wrap">
      <table>
        <thead><tr><th>When</th><th>Lang</th><th>Question</th><th>Bot Reply</th><th>Actions</th></tr></thead>
        <tbody>
          {rows.map(q => (
            <tr key={q.id} className={q.answered === false && !q.handled ? 'is-new' : ''}>
              <td style={{ whiteSpace: 'nowrap' }}>{new Date(q.at).toLocaleString()}</td><td>{q.lang.toUpperCase()}</td>
              <td>{q.question}{q.answered === false && <><br /><span className={'pill ' + (q.handled ? 'confirmed' : 'cancelled')}>{q.handled ? 'Followed up' : 'Not answered'}</span></>}</td>
              <td style={{ color: 'var(--muted)' }}>{q.reply}</td>
              <td className="actions">
                {q.answered === false && (q.handled
                  ? <button className="btn btn-xs" onClick={() => setHandled(q, false)}>Undo</button>
                  : <button className="btn btn-xs" onClick={() => setHandled(q, true)}>Mark followed up</button>)}
              </td>
            </tr>
          ))}
          {items && rows.length === 0 && (
            <tr><td colSpan="5" style={{ textAlign: 'center', color: 'var(--muted)', padding: 30 }}>{onlyMissed ? 'No unanswered questions.' : 'No chatbot inquiries yet. Try asking Léa on the customer site.'}</td></tr>
          )}
        </tbody>
      </table>
      </div>
    </div>
  )
}
