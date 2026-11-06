<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SiteSetting;
use Illuminate\Http\Request;

class AdminSettingsController extends Controller
{
    private const ALLOWED_KEYS = [
        'primaryRenk', 'logoUrl',
        'hosgeldinMail', 'randevuOnayMail', 'iptalMail', 'sifreSifirlamaMail', 'haftalikOzetMail', 'mailGonderenAd', 'mailGonderenAdres',
        'kvkkAktif', 'cerezBanner', 'veriSilmeSuresi', 'aydinlatmaMetni', 'acikRiza', 'veriSorumlusu', 'logTutma', 'logSuresi',
        'appAdi', 'appSlogan', 'iletisimEmail', 'iletisimTel', 'webSite', 'adres',
        'platformUnvan', 'platformYetkiliAdSoyad', 'platformVergiDairesi', 'platformVergiNo',
        'pushBildirim', 'emailBildirim', 'smsBildirim', 'yeniKayitBildirim', 'randevuBildirim', 'krizBildirim', 'odemeBildirim', 'raporBildirim', 'haftalikOzet',
        'minSifreUzunluk', 'sifreBuyukHarf', 'sifreOzelKarakter', 'oturumSuresi', 'maxGirisDenemesi', 'ikiFactorAuth', 'ipKisitlama', 'otomatikCikis',
        'randevuSuresi', 'minIptalSuresi', 'maxGunlukRandevu', 'calismaBaslangic', 'calismaBitis', 'haftasonuAktif', 'otomatikOnay', 'hatirlatmaSuresi', 'araVereSuresi', 'randevuTurleri',
        'paraBirimi', 'minRandevuUcret', 'platformKomisyon', 'komisyonIlkAy', 'komisyonIkinciAy', 'bagisKomisyon', 'pazaryeriStopaj', 'iadeSuresi', 'otomatikOdeme', 'odemeCycleGun', 'aylikOdemeAktif', 'aylikOdemeGunu', 'aylikOdemeMinTutar',
        'maxGrupUye', 'minGrupUye', 'grupOnay', 'otomatikKapat', 'kapanmaSuresi', 'grupMesajLimit', 'medyaYukleme', 'maxDosyaBoyut',
        'minYas', 'emailDogrulama', 'telDogrulama', 'profilFotoZorunlu', 'anonimKullanim', 'hesapSilme', 'hesapDondurma', 'maxBloklama',
        'otomatikFiltre', 'kufurFiltre', 'spamKoruma', 'linkEngel', 'sikayetEsik', 'otomatikBan', 'banSuresi', 'yasakliKelimeler',
        'instagram', 'twitter', 'youtube', 'linkedin',
        'bakimModu',
    ];

    public function index(Request $request)
    {
        $this->ensureAdmin($request);

        $settings = SiteSetting::all()
            ->pluck('value', 'key')
            ->toArray();

        return response()->json($settings);
    }

    public function update(Request $request)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'settings' => 'required|array',
        ]);

        foreach ($data['settings'] as $key => $value) {
            if (!in_array($key, self::ALLOWED_KEYS, true)) {
                continue;
            }
            SiteSetting::updateOrCreate(
                ['key' => $key],
                ['value' => $value]
            );
        }

        $settings = SiteSetting::all()
            ->pluck('value', 'key')
            ->toArray();

        return response()->json($settings);
    }

    private function ensureAdmin(Request $request): void
    {
        if ($request->user()?->role !== 'admin') {
            abort(403, 'Yetkiniz yok.');
        }
    }
}
