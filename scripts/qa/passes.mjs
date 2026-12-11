// Counted stops for the evaluator loop (opt-in; 0 = off, the default for both):
//   qa-evaluate --idle-passes N   POLICY_EXHAUSTED after N deck recycles without a successful card move
//                                 (rule catalog: "Two unchanged recycle cycles ... justify stopping under a budget").
//   qa-evaluate --idle-actions N  POLICY_EXHAUSTED after N actions without PROGRESS: an accepted move to a foundation,
//                                 out of the waste, or one that takes a column's last face-up cards (a reveal).
//                                 Draws and tableau-to-tableau shuffles are not progress. This catches churn that never
//                                 reaches a recycle (seen with a vision observer: noisy reads keep offering "new"
//                                 tableau moves, so the deck is never exhausted and --idle-passes never fires).
// A board fingerprint can be fooled by a vision misread; counters cannot. So while either counter is on and no untried
// action remains, the loop draws or recycles again (a new screenshot, a new reading) instead of stopping. Solvability
// stays UNKNOWN (the game itself allows unlimited recycles, R03).
import {candidates} from './oracle.mjs';

const int=v=>Number.isInteger(v)&&v>0?v:0;

export function isProgress(action,verdict,before){
  if(action?.kind!=='move'||verdict?.effect!=='ACCEPTED')return false;
  if(action.dest?.zone==='foundation'||action.source?.zone==='waste')return true;
  const col=before?.columns?.[action.source?.index];
  return action.source?.zone==='tableau'&&action.source.offset===0&&Boolean(col)&&col.hidden!==0;
}

export class PassGuard{
  constructor(limit=0,idleActions=0){
    this.limit=int(limit);this.actionLimit=int(idleActions);
    this.idle=0;this.recycles=0;this.sinceProgress=0;
  }
  get enabled(){return this.limit>0||this.actionLimit>0;}
  // Call after every adjudicated action (with the observation it was chosen from). Returns a stop reason or null.
  record(action,verdict,before){
    if(!this.enabled||!action)return null;
    if(action.kind==='move'&&verdict?.effect==='ACCEPTED')this.idle=0;
    if(isProgress(action,verdict,before))this.sinceProgress=0;else this.sinceProgress++;
    if(action.kind==='recycle'){
      this.recycles++;this.idle++;
      if(this.limit&&this.idle>=this.limit)return `${this.idle} deck passes without a successful card move`;
    }
    if(this.actionLimit&&this.sinceProgress>=this.actionLimit)return `${this.sinceProgress} actions without progress (foundation, waste or reveal move)`;
    return null;
  }
  // When the per-state tried set is exhausted: a legal draw/recycle to re-observe, or null (really stuck).
  fallback(observation){
    if(!this.enabled)return null;
    return candidates(observation).find(a=>(a.kind==='draw'||a.kind==='recycle')&&a.status==='LEGAL')||null;
  }
  json(){return {limit:this.limit,idlePasses:this.idle,recycles:this.recycles,actionLimit:this.actionLimit,actionsSinceProgress:this.sinceProgress};}
}
