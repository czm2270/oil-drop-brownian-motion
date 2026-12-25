
/* 答辩演示和自由探索共用录像、统计函数、模拟样本。 */
const tourNames=['量位移','比宽度','查误差','只看3号','三颗取最低'];
const example47=Array.from(sims.subarray(46*3,47*3)),nMC=sims.length/3;
let fixedN=0,minN=0;
for(let i=0;i<sims.length;i+=3){
 fixedN+=sims[i+2]<=cut;
 minN+=Math.min(sims[i],sims[i+1],sims[i+2])<=cut;
}
const focusClip=getClip(3,1),frame0=99,frame1=119,shift=focusClip.x[frame1]-focusClip.x[frame0];
const checks=[2,3,4].map(k=>({k,obs:stats(3,k,true).v,fit:m*k/10+b}));
const demoText=[
 ['3号油滴 · 第1段实拍','隔两秒，油滴往右走了多远？','同一颗油滴的两个位置','这一次的水平位移',signed(shift),'px',
 '左图取起点，右图取终点。两次横坐标相减，正值表示油滴向右移动。','换个起点，油滴也可能往左走。在相同的时间间隔下反复取点，就能得到一组位移。','我们用水平位移的标准差表示分布宽度。宽度越大，向左或向右散开的幅度越大。'],
 ['实测 · 每颗油滴合并4段录像','观察间隔从0.5s延长到2s，分布会宽几倍？','2s的宽度÷0.5s的宽度','3号油滴的宽度比',fmt(ratio(3)),'倍',
 '普通布朗运动的分布宽度与时间的平方根成正比。时间变为4倍，宽度应变为2倍。',`1号和2号分别为${fmt(ratio(1))}倍和${fmt(ratio(2))}倍。3号最低，离理论值也最远。`,'3号的宽度比偏低。我们先查定位误差，再看有限长度的录像会带来多大波动。'],
 ['3号油滴 · 定位误差检验','油滴中心读不准，能解释这个差距吗？','水平位移方差（宽度的平方，px²）','0.2s的实测方差',fmt(checks[0].obs),'px²',
 `假设每次读点都有独立、大小相近的误差。用0.5s和2s的数据确定模型，预测0.2s的方差为${fmt(checks[0].fit)}px²。`,
 '读点误差会让短间隔的宽度相对增加更多，因此能把宽度比拉低。','模型在0.2s、0.3s、0.4s都高估了方差。单靠这个定位误差模型解释不了全部偏差。'],
 ['普通布朗运动模拟 · 5万轮','假如一开始就只看3号，这个结果多常见？','第47轮模拟 · 只看3号','只看3号时的出现频率',fmt(100*fixedN/nMC)+'%','',
 `模拟录像与实测等长。5万轮中，3号的宽度比有${fixedN}次低于或等于实测值${fmt(cut,3)}。`,
 `看第47轮。3号为<b>${fmt(example47[2],3)}</b>，高于${fmt(cut,3)}，这轮不计入。`,'我们看过三颗油滴才注意到3号。如果模拟时也挑三颗里最低的，第47轮应该算进去吗？'],
 ['普通布朗运动模拟 · 同样的5万轮','三颗里挑最低的，结果会怎样？','同一轮模拟 · 比较三颗油滴','三颗中至少一颗这么低',fmt(100*minN/nMC)+'%','',
 `5万轮中有${minN}轮出现了这样的低值，约每${Math.round(nMC/minN)}轮一次。这与我们比较三颗油滴的做法一致。`,
 `还是第47轮。2号为<b>${fmt(example47[1],3)}</b>，低于${fmt(cut,3)}，所以这轮要计入。`,'普通布朗运动也会出现这样的低值。比较三颗再选最低的，出现频率从1.18%升到4.11%。']
];
let stepIndex=0,clipTime=frame1,clipTimer,chartTimer;
function drawGuide(){
 if($('tour').hidden)return;
 const s=stepIndex;
 if(s===0){
  frame($('da'),focusClip,frame0);frame($('db'),focusClip,clipTime);
  show('timeB',sec(clipTime));show('coordB','x='+fmt(focusClip.x[clipTime])+'px');
  show('shift',signed(focusClip.x[clipTime]-focusClip.x[frame0]));return
 }
 if(s===2){
  const g=chart('explot',.5,3.5,0,3.9,[0,1,2,3],[1,2,3],i=>sec(i+1)),{X,Y,w}=g;
  let z='';const bar=Math.min(46,(w-54)/8.3);
  checks.forEach(({obs,fit},i)=>[obs,fit].forEach((v,n)=>{
   const x=X(i+1)+(n?1:-1)*(bar/2+4);
   z+=`<rect x="${x-bar/2}" y="${Y(v)}" width="${bar}" height="${Y(0)-Y(v)}" rx="3" fill="${n?orange:teal}"/>`;
   z+=label(x,Y(v)-8,fmt(v),'middle',n?'heavy hot':'heavy');
  }));g.put(z,'实测与预测的水平位移方差，三个时距下预测都偏高');return
 }
 const real=s===1,a=real?[1,2,3].map(i=>ratio(i)):example47;
 const g=chart('explot',.5,3.5,1.6,2.17,[1.6,1.7,1.8,1.9,2,2.1],[1,2,3],i=>i+'号',v=>fmt(v,1));
 const {X,Y,l,r}=g,ref=real?2:cut;
 const hi=s===4?a.indexOf(Math.min(...a)):2;
 let z=line(l,Y(ref),r,Y(ref),ink,1.6,'5 5');
 a.forEach((v,i)=>{
  const hot=i===hi,c=hot?orange:real?teal:'#99afac',x=X(i+1);
  z+=line(x,Y(ref),x,Y(v),c,3)+dot(x,Y(v),hot?8:6,c)+label(x,Y(v)+(v>=ref?-14:27),fmt(v,real?2:3),'middle',hot?'heavy hot':'heavy');
 });
 g.put(z,demoText[s][2]+'，'+a.map((v,i)=>i+1+'号'+fmt(v,3)).join('，'))
}
function guide(n){
 clearInterval(clipTimer);stepIndex=n;clipTime=frame1;
 const [kick,title,fig,sub,val,unit,main,detail,summary]=demoText[n];
 $('steps').innerHTML=tourNames.map((name,i)=>`<button aria-current="${n===i}" data-step="${i}"><span class="mono">0${i+1}</span>${name}</button>`).join('');
 const picture=`<div class="pair"><div><canvas id="da" aria-label="3号油滴起点" data-pos="a"></canvas><div class="caption"><span>${sec(frame0)}</span><span class="mono">x=${fmt(focusClip.x[frame0])}px</span></div></div><div><canvas id="db" aria-label="3号油滴终点"></canvas><div class="caption"><span id="timeB"></span><span id="coordB" class="mono"></span></div></div></div>`;
 const legend=n===2?'<span><em></em>实测</span><span><em class="ora"></em>模型预测</span>':`<span><em class="ora"></em>${n===4?'本轮最低值':'3号油滴'}</span><span><i class="refline"></i>${n===1?'理论值2.00':'3号实测值'+fmt(cut,3)}</span>`;
 const plot=`<div class="legend">${legend}</div><div class="plot tourPlot" id="explot"></div>`;
 $('tour').innerHTML=`<div class="headline"><div><div class="kicker">${kick}</div><h1>${title}</h1></div></div>
 <section class="exhibit"><div class="visual"><div class="row"><h2>${fig}</h2>${n===0?`<button id="repeatClip" class="datalink">${ico('play')}回放2s</button>`:''}</div>${n===0?picture:plot}</div>
 <aside><h2>${sub}</h2><div class="focusVal"><span id="shift">${val}</span><small>${unit}</small></div><p>${main}</p><p class="detail">${detail}</p></aside></section>
 <div class="takeaway">${summary}</div>
 <footer><span class="brandline">基础物理实验　/　G5组</span><div class="tour-actions"><button id="prevGuide" ${n?'':'disabled'}>${ico('left')}上一步</button><span class="mono">${n+1} / 5</span><button id="forward" class="next">${n===4?'重新演示':'下一步'}${ico(n===4?'reset':'right')}</button></div></footer>`;
 if(!n)on('repeatClip',()=>{
  clearInterval(clipTimer);clipTime=frame0;drawGuide();
  clipTimer=setInterval(()=>{clipTime++;drawGuide();if(clipTime>=frame1)clearInterval(clipTimer)},100)
 });
 on('forward',()=>guide((n+1)%5));on('prevGuide',()=>guide(Math.max(0,n-1)));
 drawGuide();window.scrollTo(0,0)
}
function enterGuide(active){
 clearInterval(clipTimer);halt();if(modal.open)modal.close();
 document.body.classList.toggle('showtour',active);
 $('steps').hidden=$('tour').hidden=!active;show('entry',active?'自由探索':'答辩演示');
 if(active)guide(0);else go(S.sc);
 if(location.protocol.startsWith('http')){
  const u=new URL(location.href);
  if(active)u.searchParams.set('demo','1');else u.searchParams.delete('demo');
  history.replaceState(null,'',u)
 }
}
on('entry',()=>enterGuide($('tour').hidden));
on('steps',e=>{const item=e.target.closest('button');if(item)guide(+item.dataset.step)});
window.addEventListener('resize',()=>{clearTimeout(chartTimer);chartTimer=setTimeout(drawGuide,110)});
document.addEventListener('keydown',e=>{
 if($('tour').hidden||e.metaKey||e.altKey||e.ctrlKey||modal.open)return;
 if(['ArrowRight','ArrowLeft','PageDown','PageUp'].includes(e.key)){
  e.preventDefault();guide(Math.min(4,Math.max(0,stepIndex+(['ArrowRight','PageDown'].includes(e.key)?1:-1))))
 }
});
document.body.classList.remove('opening');$('waiting').remove();
enterGuide(new URLSearchParams(location.search).get('demo')==='1');
