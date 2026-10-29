<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('site_contents', function (Blueprint $table) {
            $table->id();
            $table->string('key')->unique();
            $table->json('data');
            $table->timestamps();
        });

        $defaults = [
            'topbar' => [
                'phone' => '+90 312 000 00 00',
                'email' => 'info@duyona.com',
                'address' => 'Ankara, Türkiye',
                'hours' => 'Pzt-Cum: 09:00 - 19:00',
                'social_left' => [
                    ['label' => 'Facebook', 'url' => '#', 'icon' => 'fab fa-facebook-f'],
                    ['label' => 'Twitter', 'url' => '#', 'icon' => 'fab fa-twitter'],
                ],
                'social_right' => [
                    ['label' => 'LinkedIn', 'url' => '#', 'icon' => 'fab fa-linkedin-in'],
                    ['label' => 'YouTube', 'url' => '#', 'icon' => 'fab fa-youtube'],
                ],
            ],
            'header' => [
                'logo' => '/duyona-site/assets/images/resources/logo-1.png',
                'menu' => [
                    ['label' => 'Ana Sayfa', 'url' => '#hero'],
                    ['label' => 'Hakkımızda', 'url' => '#about'],
                    ['label' => 'Hizmetler', 'url' => '#services'],
                    ['label' => 'Uzmanlar', 'url' => '#team'],
                    ['label' => 'Planlar', 'url' => '#pricing'],
                ],
                'cta_label' => 'Giriş Yap',
                'cta_url' => '/admin',
            ],
            'hero' => [
                'title' => 'Klinik Terapi & Danışmanlık',
                'subtitle' => 'Duyona, güvenli eşleşme ve uzman destek akışlarını birleştirir. Kullanıcılar için sade, yöneticiler için tam kontrol.',
                'primary_label' => 'Randevu Al',
                'primary_url' => '/admin',
                'secondary_label' => 'Hizmetleri İncele',
                'secondary_url' => '#services',
                'background' => '/duyona-site/assets/images/backgrounds/slider-1-1.jpg',
                'image' => '/duyona-site/assets/images/resources/slider-1-1.jpg',
            ],
            'features' => [
                ['title' => 'Deneyimli Uzmanlar', 'text' => 'Psikolog profilleri ve sertifika doğrulama.'],
                ['title' => 'Akıllı Eşleşme', 'text' => 'Karşılıklı onaylı kamera/voice akışı.'],
                ['title' => 'Gizlilik & Güvenlik', 'text' => 'Moderasyon ve güvenli oturum yönetimi.'],
            ],
            'about' => [
                'title' => 'Kanıta Dayalı Psikolojik Destek',
                'text' => 'Duyona, bilimsel temelli yöntemleri güvenli dijital deneyimle birleştirir. Eşleşme, randevu ve içerik akışları tek panelde yönetilir.',
                'image' => '/duyona-site/assets/images/resources/about-1-1.jpg',
                'stats' => [
                    ['label' => 'Başarılı eşleşme', 'value' => '88%'],
                    ['label' => 'Aktif kullanıcı', 'value' => '1.2K'],
                ],
            ],
            'services' => [
                ['title' => 'Gölge Sohbet', 'text' => 'Random eşleşme, buz kırıcı sorular ve anlık bildirimler.', 'image' => '/duyona-site/assets/images/services/service-1-1.jpg'],
                ['title' => 'Psikolog Modülü', 'text' => 'Uzman profilleri, randevu yönetimi ve değerlendirme.', 'image' => '/duyona-site/assets/images/services/service-1-2.jpg'],
                ['title' => 'İçerik Yönetimi', 'text' => 'Soru havuzu, post ve kurs yönetimi.', 'image' => '/duyona-site/assets/images/services/service-1-3.jpg'],
            ],
            'cta' => [
                'title' => 'İletişim & Randevu',
                'text' => 'Uzmanlarla hızlıca iletişime geçin, uygun saatlerde görüşme planlayın.',
                'bullets' => ['Güvenli görüşme akışı', 'Karşılıklı kamera onayı', 'Akıllı buz kırıcı sorular'],
                'form_title' => 'İletişim Formu',
                'form_note' => 'Sizi arayalım.',
                'button' => 'Gönder',
            ],
            'team' => [
                ['name' => 'Dr. Selin Aksoy', 'image' => '/duyona-site/assets/images/team/team-1-1.jpg'],
                ['name' => 'Dr. Emre Karaca', 'image' => '/duyona-site/assets/images/team/team-1-2.jpg'],
                ['name' => 'Dr. Zeynep Kaya', 'image' => '/duyona-site/assets/images/team/team-1-3.jpg'],
                ['name' => 'Dr. Cem Uçar', 'image' => '/duyona-site/assets/images/team/team-1-4.jpg'],
            ],
            'testimonial' => [
                'image' => '/duyona-site/assets/images/testimonial/testimonial-1-1.jpg',
                'quote' => 'Duyona\'nın güvenli eşleşme sistemi sayesinde kendimi rahat hissettim.',
                'name' => 'Klinik Koordinatör',
            ],
            'pricing' => [
                ['name' => 'Başlangıç', 'price' => '₺27 / ay', 'text' => 'Temel yönetim paneli.', 'featured' => false],
                ['name' => 'Standart', 'price' => '₺44 / ay', 'text' => 'Eşleşme ve randevu modülleri.', 'featured' => true],
                ['name' => 'Premium', 'price' => '₺99 / ay', 'text' => 'Özel SLA ve danışmanlık.', 'featured' => false],
            ],
            'faq' => [
                'title' => 'Sıkça Sorulan Sorular',
                'subtitle' => 'Duyona hakkında merak edilenler.',
                'items' => [
                    [
                        'question' => 'Eşleşmeler nasıl çalışıyor?',
                        'answer' => 'Algoritmamız ilgi alanları ve uygunluk sinyallerini kullanarak en iyi eşleşmeleri oluşturur.',
                    ],
                    [
                        'question' => 'Görüşmeler güvenli mi?',
                        'answer' => 'Evet. Tüm görüşmeler uçtan uca güvenlik prensiplerine uygun şekilde yönetilir.',
                    ],
                    [
                        'question' => 'Psikolog profilleri doğrulanıyor mu?',
                        'answer' => 'Klinik kimlik doğrulama ve sertifika onayı süreçlerinden geçer.',
                    ],
                ],
            ],
            'blog' => [
                ['title' => 'Kaygıyla başa çıkma', 'text' => 'Günlük pratikler ve nefes teknikleri.'],
                ['title' => 'İlişki yönetimi', 'text' => 'Sağlıklı iletişim için öneriler.'],
                ['title' => 'Duygusal farkındalık', 'text' => 'Kendini tanıma ve gelişim.'],
            ],
            'footer' => [
                'about' => 'Güvenli eşleşme ve klinik destek platformu.',
                'columns' => [
                    ['title' => 'Kurumsal', 'links' => [['label' => 'Hakkımızda', 'url' => '#about'], ['label' => 'Gizlilik', 'url' => '#']]],
                    ['title' => 'Hizmetler', 'links' => [['label' => 'Eşleşme', 'url' => '#services'], ['label' => 'Uzmanlar', 'url' => '#team']]],
                    ['title' => 'İletişim', 'links' => [['label' => 'info@duyona.com', 'url' => 'mailto:info@duyona.com'], ['label' => '+90 312 000 00 00', 'url' => 'tel:+903120000000']]],
                ],
            ],
        ];

        foreach ($defaults as $key => $data) {
            DB::table('site_contents')->insert([
                'key' => $key,
                'data' => json_encode($data, JSON_UNESCAPED_UNICODE),
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('site_contents');
    }
};
