<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Certificate;
use App\Models\Course;
use App\Models\CourseExamSubmission;
use App\Models\CourseExamSubmissionAnswer;
use App\Models\CourseQuestion;
use App\Models\Lesson;
use App\Models\LessonVideo;
use App\Models\User;
use App\Models\VideoCompletion;
use App\Models\UserNotification;
use App\Services\NetgsmSmsService;
use App\Support\CertificateAssets;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use getID3;
use Barryvdh\DomPDF\Facade\Pdf;

class AdminCourseController extends Controller
{
    public function __construct(
        private readonly NetgsmSmsService $netgsmSmsService
    ) {
    }

    private function authorizeAdmin(Request $request): void
    {
        if ($request->user()->role !== 'admin') {
            abort(403, 'Bu işlem için yetkiniz yok.');
        }
    }

    private function issueCourseCertificate(User $user, Course $course): Certificate
    {
        $certificate = Certificate::firstOrCreate(
            [
                'user_id' => $user->id,
                'course_id' => $course->id,
            ],
            [
                'issued_at' => Carbon::now(),
            ]
        );

        if (!$certificate->file_path) {
            $pdf = Pdf::loadView('certificates.template', [
                'user' => $user,
                'course' => $course,
                'issued_at' => $certificate->issued_at ?? Carbon::now(),
                'certificateNo' => CertificateAssets::certificateNumber($certificate),
                'verificationUrl' => CertificateAssets::publicDownloadUrl($certificate),
                'qrImageDataUri' => CertificateAssets::qrImageDataUri($certificate),
            ])->output();

            $filePath = 'certificates/' . $certificate->id . '.pdf';
            Storage::disk('public')->put($filePath, $pdf);
            $certificate->update(['file_path' => $filePath]);
            $certificate->refresh();
        }

        return $certificate;
    }

    private function finalizeApprovedTraining(User $user, Course $course): void
    {
        if ($course->is_room_training) {
            if ((bool) $user->applied_room_manager && !(bool) $user->is_room_manager_candidate) {
                $user->forceFill([
                    'is_room_manager_candidate' => true,
                    'applied_room_manager' => false,
                    'room_manager_rejected_at' => null,
                    'room_manager_rejection_reason' => null,
                    'room_manager_approved_at' => Carbon::now(),
                ])->save();
            }

            $user->forceFill([
                'can_create_room' => true,
            ])->save();
        }

        UserNotification::create([
            'user_id' => $user->id,
            'title' => 'Eğitim Sınavınız Onaylandı',
            'body' => $course->title . ' eğitim sınavınız onaylandı. Sertifikanız hazır.',
            'data' => [
                'type' => 'course_exam_approved',
                'course_id' => $course->id,
            ],
            'is_read' => false,
        ]);

        if ($user->phone) {
            try {
                $this->netgsmSmsService->sendMessage(
                    (string) $user->phone,
                    $course->title . ' eğitim sınavınız onaylandı. Sertifikanız hesabınıza tanımlandı.'
                );
            } catch (\Throwable $exception) {
                // SMS hatası onay akışını kesmesin.
            }
        }
    }

    /** Admin tarafından eğitim muafiyeti: mevcut mobil yetki ve sertifika akışıyla uyumlu. */
    public function grantRoomManager(Request $request, User $user)
    {
        $this->authorizeAdmin($request);
        abort_if($request->user()->is_banned || $request->user()->is_suspended, 403);

        return DB::transaction(function () use ($request, $user) {
            $user = User::query()->lockForUpdate()->findOrFail($user->id);
            abort_unless(in_array($user->role, ['user', 'psychologist'], true), 422, 'Bu hesaba masa yöneticisi yetkisi verilemez.');
            abort_if($user->is_banned || $user->is_suspended, 422, 'Önce kullanıcının hesap kısıtlamasını kaldırın.');
            $courses = Course::query()->where('is_room_training', true)->orderBy('created_at')->orderBy('id')->get();
            abort_if($courses->isEmpty(), 422, 'Önce bir masa yöneticisi eğitimi tanımlayın.');

            $videoIds = LessonVideo::query()->whereIn('lesson_id',
                Lesson::query()->whereIn('course_id', $courses->pluck('id'))->select('id')
            )->pluck('id');
            foreach ($videoIds as $videoId) {
                VideoCompletion::firstOrCreate(['user_id'=>$user->id, 'lesson_video_id'=>$videoId], ['completed_at'=>now()]);
            }

            // Var olan final onayı ve sertifika tekrar oluşturulmaz; sınav yanıtları korunur.
            // Yetki için sertifika kaydı yeterli; PDF indirilirken mevcut akışta üretilir.
            // Canlıda DomPDF kurulu olmasa da admin yetki verebilmelidir.
            $certificate = Certificate::firstOrCreate(
                ['user_id' => $user->id, 'course_id' => $courses->first()->id],
                ['issued_at' => now()]
            );
            $submission = CourseExamSubmission::query()->where('user_id', $user->id)
                ->where('exam_type', 'room_training_final')->latest('id')->first();
            if (!$submission || $submission->status !== 'approved') {
                $submission ??= new CourseExamSubmission(['user_id'=>$user->id, 'exam_type'=>'room_training_final']);
                $submission->fill(['course_id'=>$courses->first()->id, 'status'=>'approved',
                    'reviewed_by'=>$request->user()->id, 'reviewed_at'=>now(),
                    'rejection_reason'=>null, 'certificate_id'=>$certificate->id])->save();
            }
            $user->forceFill(['is_room_manager_candidate'=>true, 'applied_room_manager'=>false,
                'room_manager_rejected_at'=>null, 'room_manager_rejection_reason'=>null,
                'room_manager_approved_at'=>$user->room_manager_approved_at ?? now(),
                'can_create_room'=>true])->save();

            return response()->json(['message'=>'Eğitim tamamlandı ve masa açma yetkisi verildi.',
                'id'=>$user->id, 'is_room_manager_candidate'=>true, 'can_create_room'=>true,
                'room_training_completed'=>true, 'certificate_id'=>$certificate->id]);
        });
    }

    private function roomTrainingCertificateCourse(): ?Course
    {
        return Course::query()
            ->where('is_room_training', true)
            ->orderBy('created_at')
            ->orderBy('id')
            ->first();
    }

    public function index(Request $request)
    {
        $this->authorizeAdmin($request);

        $courses = Course::with(['lessons.videos'])
            ->withCount(['lessons', 'questions'])
            ->orderByDesc('created_at')
            ->get()
            ->map(function (Course $course) {
                $lessonIds = $course->lessons()->pluck('id');
                $videoIds = LessonVideo::whereIn('lesson_id', $lessonIds)->pluck('id');
                return [
                    'id' => $course->id,
                    'title' => $course->title,
                    'description' => $course->description,
                    'instructor' => $course->instructor,
                    'instructor_image' => $course->instructor_image,
                    'cover_image' => $course->cover_image,
                    'is_room_training' => (bool) $course->is_room_training,
                    'lessons_count' => $course->lessons_count,
                    'questions_count' => $course->questions_count,
                    'videos_count' => $videoIds->count(),
                    'certificate_title' => $course->certificate_title,
                    'certificate_description' => $course->certificate_description,
                    'created_at' => $course->created_at?->toIso8601String(),
                    'lessons' => $course->lessons->map(function (Lesson $lesson) {
                        return [
                            'id' => $lesson->id,
                            'title' => $lesson->title,
                            'order' => $lesson->order,
                            'videos' => $lesson->videos->map(function (LessonVideo $v) {
                                return [
                                    'id' => $v->id,
                                    'title' => $v->title,
                                    'url' => $v->video_url ?: ($v->video_path ? url('/api/videos/' . $v->id . '/stream') : null),
                                    'duration' => $v->duration,
                                    'order' => $v->order,
                                ];
                            }),
                        ];
                    }),
                ];
            });

        return response()->json($courses);
    }

    public function store(Request $request)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'title' => 'required|string|max:255',
            'instructor' => 'nullable|string|max:255',
            'instructor_image' => 'nullable|file|mimes:jpg,jpeg,png,webp|max:5120',
            'description' => 'nullable|string',
            'cover_image' => 'nullable|file|mimes:jpg,jpeg,png,webp|max:5120',
            'certificate_title' => 'nullable|string|max:255',
            'certificate_description' => 'nullable|string',
            'is_room_training' => 'nullable|boolean',
        ]);

        $coverPath = null;
        $instructorImagePath = null;
        if ($request->hasFile('cover_image')) {
            $coverPath = $request->file('cover_image')->store('covers', 'public');
        }
        if ($request->hasFile('instructor_image')) {
            $instructorImagePath = $request->file('instructor_image')->store('course-instructors', 'public');
        }

        $course = Course::create([
            'title' => $data['title'],
            'instructor' => $data['instructor'] ?? null,
            'instructor_image' => $instructorImagePath,
            'description' => $data['description'] ?? null,
            'cover_image' => $coverPath,
            'certificate_title' => $data['certificate_title'] ?? null,
            'certificate_description' => $data['certificate_description'] ?? null,
            'is_room_training' => (bool) ($data['is_room_training'] ?? false),
        ]);

        return response()->json($course, 201);
    }

    public function storeLesson(Request $request, Course $course)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'duration_seconds' => 'nullable|integer|min:0',
            'order' => 'nullable|integer|min:0',
        ]);

        $lesson = $course->lessons()->create([
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'duration_seconds' => $data['duration_seconds'] ?? 0,
            'order' => $data['order'] ?? 0,
        ]);

        return response()->json($lesson, 201);
    }

    public function storeVideo(Request $request, Lesson $lesson)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'title' => 'required|string|max:255',
            'video' => 'nullable|file|mimes:mp4,mov,webm|max:512000',
            'video_url' => 'nullable|url|max:1000',
            'order' => 'nullable|integer|min:0',
        ]);

        if (!$request->hasFile('video') && empty($data['video_url'])) {
            return response()->json(['message' => 'Video dosyası veya URL gereklidir.'], 422);
        }

        $videoPath = null;
        $videoUrl = null;
        $durationSeconds = 0;

        if ($request->hasFile('video')) {
            $videoPath = $request->file('video')->store('videos', 'public');
            if (class_exists(getID3::class)) {
                $analyzer = new getID3();
                $info = $analyzer->analyze(Storage::disk('public')->path($videoPath));
                if (!empty($info['playtime_seconds'])) {
                    $durationSeconds = (int) round($info['playtime_seconds']);
                }
            }
        } else {
            $videoUrl = $data['video_url'];
        }

        $video = $lesson->videos()->create([
            'title' => $data['title'],
            'video_path' => $videoPath,
            'video_url' => $videoUrl,
            'duration_seconds' => $durationSeconds,
            'order' => $data['order'] ?? 0,
        ]);

        $lesson->update([
            'duration_seconds' => (int) $lesson->videos()->sum('duration_seconds'),
        ]);

        return response()->json($video, 201);
    }

    public function updateLesson(Request $request, Lesson $lesson)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'duration_seconds' => 'nullable|integer|min:0',
            'order' => 'nullable|integer|min:0',
        ]);

        $lesson->update([
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'duration_seconds' => $data['duration_seconds'] ?? 0,
            'order' => $data['order'] ?? 0,
        ]);

        return response()->json($lesson);
    }

    public function destroyLesson(Request $request, Lesson $lesson)
    {
        $this->authorizeAdmin($request);

        $lesson->videos()->get()->each(function (LessonVideo $video) {
            if ($video->video_path) {
                Storage::disk('public')->delete($video->video_path);
            }
        });

        $lesson->delete();

        return response()->json(['message' => 'Ders silindi.']);
    }

    public function destroyVideo(Request $request, LessonVideo $video)
    {
        $this->authorizeAdmin($request);

        if ($video->video_path) {
            Storage::disk('public')->delete($video->video_path);
        }

        $video->delete();

        return response()->json(['message' => 'Video silindi.']);
    }

    public function update(Request $request, Course $course)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'title' => 'required|string|max:255',
            'instructor' => 'nullable|string|max:255',
            'instructor_image' => 'nullable|file|mimes:jpg,jpeg,png,webp|max:5120',
            'description' => 'nullable|string',
            'cover_image' => 'nullable|file|mimes:jpg,jpeg,png,webp|max:5120',
            'certificate_title' => 'nullable|string|max:255',
            'certificate_description' => 'nullable|string',
            'is_room_training' => 'nullable|boolean',
        ]);

        $coverPath = $course->cover_image;
        $instructorImagePath = $course->instructor_image;
        if ($request->hasFile('cover_image')) {
            if ($coverPath) {
                Storage::disk('public')->delete($coverPath);
            }
            $coverPath = $request->file('cover_image')->store('covers', 'public');
        }
        if ($request->hasFile('instructor_image')) {
            if ($instructorImagePath) {
                Storage::disk('public')->delete($instructorImagePath);
            }
            $instructorImagePath = $request->file('instructor_image')->store('course-instructors', 'public');
        }

        $course->update([
            'title' => $data['title'],
            'instructor' => $data['instructor'] ?? null,
            'instructor_image' => $instructorImagePath,
            'description' => $data['description'] ?? null,
            'cover_image' => $coverPath,
            'certificate_title' => $data['certificate_title'] ?? null,
            'certificate_description' => $data['certificate_description'] ?? null,
            'is_room_training' => (bool) ($data['is_room_training'] ?? false),
        ]);

        return response()->json($course);
    }

    public function destroy(Request $request, Course $course)
    {
        $this->authorizeAdmin($request);

        if ($course->cover_image) {
            Storage::disk('public')->delete($course->cover_image);
        }
        if ($course->instructor_image) {
            Storage::disk('public')->delete($course->instructor_image);
        }

        // Ders videolarını sil (lesson_videos tablosundan)
        $course->lessons()->get()->each(function (Lesson $lesson) {
            $lesson->videos()->get()->each(function ($video) {
                if ($video->video_path) {
                    Storage::disk('public')->delete($video->video_path);
                }
                $video->delete();
            });
        });

        $course->delete();

        return response()->json(['message' => 'Eğitim silindi.']);
    }

    // ──────────────── Quiz Soruları ────────────────

    public function listFinalExamQuestions(Request $request)
    {
        $this->authorizeAdmin($request);

        return response()->json(
            CourseQuestion::query()
                ->whereNull('course_id')
                ->orderBy('order')
                ->orderBy('id')
                ->get()
        );
    }

    public function storeFinalExamQuestion(Request $request)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'text' => 'required|string|max:2000',
            'order' => 'nullable|integer|min:0',
        ]);

        $question = CourseQuestion::create([
            'course_id' => null,
            'text' => $data['text'],
            'question_type' => 'open_ended',
            'options' => [],
            'correct_index' => 0,
            'order' => $data['order'] ?? 0,
        ]);

        return response()->json($question, 201);
    }

    public function listQuestions(Request $request, Course $course)
    {
        $this->authorizeAdmin($request);
        return response()->json($course->questions()->get());
    }

    public function storeQuestion(Request $request, Course $course)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'text' => 'required|string|max:2000',
            'question_type' => 'nullable|string|in:multiple_choice',
            'options' => 'required|array|min:2|max:6',
            'options.*' => 'required|string|max:500',
            'correct_index' => 'required|integer|min:0',
            'order' => 'nullable|integer|min:0',
        ]);

        $options = array_values(array_map(
            fn ($option) => trim((string) $option),
            $data['options'] ?? []
        ));

        if (collect($options)->contains(fn ($option) => $option === '')) {
            return response()->json(['message' => 'Tüm seçenekler doldurulmalıdır.'], 422);
        }

        $correctIndex = (int) $data['correct_index'];
        if (!array_key_exists($correctIndex, $options)) {
            return response()->json(['message' => 'Doğru seçenek geçersiz.'], 422);
        }

        $question = $course->questions()->create([
            'text' => $data['text'],
            'question_type' => 'multiple_choice',
            'options' => $options,
            'correct_index' => $correctIndex,
            'order' => $data['order'] ?? 0,
        ]);

        return response()->json($question, 201);
    }

    public function updateQuestion(Request $request, CourseQuestion $question)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'text' => 'required|string|max:2000',
            'question_type' => 'nullable|string|in:open_ended,multiple_choice',
            'options' => 'nullable|array|min:2|max:6',
            'options.*' => 'required|string|max:500',
            'correct_index' => 'nullable|integer|min:0',
            'order' => 'nullable|integer|min:0',
        ]);

        $questionType = $question->course_id ? 'multiple_choice' : 'open_ended';
        $options = [];
        $correctIndex = 0;

        if ($questionType === 'multiple_choice') {
            $options = array_values(array_map(
                fn ($option) => trim((string) $option),
                $data['options'] ?? (is_array($question->options) ? $question->options : [])
            ));

            if (count($options) < 2 || collect($options)->contains(fn ($option) => $option === '')) {
                return response()->json(['message' => 'Şıklı soru için en az 2 dolu seçenek gereklidir.'], 422);
            }

            $correctIndex = isset($data['correct_index'])
                ? (int) $data['correct_index']
                : (int) ($question->correct_index ?? 0);

            if (!array_key_exists($correctIndex, $options)) {
                return response()->json(['message' => 'Doğru seçenek geçersiz.'], 422);
            }
        }

        $question->update([
            'text' => $data['text'],
            'question_type' => $questionType,
            'options' => $options,
            'correct_index' => $correctIndex,
            'order' => $data['order'] ?? $question->order,
        ]);

        return response()->json($question);
    }

    public function destroyQuestion(Request $request, CourseQuestion $question)
    {
        $this->authorizeAdmin($request);
        $question->delete();
        return response()->json(['message' => 'Soru silindi.']);
    }

    public function pendingExamSubmissions(Request $request)
    {
        $this->authorizeAdmin($request);

        $items = CourseExamSubmission::query()
            ->with(['user:id,name,phone,role', 'course:id,title', 'answers.question:id,text'])
            ->where('status', 'pending')
            ->latest('created_at')
            ->get()
            ->map(function (CourseExamSubmission $submission) {
                return [
                    'id' => $submission->id,
                    'user_id' => $submission->user_id,
                    'user_name' => $submission->user?->name,
                    'user_role' => $submission->user?->role,
                    'course_id' => $submission->course_id,
                    'course_title' => $submission->exam_type === 'room_training_final'
                        ? 'Masa Yöneticisi Final Sınavı'
                        : $submission->course?->title,
                    'exam_type' => $submission->exam_type,
                    'status' => $submission->status,
                    'created_at' => $submission->created_at,
                    'answers' => $submission->answers->map(fn (CourseExamSubmissionAnswer $answer) => [
                        'question_id' => $answer->course_question_id,
                        'question_text' => $answer->question?->text,
                        'answer_text' => $answer->answer_text,
                    ])->values(),
                ];
            });

        return response()->json($items);
    }

    public function approveExamSubmission(Request $request, CourseExamSubmission $submission)
    {
        $this->authorizeAdmin($request);

        if ($submission->status === 'approved') {
            return response()->json(['message' => 'Bu sınav zaten onaylanmış.'], 422);
        }

        $submission->loadMissing(['user', 'course']);
        $certificateCourse = $submission->exam_type === 'room_training_final'
            ? $this->roomTrainingCertificateCourse()
            : $submission->course;

        if (!$submission->user || !$certificateCourse) {
            return response()->json(['message' => 'Sınav kaydı eksik.'], 422);
        }

        DB::transaction(function () use ($request, $submission, $certificateCourse) {
            $certificate = $this->issueCourseCertificate($submission->user, $certificateCourse);

            $submission->update([
                'status' => 'approved',
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => Carbon::now(),
                'rejection_reason' => null,
                'certificate_id' => $certificate->id,
                'sms_sent_at' => Carbon::now(),
            ]);

            $this->finalizeApprovedTraining($submission->user, $certificateCourse);
        });

        return response()->json($submission->fresh(['answers.question', 'user', 'course']));
    }

    public function rejectExamSubmission(Request $request, CourseExamSubmission $submission)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'reason' => 'nullable|string|max:2000',
        ]);

        $submission->update([
            'status' => 'rejected',
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => Carbon::now(),
            'rejection_reason' => $data['reason'] ?? null,
        ]);

        $submission->loadMissing(['user', 'course']);
        $courseTitle = $submission->exam_type === 'room_training_final'
            ? 'Masa Yöneticisi Final Sınavı'
            : $submission->course?->title;

        if ($submission->user && $courseTitle) {
            UserNotification::create([
                'user_id' => $submission->user->id,
                'title' => 'Eğitim Sınavı Tekrar Gerekli',
                'body' => $courseTitle . ' yeniden değerlendirme için güncellenmelidir.',
                'data' => [
                    'type' => 'course_exam_rejected',
                    'course_id' => $submission->course?->id,
                    'reason' => $data['reason'] ?? null,
                ],
                'is_read' => false,
            ]);
        }

        return response()->json($submission->fresh(['answers.question', 'user', 'course']));
    }
}
