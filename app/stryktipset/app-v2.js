(() => {
  'use strict';

  const PRODUCTS=['Stryktipset','Europatipset'];
  const SIGNS=['1','X','2'];
  const STORAGE_KEY='tips-reduceraren-v2';
  const LEGACY_KEY='stryktips-reduceraren-v1';
  const FOLD_KEY='tips-reduceraren-open-sections';
  const THEME_KEY='tips-reduceraren-theme';
  const MAX_ROWS=500;
  const DEFAULT_WEIGHT=3,MIN_WEIGHT=1,MAX_WEIGHT=5;
  const weightLabel=value=>value.toFixed(1).replace('.',',')+'×';
  const POOL_SIZE=12000;
  // Columns in the row distribution chart, from most to least likely.
  // Expected number of winning favourites: thirds of 170 finished rounds, November 2025 to December 2026.
  const HARD_BELOW=6.35,EASY_FROM=6.7;
  const COLUMNS=10,COLUMN_POOL=POOL_SIZE/COLUMNS;
  // Share of the turnover that goes to 13 rätt (checked against finished rounds).
  const TOP_PRIZE_SHARE={Stryktipset:.26,Europatipset:.2535};
  const $=id=>document.getElementById(id);
  const format=n=>new Intl.NumberFormat('sv-SE').format(n);
  const todayStamp=()=>{const date=new Date(),pad=n=>String(n).padStart(2,'0');return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`};
  const id=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);

  function newProduct(){
    return {
      matches:Array.from({length:13},()=>({name:'',signs:[],weights:{}})),
      global:{'1':{min:0,max:13},'X':{min:0,max:13},'2':{min:0,max:13}},
      rules:[],spread:null,target:'',drawNumber:null
    };
  }
  // An empty field is not 0.
  const limitValue=value=>value===''||value==null?NaN:Number(value);
  function numberInRange(value,fallback,min,max){const n=limitValue(value);return Number.isInteger(n)&&n>=min&&n<=max?n:fallback}
  function normalizeRuleMatches(raw){
    if(Array.isArray(raw))return [...new Set(raw.map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=13))].sort((a,b)=>a-b);
    if(typeof raw==='string'){try{return parseMatches(raw).map(i=>i+1)}catch{return []}}
    return [];
  }
  function normalizeProduct(raw){
    if(!raw||!Array.isArray(raw.matches)||raw.matches.length!==13)throw Error('Upplägget måste ha 13 matcher.');
    const matches=raw.matches.map(m=>{
      const signs=SIGNS.filter(s=>Array.isArray(m?.signs)&&m.signs.includes(s));
      const weights={};
      for(const sign of signs){
        const raw=Array.isArray(m?.weights)?m.weights.includes(sign)?DEFAULT_WEIGHT:null:m?.weights?.[sign];
        if(raw!=null&&Number.isFinite(Number(raw)))weights[sign]=Math.round(Math.max(MIN_WEIGHT,Math.min(MAX_WEIGHT,Number(raw)))*10)/10;
      }
      return {name:String(m?.name||'').slice(0,100),signs,weights};
    });
    const global={};for(const s of SIGNS){const r=raw.global?.[s]||{};global[s]={min:numberInRange(r.min,0,0,13),max:numberInRange(r.max,13,0,13)}}
    const rules=(Array.isArray(raw.rules)?raw.rules:[]).slice(0,50).map(r=>({id:String(r.id||id()),name:String(r.name||'Egen regel').slice(0,80),matches:normalizeRuleMatches(r.matches),signs:SIGNS.filter(s=>Array.isArray(r.signs)&&r.signs.includes(s)),min:numberInRange(r.min,0,0,13),max:numberInRange(r.max,13,0,13)}));
    const spread=Array.isArray(raw.spread)&&raw.spread.length===COLUMNS&&raw.spread.every(v=>Number.isFinite(v)&&v>=0&&v<=100)?raw.spread.slice():null;
    return {matches,global,rules,spread,target:raw.target===''?'':Math.min(MAX_ROWS,numberInRange(raw.target,40,1,10000)),drawNumber:raw.drawNumber!=null&&Number.isInteger(Number(raw.drawNumber))?Number(raw.drawNumber):null};
  }
  function normalizeState(raw){
    if(raw?.products){return {activeProduct:PRODUCTS.includes(raw.activeProduct)?raw.activeProduct:PRODUCTS[0],products:Object.fromEntries(PRODUCTS.map(name=>[name,raw.products[name]?normalizeProduct(raw.products[name]):newProduct()]))}}
    return {activeProduct:PRODUCTS[0],products:{Stryktipset:normalizeProduct(raw),Europatipset:newProduct()}};
  }
  function readState(){
    try{const raw=localStorage.getItem(STORAGE_KEY);if(raw)return normalizeState(JSON.parse(raw))}catch{}
    try{const raw=localStorage.getItem(LEGACY_KEY);if(raw)return normalizeState(JSON.parse(raw))}catch{}
    return {activeProduct:PRODUCTS[0],products:{Stryktipset:newProduct(),Europatipset:newProduct()}};
  }
  let app=readState();
  let fixtures={};
  let fixtureStatus='loading';
  let result=null,busy=false,runId=0;
  // True once rows were made for the coupon on screen, also after a change has made them out of date.
  let madeRows=false,lastRows=null;
  // Below this width Systemöversikt is a bar fixed to the bottom of the screen (see dock.css).
  const dockView=matchMedia('(max-width:950px)');
  const current=()=>app.products[app.activeProduct];
  function persist(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(app))}catch{}}
  function status(message,kind=''){const el=$('status');const show=Boolean(message)&&(kind==='error'||kind==='note'||busy);el.textContent=show?message:'';el.className='status'+(kind?' '+kind:'');el.hidden=!show}
  function invalidate(message='Inställningarna har ändrats. Skapa rader igen.',forget=false){
    if(busy)runId++;
    result=null;if(forget){madeRows=false;lastRows=null;clearDistribution()}else fadeDistribution();renderSpread();$('download').disabled=true;$('svenska-spel-link').classList.remove('ready');
    $('eligible').textContent='—';$('guarantee').textContent='—';
    $('preview').textContent='Inga rader skapade ännu.';
    status(message);persist();updateDock();updateFolds();
  }
  // The page may be left open past the closing time: then the coupon is put away and old rows can't be downloaded.
  let shownClosed=false;
  function checkClosed(){
    const closed=roundClosed();
    if(closed!==shownClosed){if(closed)invalidate('',true);renderAll()}
    return closed;
  }
  const matchesLeft=()=>roundClosed()?0:current().matches.filter(m=>!m.signs.length).length;
  function setDockOpen(open){
    $('overview').classList.toggle('open',open);
    $('dock-toggle').setAttribute('aria-expanded',String(open));
    $('dock-toggle-text').textContent=open?'STÄNG':'LÄMNA IN';
  }
  function updateDock(){
    const left=dockView.matches?matchesLeft():0,again=dockView.matches&&madeRows;
    const overview=$('overview');
    overview.classList.toggle('needs-signs',left>0);
    overview.classList.toggle('has-rows',madeRows);
    document.documentElement.classList.toggle('no-round',roundClosed());
    $('generate').disabled=busy||roundClosed();
    if(!madeRows)setDockOpen(false);
    $('generate-text').textContent=left?`${left} ${left===1?'MATCH':'MATCHER'} KVAR`:dockView.matches&&busy?'SKAPAR …':again?'SKAPA OM':'SKAPA RADER';
    $('generate-icon').textContent=again?'refresh':'play_arrow';
    $('generate-icon').hidden=left>0||(dockView.matches&&busy);
  }
  // Begränsningar and Egna regler can be folded on small screens. The heading always tells what is active.
  let openFolds=[];
  try{const saved=JSON.parse(localStorage.getItem(FOLD_KEY));if(Array.isArray(saved))openFolds=saved}catch{}
  const rangeText=(min,max)=>min===max?String(min):min>0&&max<13?`${min}–${max}`:min>0?'minst '+min:'högst '+max;
  function foldSummary(key){
    if(key==='rules'){const count=current().rules.length;return count?count+(count===1?' regel':' regler'):''}
    const active=SIGNS.filter(s=>limitValue(current().global[s].min)>0||limitValue(current().global[s].max)<13);
    if(active.length!==1)return active.length?active.length+' aktiva':'';
    const {min,max}=current().global[active[0]];
    return {'1':'Ettor','X':'Kryss','2':'Tvåor'}[active[0]]+' '+rangeText(Number(min),Number(max));
  }
  function setFold(section,open){
    section.classList.toggle('unfolded',open);
    section.querySelector('.fold-toggle').setAttribute('aria-expanded',String(open));
  }
  function updateFolds(){
    document.querySelectorAll('.foldable').forEach(section=>{
      const text=foldSummary(section.dataset.fold);
      section.querySelector('.fold-summary').textContent=text||'Inga';
      section.classList.toggle('has-active',Boolean(text));
    });
  }
  // Shows the rules behind an error, without changing what the user has chosen to keep open.
  function revealFolds(keys){
    if(!dockView.matches)return;
    const sections=[...document.querySelectorAll('.foldable')].filter(section=>keys.includes(section.dataset.fold));
    sections.forEach(section=>setFold(section,true));
    sections[0]?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
  }
  function showNextMatchLeft(){
    const row=$('match-list').querySelectorAll('.match-row')[current().matches.findIndex(m=>!m.signs.length)];
    if(!row)return;
    const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
    row.scrollIntoView({block:'center',behavior:calm?'auto':'smooth'});
    row.classList.remove('pointed-out');void row.offsetWidth;row.classList.add('pointed-out');
    row.querySelector('.pick')?.focus({preventScroll:true});
  }

  function renderHeader(){
    document.documentElement.dataset.product=app.activeProduct==='Europatipset'?'europatipset':'stryktipset';
    $('svenska-spel-link').href='https://spela.svenskaspel.se/'+(app.activeProduct==='Europatipset'?'europatipset':'stryktipset')+'/externa-systemspel';
    document.querySelectorAll('[data-product]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.product===app.activeProduct)));
    $('target').value=current().target;
    $('target-picker').value=String(current().target);
    renderFixtureInfo();
  }
  function renderFixtureInfo(){
    const bar=document.querySelector('.fixture-bar');
    const fixture=fixtures[app.activeProduct];
    const saved=current();
    if(!fixture){$('fixture-info').textContent=fixtureStatus==='error'?'Kunde inte läsa matchfilen. Kontrollera matchnamnen innan spel.':'Hämtar matchlistan …';bar.classList.toggle('error',fixtureStatus==='error');return}
    const close=new Date(fixture.regCloseTime);
    const closeText=Number.isNaN(close.getTime())?'okänt':new Intl.DateTimeFormat('sv-SE',{dateStyle:'medium',timeStyle:'short'}).format(close);
    const updated=new Date(fixture.fetchedAt);
    const updateText=Number.isNaN(updated.getTime())?'okänt':new Intl.DateTimeFormat('sv-SE',{dateStyle:'medium',timeStyle:'short'}).format(updated);
    let message=`Omgång ${fixture.drawNumber} · spelstopp ${closeText} · matchfil ${updateText}.`;
    if(close.getTime()<Date.now())message=`Omgång ${fixture.drawNumber} stängde ${closeText}. Ingen ny omgång är öppen just nu.`;
    if(fixtureStatus==='error')message+=' Senaste kontrollen misslyckades.';
    if(saved.drawNumber!==fixture.drawNumber)message+=' Dina sparade matchnamn visas.';
    $('fixture-info').textContent=message;
    bar.classList.toggle('error',close.getTime()<Date.now()||fixtureStatus==='error');
  }
  function applyFixtures(data){
    if(!data||typeof data.products!=='object')throw Error('Matchfilen har fel format.');
    const incoming={};
    for(const name of PRODUCTS){
      const fixture=data.products[name];
      if(!fixture||!Number.isInteger(fixture.drawNumber)||!Array.isArray(fixture.names)||fixture.names.length!==13||fixture.names.some(n=>typeof n!=='string'||!n.trim()))throw Error(name+': ofullständig matchlista.');
      incoming[name]=fixture;
    }
    finishPendingPick();
    fixtures=incoming;fixtureStatus='live';
    let activeRoundChanged=false,namesChanged=false;
    for(const name of PRODUCTS){
      const product=app.products[name],fixture=incoming[name];
      if(name===app.activeProduct&&product.matches.some((m,i)=>m.name!==fixture.names[i]))namesChanged=true;
      if(product.drawNumber!==fixture.drawNumber){
        const isNewRound=product.drawNumber!==null;
        if(isNewRound&&name===app.activeProduct)activeRoundChanged=true;
        product.matches.forEach((match,i)=>{match.name=fixture.names[i];if(isNewRound){match.signs=[];match.weights={}}});
        product.drawNumber=fixture.drawNumber;
      }else product.matches.forEach((m,i)=>m.name=fixture.names[i]);
    }
    if(result)result.columns=countColumns(current(),result.rows);
    persist();renderMatches();if(namesChanged)renderRules();renderFixtureInfo();renderSpread();updateDock();
    if(activeRoundChanged)invalidate('Ny omgång. Välj tecken och skapa rader igen.',true);
    else if(roundClosed())invalidate('',true);
    else if(madeRows&&lastRows){
      renderDistribution(lastRows);
      if(!result){
        fadeDistribution();
        $('match-list').querySelectorAll('.pick:not(.selected)').forEach(button=>button.classList.remove('has-distribution'));
      }
    }
  }
  async function refreshFixtures(){
    fixtureStatus='loading';renderFixtureInfo();
    try{const response=await fetch('./fixtures.json?fresh='+Date.now(),{cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);applyFixtures(await response.json())}
    catch(error){fixtureStatus='error';renderFixtureInfo();status('Matchlistan kunde inte hämtas: '+error.message,'error')}
  }

  const handCrosses=[
    ['M 6 4 C 13 12 24 24 35 29','M 35 4 C 28 10 15 22 7 29'],
    ['M 5 5 Q 19 16 36 28','M 34 3 Q 24 15 6 29'],
    ['M 7 3 C 13 11 25 23 34 30','M 36 5 C 25 11 20 24 6 28'],
    ['M 5 4 Q 16 17 34 29','M 35 3 C 29 12 16 20 8 30'],
    ['M 7 4 C 13 12 27 22 35 28','M 35 4 Q 19 19 5 29'],
    ['M 6 5 Q 18 18 36 29','M 34 5 C 28 10 13 22 7 28'],
    ['M 7 3 C 15 13 24 25 36 29','M 35 4 Q 24 13 7 30']
  ];
  const handRings=[
    'M 20 3 C 31 2 38 8 37 17 C 36 27 29 31 19 30 C 8 31 4 25 5 16 C 6 7 12 3 19 4',
    'M 18 4 C 28 1 37 7 38 15 C 39 25 30 31 21 29 C 11 31 4 26 5 17 C 5 9 11 5 18 4',
    'M 20 3 C 29 3 36 7 37 16 C 37 25 31 31 19 30 C 10 31 3 24 5 15 C 6 7 12 4 20 3',
    'M 19 4 C 31 1 38 8 36 17 C 37 25 30 30 20 30 C 9 30 5 25 5 16 C 4 8 12 3 19 4',
    'M 20 3 C 31 2 37 9 38 17 C 37 26 29 31 19 29 C 8 31 4 24 6 15 C 6 7 12 4 20 3',
    'M 19 3 C 29 2 39 7 37 16 C 38 27 28 30 19 30 C 10 30 4 24 5 15 C 6 7 12 3 19 3',
    'M 20 4 C 31 2 38 9 37 17 C 36 26 31 29 20 30 C 10 31 5 25 5 16 C 5 7 12 3 20 4'
  ];
  function makeHandMark(index,sign,weighted){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.classList.add('hand-mark');svg.setAttribute('viewBox','0 0 42 34');svg.setAttribute('aria-hidden','true');
    const variant=(index*3+SIGNS.indexOf(sign))%handRings.length;
    svg.style.transform=`rotate(${(weighted?[-3,2,-1,4,-2,3,0]:[-6,4,-3,7,-5,5,1])[variant]}deg) scale(${[.98,1.02,1,.97,1.03,.99,1.01][variant]})`;
    const paths=weighted?[handRings[variant]]:handCrosses[variant];
    for(let i=0;i<paths.length;i++){
      const path=document.createElementNS('http://www.w3.org/2000/svg','path');
      path.setAttribute('d',paths[i]);
      path.setAttribute('fill','none');
      path.setAttribute('stroke','currentColor');
      path.setAttribute('stroke-width',String(weighted?2.5+(variant%3)*.22:2.3+((variant+i)%3)*.25));
      path.setAttribute('stroke-linecap','round');
      path.setAttribute('stroke-linejoin','round');
      svg.append(path);
    }
    return svg;
  }
  function setPickAppearance(btn,match,sign){
    const selected=match.signs.includes(sign),strength=match.weights[sign],weighted=strength!==undefined;
    const kept=selected&&btn.classList.contains('has-distribution');
    btn.className='pick'+(selected?' selected':'')+(weighted?' weighted':'')+(kept?' has-distribution':'');
    btn.setAttribute('aria-pressed',String(selected));
    btn.dataset.baseLabel=`${sign}: ${weighted?'viktad '+weightLabel(strength):selected?'vald':'inte vald'}. Dubbeltryck växlar viktning, håll och dra ändrar styrkan.`;
    btn.dataset.baseTitle=weighted?'Viktad '+sign+' '+weightLabel(strength)+' · dubbeltryck för att ta bort':'Dubbeltryck för '+weightLabel(DEFAULT_WEIGHT)+' eller håll och dra';
    btn.setAttribute('aria-label',btn.dataset.baseLabel);btn.title=btn.dataset.baseTitle;
    const fill=document.createElement('span');fill.className='distribution-fill';fill.setAttribute('aria-hidden','true');
    const glyph=document.createElement('span');glyph.className='pick-sign';glyph.textContent=sign;
    btn.replaceChildren(fill,glyph);
    if(weighted){const star=document.createElement('span');star.className='star mi';star.textContent='star';star.setAttribute('aria-hidden','true');btn.append(star)}
    if(selected)btn.append(makeHandMark(Number(btn.dataset.matchIndex||0),sign,weighted));
  }
  // After a change the last fill stays, faded, so the next rows can be compared with it.
  function fadeDistribution(){
    $('match-list').classList.add('stale');
    $('match-list').querySelectorAll('.pick').forEach(button=>{button.setAttribute('aria-label',button.dataset.baseLabel);button.title=button.dataset.baseTitle});
  }
  function clearDistribution(){
    $('match-list').classList.remove('stale');
    $('match-list').querySelectorAll('.pick').forEach(button=>{
      button.classList.remove('has-distribution');
      button.style.removeProperty('--distribution');
      button.setAttribute('aria-label',button.dataset.baseLabel);
      button.title=button.dataset.baseTitle;
    });
  }
  function renderDistribution(rows){
    $('match-list').classList.remove('stale');
    const counts=Array.from({length:13},()=>[0,0,0]);
    for(const row of rows)for(let match=0;match<13;match++)counts[match][SIGNS.indexOf(row[match])]++;
    $('match-list').querySelectorAll('.match-row').forEach((matchRow,match)=>{
      matchRow.querySelectorAll('.pick').forEach((button,sign)=>{
        const percent=counts[match][sign]*100/rows.length;
        button.style.setProperty('--distribution',percent.toFixed(2)+'%');
        button.classList.add('has-distribution');
        const description=Math.round(percent)+' procent av skapade rader.';
        button.setAttribute('aria-label',button.dataset.baseLabel+' '+description);
        button.title=button.dataset.baseTitle+' · '+description;
      });
    });
  }
  // Keep every pick button of a match (list row and research popup) in step.
  function syncPicks(index){
    document.querySelectorAll('button.pick[data-match-index="'+index+'"]').forEach(btn=>{
      const sign=btn.dataset.sign,match=current().matches[index];
      if(sign&&match)setPickAppearance(btn,match,sign);
    });
  }
  function changePick(index,sign,button,mode,strength=DEFAULT_WEIGHT){
    const match=current().matches[index];
    if(mode==='weight'||mode==='set-weight'){
      if(!match.signs.includes(sign))match.signs=SIGNS.filter(s=>s===sign||match.signs.includes(s));
      if(mode==='weight'&&match.weights[sign]!==undefined)delete match.weights[sign];
      else match.weights[sign]=strength;
    }else if(match.signs.includes(sign)){
      match.signs=match.signs.filter(s=>s!==sign);delete match.weights[sign];
    }else match.signs=SIGNS.filter(s=>s===sign||match.signs.includes(s));
    setPickAppearance(button,match,sign);
    syncPicks(index);
    invalidate(mode==='set-weight'?`Match ${index+1}, ${sign}: viktning ${weightLabel(strength)}. Skapa rader igen.`:undefined);
  }
  let pendingPick=null;
  function finishPendingPick(toggle=true){
    if(!pendingPick)return;
    const pending=pendingPick;pendingPick=null;clearTimeout(pending.timer);
    if(toggle&&pending.button.isConnected&&pending.product===app.activeProduct)pending.toggle();
  }
  function makePick(index,sign,match){
    const button=document.createElement('button');button.type='button';button.dataset.matchIndex=index;button.dataset.sign=sign;setPickAppearance(button,match,sign);
    const product=app.activeProduct;
    const toggle=()=>changePick(index,sign,button,'toggle');
    let holdTimer=0,held=false,activePointer=null,moved=false,adjusting=false;
    let startX=0,startY=0,startStrength=DEFAULT_WEIGHT,previewStrength=DEFAULT_WEIGHT,bubble=null;
    const showStrength=y=>{
      if(!bubble){bubble=document.createElement('div');bubble.className='weight-bubble';(button.closest('dialog')||document.body).append(bubble)}
      bubble.textContent='Viktning '+weightLabel(previewStrength);
      const rect=button.getBoundingClientRect();
      bubble.style.left=Math.max(75,Math.min(window.innerWidth-75,rect.left+rect.width/2))+'px';
      bubble.style.top=Math.max(48,y-20)+'px';
    };
    const hideStrength=()=>{if(bubble){bubble.remove();bubble=null}};
    button.addEventListener('pointerdown',event=>{
      if(event.button!==0||activePointer!==null)return;
      held=false;moved=false;adjusting=false;activePointer=event.pointerId;
      startX=event.clientX;startY=event.clientY;
      startStrength=match.weights[sign]??DEFAULT_WEIGHT;previewStrength=startStrength;
      try{button.setPointerCapture(event.pointerId)}catch{}
      holdTimer=setTimeout(()=>{
        if(activePointer!==event.pointerId||moved||!button.isConnected||product!==app.activeProduct)return;
        held=true;adjusting=true;
        finishPendingPick(pendingPick?.button!==button);
        showStrength(startY);
      },550);
    });
    button.addEventListener('pointermove',event=>{
      if(activePointer!==event.pointerId)return;
      if(!adjusting){
        if(Math.hypot(event.clientX-startX,event.clientY-startY)>12){
          moved=true;clearTimeout(holdTimer);holdTimer=0;
        }
        return;
      }
      event.preventDefault();
      previewStrength=Math.round(Math.max(MIN_WEIGHT,Math.min(MAX_WEIGHT,startStrength+(startY-event.clientY)/40))*10)/10;
      showStrength(event.clientY);
    });
    button.addEventListener('touchmove',event=>{
      if(adjusting&&event.cancelable)event.preventDefault();
    },{passive:false});
    const finishPointer=(event,commit)=>{
      if(activePointer!==event.pointerId)return;
      clearTimeout(holdTimer);holdTimer=0;activePointer=null;
      try{if(button.hasPointerCapture(event.pointerId))button.releasePointerCapture(event.pointerId)}catch{}
      if(adjusting){
        adjusting=false;hideStrength();held=true;
        if(commit&&button.isConnected&&product===app.activeProduct)changePick(index,sign,button,'set-weight',previewStrength);
      }else if(moved)held=true;
    };
    button.addEventListener('pointerup',event=>finishPointer(event,true));
    button.addEventListener('pointercancel',event=>finishPointer(event,false));
    button.addEventListener('contextmenu',event=>event.preventDefault());
    button.addEventListener('click',event=>{
      if(!button.isConnected||product!==app.activeProduct)return;
      if(held){held=false;event.preventDefault();return}
      if(event.detail===0){finishPendingPick();toggle();return}
      if(pendingPick?.button===button){
        finishPendingPick(false);
        changePick(index,sign,button,'weight');
        return;
      }
      finishPendingPick();
      const pending={button,product,toggle,timer:0};
      pending.timer=setTimeout(()=>{if(pendingPick===pending)finishPendingPick()},400);
      pendingPick=pending;
    });
    button.addEventListener('dblclick',event=>event.preventDefault());
    return button;
  }
  function roundClosed(){
    const fixture=fixtures[app.activeProduct];
    if(!fixture)return false;
    const close=new Date(fixture.regCloseTime).getTime();
    return !Number.isNaN(close)&&close<Date.now();
  }
  function renderMatches(){
    const root=$('match-list');root.replaceChildren();
    const closed=shownClosed=roundClosed();
    document.querySelector('.matches-panel').classList.toggle('round-closed',closed);
    const researchBar=$('research-bar');if(closed&&researchBar)researchBar.hidden=true;
    if(closed){
      const note=document.createElement('p');note.className='round-closed-note';
      const title=document.createElement('strong');title.textContent='Ingen öppen omgång just nu';
      const text=document.createElement('span');text.textContent='Förra omgången har stängt. Kupongen dyker upp här så fort nästa omgång är öppen för spel.';
      note.append(title,text);root.append(note);return;
    }
    current().matches.forEach((match,i)=>{
      const row=document.createElement('div');row.className='match-row';
      const num=document.createElement('span');num.className='match-no';num.textContent=String(i+1).padStart(2,'0');
      const name=document.createElement('span');name.className='match-name';name.textContent=match.name||'Match '+(i+1);
      const picks=document.createElement('div');picks.className='pick-group';picks.setAttribute('role','group');picks.setAttribute('aria-label','Tecken för match '+(i+1));
      SIGNS.forEach(sign=>picks.append(makePick(i,sign,match)));
      row.append(num,name,picks);root.append(row);
    });
  }
  function makeMobileNumberSelect(input,min,max,onValue){
    const picker=document.createElement('select');
    picker.className='mobile-number-select';
    const description=input.getAttribute('aria-label');
    if(description)picker.setAttribute('aria-label',description);
    for(let n=min;n<=max;n++){
      const option=document.createElement('option');
      option.value=String(n);option.textContent=String(n);picker.append(option);
    }
    picker.value=input.value;
    input.classList.add('number-input');
    input.addEventListener('input',()=>{picker.value=input.value;onValue(input.value)});
    picker.addEventListener('change',()=>{input.value=picker.value;onValue(picker.value)});
    return picker;
  }
  function renderGlobals(){
    const root=$('global-rules');root.replaceChildren();
    for(const sign of SIGNS){
      const row=document.createElement('div');row.className='global-rule';
      const title=document.createElement('strong');title.textContent=sign==='X'?'Antal kryss':sign==='1'?'Antal ettor':'Antal tvåor';row.append(title);
      for(const key of ['min','max']){
        const label=document.createElement('label');label.textContent=key==='min'?'Min':'Max';
        const input=document.createElement('input');input.type='number';input.min=0;input.max=13;input.step=1;input.inputMode='numeric';input.value=current().global[sign][key];input.setAttribute('aria-label',`${key==='min'?'Minst':'Högst'} antal ${title.textContent.toLowerCase().replace('antal ','')}`);
        const picker=makeMobileNumberSelect(input,0,13,value=>{current().global[sign][key]=value;invalidate()});label.append(input,picker);row.append(label);
      }
      root.append(row);
    }
  }
  function kronorText(value){
    if(value<999500)return format(value<1000?Math.round(value):Number(value.toPrecision(2)))+' kr';
    return new Intl.NumberFormat('sv-SE',{maximumFractionDigits:1}).format(value/1e6)+' milj. kr';
  }
  // What the chart shows right now: column heights (0-100) and number of rows per column.
  function spreadView(){
    const product=current(),model=spreadModel(product);
    if(!model)return {values:product.spread,message:'Odds saknas för omgången just nu, så raderna kan inte fördelas.'};
    if(!product.matches.every(m=>m.signs.length))return {values:product.spread,message:'Välj minst ett tecken i varje match så visas dina rader här.'};
    const stats=productStats(product,model);
    if(!stats)return {values:null,message:'Alla rader har samma odds, så det finns inget att fördela.'};
    if(!stats.counts.some(n=>n))return {values:null,message:'Inga rader klarar dina tecken och regler tillsammans.'};
    const made=result?.product===app.activeProduct?result.columns:null;
    const drawn=product.spread&&inUse(product.spread,stats.counts),basis=drawn||made||stats.counts,top=Math.max(...basis);
    const values=drawn||basis.map(v=>v*85/top);
    const target=Number(product.target),known=Number.isInteger(target)&&target>0;
    const rows=made||(known?allocate(basis,stats.counts,Math.min(target,MAX_ROWS)):null);
    return {values,rows,model,stats,made};
  }
  function renderDifficulty(){
    const el=$('spread-difficulty'),model=spreadModel(current());
    el.hidden=!model?.odds;
    if(el.hidden)return;
    const wins=model.chance.reduce((sum,values)=>sum+Math.exp(Math.max(...values)),0),near=Math.round(wins);
    const count=Math.abs(wins-near)<.2?near:`${Math.floor(wins)}–${Math.ceil(wins)}`;
    el.textContent=`${wins<HARD_BELOW?'Svår':wins<EASY_FROM?'Medelsvår':'Lättare'} kupong: ungefär ${count} av 13 favoriter väntas vinna.`;
  }
  let activeColumn=-1;
  function renderSpread(){
    const chart=$('spread-chart'),info=$('spread-info'),view=spreadView(),custom=current().spread;
    const {values,rows,model,stats}=view,total=values?values.reduce((a,b)=>a+b,0):0;
    renderDifficulty();
    chart.classList.toggle('disabled',Boolean(view.message));
    $('spread-reset').hidden=!custom;
    const wanted=rows?rows.reduce((a,b)=>a+b,0):0;
    chart.classList.toggle('has-active',activeColumn>=0&&!view.message);
    let short=false,lacking=false;
    const chances=model?columnChances(model):null,line=chart.querySelector('.spread-line');
    line.toggleAttribute('hidden',!chances);
    if(chances){const top=Math.max(...chances);line.firstElementChild.setAttribute('points',chances.map((v,i)=>`${(i+.5)*100/COLUMNS},${(100-v*85/top).toFixed(2)}`).join(' '))}
    chart.querySelectorAll('.spread-column').forEach((column,i)=>{
      const value=values?values[i]:0,ideal=total?value/total*wanted:0;
      const filled=!custom||!rows||rows[i]>=Math.floor(ideal)?1:rows[i]/ideal;
      if(filled<1){short=true;if(i===activeColumn)lacking=true}
      const empty=!view.message&&!stats.counts[i];
      column.classList.toggle('empty',empty);
      const label=view.message||empty?'':rows?format(rows[i]):total?Math.round(value/total*100)+'%':'0';
      column.style.setProperty('--height',value.toFixed(1)+'%');column.style.setProperty('--h',(value/100).toFixed(3));
      column.style.setProperty('--filled',(filled*100).toFixed(1)+'%');
      column.firstElementChild.textContent=label;
      column.tabIndex=view.message?-1:0;
      column.setAttribute('aria-disabled',String(Boolean(view.message)));
      column.setAttribute('aria-valuenow',String(Math.round(value)));
      column.setAttribute('aria-valuetext',empty?'inga rader':label+(rows?' rader':''));
      column.classList.toggle('active',i===activeColumn&&!view.message);
    });
    if(view.message){info.textContent=view.message;return}
    const kronor=i=>model.payout&&stats.counts[i]?kronorText(model.payout(stats.logs[i])):'';
    if(activeColumn>=0){
      const amount=kronor(activeColumn),percent=chances[activeColumn]*100;
      const often=`Rätt rad hamnar här ${percent<1?'mindre än 1':'ungefär '+Math.round(percent)} % av gångerna.`;
      info.textContent=!stats.counts[activeColumn]?'Dina tecken och regler ger inga rader i den här spalten. '+often:(rows?`${format(rows[activeColumn])} ${rows[activeColumn]===1?'rad':'rader'}. `:'')+(amount?`13 rätt här ger ungefär ${amount}. `:'')+often+(lacking?' Fler rader finns inte här, så resten läggs i spalterna intill.':rows&&rows[activeColumn]>=stats.counts[activeColumn]?' Fler rader finns inte här.':` Här finns ${format(stats.counts[activeColumn])} ${stats.counts[activeColumn]===1?'rad':'rader'} att välja bland.`);
      return;
    }
    if(!total){info.textContent='Alla dina spalter är nere på noll. Dra upp minst en.';return}
    const used=stats.counts.map((n,i)=>n&&values[i]>0?i:-1).filter(i=>i>=0);
    const parts=[];
    if(short)parts.push('Ljusa delar visar rader som inte finns med dina tecken och regler. De läggs i spalterna intill.');
    if(model.payout){
      const least=kronor(used[0]),most=kronor(used[used.length-1]);
      parts.push(`Vinner alla favoriter ger 13 rätt ungefär ${kronorText(model.payout(model.favourites))}.`,least===most?`Dina rader ger ungefär ${least}.`:`Dina rader ger från ungefär ${least} till ${most}.`);
    }
    info.textContent=parts.join(' ');
  }
  function buildSpread(){
    const chart=$('spread-chart');
    // Returns the heights to edit; the first touch starts from the shape on screen.
    const editable=()=>{
      const product=current();
      if(!product.spread){const view=spreadView();if(view.message)return null;product.spread=view.values.map(v=>v<2?0:Math.round(v))}
      return product.spread;
    };
    // A column stops where its rows run out, so the numbers on screen are the numbers you get.
    const setHeight=(values,i,value)=>{
      const {stats}=spreadView(),target=Math.min(Number(current().target)||0,MAX_ROWS),available=stats.counts[i];
      const others=inUse(values,stats.counts).reduce((sum,v,k)=>k===i?sum:sum+v,0);
      const limit=others>0&&target>available?others*available/(target-available):100;
      values[i]=value<2?0:Math.min(100,limit,value);
    };
    const changed=()=>{if(result||busy)invalidate();else renderSpread()};
    for(let i=0;i<COLUMNS;i++){
      const column=document.createElement('div');column.className='spread-column';
      column.setAttribute('role','slider');column.setAttribute('aria-orientation','vertical');column.setAttribute('aria-valuemin','0');column.setAttribute('aria-valuemax','100');
      column.setAttribute('aria-label',`Spalt ${i+1} av ${COLUMNS}${i===0?', mest sannolika rader':i===COLUMNS-1?', minst sannolika rader':''}`);
      const label=document.createElement('span');label.className='spread-count';
      const area=document.createElement('span');area.className='spread-area';
      const bar=document.createElement('span');bar.className='spread-bar';area.append(bar);
      column.append(label,area);
      // Only the top of a column can be dragged, so the page still scrolls when a finger lands on the chart.
      const handle=document.createElement('span');handle.className='spread-handle';column.append(handle);
      let drag=null;
      handle.addEventListener('pointerdown',event=>{
        if(event.button!==0||drag||column.classList.contains('empty')||chart.classList.contains('disabled'))return;
        event.preventDefault();
        drag={id:event.pointerId,y:event.clientY,value:spreadView().values[i],height:area.getBoundingClientRect().height,moved:false};
        try{handle.setPointerCapture(event.pointerId)}catch{}
        activeColumn=i;renderSpread();
      });
      handle.addEventListener('pointermove',event=>{
        if(drag?.id!==event.pointerId)return;
        const distance=drag.y-event.clientY;
        if(!drag.moved&&Math.abs(distance)<3)return;
        const values=editable();if(!values)return;
        const value=Math.round(drag.value+distance/drag.height*100);
        drag.moved=true;setHeight(values,i,value);activeColumn=i;changed();
      });
      const finish=event=>{
        if(drag?.id!==event.pointerId)return;
        const moved=drag.moved;drag=null;
        if(moved){activeColumn=-1;renderSpread();persist()}else column.focus({preventScroll:true});
      };
      handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);
      column.addEventListener('keydown',event=>{
        const step={ArrowUp:5,ArrowRight:5,ArrowDown:-5,ArrowLeft:-5,PageUp:20,PageDown:-20,Home:-100,End:100}[event.key];
        if(!step)return;
        const values=editable();if(!values)return;
        event.preventDefault();setHeight(values,i,Math.round(values[i]+step));activeColumn=i;changed();persist();
      });
      // A tap anywhere on a column only shows its numbers.
      column.addEventListener('click',()=>{column.focus({preventScroll:true});activeColumn=i;renderSpread()});
      column.addEventListener('focus',()=>{activeColumn=i;renderSpread()});
      column.addEventListener('blur',()=>{if(activeColumn===i){activeColumn=-1;renderSpread()}});
      chart.append(column);
    }
    const svg=name=>document.createElementNS('http://www.w3.org/2000/svg',name),line=svg('svg');
    line.classList.add('spread-line');line.setAttribute('viewBox','0 0 100 100');line.setAttribute('preserveAspectRatio','none');line.setAttribute('aria-hidden','true');
    line.append(svg('polyline'));chart.append(line);
    $('spread-reset').addEventListener('click',()=>{current().spread=null;activeColumn=-1;invalidate()});
  }
  function renderRules(){
    const root=$('custom-rules');root.replaceChildren();
    current().rules.forEach(rule=>{
      const card=document.createElement('div');card.className='custom-rule';
      const top=document.createElement('div');top.className='custom-header';
      const title=document.createElement('input');title.value=rule.name;title.maxLength=80;title.setAttribute('aria-label','Regelns namn');title.addEventListener('input',()=>{rule.name=title.value;persist()});
      const remove=document.createElement('button');remove.type='button';remove.className='remove-rule';remove.textContent='×';remove.setAttribute('aria-label','Ta bort '+rule.name);remove.addEventListener('click',()=>{current().rules=current().rules.filter(r=>r.id!==rule.id);renderRules();invalidate()});top.append(title,remove);
      const fields=document.createElement('div');fields.className='custom-fields';
      const matchField=document.createElement('fieldset');matchField.className='custom-match-field';
      const matchLegend=document.createElement('legend');matchLegend.textContent='Matcher';
      const matchGrid=document.createElement('div');matchGrid.className='custom-match-grid';
      for(let number=1;number<=13;number++){
        const button=document.createElement('button');button.type='button';button.textContent=number;
        button.className='custom-match'+(rule.matches.includes(number)?' selected':'');
        button.setAttribute('aria-pressed',String(rule.matches.includes(number)));
        const matchName=current().matches[number-1].name;
        button.setAttribute('aria-label','Match '+number+(matchName?': '+matchName:''));
        button.title=matchName||'Match '+number;
        button.addEventListener('click',()=>{
          rule.matches=rule.matches.includes(number)?rule.matches.filter(n=>n!==number):[...rule.matches,number].sort((a,b)=>a-b);
          button.classList.toggle('selected',rule.matches.includes(number));
          button.setAttribute('aria-pressed',String(rule.matches.includes(number)));
          invalidate();
        });
        matchGrid.append(button);
      }
      matchField.append(matchLegend,matchGrid);fields.append(matchField);
      const signLabel=document.createElement('div');signLabel.className='custom-sign-field';signLabel.textContent='Räkna tecken';const signs=document.createElement('div');signs.className='custom-signs';
      for(const s of SIGNS){const btn=document.createElement('button');btn.type='button';btn.textContent=s;btn.className='custom-sign'+(rule.signs.includes(s)?' selected':'');btn.setAttribute('aria-pressed',String(rule.signs.includes(s)));btn.addEventListener('click',()=>{rule.signs=SIGNS.filter(x=>x===s?!rule.signs.includes(x):rule.signs.includes(x));btn.classList.toggle('selected',rule.signs.includes(s));btn.setAttribute('aria-pressed',String(rule.signs.includes(s)));invalidate()});signs.append(btn)}signLabel.append(signs);fields.append(signLabel);
      for(const key of ['min','max']){const label=document.createElement('label');label.textContent=key==='min'?'Min':'Max';const input=document.createElement('input');input.type='number';input.min=0;input.max=13;input.step=1;input.value=rule[key];input.setAttribute('aria-label',(key==='min'?'Minst':'Högst')+' antal, '+rule.name);const picker=makeMobileNumberSelect(input,0,13,value=>{rule[key]=value;invalidate()});label.append(input,picker);fields.append(label)}
      card.append(top,fields);root.append(card);
    });
  }
  function renderAll(){renderHeader();renderMatches();renderGlobals();renderSpread();renderRules();updateDock();updateFolds()}

  function parseMatches(text){
    const result=new Set(),parts=text.replace(/\s/g,'').split(',');
    if(!text.trim()||parts.some(p=>!p))throw Error('Ange matcher som 1-6, 9, 11-13.');
    for(const part of parts){const m=/^(\d{1,2})(?:-(\d{1,2}))?$/.exec(part);if(!m)throw Error('Ogiltigt matchintervall: '+part);const a=Number(m[1]),b=m[2]?Number(m[2]):a;if(a<1||b>13||a>b)throw Error('Matchnummer måste vara mellan 1 och 13.');for(let i=a;i<=b;i++)result.add(i-1)}
    return [...result].sort((a,b)=>a-b);
  }
  // Likelihood per sign from the odds (streck if odds are missing), plus the expected 13-rätt payout:
  // the prize pool divided by how many rows the public is expected to have like this one.
  function spreadModel(product){
    const fixture=fixtures[app.activeProduct];
    if(!fixture||fixture.drawNumber!==product.drawNumber)return null;
    const complete=list=>Array.isArray(list)&&list.length===13;
    // The percentages are whole numbers, so 0 % really means "under half a percent".
    const folk=complete(fixture.folk)?fixture.folk.map(match=>SIGNS.map((_,s)=>Math.log(Math.max(.5,Number(match[s])||0)/100))):null;
    const odds=complete(fixture.odds)?fixture.odds.map(match=>{const sum=match.reduce((a,o)=>a+1/o,0);return match.map(o=>Math.log(1/o/sum))}):null;
    const chance=odds||folk;
    if(!chance)return null;
    const turnover=Number(fixture.turnover)||0,ordinary=turnover*TOP_PRIZE_SHARE[app.activeProduct]+(Number(fixture.rollover)||0);
    // An advertised jackpot is the size of the whole pot, not an extra on top of it.
    const pool=Math.max(ordinary,Number(fixture.jackpot)||0);
    const favourites=folk?chance.reduce((sum,values,i)=>sum+folk[i][values.indexOf(Math.max(...values))],0):0;
    return {fixture,odds,chance,folk:folk||chance,favourites,payout:folk&&turnover?log=>pool/Math.max(1,turnover*Math.exp(log)):null};
  }
  // The most and least likely row on the whole coupon (not just the chosen signs), and which column a row belongs to.
  function columnScale(model){
    let high=0,low=0;
    for(const values of model.chance){high+=Math.max(...values);low+=Math.min(...values)}
    const width=(high-low)/COLUMNS;
    return width>1e-9?{high,width,column:sum=>Math.max(0,Math.min(COLUMNS-1,Math.floor((high-sum)/width)))}:null;
  }
  function constraintsOf(product){
    const all=Array.from({length:13},(_,i)=>i);
    return [...SIGNS.map(sign=>({name:'Antal '+sign,indices:all,signs:[sign],min:limitValue(product.global[sign].min),max:limitValue(product.global[sign].max)})),
      ...product.rules.map(rule=>({name:rule.name||'Egen regel',indices:rule.matches.map(number=>number-1),signs:rule.signs,min:limitValue(rule.min),max:limitValue(rule.max)}))];
  }
  // Rows per column that pass the user's rules, and their average public log share.
  // Two halves combined with binary search, so 1.6 million rows stay fast on a phone.
  function columnStats(signs,model,constraints=[]){
    const scale=columnScale(model);
    if(!scale)return null;
    // Unfinished rules are reported when rows are created; here they are left out.
    const rules=constraints.filter(c=>c.indices.length&&c.signs.length&&c.min<=c.max&&(c.min>0||c.max<c.indices.length));
    // Rows with the same number of hits per rule are kept together, so each rule is checked per group.
    const half=(from,to)=>{
      let rows=[{chance:0,folk:0,hits:rules.map(()=>0)}];
      for(let i=from;i<to;i++)rows=rows.flatMap(row=>signs[i].map(sign=>{const k=SIGNS.indexOf(sign);return {chance:row.chance+model.chance[i][k],folk:row.folk+model.folk[i][k],hits:row.hits.map((n,c)=>n+(rules[c].indices.includes(i)&&rules[c].signs.includes(sign)?1:0))}}));
      const groups=new Map();
      for(const row of rows){const key=row.hits.join();if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row)}
      return [...groups.values()];
    };
    const first=half(0,7),second=half(7,13).map(rows=>{
      rows.sort((a,b)=>b.chance-a.chance);
      const folk=[0],likely=[0];
      for(const row of rows){folk.push(folk[folk.length-1]+row.folk);likely.push(likely[likely.length-1]+Math.exp(row.chance))}
      return {rows,folk,likely,hits:rows[0].hits};
    });
    const counts=Array(COLUMNS).fill(0),logs=Array(COLUMNS).fill(0),chances=Array(COLUMNS).fill(0);
    for(const start of first)for(const end of second){
      if(!rules.every((c,i)=>{const n=start[0].hits[i]+end.hits[i];return n>=c.min&&n<=c.max}))continue;
      for(const row of start){
        let from=0;
        while(from<end.rows.length){
          const column=scale.column(row.chance+end.rows[from].chance);
          let a=from+1,b=end.rows.length;
          while(a<b){const mid=(a+b)>>1;if(scale.column(row.chance+end.rows[mid].chance)>column)b=mid;else a=mid+1}
          counts[column]+=a-from;logs[column]+=(a-from)*row.folk+end.folk[a]-end.folk[from];chances[column]+=Math.exp(row.chance)*(end.likely[a]-end.likely[from]);from=a;
        }
      }
    }
    return {counts,chances,logs:logs.map((sum,i)=>counts[i]?sum/counts[i]:0)};
  }
  // The chart redraws on every finger movement, but the rows only change with signs, rules or odds.
  let statsCache={};
  function productStats(product,model){
    const signs=product.matches.map(m=>m.signs),constraints=constraintsOf(product),key=JSON.stringify([signs,constraints]);
    if(statsCache.key!==key||statsCache.fixture!==model.fixture)statsCache={key,fixture:model.fixture,stats:columnStats(signs,model,constraints)};
    return statsCache.stats;
  }
  // Chance that the correct row lands in each column, counting every row on the coupon.
  const chanceCache=new WeakMap();
  function columnChances(model){
    if(!chanceCache.has(model.fixture))chanceCache.set(model.fixture,columnStats(model.chance.map(()=>SIGNS),model)?.chances||null);
    return chanceCache.get(model.fixture);
  }
  // Heights drawn in columns without any rows don't count.
  const inUse=(values,counts)=>values.map((v,i)=>counts[i]?v:0);
  // Split the target by column height. Rows a column can't supply go to the nearest column in use.
  function allocate(values,available,target){
    const total=values.reduce((a,b)=>a+b,0),rows=Array(COLUMNS).fill(0);
    if(!total)return rows;
    const ideal=values.map(v=>v/total*target);
    ideal.forEach((v,i)=>rows[i]=Math.floor(v+1e-9));
    let left=target-rows.reduce((a,b)=>a+b,0);
    for(const i of ideal.map((_,i)=>i).sort((a,b)=>(ideal[b]-rows[b])-(ideal[a]-rows[a])))if(left>0&&values[i]>0){rows[i]++;left--}
    for(let i=0;i<COLUMNS;i++){
      let extra=rows[i]-available[i];
      if(extra<=0)continue;
      rows[i]=available[i];
      const nearest=values.map((_,k)=>k).filter(k=>k!==i&&values[k]>0).sort((a,b)=>Math.abs(a-i)-Math.abs(b-i)||values[b]-values[a]);
      for(const k of nearest){const moved=Math.min(extra,Math.max(0,available[k]-rows[k]));rows[k]+=moved;extra-=moved;if(!extra)break}
    }
    return rows;
  }
  function countColumns(product,rows){
    const model=spreadModel(product),scale=model&&columnScale(model);
    if(!scale)return null;
    const columns=Array(COLUMNS).fill(0);
    for(const row of rows){let sum=0;for(let i=0;i<13;i++)sum+=model.chance[i][SIGNS.indexOf(row[i])];columns[scale.column(sum)]++}
    return columns;
  }
  function compileSpread(product){
    const model=spreadModel(product);
    if(!model){if(product.spread)throw Error('Radfördelning: odds saknas just nu. Tryck på Återställ för att skapa rader ändå.');return null}
    const scale=columnScale(model);
    if(!scale)return null;
    const counts=productStats(product,model).counts,values=product.spread&&inUse(product.spread,counts);
    if(values&&counts.some(n=>n)&&!values.some(v=>v>0))throw Error('Radfördelning: dra upp minst en spalt där du har rader.');
    return {values,columnOf:row=>{let sum=0;for(let i=0;i<13;i++)sum+=model.chance[i][SIGNS.indexOf(row[i])];return scale.column(sum)}};
  }
  function compile(product){
    const choices=product.matches.map((m,i)=>{if(!m.signs.length)throw Error('Välj minst ett tecken för match '+(i+1)+'.');return SIGNS.filter(s=>m.signs.includes(s))});
    const constraints=constraintsOf(product);
    constraints.forEach((c,index)=>{
      const fail=text=>{throw Object.assign(Error(c.name+text),{fold:index<SIGNS.length?'limits':'rules'})};
      if(!c.indices.length)fail(': välj minst en match.');
      if(!c.signs.length)fail(': välj minst ett tecken.');
      if(!Number.isInteger(c.min)||!Number.isInteger(c.max)||c.min<0||c.max>13||c.min>c.max)fail(Number.isNaN(c.min)||Number.isNaN(c.max)?': fyll i både min och max.':': kontrollera min och max.');
      const possible=c.indices.filter(i=>choices[i].some(s=>c.signs.includes(s))).length;
      const forced=c.indices.filter(i=>choices[i].every(s=>c.signs.includes(s))).length;
      if(c.min>possible||c.max<forced)fail(': regeln kan inte uppfyllas med valda tecken.');
    });
    return {choices,constraints,spread:compileSpread(product)};
  }
  function passesPrefix(row,depth,constraints,choices){
    for(const c of constraints){let count=0,possible=0;for(const i of c.indices){if(i<depth){if(c.signs.includes(row[i]))count++}else if(choices[i].some(s=>c.signs.includes(s)))possible++}if(count>c.max||count+possible<c.min)return false}return true;
  }
  function preference(row,matches){let score=0;for(let i=0;i<13;i++)score+=Math.log(matches[i].weights[row[i]]||1)/Math.log(DEFAULT_WEIGHT);return score}
  async function chooseDiverse(pool,target,matches,token,columnOf,quota){
    for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
    const pairs=[];for(let i=0;i<13;i++)for(let k=i+1;k<13;k++)pairs.push([i,k]);
    const columns=quota&&pool.map(columnOf),left=quota&&quota.slice();
    const codes=pool.map(row=>Uint8Array.from(row,sign=>SIGNS.indexOf(sign)));
    const encoded=codes.map(row=>Uint16Array.from(pairs,([a,b],p)=>p*9+row[a]*3+row[b]));
    const shares=matches.map(match=>{
      const factors=SIGNS.map(sign=>match.signs.includes(sign)?match.weights[sign]??1:0);
      const sum=factors.reduce((a,b)=>a+b,0);
      return factors.map(factor=>factor/sum);
    });
    const covered=new Uint8Array(pairs.length*9),used=new Uint8Array(pool.length),minDistance=new Uint8Array(pool.length).fill(13),selected=[];
    const counts=Array.from({length:13},()=>[0,0,0]);
    for(let pick=0;pick<target;pick++){
      let best=-1,bestScore=-Infinity;
      for(let i=0;i<pool.length;i++){
        if(used[i]||(left&&!left[columns[i]]))continue;
        let fresh=0;for(const key of encoded[i])if(!covered[key])fresh++;
        let balance=0;
        for(let m=0;m<13;m++){
          const sign=codes[i][m];
          balance+=(pick+1)*shares[m][sign]-counts[m][sign];
        }
        const score=fresh*10+minDistance[i]*3+balance*24;
        if(score>bestScore){bestScore=score;best=i}
      }
      if(left)left[columns[best]]--;
      used[best]=1;selected.push(pool[best]);for(const key of encoded[best])covered[key]=1;
      for(let m=0;m<13;m++)counts[m][codes[best][m]]++;
      for(let i=0;i<pool.length;i++)if(!used[i]){let distance=0;for(let m=0;m<13;m++)if(codes[i][m]!==codes[best][m])distance++;if(distance<minDistance[i])minDistance[i]=distance}
      if(pick%3===2){status('Väljer spridda rader: '+(pick+1)+' av '+target+' …');await new Promise(resolve=>setTimeout(resolve,0));if(token!==runId)return null}
    }
    return selected;
  }
  function chooseWeighted(pool,target,matches){
    return pool.map(row=>({row,key:-Math.log(Math.max(Number.MIN_VALUE,Math.random()))/Math.pow(DEFAULT_WEIGHT,preference(row,matches))})).sort((a,b)=>a.key-b.key).slice(0,target).map(x=>x.row);
  }
  async function calculateGuarantee(rows,choices,token){
    const strides=Array(13),radices=choices.map(choice=>choice.length);
    let total=1;
    for(let i=0;i<13;i++){strides[i]=total;total*=radices[i]}
    const distance=new Uint8Array(total);
    distance.fill(255);
    for(const row of rows){
      let index=0;
      for(let i=0;i<13;i++)index+=choices[i].indexOf(row[i])*strides[i];
      distance[index]=0;
    }
    for(let i=0;i<13;i++){
      const step=strides[i],radix=radices[i],block=step*radix;
      if(radix===1)continue;
      for(let base=0;base<total;base+=block){
        for(let offset=0;offset<step;offset++){
          const first=base+offset;
          let best=255;
          for(let digit=0;digit<radix;digit++){
            const value=distance[first+digit*step];
            if(value<best)best=value;
          }
          if(best===255)continue;
          const candidate=best+1;
          for(let digit=0;digit<radix;digit++){
            const index=first+digit*step;
            if(distance[index]>candidate)distance[index]=candidate;
          }
        }
      }
      await new Promise(resolve=>setTimeout(resolve,0));
      if(token!==runId)return null;
    }
    let worstDistance=0;
    for(const value of distance)if(value>worstDistance)worstDistance=value;
    return 13-worstDistance;
  }
  async function generate(){
    finishPendingPick();
    if(busy||checkClosed())return;
    if(dockView.matches&&matchesLeft()){showNextMatchLeft();return}
    try{await createRows()}finally{updateDock()}
  }
  async function createRows(){
    const productName=app.activeProduct,product=current();
    let compiled;try{compiled=compile(product)}catch(error){status(error.message,'error');if(error.fold)revealFolds([error.fold]);return}
    const target=Number($('target').value);
    if(!Number.isInteger(target)||target<1||target>MAX_ROWS){status('Ange ett antal mellan 1 och 500.','error');return}
    product.target=target;invalidate();busy=true;const token=++runId;$('generate').disabled=true;updateDock();status('Beräknar rader som klarar reglerna …');
    const {choices,constraints,spread}=compiled,steer=spread?.values,pool=[],row=Array(13),stack=[{depth:0,next:0}];let visited=0,eligible=0,usable=0;
    // With a drawn distribution, sample each column on its own so that rare rows are not drowned out.
    const available=Array(COLUMNS).fill(0),samples=available.map(()=>[]);
    while(stack.length){
      const frame=stack[stack.length-1];
      if(frame.depth===13&&steer){
        const column=spread.columnOf(row);eligible++;
        if(steer[column]>0){
          usable++;const seen=++available[column],sample=samples[column];
          if(sample.length<COLUMN_POOL)sample.push(row.slice());else{const slot=Math.floor(Math.random()*seen);if(slot<COLUMN_POOL)sample[slot]=row.slice()}
        }
        stack.pop();continue;
      }
      if(frame.depth===13){eligible++;if(pool.length<POOL_SIZE)pool.push(row.slice());else{const slot=Math.floor(Math.random()*eligible);if(slot<POOL_SIZE)pool[slot]=row.slice()}stack.pop();continue}
      if(frame.next>=choices[frame.depth].length){stack.pop();continue}
      row[frame.depth]=choices[frame.depth][frame.next++];
      if(passesPrefix(row,frame.depth+1,constraints,choices))stack.push({depth:frame.depth+1,next:0});
      if(++visited%10000===0){await new Promise(resolve=>setTimeout(resolve,0));if(token!==runId)break}
    }
    if(token!==runId){busy=false;$('generate').disabled=false;return}
    if(!steer)usable=eligible;
    $('eligible').textContent=format(eligible);
    if(!usable){busy=false;$('generate').disabled=false;status(eligible?'Inga rader i dina spalter uppfyller alla regler.':'Inga rader uppfyller alla regler.','error');if(!eligible)revealFolds(['limits','rules'].filter(foldSummary));return}
    const quota=steer?allocate(steer,available,target):null;
    if(quota)samples.forEach((sample,i)=>{if(quota[i])for(const item of sample)pool.push(item)});
    let rows;
    if(usable<=target)rows=pool;
    else if(target<=200){status('Väljer spridda rader …');rows=await chooseDiverse(pool,target,product.matches,token,spread?.columnOf,quota)}
    else rows=quota?samples.flatMap((sample,i)=>chooseWeighted(sample,quota[i],product.matches)):chooseWeighted(pool,target,product.matches);
    if(token!==runId||!rows){busy=false;$('generate').disabled=false;return}
    status('Beräknar rättsgaranti …');
    const guarantee=await calculateGuarantee(rows,choices,token);
    busy=false;$('generate').disabled=false;if(token!==runId||guarantee===null)return;
    const columns=countColumns(product,rows);
    result={product:productName,rows,columns};madeRows=true;lastRows=rows;renderDistribution(rows);renderSpread();
    $('guarantee').textContent=guarantee+' rätt';$('download').disabled=false;$('svenska-spel-link').classList.add('ready');
    $('preview').textContent=makeText(result,false);
    status(usable<target?`Endast ${format(usable)} ${usable===1?'rad':'rader'} ${steer?'finns i dina spalter':'klarar reglerna'}. ${usable===1?'Den':'Alla'} valdes.`:'','note');
  }
  function makeText(selection,windowsLineEndings=true,limit=Infinity){const lines=[selection.product,...selection.rows.slice(0,limit).map(row=>'E,'+row.join(','))];return lines.join(windowsLineEndings?'\r\n':'\n')+(windowsLineEndings?'\r\n':'')}
  function download(filename,content,mime){const url=URL.createObjectURL(new Blob([content],{type:mime}));const link=document.createElement('a');link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}

  document.querySelectorAll('[data-product]').forEach(btn=>btn.addEventListener('click',()=>{
    if(btn.dataset.product===app.activeProduct)return;
    finishPendingPick();
    app.activeProduct=btn.dataset.product;invalidate('Bytte till '+app.activeProduct+'. Skapa rader för den omgången.',true);renderAll();
  }));
  function setTheme(theme){
    document.documentElement.dataset.theme=theme;
    document.querySelectorAll('[data-theme-choice]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.themeChoice===theme)));
    try{localStorage.setItem(THEME_KEY,theme)}catch{}
  }
  document.querySelectorAll('[data-theme-choice]').forEach(btn=>btn.addEventListener('click',()=>setTheme(btn.dataset.themeChoice)));
  setTheme(document.documentElement.dataset.theme==='modern'?'modern':'retro');
  $('reset-signs').addEventListener('click',()=>{current().matches.forEach(m=>{m.signs=[];m.weights={}});renderMatches();invalidate('Alla tecken rensade. Välj minst ett per match.',true)});
  $('refresh-fixture').addEventListener('click',refreshFixtures);
  for(let n=1;n<=MAX_ROWS;n++){
    const option=document.createElement('option');option.value=String(n);option.textContent=n===1?'1 rad':n+' rader';$('target-picker').append(option);
  }
  $('target').addEventListener('input',()=>{$('target-picker').value=$('target').value;current().target=$('target').value;invalidate()});
  $('target-picker').addEventListener('change',()=>{$('target').value=$('target-picker').value;current().target=$('target-picker').value;invalidate()});
  $('add-rule').addEventListener('click',()=>{current().rules.push({id:id(),name:'Ny regel',matches:[],signs:['X'],min:0,max:2});renderRules();invalidate()});
  $('generate').addEventListener('click',generate);
  $('dock-toggle').addEventListener('click',()=>setDockOpen(!$('overview').classList.contains('open')));
  $('overview').addEventListener('keydown',event=>{if(event.key==='Escape'&&$('overview').classList.contains('open')){setDockOpen(false);$('dock-toggle').focus()}});
  dockView.addEventListener('change',updateDock);
  setInterval(checkClosed,10000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkClosed()});
  document.querySelectorAll('.foldable').forEach(section=>{
    const key=section.dataset.fold;
    setFold(section,openFolds.includes(key));
    section.querySelector('.fold-toggle').addEventListener('click',()=>{
      const open=!section.classList.contains('unfolded');setFold(section,open);
      openFolds=[...openFolds.filter(k=>k!==key),...(open?[key]:[])];
      try{localStorage.setItem(FOLD_KEY,JSON.stringify(openFolds))}catch{}
    });
  });
  $('download').addEventListener('click',()=>{finishPendingPick();if(checkClosed()||!result)return;const slug=result.product==='Stryktipset'?'stryktipset':'europatipset';download(slug+'-enkelrader-'+todayStamp()+'.txt',makeText(result),'text/plain;charset=us-ascii')});

  buildSpread();renderAll();refreshFixtures();
  window.ReducerarenPicks={
    make:index=>{const match=current().matches[index];return match?['1','X','2'].map(sign=>makePick(index,sign,match)):[]},
    flush:()=>finishPendingPick()
  };
})();

