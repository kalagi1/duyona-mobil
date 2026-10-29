<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\UserEducation;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class EducationController extends Controller
{
    public function index(Request $request)
    {
        return response()->json(
            UserEducation::where('user_id', $request->user()->id)
                ->latest()
                ->get()
        );
    }

    public function show(Request $request, UserEducation $education)
    {
        if ($education->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        return response()->json($education);
    }

    public function store(Request $request)
    {
        $this->resolveBase64Diploma($request);
        $data = $request->validate([
            'school' => 'required|string|max:255',
            'degree' => 'nullable|string|max:255',
            'field' => 'nullable|string|max:255',
            'start_year' => 'nullable|string|max:20',
            'end_year' => 'nullable|string|max:20',
            'is_continue' => 'boolean',
            'diploma' => 'required|file|mimes:pdf|max:10240',
        ]);

        $diplomaPath = null;
        if ($request->hasFile('diploma')) {
            $diplomaPath = $request->file('diploma')->store('diplomas', 'public');
        }

        $education = UserEducation::create([
            'user_id' => $request->user()->id,
            'school' => $data['school'],
            'degree' => $data['degree'] ?? null,
            'field' => $data['field'] ?? null,
            'start_year' => $data['start_year'] ?? null,
            'end_year' => $data['end_year'] ?? null,
            'is_continue' => $data['is_continue'] ?? false,
            'diploma_path' => $diplomaPath,
            'is_approved' => false,
            'approved_at' => null,
            'approved_by' => null,
        ]);

        return response()->json($education, 201);
    }

    public function update(Request $request, UserEducation $education)
    {
        if ($education->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $this->resolveBase64Diploma($request);
        $data = $request->validate([
            'school' => 'required|string|max:255',
            'degree' => 'nullable|string|max:255',
            'field' => 'nullable|string|max:255',
            'start_year' => 'nullable|string|max:20',
            'end_year' => 'nullable|string|max:20',
            'is_continue' => 'boolean',
            'diploma' => 'nullable|file|mimes:pdf|max:10240',
        ]);

        if (!$request->hasFile('diploma') && !$education->diploma_path) {
            return response()->json([
                'message' => 'Eğitim bilgisi için PDF diploma belgesi zorunludur.',
            ], 422);
        }

        if ($request->hasFile('diploma')) {
            if ($education->diploma_path) {
                Storage::disk('public')->delete($education->diploma_path);
            }
            $data['diploma_path'] = $request->file('diploma')->store('diplomas', 'public');
        }

        $data['is_approved'] = false;
        $data['approved_at'] = null;
        $data['approved_by'] = null;

        $education->update($data);

        return response()->json($education);
    }

    public function destroy(Request $request, UserEducation $education)
    {
        if ($education->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        // Diploma dosyası sunucuda yetim kalmasın
        if ($education->diploma_path) {
            Storage::disk('public')->delete($education->diploma_path);
        }

        $education->delete();

        return response()->json(['status' => 'ok']);
    }

    /** Multipart calismayan sunucularda "diploma_base64" -> UploadedFile. */
    private function resolveBase64Diploma(Request $request): void
    {
        if ($request->hasFile('diploma')) {
            return;
        }
        $b64 = \App\Support\Base64Media::toUploadedFile(
            $request->input('diploma_base64'),
            'diploma'
        );
        if ($b64) {
            $request->files->set('diploma', $b64);
        }
    }
}
