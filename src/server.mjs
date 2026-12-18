import {api} from './api.mjs';
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',webmanifest:'application/manifest+json',png:'image/png'};
export function app(assets) {
  return {async fetch(request,env) {
    try {
      const {pathname}=new URL(request.url);
      if(pathname.startsWith('/api/')) return await api(request,env.DB);
      const name=pathname==='/'||pathname==='/quay'||pathname==='/quay/'||pathname==='/app'||pathname==='/app/'?'index.html':pathname.slice(1);
      if(!['GET','HEAD'].includes(request.method)) return new Response('Method not allowed',{status:405});
      if(!Object.hasOwn(assets,name)) return new Response('Không tìm thấy trang',{status:404});
      const data=name.endsWith('.png')?Uint8Array.from(atob(assets[name]),s=>s.charCodeAt(0)):assets[name];
      return new Response(request.method==='HEAD'?null:data,{headers:{
        'Content-Type':types[name.split('.').at(-1)],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
        'Content-Security-Policy':"default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'"
      }});
    } catch(e) {
      console.error('BKRent request failed',e.message);
      return Response.json({error:'Máy chủ tạm thời không xử lý được yêu cầu. Vui lòng thử lại.'},{status:503,headers:{'Cache-Control':'no-store'}});
    }
  }};
}
