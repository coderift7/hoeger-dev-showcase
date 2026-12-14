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
  const close = smooth(.85,.96,t)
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
  const t = reduce.matches ? 0 : clamp(scrollY/Math.max(1,frame.parentElement.offsetHeight-h))
  const flight = hill ? clamp(t/.655) : t
  if (video?.duration && !running) {
    desired = flight * (video.duration-1/48)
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
    if (pausedInside && (t<=.005 || t>=.997 || reduce.matches)) pausedInside = false
    const rest = pausedInside || running || reduce.matches ? 0 : smooth(.916,.96,t)
    if(resting) resting(rest)
    frame.toggleAttribute('data-landed',rest >= 1)
    stop.hidden = !running && !pausedInside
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
  let animation = 0
  let zoomAt = 0

  function pause(allowResume = true) {
    if (!running) return
    running = false
    cancelAnimationFrame(animation)
    video.pause()
    pausedInside = allowResume && !video.error && !reduce.matches
    paint()
  }

  function tick(now) {
    if (!running) return
    const length = frame.parentElement.offsetHeight - frame.offsetHeight
    const t = zoomAt ? .655 + .345 * clamp((now - zoomAt)/5200) :
      .655 * clamp(video.currentTime/(video.duration - 1/48))
    if (Number.isFinite(t)) scrollTo(0, Math.round(length*t))
    if (t >= 1) return pause(false)
    animation = requestAnimationFrame(tick)
  }

  async function playFlight(event) {
    if (reduce.matches || video.error || running) return
    event.preventDefault()
    prepareDetail()
    running = true
    pausedInside = false
    const progress = clamp(scrollY / Math.max(1,frame.parentElement.offsetHeight-frame.offsetHeight))
    zoomAt = progress >= .655 ? performance.now()-5200*(progress-.655)/.345 : 0
    stop.textContent = 'Pause'
    stop.hidden = false
    stop.focus({preventScroll:true})
    try {
      if (progress < .655) await video.play()
      if (running) animation = requestAnimationFrame(tick)
    } catch { pause() }
  }
  start.addEventListener('click',playFlight)
  stop.onclick = event => running ? pause() : playFlight(event)
  video.addEventListener('ended', () => { if (running) zoomAt = performance.now() })
  video.addEventListener('error', () => pause(false))
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
  window.addEventListener('keydown', e => {
    if (['Escape','ArrowUp','ArrowDown','PageUp','PageDown','Home','End','Tab'].includes(e.key)) pause()
  })
  for (const event of ['touchstart','wheel','pointerdown']) {
    window.addEventListener(event, e => { if (!stop.contains(e.target)) pause() }, {passive:true})
  }
  reduce.addEventListener('change', () => pause(false))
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
    document.title = en ? 'Freiraum · A journey from the summit · hoeger.dev' : 'Freiraum · Eine Reise vom Gipfel ins Detail · hoeger.dev'
    hero.alt = en ? 'A hiker overlooking a misty mountain valley' : 'Blick über nebelverhangene Bergketten'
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
    try { history.replaceState(null,'',url) } catch { /* Local previews can restrict URL updates. */ }
    setLanguage(en)
  }
  setLanguage(wantsEnglish())
}
