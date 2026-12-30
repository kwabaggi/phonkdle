#!/usr/bin/env python3
"""
Fixes the NaN score bug (and the double-click bugs behind it) in your existing index.html.

Usage:   python3 fix_index.py index.html
It keeps a backup (index.html.bak) and leaves everything else in your file alone
(bracket.js, your volume control, your GCID and API settings, ...).
Safe to run twice: it says so if the fixes are already in.
"""
import shutil, sys

path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()

if 'const sumPts=' in src:
    sys.exit('Already patched, nothing to do.')

EDITS = [
 # 1. helpers: numbers can never be NaN/undefined
 ("const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');",
  "const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');\n"
  "const num=x=>Number.isFinite(+x)?+x:0; // a missing/invalid score counts as 0, never NaN\n"
  "const sumPts=p=>Object.values(p||{}).reduce((a,b)=>a+num(b),0);\n"
  "function nextStage(ms){busy=1;setTimeout(()=>{busy=0;skipStage()},ms)} // ignore clicks during the pause before the next round"),

 # 2. totals
 ("const total=Object.values(g.pts).reduce((a,b)=>a+b,0),s=g.song,late=isArch();",
  "const total=sumPts(g.pts),s=g.song,late=isArch();"),
 ("const total=Object.values(g.pts).reduce((a,b)=>a+b,0),day=curDay,late=isArch();",
  "const total=sumPts(g.pts),day=curDay,late=isArch();"),

 # 3. a broken score saved earlier is repaired the next time the results screen opens
 ("if(!h.some(x=>x.day===day)){h.push(entry);h.sort((a,b)=>b.day-a.day);lset(h)}",
  "const hi=h.findIndex(x=>x.day===day);\n"
  "  if(hi<0){h.push(entry);h.sort((a,b)=>b.day-a.day);lset(h)}else if(h[hi].pts!==total){h[hi]=entry;lset(h)}"),
 ("const lget=()=>{try{return JSON.parse(localStorage.getItem('phonkdle:hist'))||[]}catch(e){return[]}};",
  "const lget=()=>{try{return(JSON.parse(localStorage.getItem('phonkdle:hist'))||[]).map(x=>({...x,pts:num(x.pts)}))}catch(e){return[]}};"),

 # 4. never wrap around to the first round
 ("function skipStage(){stop();const i=g.stages.indexOf(g.stage);",
  "function skipStage(){if(g.stage==='main'||g.stage==='end')return;stop();const i=g.stages.indexOf(g.stage);"),

 # 5. cover round
 ("document.querySelectorAll('.cv').forEach(b=>b.onclick=()=>{const i=+b.dataset.i;\n"
  "    if(g.copts[i]===g.song.cover){b.classList.add('ok');celebrate(false);g.pts.cover=COVP[g.cwrong.length];g.log.push(['Cover',g.cwrong.length?'2nd try':'1st try',g.pts.cover]);setTimeout(skipStage,700)}\n"
  "    else{g.cwrong.push(i);if(g.cwrong.length>=2){g.pts.cover=0;g.log.push(['Cover','✗',0]);b.classList.add('bad');setTimeout(skipStage,700)}else bonus()}});",
  "document.querySelectorAll('.cv').forEach(b=>b.onclick=()=>{if(busy)return;const i=+b.dataset.i;\n"
  "    if(g.copts[i]===g.song.cover){b.classList.add('ok');celebrate(false);g.pts.cover=num(COVP[g.cwrong.length]);g.log.push(['Cover',g.cwrong.length?'2nd try':'1st try',g.pts.cover]);nextStage(700)}\n"
  "    else{g.cwrong.push(i);if(g.cwrong.length>=2){g.pts.cover=0;g.log.push(['Cover','✗',0]);b.classList.add('bad');nextStage(700)}else bonus()}});"),

 # 6. artist round
 ("document.querySelectorAll('.opt').forEach(b=>b.onclick=()=>{const i=+b.dataset.i;\n"
  "    if(g.opts[i]===g.song.artist){b.classList.add('ok');celebrate(false);g.pts.artist=ARTP[g.wrong.length];g.log.push(['Artist',g.wrong.length?'2nd try':'1st try',g.pts.artist]);setTimeout(skipStage,700)}\n"
  "    else{g.wrong.push(i);if(g.wrong.length>=2){g.pts.artist=0;g.log.push(['Artist','✗',0]);b.classList.add('bad');setTimeout(skipStage,700)}else bonus()}});",
  "document.querySelectorAll('.opt').forEach(b=>b.onclick=()=>{if(busy)return;const i=+b.dataset.i;\n"
  "    if(g.opts[i]===g.song.artist){b.classList.add('ok');celebrate(false);g.pts.artist=num(ARTP[g.wrong.length]);g.log.push(['Artist',g.wrong.length?'2nd try':'1st try',g.pts.artist]);nextStage(700)}\n"
  "    else{g.wrong.push(i);if(g.wrong.length>=2){g.pts.artist=0;g.log.push(['Artist','✗',0]);b.classList.add('bad');nextStage(700)}else bonus()}});"),

 # 7. give up / release / BPM / first round
 ("$('#gv').onclick=()=>{g.pts[st]=0;", "$('#gv').onclick=()=>{if(busy)return;g.pts[st]=0;"),
 ("$('#ok').onclick=()=>{const v=+inp.value;if(!v)return;", "$('#ok').onclick=()=>{if(busy)return;const v=+inp.value;if(!v)return;"),
 ("g.pts[st]=(isY?YEARP:BPMP)[g.tries-1];", "g.pts[st]=num((isY?YEARP:BPMP)[g.tries-1]);"),
 ("g.pts.song=SONGP[g.n];", "g.pts.song=num(SONGP[g.n]);"),

 # 8. never send a broken score to the leaderboard
 ("const go=async()=>{const v=$('#nm').value.trim();if(!v)return;const b=$('#sn');b.disabled=true;",
  "const go=async()=>{const v=$('#nm').value.trim();if(!v)return;if(!Number.isFinite(total)){$('#lbm').textContent='Score error. Reload the page and try again.';return}const b=$('#sn');b.disabled=true;"),
]

out = src
missing = []
for old, new in EDITS:
    n = out.count(old)
    if n != 1:
        missing.append((n, old[:70].replace('\n', ' ')))
    else:
        out = out.replace(old, new)

if missing:
    print('Could not apply these edits (your file differs from what I expected):')
    for n, o in missing:
        print(f'  found {n} times: {o}...')
    sys.exit('Nothing was changed. Send me the message above and I will adjust the patch.')

shutil.copy(path, path + '.bak')
open(path, 'w', encoding='utf-8').write(out)
print(f'Patched {path} ({len(EDITS)} fixes applied). Backup saved as {path}.bak')