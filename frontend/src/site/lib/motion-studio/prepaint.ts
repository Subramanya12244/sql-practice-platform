/**
 * The inline script that sets the motion attributes on <html> before first paint, so a returning visitor never sees a flash of
 * the wrong profile. `site.html` pastes `MOTION_PREPAINT_SNIPPET` verbatim inside its bootstrap script; the build hashes
 * the final script for the CSP. A unit test runs this exact string against `computeMotionConfig` + `motionRootAttributes` for a
 * table of stored values, so the two cannot drift. ES5 on purpose (no arrow functions, no template strings): it runs before any
 * bundle and must never throw (everything is inside one try/catch; a failure just leaves the attributes unset = CSS defaults).
 *
 * The profile table and the validation rules below mirror `PROFILE_EFFECTS` and `parseMotionPrefs`. Keep them in step: the test
 * fails if they differ. Effects from index 5 on (`OPTIONAL_EFFECT_KEYS`) may be absent from older stored JSON and then read as off.
 */
export const MOTION_PREPAINT_SNIPPET = [
  '(function(){try{',
  'var w=window,d=document.documentElement,n=navigator;',
  'function g(k){try{return w.localStorage.getItem(k)}catch(e){return null}}',
  'function q(m){try{return!!w.matchMedia(m).matches}catch(e){return false}}',
  'var C=["scrollReveal","hover","pageTransitions","scrollStory","countUp","ambient"],',
  'K=["scroll-reveal","hover","page-transitions","scroll-story","count-up","ambient"],',
  'E={minimal:[0,1,1,0,0,0],balanced:[1,1,1,1,1,0],expressive:[1,1,1,1,1,1],reduced:[0,0,0,0,0,0]},',
  'S={slow:1.6,normal:1,fast:.65},p,s,f=null,i,v,o=null;',
  'try{o=JSON.parse(g("sqlp.motionStudio.v1"))}catch(e){}',
  'if(o&&o.version===1&&E.hasOwnProperty(o.profile)&&S.hasOwnProperty(o.speed)&&o.effects&&typeof o.effects==="object"){',
  'f=[];for(i=0;i<6;i++){v=o.effects[C[i]];if(v===undefined&&i>4)v=false;if(typeof v!=="boolean"){f=null;break}f.push(v?1:0)}',
  'if(f){p=o.profile;s=o.speed}}',
  'if(!f){p=g("sqlp.visual.reduceMotion")==="reduce"?"reduced":"balanced";s="normal";f=E[p]}',
  'var low=!!(n.connection&&n.connection.saveData===true)||(n.deviceMemory>0&&n.deviceMemory<=2)||(n.hardwareConcurrency>0&&n.hardwareConcurrency<=2),',
  'red=q("(prefers-reduced-motion: reduce)")||p==="reduced"||low,fine=!q("(hover: none) and (pointer: coarse)");',
  'd.setAttribute("data-df-profile",p);d.setAttribute("data-df-speed",s);d.setAttribute("data-df-motion",red?"reduce":"full");',
  'for(i=0;i<6;i++)d.setAttribute("data-df-fx-"+K[i],(!red&&f[i]&&(fine||i!==1))?"on":"off");',
  'd.style.setProperty("--motion-scale",String(S[s]));',
  '}catch(e){}})();',
].join("");
