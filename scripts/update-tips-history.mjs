// Saves finished Stryktipset and Europatipset rounds in app/stryktipset/history/.
// Only rounds that are not in the files yet are fetched, so old rounds are read once.
import fs from 'node:fs';

const API='https://api.spela.svenskaspel.se/draw/1/';
// First rounds with opening odds: December 2021 and April 2021.
const PRODUCTS=[{slug:'stryktipset',first:4720},{slug:'europatipset',first:2051}];
const KEYS=['one','x','two'];
const PARALLEL=6;
// Rounds this close to the newest are retried on later runs; older gaps never become finished rounds.
const RETRY=20;

const number=value=>{const n=Number(String(value??'').replace(',','.'));return value!=null&&value!==''&&Number.isFinite(n)?n:null};

async function getJson(path){
  for(let attempt=1;;attempt++){
    try{
      const response=await fetch(API+path,{headers:{accept:'application/json'},signal:AbortSignal.timeout(20000)});
      if(response.status===404)return null;
      if(!response.ok)throw Error(`HTTP ${response.status}`);
      return await response.json();
    }catch(error){
      if(attempt===3)throw Error(`${path}: ${error.message}`);
      await new Promise(resolve=>setTimeout(resolve,attempt*1000));
    }
  }
}

const triples=(events,field,valid)=>{
  const list=events.map(e=>KEYS.map(key=>number(e[field]?.[key])));
  return list.every(t=>t.every(v=>v!==null&&valid(v)))?list:null;
};

async function finishedRound(slug,drawNumber){
  const draw=(await getJson(`${slug}/draws/${drawNumber}`))?.draw;
  if(draw?.drawState!=='Finalized'||draw.drawEvents?.length!==13)return null;
  const result=(await getJson(`${slug}/draws/${drawNumber}/result`))?.result;
  const byNumber=(a,b)=>a.eventNumber-b.eventNumber;
  const events=[...draw.drawEvents].sort(byNumber),outcomes=[...(result?.events||[])].sort(byNumber);
  if(outcomes.length!==13||!outcomes.every(e=>['1','X','2'].includes(e.outcome))||result.distribution?.length!==4)return null;
  return {
    draw:drawNumber,
    closed:draw.regCloseTime,
    turnover:number(draw.currentNetSale),
    row:outcomes.map(e=>e.outcome).join(''),
    // Matches that were called off, where the sign was decided by lot.
    cancelled:outcomes.filter(e=>e.cancelled).map(e=>e.eventNumber),
    // [winners, kronor each] for 13, 12, 11 and 10 correct.
    payout:[...result.distribution].sort((a,b)=>a.winDiv-b.winDiv).map(d=>[d.winners,number(d.amount)]),
    leagues:events.map(e=>`${e.match?.league?.country?.isoCode||'?'} ${e.match?.league?.name||'?'}`),
    openingOdds:triples(events,'startOdds',v=>v>1),
    // Removed by the source a couple of weeks after the round, so usually null for rounds collected later.
    closingOdds:triples(events,'odds',v=>v>1),
    streck:triples(events,'svenskaFolket',v=>v>=0),
  };
}

const folder=new URL('../app/stryktipset/history/',import.meta.url);
fs.mkdirSync(folder,{recursive:true});
let failed=false;
for(const {slug,first} of PRODUCTS){
  const file=new URL(`${slug}.json`,folder);
  const rounds=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):[];
  try{
    const open=(await getJson(`${slug}/draws`))?.draws||[];
    const saved=new Set(rounds.map(r=>r.draw)),newest=rounds.length?Math.max(...saved):first-1;
    // Between seasons nothing is open: look a little past the newest saved round instead.
    const last=open.length?Math.min(...open.map(d=>d.drawNumber))-1:newest+RETRY;
    const queue=[];
    for(let n=Math.max(first,newest-RETRY+1);n<=last;n++)if(!saved.has(n))queue.push(n);
    const found=[];
    await Promise.all(Array.from({length:PARALLEL},async()=>{
      while(queue.length){const round=await finishedRound(slug,queue.shift());if(round)found.push(round)}
    }));
    if(found.length){
      const all=[...rounds,...found].sort((a,b)=>a.draw-b.draw);
      // One round per line keeps the file small and each addition a one-line change.
      fs.writeFileSync(file,'[\n'+all.map(r=>JSON.stringify(r)).join(',\n')+'\n]\n','utf8');
    }
    console.log(`${slug}: ${found.length} nya, ${rounds.length+found.length} totalt`);
  }catch(error){failed=true;console.error(`${slug}: ${error.message}`)}
}
if(failed)process.exitCode=1;
