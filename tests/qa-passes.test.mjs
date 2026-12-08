// Counted deck-pass stop (scripts/qa/passes.mjs), opt-in via qa-evaluate --idle-passes N.
import {describe,it,expect} from 'vitest';
import {PassGuard} from '../scripts/qa/passes.mjs';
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
    expect(g.json()).toEqual({limit:2,idlePasses:2,recycles:2});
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
