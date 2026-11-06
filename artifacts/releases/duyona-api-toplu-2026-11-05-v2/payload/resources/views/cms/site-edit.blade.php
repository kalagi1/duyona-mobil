<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Duyona CMS - Site İçeriği</title>
  <style>
    body { font-family: Arial, sans-serif; background:#f7f2ef; margin:0; }
    header { padding:16px 24px; background:#fff; border-bottom:1px solid #edd9d1; display:flex; justify-content:space-between; align-items:center; }
    .wrap { padding:24px; max-width:1100px; margin:0 auto; }
    .section { background:#fff; border:1px solid #edd9d1; border-radius:14px; padding:16px; margin-bottom:16px; }
    .grid { display:grid; gap:12px; }
    .grid-2 { display:grid; gap:12px; grid-template-columns: repeat(2, minmax(0,1fr)); }
    .grid-3 { display:grid; gap:12px; grid-template-columns: repeat(3, minmax(0,1fr)); }
    label { font-size:12px; color:#6b4a40; font-weight:700; }
    input, textarea { width:100%; padding:10px; border:1px solid #e2d6d1; border-radius:8px; font-family: inherit; }
    textarea { min-height: 80px; }
    button { padding:10px 16px; border:none; background:#b55239; color:#fff; border-radius:8px; font-weight:700; cursor:pointer; }
    .btn-ghost { background:#fff; color:#b55239; border:1px solid #e2d6d1; }
    .row { display:flex; gap:12px; align-items:center; }
    .item { border:1px dashed #e5d3cd; border-radius:10px; padding:12px; margin-top:10px; }
    .status { color:#2b7a2b; font-size:12px; }
    .error { color:#b00; font-size:12px; }
  </style>
</head>
<body>
  <header>
    <strong>Duyona CMS</strong>
    <form method="post" action="/cms/logout">@csrf<button type="submit">Çıkış</button></form>
  </header>
  <div class="wrap">
    <h2>Site İçerik Yönetimi</h2>
    <p>Liste alanlarına yeni öğe ekleyebilirsiniz.</p>
    @if (session('status'))
      <div class="status">{{ session('status') }}</div>
    @endif
    @if ($errors->any())
      <div class="error">{{ $errors->first() }}</div>
    @endif

    <form method="post" action="/cms/site" enctype="multipart/form-data">
      @csrf
      @php
        $topbar = $contents['topbar']->data ?? [];
        $header = $contents['header']->data ?? [];
        $hero = $contents['hero']->data ?? [];
        $features = $contents['features']->data ?? [];
        $about = $contents['about']->data ?? [];
        $services = $contents['services']->data ?? [];
        $cta = $contents['cta']->data ?? [];
        $team = $contents['team']->data ?? [];
        $testimonial = $contents['testimonial']->data ?? [];
        $pricing = $contents['pricing']->data ?? [];
        $faq = $contents['faq']->data ?? [];
        $blog = $contents['blog']->data ?? [];
        $updates = $contents['updates']->data ?? [];
        $footer = $contents['footer']->data ?? [];
      @endphp

      <div class="section">
        <h3>Topbar</h3>
        <div class="grid-2">
          <div><label>Telefon</label><input name="content[topbar][phone]" value="{{ $topbar['phone'] ?? '' }}" /></div>
          <div><label>Telefon Renk</label><input type="color" name="content[topbar][phone_color]" value="{{ $topbar['phone_color'] ?? '#2b1a14' }}" /></div>
          <div><label>E-posta</label><input name="content[topbar][email]" value="{{ $topbar['email'] ?? '' }}" /></div>
          <div><label>E-posta Renk</label><input type="color" name="content[topbar][email_color]" value="{{ $topbar['email_color'] ?? '#2b1a14' }}" /></div>
          <div><label>Adres</label><input name="content[topbar][address]" value="{{ $topbar['address'] ?? '' }}" /></div>
          <div><label>Adres Renk</label><input type="color" name="content[topbar][address_color]" value="{{ $topbar['address_color'] ?? '#2b1a14' }}" /></div>
          <div><label>Çalışma Saatleri</label><input name="content[topbar][hours]" value="{{ $topbar['hours'] ?? '' }}" /></div>
          <div><label>Saat Renk</label><input type="color" name="content[topbar][hours_color]" value="{{ $topbar['hours_color'] ?? '#2b1a14' }}" /></div>
        </div>
      </div>

      <div class="section">
        <h3>Header</h3>
        <div class="grid-2">
          <div><label>Logo URL</label><input name="content[header][logo]" value="{{ $header['logo'] ?? '' }}" /></div>
          <div><label>Logo Yükle</label><input type="file" name="uploads[header][logo]" /></div>
          <div><label>CTA Label</label><input name="content[header][cta_label]" value="{{ $header['cta_label'] ?? '' }}" /></div>
          <div><label>CTA Label Renk</label><input type="color" name="content[header][cta_label_color]" value="{{ $header['cta_label_color'] ?? '#ffffff' }}" /></div>
          <div><label>CTA URL</label><input name="content[header][cta_url]" value="{{ $header['cta_url'] ?? '' }}" /></div>
        </div>
        <div>
          <h4>Menü</h4>
          <div id="menu-list">
            @foreach (($header['menu'] ?? []) as $i => $item)
              <div class="item">
                <div class="grid-2">
                  <div><label>Başlık</label><input name="content[header][menu][{{ $i }}][label]" value="{{ $item['label'] }}" /></div>
                  <div><label>Başlık Renk</label><input type="color" name="content[header][menu][{{ $i }}][label_color]" value="{{ $item['label_color'] ?? '#2b1a14' }}" /></div>
                  <div><label>URL</label><input name="content[header][menu][{{ $i }}][url]" value="{{ $item['url'] }}" /></div>
                </div>
                <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
              </div>
            @endforeach
          </div>
          <button type="button" onclick="addItem('menu-list','menu-template')">Menü Ekle</button>
        </div>
      </div>

      <div class="section">
        <h3>Hero</h3>
        <div class="grid-2">
          <div><label>Başlık</label><input name="content[hero][title]" value="{{ $hero['title'] ?? '' }}" /></div>
          <div><label>Başlık Renk</label><input type="color" name="content[hero][title_color]" value="{{ $hero['title_color'] ?? '#ffffff' }}" /></div>
          <div><label>Alt Başlık</label><input name="content[hero][subtitle]" value="{{ $hero['subtitle'] ?? '' }}" /></div>
          <div><label>Alt Başlık Renk</label><input type="color" name="content[hero][subtitle_color]" value="{{ $hero['subtitle_color'] ?? '#ffffff' }}" /></div>
          <div><label>Primary Label</label><input name="content[hero][primary_label]" value="{{ $hero['primary_label'] ?? '' }}" /></div>
          <div><label>Primary Label Renk</label><input type="color" name="content[hero][primary_label_color]" value="{{ $hero['primary_label_color'] ?? '#ffffff' }}" /></div>
          <div><label>Primary URL</label><input name="content[hero][primary_url]" value="{{ $hero['primary_url'] ?? '' }}" /></div>
          <div><label>Secondary Label</label><input name="content[hero][secondary_label]" value="{{ $hero['secondary_label'] ?? '' }}" /></div>
          <div><label>Secondary Label Renk</label><input type="color" name="content[hero][secondary_label_color]" value="{{ $hero['secondary_label_color'] ?? '#ffffff' }}" /></div>
          <div><label>Secondary URL</label><input name="content[hero][secondary_url]" value="{{ $hero['secondary_url'] ?? '' }}" /></div>
          <div><label>Background URL</label><input name="content[hero][background]" value="{{ $hero['background'] ?? '' }}" /></div>
          <div><label>Background Yükle</label><input type="file" name="uploads[hero][background]" /></div>
          <div><label>Image URL</label><input name="content[hero][image]" value="{{ $hero['image'] ?? '' }}" /></div>
          <div><label>Image Yükle</label><input type="file" name="uploads[hero][image]" /></div>
        </div>
      </div>

      <div class="section">
        <h3>Renk Ayarları</h3>
        <div class="grid-3">
          <div>
            <label>Metin Rengi</label>
            <input type="color" name="content[theme][text]" value="{{ ($contents['theme']->data['text'] ?? '#2b1a14') }}" />
          </div>
          <div>
            <label>Muted Rengi</label>
            <input type="color" name="content[theme][muted]" value="{{ ($contents['theme']->data['muted'] ?? '#7a5a50') }}" />
          </div>
          <div>
            <label>Başlık Rengi</label>
            <input type="color" name="content[theme][heading]" value="{{ ($contents['theme']->data['heading'] ?? '#2b1a14') }}" />
          </div>
        </div>
      </div>

      <div class="section">
        <h3>Özellikler</h3>
        <div id="features-list">
          @foreach ($features as $i => $item)
            <div class="item">
              <div class="grid-2">
                <div><label>Başlık</label><input name="content[features][{{ $i }}][title]" value="{{ $item['title'] }}" /></div>
                <div><label>Başlık Renk</label><input type="color" name="content[features][{{ $i }}][title_color]" value="{{ $item['title_color'] ?? '#2b1a14' }}" /></div>
                <div><label>Açıklama</label><input name="content[features][{{ $i }}][text]" value="{{ $item['text'] }}" /></div>
                <div><label>Açıklama Renk</label><input type="color" name="content[features][{{ $i }}][text_color]" value="{{ $item['text_color'] ?? '#7a5a50' }}" /></div>
                <div><label>Kart Üst Başlık (Author)</label><input name="content[features][{{ $i }}][author]" value="{{ $item['author'] ?? '' }}" /></div>
                <div><label>Alt Başlık (Role)</label><input name="content[features][{{ $i }}][role]" value="{{ $item['role'] ?? '' }}" /></div>
                <div><label>Alt Açıklama Başlığı</label><input name="content[features][{{ $i }}][sub_text]" value="{{ $item['sub_text'] ?? ($item['username'] ?? '') }}" /></div>
                <div><label>Beğeni Sayısı (örn: 1.8k)</label><input name="content[features][{{ $i }}][likes]" value="{{ $item['likes'] ?? '' }}" /></div>
                <div><label>Yorum Sayısı (örn: 203)</label><input name="content[features][{{ $i }}][comments]" value="{{ $item['comments'] ?? '' }}" /></div>
                <div><label>Görsel URL</label><input name="content[features][{{ $i }}][image]" value="{{ $item['image'] ?? '' }}" /></div>
                <div><label>Görsel Yükle</label><input type="file" name="uploads[features][{{ $i }}][image]" /></div>
                <div><label>Üst İkon URL</label><input name="content[features][{{ $i }}][top_icon]" value="{{ $item['top_icon'] ?? '' }}" /></div>
                <div><label>Üst İkon Yükle</label><input type="file" name="uploads[features][{{ $i }}][top_icon]" /></div>
              </div>
              <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
            </div>
          @endforeach
        </div>
        <button type="button" onclick="addItem('features-list','features-template')">Özellik Ekle</button>
      </div>

      <div class="section">
        <h3>Hakkımızda</h3>
        <div class="grid">
          <div><label>Başlık</label><input name="content[about][title]" value="{{ $about['title'] ?? '' }}" /></div>
          <div><label>Başlık Renk</label><input type="color" name="content[about][title_color]" value="{{ $about['title_color'] ?? '#2b1a14' }}" /></div>
          <div><label>Metin</label><textarea name="content[about][text]">{{ $about['text'] ?? '' }}</textarea></div>
          <div><label>Metin Renk</label><input type="color" name="content[about][text_color]" value="{{ $about['text_color'] ?? '#7a5a50' }}" /></div>
          <div><label>Görsel URL</label><input name="content[about][image]" value="{{ $about['image'] ?? '' }}" /></div>
          <div><label>Görsel Yükle</label><input type="file" name="uploads[about][image]" /></div>
        </div>
        <h4>İstatistikler</h4>
        <div id="about-stats">
          @foreach (($about['stats'] ?? []) as $i => $stat)
            <div class="item">
              <div class="grid-2">
                <div><label>Label</label><input name="content[about][stats][{{ $i }}][label]" value="{{ $stat['label'] }}" /></div>
                <div><label>Label Renk</label><input type="color" name="content[about][stats][{{ $i }}][label_color]" value="{{ $stat['label_color'] ?? '#7a5a50' }}" /></div>
                <div><label>Değer</label><input name="content[about][stats][{{ $i }}][value]" value="{{ $stat['value'] }}" /></div>
                <div><label>Değer Renk</label><input type="color" name="content[about][stats][{{ $i }}][value_color]" value="{{ $stat['value_color'] ?? '#2b1a14' }}" /></div>
              </div>
              <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
            </div>
          @endforeach
        </div>
        <button type="button" onclick="addItem('about-stats','about-stats-template')">İstatistik Ekle</button>
      </div>

      <div class="section">
        <h3>Hizmetler</h3>
        <div id="services-list">
          @foreach ($services as $i => $service)
            <div class="item">
              <div class="grid-2">
                <div><label>Başlık</label><input name="content[services][{{ $i }}][title]" value="{{ $service['title'] }}" /></div>
                <div><label>Başlık Renk</label><input type="color" name="content[services][{{ $i }}][title_color]" value="{{ $service['title_color'] ?? '#2b1a14' }}" /></div>
                <div><label>Görsel URL</label><input name="content[services][{{ $i }}][image]" value="{{ $service['image'] }}" /></div>
                <div><label>Görsel Yükle</label><input type="file" name="uploads[services][{{ $i }}][image]" /></div>
                <div style="grid-column:1/-1;"><label>Açıklama</label><textarea name="content[services][{{ $i }}][text]">{{ $service['text'] }}</textarea></div>
                <div><label>Açıklama Renk</label><input type="color" name="content[services][{{ $i }}][text_color]" value="{{ $service['text_color'] ?? '#7a5a50' }}" /></div>
              </div>
              <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
            </div>
          @endforeach
        </div>
        <button type="button" onclick="addItem('services-list','services-template')">Hizmet Ekle</button>
      </div>

      <div class="section">
        <h3>CTA (İletişim)</h3>
        <div class="grid-2">
          <div><label>Başlık</label><input name="content[cta][title]" value="{{ $cta['title'] ?? '' }}" /></div>
          <div><label>Başlık Renk</label><input type="color" name="content[cta][title_color]" value="{{ $cta['title_color'] ?? '#2b1a14' }}" /></div>
          <div><label>Buton</label><input name="content[cta][button]" value="{{ $cta['button'] ?? '' }}" /></div>
          <div><label>Buton Renk</label><input type="color" name="content[cta][button_color]" value="{{ $cta['button_color'] ?? '#ffffff' }}" /></div>
          <div style="grid-column:1/-1;"><label>Metin</label><textarea name="content[cta][text]">{{ $cta['text'] ?? '' }}</textarea></div>
          <div><label>Metin Renk</label><input type="color" name="content[cta][text_color]" value="{{ $cta['text_color'] ?? '#7a5a50' }}" /></div>
          <div><label>Form Başlık</label><input name="content[cta][form_title]" value="{{ $cta['form_title'] ?? '' }}" /></div>
          <div><label>Form Başlık Renk</label><input type="color" name="content[cta][form_title_color]" value="{{ $cta['form_title_color'] ?? '#2b1a14' }}" /></div>
          <div><label>Form Not</label><input name="content[cta][form_note]" value="{{ $cta['form_note'] ?? '' }}" /></div>
          <div><label>Form Not Renk</label><input type="color" name="content[cta][form_note_color]" value="{{ $cta['form_note_color'] ?? '#7a5a50' }}" /></div>
        </div>
        <h4>Bullet</h4>
        <div id="cta-bullets">
          @foreach (($cta['bullets'] ?? []) as $i => $bullet)
            <div class="item">
              <label>Metin</label>
              <input name="content[cta][bullets][{{ $i }}]" value="{{ $bullet }}" />
              <label>Bullet Renk</label><input type="color" name="content[cta][bullets_color][{{ $i }}]" value="{{ $cta['bullets_color'][$i] ?? '#7a5a50' }}" />
              <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
            </div>
          @endforeach
        </div>
        <button type="button" onclick="addItem('cta-bullets','cta-bullets-template')">Bullet Ekle</button>
      </div>

      <div class="section">
        <h3>Uzmanlar</h3>
        <div id="team-list">
          @foreach ($team as $i => $member)
            <div class="item">
              <div class="grid-2">
                <div><label>İsim</label><input name="content[team][{{ $i }}][name]" value="{{ $member['name'] }}" /></div>
                <div><label>İsim Renk</label><input type="color" name="content[team][{{ $i }}][name_color]" value="{{ $member['name_color'] ?? '#2b1a14' }}" /></div>
                <div><label>Görsel URL</label><input name="content[team][{{ $i }}][image]" value="{{ $member['image'] }}" /></div>
                <div><label>Görsel Yükle</label><input type="file" name="uploads[team][{{ $i }}][image]" /></div>
              </div>
              <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
            </div>
          @endforeach
        </div>
        <button type="button" onclick="addItem('team-list','team-template')">Uzman Ekle</button>
      </div>

      <div class="section">
        <h3>Testimonial</h3>
        <div class="grid-2">
          <div><label>Görsel URL</label><input name="content[testimonial][image]" value="{{ $testimonial['image'] ?? '' }}" /></div>
          <div><label>Görsel Yükle</label><input type="file" name="uploads[testimonial][image]" /></div>
          <div><label>İsim</label><input name="content[testimonial][name]" value="{{ $testimonial['name'] ?? '' }}" /></div>
          <div><label>İsim Renk</label><input type="color" name="content[testimonial][name_color]" value="{{ $testimonial['name_color'] ?? '#2b1a14' }}" /></div>
          <div style="grid-column:1/-1;"><label>Alıntı</label><textarea name="content[testimonial][quote]">{{ $testimonial['quote'] ?? '' }}</textarea></div>
          <div><label>Alıntı Renk</label><input type="color" name="content[testimonial][quote_color]" value="{{ $testimonial['quote_color'] ?? '#7a5a50' }}" /></div>
        </div>
      </div>

      <div class="section">
        <h3>Planlar</h3>
        <div id="pricing-list">
          @foreach ($pricing as $i => $plan)
            <div class="item">
              <div class="grid-3">
                <div><label>İsim</label><input name="content[pricing][{{ $i }}][name]" value="{{ $plan['name'] }}" /></div>
                <div><label>İsim Renk</label><input type="color" name="content[pricing][{{ $i }}][name_color]" value="{{ $plan['name_color'] ?? '#2b1a14' }}" /></div>
                <div><label>Fiyat</label><input name="content[pricing][{{ $i }}][price]" value="{{ $plan['price'] }}" /></div>
                <div><label>Fiyat Renk</label><input type="color" name="content[pricing][{{ $i }}][price_color]" value="{{ $plan['price_color'] ?? '#2b1a14' }}" /></div>
                <div><label>Öne Çıkan (true/false)</label><input name="content[pricing][{{ $i }}][featured]" value="{{ $plan['featured'] ? 'true' : 'false' }}" /></div>
                <div style="grid-column:1/-1;"><label>Açıklama</label><textarea name="content[pricing][{{ $i }}][text]">{{ $plan['text'] }}</textarea></div>
                <div><label>Açıklama Renk</label><input type="color" name="content[pricing][{{ $i }}][text_color]" value="{{ $plan['text_color'] ?? '#7a5a50' }}" /></div>
              </div>
              <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
            </div>
          @endforeach
        </div>
        <button type="button" onclick="addItem('pricing-list','pricing-template')">Plan Ekle</button>
      </div>

      <div class="section">
        <h3>Sıkça Sorulan Sorular</h3>
        <div class="grid-2">
          <div><label>Başlık</label><input name="content[faq][title]" value="{{ $faq['title'] ?? '' }}" /></div>
          <div><label>Başlık Renk</label><input type="color" name="content[faq][title_color]" value="{{ $faq['title_color'] ?? '#2b1a14' }}" /></div>
          <div><label>Alt Başlık</label><input name="content[faq][subtitle]" value="{{ $faq['subtitle'] ?? '' }}" /></div>
          <div><label>Alt Başlık Renk</label><input type="color" name="content[faq][subtitle_color]" value="{{ $faq['subtitle_color'] ?? '#7a5a50' }}" /></div>
        </div>
        <div id="faq-list">
          @foreach (($faq['items'] ?? []) as $i => $item)
            <div class="item">
              <div class="grid-2">
                <div><label>Soru</label><input name="content[faq][items][{{ $i }}][question]" value="{{ $item['question'] ?? '' }}" /></div>
                <div><label>Soru Renk</label><input type="color" name="content[faq][items][{{ $i }}][question_color]" value="{{ $item['question_color'] ?? '#2b1a14' }}" /></div>
                <div><label>Cevap</label><textarea name="content[faq][items][{{ $i }}][answer]">{{ $item['answer'] ?? '' }}</textarea></div>
                <div><label>Cevap Renk</label><input type="color" name="content[faq][items][{{ $i }}][answer_color]" value="{{ $item['answer_color'] ?? '#7a5a50' }}" /></div>
              </div>
              <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
            </div>
          @endforeach
        </div>
        <button type="button" onclick="addItem('faq-list','faq-template')">Soru Ekle</button>
      </div>

      <div class="section">
        <h3>Blog</h3>
        <div id="blog-list">
          @foreach ($blog as $i => $item)
            <div class="item">
              <div class="grid-2">
                <div><label>Başlık</label><input name="content[blog][{{ $i }}][title]" value="{{ $item['title'] }}" /></div>
                <div><label>Başlık Renk</label><input type="color" name="content[blog][{{ $i }}][title_color]" value="{{ $item['title_color'] ?? '#2b1a14' }}" /></div>
                <div><label>Metin</label><textarea name="content[blog][{{ $i }}][text]">{{ $item['text'] }}</textarea></div>
                <div><label>Metin Renk</label><input type="color" name="content[blog][{{ $i }}][text_color]" value="{{ $item['text_color'] ?? '#7a5a50' }}" /></div>
              </div>
              <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
            </div>
          @endforeach
        </div>
        <button type="button" onclick="addItem('blog-list','blog-template')">Blog Ekle</button>
      </div>


      <div class="section" id="updates-section">
        <h3>Son Gelişmeler</h3>
        <div id="updates-list">
          @foreach ($updates as $i => $item)
            <div class="item">
              <div class="grid-2">
                <div><label>Başlık</label><input name="content[updates][{{ $i }}][title]" value="{{ $item['title'] ?? '' }}" /></div>
                <div><label>Rozet</label><input name="content[updates][{{ $i }}][badge]" value="{{ $item['badge'] ?? '' }}" /></div>
                <div><label>Tarih</label><input type="date" name="content[updates][{{ $i }}][created_at]" value="{{ isset($item['created_at']) ? \Illuminate\Support\Carbon::parse($item['created_at'])->format('Y-m-d') : '' }}" /></div>
                <div><label>Link Metni</label><input name="content[updates][{{ $i }}][cta_label]" value="{{ $item['cta_label'] ?? '' }}" /></div>
                <div style="grid-column:1/-1;"><label>Açıklama</label><textarea name="content[updates][{{ $i }}][text]">{{ $item['text'] ?? '' }}</textarea></div>
              </div>
              <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
            </div>
          @endforeach
        </div>
        <button type="button" onclick="addItem('updates-list','updates-template')">Gelişme Ekle</button>
      </div>

      <div class="section">
        <h3>Footer</h3>
        <div class="grid-2">
          <div><label>Logo URL</label><input name="content[footer][logo]" value="{{ $footer['logo'] ?? '' }}" /></div>
          <div><label>Logo Yükle</label><input type="file" name="uploads[footer][logo]" /></div>
          <div style="grid-column:1/-1;"><label>Açıklama</label><textarea name="content[footer][about]">{{ $footer['about'] ?? '' }}</textarea></div>
          <div><label>Açıklama Renk</label><input type="color" name="content[footer][about_color]" value="{{ $footer['about_color'] ?? '#9aa4af' }}" /></div>
          <div><label>Başlık Renk</label><input type="color" name="content[footer][title_color]" value="{{ $footer['title_color'] ?? '#ffffff' }}" /></div>
          <div><label>Link Renk</label><input type="color" name="content[footer][link_color]" value="{{ $footer['link_color'] ?? '#b9c2ca' }}" /></div>
          <div><label>Link Hover Renk</label><input type="color" name="content[footer][link_hover_color]" value="{{ $footer['link_hover_color'] ?? '#ffffff' }}" /></div>
          <div><label>İletişim Metin Renk</label><input type="color" name="content[footer][contact_color]" value="{{ $footer['contact_color'] ?? '#b9c2ca' }}" /></div>
          <div><label>İkon Renk</label><input type="color" name="content[footer][icon_color]" value="{{ $footer['icon_color'] ?? '#10b981' }}" /></div>
          <div><label>CTA Arkaplan</label><input type="color" name="content[footer][cta_bg]" value="{{ $footer['cta_bg'] ?? '#0f6a4f' }}" /></div>
          <div><label>CTA Yazı Renk</label><input type="color" name="content[footer][cta_color]" value="{{ $footer['cta_color'] ?? '#ffffff' }}" /></div>
          <div><label>Alt Satır Yazı Renk</label><input type="color" name="content[footer][copyright_color]" value="{{ $footer['copyright_color'] ?? '#8a949f' }}" /></div>
          <div><label>Alt Satır Link Renk</label><input type="color" name="content[footer][bottom_link_color]" value="{{ $footer['bottom_link_color'] ?? '#9fb0c0' }}" /></div>
          <div><label>WhatsApp Buton Renk</label><input type="color" name="content[footer][wa_bg]" value="{{ $footer['wa_bg'] ?? '#22c55e' }}" /></div>
          <div><label>Hızlı Bağlantılar Başlık</label><input name="content[footer][quick_title]" value="{{ $footer['quick_title'] ?? 'Hızlı Bağlantılar' }}" /></div>
          <div><label>Yasal Başlık</label><input name="content[footer][legal_title]" value="{{ $footer['legal_title'] ?? 'Yasal' }}" /></div>
          <div><label>İletişim Başlık</label><input name="content[footer][contact_title]" value="{{ $footer['contact_title'] ?? 'İletişim' }}" /></div>
          <div><label>Bize Ulaşın Başlık</label><input name="content[footer][cta_title]" value="{{ $footer['cta_title'] ?? 'Bize Ulaşın' }}" /></div>
          <div><label>E-posta</label><input name="content[footer][email]" value="{{ $footer['email'] ?? '' }}" /></div>
          <div><label>Telefon</label><input name="content[footer][phone]" value="{{ $footer['phone'] ?? '' }}" /></div>
          <div style="grid-column:1/-1;"><label>Adres</label><textarea name="content[footer][address]">{{ $footer['address'] ?? '' }}</textarea></div>
          <div><label>CTA Buton Metni</label><input name="content[footer][cta_label]" value="{{ $footer['cta_label'] ?? 'Teklif Al' }}" /></div>
          <div><label>CTA Buton URL</label><input name="content[footer][cta_url]" value="{{ $footer['cta_url'] ?? '#' }}" /></div>
          <div><label>Copyright</label><input name="content[footer][copyright]" value="{{ $footer['copyright'] ?? '© 2026 Duyona. Tüm hakları saklıdır.' }}" /></div>
          <div><label>Alt Link Metni</label><input name="content[footer][bottom_link_label]" value="{{ $footer['bottom_link_label'] ?? 'Gizlilik Sözleşmesi' }}" /></div>
          <div><label>Alt Link URL</label><input name="content[footer][bottom_link_url]" value="{{ $footer['bottom_link_url'] ?? '#' }}" /></div>
          <div><label>WhatsApp URL</label><input name="content[footer][wa_url]" value="{{ $footer['wa_url'] ?? '' }}" /></div>
          <div><label>Instagram URL</label><input name="content[footer][social][instagram]" value="{{ $footer['social']['instagram'] ?? '' }}" /></div>
          <div><label>X / Twitter URL</label><input name="content[footer][social][twitter]" value="{{ $footer['social']['twitter'] ?? '' }}" /></div>
          <div><label>Facebook URL</label><input name="content[footer][social][facebook]" value="{{ $footer['social']['facebook'] ?? '' }}" /></div>
          <div><label>LinkedIn URL</label><input name="content[footer][social][linkedin]" value="{{ $footer['social']['linkedin'] ?? '' }}" /></div>
          <div><label>YouTube URL</label><input name="content[footer][social][youtube]" value="{{ $footer['social']['youtube'] ?? '' }}" /></div>
          <div><label>TikTok URL</label><input name="content[footer][social][tiktok]" value="{{ $footer['social']['tiktok'] ?? '' }}" /></div>
        </div>
        <h4>Hızlı Bağlantılar</h4>
        <div id="footer-quick-links">
          @foreach (($footer['quick_links'] ?? []) as $i => $link)
            <div class="item">
              <div class="grid-2">
                <div><label>Label</label><input name="content[footer][quick_links][{{ $i }}][label]" value="{{ $link['label'] ?? '' }}" /></div>
                <div><label>URL</label><input name="content[footer][quick_links][{{ $i }}][url]" value="{{ $link['url'] ?? '#' }}" /></div>
              </div>
              <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
            </div>
          @endforeach
        </div>
        <button type="button" onclick="addItem('footer-quick-links','footer-quick-link-template')">Hızlı Bağlantı Ekle</button>

        <h4 style="margin-top:16px;">Yasal Linkler</h4>
        <div id="footer-legal-links">
          @foreach (($footer['legal_links'] ?? []) as $i => $link)
            <div class="item">
              <div class="grid-2">
                <div><label>Label</label><input name="content[footer][legal_links][{{ $i }}][label]" value="{{ $link['label'] ?? '' }}" /></div>
                <div><label>URL</label><input name="content[footer][legal_links][{{ $i }}][url]" value="{{ $link['url'] ?? '#' }}" /></div>
              </div>
              <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
            </div>
          @endforeach
        </div>
        <button type="button" onclick="addItem('footer-legal-links','footer-legal-link-template')">Yasal Link Ekle</button>
      </div>

      <button type="submit">Kaydet</button>
    </form>
  </div>

  <template id="menu-template">
    <div class="item">
      <div class="grid-2">
        <div><label>Başlık</label><input name="content[header][menu][__index__][label]" /></div>
        <div><label>Başlık Renk</label><input type="color" name="content[header][menu][__index__][label_color]" value="#2b1a14" /></div>
        <div><label>URL</label><input name="content[header][menu][__index__][url]" /></div>
      </div>
      <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
    </div>
  </template>

  <template id="features-template">
    <div class="item">
      <div class="grid-2">
        <div><label>Başlık</label><input name="content[features][__index__][title]" /></div>
        <div><label>Başlık Renk</label><input type="color" name="content[features][__index__][title_color]" value="#2b1a14" /></div>
        <div><label>Açıklama</label><input name="content[features][__index__][text]" /></div>
        <div><label>Açıklama Renk</label><input type="color" name="content[features][__index__][text_color]" value="#7a5a50" /></div>
        <div><label>Kart Üst Başlık (Author)</label><input name="content[features][__index__][author]" /></div>
        <div><label>Alt Başlık (Role)</label><input name="content[features][__index__][role]" /></div>
        <div><label>Alt Açıklama Başlığı</label><input name="content[features][__index__][sub_text]" /></div>
        <div><label>Beğeni Sayısı (örn: 1.8k)</label><input name="content[features][__index__][likes]" /></div>
        <div><label>Yorum Sayısı (örn: 203)</label><input name="content[features][__index__][comments]" /></div>
        <div><label>Görsel URL</label><input name="content[features][__index__][image]" /></div>
        <div><label>Görsel Yükle</label><input type="file" name="uploads[features][__index__][image]" /></div>
        <div><label>Üst İkon URL</label><input name="content[features][__index__][top_icon]" /></div>
        <div><label>Üst İkon Yükle</label><input type="file" name="uploads[features][__index__][top_icon]" /></div>
      </div>
      <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
    </div>
  </template>

  <template id="about-stats-template">
    <div class="item">
      <div class="grid-2">
        <div><label>Label</label><input name="content[about][stats][__index__][label]" /></div>
        <div><label>Label Renk</label><input type="color" name="content[about][stats][__index__][label_color]" value="#7a5a50" /></div>
        <div><label>Değer</label><input name="content[about][stats][__index__][value]" /></div>
        <div><label>Değer Renk</label><input type="color" name="content[about][stats][__index__][value_color]" value="#2b1a14" /></div>
      </div>
      <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
    </div>
  </template>

  <template id="services-template">
    <div class="item">
      <div class="grid-2">
        <div><label>Başlık</label><input name="content[services][__index__][title]" /></div>
        <div><label>Başlık Renk</label><input type="color" name="content[services][__index__][title_color]" value="#2b1a14" /></div>
        <div><label>Görsel URL</label><input name="content[services][__index__][image]" /></div>
        <div style="grid-column:1/-1;"><label>Açıklama</label><textarea name="content[services][__index__][text]"></textarea></div>
        <div><label>Açıklama Renk</label><input type="color" name="content[services][__index__][text_color]" value="#7a5a50" /></div>
      </div>
      <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
    </div>
  </template>

  <template id="cta-bullets-template">
    <div class="item">
      <label>Metin</label>
      <input name="content[cta][bullets][__index__]" />
      <label>Bullet Renk</label><input type="color" name="content[cta][bullets_color][__index__]" value="#7a5a50" />
      <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
    </div>
  </template>

  <template id="team-template">
    <div class="item">
      <div class="grid-2">
        <div><label>İsim</label><input name="content[team][__index__][name]" /></div>
        <div><label>İsim Renk</label><input type="color" name="content[team][__index__][name_color]" value="#2b1a14" /></div>
        <div><label>Görsel URL</label><input name="content[team][__index__][image]" /></div>
      </div>
      <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
    </div>
  </template>

  <template id="pricing-template">
    <div class="item">
      <div class="grid-3">
        <div><label>İsim</label><input name="content[pricing][__index__][name]" /></div>
        <div><label>İsim Renk</label><input type="color" name="content[pricing][__index__][name_color]" value="#2b1a14" /></div>
        <div><label>Fiyat</label><input name="content[pricing][__index__][price]" /></div>
        <div><label>Fiyat Renk</label><input type="color" name="content[pricing][__index__][price_color]" value="#2b1a14" /></div>
        <div><label>Öne Çıkan (true/false)</label><input name="content[pricing][__index__][featured]" value="false" /></div>
        <div style="grid-column:1/-1;"><label>Açıklama</label><textarea name="content[pricing][__index__][text]"></textarea></div>
        <div><label>Açıklama Renk</label><input type="color" name="content[pricing][__index__][text_color]" value="#7a5a50" /></div>
      </div>
      <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
    </div>
  </template>

  <template id="faq-template">
    <div class="item">
      <div class="grid-2">
        <div><label>Soru</label><input name="content[faq][items][__index__][question]" /></div>
        <div><label>Soru Renk</label><input type="color" name="content[faq][items][__index__][question_color]" value="#2b1a14" /></div>
        <div><label>Cevap</label><textarea name="content[faq][items][__index__][answer]"></textarea></div>
        <div><label>Cevap Renk</label><input type="color" name="content[faq][items][__index__][answer_color]" value="#7a5a50" /></div>
      </div>
      <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
    </div>
  </template>

  <template id="blog-template">
    <div class="item">
      <div class="grid-2">
        <div><label>Başlık</label><input name="content[blog][__index__][title]" /></div>
        <div><label>Başlık Renk</label><input type="color" name="content[blog][__index__][title_color]" value="#2b1a14" /></div>
        <div><label>Metin</label><textarea name="content[blog][__index__][text]"></textarea></div>
        <div><label>Metin Renk</label><input type="color" name="content[blog][__index__][text_color]" value="#7a5a50" /></div>
      </div>
      <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
    </div>
  </template>


  <template id="updates-template">
    <div class="item">
      <div class="grid-2">
        <div><label>Başlık</label><input name="content[updates][__index__][title]" /></div>
        <div><label>Rozet</label><input name="content[updates][__index__][badge]" /></div>
        <div><label>Tarih</label><input type="date" name="content[updates][__index__][created_at]" /></div>
        <div><label>Link Metni</label><input name="content[updates][__index__][cta_label]" /></div>
        <div style="grid-column:1/-1;"><label>Açıklama</label><textarea name="content[updates][__index__][text]"></textarea></div>
      </div>
      <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
    </div>
  </template>

  <template id="footer-quick-link-template">
    <div class="item">
      <div class="grid-2">
        <div><label>Label</label><input name="content[footer][quick_links][__index__][label]" /></div>
        <div><label>URL</label><input name="content[footer][quick_links][__index__][url]" value="#" /></div>
      </div>
      <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
    </div>
  </template>

  <template id="footer-legal-link-template">
    <div class="item">
      <div class="grid-2">
        <div><label>Label</label><input name="content[footer][legal_links][__index__][label]" /></div>
        <div><label>URL</label><input name="content[footer][legal_links][__index__][url]" value="#" /></div>
      </div>
      <button type="button" class="btn-ghost" onclick="this.parentElement.remove()">Sil</button>
    </div>
  </template>

  <script>
    function addItem(containerId, templateId) {
      const container = document.getElementById(containerId);
      const tpl = document.getElementById(templateId).innerHTML;
      const index = container.querySelectorAll('.item').length;
      container.insertAdjacentHTML('beforeend', tpl.replace(/__index__/g, index));
    }

    const focus = new URLSearchParams(window.location.search).get('focus');
    if (focus === 'updates') {
      window.addEventListener('load', () => {
        document.getElementById('updates-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  </script>
</body>
</html>
