const express = require('express');
const router = express.Router();
const { supabase } = require('../supabase');
const { requireAuth, requireRole } = require('../middleware/auth');

router.get('/health', (_req,res) => res.json({ ok: true, app: 'YaşarTicaret API' }));

router.get('/me', requireAuth, (req,res) => res.json({ user: req.profile }));

router.get('/products', async (_req,res,next) => {
  try {
    if (!supabase) return res.status(503).json({ error: 'Supabase yapılandırılmamış.' });
    const { data, error } = await supabase.from('products')
      .select('id,name,description,price,stock,image_url,stores(name,slug)')
      .eq('is_active', true).order('created_at', { ascending: false }).limit(60);
    if (error) throw error;
    res.json({ products: data });
  } catch(e) { next(e); }
});

router.post('/seller-applications', requireAuth, async (req,res,next) => {
  try {
    const { legal_name, store_name, tax_number, phone, description } = req.body;
    if (!legal_name || !store_name || !phone) return res.status(400).json({ error: 'Firma adı, mağaza adı ve telefon zorunludur.' });
    const { data: existing } = await supabase.from('seller_applications').select('id')
      .eq('user_id', req.user.id).eq('status','pending').maybeSingle();
    if (existing) return res.status(409).json({ error: 'Bekleyen bir başvurunuz zaten var.' });
    const { data, error } = await supabase.from('seller_applications').insert({
      user_id: req.user.id, legal_name, store_name, tax_number, phone, description
    }).select().single();
    if (error) throw error;
    res.status(201).json({ application: data });
  } catch(e) { next(e); }
});

router.get('/seller/products', requireAuth, requireRole('seller'), async (req,res,next) => {
  try {
    const { data: store, error: se } = await supabase.from('stores').select('id,name,slug').eq('owner_id',req.user.id).single();
    if (se) throw se;
    const { data, error } = await supabase.from('products').select('*').eq('store_id',store.id).order('created_at',{ascending:false});
    if (error) throw error;
    res.json({ store, products:data });
  } catch(e) { next(e); }
});

router.post('/seller/products', requireAuth, requireRole('seller'), async (req,res,next) => {
  try {
    const { name, description, price, stock, image_url } = req.body;
    if (!name || Number(price) < 0 || !Number.isFinite(Number(price))) return res.status(400).json({error:'Ürün adı ve geçerli fiyat gerekli.'});
    const { data: store, error: se } = await supabase.from('stores').select('id').eq('owner_id',req.user.id).single();
    if (se) throw se;
    const slug = String(name).toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') + '-' + Date.now().toString(36);
    const { data, error } = await supabase.from('products').insert({
      store_id:store.id, name, slug, description, price:Number(price), stock:Math.max(0,Number(stock)||0), image_url, is_active:false
    }).select().single();
    if (error) throw error;
    res.status(201).json({product:data, message:'Ürün kaydedildi. Yayına alınması için yönetici onayı gerekir.'});
  } catch(e) { next(e); }
});

router.get('/customer/orders', requireAuth, requireRole('customer','seller'), async (req,res,next) => {
  try {
    const { data, error } = await supabase.from('orders').select('*,order_items(*)')
      .eq('customer_id',req.user.id).order('created_at',{ascending:false});
    if (error) throw error;
    res.json({orders:data});
  } catch(e) { next(e); }
});

router.get('/admin/overview', requireAuth, requireRole('admin'), async (_req,res,next) => {
  try {
    const counts = await Promise.all([
      supabase.from('profiles').select('*',{count:'exact',head:true}),
      supabase.from('stores').select('*',{count:'exact',head:true}),
      supabase.from('products').select('*',{count:'exact',head:true}),
      supabase.from('orders').select('*',{count:'exact',head:true}),
      supabase.from('seller_applications').select('*',{count:'exact',head:true}).eq('status','pending')
    ]);
    res.json({ users:counts[0].count||0, stores:counts[1].count||0, products:counts[2].count||0, orders:counts[3].count||0, pendingApplications:counts[4].count||0 });
  } catch(e) { next(e); }
});

router.get('/admin/applications', requireAuth, requireRole('admin'), async (_req,res,next) => {
  try {
    const {data,error}=await supabase.from('seller_applications').select('*,profiles(full_name)').order('created_at',{ascending:false});
    if(error) throw error; res.json({applications:data});
  } catch(e){next(e);}
});

router.post('/admin/applications/:id/review', requireAuth, requireRole('admin'), async (req,res,next) => {
  try {
    const { decision, admin_note } = req.body;
    if (!['approved','rejected'].includes(decision)) return res.status(400).json({error:'Geçersiz karar.'});
    const {data:app,error:ae}=await supabase.from('seller_applications').select('*').eq('id',req.params.id).single();
    if(ae) throw ae;
    if(app.status!=='pending') return res.status(409).json({error:'Bu başvuru zaten değerlendirilmiş.'});
    const {error:up}=await supabase.from('seller_applications').update({status:decision,admin_note,reviewed_at:new Date().toISOString()}).eq('id',app.id);
    if(up) throw up;
    if(decision==='approved'){
      const slug=app.store_name.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'-'+Date.now().toString(36);
      const {error:se}=await supabase.from('stores').insert({owner_id:app.user_id,name:app.store_name,slug});
      if(se) throw se;
      const {error:pe}=await supabase.from('profiles').update({role:'seller'}).eq('id',app.user_id);
      if(pe) throw pe;
    }
    res.json({ok:true,status:decision});
  } catch(e){next(e);}
});

router.get('/admin/settings/commission', requireAuth, requireRole('admin'), async (_req,res,next)=>{
  try {
    const {data,error}=await supabase.from('platform_settings').select('value').eq('key','default_commission_percent').single();
    if(error) throw error; res.json({commission_percent:Number(data.value)});
  }catch(e){next(e);}
});
router.put('/admin/settings/commission', requireAuth, requireRole('admin'), async (req,res,next)=>{
  try {
    const value=Number(req.body.commission_percent);
    if(!Number.isFinite(value)||value<0||value>100) return res.status(400).json({error:'Komisyon 0-100 arasında olmalı.'});
    const {error}=await supabase.from('platform_settings').upsert({key:'default_commission_percent',value,updated_at:new Date().toISOString()});
    if(error) throw error; res.json({ok:true,commission_percent:value});
  }catch(e){next(e);}
});

module.exports = router;
