// Only a room-specific salt and verifier are stored. A returning player uses
// their existing seat key. Neither method exposes the invitation password.
const encoder = new TextEncoder();
const purpose = encoder.encode('skyline:room:v1');
const base64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const bytes = text => Uint8Array.from(atob(text),ch=>ch.charCodeAt(0));

async function verifier(password,salt) {
  const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,hash:'SHA-256',iterations:100000},
    material,{name:'HMAC',hash:'SHA-256',length:256},false,['sign','verify']);
}
const validPassword=p=>typeof p==='string' && p.length<=48 && [...p].length>=4 &&
  [...p].length<=24 && p.trim().length>0 && !/[\p{Cc}]/u.test(p);
export async function makeAccess({title='',password=''},name) {
  if(typeof title!=='string')return {error:'title'};
  title=title.normalize('NFC').trim();
  if([...title].length>16 || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(title))return {error:'title'};
  title=title||name+'的房间';
  if(password==='')return {title,pass:''};
  if(!validPassword(password))return {error:'passwordLength'};
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const mac=await crypto.subtle.sign('HMAC',await verifier(password,salt),purpose);
  return {title,pass:base64(salt)+'.'+base64(mac)};
}

export async function checkAccess(db,row,password){
  if(!row.pass)return null;
  if(!password)return 'password';
  if(!validPassword(password))return 'wrongPassword';
  // Reserve an attempt before verification, including simultaneous joins.
  const now=Date.now();
  const attempt=await db.prepare('UPDATE rooms SET misses=CASE WHEN locktime<=? THEN 1 ELSE misses+1 END,'+
    'locktime=CASE WHEN locktime<=? THEN ? ELSE locktime END WHERE code=? AND pass=? AND bkey IS NULL '+
    'AND expires>? AND (locktime<=? OR misses<5) RETURNING code')
    .bind(now,now,now+30000,row.code,row.pass,now,now).first();
  if(!attempt)return 'locked';
  const [salt,mac]=row.pass.split('.');
  const ok=await crypto.subtle.verify('HMAC',await verifier(password,bytes(salt)),bytes(mac),purpose);
  return ok?null:'wrongPassword';
}
