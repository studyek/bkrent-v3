const root=document.querySelector('#main');
const dialog=document.querySelector('#dialog');
const notice=document.querySelector('#notice');
const q=new URLSearchParams(location.search);
const onDesk=location.pathname.startsWith('/quay')||q.get('quay')==='1';
const marketPath=location.pathname.startsWith('/app-v1')?'/app-v1':location.pathname.startsWith('/v1')?'/v1':'./v1.html';
const roomPattern=/^[a-f0-9]{10}$/;
const requestedRoom=(q.get('r')||'').trim().toLowerCase();
const savedRoom=readLocal(onDesk?'bkrent-desk-room':'bkrent-room')||'';
let roomId=roomPattern.test(requestedRoom)?requestedRoom:requestedRoom?'':roomPattern.test(savedRoom)?savedRoom:'';
let secret=onDesk && roomId ? readLocal('bkrent-desk-'+roomId):'';
let customer=roomId?readLocal('bkrent-customer-'+roomId):'';
let room=null, products=[], orders=[], live=false, category='Tất cả', filter='open', search='', studentView='catalog', polling=false, noticeTimer;
let deferredInstall;
const names={pending:'Chờ xác nhận',ready:'Sẵn sàng nhận',out:'Đang thuê',returned:'Đã trả',cancelled:'Đã hủy'};
const date=new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',timeZone:'Asia/Ho_Chi_Minh'});
const currency=new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND'});
const money=v=>currency.format(v);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>v.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/đ/g,'d');
const status=s=>'<span class="state '+esc(s)+'">'+esc(names[s]||s)+'</span>';
const $=(id)=>document.getElementById(id);

function readLocal(key){try{return localStorage.getItem(key);}catch{return null;}}
function writeLocal(key,value){try{localStorage.setItem(key,value);return true;}catch{return false;}}
function random(n){return Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('');}
function setAddress(id){
  const params=new URLSearchParams(location.search);
  params.set('r',id);
  if(onDesk && !location.pathname.startsWith('/quay')) params.set('quay','1');
  history.replaceState(null,'',location.pathname+'?'+params.toString());
}
function url(suffix=''){return './api/rooms/'+encodeURIComponent(roomId)+suffix;}
function studentLink(){return new URL('/app-v1?r='+roomId,location.origin).href;}
function announce(text){
  notice.textContent=text; clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>{notice.textContent='';},5200);
}
function offline(error){const e=$('offline');if(e)e.textContent=error||'';}
async function call(path,{method='GET',body,token}={}){
  const headers={};
  if(body)headers['Content-Type']='application/json';
  if(token)headers.Authorization='Bearer '+token;
  let response;
  try{response=await fetch(path,{method,headers,body:body?JSON.stringify(body):undefined,cache:'no-store'});}
  catch{throw new Error('Mất kết nối. Kiểm tra mạng rồi thử lại.');}
  let result;
  try{result=await response.json();}catch{throw new Error('Không đọc được dữ liệu. Hãy mở lại trang và đăng nhập nếu được yêu cầu.');}
  if(!response.ok){const error=new Error(result.error||'Không thể hoàn thành thao tác.');error.status=response.status;throw error;}
  return result;
}
function busy(button,state){if(button)button.disabled=state;}
function artwork(id){
  if(id==='calculator')return '<div class="object calc" aria-hidden="true"><span class="label">Scientific</span><span class="lcd">3.14159265</span><span class="keys">'+ '<i></i>'.repeat(20)+'</span></div>';
  if(id==='powerbank')return '<div class="object bank" aria-hidden="true"><span>10 000 mAh</span><i></i></div>';
  return '<div class="object ruler" aria-hidden="true">│1│2│3│4│5│6│</div>';
}
function bindNav(){
  $('app-link').href=(marketPath.startsWith('/')?marketPath:'./v1.html')+(!onDesk&&roomId?'?r='+roomId:'');
  if($('desk-link'))$('desk-link').href=location.pathname.startsWith('/quay')?'/quay':'./v1.html?quay=1';
  $(onDesk?'desk-link':'app-link').setAttribute('aria-current','page');
}
function hero(){
  return '<section class="hero"><div class="hero-copy"><p class="eyebrow">Trạm SOS mini · Bách khoa Hà Nội</p><h1>Thuê đồ học tập gần chỗ bạn học</h1><p>Tìm máy tính, pin sạc hoặc bộ vẽ. Đặt theo giờ và nhận tại quầy.</p><div class="actions"><a class="button primary" href="#do-thue">Xem đồ cho thuê</a><button id="install" class="button quiet" type="button">Cài app</button></div></div><div class="hero-art" aria-hidden="true">'+artwork('calculator')+'<div class="slip">Phiếu thuê mẫu<b>BK · HT–01</b></div></div></section>';
}
function station(){
  return room?'<div class="station"><div><strong>'+esc(room.pickup)+'</strong><span class="small">'+esc(room.title)+'</span></div><span class="mono">'+esc(room.id.toUpperCase())+'</span></div>':'';
}
function joinPanel(){
  return '<details class="panel help" id="join" '+(room?'':'open')+'><summary>'+(room?'Đổi phiên':'Tham gia phiên thuê')+'</summary><p class="small">Dùng link mời từ quầy hoặc nhập mã phiên để gửi đơn.</p><form id="join-form" class="form install-actions"><label>Mã phiên<input name="id" maxlength="10" minlength="10" required autocapitalize="none" spellcheck="false" value="'+esc(requestedRoom||roomId)+'" placeholder="Mã 10 ký tự"></label><p class="form-error" role="alert"></p><button class="button primary" type="submit">Mở phiên</button></form></details>';
}
function catalog(){
  return '<section class="section" id="do-thue"><div class="section-head"><h2>Đồ cho thuê</h2><span id="result-count" class="small"></span></div><div class="searchbar"><input type="search" id="search" aria-label="Tìm đồ thuê" placeholder="Tìm máy tính, sạc, dụng cụ vẽ…" value="'+esc(search)+'"></div><div class="categories" id="categories">'+
  ['Tất cả','Học tập','Phụ kiện'].map(c=>'<button class="button" type="button" data-category="'+c+'" aria-pressed="'+(category===c)+'">'+c+'</button>').join('')+
  '</div><div class="catalog" id="cards">'+products.map(p=>'<article class="product" data-product="'+p.id+'"><div class="product-visual '+p.id+'">'+artwork(p.id)+'<span class="asset-code mono">'+esc(p.code)+'</span></div><div class="product-info"><h3>'+esc(p.name)+'</h3><p>'+esc(p.desc)+'</p><div class="product-price"><div><strong>'+money(p.fee)+'</strong> <span class="small">/ giờ</span></div><span class="state '+(room&&p.available>0?'available':'')+'">'+(room?(p.available>0?'Còn '+p.available:'Hết đồ'):'Dữ liệu mẫu')+'</span></div><button class="button '+(room&&p.available>0?'primary':'')+'" type="button" data-rent="'+p.id+'" '+(room&&p.available===0?'disabled':'')+'>'+(room?'Đặt thuê':'Xem chi tiết')+'</button></div></article>').join('')+
  '</div><p id="no-products" class="empty" hidden>Không có món phù hợp. Hãy thử từ khóa khác.</p></section>';
}
function applySearch(){
  let count=0;
  for(const el of document.querySelectorAll('[data-product]')){
    const p=products.find(x=>x.id===el.dataset.product);
    const show=(category==='Tất cả'||p.category===category)&&norm(p.name+' '+p.desc+' '+p.category).includes(norm(search.trim()));
    el.hidden=!show; if(show) count++;
  }
  if($('result-count'))$('result-count').textContent=count+' món';
  if($('no-products'))$('no-products').hidden=count>0;
  for(const button of document.querySelectorAll('[data-category]'))button.setAttribute('aria-pressed',String(button.dataset.category===category));
}
function tickets(list,desk){
  if(!list.length)return '<p class="empty">'+(desk?'Chưa có đơn trong mục này.':'Khi đặt thuê, bạn sẽ thấy phiếu và trạng thái đơn ở đây.')+'</p>';
  const actions={pending:[['ready','Xác nhận'],['cancelled','Hủy đơn']],ready:[['out','Đã giao đồ'],['cancelled','Hủy đơn']],out:[['returned','Đã nhận lại đồ']]};
  return list.map(o=>{
    const p=products.find(x=>x.id===o.product);
    const time=o.due?' · Hạn trả '+date.format(o.due):'';
    const overdue=o.status==='out'&&o.due&&o.due<Date.now();
    return '<article class="ticket"><div><span class="mono">BK-'+esc(o.id.toUpperCase())+'</span><h3>'+esc(p?.name||o.product)+'</h3><p class="small">'+esc(o.alias)+' · '+o.duration+' giờ'+esc(time)+'</p><p class="small">Tạo lúc '+date.format(o.created)+'</p></div><div class="right">'+status(o.status)+(overdue?'<span class="state outdated">Quá hạn</span>':'')+'<strong>'+money(o.fee)+'</strong><span class="small">Cọc mẫu '+money(o.deposit)+'</span></div>'+
    (desk&&actions[o.status]?'<div class="actions">'+actions[o.status].map(([s,l])=>'<button type="button" class="button '+(s==='cancelled'?'danger':'primary')+'" data-order="'+o.id+'" data-status="'+s+'">'+l+'</button>').join('')+'</div>':'')+'</article>';
  }).join('');
}
function renderStudent(){
  const online=Boolean(room);
  root.innerHTML=hero()+station()+'<p class="offline" id="offline" role="status"></p>'+
  (online?'<nav class="localnav" aria-label="Thuê đồ"><a href="#do-thue" data-view="catalog" '+(studentView==='catalog'?'aria-current="page"':'')+'>Danh mục</a><a href="#don" data-view="orders" '+(studentView==='orders'?'aria-current="page"':'')+'>Đơn của tôi</a></nav>':'')+
  (studentView==='orders'&&online?'<section class="section" id="don"><div class="section-head"><h2>Đơn của tôi</h2><button class="button" id="reload" type="button">Cập nhật</button></div><div class="stack" id="student-orders">'+tickets(orders,false)+'</div></section>':catalog())+joinPanel();
  $('install').onclick=install;
  $('search')?.addEventListener('input',e=>{search=e.target.value;applySearch();});
  for(const b of document.querySelectorAll('[data-category]'))b.onclick=()=>{category=b.dataset.category;applySearch();};
  bindRent();
  for(const b of document.querySelectorAll('[data-view]'))b.onclick=e=>{e.preventDefault();studentView=b.dataset.view;renderStudent();document.getElementById(studentView==='orders'?'don':'do-thue')?.scrollIntoView();};
  if($('reload'))$('reload').onclick=()=>refresh(true);
  root.querySelector('a[href="#do-thue"]').onclick=e=>{if(studentView==='orders'){e.preventDefault();studentView='catalog';renderStudent();$('do-thue')?.scrollIntoView();}};
  $('join-form').onsubmit=async e=>{
    e.preventDefault();const f=e.currentTarget, id=new FormData(f).get('id').trim().toLowerCase();
    const err=f.querySelector('.form-error'), button=f.querySelector('button');
    if(!roomPattern.test(id)){err.textContent='Kiểm tra mã 10 ký tự được gửi từ quầy.';return;}
    busy(button,true);
    try{await call('./api/rooms/'+id);location.href=marketPath+'?r='+encodeURIComponent(id);}
    catch(error){err.textContent=error.message;}finally{busy(button,false);}
  };
  bindNav(); applySearch();
}
function bindRent(){
  for(const b of document.querySelectorAll('[data-rent]'))b.onclick=()=>rent(products.find(p=>p.id===b.dataset.rent));
}
function popup(title,html){
  dialog.innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+esc(title)+'</h2><button id="close" class="button quiet" type="button">Đóng</button></div>'+html;
  $('close').onclick=()=>dialog.close();
  if(!dialog.open)dialog.showModal();
}
async function install(){
  if(deferredInstall){const prompt=deferredInstall;deferredInstall=null;await prompt.prompt();return;}
  popup('Thêm BKRent vào màn hình chính','<div class="stack"><p>Mở trang trong trình duyệt điện thoại. Trên iPhone, dùng Safari → Chia sẻ → Thêm vào MH chính. Trên Android, dùng Chrome → menu ⋮ → Cài đặt ứng dụng hoặc Thêm vào màn hình chính.</p><p class="small">Cài từ bản HTTPS. Đặt thuê và cập nhật đơn cần kết nối mạng.</p><a class="button primary" href="./">Mở BKRent V3</a></div>');
}
function rent(p){
  if(!p)return;
  if(!room){
    popup(p.name,'<div class="stack"><p>'+esc(p.desc)+'</p><div class="summary"><dl><div><dt>Phí mẫu theo giờ</dt><dd>'+money(p.fee)+'</dd></div><div><dt>Cọc mẫu</dt><dd>'+money(p.deposit)+'</dd></div></dl></div><p class="small">Tham gia phiên thuê để xem tồn kho và gửi đơn.</p><button class="button primary" id="go-join" type="button">Nhập mã phiên</button></div>');
    $('go-join').onclick=()=>{dialog.close();$('join').open=true;$('join').scrollIntoView();$('join-form').elements.id.focus();};return;
  }
  const requestId=random(8);
  popup(p.name,'<form class="form" id="rent-form"><p class="small">Nhận và trả tại '+esc(room.pickup)+'</p><label>Tên hiển thị<input name="alias" maxlength="40" minlength="2" required placeholder="Ví dụ Minh" value="'+esc(readLocal('bkrent-alias')||'')+'"></label><label>Thời lượng<select name="duration"><option value="1">1 giờ</option><option value="2">2 giờ</option></select></label><div class="summary"><dl><div><dt>Phí thuê mẫu</dt><dd id="fee">'+money(p.fee)+'</dd></div><div><dt>Tiền cọc mẫu</dt><dd>'+money(p.deposit)+'</dd></div></dl></div><p class="small">Hạn trả tính từ lúc xác nhận đã giao đồ. Giao dịch trên app dùng để thử quy trình.</p><p class="form-error" role="alert"></p><button class="button primary" type="submit">Gửi yêu cầu thuê</button></form>');
  const form=$('rent-form');
  form.elements.duration.onchange=()=>{$('fee').textContent=money(p.fee*Number(form.elements.duration.value));};
  form.onsubmit=async e=>{
    e.preventDefault();const b=form.querySelector('button'), err=form.querySelector('.form-error');
    const alias=form.elements.alias.value, duration=Number(form.elements.duration.value);
    busy(b,true);err.textContent='';
    try{
      await call(url('/orders'),{method:'POST',token:customer,body:{id:requestId,alias,duration,product:p.id}});
      writeLocal('bkrent-alias',alias.trim());
      dialog.close(); studentView='orders';
      await refresh(false,true);
      renderStudent();$('don')?.scrollIntoView();announce('Đã gửi yêu cầu. Hãy chờ quầy xác nhận.');
    } catch(error){err.textContent=error.message;}
    finally{busy(b,false);}
  };
}
function deskHome(message=''){
  root.innerHTML='<div class="intro"><h1>Quầy BKRent V1</h1><p>Tạo phiên thuê, gửi link cho sinh viên và theo dõi bàn giao.</p></div><p class="offline" id="offline">'+esc(message)+'</p><div class="section split"><section class="panel"><h2>Mở phiên mới</h2><form class="form install-actions" id="new-room"><label>Tên phiên<input name="title" required minlength="2" maxlength="56" value="BKRent · Trạm SOS mini"></label><label>Điểm nhận và trả đồ<input name="pickup" required minlength="3" maxlength="100" value="Bàn demo BKRent"></label><p class="form-error" role="alert"></p><button type="submit" class="button primary">Tạo phiên thuê</button></form></section><section class="panel"><h2>Mở lại quầy</h2><form class="form install-actions" id="resume"><label>Mã phiên<input name="id" maxlength="10" required autocapitalize="none" value="'+esc(roomId||requestedRoom)+'"></label><label>Khóa quầy<input name="secret" type="password" maxlength="32" required autocomplete="off"></label><p class="form-error" role="alert"></p><button type="submit" class="button">Mở quầy</button></form></section></div>';
  $('new-room').onsubmit=async e=>{
    e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),err=f.querySelector('.form-error');
    busy(b,true);err.textContent='';
    try{
      const data=await call('./api/rooms',{method:'POST',body:Object.fromEntries(new FormData(f))});
      const saved=saveDesk(data.id,data.secret);
      room=data;orders=[];renderDesk();$('invite-help').open=true;
      announce(saved?'Phiên đã mở. Sao chép link gửi sinh viên.':'Phiên đã mở. Hãy lưu mã phiên và khóa quầy ngay.');
    }catch(error){err.textContent=error.message;}finally{busy(b,false);}
  };
  $('resume').onsubmit=async e=>{
    e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),err=f.querySelector('.form-error');
    const id=f.elements.id.value.trim().toLowerCase(),key=f.elements.secret.value.trim().toLowerCase();
    if(!roomPattern.test(id)||!/^[a-f0-9]{32}$/.test(key)){err.textContent='Kiểm tra mã phiên và khóa quầy.';return;}
    busy(b,true);err.textContent='';
    try{const d=await call('./api/rooms/'+id+'/desk',{token:key});saveDesk(id,key);room=d.room;orders=d.orders;renderDesk();}
    catch(error){err.textContent=error.message;}finally{busy(b,false);}
  };
}
function saveDesk(id,key){
  roomId=id;secret=key;setAddress(id);
  const savedRoom=writeLocal('bkrent-desk-room',id), savedKey=writeLocal('bkrent-desk-'+id,key);
  return savedRoom&&savedKey;
}
async function copy(value,field){
  try{await navigator.clipboard.writeText(value);announce('Đã sao chép');}
  catch{field.focus();field.select();if(document.execCommand('copy'))announce('Đã sao chép');else announce('Giá trị đã chọn. Hãy sao chép thủ công.');}
}
function renderDesk(){
  root.innerHTML='<div class="desk-head"><div><span class="mono">Quầy · '+esc(roomId.toUpperCase())+'</span><h1>'+esc(room.title)+'</h1><p class="muted">'+esc(room.pickup)+'</p></div><div class="tools"><button class="button" id="desk-refresh" type="button">Cập nhật</button><button class="button quiet" id="desk-switch" type="button">Đổi phiên</button></div></div><p class="offline" id="offline" role="status"></p><details class="panel help" id="invite-help"><summary>Mời sinh viên và lưu khóa quầy</summary><div class="form install-actions"><label>Link mời sinh viên<input id="invite" class="linkbox" readonly value="'+esc(studentLink())+'"></label><div class="actions"><button class="button primary" id="copy-invite" type="button">Sao chép link</button><a class="button" href="'+esc(studentLink())+'" target="_blank" rel="noopener">Mở app sinh viên</a></div><label>Khóa quầy riêng<input id="desk-secret" class="linkbox" type="password" readonly value="'+esc(secret)+'"></label><div class="actions"><button class="button" id="show-key" type="button">Hiện khóa</button><button class="button" id="copy-key" type="button">Sao chép khóa</button></div><p class="small">Lưu mã phiên và khóa để mở quầy trên thiết bị khác. Gửi cho sinh viên link mời ở trên.</p></div></details><div id="metrics" class="metrics"></div><section class="section"><div class="section-head"><h2>Đơn thuê</h2><span class="small">Tự cập nhật khoảng 4 giây</span></div><div class="filter" id="desk-filters"></div><div id="desk-orders" class="stack"></div></section>';
  $('copy-invite').onclick=()=>copy(studentLink(),$('invite'));
  $('copy-key').onclick=()=>copy(secret,$('desk-secret'));
  $('show-key').onclick=e=>{const field=$('desk-secret');field.type=field.type==='password'?'text':'password';e.currentTarget.textContent=field.type==='password'?'Hiện khóa':'Ẩn khóa';};
  $('desk-refresh').onclick=()=>refresh(true);
  $('desk-switch').onclick=()=>{live=false;room=null;orders=[];deskHome();};
  live=true;
  bindNav();renderDeskOrders();
}
function renderDeskOrders(){
  if(!$('metrics'))return;
  $('metrics').innerHTML=['pending','ready','out'].map(s=>'<div class="metric"><strong>'+orders.filter(o=>o.status===s).length+'</strong><span>'+names[s]+'</span></div>').join('');
  $('desk-filters').innerHTML=[['open','Đang xử lý'],['pending','Chờ xác nhận'],['closed','Lịch sử']].map(([f,l])=>'<button type="button" class="button" data-filter="'+f+'" aria-pressed="'+(f===filter)+'">'+l+'</button>').join('');
  $('desk-orders').innerHTML=tickets(orders.filter(o=>filter==='closed'?['returned','cancelled'].includes(o.status):filter==='pending'?o.status==='pending':['pending','ready','out'].includes(o.status)),true);
  for(const b of document.querySelectorAll('[data-filter]'))b.onclick=()=>{filter=b.dataset.filter;renderDeskOrders();};
  for(const b of document.querySelectorAll('[data-order]'))b.onclick=()=>deskAction(b.dataset.order,b.dataset.status,b.textContent);
}
function deskAction(id,next,label){
  const detail={ready:'Xác nhận đồ đã được giữ và sinh viên có thể tới quầy.',out:'Đối chiếu mã đơn và tình trạng đồ. Hạn trả bắt đầu tính sau bước này.',returned:'Kiểm tra tình trạng đồ trước khi chốt trả đơn.',cancelled:'Món đồ sẽ trở về tồn kho để đặt tiếp.'};
  popup(label,'<div class="stack"><p class="mono">BK-'+esc(id.toUpperCase())+'</p><p>'+detail[next]+'</p><p class="form-error" id="action-error" role="alert"></p><button class="button '+(next==='cancelled'?'danger':'primary')+'" id="confirm-action" type="button">'+esc(label)+'</button></div>');
  $('confirm-action').onclick=async e=>{
    const b=e.currentTarget;busy(b,true);
    try{await call(url('/desk/'+id),{method:'PATCH',token:secret,body:{status:next}});dialog.close();await refresh(false);announce('Đơn đã cập nhật');}
    catch(error){$('action-error').textContent=error.message;}
    finally{busy(b,false);}
  };
}
async function refresh(manual=false,force=false){
  if((polling&&!force)||!live||!roomId)return;
  polling=true;
  const target=roomId, key=onDesk?secret:customer;
  try{
    if(onDesk){
      const data=await call(url('/desk'),{token:key});
      if(!live||target!==roomId||secret!==key)return;
      const changed=JSON.stringify(data.orders)!==JSON.stringify(orders);
      orders=data.orders;if(changed||manual)renderDeskOrders();
    }else{
      const [data,mine]=await Promise.all([call(url()),call(url('/mine'),{token:key})]);
      if(target!==roomId||customer!==key)return;
      const stock=JSON.stringify(data.products)!==JSON.stringify(products);
      const changed=JSON.stringify(mine.orders)!==JSON.stringify(orders);
      products=data.products;orders=mine.orders;
      if(changed&&$('student-orders'))$('student-orders').innerHTML=tickets(orders,false);
      if(stock&&$('cards')){
        for(const p of products){
          const card=root.querySelector('[data-product="'+p.id+'"]'), button=card?.querySelector('[data-rent]'), badge=card?.querySelector('.state');
          if(!button||!badge)continue;
          button.disabled=p.available===0;button.classList.toggle('primary',p.available>0);
          badge.classList.toggle('available',p.available>0);badge.textContent=p.available>0?'Còn '+p.available:'Hết đồ';
        }
      }
    }
    offline();if(manual)announce('Đã cập nhật');
  }catch(error){offline(error.message);}
  finally{polling=false;}
}
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredInstall=event;});
window.addEventListener('online',()=>refresh(false));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh(false);});
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1'))navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
async function start(){
  bindNav();
  products=(await call('./api/catalog')).products;
  if(onDesk){
    if(!roomId||!secret){deskHome();return;}
    try{const d=await call(url('/desk'),{token:secret});room=d.room;orders=d.orders;renderDesk();}
    catch(error){deskHome(error.message);}
  }else{
    if(roomId){
      try{
        const data=await call(url());
        room=data.room;products=data.products;live=true;
        writeLocal('bkrent-room',roomId);
        if(!customer){customer=random(16);writeLocal('bkrent-customer-'+roomId,customer);}
        try{orders=(await call(url('/mine'),{token:customer})).orders;}catch{orders=[];}
      }catch(error){renderStudent();offline(error.message);return;}
    }
    renderStudent();
    if(requestedRoom&&!roomId)offline('Link mời thiếu mã phiên hợp lệ.');
  }
}
start().catch(error=>{root.innerHTML='<p class="empty" role="alert">'+esc(error.message)+'</p><div class="install-actions"><button class="button" id="retry">Thử lại</button></div>';$('retry').onclick=()=>location.reload();});
setInterval(()=>{if(!document.hidden)refresh(false);},4000);
