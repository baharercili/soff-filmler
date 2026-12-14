'use strict';
const $=id=>document.getElementById(id);
const films=[
 ['tepeden','İlk film · Tepeden','Tepeden',147,'Köşe',561,'Ahşap modül'],
 ['kompakt','Kompakt oturma','Kompakt',240,'Kolçak',1226,'Köşe'],
 ['sag-kose','Sağ köşe','Sağ köşe',300,'Sağ köşe',974,'Sehpa'],
 ['sol-kose','Sol köşe','Sol köşe',435,'Sol köşe',1108,'Açılı düzen'],
 ['acili-sehpa','Açılı ara sehpalar','Açılı sehpa',300,'Açılı düzen',569,'Ara sehpa'],
 ['cift-dinlenme','Çift dinlenme','Çift dinlenme',300,'Sehpa',569,'Dinlenme'],
 ['tek-dinlenme','Tek yanda dinlenme','Tek dinlenme',165,'Açılı düzen',1108,'Köşe'],
 ['kare-sehpa','Kare ara sehpalar','Kare sehpa',435,'Ara sehpa',1378,'Köşe'],
 ['ahsap-tonlari','Ahşap tonları','Ahşap tonları',300,'Ara sehpa',1243,'Ahşap uç'],
 ['salon-yerlesimleri','Geniş salon yerleşimleri','Geniş salon',165,'Köşe',1108,'Dinlenme'],
 ['renk-gecisleri','Kumaş ve renk geçişleri','Renk geçişleri',435,'Üçlü',1647,'Köşe']
];
const tones=[['#ffffff','Beyaz'],['#eee3d0','Krem'],['#b2c6c7','Sis mavisi'],['#babc93','Adaçayı'],['#e0b5a3','Pudra'],['#29434c','Petrol mavisi'],['#000000','Siyah']];
const video=$('film'), stage=$('stage'),list=$('list'),color=$('color'),seek=$('seek');
const release='https://github.com/baharercili/soff-filmler/releases/download/seffaf/';
const num=n=>String(n).padStart(2,'0');
const qs=new URLSearchParams(location.search);
const initial=films.findIndex((_,i)=>num(i)===qs.get('film'));
const focusFrame=Number(qs.get('kare'));
let still=null;
const initialColor=/^[0-9a-f]{6}$/i.test(qs.get('fon'))?'#'+qs.get('fon').toLowerCase():'#000000';
let screenEl=$('screen'),current=-1,serial=0,idleTimer,copyTimer,waitingSeek=null;
let raf=0,vfc=0;
function useIcon(id,name,label){
 const el=$(id);el.querySelector('use').setAttribute('href','#'+name);
 el.title=label;el.setAttribute('aria-label',label);
}
// The web file carries premultiplied RGB and its original opacity plane, side by side.
function accelerated(surface){
 const g=surface.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:true,preserveDrawingBuffer:true});
 if(!g)throw Error('WebGL');
 function make(kind,source){
   const s=g.createShader(kind);g.shaderSource(s,source);g.compileShader(s);
   if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error('shader');
   return s;
 }
 const p=g.createProgram();
 g.attachShader(p,make(g.VERTEX_SHADER,'attribute vec2 a;varying vec2 coord;void main(){gl_Position=vec4(a,0.,1.);coord=vec2(.25+.25*a.x,.5-.5*a.y);}'));
 g.attachShader(p,make(g.FRAGMENT_SHADER,'precision highp float;uniform sampler2D imageTex;varying vec2 coord;void main(){vec3 c=texture2D(imageTex,coord).rgb;float alpha=texture2D(imageTex,coord+vec2(.5,0.)).r;gl_FragColor=vec4(min(c,vec3(alpha)),alpha);}'));
 g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error('program');
 g.useProgram(p);g.viewport(0,0,720,1280);
 const id=g.getAttribLocation(p,'a');
 g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());
 g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW);
 g.enableVertexAttribArray(id);g.vertexAttribPointer(id,2,g.FLOAT,false,0,0);
 g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,g.createTexture());
 for(const n of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,n,g.NEAREST);
 for(const n of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,n,g.CLAMP_TO_EDGE);
 g.uniform1i(g.getUniformLocation(p,'imageTex'),0);
 let check=true;
 return {draw(){
   g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,video);
   g.drawArrays(g.TRIANGLE_STRIP,0,4);
   if(check){check=false;if(g.getError()!==g.NO_ERROR)throw Error('texture')}
 },blank(){g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT)}};
}
function software(){
 const next=document.createElement('canvas');next.id='screen';next.setAttribute('aria-hidden','true');
 screenEl.replaceWith(next);screenEl=next;
 const w=540,h=960,buffer=document.createElement('canvas');
 buffer.width=w*2;buffer.height=h;next.width=w;next.height=h;
 const ctx=next.getContext('2d'),tmp=buffer.getContext('2d',{willReadFrequently:true});
 const out=ctx.createImageData(w,h),d=out.data;
 return {draw(){
  tmp.drawImage(video,0,0,w*2,h);
  const dat=tmp.getImageData(0,0,w*2,h).data;
  for(let y=0,i=0;y<h;y++){
   for(let j=y*w*8,end=j+w*4;j<end;j+=4,i+=4){
    const a=dat[j+w*4],k=a?255/a:0;
    d[i]=dat[j]*k;d[i+1]=dat[j+1]*k;d[i+2]=dat[j+2]*k;d[i+3]=a;
   }
  }
  ctx.putImageData(out,0,0);
 },blank(){ctx.clearRect(0,0,w,h)}};
}
let painter;
function fallback(){painter=software();draw()}
screenEl.addEventListener('webglcontextlost',ev=>{ev.preventDefault();fallback()},{once:true});
try{painter=accelerated(screenEl)}catch(e){painter=software()}
function draw(){
 if(video.readyState<2 || video.seeking || !video.videoWidth)return;
 try {painter.draw()}
 catch(e){
   if(screenEl.width===720){fallback();return}
   problem();return;
 }
 stage.classList.remove('waiting');
 $('error').hidden=true;
}
function tick(){
 if(vfc)video.cancelVideoFrameCallback(vfc);
 if(raf)cancelAnimationFrame(raf);
 vfc=raf=0;
 if(!video.paused && !video.ended){
   if(video.requestVideoFrameCallback)vfc=video.requestVideoFrameCallback(()=>{vfc=0;draw();tick()});
   else raf=requestAnimationFrame(()=>{raf=0;draw();tick()});
 }
}
function problem(){stage.classList.remove('waiting');$('error').hidden=false}
function url(){
 const u=new URL(location.href);u.search='';u.hash='';
 if(still)u.searchParams.set('kare',still.dataset.frame);
 u.searchParams.set('film',num(current));u.searchParams.set('fon',color.value.slice(1));
 return u.href;
}
function keep(){
 $('shareResult').replaceChildren();
 if(location.protocol.startsWith('http') && current>=0)history.replaceState(null,'',url());
}
function paint(hex){
 color.value=hex;stage.style.backgroundColor=hex;
 $('hex').textContent=hex.toUpperCase();
 document.querySelectorAll('[data-color]').forEach(b=>b.setAttribute('aria-pressed',String(hex===b.dataset.color)));
 keep();
}
for(const [hex,name] of tones){
 const b=document.createElement('button');
 b.style.backgroundColor=hex;b.dataset.color=hex;b.title=name;
 b.setAttribute('aria-label',name);b.onclick=()=>paint(hex);
 color.before(b);
}
color.oninput=()=>paint(color.value);
function clearCues(){
 for(const b of $('cues').children)b.setAttribute('aria-pressed','false');
 if(still){
   still.remove();still=null;stage.classList.remove('still');keep();
 }
}
// Each marked frame comes straight from the full-resolution transparent master.
function showStill(frame){
 const im=new Image();
 still=im;im.alt='';im.decoding='sync';im.dataset.frame=frame;im.className='stillImage';
 im.onload=async()=>{
   if(im.decode)try{await im.decode()}catch(e){}
   if(still!==im)return;
   stage.classList.add('still');stage.classList.remove('waiting');
 };
 im.onerror=()=>{if(still===im)stage.classList.remove('still','waiting')};
 stage.classList.add('waiting');
 screenEl.after(im);im.src='kare/'+num(current)+'-'+frame+'.png';
 keep();
}
let seekToken=0;
function jump(t){
 const token=++seekToken,version=serial;
 function retry(){
   if(token!==seekToken||version!==serial||!video.seeking||video.readyState<1)return;
   if(Math.abs(video.currentTime-t)<0.05)video.currentTime=Math.min(t+.004,59.98);
 }
 setTimeout(retry,350);
 if(video.readyState>=1){waitingSeek=null;video.currentTime=t}
 else waitingSeek=t;
}
function restoreBar(){
 clearTimeout(idleTimer);stage.classList.remove('idle');
 if(!video.paused)idleTimer=setTimeout(()=>stage.classList.add('idle'),1750);
}
function updateControls(){
 const paused=video.paused,label=paused?'Oynat':'Duraklat';
 useIcon('playButton',paused?'play':'pause',label);
 $('toggle').setAttribute('aria-label',label);
 if(!paused)clearCues();
 restoreBar();tick();
}
function progress(){
 const t=(still?Number(still.dataset.frame)/30:video.currentTime)||0;
 seek.value=t;$('time').textContent=(t>=60?'1:00':'0:'+num(Math.floor(t)))+' / 1:00';
 seek.setAttribute('aria-valuetext',t.toFixed(1).replace('.',',')+' saniye');
}
function start(){
 if(still && video.seeking)jump((Number(still.dataset.frame)+.3)/30);
 const n=serial;
 video.play().catch(()=>{if(n===serial)updateControls()});
}
function choose(i){
 serial++;video.pause();clearCues();waitingSeek=null;
 current=(i+films.length)%films.length;
 const [slug,title,short,t1,label1,t2,label2]=films[current],id=num(current);
 list.value=id;
 $('kicker').textContent='SOFF  /  '+short.toLocaleUpperCase('tr-TR');
 $('position').textContent=num(current+1)+' / '+films.length;
 stage.setAttribute('aria-label','SOFF · '+title);
 document.title='SOFF · '+title+' · Şeffaf film galerisi';
 $('meta').textContent=(current===0?30:14)+' yerleşim  ·  60 saniye  ·  1080 × 1920';
 $('save').href=release+'SOFF-'+id+'-'+slug+'-60sn.mov';
 $('mp4').href='izle/'+id+'.mp4';
 $('error').hidden=true;
 $('cues').replaceChildren();
 for(const [frame,name] of [[t1,label1],[t2,label2]]){
   const btn=document.createElement('button');btn.dataset.frame=frame;btn.setAttribute('aria-pressed','false');
   btn.textContent=(frame/30).toLocaleString('tr-TR',{maximumFractionDigits:2})+' sn · '+name;
   btn.onclick=()=>{
     video.pause();clearCues();btn.setAttribute('aria-pressed','true');
     showStill(frame);progress();jump(frame/30);restoreBar();
   };
   $('cues').appendChild(btn);
 }
 keep();painter.blank();stage.classList.add('waiting');
 video.src='filmler/'+id+'.mp4';video.load();
 updateControls();progress();
 const focused=serial===1 && [...$('cues').children].find(b=>Number(b.dataset.frame)===focusFrame);
 if(focused)focused.click();
 else if(!matchMedia('(prefers-reduced-motion: reduce)').matches || serial>1)start();
}
films.forEach((f,i)=>list.add(new Option(num(i+1)+'  ·  '+f[1],num(i))));
list.onchange=()=>choose(Number(list.value));
$('prev').onclick=()=>choose(current-1);$('next').onclick=()=>choose(current+1);
$('toggle').onclick=$('playButton').onclick=()=>{if(video.paused)start();else video.pause()};
$('mute').onclick=()=>{video.muted=!video.muted;restoreBar()};
video.onvolumechange=()=>useIcon('mute',video.muted?'quiet':'sound',video.muted?'Sesi aç':'Sessize al');
seek.oninput=()=>{clearCues();jump(Number(seek.value));restoreBar()};
stage.addEventListener('pointermove',restoreBar);
stage.addEventListener('focusin',restoreBar);
video.onloadedmetadata=()=>{if(waitingSeek!==null)jump(waitingSeek)};
video.ontimeupdate=progress;
video.onpause=()=>{updateControls();draw();refreshStill()};
video.onplay=updateControls;
video.onplaying=()=>{draw();tick()};
video.onwaiting=()=>stage.classList.add('waiting');
let revision=0;
function refreshStill(){
 const tag=++revision,n=serial;
 const refresh=()=>{if(n===serial && tag===revision && video.paused && !video.seeking)draw()};
 if(video.requestVideoFrameCallback)video.requestVideoFrameCallback(refresh);
 requestAnimationFrame(()=>{refresh();requestAnimationFrame(refresh)});
 for(const delay of [60,170,380,850])setTimeout(refresh,delay);
}
video.onseeked=()=>{draw();progress();tick();if(video.paused)refreshStill()};
video.onloadeddata=video.oncanplay=draw;
video.onerror=problem;
function syncSize(){
 const full=document.fullscreenElement===stage||stage.classList.contains('large');
 $('expand').setAttribute('aria-label',full?'Tam ekrandan çık':'Tam ekran');restoreBar();
}
$('expand').onclick=async()=>{
 if(document.fullscreenElement)await document.exitFullscreen();
 else if(stage.requestFullscreen && !stage.classList.contains('large')){
   try{await stage.requestFullscreen()}catch(e){stage.classList.toggle('large')}
 }else stage.classList.toggle('large');
 syncSize();
};
document.addEventListener('fullscreenchange',syncSize);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){stage.classList.remove('large');syncSize()}
 if(e.target!==document.body)return;
 if(e.code==='Space'){e.preventDefault();$('toggle').click()}
 if(e.code==='ArrowRight')$('next').click();
 if(e.code==='ArrowLeft')$('prev').click();
});
$('share').onclick=async()=>{
 const address=url(),s=$('share').querySelector('span');clearTimeout(copyTimer);
 try {
   await navigator.clipboard.writeText(address);
   s.textContent='Kopyalandı ✓';copyTimer=setTimeout(()=>s.textContent='Bağlantıyı kopyala',1900);
 }catch(e){
   const t=document.createElement('input');t.readOnly=true;t.value=address;
   t.setAttribute('aria-label','Paylaşım bağlantısı');$('shareResult').replaceChildren(t);t.select();
 }
};
video.muted=true;paint(initialColor);choose(initial<0?0:initial);
