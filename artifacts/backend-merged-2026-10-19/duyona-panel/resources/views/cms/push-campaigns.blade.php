@extends('cms.push-layout')
@section('content')
<main><header><div><span class="brand">DUYONA</span><h1>Toplu bildirim</h1><span class="muted">Yeni haberleri kullanıcılarına duyur.</span></div><form method="POST" action="{{ route('push-panel.logout') }}">@csrf<button class="secondary">Çıkış yap</button></form></header>
<section class="card" style="margin-bottom:24px">
<h2>Android · Firebase Cloud Messaging</h2>
<p class="muted">{{ $firebaseProject }} · {{ $firebaseConfigured ? 'Anahtar kayıtlı' : 'Anahtar bekleniyor' }}</p>
@if(session('firebase_status'))<p role="status">{{ session('firebase_status') }}</p>@endif
@error('firebase_key')<p role="alert" class="error">{{ $message }}</p>@enderror
<form method="POST" action="{{ route('push-panel.firebase') }}" enctype="multipart/form-data">
@csrf
<label for="firebaseKey">Firebase hizmet hesabı anahtarı (JSON)</label>
<input id="firebaseKey" name="firebase_key" type="file" accept=".json,application/json" required>
<div class="actions"><button type="submit">{{ $firebaseConfigured ? 'Anahtarı değiştir' : 'Doğrula ve kaydet' }}</button></div>
</form>
</section>
<div class="grid"><section class="card"><h2>Bildirim içeriği</h2><p class="muted">{{ $deviceCount }} kayıtlı cihaz · Kendi hesabında {{ $testCount }} cihaz</p>
<form id="compose"><label for="title">Başlık</label><input id="title" required maxlength="100" value="Duyona’nın yeni sürümü yayında! 🎉"><label for="body">Mesaj</label><textarea id="body" required maxlength="500" rows="5">Yeni özellikler ve iyileştirmeler seni bekliyor. Uygulamanı mağazadan güncelleyebilirsin!</textarea>
<label class="check"><input type="checkbox" id="consent"> Bu bildirimi tanıtım izni veren kayıtlı cihazlara göndermek istiyorum.</label>
<div class="actions"><button type="button" class="secondary" id="test">Kendime test gönder</button><button type="submit" id="send">Herkese gönder</button></div></form><p class="muted"><small>Test için bu yönetici hesabıyla mobil uygulamaya giriş yapıp bildirim izni vermelisin. Toplu duyuru, uygulaması açık olan cihazları da kapsar.</small></p></section>
<section class="card"><h2>Önizleme</h2><div class="preview"><small>DUYONA · şimdi</small><br><strong id="previewTitle"></strong><div id="previewBody"></div></div><p class="muted"><small>Görünüm telefona göre değişebilir. Bildirim izni olmayan cihazlara ulaşılamaz. Sayılar kişi değil cihaz sayısıdır.</small></p></section></div>
<p id="notice" role="status" aria-live="polite"></p>
<section id="report" class="card" hidden><header><h2 id="reportTitle"></h2><small id="campaignId"></small></header><p id="reportBody"></p><progress id="progress" value="0" max="1"></progress><dl id="counts"></dl><p id="errors" class="error"></p><div class="actions"><button id="resume">Kalanlara devam et</button><button id="pause" class="secondary" hidden>Duraklat</button><button id="receipts" class="secondary">Teslim raporunu kontrol et</button></div><p class="muted"><small>Gönderim bitene kadar sayfayı açık tut. Kapatırsan buradan devam edebilirsin. Teslim raporunu yaklaşık 15 dakika sonra kontrol et; her kontrol en fazla 1.000 cihazı sorgular. Apple/Google kabulü telefonda görüldüğü anlamına gelmez. Sonucu belirsiz cihazlara tekrar gönderilmez.</small></p></section>
<section class="card" style="margin-top:24px"><h2>Zamanlı bildirim yönetimi</h2><p class="muted">Tercih, sessiz saat, tekrar ve haftalık sınırlar bu gönderimlerde sunucuda uygulanır.</p>
<form id="managedCompose">
<label for="managedTitle">Başlık</label><input id="managedTitle" required maxlength="100">
<label for="managedBody">Açıklama</label><textarea id="managedBody" required maxlength="500" rows="4"></textarea>
<div class="grid">
<div><label for="managedCategory">Kategori</label><select id="managedCategory"><option value="marketing">Yenilik / tanıtım</option><option value="psychology">Psikoloji içeriği</option><option value="room">Grup sohbeti</option><option value="web_info">Hukuk onaylı web bilgilendirmesi</option></select></div>
<div><label for="managedAudience">Hedef</label><select id="managedAudience"><option value="test">Yalnız kendi cihazlarım</option><option value="all">Uygun tüm kullanıcılar</option></select></div>
<div><label for="managedTargetType">Yönlendirme</label><select id="managedTargetType"><option value="screen">Uygulama ekranı</option><option value="web">duyona.com bağlantısı</option><option value="none">Yönlendirme yok</option></select></div>
<div><label for="managedTarget">Ekran veya bağlantı</label><input id="managedTarget" value="/home" placeholder="/rooms veya https://duyona.com/..."></div>
<div><label for="managedAt">Gönderim zamanı</label><input id="managedAt" type="datetime-local"></div>
</div>
<label class="check"><input type="checkbox" id="managedLegal"> Web bilgilendirmesi için hukuk onayı alındı.</label>
<div class="actions"><button type="button" class="secondary" id="saveDraft">Taslak kaydet</button><button type="submit">Zamanla / kuyruğa al</button></div>
</form><p id="managedNotice" role="status"></p>
<h3>Son kampanyalar</h3><div style="overflow:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Başlık</th><th>Kategori</th><th>Durum</th><th>Zaman</th><th>Gönderilen</th><th>Açılan</th><th>Başarısız</th><th></th></tr></thead><tbody>
@forelse($campaigns as $campaign)<tr><td>{{ $campaign->title }}</td><td>{{ $campaign->category }}</td><td>{{ $campaign->status }}</td><td>{{ optional($campaign->scheduled_at)->format('d.m.Y H:i') ?: '-' }}</td><td>{{ $campaign->sent_count }}</td><td>{{ $campaign->opened_count }}</td><td>{{ $campaign->failed_count }}</td><td>@if(in_array($campaign->status,['draft','scheduled']))<button class="secondary cancelManaged" data-id="{{ $campaign->id }}" type="button">İptal</button>@endif</td></tr>@empty<tr><td colspan="8" class="muted">Henüz kampanya yok.</td></tr>@endforelse
</tbody></table></div></section>
<section class="card" style="margin-top:24px"><h2>Psikoloji içerik havuzu</h2><p class="muted">Aktif içerik aynı kullanıcıya tekrar gönderilmez; havuzdaki aynı içerik en erken 7 gün sonra yeniden seçilir.</p>
<form id="contentCompose"><label for="contentTitle">Başlık</label><input id="contentTitle" maxlength="100" required value="Bugünün psikoloji notu"><label for="contentBody">İçerik</label><textarea id="contentBody" maxlength="500" required rows="3"></textarea><label for="contentScreen">Açılacak ekran</label><select id="contentScreen"><option value="/discover/updates">Keşfet / içerikler</option><option value="/home">Ana sayfa</option><option value="/rooms">Grup sohbetleri</option><option value="/notifications">Bildirim merkezi</option></select><div class="actions"><button type="submit">Havuza ekle</button></div></form><p id="contentNotice"></p>
<div style="overflow:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Başlık</th><th>İçerik</th><th>Son gönderim</th><th></th></tr></thead><tbody>@foreach($contents as $content)<tr><td>{{ $content->title }}</td><td>{{ $content->body }}</td><td>{{ optional($content->last_sent_at)->format('d.m.Y H:i') ?: '-' }}</td><td><button type="button" class="secondary deleteContent" data-id="{{ $content->id }}">Sil</button></td></tr>@endforeach</tbody></table></div></section>
</main>
<script>
(() => {
const $ = id => document.getElementById(id), base = @json(route('push-panel.create')), key = 'duyona-push-' + @json(auth()->id());
let current = null, busy = false, paused = false;
const labels = {pending:'Bekleyen',accepted:'Expo kabul etti · rapor bekleniyor',provider:'Apple/Google kabul etti',failed:'Başarısız',uncertain:'Sonuç belirsiz'};
function note(text) { $('notice').textContent = text; }
function remember(id) { try { localStorage.setItem(key,id); } catch (_) {} }
function render(s) { current=s; $('report').hidden=false; $('reportTitle').textContent=(s.test?'Test: ':'Toplu: ')+s.title; $('campaignId').textContent=s.created_at; $('reportBody').textContent=s.body; $('progress').max=s.total; $('progress').value=s.total-s.counts.pending; $('counts').replaceChildren(); for(const [k,label] of Object.entries(labels)){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=s.counts[k];$('counts').append(dt,dd);} $('errors').textContent=Object.entries(s.errors).map(([k,v])=>k+': '+v).join('\n'); controls(); }
function controls(){for(const id of ['test','send','title','body','consent','receipts']) $(id).disabled=busy; $('resume').disabled=busy||!current?.counts.pending; $('pause').hidden=!busy;}
async function api(path='', data=null, method='POST'){const res=await fetch(base+path,{method,credentials:'same-origin',headers:{'Accept':'application/json','Content-Type':'application/json','X-CSRF-TOKEN':document.querySelector('meta[name=csrf-token]').content},...(data!==null?{body:JSON.stringify(data)}:{})});const result=await res.json().catch(()=>({}));if(!res.ok)throw new Error(res.status===419?'Oturum süresi doldu. Sayfayı yenileyip tekrar giriş yap.':res.status===403?'Bu işlem için yönetici girişi gerekli.':result.message||'İşlem tamamlanamadı. Daha sonra tekrar dene.');return result;}
async function run(){paused=false;while(current.counts.pending&&!paused){render(await api('/'+current.id+'/batch',{}));if(current.counts.pending&&!paused)await new Promise(r=>setTimeout(r,1200));}note(paused?'Gönderim duraklatıldı. Kalan cihazlara devam edebilirsin.':'Gönderim tamamlandı. Sonuçları aşağıdan inceleyebilirsin.');}
async function guard(work){if(busy)return;busy=true;controls();try{await work();}catch(e){note(e.message+' Gönderim varsa aynı kayıttan devam et; yeni bir toplu gönderim başlatma.');}finally{busy=false;controls();}}
async function start(test){if(!$('compose').reportValidity())return; if(current?.counts.pending){note('Önce mevcut gönderimin kalan cihazlarını tamamla.');return;}if(!test&&!$('consent').checked){note('Herkese göndermek için onay kutusunu işaretle.');return;}const title=$('title').value.trim(),body=$('body').value.trim();if(!title||!body){note('Başlık ve mesaj boş olamaz.');return;}if(!test&&!confirm(title+'\n\n'+body+'\n\nTanıtım izni veren cihazlara gönderilsin mi?'))return;
await guard(async()=>{const id=crypto.randomUUID();remember(id);render(await api('',{id,title,body,audience:test?'test':'all',confirm_all:!test}));note('Gönderiliyor…');await run();});}
$('compose').addEventListener('submit',e=>{e.preventDefault();start(false);});$('test').onclick=()=>start(true);$('resume').onclick=()=>guard(async()=>{render(await api('/'+current.id,null,'GET'));await run();});$('pause').onclick=()=>{paused=true;note('Mevcut paket tamamlanınca duraklatılacak.');};$('receipts').onclick=()=>guard(async()=>{render(await api('/'+current.id+'/receipts',{}));note('Rapor güncellendi. Hazır olmayan sonuçlar için daha sonra tekrar kontrol et.');});
function preview(){$('previewTitle').textContent=$('title').value;$('previewBody').textContent=$('body').value;} $('title').oninput=preview;$('body').oninput=preview;preview();controls();
let saved;try{saved=localStorage.getItem(key);}catch(_){}if(saved&&/^[0-9a-f-]{36}$/i.test(saved))guard(async()=>{render(await api('/'+saved,null,'GET'));note('Son gönderim yüklendi. Devam etmek için düğmeye bas.');});
})();
</script>
<script>
(() => {
const $=id=>document.getElementById(id),url=@json(route('push-panel.schedule')),token=document.querySelector('meta[name=csrf-token]').content;
async function save(action){const data={title:$('managedTitle').value.trim(),body:$('managedBody').value.trim(),category:$('managedCategory').value,audience:$('managedAudience').value,target_type:$('managedTargetType').value,target_value:$('managedTarget').value.trim()||null,scheduled_at:$('managedAt').value||null,legal_approval:$('managedLegal').checked,action};const response=await fetch(url,{method:'POST',credentials:'same-origin',headers:{'Accept':'application/json','Content-Type':'application/json','X-CSRF-TOKEN':token},body:JSON.stringify(data)});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.message||Object.values(result.errors||{}).flat().join(' ')||'Kaydedilemedi.');$('managedNotice').textContent=action==='draft'?'Taslak kaydedildi.':'Kampanya kuyruğa alındı.';setTimeout(()=>location.reload(),700);}
$('managedCompose').addEventListener('submit',e=>{e.preventDefault();save('schedule').catch(e=>$('managedNotice').textContent=e.message);});$('saveDraft').onclick=()=>save('draft').catch(e=>$('managedNotice').textContent=e.message);document.querySelectorAll('.cancelManaged').forEach(button=>button.onclick=async()=>{if(!confirm('Bu kampanya iptal edilsin mi?'))return;const response=await fetch(url+'/'+button.dataset.id,{method:'DELETE',credentials:'same-origin',headers:{'Accept':'application/json','X-CSRF-TOKEN':token}});if(response.ok)location.reload();});
})();
</script>
<script>
(() => {const $=id=>document.getElementById(id),url=@json(route('push-panel.content.create')),token=document.querySelector('meta[name=csrf-token]').content;$('contentCompose').addEventListener('submit',async e=>{e.preventDefault();const response=await fetch(url,{method:'POST',credentials:'same-origin',headers:{'Accept':'application/json','Content-Type':'application/json','X-CSRF-TOKEN':token},body:JSON.stringify({title:$('contentTitle').value.trim(),body:$('contentBody').value.trim(),screen_path:$('contentScreen').value})});const result=await response.json().catch(()=>({}));if(!response.ok){$('contentNotice').textContent=result.message||'İçerik eklenemedi.';return;}location.reload();});document.querySelectorAll('.deleteContent').forEach(button=>button.onclick=async()=>{if(!confirm('Bu içerik havuzdan silinsin mi?'))return;const response=await fetch(url+'/'+button.dataset.id,{method:'DELETE',credentials:'same-origin',headers:{'Accept':'application/json','X-CSRF-TOKEN':token}});if(response.ok)location.reload();});})();
</script>
@endsection
