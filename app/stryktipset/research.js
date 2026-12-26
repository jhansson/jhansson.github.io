/* Per-match research panel.
   Reads ./research/<stryktipset|europatipset>-<omgång>.json (written by Claude each week, see research/README.md)
   and shows it in a dialog when a match name is clicked. Missing file = no panel, the app works as before. */
(function(){
  'use strict';
  const PRODUCT_NAMES={stryktipset:'Stryktipset',europatipset:'Europatipset'};
  let data=null,dataSlug='',openIndex=-1,loadToken=0;
  const $=id=>document.getElementById(id);

  function h(tag,cls,text,...kids){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined&&text!==null&&text!=='')el.textContent=text;
    kids.forEach(k=>{if(k)el.append(k)});
    return el;
  }
  const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9åäö]/g,'');
  const slug=()=>document.documentElement.dataset.product==='europatipset'?'europatipset':'stryktipset';
  function fmtDate(iso){
    const d=new Date(iso);
    return isNaN(d)?'':d.toLocaleString('sv-SE',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  }

  async function currentDraw(s){
    const res=await fetch('./fixtures.json',{cache:'no-cache'});
    if(!res.ok)throw Error('fixtures '+res.status);
    const f=(await res.json()).products?.[PRODUCT_NAMES[s]];
    if(!f)return undefined;
    const close=new Date(f.regCloseTime).getTime();
    if(!Number.isNaN(close)&&close<Date.now())return undefined; // closed round: no research
    return f.drawNumber;
  }
  async function load(){
    const token=++loadToken,s=slug();
    // Never show one game's research on the other game's matches while the new file loads.
    if(s!==dataSlug){data=null;dataSlug=s;refresh()}
    let next=null;
    try{
      const draw=await currentDraw(s);
      if(draw){
        const res=await fetch('./research/'+s+'-'+draw+'.json',{cache:'no-cache'});
        if(res.ok){const json=await res.json();if(json&&Array.isArray(json.matches))next=json}
      }
      if(token!==loadToken)return;
      data=next;
      if(!next)data={missing:true,draw};
    }catch{if(token===loadToken)data=null}
    refresh();
  }

  function rows(){return Array.from(document.querySelectorAll('#match-list .match-row'))}
  function matchFor(i){return data&&!data.missing&&data.matches?data.matches.find(m=>m.no===i+1)||data.matches[i]:null}
  function refresh(){
    rows().forEach((row,i)=>{
      const name=row.querySelector('.match-name');
      if(!name)return;
      const has=!!matchFor(i);
      name.classList.toggle('has-research',has);
      if(has){name.setAttribute('role','button');name.tabIndex=0;name.setAttribute('aria-label','Visa research för '+name.textContent)}
      else{name.removeAttribute('role');name.removeAttribute('tabindex');name.removeAttribute('aria-label')}
    });
    const bar=$('research-bar');
    if(!bar)return;
    bar.replaceChildren();
    if(!data||data.missing||document.querySelector('.matches-panel.round-closed')){bar.hidden=true;return}
    bar.hidden=false;
    if(data.missing||!data.overview){bar.hidden=true;return}
    const b=h('button','research-link','Omgångsöversikt'+(data.updatedAt?' (uppdaterad '+fmtDate(data.updatedAt)+')':''));
    b.type='button';b.addEventListener('click',openOverview);bar.append(b);
  }

  /* ---------- dialog ---------- */
  let dialog;
  function ensureDialog(){
    if(dialog)return dialog;
    dialog=h('dialog','research-dialog');
    dialog.setAttribute('aria-labelledby','research-title');
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
    dialog.addEventListener('close',()=>{openIndex=-1;window.ReducerarenPicks?.flush()});
    document.body.append(dialog);
    return dialog;
  }
  // The scroller holds the content, so the paper texture (drawn inside it) scrolls with the text.
  function mount(d,head,body,toolbar){
    const scroller=h('div','rd-scroll',null,body);
    d.replaceChildren(...[head,toolbar,scroller].filter(Boolean));
    if(!d.open)d.showModal();
    scroller.scrollTop=0;
  }
  function headBar(title,subtitle){
    const head=h('div','rd-head');
    const t=h('div','rd-titles',null,h('h2','rd-title',title),subtitle?h('div','rd-sub',subtitle):null);
    t.firstChild.id='research-title';
    t.firstChild.title=title;
    const close=h('button','rd-btn rd-close','×');close.type='button';close.setAttribute('aria-label','Stäng');close.addEventListener('click',()=>dialog.close());
    head.append(t,close);
    return head;
  }
  // Row under the header: previous match, 1 X 2, next match.
  function toolBar(picks){
    const bar=h('div','rd-toolbar');
    const prev=h('button','rd-btn rd-nav','‹');prev.type='button';prev.setAttribute('aria-label','Föregående match');prev.addEventListener('click',()=>step(-1));
    const next=h('button','rd-btn rd-nav','›');next.type='button';next.setAttribute('aria-label','Nästa match');next.addEventListener('click',()=>step(1));
    bar.append(prev,picks||h('span'),next);
    return bar;
  }
  function section(title,...kids){return h('section','rd-sec',null,h('h3',null,title),...kids.filter(Boolean))}
  function para(text){return text?h('p',null,text):null}
  function list(items){
    if(!Array.isArray(items)||!items.length)return null;
    const ul=h('ul');items.forEach(i=>ul.append(h('li',null,i)));return ul;
  }
  function columns(a,b){return h('div','rd-cols',null,a,b)}
  const RESULT={V:'Vinst',O:'Oavgjort',F:'Förlust'};
  function stat(label,value){return h('div','rd-stat',null,h('span','rd-stat-v',String(value)),h('span','rd-stat-l',label))}
  function teamBlock(label,info){
    const card=h('div','rd-team rd-card',null,h('h4',null,label));
    if(!info){card.append(h('p','rd-muted','Ingen data.'));return card}
    const tiles=h('div','rd-stats');
    const pos=info.position||info.table;
    if(pos)tiles.append(stat('Placering',pos));
    if(info.points!==undefined&&info.points!=='')tiles.append(stat('Poäng',info.points));
    let note=info.record||'';
    const vof=/^(\d+)V (\d+)O (\d+)F$/.exec(note);
    if(vof){tiles.append(stat('V-O-F',vof[1]+'-'+vof[2]+'-'+vof[3]));note=''}
    if(tiles.children.length)card.append(tiles);
    const last=Array.isArray(info.last)?info.last.join(''):String(info.last||'');
    const seq=last.toUpperCase().replace(/[^VOF]/g,'').slice(0,5);
    if(seq){
      const row=h('div','rd-last',null,h('span','rd-last-label','Senaste fem'));
      const badges=h('span','rd-badges');
      seq.split('').forEach(c=>{const b=h('span','rd-badge rd-badge-'+c,c);b.title=RESULT[c];badges.append(b)});
      row.append(badges);card.append(row);
    }
    if(note)card.append(h('div','rd-note',note));
    card.append(para(info.text));
    return card;
  }
  function sources(arr){
    if(!Array.isArray(arr)||!arr.length)return null;
    const wrap=h('div','rd-sources',null,h('span',null,'Källor: '));
    arr.forEach((s,i)=>{
      const label=typeof s==='string'?s:s.label;
      const url=typeof s==='object'?s.url:null;
      if(i)wrap.append(', ');
      if(url&&/^https?:\/\//i.test(url)){const a=h('a',null,label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';wrap.append(a)}
      else wrap.append(label);
    });
    return wrap;
  }
  function goalsBlock(g,form){
    const home=g&&g.home||{},away=g&&g.away||{};
    // key, label, true if a higher value is better
    const defs=[
      ['xg','Förväntade mål (xG)',true],
      ['xgc','Förväntade insläppta mål (xGC)',false],
      ['scored','Snitt gjorda mål, hela säsongen',true],
      ['conceded','Snitt insläppta mål, hela säsongen',false],
      ['h2h','Snitt gjorda mål i inbördes möten (5 senaste)',true],
      ['venue','Snitt gjorda mål hemma resp. borta',true]
    ];
    const num=v=>typeof v==='number'&&isFinite(v)?v:null;
    const fmt=v=>String(Math.round(v*100)/100);
    const wrap=h('div','rd-goals');
    wrap.append(h('div','rd-grow rd-ghead',null,h('span',null,form?.home?.name||'Hemma'),h('span'),h('span',null,form?.away?.name||'Borta')));
    let shown=0;
    defs.forEach(([key,label,higher])=>{
      const a=num(home[key]),b=num(away[key]);
      if(a===null&&b===null)return;
      shown++;
      let better=null;
      if(a!==null&&b!==null&&a!==b)better=(higher?a>b:a<b)?'home':'away';
      const cell=(v,side)=>h('span','rd-gval'+(better===side?' rd-gbest':''),v===null?'–':fmt(v));
      wrap.append(h('div','rd-grow',null,cell(a,'home'),h('span','rd-glabel',label),cell(b,'away')));
    });
    if(!shown)return section('Målstatistik',h('p','rd-muted','Ingen data tillgänglig.'));
    return section('Målstatistik',wrap,h('p','rd-muted','Statistiken kan inte garanteras vara korrekt.'));
  }
  function marketBlock(m){
    if(!m)return null;
    const wrap=h('div','rd-market');
    const labels=['1','X','2'];
    labels.forEach((sign,i)=>{
      const imp=m.implied?.[i],streck=m.streck?.[i],odds=m.odds?.[i];
      if(imp==null&&streck==null)return;
      const gap=(imp!=null&&streck!=null)?imp-streck:null;
      const row=h('div','rd-mrow');
      row.append(h('span','rd-sign',sign));
      const bars=h('div','rd-bars');
      if(imp!=null){const b=h('div','rd-bar rd-bar-odds');b.style.width=Math.max(2,imp)+'%';b.append(h('span',null,'Odds '+imp+'%'+(odds?' ('+odds+')':'')));bars.append(b)}
      if(streck!=null){const b=h('div','rd-bar rd-bar-folk');b.style.width=Math.max(2,streck)+'%';b.append(h('span',null,'Streck '+streck+'%'));bars.append(b)}
      row.append(bars);
      if(gap!==null&&Math.abs(gap)>=7)row.append(h('span','rd-gap '+(gap>0?'rd-gap-value':'rd-gap-over'),gap>0?'Underspelad':'Överspelad'));
      wrap.append(row);
    });
    if(!wrap.children.length)return null;
    return section('Marknaden: odds mot streck',wrap,para(m.note),h('p','rd-muted','Underspelad = oddsen ger tecknet större chans än Svenska folket tror.'));
  }

  function renderMatch(i){
    const m=matchFor(i);if(!m)return;
    window.ReducerarenPicks?.flush();
    openIndex=i;
    const d=ensureDialog();
    const domName=rows()[i]?.querySelector('.match-name')?.textContent||'';
    const body=h('div','rd-body');
    if(m.match&&domName&&norm(m.match)!==norm(domName))
      body.append(h('div','rd-warn','Research gäller "'+m.match+'" men kupongen visar "'+domName+'". Kontrollera att rätt omgång är inläst.'));
    if(m.summary)body.append(section('Sammanfattning',para(m.summary)));
    if(m.form)body.append(section('Tabell och form',columns(teamBlock(m.form.home?.name||'Hemma',m.form.home),teamBlock(m.form.away?.name||'Borta',m.form.away))));
    body.append(goalsBlock(m.goals,m.form));
    if(m.injuries){
      const side=(label,items)=>h('div','rd-team rd-card',null,h('h4',null,label),list(items)||h('p','rd-muted','Inga kända.'));
      body.append(section('Skador och avstängningar',columns(side(m.form?.home?.name||'Hemma',m.injuries.home),side(m.form?.away?.name||'Borta',m.injuries.away))));
    }
    if(Array.isArray(m.news)){
      if(m.news.length)body.append(section('Nyheter och uttalanden',list(m.news)));
    }else if(m.news&&typeof m.news==='object'){
      const side=(label,items)=>(items&&items.length)?h('div','rd-team rd-card',null,h('h4',null,label),list(items)):null;
      const hn=side(m.form?.home?.name||'Hemma',m.news.home),an=side(m.form?.away?.name||'Borta',m.news.away);
      const parts=[];
      if(hn||an)parts.push(columns(hn||h('div','rd-team rd-card',null,h('h4',null,m.form?.home?.name||'Hemma'),h('p','rd-muted','Inget särskilt.')),an||h('div','rd-team rd-card',null,h('h4',null,m.form?.away?.name||'Borta'),h('p','rd-muted','Inget särskilt.'))));
      if(m.news.general&&m.news.general.length)parts.push(list(m.news.general));
      if(parts.length)body.append(section('Nyheter och uttalanden',...parts));
    }
    if(m.h2h)body.append(section('Tidigare möten',para(m.h2h)));
    const market=marketBlock(m.market);if(market)body.append(market);
    if(m.upset)body.append(section('Skrällvakt',para(m.upset)));
    if(m.tip){
      const paras=String(m.tip.why||'').split(/\n\s*\n/).map(t=>t.trim()).filter(Boolean);
      const signs=h('div','rd-tipsigns');
      ['1','X','2'].forEach(x=>signs.append(h('span','rd-tipbox'+(m.tip.sign===x?' rd-tipbox-on':''),x)));
      const tip=h('div','rd-tip');
      tip.append(h('div','rd-tiphead',null,h('strong',null,'Rekommenderat tips'),signs));
      paras.forEach(t=>tip.append(h('p','rd-tiptext',t)));
      body.append(tip);
    }
    const src=sources(m.sources||data.sources);if(src)body.append(src);
    body.append(h('p','rd-disclaimer','Skrivet utifrån öppna källor och inte ett säkert facit. Fakta kan vara felaktiga eller ha ändrats; kontrollera laguppställningar och skador innan du spelar.'));
    const pickButtons=window.ReducerarenPicks?window.ReducerarenPicks.make(i):[];
    const picks=pickButtons.length?h('div','rd-picks pick-group',null,...pickButtons):null;
    if(picks){picks.setAttribute('role','group');picks.setAttribute('aria-label','Tecken för match '+(i+1))}
    mount(d,headBar(String(i+1).padStart(2,'0')+' · '+(m.match||domName)),body,toolBar(picks));
  }
  function openOverview(){
    if(!data||data.missing)return;
    const d=ensureDialog();
    const body=h('div','rd-body');
    if(data.overview){
      body.append(section('Läget i omgången',para(data.overview.summary),list(data.overview.points)));
    }
    if(data.skrall&&data.skrall.length)body.append(section('Skrällvakt',list(data.skrall)));
    if(data.caveats&&data.caveats.length)body.append(section('Att tänka på',list(data.caveats)));
    const src=sources(data.sources);if(src)body.append(src);
    body.append(h('p','rd-disclaimer','Underlag för eget beslut, ingen garanti. Spel på pool har negativt förväntat värde för de flesta. Spela för skojs skull och inom din budget. 18+. Stödlinjen 020-81 91 00.'));
    mount(d,headBar('Omgångsöversikt'+(data.drawNumber?' · omgång '+data.drawNumber:''),data.updatedAt?'Uppdaterad '+fmtDate(data.updatedAt):'',false),body);
  }
  function step(dir){
    if(openIndex<0||!data||data.missing)return;
    for(let i=openIndex+dir;i>=0&&i<13;i+=dir){if(matchFor(i)){renderMatch(i);return}}
  }

  /* ---------- wiring ---------- */
  function init(){
    const list=$('match-list');
    if(!list)return;
    list.addEventListener('click',e=>{
      const name=e.target.closest('.match-name.has-research');if(!name)return;
      const i=rows().indexOf(name.closest('.match-row'));if(i>=0)renderMatch(i);
    });
    list.addEventListener('keydown',e=>{
      if(e.key!=='Enter'&&e.key!==' ')return;
      const name=e.target.closest?.('.match-name.has-research');if(!name)return;
      e.preventDefault();const i=rows().indexOf(name.closest('.match-row'));if(i>=0)renderMatch(i);
    });
    new MutationObserver(refresh).observe(list,{childList:true});
    new MutationObserver(load).observe(document.documentElement,{attributes:true,attributeFilter:['data-product']});
    $('refresh-fixture')?.addEventListener('click',()=>setTimeout(load,1500));
    load();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
