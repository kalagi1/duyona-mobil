<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Course;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Masa yöneticisi eğitimi modül quiz sonuçları.
 * Önceden yalnızca tarayıcıda (localStorage) tutuluyordu; farklı tarayıcı/cihazda ilerleme kayboluyordu.
 */
class RoomTrainingQuizController extends Controller
{
    public function index(Request $request)
    {
        $rows = DB::table('room_training_quiz_results')
            ->where('user_id', $request->user()->id)
            ->get();

        $results = [];
        foreach ($rows as $row) {
            $results[$row->course_id] = [
                'gecti' => (bool) $row->passed,
                'tamamlandi' => true,
                'dogruSayisi' => (int) $row->correct_count,
                'toplamSoru' => (int) $row->total_questions,
                'basari' => (int) $row->score,
                'cevaplar' => $row->answers ? json_decode($row->answers, true) : [],
            ];
        }

        return response()->json(['results' => $results]);
    }

    public function store(Request $request, Course $course)
    {
        $data = $request->validate([
            'passed' => 'required|boolean',
            'correct_count' => 'required|integer|min:0|max:1000',
            'total_questions' => 'required|integer|min:0|max:1000',
            'score' => 'required|integer|min:0|max:100',
            'answers' => 'nullable|array',
        ]);

        $userId = $request->user()->id;
        $now = now();

        $existing = DB::table('room_training_quiz_results')
            ->where('user_id', $userId)
            ->where('course_id', $course->id)
            ->first();

        // Geçilmiş bir quiz, sonradan başarısız bir denemeyle geri alınmaz.
        if ($existing && $existing->passed && ! $data['passed']) {
            return response()->json(['saved' => false, 'message' => 'Quiz zaten geçilmiş.']);
        }

        $payload = [
            'passed' => (bool) $data['passed'],
            'correct_count' => $data['correct_count'],
            'total_questions' => $data['total_questions'],
            'score' => $data['score'],
            'answers' => isset($data['answers']) ? json_encode($data['answers']) : null,
            'updated_at' => $now,
        ];

        if ($existing) {
            DB::table('room_training_quiz_results')->where('id', $existing->id)->update($payload);
        } else {
            DB::table('room_training_quiz_results')->insert($payload + [
                'user_id' => $userId,
                'course_id' => $course->id,
                'created_at' => $now,
            ]);
        }

        return response()->json(['saved' => true]);
    }
}
