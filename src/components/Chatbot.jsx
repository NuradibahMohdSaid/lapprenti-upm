/* Chatbot.jsx — floating chat button + panel for Léa, the AI assistant */
import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n.js'

const CHIPS = {
  en: ['Is the hall available on 15 June?', 'Recommend a menu for a Hawaiian theme', 'Show upcoming events', 'What catering packages are available?'],
  bm: ['Adakah dewan tersedia pada 15 Jun?', 'Cadangkan menu tema Hawaii', 'Tunjukkan acara akan datang', 'Apakah pakej katering tersedia?'],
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
        ? "Hello! I'm Léa, the Lapprenti assistant. Ask me about availability, menus, events, packages or anything else."
        : 'Hai! Saya Léa, pembantu Lapprenti. Tanya tentang ketersediaan, menu, acara atau pakej.')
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
      <button className="chat-fab" onClick={toggle} aria-label={en ? 'Chat with Léa' : 'Sembang dengan Léa'}><img src="/public/images/lea.png" alt="" /></button>
      <div className={'chat-panel' + (open ? ' show' : '')}>
        <div className="chat-top">
          <div className="av"><img src="/images/lea.png" alt="Léa" /></div>
          <div><h4>Léa</h4><small><i></i><span>{t('ai_assistant')}</span></small></div>
          <button style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--brass-soft)', cursor: 'pointer', fontSize: '.8rem', letterSpacing: '.1em', textTransform: 'uppercase' }} onClick={toggle}>{en ? 'Close' : 'Tutup'}</button>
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
          <button onClick={() => send()}>{en ? 'Send' : 'Hantar'}</button>
        </div>
      </div>
    </>
  )
}
