/* Chatbot.jsx — floating chat button + panel for Léa, the AI assistant */
import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n.js'

const CHIPS = {
  en: ['Recommend a menu for a Hawaiian theme', 'Show upcoming events', 'What catering packages are available?'],
  bm: ['Cadangkan menu tema Hawaii', 'Tunjukkan acara akan datang', 'Apakah pakej katering tersedia?'],
}

export default function Chatbot() {
  const { lang, t } = useLang()
  const en = lang === 'en'
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState([])          // [{ who: 'bot' | 'user', text }]
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const started = useRef(false)
  const history = useRef([])                    // [{ role: 'user' | 'bot', text }] sent to the server for context
  const bodyRef = useRef(null)

  // keep the newest message in view
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight
  }, [msgs, typing, open])

  const botSay = text => setMsgs(m => [...m, { who: 'bot', text }])

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next && !started.current) {
      started.current = true
      botSay(en
        ? "Hello! I'm Léa, the L'apprenti assistant. Ask me about availability, menus, events, packages or anything else."
        : 'Hai! Saya Léa, pembantu L\'apprenti. Tanya tentang ketersediaan, menu, acara atau pakej.')
    }
  }

  const send = async text => {
    const q = (text ?? input).trim()
    if (!q) return
    setMsgs(m => [...m, { who: 'user', text: q }])
    setInput('')
    const past = history.current.slice()
    history.current.push({ role: 'user', text: q })
    setTyping(true)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: q, lang, history: past }),
      }).then(r => r.json())
      setTyping(false)
      botSay(res.reply || '')
      history.current.push({ role: 'bot', text: res.reply })
    } catch {
      setTyping(false)
      botSay(en ? 'Sorry, I had trouble responding. Please try again.' : 'Maaf, berlaku masalah. Sila cuba lagi.')
    }
  }

  return (
    <>
      <button className="chat-fab" onClick={toggle} aria-label={en ? 'Chat with Léa' : 'Sembang dengan Léa'}><img src="/images/lea.png" alt="" /></button>
      <div className={'chat-panel' + (open ? ' show' : '')}>
        <div className="chat-top">
          <div className="av"><img src="/images/lea.png" alt="Léa" /></div>
          <div><h4>Léa</h4><small><i></i><span>{t('ai_assistant')}</span></small></div>
          <button className="chat-x" onClick={toggle} aria-label={en ? 'Close' : 'Tutup'} title={en ? 'Close' : 'Tutup'}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>
        </div>
        <div className="chat-body" ref={bodyRef}>
          {msgs.map((m, i) => <div key={i} className={'msg ' + m.who}>{m.text}</div>)}
          {typing && <div className="msg bot"><span className="typing">•••</span></div>}
        </div>
        {/* suggested questions: only until the user asks their first question */}
        {!msgs.some(m => m.who === 'user') && (
          <div className="chips">
            {CHIPS[en ? 'en' : 'bm'].map(c => <span key={c} className="chip" onClick={() => send(c)}>{c}</span>)}
          </div>
        )}
        <div className="chat-input">
          <input placeholder="Ask anything…" value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') send() }} />
          <button className="chat-send" onClick={() => send()} disabled={!input.trim()} aria-label={en ? 'Send' : 'Hantar'} title={en ? 'Send' : 'Hantar'}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3.4 20.4l17.45-7.48a1 1 0 000-1.84L3.4 3.6a.99.99 0 00-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.07-.87.5-.87 1l.01 4.61c0 .71.73 1.2 1.39.91z" fill="currentColor" /></svg>
          </button>
        </div>
      </div>
    </>
  )
}
