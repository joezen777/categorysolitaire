// Counted deck-pass stop (scripts/qa/passes.mjs), opt-in via qa-evaluate --idle-passes N.
import {describe,it,expect} from 'vitest';
import {PassGuard,isProgress} from '../scripts/qa/passes.mjs';
import {Ledger} from '../scripts/qa/oracle.mjs';
import {normalizeObservation} from '../scripts/qa/oracle.mjs';
import {parseArgs} from '../scripts/qa-evaluate.mjs';

const vp={width:393,height:852};
const board=(over={})=>normalizeObservation({boardVisible:true,winClaim:false,score:0,
  stock:{point:[40,100],empty:false,count:10},waste:{top:null,empty:true},
  columns:Array.from({length:5},(_,i)=>({point:[40+i*78,500],empty:false,hidden:2,cards:[]})),
  foundations:Array.from({length:5},(_,i)=>({point:[40+i*78,300],empty:true,category:null,count:null,total:null,top:null})),
  controls:[],warnings:[],...over},vp);
const draw={kind:'draw'},recycle={kind:'recycle'},move={kind:'move',source:{zone:'waste'},dest:{zone:'foundation',index:0}};
const ok={effect:'ACCEPTED'},same={effect:'UNCHANGED'};

describe('PassGuard', () => {
  it('is off by default: never stops, never falls back', () => {
    const g=new PassGuard();
    expect(g.enabled).toBe(false);
    for(let i=0;i<10;i++)expect(g.record(recycle,ok)).toBeNull();
    expect(g.fallback(board())).toBeNull();
  });
  it('stops on the 2nd recycle with no successful card move in between', () => {
    const g=new PassGuard(2);
    expect(g.record(draw,ok)).toBeNull();
    expect(g.record(recycle,ok)).toBeNull();
    expect(g.record(draw,ok)).toBeNull();
    expect(g.record(move,same)).toBeNull(); // a refused or unchanged move is not progress
    expect(g.record(recycle,ok)).toBe('2 deck passes without a successful card move');
    expect(g.json()).toEqual({limit:2,idlePasses:2,recycles:2,actionLimit:0,actionsSinceProgress:5});
  });
  it('a successful card move resets the count', () => {
    const g=new PassGuard(2);
    g.record(recycle,ok);g.record(move,ok);
    expect(g.record(recycle,ok)).toBeNull();
    expect(g.record(recycle,{effect:'UNKNOWN'})).toMatch(/^2 deck passes/);
  });
  it('falls back to a legal draw, or a recycle when the stock is empty, and to nothing when stuck', () => {
    const g=new PassGuard(2);
    expect(g.fallback(board()).kind).toBe('draw');
    expect(g.fallback(board({stock:{point:[40,100],empty:true,count:0},waste:{top:{label:'Orb',point:[120,100],confidence:1},empty:false}})).kind).toBe('recycle');
    expect(g.fallback(board({stock:{point:[40,100],empty:true,count:0},waste:{top:null,empty:true}}))).toBeNull();
  });
});

describe('qa-evaluate --idle-passes', () => {
  it('defaults to 0 (off) and accepts a non-negative integer', () => {
    expect(parseArgs(['--url','https://example.com/']).idlePasses).toBe(0);
    expect(parseArgs(['--url','https://example.com/','--idle-passes','2']).idlePasses).toBe(2);
    expect(()=>parseArgs(['--url','https://example.com/','--idle-passes','-1'])).toThrow(/idlePasses/);
  });
});

describe('AgentCore Browser session TTL', () => {
  it('covers the wall-time budget plus 5 minutes, never below 30 min or above 8 h', async () => {
    const {agentcoreSessionSeconds}=await import('../scripts/qa/browser.mjs');
    expect(agentcoreSessionSeconds({maxSeconds:1200})).toBe(1800);
    expect(agentcoreSessionSeconds({maxSeconds:5400})).toBe(5700);
    expect(agentcoreSessionSeconds({maxSeconds:999999})).toBe(28800);
    expect(agentcoreSessionSeconds({})).toBe(1800);
  });
});

describe('--idle-actions (progress counter)', () => {
  const tab=(index,offset,destZone='tableau',destIndex=4)=>({kind:'move',source:{zone:'tableau',index,offset},dest:{zone:destZone,index:destIndex}});
  it('counts progress: foundation moves, waste moves and moves that empty a column with face-down cards', () => {
    const b=board();b.columns[1].hidden=3;b.columns[2].hidden=0;
    expect(isProgress(move,ok,b)).toBe(true);                                   // waste -> foundation
    expect(isProgress({kind:'move',source:{zone:'waste'},dest:{zone:'tableau',index:0}},ok,b)).toBe(true);
    expect(isProgress(tab(1,0),ok,b)).toBe(true);                               // reveals a face-down card
    expect(isProgress(tab(2,0),ok,b)).toBe(false);                              // nothing face-down underneath
    expect(isProgress(tab(1,1),ok,b)).toBe(false);                              // part of a run: a shuffle
    expect(isProgress(tab(1,0,'foundation',0),ok,b)).toBe(true);
    expect(isProgress(move,{effect:'UNKNOWN'},b)).toBe(false);                  // unconfirmed is not progress
    expect(isProgress(draw,ok,b)).toBe(false);
  });
  it('stops after N actions without progress, and progress resets the count', () => {
    const g=new PassGuard(0,3),b=board();
    expect(g.enabled).toBe(true);
    expect(g.record(draw,ok,b)).toBeNull();
    expect(g.record(tab(2,1),ok,b)).toBeNull();
    expect(g.record(move,ok,b)).toBeNull();                                     // progress: reset
    expect(g.record(draw,ok,b)).toBeNull();
    expect(g.record(draw,{effect:'UNKNOWN'},b)).toBeNull();
    expect(g.record(tab(2,1),{effect:'UNKNOWN'},b)).toBe('3 actions without progress (foundation, waste or reveal move)');
    expect(g.json()).toMatchObject({actionLimit:3,actionsSinceProgress:3,limit:0});
  });
  it('is off when both limits are 0', () => {
    const g=new PassGuard(0,0);
    expect(g.enabled).toBe(false);
    for(let i=0;i<500;i++)expect(g.record(draw,ok,board())).toBeNull();
  });
  it('parseArgs: --idle-actions defaults to 0, --suspect-only defaults to off', () => {
    const c=parseArgs(['--url','https://example.com/']);
    expect(c.idleActions).toBe(0);expect(c.suspectOnly).toBeUndefined();
    const d=parseArgs(['--url','https://example.com/','--idle-actions','100','--suspect-only']);
    expect(d.idleActions).toBe(100);expect(d.suspectOnly).toBe(true);
  });
});

describe('Ledger suspect-only mode', () => {
  it('labels every finding suspected, leaves fail coverage alone, and blocks a validated win', () => {
    const plain=new Ledger(),vision=new Ledger({suspectOnly:true});
    expect(plain.finding('R13','incorrect_progress','x',true).status).toBe('confirmed');
    const f=vision.finding('R13','incorrect_progress','Observed 3 items, expected 0',true);
    expect(f.status).toBe('suspected');
    expect(f.message).toMatch(/vision-only evidence/);
    expect(vision.coverage.R13.fail).toBe(0);
    expect(plain.coverage.R13.fail).toBe(1);
    expect(vision.outcome(board({winClaim:true}))).toBe('WIN_CLAIM_UNVERIFIED');
  });
});
