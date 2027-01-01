import { createInitialState, applyV3Action } from '../public/v3-engine.js';

export const products = [
  {id:'calculator', name:'Máy tính khoa học', category:'Học tập', code:'HT–01', desc:'Máy tính cầm tay cho bài tập và giờ ôn tập.', fee:12000, deposit:50000, total:3},
  {id:'powerbank', name:'Sạc dự phòng', category:'Phụ kiện', code:'PK–01', desc:'Pin 10.000 mAh, kèm cáp USB-C.', fee:10000, deposit:40000, total:2},
  {id:'drawing', name:'Bộ dụng cụ vẽ', category:'Học tập', code:'HT–02', desc:'Thước thẳng, ê ke và compa cho buổi thực hành.', fee:7000, deposit:20000, total:2}
];
const active = "'pending','ready','out'";
const orderFields = 'id,alias,product,duration,fee,deposit,status,created,updated,due';
const validRoom = /^[a-f0-9]{10}$/;
const validSecret = /^[a-f0-9]{32}$/;
const validSession = /^[a-f0-9]{32}$/;

function random(n) {
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), x=>x.toString(16).padStart(2,'0')).join('');
}
function reply(data,status=200) {
  return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
function fail(error,status=400) {return reply({error},status);}
const clean = (v,min,max) => typeof v==='string' && v.trim().length>=min && v.trim().length<=max ? v.trim() : '';

async function input(request, maxBytes = 4096) {
  const ct = request.headers.get('content-type')?.toLowerCase() ?? '';
  if (!ct.startsWith('application/json')) return null;
  const reader=request.body?.getReader(); if(!reader) return null;
  const chunks=[]; let size=0;
  for (;;) {
    const {done,value}=await reader.read(); if(done) break;
    size+=value.length; if(size>maxBytes){await reader.cancel();return null;} chunks.push(value);
  }
  try {const data=JSON.parse(await new Blob(chunks).text());return data && typeof data==='object' && !Array.isArray(data)?data:null;} catch {return null;}
}
async function digest(value) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');
}
async function sameSecret(value,hashed) {
  if(!validSecret.test(value)) return false;
  const hash=await digest(value);
  let diff=0; for(let i=0;i<hash.length;i++) diff|=hash.charCodeAt(i)^hashed.charCodeAt(i);
  return diff===0;
}

export async function api(request,db) {
  const u=new URL(request.url);
  const path=u.pathname;
  const method=request.method;
  const q=(sql,...args)=>db.prepare(sql).bind(...args);
  const auth=request.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{32})$/)?.[1]??'';
  if ((method==='POST'||method==='PATCH') && request.headers.has('origin') && request.headers.get('origin')!==u.origin) return fail('Nguồn yêu cầu không hợp lệ.',403);

  // V3 / V2 session API
  if (path === '/api/v2/session') {
    if (method !== 'POST') return fail('Không tìm thấy chức năng.', 404);
    const id = random(16);
    const state = createInitialState();
    const now = Date.now();
    await q(
      'INSERT INTO v2_sessions (id, version, state, created, updated) VALUES (?, 0, ?, ?, ?)',
      id, JSON.stringify(state), now, now
    ).run();
    return reply({ id, version: 0, state }, 200);
  }
  if (path.startsWith('/api/v2/session/')) {
    const v2Match = path.match(/^\/api\/v2\/session\/([^/]+)$/);
    if (!v2Match || !validSession.test(v2Match[1])) return fail('Không tìm thấy', 404);
    const sessionId = v2Match[1];
    const row = await q('SELECT id, version, state FROM v2_sessions WHERE id=?', sessionId).first();
    if (!row) return fail('Không tìm thấy', 404);
    if (method === 'GET') {
      return reply({ id: row.id, version: row.version, state: JSON.parse(row.state) }, 200);
    }
    if (method === 'POST') {
      const b = await input(request, 65536);
      if (!b) return fail('Dữ liệu không hợp lệ.', 400);
      if (
        typeof b.version !== 'number' ||
        !Number.isInteger(b.version) ||
        b.version !== row.version
      ) {
        return fail('Phiên đã thay đổi. Hãy tải lại.', 409);
      }
      const currentState = JSON.parse(row.state);
      const data = b.data && typeof b.data === 'object' ? b.data : {};
      const res = applyV3Action(currentState, b.action, data);
      if (!res || !res.ok) {
        return fail(res?.error || 'Thao tác không hợp lệ', res?.status || 400);
      }
      const nextVersion = row.version + 1;
      const now = Date.now();
      const updated = await q(
        'UPDATE v2_sessions SET version=?, state=?, updated=? WHERE id=? AND version=? RETURNING id, version',
        nextVersion, JSON.stringify(res.state), now, sessionId, row.version
      ).first();
      if (!updated) return fail('Phiên đã thay đổi. Hãy tải lại.', 409);
      return reply({ id: sessionId, version: updated.version, state: res.state }, 200);
    }
    return fail('Không tìm thấy chức năng.', 404);
  }

  // V1 API
  if(method==='GET' && path==='/api/catalog') return reply({products});
  if(method==='POST' && path==='/api/rooms'){
    const b=await input(request);
    const title=clean(b?.title,2,56), pickup=clean(b?.pickup,3,100);
    if(!title||!pickup) return fail('Nhập tên phiên và điểm nhận trả.');
    const id=random(5), secret=random(16);
    await q('INSERT INTO rooms VALUES (?, ?, ?, ?, ?)',id,await digest(secret),title,pickup,Date.now()).run();
    return reply({id,secret,title,pickup},201);
  }
  const match=path.match(/^\/api\/rooms\/([^/]+)(?:\/(.*))?$/);
  if(!match || !validRoom.test(match[1])) return fail('Không tìm thấy phiên BKRent.',404);
  const [,roomId,part='']=match;
  const room=await q('SELECT * FROM rooms WHERE id=?',roomId).first();
  if(!room) return fail('Mã phiên không tồn tại. Hãy kiểm tra lại link mời.',404);
  const publicRoom={id:room.id,title:room.title,pickup:room.pickup};
  if(method==='GET' && !part){
    const counts=(await q(`SELECT product,COUNT(*) AS n FROM orders WHERE room=? AND status IN (${active}) GROUP BY product`,roomId).all()).results;
    return reply({room:publicRoom,products:products.map(p=>({...p,available:Math.max(0,p.total-(counts.find(c=>c.product===p.id)?.n??0))}))});
  }
  if(method==='GET' && part==='mine'){
    if(!validSecret.test(auth)) return fail('Thiếu mã theo dõi.',401);
    return reply({orders:(await q(`SELECT ${orderFields} FROM orders WHERE room=? AND customer=? ORDER BY created DESC LIMIT 60`,roomId,await digest(auth)).all()).results});
  }
  if(method==='POST' && part==='orders'){
    const b=await input(request);
    const p=products.find(i=>i.id===b?.product), alias=clean(b?.alias,2,40);
    const duration=b?.duration, id=b?.id;
    if(!validSecret.test(auth)||!p||!alias||![1,2].includes(duration)||typeof id!=='string'||!/^[a-f0-9]{16}$/.test(id)) return fail('Kiểm tra tên hiển thị, món đồ và thời lượng thuê.');
    const key=await digest(auth), now=Date.now();
    const sql=`INSERT OR IGNORE INTO orders (id,room,customer,alias,product,duration,fee,deposit,status,created,updated)
      SELECT ?,?,?,?,?,?,?,?,'pending',?,?
      WHERE (SELECT count(*) FROM orders WHERE room=? AND product=? AND status IN (${active}))<?
        AND (SELECT count(*) FROM orders WHERE room=? AND customer=? AND status IN (${active}))<3`;
    await q(sql,id,roomId,key,alias,p.id,duration,p.fee*duration,p.deposit,now,now,roomId,p.id,p.total,roomId,key).run();
    const order=await q(`SELECT ${orderFields} FROM orders WHERE id=? AND room=? AND customer=?`,id,roomId,key).first();
    if(!order) return fail('Món này đã hết hoặc bạn đang có 3 đơn mở. Hãy cập nhật danh mục và thử lại.',409);
    return reply({order},201);
  }
  if(part==='desk' || part.startsWith('desk/')){
    if(!(await sameSecret(auth,room.secret))) return fail('Khóa quầy không đúng.',401);
    if(method==='GET' && part==='desk'){
      const orders=(await q(`SELECT ${orderFields} FROM orders WHERE room=? ORDER BY CASE WHEN status IN (${active}) THEN 0 ELSE 1 END, created DESC LIMIT 150`,roomId).all()).results;
      return reply({room:publicRoom,orders});
    }
    const orderId=part.match(/^desk\/([a-f0-9]{16})$/)?.[1];
    if(method==='PATCH' && orderId){
      const b=await input(request);
      const transitions={ready:['pending'],out:['ready'],returned:['out'],cancelled:['pending','ready']};
      if(!Object.hasOwn(transitions,b?.status)) return fail('Thao tác không hợp lệ.');
      const next=b.status, allowed=transitions[next], now=Date.now();
      const changed=await q(`UPDATE orders SET status=?, updated=?, due=CASE WHEN ?='out' THEN ?+duration*3600000 ELSE due END WHERE room=? AND id=? AND status IN (${allowed.map(()=>'?').join(',')}) RETURNING ${orderFields}`,next,now,next,now,roomId,orderId,...allowed).first();
      return changed?reply({order:changed}):fail('Đơn đã thay đổi. Hãy tải lại danh sách.',409);
    }
  }
  return fail('Không tìm thấy chức năng.',404);
}
