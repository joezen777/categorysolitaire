#!/usr/bin/env node
// Entry point of the agentcore-browser QA harness variant:
//   node qa-harness-agentcore-browser/run.mjs --url https://<card>-solitaire.cardbrdbx.com/ --output DIR
//        [--games N] [--device iphone-15-pro] [--input tap|drag] [--max-steps N] [--max-seconds N] [--model ID]
// Same loop/oracle/ledger as scripts/qa-evaluate.mjs; browser = AgentCore Browser (scripts/qa/agentcore_bridge.py),
// observer = Bedrock vision (bedrock-observer.mjs). AWS credentials: the default chain (the AgentCore Runtime
// execution role when hosted by kirazygamecreator scripts/agentcore-qa/; AWS_PROFILE when run by hand).
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parseArgs,run} from '../scripts/qa-evaluate.mjs';
import {HARNESS_DIR,loadHarness,makeObserver,bedrockClient} from './bedrock-observer.mjs';

export function buildConfig(argv,harness,env=process.env){
  const m=harness.manifest,d=m.defaults,opts={};
  for(let i=0;i<argv.length;i+=2){
    const k=argv[i]?.replace(/^--/,''),v=argv[i+1];
    if(!['url','output','games','device','input','max-steps','max-seconds','model'].includes(k)||v===undefined)throw new Error(`Unknown/missing option ${argv[i]}`);
    opts[k]=v;
  }
  const config=parseArgs(['--url',opts.url??'','--output',opts.output??`qa-results/agentcore-${new Date().toISOString().replace(/[:.]/g,'-')}`,
    '--backend','agentcore','--observer','vision','--model',opts.model||m.observer.model_id,
    '--region',m.browser.region,'--browser-id',m.browser.browser_id,'--games',String(opts.games??d.games),
    '--max-steps',String(opts['max-steps']??d.max_steps),'--max-seconds',String(opts['max-seconds']??d.max_seconds),
    '--inference-ms',String(m.observer.inference_ms),'--settle-ms',String(d.settle_ms),
    '--device',opts.device||d.device,'--input',opts.input||d.input,'--idle-passes',String(d.idle_passes??0),'--idle-actions',String(d.idle_actions??0),...(d.suspect_only?['--suspect-only']:[])]);
  config.awsProfile=env.AWS_PROFILE||undefined; // undefined: the bridge inherits the default credential chain
  config.python=env.QA_PYTHON||'python3';
  config.observerLabel=`bedrock ${config.model}, harness agentcore-browser ${m.harness_version}`;
  return config;
}

export function harnessInfo(harness){
  let commit=null;
  try{commit=execFileSync('git',['-C',harness.dir,'rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{}
  return {variant:harness.manifest.variant,format_version:harness.manifest.format_version,harness_version:harness.manifest.harness_version,commit};
}

export async function main(argv=process.argv.slice(2)){
  const harness=loadHarness(HARNESS_DIR);
  const config=buildConfig(argv,harness);
  const {ConverseCommand}=await import('@aws-sdk/client-bedrock-runtime');
  const observer=makeObserver({harness,client:await bedrockClient(config.region),Command:ConverseCommand});
  const started=new Date().toISOString();
  const result=await run(config,{observe:observer.observe,name:`bedrock:${config.model}`});
  const summary={harness:harnessInfo(harness),model:config.model,started,ended:new Date().toISOString(),url:config.url,
    counts:result.counts,metrics:result.metrics,vision_usage:observer.usage};
  await writeFile(join(config.output,'harness-run.json'),JSON.stringify(summary,null,2));
  console.log(`agentcore-browser harness ${summary.harness.harness_version}@${(summary.harness.commit||'?').slice(0,7)}: ${JSON.stringify(result.counts)}; vision calls ${observer.usage.calls}, tokens in ${observer.usage.inputTokens} out ${observer.usage.outputTokens}`);
  return summary;
}

if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exitCode=1;});
