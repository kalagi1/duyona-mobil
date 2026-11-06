<?php

namespace App\Http\Controllers;

use App\Models\SiteContent;
use Illuminate\Http\Request;

class SiteController extends Controller
{
        private function getContents()
    {
        $contents = SiteContent::all()->keyBy('key');
        $get = fn ($key, $fallback = []) => $contents[$key]->data ?? $fallback;

        return [
            'topbar' => $get('topbar'),
            'header' => $get('header'),
            'hero' => $get('hero'),
            'features' => $get('features', []),
            'about' => $get('about'),
            'services' => $get('services', []),
            'cta' => $get('cta'),
            'team' => $get('team', []),
            'testimonial' => $get('testimonial'),
            'pricing' => $get('pricing', []),
            'faq' => $get('faq', [
                'title' => 'Sıkça Sorulan Sorular',
                'subtitle' => 'Duyona hakkında merak edilenler.',
                'items' => [
                    ['question' => 'Eşleşmeler nasıl çalışıyor?', 'answer' => 'Algoritmamız ilgi alanları ve uygunluk sinyallerini kullanarak en iyi eşleşmeleri oluşturur.'],
                    ['question' => 'Görüşmeler güvenli mi?', 'answer' => 'Evet. Tüm görüşmeler uçtan uca güvenlik prensiplerine uygun şekilde yönetilir.'],
                    ['question' => 'Psikolog profilleri doğrulanıyor mu?', 'answer' => 'Klinik kimlik doğrulama ve sertifika onayı süreçlerinden geçer.'],
                ],
            ]),
            'blog' => $get('blog', []),
            'footer' => $get('footer', [
                'about' => 'Geleceğin dijital destek sistemlerini güvenli ve estetik şekilde inşa ediyoruz.',
                'quick_title' => 'Hızlı Bağlantılar',
                'quick_links' => [
                    ['label' => 'Çözümler', 'url' => '#services'],
                    ['label' => 'Çalışma Modeli', 'url' => '#about'],
                    ['label' => 'Referanslar', 'url' => '#testimonial'],
                    ['label' => 'Ajans İş Birliği', 'url' => '#'],
                ],
                'legal_title' => 'Yasal',
                'legal_links' => [
                    ['label' => 'Gizlilik Sözleşmesi', 'url' => '#'],
                    ['label' => 'KVKK Aydınlatma Metni', 'url' => '#'],
                ],
                'contact_title' => 'İletişim',
                'email' => 'info@duyona.com',
                'phone' => '+90 312 000 00 00',
                'address' => 'Türkiye',
                'cta_title' => 'Bize Ulaşın',
                'cta_label' => 'Teklif Al',
                'cta_url' => '#',
                'copyright' => '© 2026 Duyona. Tüm hakları saklıdır.',
                'bottom_link_label' => 'Gizlilik Sözleşmesi',
                'bottom_link_url' => '#',
                'wa_url' => '',
                'social' => [
                    'instagram' => '',
                    'twitter' => '',
                    'facebook' => '',
                    'linkedin' => '',
                    'youtube' => '',
                    'tiktok' => '',
                ],
            ]),
            'theme' => $get('theme', [
                'text' => '#2b1a14',
                'muted' => '#7a5a50',
                'heading' => '#2b1a14',
            ]),
        ];
    }

    public function show(Request $request)
    {
        return view('site.index', $this->getContents());
    }

    public function about()
    {
        return view('site.about', $this->getContents());
    }

    public function services()
    {
        return view('site.services', $this->getContents());
    }

    public function team()
    {
        return view('site.team', $this->getContents());
    }
}
