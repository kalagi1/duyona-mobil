<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\Response;

class CheckUserStatus
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (!$user) {
            return $next($request);
        }

        if ($user->is_banned) {
            $user->tokens()->delete();
            return response()->json([
                'message' => 'Hesabınız kalıcı olarak yasaklanmıştır.',
                'status' => 'banned',
            ], 403);
        }

        if ($user->is_suspended) {
            if ($user->suspended_until && Carbon::parse($user->suspended_until)->isPast()) {
                $user->update([
                    'is_suspended' => false,
                    'suspend_reason' => null,
                    'suspended_at' => null,
                    'suspended_until' => null,
                    'suspended_by' => null,
                ]);
                return $next($request);
            }

            $user->tokens()->delete();
            $until = $user->suspended_until ? Carbon::parse($user->suspended_until)->format('d.m.Y H:i') : null;
            return response()->json([
                'message' => 'Hesabınız askıya alınmıştır.' . ($until ? " ({$until} tarihine kadar)" : ''),
                'status' => 'suspended',
                'reason' => $user->suspend_reason,
                'suspended_until' => $user->suspended_until,
            ], 403);
        }

        return $next($request);
    }
}
