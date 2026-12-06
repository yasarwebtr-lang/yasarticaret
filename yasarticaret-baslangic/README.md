# YaşarTicaret — çok satıcılı pazaryeri başlangıç projesi

Bu depo; ayrı müşteri, satıcı ve yönetici arayüzleri; Express API; Supabase/PostgreSQL şeması ve rol tabanlı erişim için başlangıç altyapısı içerir.

## Gereksinimler
- Node.js 20+
- Supabase hesabı (ücretsiz planla geliştirmeye başlayabilirsiniz)

## Kurulum
1. Supabase'te yeni proje oluşturun.
2. `database/schema.sql` dosyasının tamamını Supabase SQL Editor'de çalıştırın.
3. Proje ayarlarından URL, anon key ve service-role key değerlerini alın.
4. `.env.example` dosyasını `.env` olarak kopyalayıp değerleri doldurun.
5. Terminalde:
   ```bash
   npm install
   npm run dev
   ```
6. `http://localhost:3000` adresini açın.

## İlk yönetici hesabı
- Önce `/kayit.html` üzerinden normal kullanıcı oluşturun.
- Supabase Dashboard > Authentication > Users içinden kullanıcı UUID'sini alın.
- SQL Editor'de şu komutu kendi UUID'nizle çalıştırın:
  ```sql
  update public.profiles set role = 'admin' where id = 'KULLANICI-UUID';
  ```
- Çıkış yapıp tekrar giriş yapın. Yönetici paneli `/admin/` yolundadır.

## Satıcı akışı
Müşteri hesabı `/bayilik-basvurusu.html` üzerinden başvuru gönderir. Yönetici `/admin/basvurular.html` ekranında başvuruyu onaylayınca satıcı kaydı ve mağaza oluşturulur; kullanıcı rolü `seller` yapılır. Satıcı `/seller/` paneline giriş yapar.

## Kargo ve komisyon
- Komisyon varsayılanı `platform_settings` tablosunda `default_commission_percent` olarak tutulur. Yönetici panelinden sabit oran değiştirilebilir.
- Her satıcı siparişi için `shipping_mode` alanı `seller` veya `platform` olabilir. Gerçek taşıyıcı entegrasyonu bu başlangıç paketine dahil değildir.
- Ödeme sağlayıcısı entegrasyonu özellikle eklenmemiştir. `payments` tablosu yalnızca entegrasyon için kayıt alanı sağlar.

## Güvenlik notları — canlıya çıkmadan önce
- Service-role anahtarı sadece sunucu ortam değişkeninde tutulur; tarayıcıya asla gönderilmez.
- Bu proje çalışan bir başlangıç iskeletidir; canlı kullanım öncesi e-posta doğrulama, parola sıfırlama, hız sınırlama, denetim kayıtları, CSRF stratejisi, sipariş/iadeler için kapsamlı durum makinesi, dosya yükleme doğrulaması, yasal metinler ve güvenlik testi tamamlanmalıdır.
- Ürün ve sipariş yazma işlemleri örnek API uçlarıyla sınırlıdır; ödeme tahsilatı, kargo firması API'si, fatura/e-belge ve gerçek zamanlı bildirim entegrasyonları dahil değildir.
- Supabase RLS politikaları veritabanında kullanıcı/satıcı ayrımını korur. Sunucu admin anahtarı kullandığından API rotaları ayrıca rol kontrolü yapar.
