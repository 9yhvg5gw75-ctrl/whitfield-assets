/* Whitfield Chess engine. White pieces are 1..6 (pawn, knight, bishop, rook, queen, king), black are negative.
   The board is 128 squares wide-format (0x88): square = row*16 + column, row 0 is black's back row. */
const P=1,N=2,B=3,R=4,Q=5,K=6;
const VAL=[0,100,320,330,500,950,0];
const DIR={2:[-33,-31,-18,-14,14,18,31,33],3:[-17,-15,15,17],4:[-16,-1,1,16],5:[-17,-16,-15,-1,1,15,16,17],6:[-17,-16,-15,-1,1,15,16,17]};
const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MATE=30000;

/* where each piece likes to stand (white's view, row 0 at the top) */
const T={
1:[0,0,0,0,0,0,0,0, 60,60,60,60,60,60,60,60, 22,24,30,36,36,30,24,22, 8,10,18,30,30,18,10,8, 2,4,12,26,26,10,4,2, 4,2,4,10,10,0,2,4, 4,8,8,-18,-18,10,8,4, 0,0,0,0,0,0,0,0],
2:[-50,-30,-20,-20,-20,-20,-30,-50, -30,-10,4,6,6,4,-10,-30, -18,8,16,20,20,16,8,-18, -16,6,20,26,26,20,6,-16, -16,4,18,24,24,18,4,-16, -20,4,14,14,14,14,4,-20, -32,-14,0,6,6,0,-14,-32, -50,-28,-22,-20,-20,-22,-28,-50],
3:[-18,-10,-10,-10,-10,-10,-10,-18, -8,4,2,2,2,2,4,-8, -6,4,10,12,12,10,4,-6, -4,8,10,16,16,10,8,-4, -4,6,14,16,16,14,6,-4, -4,12,12,10,10,12,12,-4, -6,14,4,6,6,4,14,-6, -18,-10,-14,-8,-8,-14,-10,-18],
4:[6,8,10,12,12,10,8,6, 14,18,20,20,20,20,18,14, -2,2,4,6,6,4,2,-2, -4,0,2,4,4,2,0,-4, -6,-2,0,2,2,0,-2,-6, -8,-2,0,2,2,0,-2,-8, -10,-4,0,4,4,0,-4,-10, -4,-2,6,12,12,8,-2,-4],
5:[-16,-6,0,4,4,0,-6,-16, -10,-4,2,4,4,2,-4,-10, -6,0,6,8,8,6,0,-6, -4,0,6,10,10,6,0,-4, -4,2,6,10,10,6,2,-4, -6,4,6,6,6,6,2,-6, -10,-2,6,6,6,2,-4,-10, -16,-10,-6,2,-2,-10,-12,-16],
6:[-60,-60,-60,-60,-60,-60,-60,-60, -50,-50,-50,-50,-50,-50,-50,-50, -46,-46,-50,-54,-54,-50,-46,-46, -40,-44,-48,-54,-54,-48,-44,-40, -30,-34,-40,-46,-46,-40,-34,-30, -14,-20,-26,-32,-32,-26,-20,-14, 8,6,-8,-20,-20,-10,8,8, 18,32,14,-6,0,-2,34,22]};
const KEND=[-40,-28,-18,-12,-12,-18,-28,-40, -22,-6,6,10,10,6,-6,-22, -12,8,22,28,28,22,8,-12, -12,8,26,34,34,26,8,-12, -14,4,22,30,30,22,4,-14, -18,-2,12,18,18,12,-2,-18, -26,-12,0,6,6,0,-12,-26, -46,-32,-22,-16,-16,-22,-32,-46];
const PASS=[0,130,80,46,24,12,8,0];

/* random numbers used to recognise a position seen before */
let seed=20261223;const rnd=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>0};
const Z=[];for(let i=0;i<13;i++){Z.push(new Uint32Array(128));for(let s=0;s<128;s++)Z[i][s]=rnd()}
const Z2=[];for(let i=0;i<13;i++){Z2.push(new Uint32Array(128));for(let s=0;s<128;s++)Z2[i][s]=rnd()}
const ZC=[...Array(16)].map(rnd),ZE=[...Array(9)].map(rnd),ZS=rnd(),ZS2=rnd();

class Game{
  constructor(fen=START){this.load(fen)}
  load(fen){
    const [b,t,c,e,h,f]=fen.split(' ');this.b=new Int8Array(128);let r=0,x=0;
    for(const ch of b){if(ch=='/'){r++;x=0}else if(ch>'0'&&ch<'9')x+=+ch;else{const i=' pnbrqk'.indexOf(ch.toLowerCase());const v=ch==ch.toLowerCase()?-i:i;this.b[r*16+x]=v;if(v==K)this.wk=r*16+x;if(v==-K)this.bk=r*16+x;x++}}
    this.t=t=='w'?1:-1;this.c=(c.includes('K')?1:0)|(c.includes('Q')?2:0)|(c.includes('k')?4:0)|(c.includes('q')?8:0);
    this.e=e=='-'?-1:(8-+e[1])*16+e.charCodeAt(0)-97;this.h=+(h||0);this.n=+(f||1);this.u=[];this.rehash();this.keys=[this.key()];
  }
  fen(){let s='';for(let r=0;r<8;r++){let z=0;for(let x=0;x<8;x++){const v=this.b[r*16+x];if(!v)z++;else{if(z)s+=z;z=0;const ch='.pnbrqk'[Math.abs(v)];s+=v>0?ch.toUpperCase():ch}}if(z)s+=z;if(r<7)s+='/'}
    const c=(this.c&1?'K':'')+(this.c&2?'Q':'')+(this.c&4?'k':'')+(this.c&8?'q':'');return `${s} ${this.t>0?'w':'b'} ${c||'-'} ${this.e<0?'-':sq(this.e)} ${this.h} ${this.n}`}
  rehash(){let a=0,d=0;for(let s=0;s<128;s++)if(!(s&0x88)&&this.b[s]){a^=Z[this.b[s]+6][s];d^=Z2[this.b[s]+6][s]}
    a^=ZC[this.c]^(this.e<0?0:ZE[this.e&7]);if(this.t<0){a^=ZS;d^=ZS2}this.k1=a>>>0;this.k2=d>>>0}
  key(){return this.k1*2097152+(this.k2&2097151)}
  attacked(s,by){const b=this.b;
    const pr=by>0?16:-16;let f=s+pr-1;if(!(f&0x88)&&b[f]==by*P)return true;f=s+pr+1;if(!(f&0x88)&&b[f]==by*P)return true;
    for(const d of DIR[2]){f=s+d;if(!(f&0x88)&&b[f]==by*N)return true}
    for(const d of DIR[6]){f=s+d;if(!(f&0x88)&&b[f]==by*K)return true}
    for(const d of DIR[3]){f=s+d;while(!(f&0x88)){const v=b[f];if(v){if(v==by*B||v==by*Q)return true;break}f+=d}}
    for(const d of DIR[4]){f=s+d;while(!(f&0x88)){const v=b[f];if(v){if(v==by*R||v==by*Q)return true;break}f+=d}}
    return false}
  check(){return this.attacked(this.t>0?this.wk:this.bk,-this.t)}
  /* a move is one number: from | to<<7 | promotion<<14 | flag<<17 (1 en passant, 2 castle, 3 pawn double step) */
  gen(caps){const b=this.b,t=this.t,o=[];
    for(let s=0;s<120;s++){if(s&0x88){s+=7;continue}const v=b[s]*t;if(v<=0)continue;
      if(v==P){const f=t>0?-16:16,last=t>0?0:7,home=t>0?6:1;let to=s+f;
        if(!(to&0x88)&&!b[to]){if(to>>4==last){for(const p of caps?[Q]:[Q,N,R,B])o.push(s|to<<7|p<<14)}else if(!caps){o.push(s|to<<7);if(s>>4==home&&!b[to+f])o.push(s|(to+f)<<7|3<<17)}}
        for(const d of[f-1,f+1]){to=s+d;if(to&0x88)continue;if(b[to]*t<0){if(to>>4==last)for(const p of caps?[Q]:[Q,N,R,B])o.push(s|to<<7|p<<14);else o.push(s|to<<7)}else if(to==this.e)o.push(s|to<<7|1<<17)}
      }else{const sl=v>=B&&v<=Q;for(const d of DIR[v]){let to=s+d;while(!(to&0x88)){const w=b[to]*t;if(w>0)break;if(w<0){o.push(s|to<<7);break}if(!caps)o.push(s|to<<7);if(!sl)break;to+=d}}
        if(v==K&&!caps){const r=t>0?112:0,ck=t>0?1:4,cq=t>0?2:8;
          if(s==r+4&&!this.attacked(s,-t)){if(this.c&ck&&!b[r+5]&&!b[r+6]&&!this.attacked(r+5,-t)&&!this.attacked(r+6,-t))o.push(s|(r+6)<<7|2<<17);
            if(this.c&cq&&!b[r+3]&&!b[r+2]&&!b[r+1]&&!this.attacked(r+3,-t)&&!this.attacked(r+2,-t))o.push(s|(r+2)<<7|2<<17)}}}
    }return o}
  put(s,v){const o=this.b[s];if(o){this.k1=(this.k1^Z[o+6][s])>>>0;this.k2=(this.k2^Z2[o+6][s])>>>0}this.b[s]=v;if(v){this.k1=(this.k1^Z[v+6][s])>>>0;this.k2=(this.k2^Z2[v+6][s])>>>0;if(v==K)this.wk=s;else if(v==-K)this.bk=s}}
  /* returns false (and puts everything back) if the move would leave your own king in check */
  make(m){const f=m&127,to=m>>7&127,p=m>>14&7,g=m>>17,t=this.t,v=this.b[f];let cap=this.b[to];
    this.u.push([m,cap,this.c,this.e,this.h,this.k1,this.k2]);
    this.k1^=ZC[this.c]^(this.e<0?0:ZE[this.e&7]);
    this.put(f,0);if(g==1){this.put(to+(t>0?16:-16),0);cap=1}this.put(to,p?p*t:v);
    if(g==2){const r=to&112;if((to&7)==6){this.put(r+5,this.b[r+7]);this.put(r+7,0)}else{this.put(r+3,this.b[r]);this.put(r,0)}}
    this.e=g==3?(f+to)>>1:-1;let c=this.c;if(c){if(v==K)c&=~3;else if(v==-K)c&=~12;for(const s of[f,to]){if(s==119)c&=~1;else if(s==112)c&=~2;else if(s==7)c&=~4;else if(s==0)c&=~8}}this.c=c;
    this.h=cap||Math.abs(v)==P?0:this.h+1;if(t<0)this.n++;
    this.k1=(this.k1^ZC[c]^(this.e<0?0:ZE[this.e&7])^ZS)>>>0;this.k2=(this.k2^ZS2)>>>0;this.t=-t;
    if(this.attacked(t>0?this.wk:this.bk,-t)){this.undo();return false}return true}
  undo(){const [m,cap,c,e,h,k1,k2]=this.u.pop(),f=m&127,to=m>>7&127,p=m>>14&7,g=m>>17,t=-this.t;this.t=t;const v=p?P*t:this.b[to];
    this.put(to,0);this.put(f,v);if(g==1)this.put(to+(t>0?16:-16),-t*P);else if(cap)this.put(to,cap);
    if(g==2){const r=to&112;if((to&7)==6){this.put(r+7,this.b[r+5]);this.put(r+5,0)}else{this.put(r,this.b[r+3]);this.put(r+3,0)}}
    this.c=c;this.e=e;this.h=h;if(t<0)this.n--;this.k1=k1;this.k2=k2}
  legal(){return this.gen().filter(m=>this.make(m)&&(this.undo(),true))}
  play(m){this.make(m);this.keys.push(this.key())}
  thin(){let n=0,bs=[];for(let s=0;s<120;s++){if(s&0x88)continue;const a=Math.abs(this.b[s]);if(!a||a==K)continue;if(a==P||a>=R)return false;n++;if(a==B)bs.push((s+(s>>4))&1);else bs.push(9)}return n<=1||(n==2&&bs[0]==bs[1]&&bs[0]!=9)}
  /* null while the game goes on */
  over(){if(!this.legal().length)return this.check()?'checkmate':'stalemate';if(this.thin())return 'material';if(this.h>=100)return 'fifty';const k=this.key();if(this.keys.filter(x=>x==k).length>=3)return 'threefold';return null}
  san(m){const f=m&127,to=m>>7&127,p=m>>14&7,g=m>>17,v=Math.abs(this.b[f]);let s;
    if(g==2)s=(to&7)==6?'O-O':'O-O-O';else{const x=this.b[to]||g==1;if(v==P)s=(x?sq(f)[0]+'x':'')+sq(to)+(p?'='+' PNBRQK'[p]:'');
      else{const o=this.legal().filter(q=>q!=m&&(q>>7&127)==to&&Math.abs(this.b[q&127])==v);let d='';if(o.length){if(!o.some(q=>(q&7)==(f&7)))d=sq(f)[0];else if(!o.some(q=>(q>>4&7)==(f>>4)))d=sq(f)[1];else d=sq(f)}s=' PNBRQK'[v]+d+(x?'x':'')+sq(to)}}
    this.make(m);const c=this.check();if(c)s+=this.legal().length?'+':'#';this.undo();return s}
}
const sq=s=>'abcdefgh'[s&7]+(8-(s>>4));

/* How good is this position for the side to move? `st` is the character: attack = love of going at the enemy king,
   guard = care for his own king, me = which colour the character is playing. */
const at8=s=>(s>>4)*8+(s&7);
const wf=new Uint8Array(8),bf=new Uint8Array(8),wp=new Uint8Array(16),bp=new Uint8Array(16);
const press=a=>a<8?0:Math.min(420,a+a*a/70|0);
function evaluate(g,st){
  const b=g.b,wk=g.wk,bk=g.bk;let mg=0,eg=0,ph=0,wb=0,bb=0,wn=0,bn=0,mob=0;wf.fill(0);bf.fill(0);
  for(let s=0;s<120;s++){if(s&0x88){s+=7;continue}const v=b[s];if(!v)continue;
    const w=v>0,a=w?v:-v,i=w?at8(s):at8(s^112),sg=w?1:-1;
    if(a==K){mg+=sg*T[6][i];eg+=sg*KEND[i];continue}
    const x=VAL[a]+T[a][i];mg+=sg*x;eg+=sg*(a==P?110+(T[1][i]>>1):x);
    if(a==P){if(w){wf[s&7]++;wp[wn++]=s}else{bf[s&7]++;bp[bn++]=s}continue}
    ph+=a==Q?4:a==R?2:1;if(a==B){if(w)wb++;else bb++}
    let n=0;const sl=a!=N;for(const d of DIR[a]){let t=s+d;while(!(t&0x88)){const q=b[t]*sg;if(q>0)break;n++;if(q||!sl)break;t+=d}}
    mob+=sg*(a==Q?n:a==R?n*2:n*4)}
  if(wb>1){mg+=28;eg+=40}if(bb>1){mg-=28;eg-=40}
  for(let i=0;i<wn;i++){const s=wp[i],x=s&7,r=s>>4;if(wf[x]>1){mg-=9;eg-=14}if(!(x&&wf[x-1])&&!(x<7&&wf[x+1])){mg-=11;eg-=13}
    let ps=true;for(let j=0;j<bn;j++)if(Math.abs((bp[j]&7)-x)<2&&bp[j]>>4<r){ps=false;break}if(ps){mg+=PASS[r]>>1;eg+=PASS[r]}}
  for(let i=0;i<bn;i++){const s=bp[i],x=s&7,r=s>>4;if(bf[x]>1){mg+=9;eg+=14}if(!(x&&bf[x-1])&&!(x<7&&bf[x+1])){mg+=11;eg+=13}
    let ps=true;for(let j=0;j<wn;j++)if(Math.abs((wp[j]&7)-x)<2&&wp[j]>>4>r){ps=false;break}if(ps){mg-=PASS[7-r]>>1;eg-=PASS[7-r]}}
  for(let s=0;s<120;s++){if(s&0x88){s+=7;continue}if(b[s]==R&&!wf[s&7])mg+=bf[s&7]?10:20;else if(b[s]==-R&&!bf[s&7])mg-=wf[s&7]?10:20}
  const mw=st.me>0,wA=press(ATT(g,1)),bA=press(ATT(g,-1));
  mg+=mob+wA*(mw?st.attack:st.guard)-bA*(mw?st.guard:st.attack)-cover(b,wk,1)*(mw?st.guard:1)+cover(b,bk,-1)*(mw?1:st.guard);eg+=mob;
  if(ph>24)ph=24;let r=(mg*ph+eg*(24-ph))/24;
  if(st.quiet)r+=(mw?1:-1)*(ph-12)*st.quiet;
  return (r*g.t+8)|0}
/* gaps in the pawns in front of a king */
function cover(b,k,sg){let c=0;for(let d=-1;d<2;d++){const x=(k&7)+d;if(x<0||x>7)continue;const a=k+d-16*sg,z=a-16*sg;if(!(a&0x88)&&b[a]==sg*P)continue;c+=!(z&0x88)&&b[z]==sg*P?9:24}return c}
function ATT(g,c){const b=g.b,ek=c>0?g.bk:g.wk;let t=0,n=0;
  for(let dy=-1;dy<2;dy++)for(let dx=-1;dx<2;dx++){const s=ek+dy*16+dx;if(s&0x88)continue;
    for(const d of DIR[2]){const f=s+d;if(!(f&0x88)&&b[f]==c*N){t+=7;n++}}
    for(const d of DIR[3]){let f=s+d;while(!(f&0x88)){const v=b[f];if(v){if(v==c*B){t+=6;n++}else if(v==c*Q){t+=11;n++}break}f+=d}}
    for(const d of DIR[4]){let f=s+d;while(!(f&0x88)){const v=b[f];if(v){if(v==c*R){t+=8;n++}else if(v==c*Q){t+=11;n++}break}f+=d}}}
  return n<3?t>>1:t}

/* ---------------- THE CHARACTERS (Book One) ----------------
   attack: how keenly he goes at your king.   guard: how much he worries about his own.
   quiet: above 0, he likes to keep pieces on and play a long game.   depth/ms: how far ahead, and how long, he thinks.
   margin: how far (in hundredths of a pawn) he'll stray from the best move to play in his own style.
   lapse: now and again he leaves something open. p = how often, gap = fewest moves between them, lo/hi = how costly. */
const WHO={
  hussain:{stats:[1,1,3,1],attack:.3,guard:.2,quiet:0,depth:1,ms:500,margin:60,nerves:.75,lapse:{p:.5,gap:1,from:3,lo:90,hi:560,kind:'miss'}},
  wayne:{stats:[1,1,4,3],attack:.3,guard:.4,quiet:7,depth:2,ms:900,margin:45,mercy:.78,lapse:{p:.6,gap:1,from:4,lo:130,hi:530,kind:'miss'}},
  andrew:{stats:[2,3,4,4],attack:.6,guard:1.7,quiet:2,depth:2,ms:1500,margin:18,punish:70,dig:2,lapse:{p:.3,gap:3,from:7,lo:80,hi:320,kind:'miss'}},
  david:{stats:[5,4,3,3],attack:2.1,guard:.45,quiet:0,depth:5,ms:1700,margin:24,charge:1,lapse:{p:.13,gap:7,from:9,lo:50,hi:180,kind:'charge'}},
  /* Lazarus: brilliant one move, careless the next */
  lazarus:{stats:[3,2,2,2],attack:1,guard:.5,quiet:0,depth:2,ms:900,margin:40,erratic:{shine:.4,slip:.62,lo:190,hi:950},lapse:{p:0,gap:9,from:4,lo:0,hi:560,kind:'miss'}},
  /* Shannon: reads how you're playing and always looks for the way forward */
  shannon:{stats:[4,3,4,2],attack:1.5,guard:.6,quiet:0,depth:3,ms:1200,margin:18,charge:1,adapt:'attack',lapse:{p:.34,gap:3,from:6,lo:80,hi:420,kind:'charge'}},
  /* Elizabeth: reads how you're playing, sits tight and leaves something that looks free */
  elizabeth:{stats:[3,3,4,5],attack:.8,guard:1.9,quiet:0,depth:4,ms:1300,margin:14,adapt:'defend',trap:30,lapse:{p:.1,gap:7,from:12,lo:50,hi:170,kind:'miss'}},
  /* Pyro: as strong as David, but patient; jumps on a mistake */
  pyro:{stats:[2,3,5,5],attack:.7,guard:1.6,quiet:0,depth:5,ms:1700,margin:8,punish:60,dig:2,lapse:{p:.08,gap:12,from:14,lo:50,hi:150,kind:'miss'}},
  lionel:{stats:[5,5,5,5],attack:1.3,guard:1.2,quiet:0,depth:30,ms:1300,margin:0}
};
/* openings each would choose, as white then as black */
const BOOK={
  hussain:['e4 e5 Nf3 d6','d4 d5 e3','e4 e5 d3','d4 Nf6 Nf3','c4 e5','Nf3 d5'],
  wayne:['d4 d5 Nf3 Nf6 e3 e6 Bd3','d4 Nf6 Nf3 e6 e3 d5 Bd3','e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 O-O d6','e4 c5 Nf3 d6 Bc4 Nf6 d3','d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7','c4 e5 Nc3 Nf6','Nf3 d5 d4 Nf6'],
  andrew:['d4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3','d4 Nf6 Bf4 e6 e3 d5 Nf3','e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6','e4 c6 Nf3 d5 Nc3 Bg4','d4 d5 c4 c6 Nf3 Nf6 Nc3 e6','c4 c6 e4 d5','Nf3 d5 g3 c6'],
  david:['e4 e5 f4 exf4 Nf3 g5 h4','e4 e5 f4 d5 exd5 e4','e4 c5 d4 cxd4 c3 dxc3 Nxc3','e4 e6 d4 d5 e5','e4 c6 d4 d5 f3','e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7','d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O','d4 Nf6 Nf3 g6','c4 e5 Nc3 f5','Nf3 f5'],
  lazarus:['e4 e5 Nf3 Nc6 Bc4 Nd4','e4 e5 Qh5 Nc6 Bc4 g6','e4 d5 exd5 Qxd5 Nc3 Qa5','d4 e5 dxe5 Nc6','b4 e5','Nf3 d5','c4 e5','e4 e5 Nf3 f6','d4 d5'],
  shannon:['e4 e5 Nf3 Nc6 d4 exd4 Bc4 Nf6','e4 e5 Nf3 Nc6 Bc4 Nf6','e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5','e4 e6 d4 d5 Nc3 Nf6','e4 c6 d4 d5 exd5 cxd5 c4','d4 d5 c4 e5','d4 Nf6 c4 e5','c4 e5 Nc3 Nf6','Nf3 d5 d4 Nf6'],
  elizabeth:['d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3','d4 Nf6 c4 e6 Nf3 d5 g3 Be7 Bg2 O-O','d4 Nf6 Nf3 e6 e3 d5 Bd3 c5 c3','e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3','e4 e6 d4 d5 Nc3 Be7','e4 e6 Nf3 d5','c4 e6 Nc3 d5','Nf3 d5 g3 Nf6 Bg2 e6'],
  pyro:['e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7','e4 c6 d4 d5 e5 Bf5','e4 c6 Nf3 d5','d4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O','d4 Nf6 Nf3 e6 c4 b6','d4 d5 c4 c6 Nf3 Nf6 e3 Bf5','Nf3 d5 g3 Nf6 Bg2 c6 O-O','Nf3 Nf6 c4 e6 g3 d5 Bg2 Be7','c4 e6 Nf3 d5'],
  lionel:['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O','e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6','e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6','e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5','e4 e5 Bc4 Nf6 d3 c6','d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5','d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3','c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5','Nf3 d5 d4 Nf6 c4 e6','d4 d5 Bf4 Nf6 e3 c5']
};
const LINES={};for(const w in BOOK)LINES[w]=BOOK[w].map(l=>l.split(' '));

const TS=1<<18,TK=new Float64Array(TS),TM=new Int32Array(TS),TV=new Int16Array(TS),TD=new Int8Array(TS),TF=new Uint8Array(TS);
let ttFor='';const KILL=[...Array(80)].map(()=>[0,0]),HIST=new Int32Array(13*128);
let G,ST,stopAt,nodes,out;
const now=()=>typeof performance!='undefined'?performance.now():Date.now();
const vic=m=>{const c=Math.abs(G.b[m>>7&127]);return c||(m>>17==1?P:0)};
function order(ms,hm,ply){const s=ms.map(m=>{if(m==hm)return 1e9;const c=vic(m),p=m>>14&7;if(c||p)return 1e7+c*64+p*8-Math.abs(G.b[m&127]);const k=KILL[ply];return m==k[0]?9e6:m==k[1]?8e6:HIST[(G.b[m&127]+6)*128+(m>>7&127)]});
  const o=ms.map((_,i)=>i).sort((a,b)=>s[b]-s[a]);return o.map(i=>ms[i])}
function quiesce(al,be,ply){
  if((++nodes&1023)==0&&now()>stopAt){out=true;return 0}
  const e=evaluate(G,ST);if(e>=be||ply>60)return e;if(e>al)al=e;
  for(const m of order(G.gen(true),0,ply)){if(e+VAL[vic(m)]+(m>>14&7?800:0)+180<al)continue;if(!G.make(m))continue;const v=-quiesce(-be,-al,ply+1);G.undo();if(out)return 0;if(v>=be)return v;if(v>al)al=v}
  return al}
const PATH=new Float64Array(400);let base=0;
function search(d,al,be,ply,nul){
  if((++nodes&1023)==0&&now()>stopAt){out=true;return 0}
  const k=G.key();PATH[base+ply]=k;
  if(ply){if(G.h>=100||G.thin())return 0;for(let i=base+ply-2,n=G.h;i>=0&&n>1;i-=2,n-=2)if(PATH[i]==k)return 0}
  const chk=G.check();if(chk)d++;if(d<=0)return quiesce(al,be,ply);if(ply>70)return evaluate(G,ST);
  const ti=G.k1&TS-1;let hm=0;if(TK[ti]==k){hm=TM[ti];if(TD[ti]>=d&&ply){let v=TV[ti];if(v>MATE-200)v-=ply;else if(v<200-MATE)v+=ply;const f=TF[ti];if(f==1||(f==2&&v>=be)||(f==3&&v<=al))return v}}
  const pv=be-al>1;
  if(!pv&&!chk&&nul&&d>2&&big()){const e=evaluate(G,ST);if(e>=be){const oe=G.e,k1=G.k1,k2=G.k2;G.k1=(k1^ZS^(oe<0?0:ZE[oe&7]))>>>0;G.k2=(k2^ZS2)>>>0;G.e=-1;G.t=-G.t;const v=-search(d-3,-be,1-be,ply+1,false);G.t=-G.t;G.e=oe;G.k1=k1;G.k2=k2;if(out)return 0;if(v>=be&&v<MATE-200)return v}}
  let best=-MATE,bm=0,n=0;const a0=al;
  for(const m of order(G.gen(),hm,ply)){const q=!vic(m)&&!(m>>14&7);if(!G.make(m))continue;n++;let v;
    if(n==1)v=-search(d-1,-be,-al,ply+1,true);
    else{let r=0;if(d>2&&n>3&&q&&!chk){r=n>10?2:1;if(d>5&&n>16)r++}v=-search(d-1-r,-al-1,-al,ply+1,true);if(!out&&v>al&&r)v=-search(d-1,-al-1,-al,ply+1,true);if(!out&&v>al&&v<be)v=-search(d-1,-be,-al,ply+1,true)}
    G.undo();if(out)return 0;
    if(v>best){best=v;bm=m;if(v>al){al=v;if(v>=be){if(q){const kl=KILL[ply];if(kl[0]!=m){kl[1]=kl[0];kl[0]=m}HIST[(G.b[m&127]+6)*128+(m>>7&127)]+=d*d}break}}}}
  if(!n)return chk?ply-MATE:0;
  if(TK[ti]!=k||TD[ti]<=d){let v=best;if(v>MATE-200)v+=ply;else if(v<200-MATE)v-=ply;TK[ti]=k;TM[ti]=bm;TV[ti]=v;TD[ti]=d;TF[ti]=best>=be?2:best>a0?1:3}
  return best}
function big(){const t=G.t;for(let s=0;s<120;s++){if(s&0x88){s+=7;continue}const v=G.b[s]*t;if(v>P&&v<K)return true}return false}

/* Score every move. Those more than `span` behind the best only get "worse than that". */
function rank(depth,ms,span){
  out=false;nodes=0;stopAt=now()+ms;let L=G.legal().map(m=>({m,v:0})),done=L,dd=0;
  for(let d=1;d<=depth;d++){let best=-MATE;const R=[];
    for(const {m} of L){G.make(m);let v;const al=best==-MATE?-MATE:Math.max(-MATE,best-span-1);
      if(best==-MATE||span)v=-search(d-1,-MATE,-al,1,true);else{v=-search(d-1,-best-1,-best,1,true);if(!out&&v>best)v=-search(d-1,-MATE,-best,1,true)}
      G.undo();if(out)break;R.push({m,v});if(v>best)best=v}
    if(out){if(!span&&R.length&&d>1){const t=R.reduce((a,b)=>b.v>a.v?b:a);if(t.m!=done[0].m&&t.v>R[0].v){done=[t,...done.filter(x=>x.m!=t.m)]}}break}
    L=R.map((x,i)=>[x,i]).sort((a,b)=>b[0].v-a[0].v||a[1]-b[1]).map(x=>x[0]);done=L;dd=d;if(Math.abs(L[0].v)>MATE-100||L.length==1&&d>3)break;if(!span&&now()>stopAt-ms*.45)break}
  return {L:done,d:dd}}

/* how hard has the other side been coming, 0 to 1, from their last few moves */
function press_(sans,t){let a=0,n=0;for(let i=sans.length-1;i>=0&&n<8;i-=2,n++){const s=sans[i],k=s.match(/([1-8])(?!.*[1-8])/),rk=k?+k[1]:0,deep=t>0?rk&&rk<=4:rk>=5;a+=(s.includes('+')?1.4:0)+(s.includes('x')?.6:0)+(deep?.7:0)}
  return n<4?.5:Math.min(1,Math.round(a/n/1.1*4)/4)}
/* How tempting is the wrong answer to this move? Finds the reply that looks best at a glance and sees what it really costs. */
function bait(m,ms){const st=stopAt;G.make(m);const b0=base;PATH[++base]=G.key();let out_=0,lure='';
  const A=rank(1,60,900).L;
  if(A.length>2){const B=rank(4,ms,900).L,real=new Map(B.map(x=>[x.m,x.v])),glance=A[0],v=real.get(glance.m);
    if(v!=null&&B[0].m!=glance.m){out_=Math.min(500,B[0].v-v);lure=G.san(glance.m)}}
  base=b0;G.undo();stopAt=st;out=false;return [out_,lure]}
const pick=(L,w,r)=>{let s=0;const c=L.map(x=>s+=w(x));const z=r()*s;return L[c.findIndex(v=>v>=z)]||L[0]};
/* The character chooses. `mem` is what he remembers between moves. r = random source */
function think(game,who,mem={},sans=[],r=Math.random){
  const c=WHO[who];G=game;ST={attack:c.attack,guard:c.guard,quiet:c.quiet,me:G.t};
  /* those who adapt: the harder you come, the more Shannon counters and the tighter Elizabeth closes up; sit back and Shannon comes for you */
  const heat=c.adapt?press_(sans,G.t):0;
  if(c.adapt=='attack'){ST.attack=2.2-.7*heat;ST.guard=.35+.7*heat}
  if(c.adapt=='defend'){ST.attack=.6+.5*(1-heat);ST.guard=1.3+1.2*heat}
  const tag=who+G.t+(c.adapt?heat:'');if(ttFor!=tag){TK.fill(0);ttFor=tag;HIST.fill(0)}else for(let i=0;i<HIST.length;i++)HIST[i]>>=3;for(const k of KILL)k[0]=k[1]=0;
  const h=G.keys.slice(-Math.min(G.h+1,120));for(let i=0;i<h.length;i++)PATH[i]=h[i];base=h.length-1;
  const n=(mem.n||0)+1,since=(mem.since??99)+1;const say=(m,v,why,x={})=>({m,v,why,mem:{n,since,last:v,...x}});
  /* opening */
  const bk=LINES[who].filter(l=>l.length>sans.length&&sans.every((s,i)=>s==l[i]));
  if(bk.length){const s=bk[r()*bk.length|0][sans.length],m=G.legal().find(q=>G.san(q)==s);if(m)return say(m,0,'opening')}
  const moves=G.legal();if(moves.length==1)return say(moves[0],mem.last||0,'forced');
  if(c.erratic){const z=c.erratic,q=rank(5,c.ms,z.hi+10).L,b=q[0].v,was=mem.trick;
    if(Math.abs(b)<MATE-200){
      const bad=q.filter(x=>b-x.v>=z.lo&&b-x.v<=z.hi&&x.v>200-MATE);
      if(was!='slip'&&n>2&&bad.length&&r()<z.slip){const x=bad[r()*bad.length|0];return say(x.m,x.v,'lapse',{trick:'slip'})}}
    if(was=='slip'||r()<z.shine)return say(q[0].m,b,'best',{trick:'shine'});
    const {L}=rank(2,400,c.margin+10),x=pick(L.filter(x=>L[0].v-x.v<=c.margin),x=>Math.exp((x.v-L[0].v)/20),r);return say(x.m,x.v,'style',{trick:''})}
  if(who=='lionel'){const {L,d}=rank(c.depth,c.ms,0);return say(L[0].m,L[0].v,'best',{d})}
  const lp=c.lapse,span=Math.max(c.margin,lp.hi)+10;let {L,d}=rank(c.depth,c.ms,span),best=L[0].v;
  /* Andrew: you've just made a mistake, so he stops and looks harder */
  if(c.punish&&mem.last!=null&&best-mem.last>c.punish){const z=rank(c.depth+(c.dig||3),c.ms*1.6,0);return say(z.L[0].m,z.L[0].v,'punish',{d:z.d})}
  const mating=best>MATE-200,lost=best<200-MATE;
  if(c.mercy&&mating&&MATE-best>1&&r()<c.mercy){const q=L.filter(x=>x.v>150&&x.v<MATE-200);if(q.length)return say(q[0].m,q[0].v,'mercy')}
  /* King Wayne sees the chance you've given him, but doesn't always have it in him to take it */
  if(c.mercy&&!mating&&!lost&&mem.last!=null&&best-mem.last>130&&r()<c.mercy){const q=L.filter(x=>x.v<=best-90&&x.v>=mem.last-50);if(q.length)return say(q[0].m,q[0].v,'mercy')}
  if(mating||lost)return say(L[0].m,best,'best',{d});
  const ek=G.t>0?G.bk:G.wk,dist=s=>Math.max(Math.abs((s>>4)-(ek>>4)),Math.abs((s&7)-(ek&7)));
  const bold=x=>{const f=x.m&127,to=x.m>>7&127,v=Math.abs(G.b[f]);G.make(x.m);const k=G.check();G.undo();return (k?3:0)+(vic(x.m)?1.2:0)+Math.max(0,dist(f)-dist(to))*(v==P?.9:.8)+(v==P&&dist(to)<4?1:0)};
  if(n>=lp.from&&since>lp.gap&&r()<(c.nerves&&(G.check()||best<-80)?c.nerves:lp.p)){  /* Hussain goes to pieces when he's in trouble */
    const lo=lp.lo,hi=lp.hi;let q=L.filter(x=>best-x.v>=lo&&best-x.v<=hi&&x.v>200-MATE);
    if(lp.kind=='charge')q=q.filter(x=>bold(x)>=1.2);
    if(q.length){const x=pick(q,x=>lp.kind=='charge'?bold(x)**2:1,r);return say(x.m,x.v,'lapse',{since:0,d})}}
  const near=L.filter(x=>best-x.v<=c.margin);
  if(c.trap&&near.length>1){let t=null,tv=0,lure='';for(const x of near.slice(0,6)){const [b,l]=bait(x.m,140),v=b-(best-x.v)*3;if(v>tv){tv=v;t=x;lure=l}}if(t&&tv>=90)return say(t.m,t.v,'trap',{d,trick:'trap',lure})}
  const x=c.charge?pick(near,x=>(.3+bold(x))*Math.exp((x.v-best)/18),r):c.mercy?pick(near,x=>Math.exp((x.v-best)/16)*(vic(x.m)>P&&best<250?.5:1),r):pick(near,x=>Math.exp((x.v-best)/7),r);
  return say(x.m,x.v,x.m==L[0].m?'best':'style',{d})}

/* when loaded as a helper in the background, wait for a position and answer with a move */
function answer({id,who,sans,mem,hint,ch,fen,depth}){const g=new Game(fen||START);WHO.lionel.depth=depth||30;for(const s of sans)g.play(g.legal().find(m=>g.san(m)==s));
  if(hint){G=g;ST={attack:1,guard:1,quiet:0,me:g.t};ttFor='';TK.fill(0);const h=g.keys.slice(-Math.min(g.h+1,120));for(let i=0;i<h.length;i++)PATH[i]=h[i];base=h.length-1;return {id,hint:g.san(rank(12,700,0).L[0].m)}}
  const x=think(g,who,mem,fen?['x','x',...sans]:sans),san=g.san(x.m);if(ch)return {id,san,why:x.why,mem:x.mem};  /* a set-up board has no opening to follow */
  return {id,san,why:x.why,mem:x.mem,...judge(sans)}}
/* Was the move the player just made a poor one, a good one or neither? Only used for what the character says. */
function judge(sans){if(sans.length<5)return {};const g=new Game();let prev=0;for(const s of sans.slice(0,-1)){prev=g.legal().find(m=>g.san(m)==s);g.play(prev)}
  const m=g.legal().find(m=>g.san(m)==sans[sans.length-1]);
  G=g;ST={attack:1,guard:1,quiet:0,me:g.t};ttFor='';TK.fill(0);const h=g.keys.slice(-Math.min(g.h+1,120));for(let i=0;i<h.length;i++)PATH[i]=h[i];base=h.length-1;
  const {L,d}=rank(6,260,400);if(d<3)return {};
  const top=L[0].v,v=L.find(x=>x.m==m).v,back=sans[sans.length-2].includes('x')&&(m>>7&127)==(prev>>7&127);
  const tide=v>=200?'behind':v<=-200?'ahead':'';   /* how the character is doing */
  return {tide,judge:L.length<4?'':top-v>=130&&top>-700&&v<500?'poor':L[0].m==m&&top-L[1].v>=70&&top>-500&&!back?'good':''}}
if(typeof WorkerGlobalScope!='undefined'&&self instanceof WorkerGlobalScope)self.onmessage=e=>self.postMessage(answer(e.data));
if(typeof module!='undefined')module.exports={Game,evaluate,think,rank,WHO,MATE,VAL,sq,START};
