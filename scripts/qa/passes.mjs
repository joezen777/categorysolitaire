// Counted deck-pass stop for the evaluator loop (opt-in: qa-evaluate --idle-passes N; 0 = off, the default).
// Rule catalog: "Two unchanged recycle cycles ... justify stopping under a budget" (POLICY_EXHAUSTED, solvability
// UNKNOWN). A pass ends at each recycle; a successful card move (verdict ACCEPTED) resets the count. A board
// fingerprint can be fooled by a vision misread (a missed draft card makes a new board look like an exhausted one);
// a counter cannot. So when the rule is on and no untried action remains, the loop draws or recycles again (a new
// screenshot, a new reading) instead of stopping; this counter and the action/time budgets bound that.
import {candidates} from './oracle.mjs';

export class PassGuard{
  constructor(limit=0){this.limit=Number.isInteger(limit)&&limit>0?limit:0;this.idle=0;this.recycles=0;}
  get enabled(){return this.limit>0;}
  // Call after every adjudicated action. Returns a stop reason string, or null to continue.
  record(action,verdict){
    if(!this.enabled||!action)return null;
    if(action.kind==='move'&&verdict?.effect==='ACCEPTED'){this.idle=0;return null;}
    if(action.kind==='recycle'){
      this.recycles++;this.idle++;
      if(this.idle>=this.limit)return `${this.idle} deck passes without a successful card move`;
    }
    return null;
  }
  // When the per-state tried set is exhausted: a legal draw/recycle to re-observe, or null (really stuck).
  fallback(observation){
    if(!this.enabled)return null;
    return candidates(observation).find(a=>(a.kind==='draw'||a.kind==='recycle')&&a.status==='LEGAL')||null;
  }
  json(){return {limit:this.limit,idlePasses:this.idle,recycles:this.recycles};}
}
