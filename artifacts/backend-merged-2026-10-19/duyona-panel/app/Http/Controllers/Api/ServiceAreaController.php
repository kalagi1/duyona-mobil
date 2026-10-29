<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ServiceArea;
use Illuminate\Http\Request;

class ServiceAreaController extends Controller
{
    public function index()
    {
        return response()->json(ServiceArea::withCount('psychologists')->orderBy('id')->get());
    }

    public function store(Request $request)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'title' => 'required|string|max:255|unique:service_areas,title',
            'icon' => 'nullable|string|max:100',
            'category' => 'nullable|string|max:100',
        ]);

        $area = ServiceArea::create($data);

        return response()->json($area, 201);
    }

    public function update(Request $request, ServiceArea $serviceArea)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'title' => 'required|string|max:255|unique:service_areas,title,' . $serviceArea->id,
            'icon' => 'nullable|string|max:100',
            'category' => 'nullable|string|max:100',
        ]);

        $serviceArea->update($data);

        return response()->json($serviceArea);
    }

    public function toggle(Request $request, ServiceArea $serviceArea)
    {
        $this->ensureAdmin($request);

        $serviceArea->update([
            'is_active' => !$serviceArea->is_active,
        ]);

        return response()->json($serviceArea);
    }

    public function destroy(Request $request, ServiceArea $serviceArea)
    {
        $this->ensureAdmin($request);

        $serviceArea->delete();

        return response()->json(['status' => 'ok']);
    }

    private function ensureAdmin(Request $request): void
    {
        if ($request->user()?->role !== 'admin') {
            abort(403, 'Yetkiniz yok.');
        }
    }
}
