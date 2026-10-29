<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\UserCertificate;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class UserCertificateController extends Controller
{
    public function index(Request $request)
    {
        return response()->json(
            UserCertificate::where('user_id', $request->user()->id)
                ->latest()
                ->get()
        );
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'title' => 'required|string|max:255',
            'organization' => 'required|string|max:255',
            'year' => 'required|string|max:20',
            'file' => 'required|file|mimes:pdf,jpg,jpeg,png,webp|max:10240',
        ], [
            'title.required' => 'Sertifika adı zorunludur.',
            'organization.required' => 'Veren kurum zorunludur.',
            'year.required' => 'Tarih zorunludur.',
            'file.required' => 'Sertifika belgesi zorunludur.',
            'file.mimes' => 'Belge PDF, JPG, PNG veya WEBP olmalı.',
            'file.max' => 'Belge en fazla 10 MB olabilir.',
        ]);

        $filePath = null;
        if ($request->hasFile('file')) {
            $filePath = $request->file('file')->store('user-certificates', 'public');
        }

        $certificate = UserCertificate::create([
            'user_id' => $request->user()->id,
            'title' => $data['title'],
            'organization' => $data['organization'] ?? null,
            'year' => $data['year'] ?? null,
            'file_path' => $filePath,
            'is_approved' => false,
            'approved_at' => null,
            'approved_by' => null,
        ]);

        return response()->json($certificate, 201);
    }

    public function update(Request $request, UserCertificate $certificate)
    {
        if ($certificate->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $data = $request->validate([
            'title' => 'required|string|max:255',
            'organization' => 'nullable|string|max:255',
            'year' => 'nullable|string|max:20',
            'file' => 'nullable|file|mimes:pdf,jpg,jpeg,png,webp|max:10240',
        ]);

        if ($request->hasFile('file')) {
            if ($certificate->file_path) {
                Storage::disk('public')->delete($certificate->file_path);
            }
            $data['file_path'] = $request->file('file')->store('user-certificates', 'public');
        }

        $data['is_approved'] = false;
        $data['approved_at'] = null;
        $data['approved_by'] = null;

        $certificate->update($data);

        return response()->json($certificate);
    }

    public function destroy(Request $request, UserCertificate $certificate)
    {
        if ($certificate->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if ($certificate->file_path) {
            Storage::disk('public')->delete($certificate->file_path);
        }

        $certificate->delete();

        return response()->json(['status' => 'ok']);
    }
}
