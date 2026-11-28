/* Nav.jsx — fixed top bar: logo, page links, language dropdown, login, burger */
import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n.js'

const LINKS = [
  ['home', 'nav_home'], ['about', 'nav_about'], ['menu', 'nav_menu'],
  ['events', 'nav_events'], ['reservation', 'nav_resv'], ['contact', 'nav_contact'],
]
const LANGS = [['en', 'English'], ['bm', 'Bahasa Melayu']]

export default function Nav({ page, go, loginLabel, onLogin }) {
  const { lang, setLang, t } = useLang()
  const [open, setOpen] = useState(false)       // burger menu (phones)
  const [langOpen, setLangOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const langRef = useRef(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // close the language dropdown on an outside click or Escape
  useEffect(() => {
    if (!langOpen) return
    const onClick = e => { if (!langRef.current.contains(e.target)) setLangOpen(false) }
    const onKey = e => { if (e.key === 'Escape') setLangOpen(false) }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [langOpen])

  const goTo = p => { setOpen(false); go(p) }
  const clear = page === 'home' && !scrolled && !open

  return (
    <header className={'nav' + (clear ? ' nav-clear' : '')}>
      <div className="nav-in">
        <div className="logo" onClick={() => goTo('home')}><img src="/images/logo.png" alt="L'apprenti" /></div>
        <nav className={'nav-links' + (open ? ' open' : '')}>
          {LINKS.map(([key, i18n], i) => (
            <a key={key} className={page === key ? 'active' : ''} style={{ '--i': i }} onClick={() => goTo(key)}>{t(i18n)}</a>
          ))}
        </nav>
        <div className="nav-right">
          <div className="lang-menu" ref={langRef}>
            <button className="lang-btn" aria-expanded={langOpen} onClick={() => setLangOpen(o => !o)}>
              {lang.toUpperCase()}
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
            </button>
            {langOpen && (
              <div className="lang-list">
                {LANGS.map(([code, label]) => (
                  <button key={code} className={lang === code ? 'on' : ''} onClick={() => { setLang(code); setLangOpen(false) }}>{label}</button>
                ))}
              </div>
            )}
          </div>
          <button className="login-btn" onClick={onLogin}>{loginLabel || t('login')}</button>
          <button className={'burger' + (open ? ' open' : '')} aria-label="Menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>
            <span /><span /><span />
          </button>
        </div>
      </div>
    </header>
  )
}
