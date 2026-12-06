const { supabase } = require('../supabase');

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token || !supabase) return res.status(401).json({ error: 'Giriş gerekli.' });
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) return res.status(401).json({ error: 'Oturum geçersiz.' });
    const { data: profile, error: profileError } = await supabase.from('profiles')
      .select('id,full_name,role').eq('id', data.user.id).single();
    if (profileError || !profile) return res.status(403).json({ error: 'Profil bulunamadı.' });
    req.user = data.user;
    req.profile = profile;
    next();
  } catch (e) { next(e); }
}
const requireRole = (...roles) => (req, res, next) => {
  if (!req.profile || !roles.includes(req.profile.role)) return res.status(403).json({ error: 'Bu işlem için yetkiniz yok.' });
  next();
};
module.exports = { requireAuth, requireRole };
