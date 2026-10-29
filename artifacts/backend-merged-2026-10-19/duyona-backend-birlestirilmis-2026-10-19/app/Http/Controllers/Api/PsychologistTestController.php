<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PsychologistTest;
use App\Models\PsychologistTestAssignment;
use App\Models\PsychologistTestResponse;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class PsychologistTestController extends Controller
{
    /* ============================ PSİKOLOG ============================ */

    private function ensurePsychologist(Request $request): ?User
    {
        $user = $request->user();
        return $user && $user->role === 'psychologist' ? $user : null;
    }

    public function index(Request $request)
    {
        $user = $this->ensurePsychologist($request);
        if (!$user) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $tests = PsychologistTest::withCount(['questions', 'assignments'])
            ->where('psychologist_id', $user->id)
            ->orderByDesc('updated_at')
            ->get()
            ->map(fn (PsychologistTest $t) => [
                'id' => $t->id,
                'title' => $t->title,
                'description' => $t->description,
                'scoring' => $t->scoring,
                'question_count' => $t->questions_count,
                'assignment_count' => $t->assignments_count,
                'is_archived' => (bool) $t->is_archived,
                'updated_at' => $t->updated_at?->toIso8601String(),
            ]);

        return response()->json($tests);
    }

    public function show(Request $request, PsychologistTest $test)
    {
        $user = $this->ensurePsychologist($request);
        if (!$user || $test->psychologist_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        return response()->json($this->testPayload($test->load('questions')));
    }

    public function store(Request $request)
    {
        $user = $this->ensurePsychologist($request);
        if (!$user) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $data = $this->validateTest($request);

        $test = PsychologistTest::create([
            'psychologist_id' => $user->id,
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'scoring' => $data['scoring'] ?? 'sum',
            'result_bands' => $data['result_bands'] ?? null,
        ]);

        $this->syncQuestions($test, $data['questions']);

        return response()->json($this->testPayload($test->load('questions')), 201);
    }

    public function update(Request $request, PsychologistTest $test)
    {
        $user = $this->ensurePsychologist($request);
        if (!$user || $test->psychologist_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $data = $this->validateTest($request);

        $test->update([
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'scoring' => $data['scoring'] ?? 'sum',
            'result_bands' => $data['result_bands'] ?? null,
        ]);

        // Sorular replace edilir (MVP)
        $test->questions()->delete();
        $this->syncQuestions($test, $data['questions']);

        return response()->json($this->testPayload($test->load('questions')));
    }

    public function destroy(Request $request, PsychologistTest $test)
    {
        $user = $this->ensurePsychologist($request);
        if (!$user || $test->psychologist_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if ($test->assignments()->exists()) {
            $test->update(['is_archived' => true]);
            return response()->json(['ok' => true, 'archived' => true]);
        }

        $test->delete();
        return response()->json(['ok' => true]);
    }

    public function assign(Request $request, User $client)
    {
        $user = $this->ensurePsychologist($request);
        if (!$user) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $data = $request->validate([
            'test_id' => 'required|integer|exists:psychologist_tests,id',
            'message' => 'nullable|string|max:2000',
            'due_date' => 'nullable|date',
        ]);

        $test = PsychologistTest::where('id', $data['test_id'])
            ->where('psychologist_id', $user->id)
            ->first();
        if (!$test) {
            return response()->json(['message' => 'Test bulunamadı.'], 404);
        }

        $mevcut = PsychologistTestAssignment::where('test_id', $test->id)
            ->where('client_user_id', $client->id)
            ->where('status', 'pending')
            ->exists();
        if ($mevcut) {
            return response()->json(['message' => 'Bu test zaten atanmış ve bekliyor.'], 422);
        }

        $assignment = PsychologistTestAssignment::create([
            'test_id' => $test->id,
            'psychologist_id' => $user->id,
            'client_user_id' => $client->id,
            'message' => $data['message'] ?? null,
            'due_date' => $data['due_date'] ?? null,
            'status' => 'pending',
            'assigned_at' => now(),
        ]);

        UserNotification::create([
            'user_id' => $client->id,
            'title' => 'Psikoloğun sana bir test gönderdi',
            'body' => $test->title,
            'data' => [
                'type' => 'test_assigned',
                'assignment_id' => $assignment->id,
                'test_id' => $test->id,
            ],
            'is_read' => false,
        ]);

        return response()->json($this->assignmentPayload($assignment->load('test.questions', 'response')), 201);
    }

    public function assignmentsForClient(Request $request, User $client)
    {
        $user = $this->ensurePsychologist($request);
        if (!$user) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $atamalar = PsychologistTestAssignment::with(['test.questions', 'response'])
            ->where('psychologist_id', $user->id)
            ->where('client_user_id', $client->id)
            ->orderByDesc('assigned_at')
            ->get()
            ->map(fn ($a) => $this->assignmentPayload($a, true));

        return response()->json($atamalar);
    }

    /* ============================ DANIŞAN ============================ */

    public function myTests(Request $request)
    {
        $user = $request->user();

        $atamalar = PsychologistTestAssignment::with(['test', 'psychologist:id,name,profile_image', 'response'])
            ->where('client_user_id', $user->id)
            ->orderByDesc('assigned_at')
            ->get()
            ->map(fn ($a) => [
                'id' => $a->id,
                'status' => $a->status,
                'assigned_at' => $a->assigned_at?->toIso8601String(),
                'due_date' => $a->due_date?->toDateString(),
                'message' => $a->message,
                'psychologist' => $a->psychologist ? [
                    'id' => $a->psychologist->id,
                    'name' => $a->psychologist->name,
                    'profile_image' => $a->psychologist->profile_image,
                ] : null,
                'test' => [
                    'title' => $a->test->title,
                    'description' => $a->test->description,
                    'question_count' => $a->test->questions()->count(),
                ],
                'score' => $a->response?->score,
                'result_label' => $a->response?->result_label,
            ]);

        return response()->json($atamalar);
    }

    public function showMyTest(Request $request, PsychologistTestAssignment $assignment)
    {
        $user = $request->user();
        if ($assignment->client_user_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $assignment->load(['test.questions', 'psychologist:id,name,profile_image', 'response']);

        return response()->json([
            'id' => $assignment->id,
            'status' => $assignment->status,
            'message' => $assignment->message,
            'due_date' => $assignment->due_date?->toDateString(),
            'psychologist' => $assignment->psychologist ? [
                'id' => $assignment->psychologist->id,
                'name' => $assignment->psychologist->name,
                'profile_image' => $assignment->psychologist->profile_image,
            ] : null,
            'test' => [
                'title' => $assignment->test->title,
                'description' => $assignment->test->description,
                'scoring' => $assignment->test->scoring,
                'questions' => $assignment->test->questions->map(fn ($q) => [
                    'id' => $q->id,
                    'order' => $q->order,
                    'text' => $q->text,
                    'type' => $q->type,
                    'required' => (bool) $q->required,
                    'options' => $q->options,
                ]),
            ],
            'response' => $assignment->response ? [
                'answers' => $assignment->response->answers,
                'score' => $assignment->response->score,
                'result_label' => $assignment->response->result_label,
                'submitted_at' => $assignment->response->submitted_at?->toIso8601String(),
            ] : null,
        ]);
    }

    public function submitMyTest(Request $request, PsychologistTestAssignment $assignment)
    {
        $user = $request->user();
        if ($assignment->client_user_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }
        if ($assignment->status !== 'pending') {
            return response()->json(['message' => 'Bu test zaten tamamlandı.'], 422);
        }

        $data = $request->validate([
            'answers' => 'required|array',
            'answers.*.question_id' => 'required|integer',
        ]);

        $assignment->load('test.questions');
        $sorular = $assignment->test->questions->keyBy('id');

        // Zorunlu soru kontrolü
        $verilen = collect($data['answers'])->keyBy('question_id');
        foreach ($sorular as $q) {
            if (!$q->required) {
                continue;
            }
            $ans = $verilen->get($q->id);
            $bos = !$ans
                || ($q->type === 'text' && trim((string) ($ans['text'] ?? '')) === '')
                || ($q->type === 'multi_choice' && empty($ans['values']))
                || (in_array($q->type, ['scale', 'single_choice']) && !isset($ans['value']));
            if ($bos) {
                return response()->json([
                    'message' => 'Zorunlu sorular boş bırakılamaz.',
                    'errors' => ['answers' => ['Tüm zorunlu soruları yanıtlayın.']],
                ], 422);
            }
        }

        [$score, $label] = $this->hesaplaSkor($assignment->test, $sorular, $data['answers']);

        $response = PsychologistTestResponse::updateOrCreate(
            ['assignment_id' => $assignment->id],
            [
                'answers' => $data['answers'],
                'score' => $score,
                'result_label' => $label,
                'submitted_at' => now(),
            ]
        );

        $assignment->update(['status' => 'completed', 'completed_at' => now()]);

        UserNotification::create([
            'user_id' => $assignment->psychologist_id,
            'title' => 'Danışanın testi tamamladı',
            'body' => $assignment->test->title,
            'data' => [
                'type' => 'test_completed',
                'assignment_id' => $assignment->id,
            ],
            'is_read' => false,
        ]);

        return response()->json([
            'id' => $assignment->id,
            'status' => 'completed',
            'score' => $score,
            'result_label' => $label,
            'submitted_at' => $response->submitted_at?->toIso8601String(),
        ]);
    }

    /* ============================ YARDIMCI ============================ */

    private function validateTest(Request $request): array
    {
        $data = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string|max:2000',
            'scoring' => 'nullable|in:sum,none',
            'result_bands' => 'nullable|array',
            'result_bands.*.min' => 'required_with:result_bands|numeric',
            'result_bands.*.max' => 'required_with:result_bands|numeric',
            'result_bands.*.label' => 'required_with:result_bands|string|max:120',
            'questions' => 'required|array|min:1',
            'questions.*.text' => 'required|string|max:1000',
            'questions.*.type' => 'required|in:scale,single_choice,multi_choice,text',
            'questions.*.required' => 'nullable|boolean',
            'questions.*.order' => 'nullable|integer',
            'questions.*.options' => 'nullable|array',
            'questions.*.options.*.label' => 'required_with:questions.*.options|string|max:255',
            'questions.*.options.*.value' => 'nullable|numeric',
        ]);

        if (($data['scoring'] ?? 'sum') === 'none') {
            $data['result_bands'] = null;
        }

        return $data;
    }

    private function syncQuestions(PsychologistTest $test, array $questions): void
    {
        foreach (array_values($questions) as $i => $q) {
            $type = $q['type'];
            $options = $type === 'text' ? null : collect($q['options'] ?? [])
                ->map(fn ($o) => ['label' => $o['label'], 'value' => isset($o['value']) ? (float) $o['value'] : 0])
                ->values()->all();

            $test->questions()->create([
                'order' => $q['order'] ?? ($i + 1),
                'text' => trim($q['text']),
                'type' => $type,
                'required' => $q['required'] ?? true,
                'options' => $options,
            ]);
        }
    }

    private function hesaplaSkor(PsychologistTest $test, $sorular, array $answers): array
    {
        if ($test->scoring !== 'sum') {
            return [null, null];
        }

        $score = 0;
        foreach ($answers as $ans) {
            $q = $sorular->get($ans['question_id'] ?? null);
            if (!$q) {
                continue;
            }
            if ($q->type === 'text') {
                continue;
            }
            $opts = collect($q->options ?? []);
            if ($q->type === 'multi_choice') {
                foreach (($ans['values'] ?? []) as $v) {
                    $score += (float) $v;
                }
            } elseif (isset($ans['value'])) {
                $score += (float) $ans['value'];
            }
            unset($opts);
        }

        $score = (int) round($score);
        $label = null;
        foreach (($test->result_bands ?? []) as $band) {
            if ($score >= (float) $band['min'] && $score <= (float) $band['max']) {
                $label = $band['label'];
                break;
            }
        }

        return [$score, $label];
    }

    private function testPayload(PsychologistTest $test): array
    {
        return [
            'id' => $test->id,
            'title' => $test->title,
            'description' => $test->description,
            'scoring' => $test->scoring,
            'result_bands' => $test->result_bands ?? [],
            'is_archived' => (bool) $test->is_archived,
            'question_count' => $test->questions->count(),
            'questions' => $test->questions->map(fn ($q) => [
                'id' => $q->id,
                'order' => $q->order,
                'text' => $q->text,
                'type' => $q->type,
                'required' => (bool) $q->required,
                'options' => $q->options ?? [],
            ]),
        ];
    }

    private function assignmentPayload(PsychologistTestAssignment $a, bool $withAnswers = false): array
    {
        $sorular = $a->relationLoaded('test') && $a->test && $a->test->relationLoaded('questions')
            ? $a->test->questions->keyBy('id')
            : collect();

        $payload = [
            'id' => $a->id,
            'test' => $a->test ? [
                'id' => $a->test->id,
                'title' => $a->test->title,
                'questions' => $sorular->values()->map(fn ($q) => [
                    'id' => $q->id,
                    'text' => $q->text,
                    'type' => $q->type,
                ]),
            ] : null,
            'status' => $a->status,
            'assigned_at' => $a->assigned_at?->toIso8601String(),
            'completed_at' => $a->completed_at?->toIso8601String(),
            'due_date' => $a->due_date?->toDateString(),
            'message' => $a->message,
            'score' => $a->response?->score,
            'result_label' => $a->response?->result_label,
        ];

        if ($withAnswers && $a->response) {
            $payload['response'] = [
                'submitted_at' => $a->response->submitted_at?->toIso8601String(),
                'score' => $a->response->score,
                'result_label' => $a->response->result_label,
                'answers' => collect($a->response->answers)->map(function ($ans) use ($sorular) {
                    $q = $sorular->get($ans['question_id'] ?? null);
                    $label = null;
                    if ($q && $q->type !== 'text') {
                        $opts = collect($q->options ?? []);
                        if (isset($ans['value'])) {
                            $label = optional($opts->firstWhere('value', (float) $ans['value']))['label'];
                        } elseif (!empty($ans['values'])) {
                            $label = collect($ans['values'])
                                ->map(fn ($v) => optional($opts->firstWhere('value', (float) $v))['label'] ?? $v)
                                ->join(', ');
                        }
                    }
                    return [
                        'question_id' => $ans['question_id'] ?? null,
                        'question_text' => $q->text ?? null,
                        'value' => $ans['value'] ?? null,
                        'values' => $ans['values'] ?? null,
                        'text' => $ans['text'] ?? null,
                        'answer_label' => $label ?? ($ans['text'] ?? null),
                    ];
                })->all(),
            ];
        }

        return $payload;
    }
}
