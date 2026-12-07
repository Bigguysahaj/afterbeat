const $=id=>document.getElementById(id), canvas=document.querySelector('canvas'), g=canvas.getContext('2d'), TAU=2*Math.PI;
let width,height,audio,noise,stream,analyser;
let mode='live',timer,origin=null,period=1000,clickOn=false;
let target=.76,focus=.76,kick=0,offset=0,lastMic=-Infinity,previous=.003,noiseFloor=.002;
let lastIndex=null, demoTimers=[];
const now=()=>performance.now(), palettes=['#eb585d','#ef8849','#f2c940','#baca62','#65b798','#5ba9cb','#6267b8','#a17ac4','#d87d9b'];
let seed=452, rand=()=>(seed=(1664525*seed+1013904223)>>>0)/4294967296;
const particles=Array.from({length:15500},()=>{const a=rand()*TAU,b=rand()*TAU,r=Math.sqrt(rand()),s=rand(),n=Math.sqrt(-2*Math.log(Math.max(.00001,rand())))*Math.cos(rand()*TAU);return {a,b,r,s,n,z:rand(),col:palettes[(Math.floor(9*(a/TAU)+1.65*Math.sin(2*b)+rand()*1.8)+18)%9]}});
function resize(){width=canvas.clientWidth;height=canvas.clientHeight;const d=Math.min(devicePixelRatio,1.6);canvas.width=width*d;canvas.height=height*d;g.setTransform(d,0,0,d,0,0)}new ResizeObserver(resize).observe(canvas);
function sound(){if(!audio){audio=new AudioContext();recordBus=audio.createMediaStreamDestination();noise=audio.createBuffer(1,audio.sampleRate*.19,audio.sampleRate);let data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1}if(audio.state==='suspended')audio.resume()}
function note(v){sound();const t=audio.currentTime,amp=audio.createGain(),tonal=v==='Kick'||v==='click',src=tonal?audio.createOscillator():audio.createBufferSource(),len=v==='Kick'?.19:v==='Snare'?.13:.045;if(tonal){src.frequency.setValueAtTime(v==='Kick'?145:1100,t);src.frequency.exponentialRampToValueAtTime(v==='Kick'?45:850,t+len);src.connect(amp)}else{src.buffer=noise;const f=audio.createBiquadFilter();f.type='highpass';f.frequency.value=v==='Hat'?6800:850;src.connect(f).connect(amp)}amp.gain.setValueAtTime(v==='click'?.085:.32,t);amp.gain.exponentialRampToValueAtTime(.001,t+len);amp.connect(audio.destination);if(v!=='click')amp.connect(recordBus);src.start();src.stop(t+len)}
function status(a,b){$('state').textContent=a;$('hint').textContent=b}
const counts=['1　·　·　·','·　2　·　·','·　·　3　·','·　·　·　4'];
function showBeat(index){$('beat').textContent=counts[((index%4)+4)%4]}
function clock(t){
  clearTimeout(timer);
  origin=t;
  period=60000/(Number($('tempo').value)||60);
  lastIndex=null;
  function pulse(){
    const elapsed=Math.max(0,now()-origin);
    const index=Math.floor((elapsed+2)/period);
    showBeat(index);
    if(clickOn&&!document.querySelector('dialog[open]'))note('click');
    timer=setTimeout(pulse,Math.max(4,origin+(index+1)*period-now()));
  }
  pulse();
}
function strike(t=now(),v=$('voice').value,audible=true){
  if(audible)note(v);
  if(origin===null)clock(t-slots()[0]*(60000/(Number($('tempo').value)||60))/4);
  kick=1;
  const step=period/4;
  const position=(t-origin)/step;
  const bar=Math.floor(position/16);
  let nearest=Infinity, index=0;
  for(let cycle=bar-1;cycle<=bar+1;cycle++){
    for(const slot of slots()){
      const candidate=cycle*16+slot;
      const distance=Math.abs(position-candidate);
      if(distance<nearest){nearest=distance;index=candidate}
    }
  }
  const error=(position-index)*step;
  const pattern=slots(), local=(index%16+16)%16, i=pattern.indexOf(local);
  const next=pattern[(i+1)%pattern.length];
  const prev=pattern[(i+pattern.length-1)%pattern.length];
  const spacing=Math.min((next-local+16)%16||16,(local-prev+16)%16||16)*step;
  const outside=Math.max(0,Math.abs(error)-Math.min(210,spacing*.28));
  const duplicate=index===lastIndex;
  let missed=0;
  if(lastIndex!==null&&index>lastIndex){
    const before=n=>Math.floor(n/16)*pattern.length+pattern.filter(k=>k<=((n%16+16)%16)).length;
    missed=Math.max(0,before(index)-before(lastIndex)-1);
  }
  lastIndex=index;
  offset=outside?error/period:0;
  target=duplicate?.64:Math.max(.32,.98-outside/(spacing*.72));
  motion+=.22+(outside? .12:0);
  const label=duplicate?'Extra stroke':outside?(error<0?'Early':'Late'):'On the beat';
  const detail=Math.round(Math.abs(error))+' ms '+(error<0?'early':'late');
  status(label+'.',Math.abs(error)<1?'Centred':detail);
  if(mode==='live'&&activeTake){
    const s=activeTake.stats,recovered=s.recovered,recoveryTime=s.recoveryTime;
    sessionHit(activeTake,{time:t-activeTake.start,index,error,duplicate,ok:!duplicate&&!outside,grid:t-activeTake.start-error});
    if(s.recovered>recovered)cheer('recovered','Nice, you recovered','Three clean strokes · confirmed '+((s.recoveryTime-recoveryTime)/1000).toFixed(1)+' s after the slip.');
  }

}
function stopDemo(){
  demoTimers.forEach(clearTimeout);demoTimers=[];mode='live';lastIndex=null;
  clearTimeout(timer);origin=null;$('demo').textContent='Hear a demo';
}
function live(){if(mode==='demo')stopDemo()}
canvas.onpointerdown=()=>{live();strike()};
document.onkeydown=e=>{if(!document.querySelector('dialog[open]')&&e.code==='Space'&&!e.repeat&&!['INPUT','SELECT','BUTTON'].includes(e.target.tagName)){e.preventDefault();live();strike()}};
$('clicker').onclick=()=>{
  live();sound();clickOn=!clickOn;$('clicker').setAttribute('aria-pressed',String(clickOn));
  if(clickOn)clock(now());
  status(clickOn?'Follow the click.':'Follow the pulse.','One stroke per beat.');
};
$('tempo').onchange=()=>{
  live();$('tempo').value=Math.max(35,Math.min(240,Math.round(Number($('tempo').value)||60)));
  if(origin!==null)clock(now());
};
$('demo').onclick=()=>{
  if(mode==='demo'){stopDemo();status('Your turn.','Tap once per beat.');return}
  sound();mode='demo';$('demo').textContent='Stop demo';clock(now());
  const base=origin;
  [0,0,0,-.32,.36,-.29,0,0].forEach((shift,i)=>{
    const sequence=slots(), slot=sequence[i%sequence.length]+16*Math.floor(i/sequence.length);
    const delay=(slot+shift*Math.min(4,16/sequence.length))*period/4;
    demoTimers.push(setTimeout(()=>strike(base+delay,i%2?'Snare':'Kick'),delay));
  });
  demoTimers.push(setTimeout(()=>{stopDemo();status('Your turn.','Tap once per beat.')},period*(4*Math.ceil(8/slots().length)+1)));
};
$('mic').onclick=async()=>{
  live();
  if(stream){
    micInput?.disconnect();micInput=null;stream.getTracks().forEach(track=>track.stop());stream=null;analyser=null;
    $('mic').setAttribute('aria-pressed','false');status('Tap to play.','One stroke per beat.');return;
  }
  $('mic').disabled=true;
  try{
    sound();
    stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:false,autoGainControl:false}});
    analyser=audio.createAnalyser();analyser.fftSize=512;
    micInput=audio.createMediaStreamSource(stream);micInput.connect(analyser);micInput.connect(recordBus);
    noiseFloor=.002;previous=.003;lastMic=now();
    $('mic').setAttribute('aria-pressed','true');status('Listening live.','Play your pad. Headphones help with the click.');
  }catch{status('Tap to play.','Enable microphone access to use your pad.')}
  finally{$('mic').disabled=false}
};
const samples=new Uint8Array(512);let lastFrame=0;
// Live encouragement: a toast for a recovery (from strike) or for stopping after a slip (polled here).
let toastTimer,cheerTake=null,cheeredSlip=null;
function cheer(kind,title,detail){
  const box=$('toast');box.className=kind;box.querySelector('strong').textContent=title;box.querySelector('span').textContent=detail;
  box.hidden=false;requestAnimationFrame(()=>box.classList.add('show'));
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.classList.remove('show'),2600);
  kick=1;motion+=kind==='recovered'?.7:.4;target=.98;
}
function watchStop(){
  if(typeof activeTake==='undefined')return; // session.js not loaded yet on the first frame
  if(cheerTake!==activeTake){cheerTake=activeTake;cheeredSlip=null;clearTimeout(toastTimer);$('toast').classList.remove('show')}
  if(!activeTake)return;
  const p=pendingPause(activeTake,now()-activeTake.start);
  if(!p||p.slip===cheeredSlip)return;
  cheeredSlip=p.slip;
  cheer('stopped','Caught it',(p.stopDelay?'Stopped '+(p.stopDelay/1000).toFixed(1)+' s after the slip.':'You stopped on the slip itself.')+' Next time, try to play through.');
}
function frame(ms){requestAnimationFrame(frame);watchStop();if(analyser&&mode==='live'&&!document.querySelector('dialog[open]')){analyser.getByteTimeDomainData(samples);let energy=0;for(const n of samples)energy+=((n-128)/128)**2;energy=Math.sqrt(energy/512);noiseFloor+= (energy-noiseFloor)*(energy<noiseFloor?.15:.004);if(energy>Math.max(.006,noiseFloor*1.9)&&energy>previous*1.25+.0015&&ms-lastMic>Math.min(110,period*.13)){strike(ms,'Snare',false);lastMic=ms}previous=.55*previous+.45*energy}if(ms-lastFrame<32)return;lastFrame=ms;focus+=(target-focus)*.15;kick*=.78;g.clearRect(0,0,width,height);smoothMotion+=(motion-smoothMotion)*.065;let scale=Math.min(width*.36,height*.295),cx=width*.5,cy=height*(width<600?.425:.46),t=ms*.00012,loose=1-focus;
for(const p of particles){const a=p.a+.07*Math.sin(t),b=p.b+.55*Math.sin(a*2+t),r=p.r, tube=(.31+.14*Math.sin(2*a-.7))*r;let x=(.82+tube*Math.cos(b))*Math.cos(a),y=(.60+tube*Math.cos(b))*Math.sin(a)+.42*r*Math.sin(b)+.13*Math.sin(2*a+t*.4);const wave=t*1.7+smoothMotion;
const curl=Math.sin(3*a+wave+.7*Math.sin(2*a-wave));
x+=.21*curl+.12*Math.cos(5*a-wave*.65);
y+=.36*Math.sin(2*a-wave*.65)+.19*curl+.08*Math.sin(6*a+wave)*r;
const bend=.32*Math.sin(2*a+wave*.5);x+=bend*y;
const tail=loose*(.18+p.s*p.s*2.5);x+=tail*(p.n*.68+.5*Math.sin(b+t));y+=tail*(Math.sin(b*3+t)*.68+p.n*.30);let xx=x*1.12+y*.25,yy=y*.87-x*.29;const cut=yy-.16*xx-offset*.55;yy+=Math.sign(cut)*(.012+.047*kick)*focus;g.globalAlpha=.30+p.z*.45;g.fillStyle=p.col;let size=(.65+p.z*1.35)*Math.max(.72,scale/210);g.fillRect(cx+xx*scale,cy+yy*scale,size,size*(1+p.s))}g.globalAlpha=1}requestAnimationFrame(frame);
let motion=0,smoothMotion=0,draft=[],sheetSlots=[],corners=[];
function readLocal(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}}
function put(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
try{localStorage.removeItem('afterbeat.hits')}catch{}
sheetSlots=readLocal('afterbeat.bar',[]);
function slots(){
  const division=$('division').value;
  if(division==='sheet'&&sheetSlots.length)return sheetSlots;
  const stride=Number(division)||4;
  return Array.from({length:16/stride},(_,i)=>i*stride);
}
function restart(){
  stopDemo();lastIndex=null;
  if(clickOn)clock(now());
  const guide={'4':'One stroke per beat.','2':'Count 1 & 2 & 3 & 4 &.','1':'Count 1 e & a, 2 e & a…',sheet:'Play the marked strokes.'};
  status('Find the pulse.',guide[$('division').value]);
}
$('division').onchange=restart;
const sheetOption=$('division').querySelector('option[value=sheet]');
sheetOption.disabled=!sheetSlots.length;
function countName(slot){return String(1+Math.floor(slot/4))+['','e','&','a'][slot%4]}
function drawGrid(){
  $('grid').replaceChildren();for(let i=0;i<16;i++){
    const button=document.createElement('button');button.textContent=countName(i);
    button.setAttribute('aria-pressed',draft.includes(i));
    button.onclick=()=>{draft=draft.includes(i)?draft.filter(s=>s!==i):[...draft,i].sort((a,b)=>a-b);drawGrid()};
    $('grid').append(button);
  }
  $('use').disabled=!draft.length;
}
$('sheet').onclick=()=>{live();draft=sheetSlots.length?[...sheetSlots]:[0,4,8,12];drawGrid();$('editor').showModal()};
for(const b of document.querySelectorAll('.close'))b.onclick=()=>b.closest('dialog').close();
$('use').onclick=()=>{sheetSlots=[...draft];put('afterbeat.bar',sheetSlots);sheetOption.disabled=false;$('division').value='sheet';$('editor').close();restart()};
$('photo').onchange=()=>{
  const file=$('photo').files[0];if(!file)return;
  corners=[];const image=$('score'),url=URL.createObjectURL(file);
  image.onload=()=>{URL.revokeObjectURL(url);$('guide').textContent='For a rough guess, tap the upper left and lower right corners of a narrow band around the noteheads. Span one full bar, from beat 1 to the next barline.'};
  image.onerror=()=>{URL.revokeObjectURL(url);$('guide').textContent='Try a JPEG or PNG, or mark the strokes below.'};
  image.src=url;
};
$('score').onclick=e=>{
  const img=e.currentTarget,r=img.getBoundingClientRect();corners.push([(e.clientX-r.left)/r.width*img.naturalWidth,(e.clientY-r.top)/r.height*img.naturalHeight]);
  if(corners.length===1){$('guide').textContent='Now tap the opposite corner at the end of the bar.';return}
  const [[x,y],[x2,y2]]=corners;corners=[];
  if(Math.abs(x2-x)<12||Math.abs(y2-y)<2){$('guide').textContent='Select a wider band around the noteheads and try again.';return}
  const c=document.createElement('canvas');c.width=512;c.height=40;
  const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,512,40);
  ctx.drawImage(img,Math.min(x,x2),Math.min(y,y2),Math.abs(x2-x),Math.abs(y2-y),0,0,512,40);
  const pixels=ctx.getImageData(0,0,512,40).data,columns=new Float32Array(512);
  for(let row=0;row<40;row++){let ink=[];for(let col=0;col<512;col++){const j=(row*512+col)*4;if((pixels[j]+pixels[j+1]+pixels[j+2])/3<145)ink.push(col)}if(ink.length<275)for(const col of ink)columns[col]++}
  const peak=Math.max(...columns), guesses=new Set();let left=-1;
  for(let col=0;col<=512;col++){
    if(col<512&&columns[col]>=Math.max(5,.38*peak)){if(left<0)left=col}
    else if(left>=0){if(col-left>=2)guesses.add(Math.min(15,Math.round((left+col-1)/64)));left=-1}
  }
  draft=[...guesses];drawGrid();$('guide').textContent='Rough spacing estimate. Check each stroke against your photo and tap the counts to correct it.';
};
$('review').onclick=()=>{
  live();renderTake();$('reviewer').showModal();
};
