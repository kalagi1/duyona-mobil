<?php

namespace App\Services;

use App\Models\AgreementAcceptance;
use App\Models\SiteContent;
use App\Models\SiteSetting;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class AgreementService
{
    public const PSYCHOLOGIST_KEY = 'psychologist_service_provider';
    public const DISTANCE_SALES_KEY = 'distance_service_contract';
    public const PSYCHOLOGIST_VERSION = '2026-07-04';
    public const DISTANCE_SALES_VERSION = '2026-07-04';

    public function renderPsychologistAgreement(array $data): array
    {
        $platform = $this->platformData();
        // Kademeli komisyon (psikoloğun onay tarihinden itibaren) — oranlar platform ayarlarından gelir
        $commissionService = app(CommissionService::class);
        $commission = $commissionService->format($commissionService->baseRate());
        $commissionFirst = $commissionService->format($commissionService->firstMonthRate());
        $commissionSecond = $commissionService->format($commissionService->secondMonthRate());
        $donationCommission = $commissionService->format($commissionService->donationRate());
        $fallbackTitle = 'Psikolog Hizmet Sağlayıcı ve Platform Aracılık Sözleşmesi';
        $fallbackContent = implode("\n", [
            'PSİKOLOG HİZMET SAĞLAYICI VE PLATFORM ARACILIK SÖZLEŞMESİ',
            '',
            '1. TARAFLAR',
            'Platform Bilgileri',
            'Unvan: ' . $platform['title'],
            'Yetkili: ' . $platform['owner_name'],
            'Adres: ' . $platform['address'],
            'Telefon: ' . $platform['phone'],
            'E-Posta: ' . $platform['email'],
            'Vergi Dairesi / Vergi No: ' . trim($platform['tax_office'] . ' / ' . $platform['tax_number'], ' /'),
            '',
            'Psikolog / Hizmet Sağlayıcı',
            'Ad Soyad: ' . $this->value($data, 'name'),
            'T.C. Kimlik No: ' . $this->value($data, 'identity_number', 'Sistem kayıtları esas alınır'),
            'Adres: ' . $this->value($data, 'address', 'Sistem kayıtları esas alınır'),
            'Telefon: ' . $this->value($data, 'phone'),
            'E-Posta: ' . $this->value($data, 'email'),
            'IBAN: ' . $this->value($data, 'iban', 'Daha sonra profil ayarlarından güncellenebilir'),
            'Vergi Numarası: ' . $this->value($data, 'tax_number', 'İsteğe bağlı / sistem kayıtları esas alınır'),
            '',
            '2. SÖZLEŞMENİN KONUSU',
            'İşbu sözleşme, psikoloğun Duyona platformu üzerinden danışanlara hizmet sunmasına aracılık edilmesi ve tarafların hak ile yükümlülüklerinin belirlenmesi amacıyla düzenlenmiştir.',
            '',
            '3. HİZMETİN NİTELİĞİ',
            'Platform, yalnızca aracılık ve teknik altyapı hizmeti sunar. Psikolog, sunduğu hizmetin içeriğinden ve mesleki uygunluğundan bizzat sorumludur.',
            '',
            '4. MESLEKİ YETKİNLİK VE BELGELER',
            'Psikolog; diploma, lisans, sabıka kaydı ve istenebilecek diğer belgelerin doğru ve güncel olduğunu kabul eder. Onay sürecinde bu belgeler yönetim paneli üzerinden incelenir.',
            '',
            '5. ÜCRET, KOMİSYON VE ÖDEME',
            'Platform komisyonu, psikoloğun platformdaki onay tarihinden itibaren kademeli olarak uygulanır: ilk ay yüzde ' . $commissionFirst . ', ikinci ay yüzde ' . $commissionSecond . ', üçüncü aydan itibaren sürekli olarak yüzde ' . $commission . '.',
            'Oda (grup seansı) bağışlarında platform komisyonu sabit olarak yüzde ' . $donationCommission . ' uygulanır.',
            'Psikologa aktarılacak net tutar, tahsil edilen seans ücretinden platform komisyonu düşüldükten sonra hesaplanır. Platform, ödeme (çekim) sırasında ayrıca ek bir kesinti yapmaz.',
            'Gelir vergisi, KDV ve benzeri yasal yükümlülükler hizmet sağlayıcı psikoloğun kendi sorumluluğundadır.',
            'Psikolog, komisyon oranlarının platform ayarlarında yönetildiğini kabul eder.',
            '',
            '6. İADE VE İPTAL',
            'Danışan iade süreçleri, platformun güncel iptal ve iade kurallarına göre yürütülür. Psikolog, onaylanan iadelerde kendi payına düşen tutarın mahsup edilebileceğini kabul eder.',
            '',
            '7. GİZLİLİK VE KİŞİSEL VERİLER',
            'Taraflar; kullanıcı, danışan ve platform verilerini yalnızca hizmet amacıyla işleyeceğini, 6698 sayılı KVKK ile ilgili mevzuata uygun davranacağını kabul eder.',
            '',
            '8. YASAKLI DAVRANIŞLAR',
            'Psikolog; kullanıcıları platform dışına yönlendirmemeyi, yanıltıcı bilgi paylaşmamayı, etik ilkelere aykırı davranmamayı ve mevzuata aykırı hizmet sunmamayı kabul eder.',
            '',
            '9. SORUMLULUK',
            'Psikolog, sunduğu profesyonel hizmetten doğan mesleki sorumluluğun kendisine ait olduğunu kabul eder. Platform, aracılık hizmeti dışında terapi sonucuna dair taahhüt vermez.',
            '',
            '10. SÖZLEŞMENİN SONA ERMESİ',
            'Platform, kurallara aykırılık, belge eksikliği veya güvenlik gerekçesiyle hesabı askıya alabilir ya da sonlandırabilir.',
            '',
            '11. UYUŞMAZLIK',
            'Uyuşmazlıklarda Türkiye Cumhuriyeti hukuku uygulanır; yetkili merci, platform merkezinin bulunduğu yerdeki mahkeme ve icra daireleridir.',
            '',
            '12. YÜRÜRLÜK',
            'Bu sözleşme elektronik onay ile yürürlüğe girer. Kullanıcı bilgileri sistem kayıtlarından dinamik olarak doldurulur.',
        ]);

        $managed = $this->managedAgreementTemplate('psychologist', [
            'title' => $fallbackTitle,
            'version' => self::PSYCHOLOGIST_VERSION,
            'content' => $fallbackContent,
        ]);

        $content = $this->replacePlaceholders($managed['content'], [
            'platform_title' => $platform['title'],
            'platform_owner_name' => $platform['owner_name'],
            'platform_address' => $platform['address'],
            'platform_phone' => $platform['phone'],
            'platform_email' => $platform['email'],
            'platform_tax_office' => $platform['tax_office'],
            'platform_tax_number' => $platform['tax_number'],
            'platform_commission' => $commission,
            'commission_first_month' => $commissionFirst,
            'commission_second_month' => $commissionSecond,
            'donation_commission' => $donationCommission,
            'psychologist_name' => $this->value($data, 'name'),
            'psychologist_identity_number' => $this->value($data, 'identity_number', 'Sistem kayıtları esas alınır'),
            'psychologist_address' => $this->value($data, 'address', 'Sistem kayıtları esas alınır'),
            'psychologist_phone' => $this->value($data, 'phone'),
            'psychologist_email' => $this->value($data, 'email'),
            'psychologist_iban' => $this->value($data, 'iban', 'Daha sonra profil ayarlarından güncellenebilir'),
            'psychologist_tax_number' => $this->value($data, 'tax_number', 'İsteğe bağlı / sistem kayıtları esas alınır'),
        ]);

        return [
            'key' => self::PSYCHOLOGIST_KEY,
            'title' => $managed['title'],
            'version' => $managed['version'],
            'content' => $content,
            'meta' => [
                'commission' => $commission,
                'platform' => $platform,
            ],
        ];
    }

    public function renderDistanceSalesAgreement(User $buyer, User $psychologist, array $data): array
    {
        $platform = $this->platformData();
        $appointmentDate = $this->value($data, 'date');
        $appointmentHour = isset($data['hour']) ? sprintf('%02d:00', (int) $data['hour']) : '-';
        $serviceArea = $this->value($data, 'service_area', 'Online Psikolojik Danışmanlık');
        $resolvedAmount = (float) ($data['amount'] ?? \App\Models\User::effectiveSessionPrice($psychologist->session_price));
        $amount = number_format($resolvedAmount, 2, ',', '.');
        $fallbackTitle = 'Mesafeli Hizmet Sözleşmesi';
        $fallbackContent = implode("\n", [
            'MESAFELİ HİZMET SÖZLEŞMESİ',
            '',
            '1. TARAFLAR',
            'Satıcı / Hizmet Sağlayıcı',
            'Unvan: ' . $platform['title'],
            'Yetkili: ' . $platform['owner_name'],
            'Adres: ' . $platform['address'],
            'Telefon: ' . $platform['phone'],
            'E-Posta: ' . $platform['email'],
            'Vergi Dairesi / Vergi No: ' . trim($platform['tax_office'] . ' / ' . $platform['tax_number'], ' /'),
            '',
            'Alıcı / Danışan',
            'Ad Soyad: ' . $this->value(['name' => $buyer->name], 'name'),
            'Telefon: ' . $this->value(['phone' => $buyer->phone], 'phone'),
            'E-Posta: ' . $this->value(['email' => $buyer->email], 'email'),
            '',
            '2. HİZMET BİLGİLERİ',
            'Psikolog: ' . $psychologist->name,
            'Hizmet Alanı: ' . $serviceArea,
            'Randevu Tarihi: ' . $appointmentDate,
            'Randevu Saati: ' . $appointmentHour,
            'Seans Ücreti: ₺' . $amount,
            '',
            '3. SÖZLEŞMENİN KONUSU',
            'İşbu sözleşme, alıcının Duyona platformu üzerinden mesafeli olarak alacağı danışmanlık hizmetine ilişkin tarafların hak ve yükümlülüklerini düzenler.',
            '',
            '4. HİZMETİN İFASI',
            'Hizmet, seçilen tarih ve saatte platform üzerinden gerçekleştirilir. Platform, ödeme ve randevu altyapısını sağlar; profesyonel hizmet ilgili psikolog tarafından sunulur.',
            '',
            '5. ÖDEME VE ONAY',
            'Bu sözleşme, ödeme öncesinde elektronik olarak onaylandığında yürürlüğe girer. Ödeme işlemi tamamlanmadan randevu kesinleşmiş sayılmaz.',
            '',
            '6. İPTAL VE İADE',
            'İptal ve iade süreçleri, platformda yayımlanan güncel kurallar çerçevesinde değerlendirilir. Seans saati geçtikten sonra cayma hakkı kapsamı sınırlanabilir.',
            '',
            '7. CAYMA HAKKI İSTİSNASI',
            'Belirli bir tarihte ifa edilecek çevrim içi danışmanlık hizmetleri, mevzuatın izin verdiği ölçüde cayma hakkı istisnasına tabi olabilir.',
            '',
            '8. KİŞİSEL VERİLER VE GİZLİLİK',
            'Taraflar, hizmet kapsamında paylaşılan bilgilerin gizliliğini korur ve kişisel verilerin işlenmesinde yürürlükteki mevzuata uyar.',
            '',
            '9. UYUŞMAZLIK',
            'Uyuşmazlıklarda Türkiye Cumhuriyeti hukuku uygulanır; yetkili merci ilgili tüketici hakem heyeti ve mahkemelerdir.',
            '',
            '10. YÜRÜRLÜK',
            'Bu sözleşme, alıcı tarafından elektronik ortamda onaylandığı anda yürürlüğe girer ve sistem kayıtları delil niteliğindedir.',
        ]);

        $managed = $this->managedAgreementTemplate('distance_sales', [
            'title' => $fallbackTitle,
            'version' => self::DISTANCE_SALES_VERSION,
            'content' => $fallbackContent,
        ]);

        $content = $this->replacePlaceholders($managed['content'], [
            'platform_title' => $platform['title'],
            'platform_owner_name' => $platform['owner_name'],
            'platform_address' => $platform['address'],
            'platform_phone' => $platform['phone'],
            'platform_email' => $platform['email'],
            'platform_tax_office' => $platform['tax_office'],
            'platform_tax_number' => $platform['tax_number'],
            'buyer_name' => $this->value(['name' => $buyer->name], 'name'),
            'buyer_phone' => $this->value(['phone' => $buyer->phone], 'phone'),
            'buyer_email' => $this->value(['email' => $buyer->email], 'email'),
            'psychologist_display_name' => $psychologist->name,
            'service_area' => $serviceArea,
            'appointment_date' => $appointmentDate,
            'appointment_hour' => $appointmentHour,
            'amount' => $amount,
        ]);

        return [
            'key' => self::DISTANCE_SALES_KEY,
            'title' => $managed['title'],
            'version' => $managed['version'],
            'content' => $content,
            'meta' => [
                'platform' => $platform,
                'amount' => $resolvedAmount,
            ],
        ];
    }

    public function storeAcceptance(
        ?User $user,
        array $agreement,
        array $payload,
        Request $request,
        ?string $contextType = null,
        ?string $contextId = null,
    ): AgreementAcceptance {
        return AgreementAcceptance::query()->create([
            'user_id' => $user?->id,
            'agreement_key' => $agreement['key'],
            'agreement_title' => $agreement['title'],
            'agreement_version' => $agreement['version'],
            'context_type' => $contextType,
            'context_id' => $contextId,
            'accepted_at' => Carbon::now(),
            'payload' => $payload,
            'rendered_content' => $agreement['content'],
            'ip_address' => $request->ip(),
            'user_agent' => substr((string) $request->userAgent(), 0, 2000),
        ]);
    }

    private function platformData(): array
    {
        $settings = SiteSetting::query()
            ->whereIn('key', [
                'platformUnvan',
                'platformYetkiliAdSoyad',
                'platformVergiDairesi',
                'platformVergiNo',
                'platformKomisyon',
                'adres',
                'iletisimTel',
                'iletisimEmail',
            ])
            ->pluck('value', 'key');

        return [
            'title' => (string) ($settings['platformUnvan'] ?? 'Duyona'),
            'owner_name' => (string) ($settings['platformYetkiliAdSoyad'] ?? 'Platform Yetkilisi'),
            'tax_office' => (string) ($settings['platformVergiDairesi'] ?? ''),
            'tax_number' => (string) ($settings['platformVergiNo'] ?? ''),
            'commission' => (string) ($settings['platformKomisyon'] ?? '20'),
            'address' => (string) ($settings['adres'] ?? 'Sistem yöneticisi tarafından güncellenecek'),
            'phone' => (string) ($settings['iletisimTel'] ?? 'Sistem yöneticisi tarafından güncellenecek'),
            'email' => (string) ($settings['iletisimEmail'] ?? 'Sistem yöneticisi tarafından güncellenecek'),
        ];
    }

    private function value(array $data, string $key, string $fallback = '-'): string
    {
        $value = trim((string) ($data[$key] ?? ''));
        return $value !== '' ? $value : $fallback;
    }

    private function managedAgreementTemplate(string $type, array $fallback): array
    {
        $payload = SiteContent::query()->where('key', 'agreements')->value('data');
        $selected = is_array($payload) ? ($payload[$type] ?? null) : null;

        if (!is_array($selected)) {
            $landingPayload = SiteContent::query()->where('key', 'landing')->value('data');
            $landingAgreements = is_array($landingPayload) ? ($landingPayload['agreements'] ?? null) : null;
            $selected = is_array($landingAgreements) ? ($landingAgreements[$type] ?? null) : null;
        }

        if (!is_array($selected)) {
            return $fallback;
        }

        return [
            'title' => trim((string) ($selected['title'] ?? '')) ?: $fallback['title'],
            'version' => trim((string) ($selected['version'] ?? '')) ?: $fallback['version'],
            'content' => trim((string) ($selected['content'] ?? '')) ?: $fallback['content'],
        ];
    }

    private function replacePlaceholders(string $content, array $values): string
    {
        $replacements = [];
        foreach ($values as $key => $value) {
            $replacements['{{' . $key . '}}'] = (string) $value;
        }

        return strtr($content, $replacements);
    }
}
