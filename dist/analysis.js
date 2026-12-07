// Keep counters and representative passages, never a ledger of individual hits.
function newSessionStats(){
  return {good:0,total:0,slips:0,recovered:0,pausedAfter:0,pauseDelay:0,recoveryTime:0,
    first:null,firstSlip:null,longest:0,run:null,badRun:0,goodRun:0,badStart:null,
    episode:null,paused:false,previous:null,early:0,late:0,moments:[],lastTime:null,stopDelay:0};
}
function moment(s,kind,time){
  if(s.moments.length<8)s.moments.push({kind,time});
}
function observe(s,time,ok){
  s.total++;
  if(ok){
    s.good++;s.badRun=0;s.goodRun++;
    if(s.run===null)s.run=time;
    s.longest=Math.max(s.longest,time-s.run);
    if(s.episode!==null&&s.goodRun>=3){
      s.recovered++;s.recoveryTime+=time-s.episode;s.episode=null;moment(s,'Recovered',time);
    }
  }else{
    s.run=null;s.goodRun=0;
    if(!s.badRun)s.badStart=time;
    s.badRun++;
    if(s.badRun===2&&s.episode===null){
      s.episode=s.badStart;s.slips++;s.firstSlip??=s.badStart;moment(s,'Fumble',s.badStart);
    }
  }
}
function nextSlot(t,index){
  const local=(index%16+16)%16;
  const next=t.pattern.find(s=>s>local);
  return index+(next===undefined?16-local+t.pattern[0]:next-local);
}
// Same lenient window as the live matcher, including irregular sheet rhythms.
function slotDeadline(t,index,grid){
  const unit=15000/t.bpm,slot=(index%16+16)%16,i=t.pattern.indexOf(slot),prev=t.pattern[(i+t.pattern.length-1)%t.pattern.length];
  const gap=Math.min(nextSlot(t,index)-index,(slot-prev+16)%16||16);
  return grid+Math.min(210,.28*unit*gap);
}
function missingUntil(t,indexLimit,end){
  const s=t.stats,p=s.previous;
  if(!p||s.paused)return;
  const unit=15000/t.bpm;
  let index=p.index;
  const cleanBeforeGap=s.episode===null&&s.badRun===0;
  for(let count=1;count<=2;count++){
    index=nextSlot(t,index);
    const grid=p.grid+(index-p.index)*unit,deadline=slotDeadline(t,index,grid);
    if(index>=indexLimit||deadline>end)return;
    if(count===2&&cleanBeforeGap)s.total++;
    else observe(s,grid,false);
    if(count===2){
      s.paused=true;
      if(s.episode!==null){s.pausedAfter++;s.pauseDelay+=deadline-s.episode;s.stopDelay+=Math.max(0,s.lastTime-s.episode);s.episode=null;moment(s,'Pause confirmed',deadline)}
      s.badRun=0;s.goodRun=0;s.run=null;
    }
  }
}
function sessionHit(t,h){
  const s=t.stats;s.first??=h.time;
  missingUntil(t,h.index,Infinity);s.paused=false;
  observe(s,h.time,h.ok);s.lastTime=h.time;
  if(!h.duplicate&&!h.ok){if(h.error<0)s.early++;else s.late++}
  s.previous={index:h.index,grid:h.grid};
}
// Live, read-only: has the drummer stopped after a slip? Answers only once silence has passed the
// midpoint to the slot after the second silent one, so any later stroke matches a later slot and the
// scored session is certain to confirm this pause. Never mutates stats.
function pendingPause(t,end){
  const s=t.stats,p=s.previous;
  if(!p||s.paused||(s.episode===null&&s.badRun===0))return null;
  const unit=15000/t.bpm,second=nextSlot(t,nextSlot(t,p.index)),after=nextSlot(t,second);
  const grid=p.grid+(second-p.index)*unit,certain=grid+(after-second)*unit/2;
  if(end<=certain)return null; // a stroke exactly at the midpoint ties to the earlier slot in strike()
  const slip=s.episode??s.badStart;
  return {slip,lastTime:s.lastTime,stopDelay:Math.max(0,s.lastTime-slip),deadline:slotDeadline(t,second,grid)};
}
function endSession(t){
  // Silence after clean playing is the drummer stopping, not missing: do not score it.
  // After an open fumble it still counts so a fumble-then-stop is confirmed as a pause.
  const s=t.stats;
  if(!(s.episode===null&&s.badRun===0))missingUntil(t,Infinity,t.duration);
  delete t.stats.previous;
}
// Rebuild stats for takes saved before scoring moved into the session: replays stored rows.
// Returns false for sheet rhythms (the bar is not stored), leaving the take unscored.
function replayRows(t){
  const pattern=t.rhythm.includes('Semiquaver')?[...Array(16).keys()]:t.rhythm.includes('Quaver')?[0,2,4,6,8,10,12,14]:t.rhythm.includes('Sheet')?null:[0,4,8,12];
  if(!pattern)return false;
  t.pattern=pattern;t.stats=newSessionStats();
  for(const r of t.rows)sessionHit(t,{...r,grid:r.time-r.ms,ok:r.label==='On the beat',error:r.ms});
  endSession(t);return true;
}
