/* A resting butterfly. The photograph is the texture at the wings' open angle.
   Project a pair of curved surfaces around the thorax in camera space. */
function createRestingWings(photo) {
  const box = document.createElement('div')
  const surface = document.createElement('canvas')
  const control = document.createElement('button')
  const still = matchMedia('(prefers-reduced-motion: reduce), (max-height:570px)')
  const stage = photo.closest('.frame')
  const caption = stage.querySelector('.bottom')
  box.className = 'wing-stage'
  box.setAttribute('aria-hidden','true')
  box.append(surface)
  photo.after(box)
  control.type = 'button'
  control.className = 'wing-control'
  control.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><path d="M3 2h3v12H3zm7 0h3v12h-3z"/><path d="M4 1l10 7L4 15z"/></svg>'
  control.hidden = box.hidden = true
  caption.append(control)

  // Source coordinates are those of fluegel.webp. Keep the antennae, body,
  // legs and flowers outside the wings, including the notch on the left.
  function silhouette() {
    const mask = document.createElement('canvas')
    mask.width = 1700
    mask.height = 960
    const ctx = mask.getContext('2d')
    ctx.translate(-500,-350)
    const left = new Path2D(
      'M1424 577 C1343 512 1138 487 1002 487 L952 490 L925 492 ' +
      'C820 485 686 510 635 558 Q603 585 624 638 L631 654 ' +
      'Q631 673 653 697 L695 721 L725 742 L746 774 L788 814 ' +
      'Q794 835 823 848 Q859 870 903 883 L890 905 Q886 927 897 959 ' +
      'L905 1001 L909 1032 Q960 1058 977 1106 L993 1118 ' +
      'Q1032 1129 1058 1160 L1102 1174 L1143 1196 L1190 1199 ' +
      'L1278 1213 L1291 1170 L1327 1165 L1343 1110 L1208 948 ' +
      'L1236 804 L1360 697 Z')
    const right = new Path2D(
      'M1548 579 Q1640 480 1891 461 C2035 441 2135 471 2108 556 ' +
      'L2090 596 L2054 659 L2011 695 Q1973 732 1920 740 ' +
      'Q1871 759 1848 800 L1807 828 L1762 873 L1715 905 L1630 937 ' +
      'Q1592 1041 1533 1088 L1464 1146 L1391 1239 L1330 1242 ' +
      'L1331 1201 L1434 1047 L1557 837 Z')
    ctx.fillStyle = ctx.strokeStyle = '#fff'
    ctx.lineJoin = 'round'
    // A soft guard band covers the defocused edge and fine scales.
    for (const shape of [left,right]) {
      const softness = shape === right ? 1.65 : 1
      for (const [width,alpha] of [[48,.05],[41,.11],[35,.2],[30,.36],[26,.6],[22,.86],[18,1]]) {
        ctx.globalAlpha=alpha
        ctx.lineWidth=width*softness
        ctx.stroke(shape)
      }
      ctx.fill(shape)
    }
    return mask
  }

  function renderer() {
    const gl = surface.getContext('webgl', {
      antialias:false, alpha:true, depth:false, premultipliedAlpha:true, powerPreference:'low-power'
    })
    if (!gl || photo.naturalWidth !== 2720 || photo.naturalHeight !== 1530) return null
    const program = gl.createProgram()
    function compile(type, source) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader,source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(program,shader)
      gl.deleteShader(shader)
    }
    compile(gl.VERTEX_SHADER,`
      attribute vec2 point;
      uniform vec2 angle;
      varying vec2 uv;
      varying float glint;
      const vec2 size = vec2(1700.,960.);
      const vec2 origin = vec2(500.,350.);
      const vec2 eye = vec2(1360.,765.);
      const float focal = 8500.;
      void main(){
        vec2 p = origin + point * size;
        // The wing bases slope away from the lens along the centre of the back.
        vec3 axis = normalize(vec3(-.211,.640,.739));
        float centre = 1485. - .287*(p.y-597.);
        float left = 1.-step(centre,p.x);
        float side = left*2.-1.;
        vec2 hinge = vec2(1485. - side*65.,597.);
        float span = max(0.,abs(p.x-centre)-65.);
        float root = smoothstep(0.,138.,span);
        float radius = span / mix(650.,815.,left);
        float chord = (p.y-590.)/640.;
        // Camber and a small delay along the overlapping hindwing.
        float rear = smoothstep(.10,.52,chord + radius*.36);
        float camber = 64.*sin(3.14159*radius)*(.7+.3*chord);
        float depth = span*mix(.09,.26,left)+camber+chord*190.;
        vec3 rest = vec3((p-eye)*(1.-depth/focal)+eye-hinge,depth);
        float a = side * root * mix(angle.x,angle.y,rear) * (1.-.055*radius);
        vec3 turned = rest*cos(a)+cross(axis,rest)*sin(a)+axis*dot(axis,rest)*(1.-cos(a));
        vec2 projected = eye+(hinge+turned.xy-eye)/(1.-turned.z/focal);
        vec2 xy = (projected-origin)/size;
        gl_Position = vec4(xy*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
        uv = point;
        glint = a*(.19+.13*radius);
      }`)
    compile(gl.FRAGMENT_SHADER,`
      precision highp float;
      uniform sampler2D photo;
      uniform sampler2D matte;
      uniform vec2 pixels;
      varying vec2 uv;
      varying float glint;
      const vec2 size = vec2(1700.,960.);
      const vec2 origin = vec2(500.,350.);
      vec3 colour(vec2 q){
        return texture2D(photo,(origin+q*size)/vec2(2720.,1530.)).rgb;
      }
      void main(){
        vec2 screen = gl_FragCoord.xy / pixels;
        screen.y = 1.-screen.y;
        float here = texture2D(matte,uv).a;
        float under = texture2D(matte,screen).a;
        // Only shade the swept area. Leave the actual flower and background still.
        float coverage = max(here,under);
        if(coverage < .001) discard;
        vec3 wing = colour(uv)*(1.+glint);
        // Blend the revealed rim into the out-of-focus area just behind it.
        vec2 ray = uv-screen;
        vec3 behind = mix(colour(screen),colour(uv+ray*.035),under);
        // Supply premultiplied pixels to the compositor, including the soft rim.
        // Clamp highlights before weighting so no channel can exceed alpha.
        vec3 rgb = clamp(mix(behind,wing,here),0.,1.);
        gl_FragColor = vec4(rgb * coverage,coverage);
      }`)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    function bindImage(unit, name, image) {
      const texture = gl.createTexture()
      gl.activeTexture(gl.TEXTURE0+unit)
      gl.bindTexture(gl.TEXTURE_2D,texture)
      for (const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE)
      for (const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image)
      gl.uniform1i(gl.getUniformLocation(program,name),unit)
    }
    bindImage(0,'photo',photo)
    bindImage(1,'matte',silhouette())
    const cols = 170, rows = 96, vertices = [], faces = []
    for (let j=0;j<=rows;j++) for(let i=0;i<=cols;i++){
      const n = j*(cols+1)+i
      vertices.push(i/cols,j/rows)
      if(i<cols && j<rows) faces.push(n,n+1,n+cols+1,n+1,n+cols+2,n+cols+1)
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW)
    const loc=gl.getAttribLocation(program,'point')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(faces),gl.STATIC_DRAW)
    const angles=gl.getUniformLocation(program,'angle')
    const pixels=gl.getUniformLocation(program,'pixels')
    const count=faces.length
    return (front,rear)=>{
      const scale = Math.min(1,photo.getBoundingClientRect().width*devicePixelRatio/2720)
      const width = Math.max(2,Math.round(1700*scale))
      const height = Math.max(2,Math.round(960*scale))
      if(surface.width!==width || surface.height!==height){
        surface.width=width
        surface.height=height
      }
      gl.viewport(0,0,width,height)
      gl.uniform2f(pixels,width,height)
      gl.uniform2f(angles,front,rear)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0)
    }
  }

  let strength=0, draw, active=false, paused=false, failed=false, next=0, clock=0, last=0, visible=true
  // Slightly different lifts, with the longer phase spent at rest.
  const gestures = [[.68,1.86,2.64,.071],[8.65,1.72,2.35,.045],[16.93,2.04,2.8,.062],[24.57,1.76,2.4,.051]]
  function lift(t){
    const time = (t+32.8)%32.8
    for (const [at,up,down,amount] of gestures){
      const offset=time-at
      if(offset<0 || offset>up+down) continue
      const x = offset < up ? offset/up : 1-(offset-up)/down
      return amount*x*x*(3-2*x)
    }
    return 0
  }
  function stop(){
    cancelAnimationFrame(next)
    next=last=0
  }
  function loop(now){
    if (!active || paused || !visible || document.hidden) {stop();return}
    next = requestAnimationFrame(loop)
    if (last && now-last < 1000/40) return
    if (last) clock += Math.min(80,now-last)/1000
    last=now
    drawPose()
  }
  function drawPose(){
    const front = lift(clock)*strength
    const rear = lift(clock-.115)*.8*strength
    box.hidden = front+rear < .0001
    if(!box.hidden) {
      box.style.opacity = Math.min(1,(front+rear)*165)
      draw(front,rear)
    }
  }
  function refresh(){
    const en = document.documentElement.lang === 'en'
    const title = paused ? (en?'Resume wing movement':'Flügelbewegung fortsetzen') :
      (en?'Pause wing movement':'Flügelbewegung pausieren')
    control.title = title
    control.setAttribute('aria-label',title)
    control.toggleAttribute('data-paused',paused)
    control.hidden= !active || strength < .999
    if(!active || paused || !visible || document.hidden) stop()
    else if(!next) next=requestAnimationFrame(loop)
  }
  function update(amount) {
    if (failed) return
    if(amount >= 1 && !still.matches && !draw && photo.naturalWidth) {
      try { draw = renderer() } catch { draw=null }
      if (!draw) { failed=true;return }
    }
    // Unfold smoothly along the return scroll, even when manually paused.
    strength=amount
    active=Boolean((active || strength >= 1) && strength > 0 && draw && !still.matches)
    if(active) {
      box.style.transform=photo.style.transform
      if(paused || strength < 1) drawPose()
    } else {
      box.hidden=true
      clock=0
    }
    refresh()
  }
  control.onclick=()=>{paused=!paused;refresh()}
  surface.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    draw=null
    active=false
    box.hidden=true
    refresh()
  })
  surface.addEventListener('webglcontextrestored',()=>window.dispatchEvent(new Event('resize')))
  document.addEventListener('visibilitychange',refresh)
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting
      refresh()
    })
    observer.observe(stage)
  }
  return update
}
