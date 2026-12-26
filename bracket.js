// Bracket tab for Phonkdle. Load after the main script in index.html.
(()=>{
  const box=document.createElement('div');box.id='bracket';box.className='hid';$('.app').appendChild(box);
  document.head.insertAdjacentHTML('beforeend',`<style>
  .bt{display:flex;gap:24px}
  .bc{flex:none;width:200px;display:flex;flex-direction:column}
  .bg{flex:1;display:flex;flex-direction:column}
  .bx{flex:1 0 auto;flex-basis:0;min-height:52px;display:flex;align-items:center;position:relative}
  .bm{width:100%;min-width:0;border:1px solid var(--line);border-radius:8px;background:var(--bg2)}
  .bc:not(:last-child) .bx:nth-child(odd):not(:last-child)::after,.bc:not(:last-child) .bx:nth-child(even)::after{content:"";position:absolute;left:100%;width:12px;height:50%;border-right:2px solid var(--acc2)}
  .bc:not(:last-child) .bx:nth-child(odd):not(:last-child)::after{top:calc(50% - 1px);border-top:2px solid var(--acc2)}
  .bc:not(:last-child) .bx:nth-child(even)::after{bottom:calc(50% - 1px);border-bottom:2px solid var(--acc2)}
  .bc:not(:first-child) .bx::before{content:"";position:absolute;right:100%;top:calc(50% - 1px);width:12px;border-top:2px solid var(--acc2)}
  .bc:last-child .bx::before{width:24px}
  </style>`);
  const snd=new Audio();let data=null,seen='',tab='vote',extra=[];
  fetch('clips/bracket-extra.json',{cache:'no-cache'}).then(r=>r.ok?r.json():[]).then(x=>{extra=x;if(data&&mode==='bracket')draw()}).catch(()=>{});
  const all=()=>[...new Map([...songs,...extra].map(s=>[s.title,s])).values()];
  // music player with seek and volume
  const pl=document.createElement('div');pl.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:40;background:#10061a;border-top:1px solid var(--acc);padding:10px 14px';pl.className='hid';
  pl.innerHTML='<div style="max-width:560px;margin:auto"><div class="row" style="align-items:center;flex-wrap:nowrap"><button id="bpp" style="flex:none">▶</button><b id="bpt" style="min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis"></b><button id="bpx" style="flex:none">✕</button></div><label class="row" style="flex-wrap:nowrap"><small style="flex:none;width:80px" id="bptime">0:00</small><input type="range" id="bps" min="0" max="1000" value="0" aria-label="Seek"></label><label class="row" style="flex-wrap:nowrap"><small style="flex:none;width:80px">Volume</small><input type="range" id="bpv" min="0" max="100" value="80" aria-label="Volume"></label></div>';
  document.body.appendChild(pl);snd.volume=.8;
  const close=()=>{snd.pause();pl.classList.add('hid');box.style.paddingBottom=''};
  $('#bpx').onclick=close;$('#bpp').onclick=()=>snd.paused?snd.play():snd.pause();
  $('#bpv').oninput=e=>snd.volume=e.target.value/100;
  $('#bps').oninput=e=>{if(snd.duration)snd.currentTime=snd.duration*e.target.value/1000};
  snd.onplay=snd.onpause=()=>$('#bpp').textContent=snd.paused?'▶':'❚❚';
  snd.ontimeupdate=snd.onloadedmetadata=()=>{$('#bps').value=snd.duration?snd.currentTime/snd.duration*1000:0;$('#bptime').textContent=mmss(snd.currentTime)+' / '+mmss(snd.duration)};
  const listen=s=>{snd.src='clips/'+s.full;$('#bpt').textContent=s.title;pl.classList.remove('hid');box.style.paddingBottom='160px';snd.play().catch(()=>toast('Tap play to start'))};
  // pick up round changes while the tab is open
  setInterval(async()=>{if(mode!=='bracket'||!data||!data.bracket)return;try{const d=await api('/bracket');if(d.bracket?.round!==data.bracket.round){data=d;draw()}}catch(e){}},30000);
  const oModes=renderModes,oSet=setMode,oBar=renderBar;
  renderModes=()=>{oModes();const m=$('#modes');if(m.classList.contains('hid'))return;
    const b=document.createElement('button');b.textContent='🏆 Bracket';b.className=mode==='bracket'?'on':'';b.onclick=()=>setMode('bracket');m.appendChild(b)};
  setMode=m=>{if(m!=='bracket')close();if(m==='bracket'){au.pause();stop()}oSet(m);box.classList.toggle('hid',m!=='bracket');if(m==='bracket')load()};
  renderBar=()=>{oBar();const t=sess?sess.token:'';if(t!==seen){seen=t;if(mode==='bracket')load()}};
  const myId=()=>{try{return JSON.parse(new TextDecoder().decode(unb(sess.token.split('.')[0]))).uid}catch(e){return''}};
  const unb=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  async function api(path,body){
    const r=await fetch(apiBase()+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...authH()},body:body&&JSON.stringify(body)});
    if(r.status===401){signOut();throw new Error('Sign in again')}
    const j=await r.json();if(!r.ok)throw new Error(j.error);return j}
  async function load(){
    box.innerHTML='<div class="card mut">Loading bracket…</div>';
    try{data=await api('/bracket');draw()}catch(e){box.innerHTML=`<div class="card">Couldn’t load the bracket (${esc(e.message)}).</div>`}}
  const act=async(path,body)=>{try{data=await api(path,body);draw()}catch(e){toast(e.message);load()}};
  const find=t=>all().find(s=>s.title===t)||{title:t};
  function draw(){
    const b=data.bracket;
    if(!sess){box.innerHTML=`<div class="card reveal"><h2>Sign in to vote</h2><div id="gbtn">${gWidget()}</div></div>`;return mountG(box)}
    if(!b){if(data.admin)return seed();box.innerHTML=`<div class="card">The bracket hasn’t started yet.<p class="mut">Your ID: ${esc(myId())}</p></div>`;return}
    if(b.slots.length===1&&tab!=='tree'){const s=find(b.titles[b.slots[0]]);box.innerHTML=`<div class="card reveal"><h2>🏆 Winner</h2>${thumb(s)}<div class="t">${esc(s.title)}</div><button id="see">See full bracket</button></div>${data.admin?'<button id="reset">Reset bracket</button>':''}`;$('#see').onclick=()=>{tab='tree';draw()};if(data.admin)$('#reset').onclick=reset;return}
    const tabs=`<div class="tabs"><button class="tab ${tab==='vote'?'on':''}" data-tab="vote">Vote</button><button class="tab ${tab==='tree'?'on':''}" data-tab="tree">Full bracket</button></div>`;
    const wire=()=>box.querySelectorAll('[data-tab]').forEach(e=>e.onclick=()=>{tab=e.dataset.tab;draw()});
    if(tab==='tree'){box.innerHTML=tabs+tree();wire();return}
    let h=tabs+`<div class="card"><h2>Round ${b.round}</h2><p class="mut">Tap a cover to vote. You can change it until the round closes.</p>`;
    for(let i=0;i<b.slots.length;i+=2){
      const pair=[b.slots[i],b.slots[i+1]],m=i/2;if(pair.includes(-1))continue;
      h+='<div class="row" style="margin-top:18px;flex-wrap:nowrap">'+pair.map(p=>{const s=find(b.titles[p]);
        return `<div style="min-width:0;text-align:center"><button class="cv ${data.mine[m]===p?'ok':''}" style="width:100%" data-m="${m}" data-p="${p}">${s.cover?`<img src="clips/${s.cover}" alt="Vote">`:'Vote'}</button><div style="font-size:13px">#${p+1} ${esc(s.title)}</div>${s.full?`<button data-play="${p}">🎧 Listen</button>`:''}</div>`}).join('')+'</div>';
    }
    box.innerHTML=h+'</div>'+(data.admin?'<button class="pri" id="close">Close round</button> <button id="reset">Reset bracket</button>':'');
    box.querySelectorAll('.cv').forEach(e=>e.onclick=()=>act('/bracket/vote',{round:b.round,m:+e.dataset.m,pick:+e.dataset.p}));
    box.querySelectorAll('[data-play]').forEach(e=>e.onclick=()=>listen(find(b.titles[+e.dataset.play])));
    wire();
    if(data.admin){$('#close').onclick=()=>{if(confirm('Close this round? Ties go to the higher seed.'))act('/bracket/close',{round:b.round})};
      $('#reset').onclick=reset}
  }
  const reset=()=>{if(confirm('Delete the bracket and ALL votes? This cannot be undone.'))act('/bracket/reset',{})};
  function tree(){
    const b=data.bracket,H=data.history;
    if(!H)return '<div class="card">Update the Worker to see the full bracket.</div>';
    const rounds=Math.log2(H[0].length),cols=[];
    for(let r=0;r<=rounds;r++){const s=H[r],len=H[0].length>>r,games=[];
      for(let i=0;i<len;i+=Math.min(2,len)){
        const rows=(len===1?[0]:[i,i+1]).map(k=>{const p=s?s[k]:undefined,won=p>=0&&H[r+1]&&H[r+1][k>>1]===p;
          return `<div style="padding:3px 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;${won?'color:var(--ok);font-weight:700':''}">${p===undefined?'—':p<0?'<span class="mut">bye</span>':'#'+(p+1)+' '+esc(b.titles[p])}</div>`});
        games.push(`<div class="bx"><div class="bm">${rows.join('')}</div></div>`)}
      const name=r===rounds?'Winner':r===rounds-1?'Final':r===rounds-2?'Semifinals':'Round '+(r+1);
      cols.push(`<div class="bc"><b>${name}</b><div class="bg">${games.join('')}</div></div>`)}
    return `<div class="card" style="overflow:auto;max-height:75vh;font-size:12px"><div class="bt">${cols.join('')}</div></div>`;
  }
  // shrink a picture to 16x16 so covers can be compared with the tier list crops
  const sig=src=>new Promise(res=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=c.height=16;const x=c.getContext('2d');x.drawImage(i,0,0,16,16);res(x.getImageData(0,0,16,16).data)};i.onerror=()=>res(null);i.src=src});
  async function seed(){
    box.innerHTML=`<div class="card"><h2>Start a tournament</h2><p class="mut">Paste a seed code, or build the seeding from your old tier list.</p><textarea id="code" placeholder="PB1.…"></textarea><div class="row" style="margin-top:10px"><button class="pri" id="use">Start from code</button><button id="old">Use old tier list</button></div></div>`;
    $('#old').onclick=fromTiers;
    $('#use').onclick=()=>{let titles;
      try{const c=$('#code').value.replace(/\s/g,'');if(!c.startsWith('PB1.'))throw 0;titles=JSON.parse(new TextDecoder().decode(unb(c.slice(4))))}catch(e){return toast('That seed code is incomplete or invalid.')}
      const known=new Map(all().map(s=>[norm(s.title),s.title])),missing=titles.filter(t=>!known.has(norm(t)));
      if(missing.length)return alert(missing.length+' songs are not on the site:\n'+missing.join('\n'));
      const t=[...new Set(titles.map(x=>known.get(norm(x))))];
      if(confirm('Start a tournament with '+t.length+' songs?'))act('/bracket/start',{titles:t})};
  }
  async function fromTiers(){
    box.innerHTML='<div class="card">Matching covers to your tier list…</div>';
    const crops=await Promise.all(Array.from({length:92},(_,i)=>sig(`bracket-covers/${i+1}.png`)));
    const list=[...new Map(songs.map(s=>[s.title,s])).values()];
    for(const s of list){const a=s.cover&&await sig('clips/'+s.cover);let best=1e9,pos=0;
      if(a)crops.forEach((c,i)=>{if(!c)return;let d=0;for(let k=0;k<a.length;k++)d+=Math.abs(a[k]-c[k]);if(d<best){best=d;pos=i+1}});
      s.pos=pos;s.bad=best/1024>25}
    list.sort((a,b)=>b.bad-a.bad||a.pos-b.pos);
    box.innerHTML=`<div class="card"><h2>Check the seeding</h2><p class="mut">The number is the song’s place on your tier list (1 = first in S, 92 = last in D). Check rows marked ⚠. Use 0 to leave a song out.</p><p id="cnt"></p>${list.map((s,i)=>`<div class="songrow" style="cursor:default">${thumb(s)}<div><b>${s.bad?'⚠ ':''}${esc(s.title)}</b>${s.pos?`<img src="bracket-covers/${s.pos}.png" style="width:32px;height:32px" id="t${i}" alt="tier list match">`:''}</div><input type="number" min="0" max="92" value="${s.pos}" data-i="${i}" style="width:76px"></div>`).join('')}<button class="pri" id="go" style="margin-top:14px">Start bracket</button></div>`;
    const count=()=>$('#cnt').textContent=list.filter(s=>s.pos>0).length+' songs entered';count();
    box.querySelectorAll('input').forEach(e=>e.oninput=()=>{const i=+e.dataset.i;list[i].pos=+e.value;const t=$('#t'+i);if(t&&+e.value)t.src=`bracket-covers/${+e.value}.png`;count()});
    $('#go').onclick=()=>act('/bracket/start',{titles:list.filter(s=>s.pos>0).sort((a,b)=>a.pos-b.pos).map(s=>s.title)});
  }
  renderModes();
  })();
  