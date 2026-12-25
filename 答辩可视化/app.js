'use strict';
const $=id=>document.getElementById(id), $$=s=>[...document.querySelectorAll(s)];
const data=JSON.parse($('raw').textContent), clips=data.clips, mc=data.simulation, cut=mc.cut;
const sims=new Float64Array(Uint8Array.from(atob($('mc').textContent.trim()),s=>s.charCodeAt(0)).buffer);
const ink='#113b40',teal='#00766f',orange='#e46113',sea='#76edde',peach='#ff984f';
const S={sc:0,d:3,c:1,t:99,k:20,speed:1,show:true,run:false,view:'short',lag:2,noise:null,rule:'min',n:50000,example:0,group:1,ref:true};
const $stage=$('stage'), modal=$('modal'), pref=['原片追踪','位移分布','定位误差','随机波动'];
let ticker=0;
const icoPaths={info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.4v.25"/>',expand:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5"/>',right:'<path d="M4 12h16m-7-7 7 7-7 7"/>',left:'<path d="M20 12H4m7-7-7 7 7 7"/>',play:'<path fill="currentColor" d="M7 4l12 8-12 8z"/>',pause:'<path stroke-width="4" d="M8 5v14M16 5v14"/>',prev:'<path d="M5 5v14M19 5l-10 7 10 7z"/>',next:'<path d="M19 5v14M5 5l10 7-10 7z"/>',close:'<path d="M6 6l12 12M6 18 18 6"/>',data:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',pair:'<rect x="2" y="5" width="8" height="14" rx="1"/><rect x="14" y="5" width="8" height="14" rx="1"/>',reset:'<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>'};
function ico(k){return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true">${icoPaths[k]}</svg>`}
$$('[data-icon]').forEach(e=>e.innerHTML=ico(e.dataset.icon))
const fmt=(a,n=2)=>Number(a).toFixed(n).replace(/^-/,'−'), signed=(a,n=2)=>(a>0?'+':'')+fmt(a,n);
const sec=n=>fmt(n/10,1)+'s',group=d=>clips.filter(c=>c.d===d), current=()=>clips[(S.d-1)*4+S.c-1],getClip=(d,c)=>clips[(d-1)*4+c-1];
const num=n=>n.toLocaleString('en-US');
const cache=new Map();
function stats(d,k,filter=false){
 const name=[d,k,filter].join(':');if(cache.has(name))return cache.get(name);
 let points=[],sum=0,df=0;
 for(const a of group(d)){
  const bad=new Set(filter?a.bad:[]), vals=[];let total=0;
  for(let i=0;i<a.x.length-k;i++){
   if(bad.has(i)||bad.has(i+k))continue;
   const dx=a.x[i+k]-a.x[i];vals.push([i,dx]);total+=dx;
  }
  const mean=total/vals.length;
  for(const [i,dx] of vals){const z=dx-mean;points.push({c:a.c,i,dx,mean,z});sum+=z*z}
  df+=vals.length-1;
 }
 const value={points,v:sum/df,w:Math.sqrt(sum/df),n:points.length};
 cache.set(name,value);return value
}
const ratio=(d,k=20)=>stats(d,k).w/stats(d,5).w;
const v5=stats(3,5,true).v,v20=stats(3,20,true).v,m=(v20-v5)/1.5,b=v5-m*.5,s0=Math.sqrt(b/2),predict=k=>m*k/10+2*(S.noise??s0)**2;
const titles=['从两帧画面，量出一次水平位移','为什么3号油滴的分布增宽最慢？','定位误差能解释3号的偏差吗？','普通扩散也会测到这么低的值吗？'];
const kick=['12段悬浮录像 · 7577个实测坐标','三颗油滴 · 四段合并','3号油滴 · 短时距预测','5万轮模拟 · 与实测等长'];
function seg(id,options,v){return `<div class="seg" id="${id}">${options.map(([k,name])=>`<button data-id="${k}" aria-pressed="${k==v}" class="${k==v?'active':''}">${name}</button>`).join('')}</div>`}
function bind(id,fn){$(id).onclick=e=>{const t=e.target.closest('button');if(!t)return;choose(id,t.dataset.id);fn(t.dataset.id)}}
function choose(id,key){for(let e of $(id).children){e.classList.toggle('active',e.dataset.id==key);e.setAttribute('aria-pressed',e.dataset.id==key)}}
const dotSeg=()=>seg('drop',[[1,'1号油滴'],[2,'2号油滴'],[3,'3号油滴']],S.d)
const live=(id,f)=>$(id).oninput=e=>f(+e.target.value);
const on=(id,f)=>$(id).onclick=f;
const show=(id,s)=>$(id).textContent=s;
const strip=(l,t)=>$('strip').innerHTML=`<b>${l}</b><span class="sep"></span><span>${t}</span>`
const btn=(id,name,icon,cls='iconbtn')=>`<button class="${cls}" title="${name}" aria-label="${name}" id="${id}">${ico(icon)}</button>`
function range(id,min,max,step,v,name){return `<input type="range" aria-label="${name}" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}">`}
function interval(){return `<div class="interval"><div class="control"><label for="gap">观察间隔</label>${range('gap',5,20,1,S.k,'观察间隔（每格0.1秒）')}<span class="mono" id="gapVal"></span></div>${seg('quick',[[5,'0.5s'],[10,'1s'],[20,'2s']],S.k)}</div>`}
function bindGap(fn){const change=k=>{S.k=+k;$('gap').value=k;show('gapVal',sec(k));choose('quick',k);fn()};live('gap',change);bind('quick',change);show('gapVal',sec(S.k))}
function halt(){clearInterval(ticker);ticker=0;S.run=false;const b=$('run');if(b){b.innerHTML=ico('play');b.title='播放';b.setAttribute('aria-label','播放')}}
function play(tick,ms){if(S.run){halt();return}S.run=true;$('run').innerHTML=ico('pause');$('run').title='暂停';$('run').setAttribute('aria-label','暂停');ticker=setInterval(tick,ms)}
function go(n,scroll=true){
 if(modal.open)modal.close();halt();S.sc=n;
 $$('.mast nav button').forEach((e,i)=>e.setAttribute('aria-current',i===n))
 show('title',titles[n]);show('kicker',kick[n]);
 $('next').innerHTML=(n===3?'回到原片':pref[n+1])+ico(n===3?'reset':'right')
 $stage.dataset.sc=n;
 $('setting').innerHTML=n<2?dotSeg()+(n===0?`<select aria-label="录像段号" id="rec">${[1,2,3,4].map(c=>`<option value="${c}" ${c===S.c?'selected':''}>第${c}段录像</option>`).join('')}</select>`:''):n===2?seg('scale',[['short','短时距'],['full','完整时距']],S.view):seg('mode',[['one','预先指定3号'],['min','三滴取最低']],S.rule)
 ;[track,dist,model,monte][n]();
 if(n<2)bind('drop',v=>{halt();S.d=+v;n===0?drawTrack():drawDist()});
 if(scroll)window.scrollTo({top:0,behavior:'instant'})
}
$$('nav button').forEach(e=>e.onclick=()=>go(+e.dataset.sc))
on('next',()=>go((S.sc+1)%4))
on('full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{document.body.classList.toggle('wide');$('full').title='浏览器中按F11可全屏';$('full').setAttribute('aria-label','切换宽屏')}})
document.addEventListener('fullscreenchange',()=>{$('full').title=document.fullscreenElement?'退出全屏':'全屏';$('full').setAttribute('aria-label',$('full').title)})
document.addEventListener('keydown',e=>{
 if(document.body.classList.contains('showtour'))return;
 if(modal.open||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,select'))return;
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(Math.max(0,Math.min(3,S.sc+(e.key==='ArrowRight'?1:-1))))}
 if(e.key===' '&&$('run')&&!e.target.closest('button')){e.preventDefault();$('run').click()}
})
const svg=(w,h,content,label)=>`<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}" viewBox="0 0 ${w} ${h}">${content}</svg>`;
const line=(x1,y1,x2,y2,stroke='#dce6e1',width=1,dash='')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}"/>`;
const label=(x,y,t,anchor='middle',c='')=>`<text x="${x}" y="${y}" text-anchor="${anchor}" class="${c}">${t}</text>`;
const path=(arr,stroke,width=2,dash='')=>`<polyline fill="none" points="${arr.map(p=>p.map(v=>v.toFixed(2)).join(',')).join(' ')}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${dash}"/>`;
const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="white" stroke-width="1.5"/>`;
function chart(id,x0,x1,y0,y1,yticks,xticks,fx=v=>v,fy=v=>v,l=39){
 const e=$(id),w=e.clientWidth||540,h=e.clientHeight||210,bottom=h-25,r=w-16,top=12;
 const X=x=>l+(x-x0)*(r-l)/(x1-x0),Y=y=>bottom-(y-y0)*(bottom-top)/(y1-y0);
 let z='';for(let y of yticks)z+=line(l,Y(y),r,Y(y),y===0?'#b0c3c0':'#e0e9e5')+label(l-8,Y(y)+4,fy(y),'end');
 for(let x of xticks)z+=label(X(x),h-5,fx(x));
 return {e,w,h,l,r,bottom,top,X,Y,z,put:(add,t)=>{e.innerHTML=svg(w,h,z+add,t)}}
}
const seq=(start,end,step=1)=>Array.from({length:Math.floor((end-start)/step+1e-6)+1},(_,i)=>+(start+step*i).toFixed(5))
function tip(el,x,y,t){let u=el.querySelector('.tip');if(!u){u=document.createElement('div');u.className='tip';el.append(u)}u.innerHTML=t;u.style.left=Math.max(u.offsetWidth/2,Math.min(el.clientWidth-u.offsetWidth/2,x))+'px';u.style.top=Math.max(0,y-u.offsetHeight-8)+'px'}
const rmTip=e=>e.querySelector('.tip')?.remove()
const sheets=new Map()
function frame(cv,a,j,begin=null,trace=true){
 const name='clip'+a.d+a.c;let img=sheets.get(name)
 if(!img){img=new Image();img.src='data:image/webp;base64,'+$(name).textContent.trim();sheets.set(name,img);if(sheets.size>4)sheets.delete(sheets.keys().next().value)}
 cv.dataset.key=name+'-'+j
 if(!img.complete||!img.naturalWidth){const key=cv.dataset.key;img.decode().then(()=>{if(cv.isConnected&&cv.dataset.key===key)frame(cv,a,j,begin,trace)});return}
 const w=cv.clientWidth,h=cv.clientHeight,scale=Math.min(2,devicePixelRatio||1);if(!w||!h)return;
 if(cv.width!==Math.round(w*scale)||cv.height!==Math.round(h*scale)){cv.width=Math.round(w*scale);cv.height=Math.round(h*scale)}
 const g=cv.getContext('2d');g.setTransform(scale,0,0,scale,0,0);
 const p=Math.max(w/112,h/84),ox=(w-112*p)/2,oy=(h-84*p)/2;
 const X=n=>ox+(a.dx+a.x[n]+.5)*p,Y=n=>oy+(a.dy-a.y[n]+.5)*p;
 g.fillStyle='#06212a';g.fillRect(0,0,w,h);g.imageSmoothingEnabled=true;g.filter='contrast(128%)';g.drawImage(img,(j%32)*112,Math.floor(j/32)*84,112,84,ox,oy,112*p,84*p)
 g.filter='none';g.fillStyle='rgba(2,35,40,.08)';g.fillRect(0,0,w,h)
 if(!trace)return;
 function ln(x1,y1,x2,y2,c,l=1){g.strokeStyle=c;g.lineWidth=l;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()}
 function marker(n,col,r){const x=X(n),y=Y(n);g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.lineWidth=1.6;g.strokeStyle=col;g.stroke();for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]])ln(x+u*(r+2),y+v*(r+2),x+u*(r+8),y+v*(r+8),col,1.4)}
 if(begin!==null){
  for(let i=1;i<=j;i++)ln(X(i-1),Y(i-1),X(i),Y(i),i>begin?peach:'rgba(142,238,222,.52)',i>begin?2.3:1.4)
  g.setLineDash([3,4]);ln(X(begin),Y(begin),X(begin),h-58,sea);ln(X(j),Y(j),X(j),h-58,peach);g.setLineDash([])
  ln(X(j),h-58,X(begin),h-58,'#eef9f4',1.5);marker(begin,sea,Math.max(7,1.65*p))
  marker(j,peach,Math.max(11,2.8*p))
 }else marker(j,cv.dataset.pos==='a'?sea:peach,Math.max(10,3.3*p))
 const sy=h-(begin===null?18:62)
 ln(20,sy,20+10*p,sy,'white',2);g.fillStyle='white';g.font='12px Consolas,monospace';g.fillText('10px',20,sy-7)
}
function track(){
 $stage.innerHTML=`<div class="screen"><canvas aria-label="录像局部回放，叠加油滴运动轨迹" id="film"></canvas>
 <div class="caption"><span class="led" id="recordTitle"></span><div class="overlay-tools"><button id="marks" aria-pressed="${S.show}">轨迹${S.show?'已开启':'已关闭'}</button><button id="compare">${ico('pair')}两帧对照</button></div></div>
 <div class="caption"><div class="legend"><span><em></em>起点</span><span><em class="ora"></em>终点</span></div><span id="frameNo" class="clock"></span></div></div>
 <div class="side"><div class="timeInfo"><div><span class="label n0" id="from"></span><span class="read" id="xa"></span></div><div><span class="label n1" id="to"></span><span class="read" id="xb"></span></div><div><span class="label">水平位移 Δx</span><div class="big warm" id="delta"></div></div></div>
 <div class="row line" style="padding-top:13px"><h2>水平位置随时间的变化</h2><span class="label">x (px) · t (s)</span></div>
 <div id="trajectory" class="plot traceChart"></div>
 <div class="bar small">${btn('run','播放','play','play')}<span class="filmTools">${btn('backFrame','上一帧','prev')}${btn('nextFrame','下一帧','next')}</span>${range('scrub',0,580,1,S.t,'起始帧')}<span id="time" class="mono timelabel"></span>
 <select aria-label="回放速度" id="speed" class="smallselect">${[.5,1,2,4].map(i=>`<option value="${i}" ${S.speed===i?'selected':''}>${i}×</option>`).join('')}</select></div>
 ${interval()}</div>`
 bindGap(()=>{halt();drawTrack()})
 $('rec').onchange=e=>{halt();S.c=+e.target.value;S.t=0;drawTrack()}
 const move=step=>{halt();S.t+=step;drawTrack()}
 on('backFrame',()=>move(-1));on('nextFrame',()=>move(1))
 live('scrub',i=>{halt();S.t=i;drawTrack()})
 function run(){play(()=>{S.t++;if(S.t>=current().x.length-S.k-1)halt();drawTrack()},100/S.speed)}
 on('run',()=>{if(S.t>=current().x.length-S.k-1)S.t=0;run()})
 $('speed').onchange=e=>{S.speed=+e.target.value;if(S.run){halt();run()}}
 on('marks',()=>{S.show=!S.show;show('marks',S.show?'轨迹已开启':'轨迹已关闭');$('marks').classList.toggle('off',!S.show);$('marks').setAttribute('aria-pressed',S.show);drawTrack()})
 on('compare',()=>pair([{c:S.c,i:S.t}],0))
 const box=$('trajectory')
 function seek(ev){const a=current();halt();S.t=Math.round((ev.clientX-box.getBoundingClientRect().left-37)/(box.clientWidth-53)*(a.x.length-1)-S.k/2);drawTrack()}
 box.onpointerdown=e=>{box.setPointerCapture(e.pointerId);seek(e)};box.onpointermove=e=>{if(box.hasPointerCapture(e.pointerId))seek(e)}
 drawTrack()
}
function drawTrack(){
 const a=current(),n=a.x.length;S.t=Math.max(0,Math.min(n-S.k-1,S.t));const i=S.t,j=i+S.k
 show('recordTitle',S.d+'号 · 第'+S.c+'段原片');show('frameNo','帧 '+i+' → '+j);show('from','起点 '+sec(i));show('to','终点 '+sec(j))
 show('xa',fmt(a.x[i])+'px');show('xb',fmt(a.x[j])+'px');$('delta').innerHTML=signed(a.x[j]-a.x[i])+'<small>px</small>'
 $('scrub').max=n-S.k-1;$('scrub').value=i;show('time',sec(i))
 $('backFrame').disabled=i===0;$('nextFrame').disabled=j===n-1
 frame($('film'),a,j,i,S.show)
 const lo=Math.floor(Math.min(...a.x)/5)*5,hi=Math.ceil(Math.max(...a.x)/5)*5,dy=hi-lo>30?10:5
 const g=chart('trajectory',0,n-1,lo,hi,seq(lo,hi,dy),seq(0,600,$('trajectory').clientWidth<370?200:100),x=>x/10,x=>x,37)
 const {X,Y,w,h}=g,pts=a.x.map((v,z)=>[X(z),Y(v)])
 g.put(`<rect x="${X(i)}" width="${X(j)-X(i)}" y="6" height="${h-30}" fill="#ffe7d1"/>`+path(pts,teal,1.35)+path(pts.slice(i,j+1),orange,2.3)+dot(...pts[i],4.5,teal)+dot(...pts[j],4.5,orange),'横轴为秒，纵轴为水平像素。点击或拖动图表可定位。')
 strip('水平位移',`以该段首帧为原点，向右为正。${sec(S.k)}内油滴${a.x[j]===a.x[i]?'的水平位置未变':(a.x[j]>a.x[i]?'向右':'向左')+'移动了'+fmt(Math.abs(a.x[j]-a.x[i]),2)+'px'}。<span class="muted">轨迹显示平面运动，扩散分析只取水平分量。</span>`)
}

function dialog(title,html){
 halt()
 modal.innerHTML=`<div class="dialog"><div class="row base"><h2 id="mTitle">${title}</h2>${btn('close','关闭','close')}</div>${html}</div>`
 on('close',()=>modal.close());if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
modal.onclick=e=>{if(e.target===modal)modal.close()}
function pair(entries,pos,bin){
 const q=entries[pos],a=getClip(S.d,q.c),i=q.i,j=i+S.k,dx=a.x[j]-a.x[i]
 const panel=(id,n,col)=>`<div><canvas id="${id}" data-pos="${col}" aria-label="油滴原片第${n}帧"></canvas><div class="caption"><span>第${n}帧 · ${sec(n)}</span><span class="mono">x=${fmt(a.x[n],4)}px</span></div></div>`
 dialog(`${S.d}号油滴 · 第${q.c}段录像`,`<div class="pair">${panel('f0',i,'a')}${panel('f1',j,'b')}</div>
 <div class="outcome line"><span>水平位移 Δx</span><b class="warm mono">${fmt(a.x[j],4)} − (${fmt(a.x[i],4)}) = ${signed(dx,4)}px</b></div>
 ${bin!=null?`<p class="call">这段录像在${sec(S.k)}的平均位移为${signed(q.mean,4)}px。减去段均值后为<b>${signed(q.z,4)}px</b>，落在[${fmt(bin-.5,1)}, ${fmt(bin+.5,1)})px内。</p>`:'<p>左图为起点，右图为终点，两帧使用相同的原片区域。横坐标以该段首帧为零点。</p>'}
 <div class="row" style="margin-top:19px">${bin!=null?`<div class="control">${btn('prv','上一对','left')}<span class="mono">${pos+1} / ${entries.length}对</span>${btn('nxt','下一对','right')}</div>`:'<span class="muted minor">原片局部 · 10帧/秒</span>'}<button class="primary" id="loc">${ico('play')}回到这段轨迹</button></div>`)
 frame($('f0'),a,i);frame($('f1'),a,j)
 if(bin!=null){
  on('prv',()=>pair(entries,(pos+entries.length-1)%entries.length,bin));on('nxt',()=>pair(entries,(pos+1)%entries.length,bin))
  $('prv').disabled=$('nxt').disabled=entries.length===1
 }
 on('loc',()=>{S.c=q.c;S.t=i;go(0)})
}
function dist(){
 $stage.innerHTML=`<div class="pane"><div class="row"><h2 id="distTitle"></h2><span id="pairN" class="reportRef"></span></div>
 <div class="row"><div class="legend"><span><em class="square"></em><b id="tagNow"></b></span><span><em class="ghost"></em>0.5s参照</span></div><label class="check"><input id="overlay" type="checkbox" ${S.ref?'checked':''}>叠加半秒分布</label></div>
 <div class="plot tall" id="histo"></div><div class="row"><span class="label">扣除段均值后的位移(px) · 组距1px</span><span class="green minor">点柱子看原片</span></div>${interval()}</div>
 <div class="side"><div class="row"><h2>三颗油滴的宽度比</h2><span class="reportRef">报告表3</span></div>
 <div class="results"><div><span class="label" id="ratioLabel"></span><strong class="big warm" id="realR"></strong></div><div><span class="label">平方根规律</span><strong class="read" id="idealR"></strong></div></div>
 <div id="widths"></div><div class="note">宽度用水平位移的标准差σ表示。四段录像分别减去各自的平均位移，再合并计算。<br>理论宽度比为√(τ/0.5s)。</div>
 <div class="row push"><button id="expandBin" class="soft">${ico('pair')}查看一对原片</button><button id="download" class="datalink">${ico('data')}位移明细</button></div></div>`
 bindGap(drawDist)
 $('overlay').onchange=e=>{S.ref=e.target.checked;drawDist()}
 on('download',()=>exportCSV(`油滴${S.d}_位移_${sec(S.k)}`,['油滴','录像段号','起点帧','终点帧','水平位移(px)','段平均位移(px)','扣除均值后(px)'],stats(S.d,S.k).points.map(q=>[S.d,q.c,q.i,q.i+S.k,q.dx,q.mean,q.z])))
 drawDist()
}
function drawDist(){
 const a=stats(S.d,S.k),orig=stats(S.d,5),r=a.w/orig.w,theory=Math.sqrt(S.k/5)
 show('distTitle',S.d+'号油滴的位移分布');show('tagNow',sec(S.k)+'实测');show('pairN',num(a.n)+'对位置 · 4段录像')
 show('ratioLabel',S.d+'号实测 R');show('realR',fmt(r));show('idealR',fmt(theory))
 $('widths').innerHTML=`<table><thead><tr><th>油滴</th><th>0.5s宽度</th><th>${S.k===5?'当前':sec(S.k)}宽度</th><th>比值R</th></tr></thead><tbody>${[1,2,3].map(d=>`<tr data-pick="${d}" class="${S.d===d?'sel':''}"><td><button>${d}号</button></td><td>${fmt(stats(d,5).w,3)}px</td><td>${fmt(stats(d,S.k).w,3)}px</td><td>${fmt(ratio(d,S.k))}</td></tr>`).join('')}</tbody></table>`
 $$('[data-pick]').forEach(el=>el.onclick=()=>{S.d=+el.dataset.pick;choose('drop',S.d);drawDist()})
 function buckets(u){const b=new Map();for(const p of u.points){const j=Math.floor(p.z+.5);if(!b.has(j))b.set(j,[]);b.get(j).push(p)}return b}
 const active=buckets(a),base=buckets(orig),lim=Math.max(11,...[...active.keys(),...base.keys()].map(Math.abs)),mobile=$('histo').clientWidth<431
 const yMax=Math.ceil(100*Math.max(...[...active.values()].map(v=>v.length/a.n),...[...base.values()].map(v=>v.length/orig.n))/5)*5
 const g=chart('histo',-lim-.5,lim+.5,0,yMax,seq(0,yMax,5),seq(-lim,lim).filter(k=>k%(mobile?5:3)===0),x=>x,y=>y+'%',38)
 const {X,Y,bottom}=g,bw=X(1)-X(0);let z=line(X(0),g.top,X(0),bottom,'#acd0c8',1,'4 4')
 for(let i=-lim;i<=lim;i++){
  const v=active.get(i)||[],p=v.length/a.n*100,old=(base.get(i)?.length||0)/orig.n*100
  if(v.length)z+=`<rect x="${X(i)-.41*bw}" y="${Y(p)}" width="${bw*.82}" height="${Math.max(.7,bottom-Y(p))}" fill="${teal}" rx="1.1"/>`
  if(S.ref&&old)z+=`<rect x="${X(i)-.475*bw}" y="${Y(old)}" width="${.95*bw}" height="${bottom-Y(old)}" stroke="#7ba1a5" fill="none" stroke-width="1.5"/>`
  if(v.length)z+=`<rect class="barhit" data-bin="${i}" role="button" tabindex="0" aria-label="区间中心${i}px，${v.length}对，查看原片" fill="transparent" x="${X(i)-bw/2}" y="${Y(p)-14}" height="${bottom-Y(p)+14}" width="${bw}"/>`
 }
 g.put(z,'水平位移分布，纵轴为每组占比，点击柱子查看该区间的原片。')
 const selectBin=k=>pair(active.get(k),0,k)
 $$('[data-bin]').forEach(el=>{
  const k=+el.dataset.bin,v=active.get(k),pt=v.length/a.n*100
  el.onclick=()=>selectBin(k)
  el.onfocus=el.onpointerenter=()=>tip(g.e,X(k),Y(pt),`[${k-.5}, ${k+.5})px<br>${v.length}对 · ${fmt(pt,1)}%`)
  el.onblur=el.onpointerleave=()=>rmTip(g.e)
  el.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();selectBin(k)}}
 })
 on('expandBin',()=>selectBin(active.has(2)?2:0))
 strip('实测与理论',S.k===5?'当前时距和参照时距都是0.5s，三颗油滴的宽度比均为1。延长观察间隔，比较分布向两侧展开的程度。':`${S.d}号从${fmt(orig.w,3)}px增至${fmt(a.w,3)}px，宽度为半秒的${fmt(r)}倍。${S.k===20?'三颗中3号增宽最慢，比理论值低约10%。':'普通扩散预期增至'+fmt(theory)+'倍。'}`)
}
function model(){
 $stage.innerHTML=`<div class="pane"><div class="row"><h2>3号油滴的水平位移方差</h2><span class="reportRef">单位 px²</span></div>
 <div class="legend"><span><em></em>实测</span><span><em class="dashed"></em>模型预测</span><span>◆ 确定直线的两点</span></div>
 <div id="fit" class="plot tall"></div><div class="row"><span class="label">观察间隔(s)</span><span class="green minor">点击数据点比较</span></div>
 <div class="line" style="padding-top:11px"><div class="row"><label for="noise">单次定位标准差 s</label><b class="mono green" id="noiseVal"></b></div>
 <div class="bar">${range('noise',0,1.2,.001,s0,'单次定位标准差，单位像素')}<button class="datalink" id="restore">${ico('reset')}恢复估计</button></div></div>
 </div><div class="side tight"><div class="row"><h2>用三个短时距检验</h2><span class="reportRef">报告表4</span></div>
 <div class="formula">σ²(τ) = 2Dτ + 2s²</div><p class="note">一次位移要读两次位置。若两次定位误差独立，方差就相加。用0.5s和2s两点确定直线，再预测更短时距。</p>
 <div class="row"><span class="label" id="intercept"></span><span class="lab" id="fitType"></span></div><div id="fitTable"></div>
 <div class="row push"><div><div id="gapName" class="label"></div><span id="gapValue" class="read warm"></span></div><button class="soft" id="method">查看计算</button></div>
 </div>`
 bind('scale',v=>{S.view=v;drawModel()});live('noise',s=>{S.noise=s;drawModel()});on('restore',()=>{S.noise=null;$('noise').value=s0;drawModel()})
 on('method',()=>dialog('从定位误差到方差预测',`<div class="infoGrid"><div><h3>1　筛选原片</h3><p>略去近重复画面中的后一帧，沿用原时间戳。对3号油滴四段录像分别计算水平位移，扣除各段均值后合并。</p></div><div><h3>2　确定直线</h3><p>斜率2D=(11.941−3.691)/1.5=5.500px²/s。截距2s²=3.691−0.5×5.500=0.941px²，对应s≈0.686px。</p></div><div><h3>3　比较短时距</h3><p>报告模型预测0.2s时的位移方差为5.500×0.2+0.941=2.041px²。实测1.483px²，相差0.558px²，约为实测的38%。</p></div><div><h3>4　改变假设</h3><p>拖动s时保持斜率不变，改变所有时距的定位项。此时模型不再同时通过原来的两个定参点。三组检验数据与定参点来自同一批轨迹。</p></div></div><button class="primary" id="getModel">${ico('data')}导出当前计算表</button>`)||undefined)
 $('method').addEventListener('click',()=>on('getModel',()=>exportCSV('定位误差模型',['时距(s)','筛选后配对数','实测(px²)','预测(px²)','定位标准差(px)','斜率(px²/s)'],seq(2,20).map(k=>[k/10,stats(3,k,true).n,stats(3,k,true).v,predict(k),S.noise??s0,m]))))
 drawModel()
}
function drawModel(){
 const s=S.noise??s0,c=2*s*s;
 show('noiseVal',fmt(s,3)+'px');show('fitType',S.noise===null?'报告估计':'自定义假设');show('intercept','2s² = '+fmt(c,3)+'px²')
 const measured=k=>stats(3,k,true).v
 const short=S.view==='short',xs=short?[2,3,4,5]:seq(2,20), ymax=short?Math.max(4,Math.ceil(predict(5))):15
 const g=chart('fit',short?1.72:0,short?5.22:20.55,0,ymax,seq(0,ymax,short?1:3),short?xs:[0,5,10,15,20],k=>fmt(k/10,1),v=>v,34)
 const {X,Y}=g,l=S.lag,err=predict(l)-measured(l)
 let z=line(X(l),g.top,X(l),g.bottom,'#b3c7c4',1,'4 4')
 z+=path(xs.map(k=>[X(k),Y(measured(k))]),teal,2.7)
 z+=path([short?2:0,xs.at(-1)].map(k=>[X(k),Y(predict(k))]),orange,2.4,'6 4')
 for(let k of xs){
  const x=X(k),y=Y(measured(k)),py=Y(predict(k))
  if(k===l)z+=line(x,y,x,py,'#c35a15',2)
  z+=dot(x,py,k===l?6:4,orange)
  z+=(k===5||k===20)?`<rect fill="${ink}" stroke="white" stroke-width="1.3" x="${x-5}" y="${y-5}" width="10" height="10" transform="rotate(45 ${x} ${y})"/>`:dot(x,y,k===l?6:4,teal)
  if(k===l&&short){
   const h=Math.min(py,y),low=Math.max(py,y),a=k===2?'start':'middle'
   z+=label(x,h-13,fmt(Math.max(measured(k),predict(k)),3),a,err>0?'accent':'strong')
   z+=label(x,low+23,fmt(Math.min(measured(k),predict(k)),3),a,err>0?'strong':'accent')
  }
  z+=`<rect data-k="${k}" x="${x-12}" y="${Math.min(py,y)-14}" width="24" height="${Math.abs(py-y)+28}" fill="transparent" style="cursor:pointer"/>`
 }
 g.put(z,'用半秒与两秒确定模型，比较三个短时距')
 $$('[data-k]').forEach(e=>{let k=+e.dataset.k;const hint=()=>tip(g.e,X(k),Math.max(67,Y(measured(k))),sec(k)+' · 实测 '+fmt(measured(k),3)+'px²<br>预测 '+fmt(predict(k),3)+'px²');e.onclick=()=>{if(k<5){S.lag=k;drawModel()}else hint()};e.onpointerenter=()=>{if(!short)hint()};e.onpointerleave=()=>rmTip(g.e)})
 $('fitTable').innerHTML=`<table><thead><tr><th>时距</th><th>预测</th><th>实测</th><th>差值(px²)</th></tr></thead><tbody>${[2,3,4].map(k=>`<tr data-test="${k}" data-pick="${k}" class="${k===l?'sel':''}"><td><button>${sec(k)}</button></td><td>${fmt(predict(k),3)}</td><td>${fmt(measured(k),3)}</td><td>${signed(predict(k)-measured(k),3)}</td></tr>`).join('')}</tbody></table>`
 $$('[data-test]').forEach(e=>e.onclick=()=>{S.lag=+e.dataset.test;drawModel()})
 show('gapName',sec(l)+'时预测相对实测的偏差');show('gapValue',signed(err/measured(l)*100,1)+'%')
 strip(S.noise===null?'定位误差':'改变定位精度',S.noise===null?'同一定位项占半秒方差的25.5%，两秒时只占7.9%。模型能压低宽度比，但它在三个短时距都高估了实测方差。':`保持斜率不变，当前模型在0.5s和2s分别预测${fmt(predict(5),3)}和${fmt(predict(20),3)}px²。对应实测值为3.691和11.941px²。`)
}

const extent=sims.reduce((a,x)=>{a[0]=Math.min(a[0],x);a[1]=Math.max(a[1],x);return a},[10,0])
function monte(){
 $stage.innerHTML=`<div class="pane"><div class="row"><h2 id="simTitle"></h2><button class="soft" id="runLab">改变录像时长 ↗</button></div>
 <div class="mcstat"><strong id="rate" class="big warm"></strong><span class="label" id="count"></span></div>
 <div id="random" class="plot histMC"></div><div class="row"><span class="label">宽度比R · 组距0.01</span><span class="legend"><span><em class="square ora"></em>不高于3号实测值</span></span></div>
 <div class="bar line push" style="padding-top:12px">${btn('run','按批回放','play','play')}${range('rounds',250,50000,250,S.n,'纳入的模拟轮数')}<span id="numSim" class="mono timelabel"></span><button id="all" class="datalink">全部</button></div>
 </div>
 <div class="side tight"><div class="row"><h2 id="roundTitle"></h2><span class="lab">模拟轨迹</span></div>
 <p class="note">每轮模拟三颗油滴，各四段。下方每条线对应一段轨迹，帧数与实测逐段相同。</p>
 <div class="row"><select id="group" class="smallselect" aria-label="选择示例类型"><option value="1">两种选法结果不同</option><option value="2">3号达到阈值</option><option value="0">三颗都高于阈值</option></select><div class="sampleTools">${btn('lastEx','上一轮示例','left')}${btn('nextEx','下一轮示例','right')}</div></div>
 <div class="samplegrid" id="samples"></div><div class="outcome"><span class="label" id="consider"></span><b id="verdict"></b></div>
 <div class="row push"><span class="minor muted" id="whichEx"></span><button id="simData" class="datalink">${ico('data')}导出模拟结果</button></div>
 </div>`
 on('runLab',lab)
 bind('mode',v=>{S.rule=v;drawSim()})
 $('group').value=S.group;$('group').onchange=e=>{S.group=+e.target.value;S.example=0;drawSample()}
 on('nextEx',()=>{S.example++;drawSample()});on('lastEx',()=>{S.example--;drawSample()})
 on('run',()=>{if(!S.run&&S.n===50000){S.n=250;drawSim()}play(()=>{S.n=Math.min(S.n+250,50000);if(S.n>=50000)halt();drawSim()},65)})
 live('rounds',v=>{halt();S.n=v;drawSim()});on('all',()=>{halt();S.n=50000;drawSim()})
 on('simData',()=>exportCSV('普通扩散模拟_前'+S.n+'轮',['轮次','1号R','2号R','3号R','三滴最低R','实测阈值','预先指定3号不高于阈值','三滴最低不高于阈值'],Array.from({length:S.n},(_,j)=>{const a=sims.slice(j*3,j*3+3);return [j+1,...a,Math.min(...a),cut,+ (a[2]<=cut),+ (Math.min(...a)<=cut)]})))
 drawSim()
}
function drawSample(){
 const candidates=mc.examples[S.group].filter(a=>a[0]<S.n)
 if(!candidates.length){$('samples').innerHTML='<p class="call">当前批次没有此类示例，请增加模拟轮数。</p>';['verdict','whichEx','consider'].forEach(i=>show(i,''));show('roundTitle','单轮回放');return}
 S.example=(S.example+candidates.length)%candidates.length
 const [j,ss]=candidates[S.example],a=Array.from(sims.slice(j*3,j*3+3)),chosen=S.rule==='min'?a.indexOf(Math.min(...a)):2;
 show('roundTitle','第'+(j+1)+'轮');show('whichEx',`示例 ${S.example+1} / ${candidates.length}`)
 $('lastEx').disabled=$('nextEx').disabled=candidates.length<2
 const all=ss.flat(2),mn=Math.min(...all),mx=Math.max(...all)
 $('samples').innerHTML=ss.map((s,i)=>{
  let z=''
  for(let k=0;k<4;k++){
   const v=s[k],p=v.map((val,l)=>[k*80+4+72*l/(v.length-1),3+(mx-val)*45/(mx-mn)])
   if(k)z+=line(k*80,3,k*80,48,'#cdded9')
   z+=path(p,i===chosen?orange:teal,1.15)
  }
  return `<div class="sample ${i===chosen?'sel':''}"><span class="label">${i+1}号</span>${svg(320,51,z,'模拟油滴'+(i+1)+'的四段水平坐标缩略图')}<span class="mono">${fmt(a[i],3)}</span></div>`
 }).join('')
 show('consider',`选中${chosen+1}号 · R${a[chosen]<=cut?' ≤ ':' > '}1.801`)
 show('verdict',a[chosen]<=cut?'计入低值轮次':'未计入低值轮次');$('verdict').className=a[chosen]<=cut?'warm':'green'
}
function drawSim(){
 const useMin=S.rule==='min';show('simTitle',useMin?'每轮三颗油滴的最低宽度比':'每轮只取3号油滴的宽度比')
 $('rounds').value=S.n;show('numSim',num(S.n)+'轮')
 const bins=new Map();let one=0,multi=0;
 for(let i=0;i<S.n;i++){
  const q=sims[3*i+2],low=Math.min(sims[3*i],sims[3*i+1],q)
  one+=q<=cut;multi+=low<=cut;const b=Math.ceil(((useMin?low:q)-cut)/.01)
  bins.set(b,(bins.get(b)||0)+1)
 }
 const count=useMin?multi:one
 show('rate',fmt(100*count/S.n,2)+'%');show('count',num(S.n)+'轮中有'+num(count)+'轮不高于实测值')
 const xmax=Math.max(2.275,extent[1]+.014),xmin=Math.min(1.575,extent[0]-.014)
 const maxy=Math.max(8,Math.ceil(Math.max(...bins.values())*50/S.n)*2)
 const g=chart('random',xmin,xmax,0,maxy,seq(0,maxy,maxy>10?4:2),seq(1.6,xmax-.02,$('random').clientWidth<360?.2:.1),x=>fmt(x,1),v=>v+'%',35)
 const {X,Y,bottom,top}=g
 let z=''
 for(const [k,n] of bins){
  const hi=cut+.01*k,lo=hi-.01,h=n/S.n*100
  z+=`<rect data-mc="${k}" x="${X(lo)}" y="${Y(h)}" width="${Math.max(1,X(hi)-X(lo)-.65)}" height="${Math.max(.7,bottom-Y(h))}" fill="${k<=0?orange:teal}"/>`
 }
 z+=line(X(cut),top,X(cut),bottom,orange,1.5,'4 3')+label(X(cut)-6,top+11,'实测1.801','end','accent')
 g.put(z,'模拟的宽度比分布，纵轴为轮数占比')
 g.e.onpointermove=e=>{const x=e.clientX-g.e.getBoundingClientRect().left,k=Math.ceil(((x-g.l)/(g.r-g.l)*(xmax-xmin)+xmin-cut)*100),n=bins.get(k);if(!n){rmTip(g.e);return}
  tip(g.e,x,Y(100*n/S.n),`(${fmt(cut+(k-1)*.01,3)}, ${fmt(cut+k*.01,3)}]<br>${n}轮 · ${fmt(n/S.n*100,2)}%`)}
 g.e.onpointerleave=()=>rmTip(g.e)
 drawSample()
 strip('同一批模拟',`预先指定3号时，有${one}轮（${fmt(100*one/S.n,2)}%）达到实测低值。看完三颗再选最低时，有${multi}轮（${fmt(100*multi/S.n,2)}%）。本组与第二种选法一致。`)
}
function exportCSV(name,headers,arr){
 const s=[headers,...arr].map(r=>r.join(',')).join('\r\n')
 const url=URL.createObjectURL(new Blob(['\ufeff',s],{type:'text/csv;charset=utf-8'})),a=document.createElement('a')
 a.href=url;a.download='G5_'+name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
on('info',()=>{
 dialog('数据与计算方法',`<div class="infoGrid"><div><h3>01　原片与坐标</h3><p>2026年12月4日，3颗油滴各4段悬浮录像，10帧/秒。画面为原片固定区域的压缩预览，放大显示并增强对比度，标记来自经Tracker核对的轨迹。坐标与位移均以原始像素为单位，未用压缩预览重新定位。</p></div>
 <div><h3>02　位移分布</h3><p>每段取所有可配对的起点，扣除该段平均位移。四段离差平方和除以总自由度，再开方得宽度。直方图按1px分组，用于回看位移对应的两帧。宽度取自未分组的位移，与报告表3一致。</p></div>
 <div><h3>03　定位误差</h3><p>按报告表4，若相邻帧中亮度改变的像素不足10%，排除后一帧并保留原时间戳。由3号在0.5s和2s处的方差估计模型，用另外三个时距检验。改变s只影响预测线。</p></div>
 <div><h3>04　普通扩散模拟</h3><p>5万轮，每轮按12段原片帧数分别累加独立标准正态增量。随机种子20261214，每批250轮。回放使用同一组模拟结果和未舍入的实测阈值1.80110968…，单轮示例按类别各取12轮，轨迹缩略图每4帧取一点。“改变录像时长”使用新随机数独立模拟。</p></div></div>
 <div class="row line" style="padding-top:16px"><span>基础物理实验　G5组</span><button class="primary" id="allData">${ico('data')}导出7577个实测坐标</button></div>`)
 on('allData',()=>exportCSV('悬浮轨迹',['drop','clip','frame','t_s','x_px','y_px'],clips.flatMap(a=>a.x.map((v,i)=>[a.d,a.c,i,i/10,v,a.y[i]]))))
})
let timer
window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>!document.body.classList.contains("showtour")&&[drawTrack,drawDist,drawModel,drawSim][S.sc](),90)})
document.addEventListener('visibilitychange',()=>{if(document.hidden)halt()})



// Each trial simulates 12 independent trajectories. Four durations share their path prefixes.
// The 0.5s and 2s displacement variances use segment-specific means and pooled degrees of freedom.
function durationWorker(){
 self.onmessage=({data:o})=>{
  let [a,b,c,d]=o.seed
  function uniform(){
   const z=Math.imul(b,5),r=Math.imul((z<<7)|(z>>>25),9),t=b<<9;
   c^=a;d^=b;b^=c;a^=d;c^=t;d=(d<<11)|(d>>>21);
   return ((r>>>0)+.5)/4294967296
  }
  let spare=0,has=false;
  function normal(){
   if(has){has=false;return spare}
   let x,y,q;do{x=2*uniform()-1;y=2*uniform()-1;q=x*x+y*y}while(q>=1||q===0)
   const s=Math.sqrt(-2*Math.log(q)/q);has=true;spare=s*y;return x*s
  }
  const scales=[.5,1,2,4],ends=o.lengths.map(n=>scales.map(s=>Math.round((n-1)*s)+1))
  const pos=new Float64Array(Math.max(...ends.flat())+1),v=new Float64Array(16),best=new Float64Array(4),hits=[0,0,0,0]
  for(let t=1;t<=o.N;t++){
   best.fill(Infinity)
   for(let drop=0;drop<3;drop++){
    v.fill(0)
    for(let j=0;j<4;j++){
     const endsHere=ends[drop*4+j]
     let p=0,s5=0,s20=0,q5=0,q20=0,idx=0
     for(let i=1;i<endsHere[3];i++){
      p+=normal();pos[i]=p
      if(i>=5){const dx=p-pos[i-5];s5+=dx;q5+=dx*dx}
      if(i>=20){const dx=p-pos[i-20];s20+=dx;q20+=dx*dx}
      if(i===endsHere[idx]-1){
       v[idx]+=q5-s5*s5/(i-4);v[4+idx]+=i-5
       v[8+idx]+=q20-s20*s20/(i-19);v[12+idx]+=i-20;idx++
      }
     }
    }
    for(let k=0;k<4;k++)best[k]=Math.min(best[k],Math.sqrt(v[k+8]*v[k+4]/(v[k+12]*v[k])))
   }
   for(let k=0;k<4;k++)hits[k]+=best[k]<=o.cut
   if(t%100===0||t===o.N)postMessage({t,hits})
  }
 }
}
let labWorker=null,labURL=null,latest=null
function endExperiment(){
 if(labWorker){labWorker.terminate();labWorker=null}
 if(labURL)URL.revokeObjectURL(labURL);labURL=null
}
modal.addEventListener('close',endExperiment)
function lab(){
 dialog('如果每段录像再拍久一点？',`<div class="row" style="margin:15px 0"><span class="lab">现场模拟 · 三滴取最低</span><span class="muted minor">计算结果与报告的固定5万轮分开显示</span></div>
 <p>每轮按普通扩散生成12段轨迹，用同一批轨迹的不同长度比较。统计三颗油滴中至少一颗宽度比不高于实测值1.801的轮数。</p>
 <div id="labs"></div>
 <div class="bar"><label class="label" for="labN">模拟轮数</label><select class="smallselect" id="labN"><option value="2000">2,000</option><option value="5000">5,000</option><option value="10000">10,000</option></select><progress id="prog" value="0" max="2000"></progress><button class="primary" id="roll">开始模拟</button></div>
 <div class="row" style="margin-top:12px"><span class="minor muted" id="batch"></span><button class="datalink" id="saveLab">${ico('data')}导出本次结果</button></div>
 <p id="labNote" class="call"></p>`)
 function draw(){
  const {N,t,hits}=latest
  $('labs').innerHTML=['半段','原时长','两倍','四倍'].map((n,k)=>{
   const f=t?hits[k]/t*100:0
   return `<div class="testRow"><div><b>${n}</b><small>${['30–35s','60–69s','120–139s','240–277s'][k]}</small></div><div class="meter"><div style="width:${100*f/Math.max(20,...hits.map(n=>n*100/Math.max(1,t)))}%;background:${k===1?orange:teal}"></div></div><span class="mono">${t?num(hits[k])+'轮':'—'}</span><b class="mono">${t?fmt(f,2)+'%':'—'}</b></div>`
  }).join('')
  $('prog').value=t;$('prog').max=N;
  show('batch',`已完成 ${num(t)} / ${num(N)}轮 · 每段均按10帧/秒模拟`)
  $('saveLab').disabled=t===0;
  show('labNote',t===N?`这批模拟中，原时长有${hits[1]}轮达到低值，四倍时长有${hits[3]}轮。${hits[3]===0?'本次没有抽到这种低值，仍有可能出现。':'每次重做会得到略有不同的频率。'}`:'同一轮先观察半段，再延长至原时长、两倍和四倍。油滴数、时间间隔和选取规则保持相同。')
 }
 function start(){
  if(labWorker){endExperiment();show('roll','重新模拟');$('labN').disabled=false;show('labNote','模拟已停止。表中只统计已完成的轮次。');return}
  latest={N:+$('labN').value,t:0,hits:[0,0,0,0],seed:Array.from(crypto.getRandomValues(new Uint32Array(4)))}
  draw()
  const job={N:latest.N,seed:latest.seed,lengths:clips.map(c=>c.x.length),cut}
  const finish=()=>{endExperiment();show('roll','再做一批');$('labN').disabled=false}
  try{
   labURL=URL.createObjectURL(new Blob(['('+durationWorker.toString()+')()'],{type:'application/javascript'}))
   labWorker=new Worker(labURL);show('roll','停止模拟');$('labN').disabled=true
   labWorker.onmessage=e=>{Object.assign(latest,e.data);draw();if(e.data.t>=latest.N)finish()}
   labWorker.onerror=()=>{finish();show('labNote','浏览器未能运行模拟。可在Chrome或Edge中打开此文件。')}
   labWorker.postMessage(job)
  }catch(err){finish();show('labNote','浏览器未能运行模拟。可在Chrome或Edge中打开此文件。')}
 }
 on('roll',start)
 on('saveLab',()=>exportCSV('模拟时长对照',['时长倍数','轮数','低值次数','出现比例','实测阈值','xoshiro128ss状态1','状态2','状态3','状态4'],[.5,1,2,4].map((k,i)=>[k,latest.t,latest.hits[i],latest.hits[i]/latest.t,cut,...latest.seed])))
 start()
}
