/* auth.js — keeps a Supabase Auth session in the browser and sends it with API calls.

   A session = { access_token, refresh_token, expires_at }. The access token lasts about an
   hour; authFetch() swaps it for a fresh one (POST /api/auth/refresh) when it is about to
   expire, or when the server answers 401, and then retries once.

   Two separate sessions:
     customer — kept in memory (signing out, or reloading the page, signs you out)
     staff    — kept in sessionStorage for the admin dashboard (until the tab is closed) */

function makeSession(store) {
  const refresh = async () => {
    const s = store.get()
    if (!s?.refresh_token) return false
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: s.refresh_token }),
      })
      if (!res.ok) { store.set(null); return false }
      store.set({ ...s, ...(await res.json()).session })   // keep extras such as the staff name
      return true
    } catch { return false }
  }

  /* fetch() that adds "Authorization: Bearer <token>" when signed in */
  const authFetch = async (url, opts = {}) => {
    const send = () => {
      const s = store.get()
      return fetch(url, { ...opts, headers: { ...(opts.headers || {}), ...(s ? { Authorization: 'Bearer ' + s.access_token } : {}) } })
    }
    const s = store.get()
    if (s?.expires_at && s.expires_at * 1000 < Date.now() + 60 * 1000) await refresh()   // about to expire
    let res = await send()
    if (res.status === 401 && store.get() && await refresh()) res = await send()
    return res
  }

  const signOut = async () => {
    const s = store.get()
    store.set(null)
    if (s) fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + s.access_token } }).catch(() => {})
  }

  return { get: store.get, set: store.set, authFetch, signOut }
}

/* customer session (in memory) */
let current = null
export const customer = makeSession({ get: () => current, set: s => { current = s } })

/* staff session (sessionStorage, survives a page reload) */
const KEY = 'adminSession'
export const staff = makeSession({
  get: () => { try { return JSON.parse(sessionStorage.getItem(KEY)) } catch { return null } },
  set: s => { try { s ? sessionStorage.setItem(KEY, JSON.stringify(s)) : sessionStorage.removeItem(KEY) } catch { /* private mode */ } },
})
