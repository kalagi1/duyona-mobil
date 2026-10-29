<?php

namespace App\Support;

/**
 * Sezer hoca'nın "Psikolog İlgi ve Uzmanlık Alanları Listesi" (kategorili).
 * Sistemde zaten olan alanlarla çakışanlar YENİDEN eklenmez; yalnızca kategorisi atanır
 * (böylece psikologların mevcut seçimleri ve alan adları bozulmaz).
 */
class ServiceAreaCatalog
{
    public const KATEGORILER = [
        'Duygu durum ve kaygı' => [
            'Depresyon',
            'Kaygı (anksiyete) bozuklukları',
            'Panik bozukluk',
            'Sosyal kaygı',
            'Yaygın kaygı bozukluğu',
            'Fobiler',
            'Obsesif kompulsif bozukluk (OKB)',
            'Sağlık kaygısı',
            'Bipolar bozukluk',
            'Duygu düzenleme güçlükleri',
            'Öfke kontrolü',
            'Stres yönetimi',
        ],
        'Travma ve kayıp' => [
            'Travma ve travma sonrası stres bozukluğu (TSSB)',
            'Afet ve deprem sonrası destek',
            'Yas ve kayıp',
            'Çocukluk çağı travmaları',
            'İhmal ve istismar sonrası destek',
            'Kriz müdahalesi',
        ],
        'İlişkiler ve aile' => [
            'Çift terapisi',
            'Evlilik öncesi danışmanlık',
            'Boşanma ve ayrılık süreci',
            'Aile içi iletişim sorunları',
            'Ebeveynlik danışmanlığı',
            'Bağlanma sorunları',
            'Aldatılma / sadakat sorunları',
            'Cinsel işlev sorunları',
            'Romantik ilişki sorunları',
        ],
        'Benlik ve kişisel gelişim' => [
            'Özgüven ve özsaygı',
            'Mükemmeliyetçilik',
            'Kimlik ve benlik sorunları',
            'Karar verme güçlükleri',
            'Yalnızlık',
            'Varoluşsal sorunlar',
            'Kişilik bozuklukları',
            'Sınır koyma güçlükleri',
        ],
        'Yeme, beden ve sağlık' => [
            'Yeme bozuklukları',
            'Beden algısı sorunları',
            'Uyku sorunları',
            'Psikosomatik yakınmalar',
            'Kronik hastalıklarla baş etme',
            'Ağrı psikolojisi',
            'Obezite ve kilo yönetimine psikolojik destek',
        ],
        'Bağımlılıklar' => [
            'Madde bağımlılığı',
            'Alkol bağımlılığı',
            'Teknoloji / internet bağımlılığı',
            'Kumar bağımlılığı',
            'Sigara bırakma desteği',
        ],
        'Çocuk ve ergen' => [
            'Dikkat eksikliği ve hiperaktivite bozukluğu (DEHB)',
            'Otizm spektrum bozukluğu',
            'Öğrenme güçlükleri',
            'Okul uyum sorunları',
            'Sınav kaygısı',
            'Davranış sorunları',
            'Akran zorbalığı',
            'Tuvalet eğitimi ve altını ıslatma',
            'Kardeş kıskançlığı',
            'Ergenlik dönemi sorunları',
            'Gelişimsel değerlendirme',
        ],
        'İş, kariyer ve eğitim' => [
            'Tükenmişlik (burnout)',
            'İş stresi',
            'Kariyer danışmanlığı',
            'Performans kaygısı',
            'İş yeri ilişkileri',
            'Akademik motivasyon',
        ],
        'Yaşam geçişleri' => [
            'Hamilelik ve doğum sonrası (perinatal) destek',
            'Doğum sonrası depresyon',
            'İnfertilite (kısırlık) süreci',
            'Göç ve kültürel uyum',
            'Emeklilik ve yaşlılık dönemi',
            'Taşınma ve yeni çevreye uyum',
        ],
        'Diğer' => [
            'Psikotik bozukluklar',
            'Dissosiyatif bozukluklar',
            'Kendine zarar verme davranışları',
            'Cinsel kimlik ve yönelim konularında destek (LGBTİ+ olumlayıcı)',
            'Psikolojik test ve değerlendirme',
        ],
    ];

    /** Listedeki ifade → sistemde zaten var olan alan adı (yeniden eklenmez) */
    public const ESLESMELER = [
        'Kaygı (anksiyete) bozuklukları' => 'Anksiyete',
        'Panik bozukluk' => 'Panik',
        'Sosyal kaygı' => 'Sosyal Fobi',
        'Fobiler' => 'Korku',
        'Obsesif kompulsif bozukluk (OKB)' => 'Obsesif Kompulsif',
        'Öfke kontrolü' => 'Öfke Yönetimi',
        'Travma ve travma sonrası stres bozukluğu (TSSB)' => 'Travma',
        'Romantik ilişki sorunları' => 'İlişki Sorunları',
        'Özgüven ve özsaygı' => 'Özgüven',
        'Uyku sorunları' => 'Uyku Bozuklukları',
    ];

    /** Listede birebir karşılığı olmayan mevcut alanlara elle kategori */
    public const MEVCUT_KATEGORI = [
        'Bağımlılık' => 'Bağımlılıklar',
        'Çocuk Psikolojisi' => 'Çocuk ve ergen',
        'Ergen Psikolojisi' => 'Çocuk ve ergen',
        'Panik Atak' => 'Duygu durum ve kaygı',
    ];

    public static function norm(string $s): string
    {
        return mb_strtolower(trim($s), 'UTF-8');
    }

    /**
     * @param  string[]  $mevcutBasliklar  Sistemde şu an kayıtlı alan adları
     * @return array{0: array<string,string>, 1: array<string,string>}  [güncellenecek(mevcutAd => kategori), eklenecek(yeniAd => kategori)]
     */
    public static function plan(array $mevcutBasliklar): array
    {
        $harita = [];
        foreach ($mevcutBasliklar as $b) {
            $harita[self::norm($b)] = $b;
        }

        $guncelle = [];
        $ekle = [];

        foreach (self::KATEGORILER as $kategori => $liste) {
            foreach ($liste as $baslik) {
                $hedef = self::ESLESMELER[$baslik] ?? $baslik;
                $n = self::norm($hedef);
                if (isset($harita[$n])) {
                    $guncelle[$harita[$n]] = $guncelle[$harita[$n]] ?? $kategori;
                } elseif (!isset($ekle[$baslik])) {
                    $ekle[$baslik] = $kategori;
                }
            }
        }

        foreach (self::MEVCUT_KATEGORI as $baslik => $kategori) {
            $n = self::norm($baslik);
            if (isset($harita[$n])) {
                $guncelle[$harita[$n]] = $guncelle[$harita[$n]] ?? $kategori;
            }
        }

        return [$guncelle, $ekle];
    }
}
