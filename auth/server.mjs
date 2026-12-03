// Initial Steam OpenID gateway. Run on a separate HTTPS Node.js 22+ service.
// Not a production security audit. Never serve the environment or admin key to clients.
import http from 'node:http';
import { randomBytes, createHash, createHmac, timingSafeEqual } from 'node:crypto';
const env=process.env;
const site=new URL(env.SITE_URL), base=new URL(env.AUTH_URL), supa=new URL(env.SUPABASE_URL);
const adminKey=env.SUPABASE_SERVICE_ROLE_KEY, publicKey=env.SUPABASE_PUBLISHABLE_KEY, secret=env.IDENTITY_SECRET;
if([site,base,supa].some(x=>x.protocol!=='https:'||x.username||x.password||x.search||x.hash)||base.pathname!=='/'||!adminKey||!publicKey||!secret||secret.length<64)throw Error('Set valid HTTPS URLs and private server credentials');
const endpoint='https://steamcommunity.com/openid/login', ns='http://specs.openid.net/auth/2.0';
const states=new Map(), codes=new Map(), nonces=new Map(), limits=new Map();
const rand=()=>randomBytes(32).toString('hex'), hex=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const digest=x=>createHash('sha256').update(x).digest('hex');
const equal=(a,b)=>hex(a)&&hex(b)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
function cleanup(){const now=Date.now();for(const m of [states,codes,nonces,limits])for(const [k,v] of m)if(v.expires<now)m.delete(k)}
setInterval(cleanup,30000).unref();
function fail(status=400){const e=new Error('Request rejected');e.status=status;throw e}
function redirect(res,to){res.writeHead(303,{Location:to});res.end()}
function json(res,status,value){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value))}
function callback(state){const u=new URL('/callback',base);u.searchParams.set('state',state);return u.href}
function rate(req){cleanup();const key=req.socket.remoteAddress||'unknown',v=limits.get(key)||{count:0,expires:Date.now()+60000};v.count++;limits.set(key,v);if(v.count>60||limits.size>10000||states.size>3000||codes.size>3000||nonces.size>10000)fail(429)}
async function readJson(req){let size=0,parts=[];for await(const c of req){size+=c.length;if(size>4096)fail(413);parts.push(c)}try{return JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{fail()}}
async function authPost(path,key,data){const response=await fetch(new URL('/auth/v1/'+path,supa),{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('Auth provider rejected request');return response.json()}
async function sessionFor(steamId){
  // Internal non-deliverable identifier; no user's real email or password is collected.
  // Keep IDENTITY_SECRET stable; changing it changes identity mapping. Use a dedicated project.
  const alias='steam-'+createHmac('sha256',secret).update(steamId).digest('hex').slice(0,40)+'@example.invalid';
  const link=await authPost('admin/generate_link',adminKey,{type:'magiclink',email:alias,data:{username:'Recruit-'+steamId.slice(-8),steam_id:steamId}});
  const token=link.hashed_token||link.properties?.hashed_token;if(!token)throw Error('No provider token');
  const session=await authPost('verify',publicKey,{token_hash:token,type:'email'});
  if(!session.access_token||!session.refresh_token)throw Error('No session');
  return {access_token:session.access_token,refresh_token:session.refresh_token};
}
const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
  try{
    rate(req);if((req.url||'').length>8192)fail(414);
    const url=new URL(req.url,base),p=url.searchParams,origin=req.headers.origin;
    if(url.pathname==='/exchange'){
      if(origin!==site.origin)fail(403);
      res.setHeader('Access-Control-Allow-Origin',site.origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');
      if(req.method==='OPTIONS'){res.writeHead(204);res.end();return}
      if(req.method!=='POST')fail(405);
      const body=await readJson(req);if(!hex(body?.code)||!hex(body?.verifier))fail();
      const row=codes.get(body.code);if(!row||row.expires<Date.now()||!equal(digest(body.verifier),row.challenge))fail(403);
      codes.delete(body.code); // consume before any asynchronous operation
      json(res,200,await sessionFor(row.steamId));return;
    }
    if(req.method!=='GET')fail(405);
    if(url.pathname==='/login'){
      const challenge=p.get('challenge');if(!hex(challenge))fail();
      const state=rand(),browser=rand();states.set(state,{challenge,browser,expires:Date.now()+10*60000});
      res.setHeader('Set-Cookie','__Host-bzsteam='+browser+'; Path=/; Max-Age=600; Secure; HttpOnly; SameSite=Lax');
      const to=new URL(endpoint);for(const [k,v] of Object.entries({'openid.ns':ns,'openid.mode':'checkid_setup','openid.return_to':callback(state),'openid.realm':base.origin+'/','openid.identity':ns+'/identifier_select','openid.claimed_id':ns+'/identifier_select'}))to.searchParams.set(k,v);
      redirect(res,to.href);return;
    }
    if(url.pathname==='/callback'){
      const state=p.get('state'),row=states.get(state);const cookie=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-bzsteam='))?.split('=')[1];
      if(!hex(state)||!row||row.expires<Date.now()||!equal(row.browser,cookie))fail(403);
      states.delete(state);res.setHeader('Set-Cookie','__Host-bzsteam=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax');
      if([...new Set(p.keys())].some(k=>p.getAll(k).length!==1))fail();
      if(p.get('openid.mode')!=='id_res'||p.get('openid.ns')!==ns||p.get('openid.op_endpoint')!==endpoint||p.get('openid.return_to')!==callback(state))fail(403);
      const claimed=p.get('openid.claimed_id'),id=claimed?.match(/^https:\/\/steamcommunity\.com\/openid\/id\/([0-9]{17})$/)?.[1];
      if(!id||p.get('openid.identity')!==claimed)fail(403);
      const signed=new Set((p.get('openid.signed')||'').split(','));
      if(!['op_endpoint','claimed_id','identity','return_to','response_nonce','assoc_handle'].every(x=>signed.has(x)&&p.has('openid.'+x)))fail(403);
      const nonce=p.get('openid.response_nonce'),time=Date.parse(nonce?.slice(0,20)||'');
      if(!nonce||nonce.length>255||!Number.isFinite(time)||Math.abs(Date.now()-time)>5*60000||nonces.has(nonce))fail(403);
      const post=new URLSearchParams();for(const [k,v] of p)if(k.startsWith('openid.'))post.set(k,v);post.set('openid.mode','check_authentication');
      const verify=await fetch(endpoint,{method:'POST',body:post,redirect:'error',signal:AbortSignal.timeout(10000)});
      if(!verify.ok||!(await verify.text()).split(/\r?\n/).includes('is_valid:true')||nonces.has(nonce))fail(403);
      nonces.set(nonce,{expires:Date.now()+10*60000});
      const code=rand();codes.set(code,{steamId:id,challenge:row.challenge,expires:Date.now()+60000});
      const to=new URL(site);to.hash='steam_code='+code;redirect(res,to.href);return;
    }
    fail(404);
  }catch(e){if(!res.headersSent)json(res,e.status||502,{error:'Authentication unavailable or rejected. Start sign-in again.'});else res.end()}
});
server.requestTimeout=15000;server.headersTimeout=10000;server.listen(Number(env.PORT||8080),'0.0.0.0');
