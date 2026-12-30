(()=>{
'use strict';
const $=id=>document.getElementById(id),toggle=$('metro-toggle');if(!toggle)return;
const number=$('metro-bpm'),slider=$('metro-tempo'),volume=$('metro-volume'),volumeValue=$('metro-volume-value'),meter=$('metro-meter'),sound=$('metro-sound'),light=$('metro-light'),status=$('metro-status'),beats=$('metro-beats'),hint=$('metro-hint');
const bpmKey='yuanzi-metronome-bpm-v1',settingsKey='yuanzi-metronome-settings-v2';
const meters={'2/4':{count:2,parts:2},'3/4':{count:3,parts:2},'4/4':{count:4,parts:2},'6/8':{count:6,parts:1}};
let bpm=100,level=80,signature='4/4',timbre='drums',context=null,master=null,noise=null,running=false,pending=false,timer=null,nextTime=0,step=0,generation=0;
const visuals=new Set(),voices=new Set();
function save(){try{localStorage.setItem(bpmKey,String(bpm));localStorage.setItem(settingsKey,JSON.stringify({volume:level,meter:signature,sound:timbre}))}catch(e){}}
function displayMeter(){
 beats.replaceChildren();
 for(let i=0;i<meters[signature].count;i++){
  const dot=document.createElement('span');dot.className='metro-dot';dot.textContent=i+1;
  if(i===0||(signature==='6/8'&&i===3))dot.classList.add('accent');beats.append(dot);
 }
 hint.textContent=signature==='6/8'?'6/8：每小节两组「1 2 3」，BPM 按附点四分音符计。':'BPM 按四分音符计；数字为小节拍数，第一拍重音。';
}
function later(fn,time){const id=setTimeout(()=>{visuals.delete(id);if(running)fn()},Math.max(0,(time-context.currentTime)*1000));visuals.add(id)}
function clearScheduled(){
 for(const id of visuals)clearTimeout(id);visuals.clear();
 for(const voice of voices){try{voice.stop()}catch(e){}}voices.clear();
 light.classList.remove('beat');for(const dot of beats.children)dot.classList.remove('active');
}
function resetSchedule(){if(running){clearScheduled();step=0;nextTime=context.currentTime+.04;tick()}}
function tempo(raw,persist=true){const n=Number(raw);if(!Number.isFinite(n))return;bpm=Math.max(30,Math.min(240,Math.round(n)));number.value=bpm;slider.value=bpm;if(persist)save();resetSchedule()}
function outputGain(){return 2*(level/100)**1.5}
function setVolume(raw,persist=true){const n=Number(raw);if(!Number.isFinite(n))return;level=Math.max(0,Math.min(100,Math.round(n)));volume.value=level;volumeValue.textContent=level+'%';volume.setAttribute('aria-valuetext',level===0?'静音':level+'%');if(master){master.gain.cancelScheduledValues(context.currentTime);master.gain.setTargetAtTime(outputGain(),context.currentTime,.01)}if(persist)save()}
function connectVoice(source,nodes,time,duration){
 let tail=source;for(const node of nodes){tail.connect(node);tail=node}tail.connect(master);
 voices.add(source);source.onended=()=>{voices.delete(source);source.disconnect();for(const node of nodes)node.disconnect()};source.start(time);source.stop(time+duration);
}
function envelope(time,duration,peak){const g=context.createGain();g.gain.setValueAtTime(.0001,time);g.gain.linearRampToValueAtTime(peak,time+.002);g.gain.exponentialRampToValueAtTime(.0001,time+duration);return g}
function tone(time,from,to,duration,peak,type='sine'){
 const osc=context.createOscillator();osc.type=type;osc.frequency.setValueAtTime(from,time);osc.frequency.exponentialRampToValueAtTime(to,time+duration*.8);connectVoice(osc,[envelope(time,duration,peak)],time,duration+.01);
}
function hiss(time,duration,peak,frequency,type){
 const src=context.createBufferSource();src.buffer=noise;const filter=context.createBiquadFilter();filter.type=type;filter.frequency.value=frequency;filter.Q.value=.7;connectVoice(src,[filter,envelope(time,duration,peak)],time,duration+.01);
}
function kick(time,strong){tone(time,strong?155:130,45,.20,strong?.75:.60)}
function snare(time){hiss(time,.14,.42,1600,'highpass');tone(time,185,95,.09,.16,'triangle')}
function hat(time,main){hiss(time,main?.045:.03,main?.16:.10,7000,'highpass')}
function schedule(time,index){
 const cfg=meters[signature],beat=Math.floor(index/cfg.parts),main=index%cfg.parts===0,accent=beat===0||(signature==='6/8'&&beat===3);
 if(timbre==='click'){if(main)tone(time,accent?1400:950,accent?1400:950,.045,accent?.30:.20)}
 else {
  hat(time,main);
  if(main){
   if(signature==='6/8'){if(beat===0)kick(time,true);if(beat===3)snare(time)}
   else if(signature==='3/4'){if(beat===0)kick(time,true);else snare(time)}
   else {if(beat%2===0)kick(time,beat===0);else snare(time)}
  }
 }
 if(main){later(()=>{for(const d of beats.children)d.classList.remove('active');beats.children[beat]?.classList.add('active');light.classList.add('beat')},time);later(()=>light.classList.remove('beat'),time+.07)}
}
function tick(){
 if(!running)return;const now=context.currentTime,cfg=meters[signature];
 if(nextTime<now-.1){nextTime=now+.02;step=0}
 const interval=60/bpm/(signature==='6/8'?3:cfg.parts);
 while(nextTime<now+.1){schedule(nextTime,step);step=(step+1)%(cfg.count*cfg.parts);nextTime+=interval}
}
function stop(){generation++;pending=false;running=false;clearInterval(timer);timer=null;clearScheduled();toggle.textContent='▶ 节拍器';toggle.setAttribute('aria-pressed','false');status.textContent='已停止'}
async function start(){
 const token=++generation;pending=true;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('不支持音频');
  if(!context){
   context=new Audio();master=context.createGain();master.gain.value=outputGain();
   const limiter=context.createDynamicsCompressor();limiter.threshold.value=-6;limiter.knee.value=6;limiter.ratio.value=8;limiter.attack.value=.001;limiter.release.value=.12;const ceiling=context.createWaveShaper();
   ceiling.curve=Float32Array.from({length:4097},(_,i)=>{const x=i/2048-1,a=Math.abs(x);return a<=.7?x:Math.sign(x)*(.7+.27*Math.tanh((a-.7)/.27))});
   master.connect(limiter);limiter.connect(ceiling);ceiling.connect(context.destination);
   noise=context.createBuffer(1,Math.ceil(context.sampleRate*.25),context.sampleRate);const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  }
  await context.resume();if(token!==generation)return;if(context.state!=='running')throw Error('音频未启动');
  pending=false;running=true;toggle.textContent='■ 停止节拍器';toggle.setAttribute('aria-pressed','true');status.textContent='运行中';step=0;nextTime=context.currentTime+.04;tick();timer=setInterval(tick,25);
 }catch(e){if(token!==generation)return;stop();status.textContent='音频未启动，请再次点击'}
}
toggle.addEventListener('click',()=>running||pending?stop():start());
slider.addEventListener('input',()=>tempo(slider.value));
number.addEventListener('input',()=>{if(number.value!==''&&Number(number.value)>=30&&Number(number.value)<=240)tempo(number.value)});
for(const event of ['change','blur'])number.addEventListener(event,()=>tempo(number.value||bpm));
volume.addEventListener('input',()=>setVolume(volume.value));
meter.addEventListener('change',()=>{if(!Object.hasOwn(meters,meter.value))return;signature=meter.value;clearScheduled();displayMeter();save();resetSchedule()});
sound.addEventListener('change',()=>{timbre=sound.value==='click'?'click':'drums';save();resetSchedule()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});window.addEventListener('pagehide',stop);
try{
 const stored=Number(localStorage.getItem(bpmKey));if(Number.isFinite(stored)&&stored>=30&&stored<=240)bpm=stored;
 const settings=JSON.parse(localStorage.getItem(settingsKey)||'{}');
 if(settings&&typeof settings==='object'){
  if(typeof settings.volume==='number'&&Number.isFinite(settings.volume))level=Math.max(0,Math.min(100,Math.round(settings.volume)));
  if(Object.hasOwn(meters,settings.meter))signature=settings.meter;if(['drums','click'].includes(settings.sound))timbre=settings.sound;
 }
}catch(e){}
meter.value=signature;sound.value=timbre;tempo(bpm,false);setVolume(level,false);displayMeter();
// Reserve exactly the footer height so the last score/diagram stays readable.
const footer=document.querySelector('.player,.practice-beat'),content=document.querySelector('.song-container,.practice-main');
if(footer&&content){const fit=()=>{content.style.paddingBottom=(footer.offsetHeight+28)+'px'};if(window.ResizeObserver)new ResizeObserver(fit).observe(footer);window.addEventListener('resize',fit);fit()}
})();
