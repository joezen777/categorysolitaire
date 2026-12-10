// agentcore-browser QA harness variant: consistency + observer behaviour with a fake Bedrock client (no AWS, no browser).
import {describe,it,expect} from 'vitest';
import {existsSync,mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadHarness,fill,extractJson,repairPoints,scalePoints,makeObserver,PROMPT_SLOTS,HARNESS_DIR} from '../qa-harness-agentcore-browser/bedrock-observer.mjs';
import {buildConfig} from '../qa-harness-agentcore-browser/run.mjs';

const harness=loadHarness();
const profile={width:393,height:852,mobile:true,input:'tap'};

describe('qa-harness-agentcore-browser manifest', () => {
  it('declares variant, format, semver version and a Bedrock observer', () => {
    const m=harness.manifest;
    expect(m.variant).toBe('agentcore-browser');
    expect(m.format_version).toBe(1);
    expect(m.harness_version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(m.observer.provider).toBe('bedrock');
    expect(m.observer.model_id).toMatch(/\S/);
    expect(m.browser.backend).toBe('agentcore');
  });
  it('references files that exist and pins the Bedrock SDK exactly', () => {
    expect(existsSync(join(HARNESS_DIR,harness.manifest.observer.prompt))).toBe(true);
    expect(existsSync(join(HARNESS_DIR,'..',harness.manifest.runtime_dependencies.python))).toBe(true);
    for(const v of Object.values(harness.manifest.runtime_dependencies.node))expect(v).toMatch(/^\d+\.\d+\.\d+$/);
  });
  it('defaults build a valid qa-evaluate config for the AgentCore backend', () => {
    const c=buildConfig(['--url','https://example.com/','--output',join(tmpdir(),'x')],harness,{});
    expect(c).toMatchObject({backend:'agentcore',observer:'vision',device:'iphone-15-pro',input:'tap',games:1,
      maxSteps:300,maxSeconds:5400,region:'us-east-1',browserId:'aws.browser.v1',model:'us.meta.llama4-maverick-17b-instruct-v1:0',idlePasses:2,idleActions:100,suspectOnly:true});
    expect(c.awsProfile).toBeUndefined();
    expect(buildConfig(['--url','https://example.com/','--games','2','--model','m'],harness,{AWS_PROFILE:'p'})).toMatchObject({games:2,model:'m',awsProfile:'p'});
    expect(()=>buildConfig(['--url','https://example.com/','--bogus','1'],harness,{})).toThrow(/Unknown/);
    expect(()=>buildConfig(['--output','x'],harness,{})).toThrow();
  });
});

describe('observer prompt', () => {
  it('uses exactly the deck/width/height placeholders and fills them', () => {
    const text=fill(harness.prompt,{deck:'{"King":["Orb"]}',width:393,height:852});
    expect(text).toContain('Known deck: {"King":["Orb"]}.');
    expect(text).toContain('The image is 393x852 pixels.');
    expect(text).not.toMatch(/\{\{|\n|  /);
    expect(PROMPT_SLOTS.sort()).toEqual(['deck','height','width']);
    expect(()=>fill('{{nope}}',{})).toThrow(/unknown placeholder/);
  });
  it('matches the Playwright observer prompt word for word apart from the placeholders', () => {
    const src=readFileSync(join(HARNESS_DIR,'..','scripts/qa/observer.mjs'),'utf8');
    const original=src.match(/const prompt=`([^`]*)`/)[1].replace('${JSON.stringify(DECK)}','D').replace('${profile.width}','W').replace('${profile.height}','H');
    expect(fill(harness.prompt,{deck:'D',width:'W',height:'H'})).toBe(original.split(/\s+/).join(' '));
  });
});

describe('Bedrock observer', () => {
  it('extracts fenced JSON and refuses replies without an object', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({a:1});
    expect(()=>extractJson('no json')).toThrow(/no JSON/);
  });
  it('scales 0..1000 points to CSS pixels recursively', () => {
    const r=scalePoints({stock:{point:[500,1000]},columns:[{point:[0,0],cards:[{point:[1000,500]}]}]},profile);
    expect(r.stock.point).toEqual([196.5,852]);
    expect(r.columns[0].cards[0].point).toEqual([393,426]);
  });
  it('sends one Converse request with the screenshot and prompt, records usage and returns a normalized observation', async () => {
    const sent=[];
    class Command{constructor(input){this.input=input;}}
    const reply={boardVisible:true,winClaim:false,score:0,stock:{point:[100,100],empty:false,count:56},waste:{top:null,empty:true},
      columns:Array.from({length:5},(_,i)=>({point:[100+i*200,600],empty:false,hidden:i+3,cards:[{label:'Orb',point:[100+i*200,650],confidence:1}]})),
      foundations:Array.from({length:5},(_,i)=>({point:[100+i*200,300],empty:true,category:null,count:null,total:null,top:null})),controls:[],warnings:[]};
    const client={send:async(cmd,opts)=>{sent.push({cmd,opts});return {stopReason:'end_turn',usage:{inputTokens:1500,outputTokens:400},output:{message:{content:[{text:'```json\n'+JSON.stringify(reply)+'\n```'}]}}};}};
    const obs=makeObserver({harness,client,Command});
    const dir=mkdtempSync(join(tmpdir(),'agentcore-obs-'));
    const o=await obs.observeImage(Buffer.from('png'),{model:'',inferenceMs:1000},profile,join(dir,'0000.png'));
    const input=sent[0].cmd.input;
    expect(input.modelId).toBe('us.meta.llama4-maverick-17b-instruct-v1:0');
    expect(input.messages[0].content[1].text).toMatch(/plain integer from 0 to 1000; never write an expression/);
    expect(input.messages[0].content[1].text).toMatch(/set hidden to null instead of guessing/);
    expect(input.messages[0].content[0].image.format).toBe('png');
    expect(input.messages[0].content[1].text).toContain('393x852');
    expect(input.inferenceConfig).toEqual({maxTokens:4500,temperature:0});
    expect(sent[0].opts.abortSignal).toBeDefined();
    expect(o.boardVisible).toBe(true);
    expect(o.stock.point).toEqual([39.3,85.2]);
    expect(obs.usage).toMatchObject({calls:1,inputTokens:1500,outputTokens:400,failures:0});
    expect(JSON.parse(readFileSync(join(dir,'0000.png.provider.json'),'utf8')).usage.inputTokens).toBe(1500);
  });
  it('repairs only a dropped point bracket (the systematic Qwen3-VL slip), nothing else', () => {
    const bad='{"foundations":[{"point": [480, 280,\n      "empty": true}]}';
    const r=repairPoints(bad);
    expect(r.repairs).toBe(1);
    expect(extractJson(r.text).foundations[0]).toEqual({point:[480,280],empty:true});
    expect(repairPoints('{"point": [1, 2, 3]}').repairs).toBe(0);
    expect(repairPoints('{"values": [1, 2,\n "x": 1}').repairs).toBe(0);
    expect(repairPoints('{"point": [1, 2], "x": 1}').repairs).toBe(0);
  });
  it('uses the repair without a re-ask and counts it', async () => {
    class Command{constructor(input){this.input=input;}}
    const text='{"boardVisible":false,"winClaim":false,"columns":[],"foundations":[{"point": [480, 280,\n "empty": true,"category":null,"count":null,"total":null,"top":null}],"stock":{},"waste":{},"controls":[],"warnings":[]}';
    const obs=makeObserver({harness,client:{send:async()=>({output:{message:{content:[{text}]}}})},Command});
    const o=await obs.observeImage(Buffer.from('x'),{},profile,join(mkdtempSync(join(tmpdir(),'agentcore-rep-')),'0001.png'));
    expect(o.boardVisible).toBe(false);
    expect(obs.usage).toMatchObject({calls:1,jsonRepairs:1,jsonRetries:0});
  });
  it('re-asks with a corrective follow-up turn on other bad JSON, and fails after json_retries', async () => {
    class Command{constructor(input){this.input=input;}}
    const replies=['{"boardVisible": [1, 2,}','{"boardVisible":false,"winClaim":false,"columns":[],"foundations":[],"stock":{},"waste":{},"controls":[],"warnings":[]}'];
    const sent=[];let n=0;const client={send:async cmd=>{sent.push(cmd.input.messages.map(m=>m.role));return {usage:{inputTokens:10,outputTokens:5},output:{message:{content:[{text:replies[n++]}]}}};}};
    const dir=mkdtempSync(join(tmpdir(),'agentcore-retry-'));
    const obs=makeObserver({harness,client,Command});
    const o=await obs.observeImage(Buffer.from('x'),{},profile,join(dir,'0001.png'));
    expect(o.boardVisible).toBe(false);
    expect(sent).toEqual([['user'],['user','assistant','user']]);
    expect(obs.usage).toMatchObject({calls:2,jsonRetries:1,inputTokens:20});
    expect(existsSync(join(dir,'0001.png.provider-retry1.json'))).toBe(true);
    const bad=makeObserver({harness,client:{send:async()=>({output:{message:{content:[{text:'{"a":[1,}'}]}}})},Command});
    await expect(bad.observeImage(Buffer.from('x'),{},profile,join(dir,'0002.png'))).rejects.toThrow(/not valid JSON after 2 attempt/);
  });
  it('counts a failed call and reports it as an observation error', async () => {
    class Command{constructor(input){this.input=input;}}
    const obs=makeObserver({harness,client:{send:async()=>{const e=new Error('denied');e.name='AccessDeniedException';throw e;}},Command});
    await expect(obs.observeImage(Buffer.from('x'),{},profile,join(tmpdir(),'never.png'))).rejects.toThrow(/AccessDeniedException: denied/);
    expect(obs.usage.failures).toBe(1);
  });
});
