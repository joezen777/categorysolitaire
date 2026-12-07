// Named device profiles for qa-evaluate --device. Chromium device emulation (not real WebKit).
// Default harness behaviour (the ten balanced slots in qa-evaluate.mjs) does not use this file.
export const DEVICES={
  'iphone-15-pro':{name:'iphone-15-pro',width:393,height:852,deviceScaleFactor:3,mobile:true,input:'tap',
    userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'},
};
export function deviceProfile(name,input){
  const d=DEVICES[name];if(!d)throw new Error(`Unknown --device ${name}; known: ${Object.keys(DEVICES).join(', ')}`);
  if(input&&!['tap','drag'].includes(input))throw new Error('--input must be tap or drag');
  return {...d,input:input||d.input};
}
