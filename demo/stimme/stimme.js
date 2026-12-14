'use strict'
const get = selector => document.querySelector(selector)
const all = selector => [...document.querySelectorAll(selector)]
const film = get('.film')
const stage = get('.stage')
const video = get('video')
const listen = get('.listen')
const cc = get('.cc')
const subtitle = get('.subtitle')
const narration = get('.speech audio')
let withSound = true
let showText = false
const lines = [
  [[.47,3.8,'Wann hat dir zuletzt jemand wirklich zugehört?'],[5.28,6.78,'Ich meine den Moment,'],[6.78,9.23,'in dem du mitten im Satz innehältst.'],[10.37,12.32,'Und der andere wartet.'],[14.23,17.45,'Weil er hören will, wie dein Satz zu Ende geht.']],
  [[.4,4.35,'When was the last time someone really listened to you?'],[5.2,7.29,'I mean that moment when you pause,'],[7.29,9.5,'halfway through a sentence.'],[10.56,12.4,'And they wait.'],[14.16,17.68,'Because they want to hear how your sentence ends.']]
]
function renderCaptions() {
  const cue=showText && (playing || manualPause) && lines[Number(english)].find(([a,b])=>video.currentTime>=a && video.currentTime<b)
  const text=cue?cue[2]:''
  if(subtitle.textContent!==text)subtitle.textContent=text
  subtitle.hidden=!text
}
const audience = get('.front')
const playback = get('.playback')
const play = get('.play')
const playLabel = get('.play span')
const cues = all('.cues button')
const choice = all('.options button')
const lang = get('.lang')
const copy = all('[data-en]').map(el=>[el,el.textContent])
const still = matchMedia('(prefers-reduced-motion: reduce), (max-height:570px)')
const clamp = x => Math.max(0,Math.min(x,1))
function ease(low, high, value) {
  const x = clamp((value-low)/(high-low))
  return x*x*(3-2*x)
}
let english = new URL(location.href).searchParams.get('lang')==='en'
let currentTopic = 0
let playing = false
let manualPause = false
let position = 0
let desired = 0
let raf = 0
let run = 0
let length = 0

const talks = [
  [
    ['Klartext im Wandel','„Wie erklärst du eine Entscheidung, wenn du selbst noch offene Fragen hast?“','Wir spielen die ersten fünf Minuten einer schwierigen Teamsitzung durch. Du nimmst drei Sätze mit, die Klarheit schaffen, ohne mehr zu versprechen, als du weißt.'],
    ['Erst mal zuhören','„Wann hat dich zuletzt jemand ausreden lassen, obwohl ihr euch uneinig wart?“','Zwei Menschen schildern dieselbe Situation. Wir hören beide Versionen und üben eine Rückfrage, die den nächsten Konflikt im Team verändern kann.'],
    ['Ein Satz, der bleibt','„Welchen Satz trägst du seit Jahren mit dir herum? Und wer hat ihn gesagt?“','Drei Begegnungen erzählen davon, wie wenige Worte jemandem Mut machen können. Am Ende formuliert jeder einen Satz für einen Menschen, der ihn gerade brauchen kann.']
  ],
  [
    ['Clarity in times of change','“How do you explain a decision when you still have questions yourself?”','We walk through the first five minutes of a difficult team meeting. You leave with three ways to offer clarity without promising more than you know.'],
    ['Listen first','“When was the last time someone let you finish even though they disagreed?”','Two people describe the same experience. We hear both accounts and practise a follow-up question that can change the next disagreement in your team.'],
    ['A sentence that stays','“Which words have stayed with you for years? Who said them?”','Three encounters show how a few words can give someone courage. At the end, everyone writes a sentence for someone who might need it today.']
  ]
]
function selectTopic(index) {
  const [title,quote,outcome] = talks[Number(english)][index]
  choice.forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)))
  get('.number').textContent = '0'+(index+1)+' / 03'
  get('.duration').textContent = [45,30,20][index]+(english?' min':' Min.')
  get('h3').textContent = title
  get('blockquote').textContent = quote
  get('.outcome').textContent = outcome
  currentTopic = index
  const lines = document.createDocumentFragment()
  for(let i=0;i<49;i++) {
    const n = Math.round(2+11*Math.abs(Math.sin((i+index)*.38)*Math.cos(i*.93+index)))
    const line = document.createElementNS('http://www.w3.org/2000/svg','path')
    line.setAttribute('d','M'+(1+3*i)+' '+(14-n)+'v'+2*n)
    line.setAttribute('stroke','currentColor')
    line.setAttribute('stroke-width',1.8)
    lines.append(line)
  }
  get('.print').replaceChildren(lines)
}
choice.forEach((b,i)=>b.onclick=()=>selectTopic(i))
function setLang(en) {
  if(playing)stop(true)
  narration.pause()
  english = en
  listen.setAttribute('aria-label',en?'Sound':'Ton')
  cc.setAttribute('aria-label',en?'CC · Captions':'CC · Untertitel')
  narration.setAttribute('aria-label',en?'Listen to Nora':'Nora hören')
  const stem=en?'nora-en':'nora-de'
  narration.src=stem+'.m4a'
  video.muted=true
  video.src=stem+'.mp4'
  document.documentElement.lang = english?'en':'de'
  document.title=english?'STIMME. · Keynotes with Nora Weiss':'STIMME. · Keynotes mit Nora Weiss'
  lang.textContent=english?'DE':'EN'
  lang.lang=english?'de':'en'
  lang.setAttribute('aria-label',english?'Auf Deutsch wechseln':'Switch to English')
  copy.forEach(([el,de])=>el.textContent=english?el.dataset.en:de)
  get('.echo').dataset.word = get('.resonance [data-en]').textContent
  get('.cues').setAttribute('aria-label',english?'Scenes':'Szenen')
  get('footer a[href$="impressum/"]').href=english?'https://hoeger.dev/en/impressum/':'https://hoeger.dev/impressum/'
  selectTopic(currentTopic)
  paint()
}
lang.onclick=()=>{
  const url = new URL(location.href)
  if(english) url.searchParams.delete('lang')
  else url.searchParams.set('lang','en')
  try { history.replaceState(null,'',url) } catch { /* Local file preview. */ }
  setLang(!english)
}
function stop(retain=false) {
  run++
  cancelAnimationFrame(raf)
  playing=false
  manualPause=retain
  video.pause()
  video.muted=true
  paint()
}
function seek() {
  if(!playing && !video.seeking && video.duration && Math.abs(desired-video.currentTime)>.009)
    video.currentTime=desired
}
function paint(){
  renderCaptions()
  position=still.matches?0:clamp(scrollY/length)
  if(video.duration && !playing){
    desired=position*(video.duration-1/48)
    seek()
  }
  const fade=ease(.03,.17,position)
  stage.style.setProperty('--intro',1-fade)
  stage.style.setProperty('--fade',fade)
  stage.toggleAttribute('data-playing',playing)
  stage.toggleAttribute('data-away',position>.075)
  audience.style.transform='translate3d(0,'+ease(0,.15,position)*40+'%,0) scale('+(1+position*.95)+')'
  audience.style.opacity = 1-ease(0,.115,position)
  // Keep Nora in portrait framing until the camera passes her shoulder.
  const cut=97/457
  const shot=position<cut ? position : Math.max(position,216/457+(position-cut)*.5)
  const focalX = 70 - 19*ease(.24,.47,shot) - 13*ease(.47,.65,shot) + 15*ease(.68,.81,shot) - 3*ease(.85,1,shot)
  video.style.objectPosition=focalX+'% center'
  playback.hidden=!playing && position>.075 && (!manualPause || position>.995)
  const next=playing?'Pause':position>.005?(english?'Resume':'Fortsetzen'):(withSound?(english?'Listen to Nora':'Nora hören'):(english?'Play silently':'Ohne Ton starten'))
  if(playLabel.textContent!==next)playLabel.textContent=next
  get('.hint').hidden=playing||position>.005
  const i=position<cut?0:position<.73?1:2
  cues.forEach((el,k)=>{
    const segment=[0,cut,.73,1]
    el.style.setProperty('--pct',(100*clamp((position-segment[k])/(segment[k+1]-segment[k])))+'%')
    if(k===i)el.setAttribute('aria-current','step')
    else el.removeAttribute('aria-current')
  })
}
listen.onclick=()=>{
  withSound=!withSound
  listen.setAttribute('aria-pressed',String(withSound))
  video.muted=!playing || !withSound
  paint()
}
cc.onclick=()=>{
  showText=!showText
  cc.setAttribute('aria-pressed',String(showText))
  renderCaptions()
}
function measure(){
  narration.hidden=!still.matches && !video.error
  if(narration.hidden)narration.pause()
  length=Math.max(film.offsetHeight-stage.offsetHeight,1)
  paint()
}
function tick(){
  if(!playing)return
  renderCaptions()
  if(video.duration)scrollTo(0,Math.round(length*clamp(video.currentTime/(video.duration-1/48))))
  raf=requestAnimationFrame(tick)
}
play.onclick=async()=>{
  if(playing)return stop(true)
  if(still.matches || video.error)return
  const token=++run
  // Supersede any earlier seek before play, including rapid scene changes.
  if(video.duration) {
    desired = position*(video.duration-1/48)
    if(video.seeking || Math.abs(video.currentTime-desired)>.009) video.currentTime=desired
  }
  narration.pause()
  video.muted=!withSound
  playing=true
  manualPause=false
  paint()
  try{
    await video.play()
    if(token===run)tick()
  }catch{if(token===run)stop(true)}
}
function chooseScene(i){
  if(playing)stop()
  manualPause=i===1
  scrollTo(0,Math.round(length*Number(cues[i].dataset.at)))
  paint()
}
cues.forEach((b,i)=>b.onclick=()=>chooseScene(i))
video.onended=()=>{if(playing){scrollTo(0,length);stop()}}
video.onloadedmetadata=()=>{
  // A language switch can recover from a failed video source.
  film.classList.remove('still')
  measure()
}
video.onseeked=seek
video.onerror=()=>{
  stop()
  film.classList.add('still')
  narration.hidden=false
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(playing)stop(true);narration.pause()}})
for(const event of ['pointerdown','touchstart','wheel']){
  window.addEventListener(event,e=>{
    if(playing && !(play.contains(e.target) || get('.links').contains(e.target)))stop(true)
  },{passive:true})
}
window.addEventListener('keydown',e=>{
  if(playing && (['Escape','PageUp','PageDown','ArrowDown','ArrowUp','Home','End'].includes(e.key) || (e.key===' ' && !e.target.closest('button'))))stop(true)
})
document.addEventListener('focusin',e=>{if(playing&&!stage.contains(e.target))stop(true)})
window.addEventListener('scroll',paint,{passive:true})
window.addEventListener('resize',measure)
still.onchange=()=>{stop();measure()}
measure()
setLang(english)
