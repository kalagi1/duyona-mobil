<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AllowedDepartment;
use Illuminate\Http\Request;

class AllowedDepartmentController extends Controller
{
    private function ensureAdmin(Request $request): void
    {
        if ($request->user()?->role !== 'admin') {
            abort(403, 'Yetkiniz yok.');
        }
    }

    public function index(Request $request)
    {
        $this->ensureAdmin($request);

        return response()->json(AllowedDepartment::orderBy('title')->get());
    }

    /**
     * Public: Sadece bölüm listesini döner (auth gerekir, admin gerekmez)
     */
    public function publicList()
    {
        return response()->json(AllowedDepartment::orderBy('title')->get());
    }

    public function store(Request $request)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'title' => 'required|string|max:255|unique:allowed_departments,title',
        ]);

        $department = AllowedDepartment::create($data);

        return response()->json($department, 201);
    }

    public function update(Request $request, AllowedDepartment $department)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'title' => 'required|string|max:255|unique:allowed_departments,title,' . $department->id,
        ]);

        $department->update($data);

        return response()->json($department);
    }

    public function destroy(Request $request, AllowedDepartment $department)
    {
        $this->ensureAdmin($request);

        $department->delete();

        return response()->json(['status' => 'ok']);
    }
}
