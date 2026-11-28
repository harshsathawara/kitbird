import * as L from './pdfLogic.js';
import assert from 'node:assert/strict';
let n=0; const ok=(c,m)=>{assert.ok(c,m);n++;console.log('ok',m)};

// 1 text grouping
const items=[
 {str:'Hello',transform:[12,0,0,12,50,700],width:30},{str:'world',transform:[12,0,0,12,85,700],width:30},
 {str:'second line of text.',transform:[12,0,0,12,50,686],width:100},
 {str:'Big Title',transform:[20,0,0,20,50,740],width:80},
 {str:'Para two',transform:[12,0,0,12,50,640],width:40},
];
const lines=L.groupLines(items);
ok(lines.length===4 && lines[0].text==='Big Title' && lines[1].text==='Hello world','groupLines order+join');
const paras=L.toParagraphs(lines);
ok(paras[0].head && paras.length===3 && paras[1].text==='Hello world second line of text.','toParagraphs merges wrapped lines, keeps heading');

// 2 word diff
const d=L.wordDiff('the quick brown fox jumps','the slow brown fox leaps over');
const add=d.filter(x=>x.t==='add').map(x=>x.w), del=d.filter(x=>x.t==='del').map(x=>x.w);
ok(JSON.stringify(add)==='["slow","leaps","over"]'&&JSON.stringify(del)==='["quick","jumps"]','wordDiff adds/dels '+add+' | '+del);
ok(L.wordDiff('a b c','a b c').every(x=>x.t==='same'),'wordDiff identical');

// 3 pixel diff
const a=new Uint8ClampedArray(4*4).fill(255), b=new Uint8ClampedArray(a); b[0]=0;b[1]=0;b[2]=0;
ok(L.diffPixels(a,b,2,2).count===1,'diffPixels counts 1');

// 4 redact: aadhaar split across items
const vt=[1,0,0,-1,0,800]; // flip y like pdf.js viewport at scale 1
const it=[{str:'ID 1234',transform:[10,0,0,10,100,700],width:35},{str:'5678 9012 end',transform:[10,0,0,10,140,700],width:60}];
const r=L.findRects(it,vt,1,L.PATTERNS.aadhaar.re);
ok(r.length===2,'aadhaar split over 2 items -> 2 rects, got '+r.length);
ok(r[0].x>112&&r[0].x<116,'first rect starts after "ID " (x='+r[0].x.toFixed(1)+')');
ok(Math.abs(r[0].y-(100-10*.88))<1,'rect y in viewport space '+r[0].y);
ok(L.findRects([{str:'ABCDE1234F',transform:[10,0,0,10,0,0],width:50}],[1,0,0,1,0,0],1,L.PATTERNS.pan.re).length===1,'PAN');
ok(L.findRects([{str:'call 9876543210 now',transform:[10,0,0,10,0,0],width:90}],[1,0,0,1,0,0],1,L.PATTERNS.phone.re).length===1,'phone');
const rx=new RegExp(L.escapeRe('a.b(c)'),'gi'); ok(rx.test('xxA.B(C)'),'escapeRe');

// 5 wrap + layout
const meas=t=>t.length*5;
const wl=L.wrapText('aaaa bbbb cccc dddd',50,meas); ok(JSON.stringify(wl)==='["aaaa bbbb","cccc dddd"]','wrapText '+wl);
ok(L.wrapText('x'.repeat(30),50,meas).length===3,'wrapText breaks long word');
let pages=0,texts=[]; const be={newPage(){pages++},measure:meas,text(x,y,t){texts.push([x,y,t])},line(){}};
L.layoutBlocks(Array.from({length:120},(_,i)=>({type:'p',text:'line '+i})),be,{pw:595,ph:842});
ok(pages>=2&&texts.every(t=>t[1]<=842),'layout paginates into '+pages+' pages');
pages=0;L.layoutBlocks([{type:'row',cells:['a','b','c'],widths:[.2,.3,.5],bold:true}],be,{pw:595,ph:842});ok(pages===1,'row layout');
ok(L.WINANSI.test('Hello, café — “ok”')&&!L.WINANSI.test('₹100')&&!L.WINANSI.test('નમસ્તે'),'WINANSI detection');

// 6 homography / warp
const q=[[10,20],[90,10],[95,80],[5,90]], H=L.homography(q,100,100);
const proj=(u,v)=>{const d=H[6]*u+H[7]*v+1;return [(H[0]*u+H[1]*v+H[2])/d,(H[3]*u+H[4]*v+H[5])/d]};
const cs=[[0,0],[100,0],[100,100],[0,100]];
ok(cs.every((c,i)=>{const p=proj(...c);return Math.hypot(p[0]-q[i][0],p[1]-q[i][1])<1e-6}),'homography maps corners exactly');

// 7 detectQuad on synthetic tilted sheet + warp recovers content
const w=200,h=160,img=new Uint8ClampedArray(w*h*4);
const poly=[[40,30],[170,45],[160,135],[25,120]];
const inside=(x,y)=>{let s=0;for(let i=0;i<4;i++){const [x1,y1]=poly[i],[x2,y2]=poly[(i+1)%4];const c=(x2-x1)*(y-y1)-(y2-y1)*(x-x1);s+=c>=0?1:-1}return Math.abs(s)===4};
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=(y*w+x)*4,v=inside(x,y)?235:40;img[o]=img[o+1]=img[o+2]=v;img[o+3]=255}
const dq=L.detectQuad(img,w,h); ok(!!dq,'detectQuad found sheet');
const err=dq.map((p,i)=>Math.hypot(p[0]-poly[i][0],p[1]-poly[i][1])); ok(Math.max(...err)<6,'corner error px: '+err.map(e=>e.toFixed(1)));
const [W2,H2]=L.quadSize(dq); const out=L.warpQuad(img,w,h,dq,W2,H2);
let white=0;for(let i=0;i<W2*H2;i++) if(out[i*4]>200) white++; ok(white/(W2*H2)>0.93,'warped output is mostly sheet '+(white/(W2*H2)).toFixed(3)+' size '+W2+'x'+H2);
ok(L.detectQuad(new Uint8ClampedArray(w*h*4).fill(0).map((_,i)=>i%4===3?255:30),w,h)===null,'blank dark image -> null');

// 8 filters: text-like image on uneven lighting -> bw gives black text, white paper
const fw=120,fh=80,f=new Uint8ClampedArray(fw*fh*4);
for(let y=0;y<fh;y++)for(let x=0;x<fw;x++){const o=(y*fw+x)*4,shade=120+x*1.0,txt=(y>30&&y<34&&x>20&&x<100);const v=txt?shade*0.35:shade;f[o]=f[o+1]=f[o+2]=v;f[o+3]=255}
L.applyFilter(f,fw,fh,'bw');
const px=(x,y)=>f[(y*fw+x)*4];
ok(px(50,32)===0&&px(50,10)===255&&px(110,10)===255&&px(25,32)===0,'bw: text black, uneven paper white');
const e=new Uint8ClampedArray(40*40*4);for(let i=0;i<1600;i++){e[i*4]=e[i*4+1]=e[i*4+2]=100+(i%50);e[i*4+3]=255}
L.applyFilter(e,40,40,'enhance'); ok(Math.max(...Array.from({length:1600},(_,i)=>e[i*4]))>240,'enhance stretches levels');
console.log('\nALL',n,'checks passed');
