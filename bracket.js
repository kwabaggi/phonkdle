// Bracket tab for Phonkdle. Load after the main script in index.html.
(()=>{
  const box=document.createElement('div');box.id='bracket';box.className='hid';$('.app').appendChild(box);
  const snd=new Audio();let data=null,seen='';
  const oModes=renderModes,oSet=setMode,oBar=renderBar;
  renderModes=()=>{oModes();const m=$('#modes');if(m.classList.contains('hid'))return;
    const b=document.createElement('button');b.textContent='🏆 Bracket';b.className=mode==='bracket'?'on':'';b.onclick=()=>setMode('bracket');m.appendChild(b)};
  setMode=m=>{snd.pause();if(m==='bracket'){au.pause();stop()}oSet(m);box.classList.toggle('hid',m!=='bracket');if(m==='bracket')load()};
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
  const find=t=>songs.find(s=>s.title===t)||{title:t};
  function draw(){
    const b=data.bracket;
    if(!sess){box.innerHTML=`<div class="card reveal"><h2>Sign in to vote</h2><div id="gbtn">${gWidget()}</div></div>`;return mountG(box)}
    if(!b){if(data.admin)return seed();box.innerHTML=`<div class="card">The bracket hasn’t started yet.<p class="mut">Your ID: ${esc(myId())}</p></div>`;return}
    if(b.slots.length===1){const s=find(b.titles[b.slots[0]]);box.innerHTML=`<div class="card reveal"><h2>🏆 Winner</h2>${thumb(s)}<div class="t">${esc(s.title)}</div></div>`;return}
    let h=`<div class="card"><h2>Round ${b.round}</h2><p class="mut">Tap a cover to vote. You can change it until the round closes.</p>`;
    for(let i=0;i<b.slots.length;i+=2){
      const pair=[b.slots[i],b.slots[i+1]],m=i/2;if(pair.includes(-1))continue;
      h+='<div class="row" style="margin-top:18px;flex-wrap:nowrap">'+pair.map(p=>{const s=find(b.titles[p]),n=(data.counts.find(c=>c.m===m&&c.pick===p)||{}).n||0;
        return `<div style="min-width:0;text-align:center"><button class="cv ${data.mine[m]===p?'ok':''}" style="width:100%" data-m="${m}" data-p="${p}">${s.cover?`<img src="clips/${s.cover}" alt="Vote">`:'Vote'}</button><div style="font-size:13px">#${p+1} ${esc(s.title)}</div><div class="mut">${n} vote${n===1?'':'s'}</div>${s.full?`<button data-play="${esc(s.full)}">▶ / ❚❚</button>`:''}</div>`}).join('')+'</div>';
    }
    box.innerHTML=h+'</div>'+(data.admin?'<button class="pri" id="close">Close round</button> <button id="reset">Reset bracket</button>':'');
    box.querySelectorAll('.cv').forEach(e=>e.onclick=()=>act('/bracket/vote',{round:b.round,m:+e.dataset.m,pick:+e.dataset.p}));
    box.querySelectorAll('[data-play]').forEach(e=>e.onclick=()=>{const u=new URL('clips/'+e.dataset.play,location.href).href;
      if(snd.src===u&&!snd.paused)return snd.pause();if(snd.src!==u)snd.src=u;snd.play()});
    if(data.admin){$('#close').onclick=()=>{if(confirm('Close this round? Ties go to the higher seed.'))act('/bracket/close',{round:b.round})};
      $('#reset').onclick=()=>{if(confirm('Delete the bracket and ALL votes?'))act('/bracket/reset',{})}}
  }
  // shrink a picture to 16x16 so covers can be compared with the tier list crops
  const sig=src=>new Promise(res=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=c.height=16;const x=c.getContext('2d');x.drawImage(i,0,0,16,16);res(x.getImageData(0,0,16,16).data)};i.onerror=()=>res(null);i.src=src});
  async function seed(){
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
  