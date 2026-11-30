let recordBus,micInput,activeTake,latestTake,recorder,blobUrl;
const player=$('player');
function database(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('afterbeat-takes',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('sessions');
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
}
async function storage(take){
  const db=await database();
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('sessions',take?'readwrite':'readonly'),store=tx.objectStore('sessions');
    const req=take?store.put(take,'latest'):store.get('latest');
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
  })}finally{db.close()}
}
storage().then(async t=>{
  if(t?.rows){
    const pattern=t.rhythm.includes('Semiquaver')?[...Array(16).keys()]:t.rhythm.includes('Quaver')?[0,2,4,6,8,10,12,14]:t.rhythm.includes('Sheet')?null:[0,4,8,12];
    if(pattern){t.pattern=pattern;t.stats=newSessionStats();for(const r of t.rows)sessionHit(t,{...r,grid:r.time-r.ms,ok:r.label==='On the beat',error:r.ms});endSession(t)}
    delete t.rows;if(!latestTake&&!activeTake)await storage(t);
  }
  if(!latestTake&&t){latestTake=t;if($('reviewer').open)renderTake()}
}).catch(()=>{});
function lockPractice(locked){
  for(const id of ['mic','clicker','tempo','division','sheet','demo','review'])$(id).disabled=locked;
  $('record').setAttribute('aria-pressed',String(locked));$('record').textContent=locked?'Finish session':'Start session';
}
$('record').onclick=async()=>{
  if(activeTake){
    $('record').disabled=true;activeTake.duration=now()-activeTake.start;
    endSession(activeTake);activeTake=null;recorder.stop();return;
  }
  if(!window.MediaRecorder){status('Recording unavailable.','Try a browser with audio recording support.');return}
  live();sound();
  try{
    await audio.resume();
    if(activeTake||$('mic').disabled)return;
    const capture=new MediaRecorder(recordBus.stream), chunks=[];
    const take={start:now(),stats:newSessionStats(),pattern:[...slots()],rhythm:$('division').selectedOptions[0].textContent,bpm:Number($('tempo').value),hasMic:!!stream,date:Date.now()};
    capture.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    capture.onstop=async()=>{
      activeTake=null;take.blob=new Blob(chunks,{type:capture.mimeType});latestTake=take;
      try{await storage(take);status('Session saved.','Your session review is ready.')}
      catch{status('Take ready.','Available in Review until you leave this page.')}
      lockPractice(false);$('record').disabled=false;renderTake();if(!$('reviewer').open)$('reviewer').showModal();
    };
    capture.start(500);recorder=capture;activeTake=take;lastIndex=null;lockPractice(true);
    status('Recording live.',take.hasMic?'Microphone and taps · finish when ready.':'Tap sounds · finish when ready.');
  }catch{status('Audio recording unavailable.','Try recording again or continue live practice.')}
};
let rendered;
const seconds=n=>(n/1000).toFixed(1)+' s';
function renderTake(){
  const t=latestTake;$('take').hidden=!t;$('summary').textContent=t?'':'Start a session to see your review.';
  if(!t||rendered===t)return;rendered=t;
  if(blobUrl)URL.revokeObjectURL(blobUrl);blobUrl=URL.createObjectURL(t.blob);player.src=blobUrl;
  $('takeMeta').textContent=t.rhythm+' · '+t.bpm+' BPM · '+seconds(t.duration);
  const s=t.stats,metrics=$('metrics');metrics.replaceChildren();$('moments').replaceChildren();
  if(!s||!s.total){$('exercise').textContent=s?'No strokes detected during this session.':'Audio from your previous session.';return}
  function metric(value,label){
    const box=document.createElement('div'),n=document.createElement('strong'),desc=document.createElement('small');
    n.textContent=value;desc.textContent=label;box.append(n,desc);metrics.append(box);
  }
  metric(Math.round(100*s.good/s.total)+'%',s.good+' of '+s.total+' timing checks on time');
  metric(s.firstSlip===null?'No fumble':seconds(s.firstSlip-s.first),'From first stroke to first fumble');
  metric(seconds(s.longest),'Longest continuous on-time run');
  metric(s.slips?Math.round(100*s.recovered/s.slips)+'%':'—',s.recovered+' of '+s.slips+' fumbles recovered while playing');
  if(s.recovered)metric(seconds(s.recoveryTime/s.recovered),'Average time to confirm recovery');
  if(s.pausedAfter)metric(seconds(s.pauseDelay/s.pausedAfter),'Average fumble-to-confirmed-pause · '+s.pausedAfter+' pause(s)');
  else metric('None','Detected pauses following a fumble');
  const detail=s.pausedAfter?'Keep counting through a slip. Aim to land the next three notes before stopping.':s.slips>s.recovered?'Practise the return: after a loose stroke, aim for three even strokes at the same tempo.':s.early>s.late+2?'Several strokes landed early. Count the space before the next attack.':s.late>s.early+2?'Several strokes landed late. Prepare the stick before the next pulse.':s.slips?'You found the beat again. Try to extend the first clean passage by one bar.':'Repeat this tempo and add one more clean bar.';
  $('exercise').textContent=s.total<4?'Play a full bar for a more useful comparison.':detail;
  for(const m of s.moments){const b=document.createElement('button');b.textContent=m.kind+' · '+seconds(m.time);b.onclick=()=>{player.currentTime=Math.max(0,m.time/1000-1);player.play().catch(()=>{})};$('moments').append(b)}
}
$('reviewer').addEventListener('close',()=>player.pause());
