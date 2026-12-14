const buttons = document.querySelectorAll('#start button')
for (const button of buttons) button.onclick = () => {
  for (const b of buttons) b.setAttribute('aria-pressed', String(b === button))
  document.querySelector('#answer').textContent = button.dataset.answer
}
buttons[0].click()

const video = document.querySelector('video')
const near = document.querySelector('.near')
const frame = document.querySelector('.frame')
const copy = document.querySelector('.copy')
const hill = document.body.classList.contains('hill')
const wing = document.querySelector('.wing')
const label = document.querySelector('.bottom span')
const reduce = matchMedia('(prefers-reduced-motion: reduce), (max-height:570px)')
const clamp = x => Math.min(1, Math.max(0, x))
function smooth(a,b,t) {
  const x = clamp((t-a)/(b-a))
  return x*x*(3-2*x)
}
const mix = (a,b,t) => a+(b-a)*t
let desired = 0
let running = false
let pausedInside = false
const stop = document.querySelector('.stopflight')
const flightbar = document.querySelector('.flightbar')
const soundButtons = document.querySelectorAll('.sound')
let soundOn = history.state?.freiraumSound !== false
// The selected recording already has a gentle fade at each end. Loop the
// complete, unchanged 16 seconds, with a single source and no overlapping tails.
const meadow = (() => {
  const control = document.querySelector('.meadow')
  const asset = 'amsel.mp3'
  let context, buffer, loading, source, volume
  let enabled = false
  let stoppedAt = 0

  function atRest() {
    const end = frame.parentElement.offsetHeight - frame.offsetHeight
    return !running && !reduce.matches && frame.hasAttribute('data-landed') &&
      Math.abs(scrollY - end) <= 1
  }
  function prepare() {
    if (!soundOn || document.hidden) return
    try {
      if (!context) context = new (window.AudioContext || window.webkitAudioContext)()
      if (context.state !== 'running') context.resume().then(play).catch(() => {})
      if (loading || buffer) return
      loading = fetch(asset).then(response => {
        if (!response.ok) throw new Error('Birdsong unavailable')
        return response.arrayBuffer()
      }).then(data => context.decodeAudioData(data)).then(decoded => {
        // Some WebKit decoders retain this MP3's 1,105 priming and 623
        // padding samples at 44.1 kHz. Leave gapless decoders untouched.
        const frames = 16 * decoded.sampleRate
        if (decoded.length > frames) {
          const first = Math.min(decoded.length - frames, Math.round(1105 * decoded.sampleRate / 44100))
          buffer = context.createBuffer(decoded.numberOfChannels, frames, decoded.sampleRate)
          for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
            buffer.copyToChannel(decoded.getChannelData(channel).subarray(first, first + frames), channel)
          }
        } else buffer = decoded
        play()
      }).catch(() => {
        loading = null
        if (enabled) { enabled = false; updateSound() }
      })
    } catch { /* Do not interrupt the flight if Web Audio is unavailable. */ }
  }
  function play() {
    if (!enabled || !soundOn || document.hidden || !atRest() || source ||
        !buffer || context.state !== 'running') return
    source = context.createBufferSource()
    volume = context.createGain()
    source.buffer = buffer
    source.loop = true
    source.loopStart = 0
    source.loopEnd = buffer.duration
    source.connect(volume).connect(context.destination)
    source.start(Math.max(context.currentTime, stoppedAt))
  }
  function silence(immediate = false) {
    if (!source) return
    const old = source
    const gain = volume
    source = volume = null
    const now = context.currentTime
    stoppedAt = now + (immediate ? 0 : .008)
    if (immediate) gain.disconnect()
    else {
      gain.gain.setValueAtTime(1, now)
      gain.gain.linearRampToValueAtTime(0, stoppedAt)
    }
    old.onended = () => { old.disconnect(); gain.disconnect() }
    old.stop(stoppedAt)
  }
  function leave() {
    enabled = false
    control.hidden = true
    silence(true)
  }
  function sync() {
    if (!atRest()) {
      if (!control.hidden || enabled) leave()
    } else if (control.hidden) {
      // Manual scrolling offers an explicit listen button, never autoplay.
      control.hidden = false
      updateSound()
    }
  }
  function land(focusControl) {
    if (!atRest() || document.hidden) return
    control.hidden = false
    enabled = soundOn
    updateSound()
    if (focusControl) control.focus({preventScroll:true})
    play()
  }
  function toggle() {
    enabled = soundOn && atRest()
    if (!soundOn) return silence()
    if (running || enabled) prepare()
    if (enabled) play()
  }
  document.addEventListener('visibilitychange', () => document.hidden ? silence(true) : play())
  window.addEventListener('pagehide', leave)
  return {prepare, land, leave, sync, toggle, active: () => enabled}
})()

function updateSound() {
  const en = document.documentElement.lang === 'en'
  for (const button of soundButtons) {
    const end = button.classList.contains('meadow')
    const active = end ? meadow.active() : soundOn
    const name = end ? (en ? 'Birdsong' : 'Vogelgesang') : (en ? 'Music' : 'Musik')
    button.setAttribute('aria-label', end ? name : (en ? 'Music and birdsong' : 'Musik und Vogelgesang'))
    button.setAttribute('aria-pressed',String(active))
    button.title = end ? (en ? (active ? 'Mute birdsong' : 'Play birdsong') : (active ? 'Vogelgesang ausschalten' : 'Vogelgesang einschalten')) :
      (en ? (active ? 'Mute sound' : 'Enable sound') : (active ? 'Ton ausschalten' : 'Ton einschalten'))
    const text = button.querySelector('span')
    if (text) text.textContent = name + (en ? (active ? ' on' : ' off') : (active ? ' an' : ' aus'))
  }
}
for (const button of soundButtons) button.onclick = () => {
  soundOn = button.classList.contains('meadow') ? !meadow.active() : !soundOn
  try { history.replaceState({...history.state,freiraumSound:soundOn}, '') } catch { /* Optional, scoped to this history entry. */ }
  video.muted = !running || !soundOn
  meadow.toggle()
  updateSound()
}
// The last video sample is held for the five-second still-image zoom.
// One media clock keeps the music aligned after buffering and resuming.
const zoomSeconds = 5.2
const approach = .655
const cutTime = () => video.duration - zoomSeconds
function flightTime(t) {
  return t < approach ? t/approach * cutTime() :
    cutTime() + (t-approach)/(1-approach) * zoomSeconds
}

const resting = hill && wing && typeof createRestingWings === 'function' ? createRestingWings(wing) : null
if (resting) wing.addEventListener('load', paint)

function seek() {
  if (!running && video?.duration && !video.seeking && Math.abs(desired-video.currentTime) > .003) {
    video.currentTime = desired
  }
}

// Crops share the coordinate system of the last open-wing frame, 1280 × 720.
function magnify(t, flight, w, h) {
  const cover = Math.max(w/1280, h/720)
  const pos = .70 - .32 * clamp(flight/.43) + .30 * clamp((flight-.60)/.31)
  const open = smooth(.655,.845,t)
  // End at the selected open-wing framing. Once the camera stops, only the wings can move.
  const close = smooth(.85,1,t)
  const fit = Math.max(cover, Math.min(.79*w/282, .65*h/188))
  const wide = smooth(1.15,1.85,w/h)
  const target = Math.min(w * mix(.00302,.00262,wide),h*.00474)
  const end = Math.max(fit,target)
  const scale = cover * Math.pow(fit/cover,open) * Math.pow(end/fit,close)
  const focus = close * wide
  // Keep the entire viewport inside the visible part of the source frame, even on narrow phones.
  const cx = mix(mix(w/(2*cover)+(1280-w/cover)*pos,790,open),770.3,focus)
  const cy = mix(mix(360,376,open),366.83,focus)
  const x = Math.min(0, Math.max(w-1280*scale, w/2-cx*scale))
  const y = Math.min(0, Math.max(h-720*scale, h/2-cy*scale))
  const zoom = scale/cover
  const dx = Math.max(0,1280*cover-w)
  const dy = Math.max(0,720*cover-h)
  const px = dx > .001 ? clamp((-x/zoom)/dx) : 0
  const py = dy > .001 ? clamp((-y/zoom)/dy) : 0
  video.style.objectPosition = (100*px)+'% '+(100*py)+'%'
  const tx = Math.min(0,Math.max(w*(1-zoom),x+dx*px*zoom))
  const ty = Math.min(0,Math.max(h*(1-zoom),y+dy*py*zoom))
  video.style.transform =
    'translate('+tx+'px,'+ty+'px) scale('+zoom+')'
  wing.style.opacity = smooth(.66,.79,t)
  wing.style.transform = 'translate('+(x+534*scale)+'px,'+(y+232*scale)+'px) scale('+512*scale/w+')'
  frame.style.setProperty('--left',.78-.61*open+.094*close)
  frame.style.setProperty('--low',.66-.51*open+.094*close)
}

function prepareDetail() {
  if (wing && wing.dataset.src) {
    wing.src = wing.dataset.src
    delete wing.dataset.src
  }
}

function paint() {
  const h = frame.offsetHeight
  const w = frame.offsetWidth
  const distance = Math.max(1,frame.parentElement.offsetHeight-h)
  // Fractional browser zoom can leave the stopped frame a fraction of a CSS pixel short.
  const atEnd = hill && !running && Math.abs(scrollY-distance) <= 1
  const t = reduce.matches ? 0 : atEnd ? 1 : clamp(scrollY/distance)
  const flight = hill ? clamp(t/.655) : t
  if (video?.duration && !running) {
    desired = hill ? (pausedInside || t === 1 ? flightTime(t) : Math.min(flightTime(t),cutTime()-1/48)) :
      flight * (video.duration-1/48)
    seek()
  }
  if (hill) {
    if (t > .01) prepareDetail()
    magnify(t, flight, w, h)
    const fade = smooth(.035,.21,flight)
    frame.style.setProperty('--chapter',Math.sin(Math.PI*flight))
    const chapter = document.documentElement.lang === 'en'
      ? t<.21 ? 'Scroll to explore' : t<.55 ? '02   Follow the river' : t<.85 ? '03   Up close' : '04   In detail'
      : t<.21 ? 'Zum Entdecken scrollen' : t<.55 ? '02   Dem Fluss folgen' : t<.85 ? '03   Nah dran' : '04   Im Detail'
    if (label.textContent !== chapter) label.textContent = chapter
    frame.style.setProperty('--t',t)
    frame.style.setProperty('--f',.46*Math.exp(-((flight-.24)**2)/.0025))
    frame.style.setProperty('--light',.94+.23*Math.sin(flight*Math.PI)+.06*flight)
    copy.style.opacity = 1-fade
    copy.style.transform = 'translateY('+(-fade*58)+'px)'
    copy.inert = fade>.95
    if (pausedInside && (t>=.997 || reduce.matches)) pausedInside = false
    const rest = pausedInside || running || reduce.matches ? 0 : smooth(.956,1,t)
    if(resting) resting(rest)
    frame.toggleAttribute('data-landed',rest >= 1)
    meadow.sync()
    flightbar.hidden = stop.hidden = !running && !pausedInside
    const action = running ? 'Pause' : document.documentElement.lang === 'en' ? 'Resume' : 'Fortsetzen'
    if (stop.textContent !== action) stop.textContent = action
    near.style.transform = 'translateX('+(-flight*120)+'%) scale('+(1+flight*1.3)+')'
    near.style.opacity = clamp(1-4*flight)
  } else if (near) {
    near.style.transform = 'translateY('+t*48+'%) scale('+(1+t*.35)+')'
    near.style.opacity = clamp(1-t*3)
  }
}
if (video) {
  video.onloadedmetadata = paint
  video.onseeked = seek
}
addEventListener('scroll',paint,{passive:true})
addEventListener('resize',paint)
reduce.onchange = paint
paint()

if (hill) {
  const start = document.querySelector('.journey')
  const summit = document.querySelector('header a.summit')
  const flightLength = () => Math.max(1, frame.parentElement.offsetHeight - frame.offsetHeight)
  const scrollFlight = top => scrollTo({top, left: 0, behavior: 'instant'})
  let animation = 0
  let attempt = 0
  let touchStart = null
  let wheelTravel = 0
  let lastWheel = 0

  function stopPlayback(allowResume) {
    running = false
    ++attempt
    cancelAnimationFrame(animation)
    video.muted = true
    video.pause()
    pausedInside = allowResume && !video.error && !reduce.matches
  }

  function pause(allowResume = true) {
    if (!running) return
    stopPlayback(allowResume)
    paint()
  }

  function tick() {
    if (!running) return
    const time = video.currentTime
    const t = video.ended ? 1 : time < cutTime() ? approach * time / cutTime() :
      approach + (1 - approach) * clamp((time - cutTime()) / zoomSeconds)
    if (Number.isFinite(t)) scrollFlight(Math.round(flightLength() * t))
    if (t >= 1) {
      const focusControl = flightbar.contains(document.activeElement)
      pause(false)
      meadow.land(focusControl)
      return
    }
    if (video.paused) return pause()
    animation = requestAnimationFrame(tick)
  }

  async function playFlight(resume) {
    meadow.leave()
    meadow.prepare()
    const ticket = ++attempt
    wheelTravel = lastWheel = 0
    const progress = resume ? clamp(scrollY / flightLength()) : 0
    prepareDetail()
    running = true
    pausedInside = false
    if (!resume) scrollFlight(0)
    paint()
    stop.focus({preventScroll: true})
    try {
      const when = resume && Number.isFinite(video.duration) ? flightTime(progress) : 0
      if (video.currentTime !== when) video.currentTime = when
      video.muted = !soundOn
      await video.play()
      if (ticket === attempt) animation = requestAnimationFrame(tick)
    } catch {
      if (ticket === attempt) pause()
    }
  }

  start.addEventListener('click', event => {
    if (running) {
      event.preventDefault()
      return
    }
    if (reduce.matches || video.error) return
    event.preventDefault()
    playFlight(false)
  })
  stop.onclick = event => {
    event.preventDefault()
    if (event.detail > 1) return
    if (running) pause()
    else if (pausedInside && !reduce.matches && !video.error) playFlight(true)
  }

  for (const link of document.querySelectorAll('header a.summit, footer a[href="#top"]')) {
    link.addEventListener('click', event => {
      event.preventDefault()
      meadow.leave()
      stopPlayback(false)
      if (location.hash) {
        const url = new URL(location.href)
        url.hash = ''
        try { history.replaceState(history.state, '', url) } catch { /* Local previews can restrict URL updates. */ }
      }
      scrollFlight(0)
      desired = 0
      if (video.currentTime !== 0) video.currentTime = 0
      buttons[0].click()
      summit.focus({preventScroll: true})
      paint()
    })
  }

  // The coaching link and tabbing out of the player are deliberate navigation.
  document.querySelector('.tools a').addEventListener('click', () => {
    meadow.leave()
    pause(false)
  })
  flightbar.addEventListener('focusout', event => {
    const next = event.relatedTarget
    if (next && !frame.contains(next)) pause()
  })
  window.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.clientX >= document.documentElement.clientWidth) pause()
  }, {passive: true})
  window.addEventListener('pagehide', () => pause())
  video.addEventListener('error', () => pause(false))
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
  reduce.addEventListener('change', () => pause(false))

  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') return pause()
    if (event.defaultPrevented || event.altKey || event.metaKey) return
    if (!['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) return
    if (event.target.closest?.('input, textarea, select, [contenteditable]')) return
    if (event.key === ' ' && event.target.closest?.('button, a[href]')) return
    pause()
  })
  window.addEventListener('wheel', event => {
    if (!running || event.ctrlKey || !event.deltaY) return
    // A trackpad can send a final tiny delta after the user presses Start.
    const delta = event.deltaMode === 0 ? event.deltaY : event.deltaY * 16
    if (event.timeStamp - lastWheel > 140 || delta * wheelTravel < 0) wheelTravel = 0
    lastWheel = event.timeStamp
    wheelTravel += delta
    if (Math.abs(wheelTravel) >= 6) pause()
  }, {passive: true})
  window.addEventListener('touchstart', event => {
    touchStart = event.touches.length === 1 ? event.touches[0] : null
  }, {passive: true})
  window.addEventListener('touchmove', event => {
    if (touchStart && event.touches.length === 1) {
      const touch = event.touches[0]
      const vertical = Math.abs(touch.clientY - touchStart.clientY)
      if (touch.identifier === touchStart.identifier && vertical > 6 &&
          vertical > Math.abs(touch.clientX - touchStart.clientX)) pause()
    }
  }, {passive: true})
}

if (hill) {
  const change = document.querySelector('.locale')
  const sources = [
    ['.tools a','Coaching'],
    ['.copy small span','One-to-one coaching'],
    ['.copy p','Facing a career decision? In our one-to-one sessions, we’ll take a closer look at what matters to you and work out what you’d like to try next.'],
    ['.journey span','Start the flight'],
    ['.bottom span:last-of-type','Concept by hoeger.dev'],
    ['#start small','A new perspective'],
    ['#start h2','What do you see when you look closer?'],
    ['.prompt','What’s on your mind?'],
    ['#start div:last-child small','Fictional example · Your choice stays in this browser.'],
    ['footer a[href="#top"]','Back to the summit'],
    ['footer a[href$="impressum/"]','Legal notice'],
    ['footer a[href$="datenschutz/"]','Privacy (in German)'],
  ].map(([selector, english]) => {
    const node = document.querySelector(selector)
    return {node, english, german:node?.textContent}
  })
  const topics = [
    ['A fresh start','Picture an ordinary Tuesday in your new job. What would be different from today?'],
    ['A decision','If you didn’t have to commit yet, which option would you try for a week?'],
    ['Feeling overwhelmed','Which task could you hand over this week? In our first conversation, we’ll explore what’s been holding you back.']
  ]
  const deTopics = [...buttons].map(b=>[b.textContent,b.dataset.answer])
  const legal = document.querySelector('footer a[href$="impressum/"]')
  const hero = document.querySelector('.frame img')
  function setLanguage(en) {
    document.documentElement.lang = en ? 'en':'de'
    updateSound()
    document.title = en ? 'Freiraum · A journey from the summit · hoeger.dev' : 'Freiraum · Eine Reise vom Gipfel ins Detail · hoeger.dev'
    hero.alt = en ? 'A hiker overlooking a misty mountain valley' : 'Blick über nebelverhangene Bergketten'
    const logo = document.querySelector('header .summit')
    logo.setAttribute('aria-label', en ? 'Freiraum – Back to the summit' : 'Freiraum – Zurück zum Gipfel')
    logo.title = en ? 'Back to the summit' : 'Zurück zum Gipfel'
    change.lang = en ? 'de':'en'
    change.textContent = en ? 'DE':'EN'
    change.setAttribute('aria-label',en ? 'Auf Deutsch wechseln':'Switch to English')
    document.querySelector('h1[lang="de"]').hidden = en
    document.querySelector('h1[lang="en"]').hidden = !en
    legal.href = en ? 'https://hoeger.dev/en/impressum/' : 'https://hoeger.dev/impressum/'
    sources.forEach(({node,english,german})=>{ if(node) node.textContent=en?english:german })
    buttons.forEach((b,i)=>{
      const [text,answer]=(en?topics:deTopics)[i]
      b.textContent=text
      b.dataset.answer=answer
      if(b.getAttribute('aria-pressed')==='true')document.querySelector('#answer').textContent=answer
    })
    paint()
  }
  const wantsEnglish = () => new URL(location.href).searchParams.get('lang')==='en'
  change.onclick=()=>{
    const en=document.documentElement.lang!=='en'
    const url=new URL(location.href)
    if(en)url.searchParams.set('lang','en')
    else url.searchParams.delete('lang')
    try { history.replaceState(history.state,'',url) } catch { /* Local previews can restrict URL updates. */ }
    setLanguage(en)
  }
  setLanguage(wantsEnglish())
}
