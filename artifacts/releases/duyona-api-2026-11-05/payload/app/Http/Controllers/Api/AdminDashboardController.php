<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\PaytrPaymentSession;
use App\Models\PremiumPayment;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class AdminDashboardController extends Controller
{
    public function stats(Request $request)
    {
        $this->ensureAdmin($request);

        $now = Carbon::now();
        $startOfMonth = $now->copy()->startOfMonth();
        $startOfPrevMonth = $now->copy()->subMonth()->startOfMonth();
        $endOfPrevMonth = $now->copy()->subMonth()->endOfMonth();
        $today = $now->copy()->startOfDay();

        // --- Kullanıcı istatistikleri ---
        $totalUsers = User::count();
        $totalUsersPrev = User::where('created_at', '<', $startOfMonth)->count();
        $todayRegistrations = User::where('created_at', '>=', $today)->count();

        $psychologistsCount = User::where('role', 'psychologist')
            ->where('is_psychologist_approved', true)
            ->count();
        $psychologistsCountPrev = User::where('role', 'psychologist')
            ->where('is_psychologist_approved', true)
            ->where('created_at', '<', $startOfMonth)
            ->count();

        $roomManagersCount = User::where('role', 'user')
            ->where('is_room_manager_candidate', true)
            ->count();

        $bannedCount = User::where('is_banned', true)->count();
        $suspendedCount = User::where('is_suspended', true)->count();

        // --- Randevu istatistikleri ---
        $appointmentsThisMonth = Appointment::where('created_at', '>=', $startOfMonth)->count();
        $appointmentsPrevMonth = Appointment::whereBetween('created_at', [$startOfPrevMonth, $endOfPrevMonth])->count();

        $appointmentsToday = Appointment::whereDate('date', $today)->count();

        $todayAppointments = Appointment::whereDate('date', $today)
            ->with(['psychologist:id,name', 'client:id,name'])
            ->orderBy('start_time')
            ->limit(10)
            ->get()
            ->map(fn ($a) => [
                'id' => $a->id,
                'patient' => $a->client?->name ?? '-',
                'doctor' => $a->psychologist?->name ?? '-',
                'time' => $a->start_time ? Carbon::parse($a->start_time)->format('H:i') : '-',
                'status' => $a->status,
            ]);

        // --- Gelir istatistikleri ---
        $subscriptionRevenueThisMonth = $this->premiumRevenueBetween($startOfMonth, null);
        $subscriptionRevenuePrevMonth = $this->premiumRevenueBetween($startOfPrevMonth, $endOfPrevMonth);
        $sessionRevenueThisMonth = $this->sessionRevenueBetween($startOfMonth, null);
        $sessionRevenuePrevMonth = $this->sessionRevenueBetween($startOfPrevMonth, $endOfPrevMonth);

        $revenueThisMonth = $subscriptionRevenueThisMonth + $sessionRevenueThisMonth;
        $revenuePrevMonth = $subscriptionRevenuePrevMonth + $sessionRevenuePrevMonth;

        // Son 8 ay gelir
        $monthlyRevenue = [];
        for ($i = 7; $i >= 0; $i--) {
            $mStart = $now->copy()->subMonths($i)->startOfMonth();
            $mEnd = $now->copy()->subMonths($i)->endOfMonth();
            $subscriptionRevenue = $this->premiumRevenueBetween($mStart, $mEnd);
            $sessionRevenue = $this->sessionRevenueBetween($mStart, $mEnd);
            $monthlyRevenue[] = [
                'month' => $mStart->translatedFormat('M'),
                'subscription_revenue' => $subscriptionRevenue,
                'session_revenue' => $sessionRevenue,
                'revenue' => $subscriptionRevenue + $sessionRevenue,
            ];
        }

        // Son 8 ay kullanıcı büyümesi
        $monthlyUsers = [];
        for ($i = 7; $i >= 0; $i--) {
            $mStart = $now->copy()->subMonths($i)->startOfMonth();
            $mEnd = $now->copy()->subMonths($i)->endOfMonth();
            $monthlyUsers[] = [
                'month' => $mStart->translatedFormat('M'),
                'count' => User::whereBetween('created_at', [$mStart, $mEnd])->count(),
            ];
        }

        // --- En aktif psikologlar ---
        $topPsychologists = User::where('role', 'psychologist')
            ->where('is_psychologist_approved', true)
            ->orderByDesc('rating_avg')
            ->limit(5)
            ->get()
            ->map(function ($p) {
                $appointmentCount = Appointment::where('user_id', $p->id)->count();
                return [
                    'id' => $p->id,
                    'name' => $p->name,
                    'rating_avg' => round((float) ($p->rating_avg ?? 0), 1),
                    'rating_count' => (int) ($p->rating_count ?? 0),
                    'appointments_count' => $appointmentCount,
                    'profile_image' => $p->profile_image ? 'storage/' . $p->profile_image : null,
                ];
            });

        // --- Onay bekleyen psikolog sayısı ---
        $pendingPsychologists = User::where('role', 'psychologist')
            ->where('is_psychologist_approved', false)
            ->count();

        // --- Onay bekleyen masa yöneticisi ---
        $pendingRoomManagers = User::where('role', 'user')
            ->where('applied_room_manager', true)
            ->where('is_room_manager_candidate', false)
            ->count();

        // --- Son kayıt olan kullanıcılar ---
        $recentUsers = User::orderByDesc('created_at')
            ->limit(25)
            ->get()
            ->map(fn ($u) => [
                'id' => $u->id,
                'name' => $u->name,
                'role' => $u->role,
                'profile_image' => $u->profile_image ? 'storage/' . $u->profile_image : null,
                'avatar_url' => $u->avatar_url ? 'storage/' . $u->avatar_url : null,
                'created_at' => $u->created_at,
            ]);

        // --- Bekleyen ödeme ---
        $pendingPayments = PaytrPaymentSession::where('status', 'pending')
            ->sum('amount') ?: 0;

        // --- Toplam kasa (tüm zamanların ödenen toplam geliri) ---
        $totalKasa = $this->sessionRevenueBetween(null, null) + $this->premiumRevenueBetween(null, null);
        $totalKasaCount = PaytrPaymentSession::where('status', 'paid')->count()
            + PremiumPayment::where('status', 'paid')->count();

        // --- Yüzde değişim hesapla ---
        $userChange = $totalUsersPrev > 0 ? round(($totalUsers - $totalUsersPrev) / $totalUsersPrev * 100) : 0;
        $psychChange = $psychologistsCountPrev > 0 ? round(($psychologistsCount - $psychologistsCountPrev) / $psychologistsCountPrev * 100) : 0;
        $appointmentChange = $appointmentsPrevMonth > 0 ? round(($appointmentsThisMonth - $appointmentsPrevMonth) / $appointmentsPrevMonth * 100) : 0;
        $revenueChange = $revenuePrevMonth > 0 ? round(($revenueThisMonth - $revenuePrevMonth) / $revenuePrevMonth * 100) : 0;

        return response()->json([
            'total_users' => $totalUsers,
            'total_users_prev' => $totalUsersPrev,
            'user_change' => $userChange,
            'psychologists_count' => $psychologistsCount,
            'psychologists_count_prev' => $psychologistsCountPrev,
            'psych_change' => $psychChange,
            'room_managers_count' => $roomManagersCount,
            'banned_count' => $bannedCount,
            'suspended_count' => $suspendedCount,
            'appointments_this_month' => $appointmentsThisMonth,
            'appointments_prev_month' => $appointmentsPrevMonth,
            'appointment_change' => $appointmentChange,
            'appointments_today' => $appointmentsToday,
            'today_appointments_list' => $todayAppointments,
            'revenue_this_month' => $revenueThisMonth,
            'revenue_prev_month' => $revenuePrevMonth,
            'revenue_change' => $revenueChange,
            'subscription_revenue_this_month' => $subscriptionRevenueThisMonth,
            'subscription_revenue_prev_month' => $subscriptionRevenuePrevMonth,
            'session_revenue_this_month' => $sessionRevenueThisMonth,
            'session_revenue_prev_month' => $sessionRevenuePrevMonth,
            'monthly_revenue' => $monthlyRevenue,
            'monthly_users' => $monthlyUsers,
            'top_psychologists' => $topPsychologists,
            'pending_psychologists' => $pendingPsychologists,
            'pending_room_managers' => $pendingRoomManagers,
            'pending_payments' => $pendingPayments,
            'today_registrations' => $todayRegistrations,
            'recent_users' => $recentUsers,
            'total_kasa' => $totalKasa,
            'total_kasa_count' => $totalKasaCount,
        ]);
    }

    private function ensureAdmin(Request $request): void
    {
        if ($request->user()?->role !== 'admin') {
            abort(403, 'Yetkiniz yok.');
        }
    }

    private function sessionRevenueBetween(?Carbon $start, ?Carbon $end): float
    {
        $query = PaytrPaymentSession::query()
            ->where('status', 'paid')
            ->where('payment_type', 'appointment');

        if ($start && $end) {
            $query->whereBetween('paid_at', [$start, $end]);
        } elseif ($start) {
            $query->where('paid_at', '>=', $start);
        } elseif ($end) {
            $query->where('paid_at', '<=', $end);
        }

        return (float) ($query->sum('amount_paid') ?: 0);
    }

    private function premiumRevenueBetween(?Carbon $start, ?Carbon $end): float
    {
        $payments = PremiumPayment::query()
            ->where('status', 'paid')
            ->whereIn('plan_code', ['premium_monthly', 'premium_yearly']);

        if ($start && $end) {
            $payments->whereBetween('paid_at', [$start, $end]);
        } elseif ($start) {
            $payments->where('paid_at', '>=', $start);
        } elseif ($end) {
            $payments->where('paid_at', '<=', $end);
        }

        return round((float) $payments->get()->sum(
            fn (PremiumPayment $payment) => $this->normalizePremiumAmount($payment)
        ), 2);
    }

    private function normalizePremiumAmount(PremiumPayment $payment): float
    {
        $amount = (float) $payment->amount;

        return str_starts_with((string) $payment->plan_code, 'premium_')
            ? round($amount / 100, 2)
            : $amount;
    }
}
