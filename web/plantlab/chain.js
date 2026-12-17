/* CETI regula_core identity + block ledger for the plantlab simulation.
   Mirrors ceti-node spec: secp256k1 identity (identity.dat JSON),
   node_id = jn1 + HASH160(uncompressed pubkey), CETI fingerprint,
   blocks = SHA256d(canonical({version,prev_hash,time,nonce,payload}))
   signed ECDSA-SHA256d-DER (RFC 6979), chained by prev_hash. */
(function(){
'use strict';
/* ---------- byte helpers ---------- */
const te=new TextEncoder();
const u8=a=>new Uint8Array(a);
const hex=b=>[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
const unhex=h=>u8(h.match(/../g).map(x=>parseInt(x,16)));
const cat=(...arrs)=>{let n=arrs.reduce((s,a)=>s+a.length,0),o=new Uint8Array(n),p=0;for(const a of arrs){o.set(a,p);p+=a.length}return o};
/* ---------- SHA-256 (sync) ---------- */
const K256=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const rotr=(x,n)=>(x>>>n)|(x<<(32-n));
function sha256(msg){
 const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
 const ml=msg.length,padLen=((ml+9+63)>>6<<6);
 const buf=new Uint8Array(padLen);buf.set(msg);buf[ml]=0x80;
 const dv=new DataView(buf.buffer);dv.setUint32(padLen-4,(ml*8)>>>0);dv.setUint32(padLen-8,Math.floor(ml/0x20000000));
 const w=new Uint32Array(64);
 for(let off=0;off<padLen;off+=64){
  for(let i=0;i<16;i++)w[i]=dv.getUint32(off+i*4);
  for(let i=16;i<64;i++){const s0=rotr(w[i-15],7)^rotr(w[i-15],18)^(w[i-15]>>>3),s1=rotr(w[i-2],17)^rotr(w[i-2],19)^(w[i-2]>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)|0}
  let[a,b,c,d,e,f,g,h]=H;
  for(let i=0;i<64;i++){const S1=rotr(e,6)^rotr(e,11)^rotr(e,25),ch=(e&f)^(~e&g),t1=(h+S1+ch+K256[i]+w[i])|0,S0=rotr(a,2)^rotr(a,13)^rotr(a,22),mj=(a&b)^(a&c)^(b&c),t2=(S0+mj)|0;h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0}
  H[0]=(H[0]+a)|0;H[1]=(H[1]+b)|0;H[2]=(H[2]+c)|0;H[3]=(H[3]+d)|0;H[4]=(H[4]+e)|0;H[5]=(H[5]+f)|0;H[6]=(H[6]+g)|0;H[7]=(H[7]+h)|0;
 }
 const out=new Uint8Array(32),od=new DataView(out.buffer);H.forEach((x,i)=>od.setUint32(i*4,x>>>0));return out;
}
const sha256d=b=>sha256(sha256(b));
/* ---------- RIPEMD-160 ---------- */
function ripemd160(msg){
 const r1=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,7,4,13,1,10,6,15,3,12,0,9,5,2,14,11,8,3,10,14,4,9,15,8,1,2,7,0,6,13,11,5,12,1,9,11,10,0,8,12,4,13,3,7,15,14,5,6,2,4,0,5,9,7,12,2,10,14,1,3,8,11,6,15,13];
 const r2=[5,14,7,0,9,2,11,4,13,6,15,8,1,10,3,12,6,11,3,7,0,13,5,10,14,15,8,12,4,9,1,2,15,5,1,3,7,14,6,9,11,8,12,2,10,0,4,13,8,6,4,1,3,11,15,0,5,12,2,13,9,7,10,14,12,15,10,4,1,5,8,7,6,2,13,14,0,3,9,11];
 const s1=[11,14,15,12,5,8,7,9,11,13,14,15,6,7,9,8,7,6,8,13,11,9,7,15,7,12,15,9,11,7,13,12,11,13,6,7,14,9,13,15,14,8,13,6,5,12,7,5,11,12,14,15,14,15,9,8,9,14,5,6,8,6,5,12,9,15,5,11,6,8,13,12,5,12,13,14,11,8,5,6];
 const s2=[8,9,9,11,13,15,15,5,7,7,8,11,14,14,12,6,9,13,15,7,12,8,9,11,7,7,12,7,6,15,13,11,9,7,15,11,8,6,6,14,12,13,5,14,13,13,7,5,15,5,8,11,14,14,6,14,6,9,12,9,12,5,15,8,8,5,12,9,12,5,14,6,8,13,6,5,15,13,11,11];
 const rol=(x,n)=>(x<<n)|(x>>>(32-n));
 const f=(j,x,y,z)=>j<16?x^y^z:j<32?(x&y)|(~x&z):j<48?(x|~y)^z:j<64?(x&z)|(y&~z):x^(y|~z);
 const K1=[0,0x5a827999,0x6ed9eba1,0x8f1bbcdc,0xa953fd4e],K2=[0x50a28be6,0x5c4dd124,0x6d703ef3,0x7a6d76e9,0];
 const ml=msg.length,padLen=((ml+9+63)>>6<<6),buf=new Uint8Array(padLen);buf.set(msg);buf[ml]=0x80;
 const dv=new DataView(buf.buffer);dv.setUint32(padLen-8,(ml*8)>>>0,true);dv.setUint32(padLen-4,Math.floor(ml/0x20000000),true);
 let h0=0x67452301,h1=0xefcdab89,h2=0x98badcfe,h3=0x10325476,h4=0xc3d2e1f0;
 for(let off=0;off<padLen;off+=64){
  const X=[];for(let i=0;i<16;i++)X[i]=dv.getUint32(off+i*4,true);
  let[a1,b1,c1,d1,e1]=[h0,h1,h2,h3,h4],[a2,b2,c2,d2,e2]=[h0,h1,h2,h3,h4];
  for(let j=0;j<80;j++){
   let t=(rol((a1+f(j,b1,c1,d1)+X[r1[j]]+K1[j>>4])|0,s1[j])+e1)|0;a1=e1;e1=d1;d1=rol(c1,10);c1=b1;b1=t;
   t=(rol((a2+f(79-j,b2,c2,d2)+X[r2[j]]+K2[j>>4])|0,s2[j])+e2)|0;a2=e2;e2=d2;d2=rol(c2,10);c2=b2;b2=t;
  }
  const t=(h1+c1+d2)|0;h1=(h2+d1+e2)|0;h2=(h3+e1+a2)|0;h3=(h4+a1+b2)|0;h4=(h0+b1+c2)|0;h0=t;
 }
 const out=new Uint8Array(20),od=new DataView(out.buffer);[h0,h1,h2,h3,h4].forEach((x,i)=>od.setUint32(i*4,x>>>0,true));return out;
}
const hash160=b=>ripemd160(b); /* CETI signing.py: hash160 = RIPEMD160(pubkey) directly */
/* ---------- secp256k1 (BigInt) ---------- */
const P=0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2Fn;
const N=0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
const Gx=0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n;
const Gy=0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n;
const mod=(a,m)=>((a%m)+m)%m;
function modInv(a,m){let[or,r]=[mod(a,m),m],[os,s]=[1n,0n];while(r){const q=or/r;[or,r]=[r,or-q*r];[os,s]=[s,os-q*s]}return mod(os,m)}
/* Jacobian arithmetic + fixed-base G table: signing was ~45ms with affine modInv-per-add;
   this brings it under ~5ms so chain commits stop starving the audio scheduler. */
const INF=null;
function jDouble(p){if(!p)return null;const[X,Y,Z]=p;if(Y===0n)return null;
 const Y2=mod(Y*Y,P),S=mod(4n*X*Y2,P),M=mod(3n*X*X,P),T=mod(M*M-2n*S,P);
 return[T,mod(M*(S-T)-8n*Y2*Y2,P),mod(2n*Y*Z,P)]}
function jAdd(p,q){if(!p)return q;if(!q)return p;const[X1,Y1,Z1]=p,[X2,Y2,Z2]=q;
 const Z1s=mod(Z1*Z1,P),Z2s=mod(Z2*Z2,P),U1=mod(X1*Z2s,P),U2=mod(X2*Z1s,P);
 const S1=mod(Y1*Z2*Z2s,P),S2=mod(Y2*Z1*Z1s,P);
 if(U1===U2)return S1===S2?jDouble(p):null;
 const H=mod(U2-U1,P),R=mod(S2-S1,P),H2=mod(H*H,P),H3=mod(H*H2,P);
 const X3=mod(R*R-H3-2n*U1*H2,P);
 return[X3,mod(R*(U1*H2-X3)-S1*H3,P),mod(H*Z1*Z2,P)]}
function jAddAff(p,a){if(!p)return[a[0],a[1],1n];const[X1,Y1,Z1]=p;
 const Z1s=mod(Z1*Z1,P),U2=mod(a[0]*Z1s,P),S2=mod(a[1]*Z1*Z1s,P);
 if(U2===X1)return S2===Y1?jDouble(p):null;
 const H=mod(U2-X1,P),R=mod(S2-Y1,P),H2=mod(H*H,P),H3=mod(H*H2,P);
 const X3=mod(R*R-H3-2n*X1*H2,P);
 return[X3,mod(R*(X1*H2-X3)-Y1*H3,P),mod(H*Z1,P)]}
function toAffine(p){if(!p)return null;const zi=modInv(p[2],P),zi2=mod(zi*zi,P);
 return[mod(p[0]*zi2,P),mod(p[1]*zi2*zi,P)]}
function batchAffine(pts){const n=pts.length,pre=new Array(n);let acc=1n;
 for(let i=0;i<n;i++){pre[i]=acc;acc=mod(acc*pts[i][2],P)}
 let inv=modInv(acc,P);const out=new Array(n);
 for(let i=n-1;i>=0;i--){const zi=mod(inv*pre[i],P);inv=mod(inv*pts[i][2],P);
  const zi2=mod(zi*zi,P);out[i]=[mod(pts[i][0]*zi2,P),mod(pts[i][1]*zi2*zi,P)]}
 return out}
const GTAB=(()=>{const tab=[];let base=[Gx,Gy,1n];const flat=[];
 for(let w=0;w<64;w++){let cur=base;for(let d=1;d<16;d++){flat.push(cur);cur=jAdd(cur,base)}base=jDouble(jDouble(jDouble(jDouble(base))))}
 const aff=batchAffine(flat);let idx=0;
 for(let w=0;w<64;w++){tab.push(aff.slice(idx,idx+15));idx+=15}
 return tab})();
function pMulG(k){let r=null;for(let w=0;w<64;w++){const d=Number((k>>BigInt(4*w))&15n);if(d)r=jAddAff(r,GTAB[w][d-1])}return toAffine(r)}
function pMul(k,p){let r=null,a=[p[0],p[1],1n];while(k){if(k&1n)r=jAddAff(r,p);a=jDouble(a);if(k>>1n)p=toAffine(a);k>>=1n}return toAffine(r)}
function pAdd(p,q){if(!p)return q;if(!q)return p;return toAffine(jAddAff([p[0],p[1],1n],q))}
const b2i=b=>BigInt('0x'+(hex(b)||'0'));
const i2b=(i,n)=>unhex(i.toString(16).padStart(n*2,'0'));
function pubFromSecret(secret){const d=b2i(secret);const[x,y]=pMulG(d);return cat(u8([4]),i2b(x,32),i2b(y,32))}
function hmac256(key,data){const k=key.length>64?sha256(key):key;const kp=new Uint8Array(64);kp.set(k);const ip=kp.map(x=>x^0x36),op=kp.map(x=>x^0x5c);return sha256(cat(op,sha256(cat(ip,data))))}
function rfc6979(secret,digest){
 const bx=cat(i2b(mod(b2i(secret),N),32),i2b(mod(b2i(digest),N),32));
 let v=new Uint8Array(32).fill(1),k=new Uint8Array(32);
 k=hmac256(k,cat(v,u8([0]),bx));v=hmac256(k,v);k=hmac256(k,cat(v,u8([1]),bx));v=hmac256(k,v);
 while(true){v=hmac256(k,v);const cand=b2i(v);if(cand>=1n&&cand<N)return cand;k=hmac256(k,cat(v,u8([0])));v=hmac256(k,v)}
}
function derInt(i){let b=i2b(i,32);let j=0;while(j<31&&b[j]===0&&!(b[j+1]&0x80))j++;b=b.slice(j);if(b[0]&0x80)b=cat(u8([0]),b);return cat(u8([2,b.length]),b)}
function ecdsaSign(secret,digest){
 const d=b2i(secret),z=b2i(digest),k=rfc6979(secret,digest);
 const r=mod(pMulG(k)[0],N);const s=mod(modInv(k,N)*(z+r*d),N); /* no low-s flip: matches ecdsa sign_digest_deterministic */
 const body=cat(derInt(r),derInt(s));return cat(u8([0x30,body.length]),body);
}
function ecdsaVerify(pub,digest,sig){
 try{
  if(pub.length!==65||pub[0]!==4)return false;
  const Q=[b2i(pub.slice(1,33)),b2i(pub.slice(33,65))];
  if(sig[0]!==0x30)return false;let p=2;const rd=()=>{if(sig[p++]!==2)return null;const l=sig[p++];const v=b2i(sig.slice(p,p+l));p+=l;return v};
  const r=rd(),s=rd();if(r===null||s===null||r<1n||r>=N||s<1n||s>=N)return false;
  const z=b2i(digest),w=modInv(s,N),pt=pAdd(pMul(mod(z*w,N),[Gx,Gy]),pMul(mod(r*w,N),Q));
  return pt&&mod(pt[0],N)===r;
 }catch(e){return false}
}
/* ---------- identity (ceti-node identity.dat) ---------- */
const SCHEME='ECDSA-SHA256d-DER-secp256k1';
function deriveIdentity(secret,prefix,created){
 const pub=pubFromSecret(secret),h160=hash160(pub),h160hex=hex(h160);
 const pfx=(prefix||'CETI').toUpperCase().slice(0,12);
 const fp12=h160hex.slice(0,12).toUpperCase();
 const comp=cat(u8([(pub[64]&1)?3:2]),pub.slice(1,33));
 const hh=hex(sha256(comp));
 return{secret,public:pub,public_hex:hex(pub),node_id:'jn1'+h160hex,prefix:pfx,
  fingerprint:pfx+'-'+fp12.slice(0,4)+'-'+fp12.slice(4,8)+'-'+fp12.slice(8,12),
  hive_id:'node-'+hh.slice(0,12),
  hive_fingerprint:'NODE-'+hh.slice(0,16).toUpperCase().match(/.{1,4}/g).join('-'),
  created:created||new Date().toISOString()};
}
function identityDict(id){return{scheme:SCHEME,secret:hex(id.secret),public:id.public_hex,node_id:id.node_id,prefix:id.prefix,fingerprint:id.fingerprint,hive_id:id.hive_id,hive_fingerprint:id.hive_fingerprint,created:id.created}}
function identityFromDict(d){
 if(!d||typeof d.secret!=='string')throw new Error('identity.dat: missing secret');
 const secret=unhex(d.secret);if(secret.length!==32)throw new Error('identity.dat: secret must be 32 bytes');
 const id=deriveIdentity(secret,d.prefix,d.created);
 if(d.public&&d.public!==id.public_hex)throw new Error('identity.dat: public key does not match secret');
 if(d.node_id&&d.node_id!==id.node_id)throw new Error('identity.dat: node_id does not match secret');
 if(d.hive_id&&d.hive_id!==id.hive_id)throw new Error('identity.dat: hive_id does not match secret');
 return id;
}
function identityFromCassette(input){
 let bytes=null;
 if(input instanceof ArrayBuffer)bytes=new Uint8Array(input);
 else if(ArrayBuffer.isView(input))bytes=new Uint8Array(input.buffer,input.byteOffset,input.byteLength);
 if(bytes&&bytes.length===32)return deriveIdentity(bytes.slice());
 const text=bytes?new TextDecoder().decode(bytes):String(input);
 const t=text.trim();
 if(/^[0-9a-fA-F]{64}$/.test(t))return deriveIdentity(unhex(t));
 let d;try{d=JSON.parse(t)}catch(e){throw new Error('identity.dat: not a cassette (expected JSON, raw 32-byte secret, or hex secret)')}
 return identityFromDict(d);
}
function newIdentity(){while(true){const s=crypto.getRandomValues(new Uint8Array(32));const d=b2i(s);if(d>=1n&&d<N)return deriveIdentity(s)}}
function signPayload(id,payloadBytes){return hex(ecdsaSign(id.secret,sha256d(payloadBytes)))}
/* Bitcoin P2PKH address derived from the identity key (display only) */
const B58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58check(payload){
 const full=cat(payload,sha256d(payload).slice(0,4));
 let n=b2i(full),s='';while(n>0n){s=B58[Number(n%58n)]+s;n/=58n}
 let zeros=0;while(zeros<full.length&&full[zeros]===0)zeros++;
 return '1'.repeat(zeros)+s;
}
function btcAddress(id){
 const x=id.public.slice(1,33),y=id.public.slice(33,65);
 const comp=cat(u8([(y[31]&1)?3:2]),x);
 const h=ripemd160(sha256(comp));
 return base58check(cat(u8([0]),h));
}
/* ---------- chain (regula_core CRegulaBlock) ---------- */
const VERSION=1,GENESIS_PREV='00'.repeat(32),GENESIS_TAG='CHAMBER_ZERO_SIGNED_DISK_LOCK';
const escAscii=s=>s.replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
function canonical(v){
 if(typeof v==='string')return escAscii(JSON.stringify(v));
 if(v===null||typeof v!=='object')return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 return '{'+Object.keys(v).sort().map(k=>escAscii(JSON.stringify(k))+':'+canonical(v[k])).join(',')+'}';
}
const canonicalBlock=b=>te.encode(canonical({version:b.version,prev_hash:b.prev_hash,time:b.time,nonce:b.nonce,payload:b.payload}));
function makeBlock(id,payload,prev){
 const b={version:VERSION,prev_hash:prev,time:Math.floor(Date.now()/1000),nonce:hex(crypto.getRandomValues(new Uint8Array(8))),payload,node_id:id.node_id};
 const c=canonicalBlock(b);b.block_hash=hex(sha256d(c));b.sysop_sig=signPayload(id,c);
 return{version:b.version,prev_hash:b.prev_hash,time:b.time,nonce:b.nonce,payload:b.payload,node_id:b.node_id,sysop_sig:b.sysop_sig,block_hash:b.block_hash};
}
function verifyChain(blocks,id,basePrev){
 let prev=basePrev||GENESIS_PREV,foreign=0;
 for(let i=0;i<blocks.length;i++){const b=blocks[i];
  const c=canonicalBlock(b);
  if(hex(sha256d(c))!==b.block_hash)return{ok:false,height:blocks.length,failed_at:i,reason:'block hash mismatch'};
  if(b.prev_hash!==prev)return{ok:false,height:blocks.length,failed_at:i,reason:'prev_hash link broken'};
  if(id&&b.node_id===id.node_id){if(!ecdsaVerify(id.public,sha256d(c),unhex(b.sysop_sig||'')))return{ok:false,height:blocks.length,failed_at:i,reason:'sysop signature invalid'}}
  else foreign++;
  prev=b.block_hash;
 }
 return{ok:true,height:blocks.length,tip:prev,foreign};
}
/* ---------- sim integration ---------- */
const ID_KEY='ceti-plantlab-identity',CHAIN_KEY='ceti-plantlab-chain';
let ID=null,CHAIN=[],lastVerify=null;
/* Memory bound: only the last 64 blocks stay loaded. Older blocks fold into a
   checkpoint {height, hash}; the window still verifies link-by-link from it. */
const CHAIN_WINDOW=64;
let BASE={height:0,hash:GENESIS_PREV};
const chainHeight=()=>BASE.height+CHAIN.length;
function pruneChain(){while(CHAIN.length>CHAIN_WINDOW){const b=CHAIN.shift();BASE.height++;BASE.hash=b.block_hash}}
const $id=id=>document.getElementById(id);
const tty=s=>{try{if(typeof ttyLine==='function')ttyLine(s)}catch(e){}};
const stamp=()=>({sim_day:1+Math.floor((window.S?S.h:0)/24),sim_hour:window.S?S.h:0});
let saveTimer=null;
function saveAll(){flushCommits();try{localStorage.setItem(ID_KEY,JSON.stringify(identityDict(ID)));localStorage.setItem(CHAIN_KEY,JSON.stringify({v:2,base:BASE,blocks:CHAIN}))}catch(e){}}
function saveSoon(){if(saveTimer)return;saveTimer=setTimeout(()=>{saveTimer=null;saveAll()},1500)}
function tipHash(){return CHAIN.length?CHAIN[CHAIN.length-1].block_hash:BASE.hash}
/* Commits queue and sign in short slices so bursts of log lines never starve
   the audio scheduler or the render loop. Order is preserved. */
const commitQ=[];let commitTimer=null;
function commit(payload){if(!ID)return null;commitQ.push(payload);scheduleCommits();return null}
function scheduleCommits(){if(commitTimer)return;commitTimer=setTimeout(processCommits,40)}
function processCommits(){commitTimer=null;const t0=performance.now();let last=null;
 while(commitQ.length&&performance.now()-t0<6){const p=commitQ.shift();last=makeBlock(ID,p,tipHash());CHAIN.push(last);pruneChain()}
 if(commitQ.length){scheduleCommits()}else{saveSoon();if(last)tty('[CHAIN] #'+(chainHeight()-1)+' '+last.payload.kind+' · '+last.block_hash.slice(0,12)+'…');renderChain()}}
function flushCommits(){if(commitTimer){clearTimeout(commitTimer);commitTimer=null}
 while(commitQ.length){const p=commitQ.shift();CHAIN.push(makeBlock(ID,p,tipHash()));pruneChain()}}
window.__chainCommit=commit;
window.__chain={get id(){return ID},get blocks(){return CHAIN},get base(){return BASE},height:()=>chainHeight(),commit,flush:flushCommits,verify:()=>{flushCommits();const v=verifyChain(CHAIN,ID,BASE.hash);v.height=chainHeight();return v},identityDict:()=>identityDict(ID),exportChain:()=>{flushCommits();return JSON.stringify({checkpoint:BASE,blocks:CHAIN},null,1)+'\n'}};
function download(name,text){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
function chainStatus(){
 if(!lastVerify)return'not verified yet';
 return lastVerify.ok?('regula_core: OK · block ledger: OK'+(lastVerify.foreign?' · '+lastVerify.foreign+' block(s) signed by a previous identity (hash/link verified)':'')):('regula_core: FAIL at block '+lastVerify.failed_at+' · '+lastVerify.reason);
}
function renderChain(){
 const el=$id('chainPanel');if(!el)return;
 $id('idFingerprint').textContent=ID?ID.fingerprint:'—';
 $id('idNode').textContent=ID?ID.node_id:'—';
 $id('idPub').textContent=ID?ID.public_hex.slice(0,26)+'…':'—';
 const btcEl=$id('idBtc');if(btcEl)btcEl.textContent=ID?btcAddress(ID):'—';
 $id('chainStatus').textContent=chainStatus();
 $id('chainMeta').textContent='height '+chainHeight()+' · tip '+tipHash().slice(0,22)+'…'+(BASE.height?' · last '+CHAIN.length+' loaded · checkpoint #'+BASE.height:'');
 const list=$id('chainList');list.innerHTML='';
 CHAIN.slice(-50).reverse().forEach((b,i)=>{
  const d=document.createElement('div');d.style.cssText='font:10px ui-monospace,monospace;color:#9fc6cf;padding:3px 0;border-bottom:1px solid #1b2c35';
  const h=chainHeight()-1-i;
  d.textContent='#'+h+' '+String(b.payload.kind||'?')+' · '+b.block_hash.slice(0,14)+'… · prev '+b.prev_hash.slice(0,8)+'… · sig '+String(b.sysop_sig).slice(0,10)+'…';
  list.appendChild(d);
 });
 const tip=$id('tip');if(tip)tip.textContent='regula_core · signed · block '+chainHeight()+' · '+tipHash().slice(0,22)+'…';
}
function buildPanel(){
 const sec=document.createElement('details');sec.className='panel accordion wide';sec.id='chainPanel';sec.style.gridColumn='1/-1';
 sec.innerHTML='<summary>REGULA_CORE / IDENTITY + BLOCK LEDGER · <span id="chainMeta">height 0</span></summary>'
 +'<div class="panelhead"><div><div class="eyebrow">REGULA_CORE / IDENTITY + BLOCK LEDGER</div><h2 style="font-size:15px">CETI node identity &amp; local chain</h2></div></div>'
 +'<div style="font:12px ui-monospace,monospace;line-height:1.7">'
 +'<div>Fingerprint <strong id="idFingerprint" style="color:#71f5e6">—</strong></div>'
 +'<div>Node <span id="idNode" style="color:#9fc6cf">—</span></div>'
 +'<div>Public <span id="idPub" style="color:#9fc6cf">—</span></div>'
 +'<div>Bitcoin <span id="idBtc" style="color:#ffb000;word-break:break-all">—</span> <button id="btnCopyBtc" style="font-size:10px;padding:2px 7px">Copy</button></div>'
 +'<div style="font-size:10px;color:#8ba6ae">Bitcoin address derived from this identity key — display only. Do not send real BTC to a browser-held sim key; save identity.dat first and treat it like a key.</div>'
 +'<div id="chainStatus" style="color:#39ff14">—</div></div>'
 +'<div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0">'
 +'<button id="btnSaveId">Save identity.dat</button><button id="btnLoadId">Load identity.dat</button><button id="btnNewId">New identity</button>'
 +'<button id="btnExportChain">Export chain</button><button id="btnImportChain">Import chain</button><button id="btnVerifyChain">Verify chain</button></div>'
 +'<div id="chainList" style="max-height:190px;overflow-y:auto;border:1px solid #1b2c35;padding:4px 8px"></div>'
 +'<div style="font-size:11px;color:#8ba6ae;margin-top:6px">Every action and every Mya log line is committed as a signed regula_core block. The secret key never leaves this browser — identity.dat is its only backup. Treat it like a key.</div>'
 +'<input type="file" id="idFile" accept=".dat,.json" style="display:none"/><input type="file" id="chainFile" accept=".json" style="display:none"/>';
 const logEl=$id('log');const anchor=logEl?logEl.closest('section'):null;
 if(anchor)anchor.after(sec);else document.querySelector('main').appendChild(sec);
 $id('btnSaveId').onclick=()=>{download('identity.dat',JSON.stringify(identityDict(ID),null,2)+'\n');tty('[ID] identity.dat saved · '+ID.fingerprint);commit({kind:'identity_exported',fingerprint:ID.fingerprint,...stamp()})};
 $id('btnLoadId').onclick=()=>$id('idFile').click();
 $id('idFile').onchange=e=>{const f=e.target.files[0];if(!f)return;f.arrayBuffer().then(t=>{try{const nid=identityFromCassette(t);commit({kind:'identity_rotated',from:ID.fingerprint,to:nid.fingerprint,...stamp()});ID=nid;saveAll();lastVerify=verifyChain(CHAIN,ID);renderChain();tty('[ID] identity loaded · '+ID.fingerprint);commit({kind:'identity_loaded',fingerprint:ID.fingerprint,...stamp()})}catch(err){tty('[ID] load failed · '+err.message);alert('Identity load failed: '+err.message)}})};
 $id('btnNewId').onclick=()=>{if(!confirm('Generate a NEW identity? The old key stays valid for old blocks, but new blocks will sign with the new key. Save identity.dat first if you want to keep the old one.'))return;const nid=newIdentity();commit({kind:'identity_rotated',from:ID.fingerprint,to:nid.fingerprint,...stamp()});ID=nid;saveAll();lastVerify=verifyChain(CHAIN,ID);renderChain();tty('[ID] new identity · '+ID.fingerprint)};
 $id('btnExportChain').onclick=()=>{download('ceti-plantlab-chain.json',window.__chain.exportChain());tty('[CHAIN] exported · height '+chainHeight()+' · last '+CHAIN.length+' blocks + checkpoint #'+BASE.height)};
 $id('btnImportChain').onclick=()=>$id('chainFile').click();
 $id('chainFile').onchange=e=>{const f=e.target.files[0];if(!f)return;f.text().then(t=>{try{const parsed=JSON.parse(t);let blocks,base={height:0,hash:GENESIS_PREV};if(Array.isArray(parsed)){blocks=parsed}else if(parsed&&Array.isArray(parsed.blocks)){blocks=parsed.blocks;const cp=parsed.checkpoint||parsed.base;if(cp&&typeof cp.height==='number'&&typeof cp.hash==='string')base={height:cp.height,hash:cp.hash}}else throw new Error('chain file must be a block array or {checkpoint, blocks}');const v=verifyChain(blocks,ID,base.hash);if(!v.ok)throw new Error('chain invalid at block '+v.failed_at+': '+v.reason);const totalH=base.height+blocks.length;if(!confirm('Replace the local chain with the imported one (height '+totalH+')?'))return;CHAIN=blocks;BASE=base;pruneChain();lastVerify=verifyChain(CHAIN,ID,BASE.hash);lastVerify.height=chainHeight();saveAll();renderChain();tty('[CHAIN] imported · height '+chainHeight());commit({kind:'chain_imported',height:chainHeight(),...stamp()})}catch(err){tty('[CHAIN] import failed · '+err.message);alert('Chain import failed: '+err.message)}})};
 $id('btnVerifyChain').onclick=()=>{lastVerify=verifyChain(CHAIN,ID,BASE.hash);lastVerify.height=chainHeight();renderChain();tty('[CHAIN] verify · '+(lastVerify.ok?'OK · height '+lastVerify.height:'FAIL at '+lastVerify.failed_at+' · '+lastVerify.reason))};
 $id('btnCopyBtc').onclick=()=>{if(ID&&navigator.clipboard)navigator.clipboard.writeText(btcAddress(ID));tty('[ID] bitcoin address copied · '+btcAddress(ID))};
 const ls=document.createElement('style');ls.textContent='#log{max-height:240px;overflow-y:auto}';document.head.appendChild(ls);
}
/* ---------- boot ---------- */
function boot(){
 try{const raw=localStorage.getItem(ID_KEY);ID=raw?identityFromDict(JSON.parse(raw)):newIdentity()}catch(e){ID=newIdentity()}
 try{const raw=localStorage.getItem(CHAIN_KEY);const parsed=raw?JSON.parse(raw):[];
  if(Array.isArray(parsed)){CHAIN=parsed; /* legacy full chain: fold into checkpoint + window */
   if(CHAIN.length>CHAIN_WINDOW){const keep=CHAIN.slice(-CHAIN_WINDOW);BASE={height:CHAIN.length-CHAIN_WINDOW,hash:CHAIN[CHAIN.length-CHAIN_WINDOW-1].block_hash};CHAIN=keep}}
  else if(parsed&&Array.isArray(parsed.blocks)){CHAIN=parsed.blocks;BASE=parsed.base||{height:0,hash:GENESIS_PREV};pruneChain()}
  else CHAIN=[]}catch(e){CHAIN=[]}
 const fresh=!CHAIN.length;
 if(fresh){
  CHAIN.push(makeBlock(ID,{kind:'genesis',genesis:GENESIS_TAG,node_id:ID.node_id,fingerprint:ID.fingerprint,sim:'ceti-plantlab'},GENESIS_PREV));
  if(window.ledger&&Array.isArray(ledger))for(const r of ledger)CHAIN.push(makeBlock(ID,{kind:'sim_log',log_kind:r.kind,detail:String(r.detail).slice(0,300),sim_hour:r.sim_hour,sim_day:1+Math.floor(r.sim_hour/24)},tipHash()));
 }
 lastVerify=verifyChain(CHAIN,ID,BASE.hash);lastVerify.height=chainHeight();saveAll();
 buildPanel();renderChain();
 tty('[OK] regula_core identity · '+ID.fingerprint);
 tty('[CHAIN] height '+chainHeight()+' · '+(lastVerify.ok?'verify OK':'verify FAIL')+(BASE.height?' · checkpoint #'+BASE.height:''));
 if(fresh)commit({kind:'boot',sim:'ceti-plantlab',fingerprint:ID.fingerprint,...stamp()});
 /* hook every sim log entry + resets into the chain */
 if(typeof window.log==='function'){const _log=window.log;window.log=function(kind,detail){_log(kind,detail);commit({kind:'sim_log',log_kind:String(kind),detail:String(detail).slice(0,300),...stamp()})}}
 if(typeof window.reset==='function'){const _reset=window.reset;window.reset=function(){_reset();commit({kind:'sim_reset',epoch:window.epoch||0,...stamp()})}}
 setInterval(renderChain,4000);
}
boot(); /* script sits at body end: DOM above exists, hooks land before custodian init */
/* test hooks (harmless in production) */
window.__regula={sha256,sha256d,ripemd160,hash160,pubFromSecret,ecdsaSign,ecdsaVerify,deriveIdentity,identityFromDict,identityFromCassette,identityDict,makeBlock,verifyChain,canonical,hex,unhex,btcAddress};
})();
