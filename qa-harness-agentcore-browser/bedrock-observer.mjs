// Bedrock vision observer for the agentcore-browser QA harness variant. It reads ONE screenshot into the same
// observation shape as scripts/qa/observer.mjs (then scripts/qa/oracle.mjs normalizeObservation), so the evaluator
// loop, the move oracle and the ledger are shared with the Playwright variant; only the eyes differ.
import {readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DECK} from '../scripts/qa/deck.mjs';
import {normalizeObservation} from '../scripts/qa/oracle.mjs';

export const HARNESS_DIR=dirname(fileURLToPath(import.meta.url));
export const SUPPORTED_FORMATS=[1];
const PLACEHOLDER=/\{\{\s*([a-z_]+)\s*\}\}/g;
export const PROMPT_SLOTS=['deck','width','height'];

export function loadHarness(dir=HARNESS_DIR){
  const manifest=JSON.parse(readFileSync(join(dir,'harness.json'),'utf8'));
  if(manifest.variant!=='agentcore-browser')throw new Error(`harness variant ${manifest.variant}, expected agentcore-browser`);
  if(!SUPPORTED_FORMATS.includes(manifest.format_version))throw new Error(`harness format_version ${manifest.format_version} not supported`);
  const prompt=readFileSync(join(dir,manifest.observer.prompt),'utf8');
  const used=[...new Set([...prompt.matchAll(PLACEHOLDER)].map(m=>m[1]))].sort();
  if(used.join()!==[...PROMPT_SLOTS].sort().join())throw new Error(`observer prompt placeholders ${used}, expected ${PROMPT_SLOTS}`);
  return {manifest,prompt,dir};
}

// Fill {{name}} placeholders and collapse whitespace (prompt files are wrapped for review).
export function fill(template,values){
  return template.replace(PLACEHOLDER,(_,k)=>{if(!(k in values))throw new Error(`unknown placeholder {{${k}}}`);return String(values[k]);}).split(/\s+/).filter(Boolean).join(' ');
}

// Models sometimes wrap JSON in prose or ``` fences; take the outermost object. No repair: bad JSON is an error.
export function extractJson(text){
  const s=String(text??'');const start=s.indexOf('{'),end=s.lastIndexOf('}');
  if(start<0||end<start)throw new Error('vision reply has no JSON object');
  return JSON.parse(s.slice(start,end+1));
}

// Model coordinates are normalized 0..1000 on both axes; convert to CSS pixels of the viewport.
export function scalePoints(raw,profile){
  const scale=value=>{if(!value||typeof value!=='object')return;if(Array.isArray(value.point)&&value.point.length===2)value.point=[value.point[0]*profile.width/1000,value.point[1]*profile.height/1000];for(const [key,child] of Object.entries(value))if(key!=='point')scale(child);};
  scale(raw);raw.coordinateSpace='screenshot-pixels; converted from normalized 0..1000 model coordinates';return raw;
}

export async function bedrockClient(region){
  const {BedrockRuntimeClient}=await import('@aws-sdk/client-bedrock-runtime');
  return new BedrockRuntimeClient({region});
}

// Returns {observe, usage}. `client` needs send(command,{abortSignal}); `Command` builds the Converse request
// (injected so tests run without AWS).
export function makeObserver({harness,client,Command}){
  const o=harness.manifest.observer;
  const usage={calls:0,inputTokens:0,outputTokens:0,failures:0,jsonRetries:0,latencyMs:0,modelId:o.model_id};
  const retries=Number.isInteger(o.json_retries)?o.json_retries:0;
  async function call(image,prompt,config,path){
    const t=Date.now();usage.calls++;let data;
    try{
      data=await client.send(new Command({modelId:config.model||o.model_id,
        messages:[{role:'user',content:[{image:{format:'png',source:{bytes:image}}},{text:prompt}]}],
        inferenceConfig:{maxTokens:o.max_tokens,temperature:o.temperature}}),{abortSignal:AbortSignal.timeout(config.inferenceMs||o.inference_ms)});
    }catch(e){usage.failures++;throw new Error(`Bedrock vision call failed: ${e.name||'Error'}: ${e.message}`);}
    finally{usage.latencyMs+=Date.now()-t;}
    usage.inputTokens+=data.usage?.inputTokens||0;usage.outputTokens+=data.usage?.outputTokens||0;
    const text=(data.output?.message?.content||[]).map(c=>c.text||'').join('');
    await writeFile(path,JSON.stringify({modelId:config.model||o.model_id,stopReason:data.stopReason,usage:data.usage,latencyMs:Date.now()-t,text},null,2));
    return text;
  }
  async function observeImage(image,config,profile,path){
    const prompt=fill(harness.prompt,{deck:JSON.stringify(DECK),width:profile.width,height:profile.height});
    // Unparseable JSON (a dropped bracket) is a transcription slip, not a board reading: re-ask up to
    // observer.json_retries times on the same screenshot; every attempt is counted and kept as evidence.
    let parsed;
    for(let attempt=0;;attempt++){
      const text=await call(image,prompt,config,`${path}.provider${attempt?`-retry${attempt}`:''}.json`);
      try{parsed=extractJson(text);break;}
      catch(e){if(attempt>=retries)throw new Error(`vision reply not valid JSON after ${attempt+1} attempt(s): ${e.message}`);usage.jsonRetries++;}
    }
    const raw=scalePoints(parsed,profile);
    await writeFile(`${path}.observation.json`,JSON.stringify(raw,null,2));
    return normalizeObservation(raw,profile);
  }
  async function observe(page,config,profile,path){
    const image=await page.screenshot({path});
    return observeImage(image,config,profile,path);
  }
  return {observe,observeImage,usage};
}
