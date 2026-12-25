import fs from 'node:fs';

const PRODUCTS = [
  {name:'Stryktipset',slug:'stryktipset',share:.26},
  {name:'Europatipset',slug:'europatipset',share:.2535},
];

const API='https://api.spela.svenskaspel.se/draw/1/';
const amount=value=>{const n=Number(String(value??'').replace(',','.'));return value!=null&&Number.isFinite(n)&&n>=0?n:null};

async function getJson(path){
  const response=await fetch(API+path,{headers:{accept:'application/json'},signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error(`Svenska Spel svarade ${response.status} för ${path}`);
  return response.json();
}

// Streck per match as [1,X,2] percentages, or null unless all 13 matches are complete.
function publicPicks(events){
  const folk=events.map(e=>['one','x','two'].map(key=>amount(e.svenskaFolket?.[key])));
  return folk.every(p=>p.every(v=>v!==null)&&Math.abs(p[0]+p[1]+p[2]-100)<=5)?folk:null;
}

// Decimal odds per match as [1,X,2], or null unless all 13 matches are complete.
function matchOdds(events){
  const odds=events.map(e=>['one','x','two'].map(key=>amount(e.odds?.[key])));
  return odds.every(o=>o.every(v=>v>1))?odds:null;
}

// Final turnover is not known until the round closes: use the median of recent rounds closing on the same weekday.
async function expectedTurnover(slug,draw){
  const numbers=Array.from({length:14},(_,i)=>draw.drawNumber-1-i);
  const past=(await Promise.allSettled(numbers.map(n=>getJson(`${slug}/draws/${n}`))))
    .filter(r=>r.status==='fulfilled').map(r=>r.value.draw)
    .filter(d=>d?.drawState==='Finalized'&&amount(d.currentNetSale)>0);
  const weekday=d=>new Date(d.regCloseTime.slice(0,10)).getUTCDay();
  const same=past.filter(d=>weekday(d)===weekday(draw));
  const sales=(same.length>=3?same:past).map(d=>amount(d.currentNetSale)).sort((a,b)=>a-b);
  const median=sales.length?sales[Math.floor(sales.length/2)]:0;
  return Math.round(Math.max(median,amount(draw.currentNetSale)??0))||null;
}

// 13-rätt money carried over from earlier rounds in a row without a winner.
async function rolledOver(slug,share,drawNumber){
  let sum=0;
  for(let n=drawNumber-1;n>drawNumber-6;n--){
    const {result}=await getJson(`${slug}/draws/${n}/result`);
    if(result?.distribution?.[0]?.winners!==0)break;
    const {draw}=await getJson(`${slug}/draws/${n}`);
    sum+=(amount(draw.currentNetSale)??0)*share;
  }
  return Math.round(sum);
}

// The advertised jackpot is the whole 13-rätt pot, shared by all winners, not money on top of it.
async function currentJackpot(name,drawNumber){
  const item=(await getJson('jackpots')).jackpots.find(j=>j.productName===name&&j.drawNumber===drawNumber);
  return (item?.jackpots||[]).filter(j=>j.windiv===0).reduce((sum,j)=>sum+(amount(j.jackpotAmount)??0),0);
}

// The row distribution chart is an extra: a failure here must never stop the match list.
async function optional(label,promise,fallback){
  try{return await promise}catch(error){console.warn(`${label}: ${error.message}`);return fallback}
}

async function currentDraw({name,slug,share}) {
  const payload=await getJson(`${slug}/draws`);
  const draw=(Array.isArray(payload.draws)?payload.draws:[])
    .filter(d=>d.drawState==='Open'&&Array.isArray(d.drawEvents)&&d.drawEvents.length===13)
    .sort((a,b)=>Date.parse(a.regCloseTime)-Date.parse(b.regCloseTime))[0];
  if(!draw)throw Error(`${name}: ingen öppen omgång med 13 matcher`);
  const events=[...draw.drawEvents].sort((a,b)=>a.eventNumber-b.eventNumber);
  const names=events.map((event,index)=>{
    if(event.eventNumber!==index+1)throw Error(`${name}: oväntad matchordning`);
    const participants=event.match?.participants||[];
    const home=participants.find(p=>p.type==='home')?.name;
    const away=participants.find(p=>p.type==='away')?.name;
    if(typeof home!=='string'||!home.trim()||typeof away!=='string'||!away.trim())throw Error(`${name}: ofullständigt lagnamn i match ${index+1}`);
    return `${home} - ${away}`;
  });
  const [turnover,jackpot,rollover]=await Promise.all([
    optional(`${name}, omsättning`,expectedTurnover(slug,draw),null),
    optional(`${name}, jackpott`,currentJackpot(name,draw.drawNumber),0),
    optional(`${name}, rullpott`,rolledOver(slug,share,draw.drawNumber),0),
  ]);
  return {drawNumber:draw.drawNumber,regCloseTime:draw.regCloseTime,fetchedAt:new Date().toISOString(),names,folk:publicPicks(events),odds:matchOdds(events),turnover,jackpot,rollover};
}

const fixturePath=new URL('../app/stryktipset/fixtures.json',import.meta.url);
const previous=JSON.parse(fs.readFileSync(fixturePath,'utf8'));
const results=await Promise.allSettled(PRODUCTS.map(currentDraw));
const products={};
let refreshed=0;
for(let i=0;i<PRODUCTS.length;i++){
  const {name}=PRODUCTS[i];
  const result=results[i];
  if(result.status==='fulfilled'){
    products[name]=result.value;
    refreshed++;
    console.log(`${name} ${result.value.drawNumber}: 13 matcher`);
  }else{
    const saved=previous.products?.[name];
    if(!saved||!Array.isArray(saved.names)||saved.names.length!==13)throw result.reason;
    products[name]=saved;
    console.warn(`${name}: ${result.reason.message}. Behåller omgång ${saved.drawNumber}.`);
  }
}
if(!refreshed)throw Error('Ingen matchlista kunde uppdateras.');
fs.writeFileSync(fixturePath,JSON.stringify({products},null,2)+'\n','utf8');

