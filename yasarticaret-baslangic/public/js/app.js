const API='/api';
const token=()=>localStorage.getItem('yt_access_token');
async function api(path, options={}) {
  const headers={'Content-Type':'application/json',...(options.headers||{})};
  if(token()) headers.Authorization=`Bearer ${token()}`;
  const res=await fetch(API+path,{...options,headers});
  const data=await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error||'İşlem başarısız.');
  return data;
}
function flash(message, target='message') {
  const el=document.getElementById(target); if(!el)return;
  el.textContent=message; el.classList.remove('hidden');
}
function money(n){return new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(Number(n||0));}
async function initAuth(){
  const cfg=window.YASAR_CONFIG||{};
  if(!cfg.SUPABASE_URL||cfg.SUPABASE_URL.includes('YOUR_PROJECT')) return null;
  if(!window.supabaseClient) window.supabaseClient=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
  const {data}=await window.supabaseClient.auth.getSession();
  if(data.session){localStorage.setItem('yt_access_token',data.session.access_token);return data.session;}
  return null;
}
async function signIn(email,password){
  const {data,error}=await window.supabaseClient.auth.signInWithPassword({email,password});
  if(error)throw error;localStorage.setItem('yt_access_token',data.session.access_token);
  const me=await api('/me');location.href=me.user.role==='admin'?'/admin/':me.user.role==='seller'?'/seller/':'/customer/'; 
}
async function signUp(full_name,email,password){
  const {data,error}=await window.supabaseClient.auth.signUp({email,password,options:{data:{full_name}}});
  if(error)throw error;
  if(data.session)localStorage.setItem('yt_access_token',data.session.access_token);
  return data;
}
async function requirePanel(role){
  const session=await initAuth();
  if(!session){location.href='/giris.html';return null;}
  try{const {user}=await api('/me');if(role&&user.role!==role){location.href=user.role==='admin'?'/admin/':user.role==='seller'?'/seller/':'/customer/';return null;}return user;}
  catch(e){localStorage.removeItem('yt_access_token');location.href='/giris.html';return null;}
}
async function logout(){if(window.supabaseClient)await window.supabaseClient.auth.signOut();localStorage.removeItem('yt_access_token');location.href='/';}
