// Recorded clips (edge-tts, same engine as the site). No browser voice: it falls back to English.
let cur=null,curBtn=null,timer=0;
function toast(m){const t=document.getElementById('toast');t.textContent=m;t.classList.add('show');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('show'),2500)}
function stop(){clearTimeout(timer);if(cur){cur.pause();cur.removeAttribute('src');cur.load();cur=null}if(curBtn){curBtn.classList.remove('on');curBtn=null}}
// Clips live in eun0130/TCF-cK, K = ceil(day/40) to Day 300, then 20 days each (shard() in build/publish_comic.py); local preview uses comic_audio/.
function clipUrl(id){if(!/github\.io$/.test(location.hostname))return 'comic_audio/'+id+'.mp3';
 const d=+((id.match(/^d(\d+)/)||[0,1])[1]);return 'https://eun0130.github.io/TCF-c'+(d<=300?Math.ceil(d/40):8+Math.ceil((d-300)/20))+'/'+id+'.mp3'}
function play(id,btn,then){   // then(): called only when the clip ends by itself
 if(id.includes(' ')){const m=id.match(/^(.*)-(\w+)$/),L=m[1].split(' ');   // several speakers: one clip per line, in order
  const go=i=>{if(i<L.length)play(L[i]+'-'+m[2],i?null:btn,()=>go(i+1));else then&&then()};return go(0)}
 if(take)endTake();
 if(btn&&btn===curBtn){stop();return}
 stop();const sl=/-slow$/.test(id),a=new Audio(clipUrl(sl?id.replace(/-slow$/,'-fr'):id));cur=a;   // slow = same clip at 0.7x
 if(sl){a.preservesPitch=true;a.defaultPlaybackRate=a.playbackRate=.7}
 if(btn){curBtn=btn;btn.classList.add('on')}
 const end=()=>{if(cur===a){stop();then&&then()}};
 const fail=()=>{if(cur!==a)return;console.warn('audio',id,a.error);stop();toast('소리 파일을 못 열었어요')};
 a.onended=end;a.onerror=fail;a.onabort=end;
 a.onloadedmetadata=()=>{if(cur!==a||!isFinite(a.duration))return;clearTimeout(timer);
  timer=setTimeout(()=>{if(cur!==a)return;if(a.currentTime===0)fail();else end()},(a.duration/a.playbackRate+3)*1000)};
 timer=setTimeout(()=>{if(cur===a&&a.currentTime===0)fail()},8000);
 a.play().catch(e=>{if(e&&e.name==='AbortError')return;fail()});}
document.querySelectorAll('[data-clip] .sp').forEach(b=>{b.onclick=e=>{e.stopPropagation();
 play(b.closest('[data-clip]').dataset.clip+'-'+b.dataset.l,b)};b.onkeydown=e=>e.stopPropagation()});

// ---- Speak & grade --------------------------------------------------------
// Recognizer: browser Web Speech API (Chrome/Android = Google, Safari/iOS = Apple, Edge = Microsoft).
// Chosen by noise benchmark 2026-12-24: beat on-device Whisper tiny/base, equal to Whisper small
// without a 250 MB download. Rule (0 false passes in the benchmark):
//  - words: lower case, accents folded, apostrophes removed (c'est -> cest), interjections dropped
//  - semi-global alignment: words heard before/after the sentence cost nothing
//  - names (data-opt) are optional; the key word (data-key) must match at its own place (true homophones only)
//  - the key word is judged on the TOP transcript only (alternatives often hold the other gender);
//    other alternatives may only improve the remaining words
//  - >= 75% words => pass, key ok + >= 50% => almost, else retry
// Timing (fast but no cut-offs): stop 350 ms after a complete match; 1.2 s after enough words;
// 4 s while the sentence is still incomplete (learners pause); 6 s to start speaking; then 3 s + 0.7 s/word.
const INTERJ=new Set(['oh','ah','eh','euh','hein','ben','bah']);
const fold=w=>w.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const HOMO={cout:'cou',coup:'cou',cou:'cou',grand:'grand',grands:'grand',grande:'grande',grandes:'grande',petite:'petite',petites:'petite'};
// recognisers write numbers as digits, glued to letters ("deux L" -> "2l", "25", "06"): split and spell in French
const NUM='zero un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf'.split(' ');
const TENS=[,,'vingt','trente','quarante','cinquante','soixante'];
function frNum(n){if(n<20)return NUM[n];
 if(n<70){const t=TENS[Math.floor(n/10)],u=n%10;return u==0?t:u==1?t+' et un':t+'-'+NUM[u]}
 if(n<80)return n==71?'soixante et onze':'soixante-'+NUM[n-60];
 if(n<100)return n==80?'quatre-vingts':'quatre-vingt-'+NUM[n-80];
 if(n<1000){const h=Math.floor(n/100),r=n%100;return (h>1?NUM[h]+' cent'+(r?'':'s'):'cent')+(r?' '+frNum(r):'')}
 return String(n)}
const spell=w=>!/^\d+$/.test(w)?w:w.length>1&&w[0]=='0'?'zero '+spell(w.slice(1)):frNum(+w);  // "06" -> zero six
// silent spelling the ear cannot hear (recognisers guess it): plural -s/-x on words > 3 letters (les/des stay),
// -é/-ée/-er/-ez endings (fermé = fermer, fatiguée = fatigué), hyphens (week-end = weekend). grand/grande stay apart.
const snd=w=>w.replace(/-/g,'').replace(/^(cher|fier|amer|hiver|mer|fer|ver|hier|enfer)s?$/,'$1e').replace(/(oi|ou|ui)es?$/,'$1').replace(/^(.{3,})[sx]$/,'$1').replace(/^(.*[^aeiouéè])([iu])e$/,'$1$2').replace(/([aiouâîôûù])re$/,'$1r').replace(/(ée|é|er|ez)$/,'_e');
const clock=(h,m)=>{h=+h;m=+m;if(!m)return ' '+h+' heures ';if(m>=35&&m%5==0)return ' '+((h+1)%24)+' heures moins '+(60-m)+' ';return ' '+h+' heures '+m+' '};
const said=t=>(' '+t+' ').replace(/ et quart /g,' quinze ').replace(/ et demie? /g,' trente ').replace(/ moins le quart /g,' moins quinze ')
 .replace(/ midi /g,' douze heures ').replace(/ minuit /g,' zero heures ').replace(/ (heures?) ((?:douze|zero) heures) /g,' $2 ');
function raw(t){return t.toLowerCase().replace(/[’']/g,'').replace(/@/g,' arobase ').replace(/(\p{L})\.(\p{L})/gu,'$1 point $2')
 .replace(/€/g,' euros ').replace(/\$/g,' dollars ').replace(/\b1(er|re)\b/g,' premier ').replace(/(\d{1,2})\s*h\s*(\d{2})\b/g,(x,h,m)=>clock(h,m)).replace(/(\d+)\s*h(?=\d|\b)/g,'$1 heures ')
 .replace(/(\d+)/g,' $1 ').replace(/[^\p{L}\p{N}\s-]/gu,' ')
 .split(/\s+/).map(spell).join(' ').replace(/.*/s,said).split(/\s+/)}
// hyphen compounds (envoie-le-moi, viens-tu): recognisers split them ("envoyer le moi"); each part sounds alone
const parts=w=>fold(w.split('-').map(snd).join(''));
// join: Map parts(compound) -> compound, from the reference; 2-3 heard words that sound like one compound become it
function words(t,join){let r=raw(t);
 if(join&&join.size){const o=[];for(let i=0;i<r.length;){let L=3;
   for(;L>1;L--)if(i+L<=r.length&&join.has(parts(r.slice(i,i+L).join('-'))))break;
   o.push(L>1?join.get(parts(r.slice(i,i+L).join('-'))):r[i]);i+=L}r=o}
 return r.map(w=>fold(snd(w))).filter(w=>w&&!INTERJ.has(w))}
// also long single words heard as two (quoique = quoi que, engage = en gage)
const joins=t=>new Map(raw(t).filter(w=>/\p{L}-\p{L}/u.test(w)||/^\p{L}{6,}$/u.test(w)).map(w=>[parts(w),w]));
const same=(a,b)=>a===b||(HOMO[a]&&HOMO[a]===HOMO[b]);
function align(r,h,opt){const n=r.length,m=h.length,del=i=>opt[i]?0:1;
 const d=[...Array(n+1)].map(()=>Array(m+1).fill(0));for(let i=1;i<=n;i++)d[i][0]=d[i-1][0]+del(i-1);
 for(let i=1;i<=n;i++)for(let j=1;j<=m;j++)
  d[i][j]=Math.min(d[i-1][j]+del(i-1),d[i][j-1]+1,d[i-1][j-1]+(same(r[i-1],h[j-1])?0:del(i-1)));
 let jb=0;for(let j=1;j<=m;j++)if(d[n][j]<d[n][jb])jb=j;
 const hit=new Array(n).fill(false);let i=n,j=jb;
 while(i>0){const c=same(r[i-1],h[j-1])?0:del(i-1);
  if(j>0&&d[i][j]===d[i-1][j-1]+c){hit[i-1]=c===0&&(same(r[i-1],h[j-1])||opt[i-1]);i--;j--}
  else if(d[i][j]===d[i-1][j]+del(i-1)){hit[i-1]=!!opt[i-1];i--}else j--}
 const need=opt.filter(x=>!x).length;
 return {acc:Math.max(0,1-d[n][jb]/Math.max(1,need)),hit}}
// data-near: recogniser confusions of the key word found by the card test (épeler -> appeler); counted as the key
function grade(box,hyp){const r=words(box.dataset.ref),kw=words(box.dataset.key)[0],near=new Set(words(box.dataset.near||'')),
 h=words(hyp,joins(box.dataset.ref)).map(w=>near.has(w)?kw:w),names=new Set(words(box.dataset.opt||''));
 const opt=r.map(w=>names.has(w)),{acc,hit}=align(r,h,opt);
 const k=r.indexOf(words(box.dataset.key)[0]),keyok=k>=0?hit[k]:acc>=.75;   // key folded into a canonical form (et quart -> quinze): judge on the whole
 const lv=!keyok?'no':acc>=.75?'ok':acc>=.5?'al':'no';return {lv,acc,hit,keyok}}
function best(box,alts){const rank={ok:2,al:1,no:0},top=grade(box,alts[0]);let b=top;
 for(const a of alts.slice(1)){const g=grade(box,a);if(g.keyok!==top.keyok)continue;   // never let an alternative flip the key word
  if(rank[g.lv]>rank[b.lv]||(g.lv===b.lv&&g.acc>b.acc))b=g}return b}
function resOf(box){return box.querySelector('.res')||box.nextElementSibling}
const esc=t=>t.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function markRef(box,hit,showMiss){let k=0;return box.dataset.ref.split(/\s+/).map(tok=>{const n=words(tok).length;if(!n)return esc(tok);
 const ok=hit.slice(k,k+n).every(Boolean);k+=n;return '<span class="w'+(ok?' hit':showMiss?' miss':'')+'">'+esc(tok)+'</span>'}).join(' ')}
function show(box,g,top){const res=resOf(box);
 if(!g){res.innerHTML='<span class="v ng">❌ 못 알아들었어요</span> 마이크 가까이에서 또박또박 말해 보세요.';return}
 const V={ok:['ok','✅ 정답!'],al:['al','🟡 거의 맞았어요'],no:['ng','❌ 다시 해 볼까요?']}[g.lv];
 const tip=g.lv==='ok'?'':!g.keyok?' 핵심 단어 <b>'+esc(box.dataset.key)+'</b> 가 다르게 들렸어요.':' 빨간 단어를 다시 연습해요.';
 res.innerHTML='<span class="v '+V[0]+'">'+V[1]+'</span>'+tip+'<br>'+markRef(box,g.hit,true)+'<span class="heard">이렇게 들렸어요: “'+esc(top||'')+'”</span>'}
function liveView(box,g,top){resOf(box).innerHTML='<span class="v al">🎧 듣는 중</span><br>'+markRef(box,g.hit,false)+'<span class="heard">“'+esc(top)+'”</span>'}

const SRC=window.SpeechRecognition||window.webkitSpeechRecognition;
const lastRec=new Map();            // box -> object URL of the LAST take only
let take=null,tapSeq=0;             // one live take; tapSeq makes only the latest tap count
const MODE_KEY='tcf-mic-mode',SOLO_DAYS=7;   // solo = record+recognise clash on this device: recognise only, for a week
const SRM_KEY='tcf-sr-src';        // 'own' = recogniser opens its own mic (some PCs return empty text from a shared track)
const srOwn=()=>localStorage.getItem(SRM_KEY)==='own';
function switchMode(){if(!srOwn())localStorage.setItem(SRM_KEY,'own');else localStorage.setItem(MODE_KEY,String(Date.now()))}
const soloNow=()=>{const v=+localStorage.getItem(MODE_KEY)||0;return Date.now()-v<SOLO_DAYS*864e5};
function clearLast(box){const u=lastRec.get(box);if(u){if(cur&&cur.src===u)stop();URL.revokeObjectURL(u);lastRec.delete(box)}
 const me=box.querySelector('.me');if(me)me.hidden=true}
function endTake(user){const T=take;if(!T)return Promise.resolve();if(user)T.userStop=true;if(T.ending)return T.closed;T.ending=true;
 clearTimeout(T.cap);clearTimeout(T.idle);
 try{T.rec&&T.rec.stop()}catch(e){} try{T.mr&&T.mr.state!=='inactive'&&T.mr.stop()}catch(e){}
 setTimeout(()=>{T.grade();T.done('timeout')},2500);return T.closed}
function cancelTake(box){if(take&&take.box===box){take.cancel=true;endTake()}clearLast(box);resOf(box).innerHTML=''}
async function speak(btn){
 const my=++tapSeq,box=btn.closest('[data-clip]');
 if(take){const was=take.btn;await endTake(true);if(my!==tapSeq||was===btn)return}
 if(my!==tapSeq)return;
 stop();
 if(!window.isSecureContext&&location.protocol!=='file:'){toast('https 주소에서 열어야 마이크를 쓸 수 있어요');return}
 if(!SRC&&!window.MediaRecorder){toast('이 브라우저는 녹음·채점을 못 해요 (크롬·사파리 권장)');return}
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){toast('이 브라우저는 마이크를 못 써요');return}
 const solo=SRC&&soloNow(),useRec=!solo&&!!window.MediaRecorder;
 const T={btn,box,segs:[],text:'',parts:(useRec?1:0)+(SRC?1:0)};take=T;clearLast(box);
 T.closed=new Promise(res=>{let left=T.parts;T.done=why=>{if(T.fin)return;if(why!=='timeout'&&--left>0)return;T.fin=true;
  clearInterval(T.meter);try{T.ac&&T.ac.close()}catch(e){}if(T.stream)T.stream.getTracks().forEach(t=>t.stop());btn.classList.remove('rec');btn.textContent='🎙 말하기';
  if(take===T)take=null;res()}});
 T.grade=()=>{if(T.graded||!SRC)return;T.graded=true;if(T.cancel)return;const sg=T.segs;
  const alts=[];if(sg.length)for(let k=0;k<5;k++)alts.push(sg.map(a=>a[Math.min(k,a.length-1)]).join(' ').trim());
  const voiced=T.peak>.04,none=!alts.some(a=>words(a).length);
  if(none&&voiced&&!T.err){switchMode();resOf(box).innerHTML='<span class="v ng">❌ 목소리는 들렸는데 글자로 못 바꿨어요</span> 이 기기에 맞게 듣는 방식을 바꿨어요. 한 번 더 말해 주세요.';return}
  if(alts.some(a=>words(a).length)){const ok=alts.filter(a=>words(a).length);show(box,best(box,ok),ok[0])}
  else if(sg.length)show(box,null)
  else if(T.userStop&&!T.err)resOf(box).innerHTML='';
  else if(T.err==='no-speech'||!T.err)resOf(box).innerHTML='<span class="v ng">❌ 소리가 안 들렸어요</span> 조금 더 크게 말해 보세요.';
  else if(T.err!=='aborted')resOf(box).innerHTML='<span class="v ng">❌ 채점을 못 했어요</span>';
  else resOf(box).innerHTML=''};
 btn.classList.add('rec');btn.textContent='⏳ 준비';resOf(box).innerHTML='<span class="heard">마이크 준비 중…</span>';
 if(useRec){
  try{T.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})}
  catch(e){T.done('timeout');toast(e&&e.name==='NotAllowedError'?'마이크 권한을 허용해 주세요':'마이크를 열 수 없어요');resOf(box).innerHTML='';return}
  if(take!==T||T.ending){T.done('timeout');return}
  try{const mr=new MediaRecorder(T.stream),chunks=[];T.mr=mr;mr.ondataavailable=e=>e.data.size&&chunks.push(e.data);
   mr.onstop=()=>{const long=performance.now()-T.recT0>=500;
    if(chunks.length&&long&&!T.cancel){const url=URL.createObjectURL(new Blob(chunks,{type:mr.mimeType||'audio/webm'}));
     lastRec.set(box,url);box.querySelector('.me').hidden=false}T.done('rec')};
   T.recT0=performance.now();mr.start()}
  catch(e){T.done('rec')}
  try{const ac=new AudioContext(),an=ac.createAnalyser(),buf=new Float32Array(an.fftSize);T.ac=ac;T.peak=0;
   ac.createMediaStreamSource(T.stream).connect(an);
   T.meter=setInterval(()=>{an.getFloatTimeDomainData(buf);let q=0;for(const v of buf)q+=v*v;T.peak=Math.max(T.peak,Math.sqrt(q/buf.length))},100)}catch(e){}
 }
 btn.textContent='⏹ 듣는 중';
 resOf(box).innerHTML='<span class="heard">'+(!SRC?'이 브라우저는 채점을 못 해요 (크롬·사파리 권장). 녹음만 돼요 — ⏹ 누르면 끝.'
  :solo?'말해 보세요 (이 기기는 녹음 없이 채점만 해요)…':'말해 보세요…')+'</span>';
 if(SRC){const rec=new SRC();T.rec=rec;rec.lang='fr-CA';rec.maxAlternatives=5;rec.interimResults=true;rec.continuous=true;
  const need=words(box.dataset.ref).length;
  rec.onresult=e=>{const res=[...e.results];T.segs=res.map(r=>[...r].map(a=>a.transcript));   // finals + latest interim (iOS may never finalise)
   const nf=res.filter(r=>r.isFinal).length,t=T.segs.map(a=>a[0]).join(' ').trim(),key=words(t).join(' ');if(!key)return;
   if(key===T.text&&nf===T.nf)return;T.text=key;T.nf=nf;
   if(!T.spoke){T.spoke=true;clearTimeout(T.cap);T.cap=setTimeout(endTake,Math.min(9000,3000+700*need))}
   const g=grade(box,t);liveView(box,g,t);
   const complete=g.lv==='ok'&&g.hit.every(Boolean),enough=words(t).length>=need;
   clearTimeout(T.idle);T.idle=setTimeout(endTake,complete?350:enough?1200:4000)};
  rec.onerror=e=>{T.err=e.error;
   if(e.error==='audio-capture'&&!solo&&useRec){localStorage.setItem(MODE_KEY,String(Date.now()));toast('이 기기는 녹음과 채점을 함께 못 해요 — 다시 누르면 채점만 해요')}
   else if(e.error==='not-allowed'||e.error==='service-not-allowed')toast('음성 인식이 꺼져 있어요 (아이폰: 설정 › Siri·받아쓰기 켜기)');
   else if(e.error==='network')toast('채점에는 인터넷 연결이 필요해요')};
  rec.onend=()=>{clearTimeout(T.idle);T.grade();endTake();T.done('sr')};
  try{const tr=!srOwn()&&T.stream&&T.stream.getAudioTracks()[0];if(tr){try{rec.start(tr)}catch(e){rec.start()}}else rec.start()}
  catch(e){toast('음성 인식을 시작 못 했어요');T.grade();T.done('sr')}}
 T.cap=setTimeout(endTake,SRC?6000:9000)}   // 6 s to start speaking; replaced by the length-based cap at first words
document.querySelectorAll('.mic').forEach(b=>{b.onclick=e=>{e.stopPropagation();speak(b)};b.onkeydown=e=>e.stopPropagation()});
document.querySelectorAll('.me').forEach(b=>{b.onkeydown=e=>e.stopPropagation();b.onclick=async e=>{e.stopPropagation();
 if(take)await endTake(true);const box=b.closest('[data-clip]');const url=lastRec.get(box);if(!url)return;
 if(curBtn===b){stop();return}stop();const a=new Audio(url);cur=a;curBtn=b;b.classList.add('on');
 a.onended=a.onerror=()=>{if(cur===a)stop()};a.play().catch(()=>{if(cur===a)stop()})}});
