// Expected turnover for a round, learned from the finished rounds in app/stryktipset/history/.
// People bet more when the 13-rätt pot is large, so recent turnover is adjusted for the size of the pot.
const RECENT=14,MIN_LEARN=40;
const median=list=>[...list].sort((a,b)=>a-b)[Math.floor(list.length/2)];
const weekday=closed=>new Date(closed.slice(0,10)).getUTCDay();

// Typical turnover: recent rounds closing on the same weekday, or all recent rounds if those are few.
function typical(before,closed){
  const recent=before.slice(-RECENT),same=recent.filter(r=>weekday(r.closed)===weekday(closed));
  return median((same.length>=3?same:recent).map(r=>r.turnover));
}

// How much larger the pot is than an ordinary one, as a logarithm (0 = ordinary week).
const lift=(pot,ordinary)=>Math.log(Math.max(1,pot/ordinary));

// Pairs of [pot lift, turnover compared with typical] for every finished round with enough rounds before it.
function lessons(rounds,share,singleWinnerGuarantee){
  const pairs=[];let rollover=0;
  rounds.forEach((round,i)=>{
    const [winners,each]=round.payout[0],own=round.turnover*share,ordinary=own+rollover,paid=winners*each;
    // The advertised jackpot isn't in the history. A pot clearly above the ordinary one shows there was one,
    // except for a lone Stryktipset winner, who may have got the guaranteed amount instead.
    const topped=winners>0&&paid>ordinary*1.05&&!(singleWinnerGuarantee&&winners===1);
    if(i>=RECENT){
      const base=typical(rounds.slice(0,i),round.closed);
      pairs.push([lift(topped?paid:base*share+rollover,base*share),Math.log(round.turnover/base)]);
    }
    rollover=winners?0:ordinary;
  });
  return pairs;
}

export function estimateTurnover(history,{closed,share,jackpot=0,rollover=0,learnFromPot=true,singleWinnerGuarantee=false}){
  const rounds=history.filter(r=>r.turnover>0);
  if(rounds.length<RECENT)return null;
  const base=typical(rounds,closed);
  if(!learnFromPot)return Math.round(base);
  const pairs=lessons(rounds,share,singleWinnerGuarantee);
  if(pairs.length<MIN_LEARN)return Math.round(base);
  const mean=k=>pairs.reduce((sum,p)=>sum+p[k],0)/pairs.length,mx=mean(0),my=mean(1);
  const spread=pairs.reduce((sum,[x])=>sum+(x-mx)**2,0);
  const slope=spread?pairs.reduce((sum,[x,y])=>sum+(x-mx)*(y-my),0)/spread:0;
  // Never guess beyond the largest pot seen so far.
  const x=Math.min(Math.max(...pairs.map(p=>p[0])),lift(Math.max(jackpot,base*share+rollover),base*share));
  return Math.round(base*Math.exp(my+slope*(x-mx)));
}
