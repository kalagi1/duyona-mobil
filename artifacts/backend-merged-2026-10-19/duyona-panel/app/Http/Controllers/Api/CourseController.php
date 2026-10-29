<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Certificate;
use App\Models\Course;
use App\Models\CourseExamSubmission;
use App\Models\CourseExamSubmissionAnswer;
use App\Models\Lesson;
use App\Models\LessonVideo;
use App\Models\User;
use App\Models\UserNotification;
use App\Models\VideoCompletion;
use App\Models\VideoProgress;
use App\Services\NetgsmSmsService;
use App\Support\CertificateAssets;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Barryvdh\DomPDF\Facade\Pdf;

class CourseController extends Controller
{
    public function __construct(
        private readonly NetgsmSmsService $netgsmSmsService
    ) {
    }

    private function canAccessCourse(User $user, Course $course): bool
    {
        if ((bool) $user->is_room_manager_candidate && !$course->is_room_training) {
            return false;
        }

        if (!$course->is_room_training) {
            return true;
        }

        return (bool) $user->is_room_manager_candidate
            || in_array($user->role, ['admin', 'psychologist'], true);
    }

    private function syncRoomPermissionForUser(User $user): void
    {
        $isEligibleForRoomPermission =
            (bool) $user->is_room_manager_candidate
            || ($user->role === 'psychologist' && (bool) $user->is_psychologist_approved);

        $user->forceFill([
            'can_create_room' => $isEligibleForRoomPermission
                && Certificate::query()
                    ->where('user_id', $user->id)
                    ->whereHas('course', fn ($query) => $query->where('is_room_training', true))
                    ->exists(),
        ])->save();
    }

    private function sendRoomPermissionGrantedNotification(User $user): void
    {
        $title = 'Sohbet Odası Yetkisi Açıldı';
        $body = 'Masa yöneticisi olma eğitimini tamamladınız. Artık uygulama üzerinden sohbet odası açabilirsiniz.';

        UserNotification::create([
            'user_id' => $user->id,
            'title' => $title,
            'body' => $body,
            'data' => [
                'type' => 'room_permission_granted',
            ],
            'is_read' => false,
        ]);

        if ($user->phone) {
            try {
                $this->netgsmSmsService->sendMessage(
                    (string) $user->phone,
                    'Masa yöneticisi olma eğitimini tamamladınız. Artık uygulama üzerinden sohbet odası açabilirsiniz.'
                );
            } catch (\Throwable $exception) {
                // SMS hatası eğitim tamamlama akışını kesmesin.
            }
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

    private function finalizeRoomTrainingApproval(User $user, Course $course): void
    {
        if (!$course->is_room_training) {
            return;
        }

        if ((bool) $user->applied_room_manager && !(bool) $user->is_room_manager_candidate) {
            $user->forceFill([
                'is_room_manager_candidate' => true,
                'applied_room_manager' => false,
                'room_manager_rejected_at' => null,
                'room_manager_rejection_reason' => null,
            ])->save();
        }

        $hadRoomPermission = (bool) $user->can_create_room;
        $this->syncRoomPermissionForUser($user);
        $user->refresh();

        if (!$hadRoomPermission && (bool) $user->can_create_room) {
            $this->sendRoomPermissionGrantedNotification($user);
        }
    }

    private function roomTrainingCourses()
    {
        return Course::query()
            ->where('is_room_training', true)
            ->orderBy('created_at')
            ->orderBy('id');
    }

    private function allRoomTrainingVideosCompleted(User $user): bool
    {
        $courseIds = $this->roomTrainingCourses()->pluck('id');
        if ($courseIds->isEmpty()) {
            return false;
        }

        $lessonIds = Lesson::query()->whereIn('course_id', $courseIds)->pluck('id');
        $videoIds = LessonVideo::query()->whereIn('lesson_id', $lessonIds)->pluck('id');
        if ($videoIds->isEmpty()) {
            return false;
        }

        $completedCount = VideoCompletion::query()
            ->where('user_id', $user->id)
            ->whereIn('lesson_video_id', $videoIds)
            ->count();

        return $completedCount === $videoIds->count();
    }

    private function roomTrainingQuestions()
    {
        return \App\Models\CourseQuestion::query()
            ->whereNull('course_id')
            ->orderBy('order')
            ->orderBy('id')
            ->get();
    }

    private function latestRoomTrainingExamSubmission(User $user): ?CourseExamSubmission
    {
        return CourseExamSubmission::query()
            ->with('answers')
            ->where('user_id', $user->id)
            ->where('exam_type', 'room_training_final')
            ->latest('id')
            ->first();
    }

    public function index(Request $request)
    {
        $user = $request->user();

        $coursesQuery = Course::withCount('lessons');

        if ((bool) $user->is_room_manager_candidate) {
            $coursesQuery->where('is_room_training', true);
        }

        $courses = $coursesQuery
            ->orderByDesc('created_at')
            ->orderBy('id')
            ->get()
            ->filter(fn (Course $course) => $this->canAccessCourse($user, $course))
            ->values()
            ->map(function (Course $course) use ($user) {
                $lessonIds = $course->lessons()->pluck('id');
                $videoIds = LessonVideo::whereIn('lesson_id', $lessonIds)->pluck('id');
                $started = false;

                if ($videoIds->isNotEmpty()) {
                    $started = VideoProgress::where('user_id', $user->id)
                        ->whereIn('lesson_video_id', $videoIds)
                        ->exists()
                        || VideoCompletion::where('user_id', $user->id)
                            ->whereIn('lesson_video_id', $videoIds)
                            ->exists();
                }

                $completed = VideoCompletion::where('user_id', $user->id)
                    ->whereIn('lesson_video_id', $videoIds)
                    ->count();

                $total = max($videoIds->count(), 1);
                $progress = (int) floor(($completed / $total) * 100);

                return [
                    'id' => $course->id,
                    'title' => $course->title,
                    'instructor' => $course->instructor,
                    'instructor_image' => $course->instructor_image,
                    'instructor_image_url' => $course->instructor_image ? Storage::url($course->instructor_image) : null,
                    'description' => $course->description,
                    'cover_image' => $course->cover_image,
                    'cover_image_url' => $course->cover_image ? Storage::url($course->cover_image) : null,
                    'certificate_title' => $course->certificate_title,
                    'certificate_description' => $course->certificate_description,
                    'is_room_training' => (bool) $course->is_room_training,
                    'lessons_count' => $course->lessons_count,
                    'completed_lessons' => $completed,
                    'progress' => $progress,
                    'started' => $started,
                    'is_completed' => $total > 0 && $completed === $total,
                    'is_new' => $course->created_at?->gt(now()->subDays(14)) ?? false,
                ];
            });

        return response()->json($courses);
    }

    public function show(Request $request, Course $course)
    {
        $user = $request->user();
        if (!$this->canAccessCourse($user, $course)) {
            abort(404, 'Eğitim bulunamadı.');
        }

        $lessons = $course->lessons()->get()->map(function (Lesson $lesson) use ($user) {
            $videos = $lesson->videos()->get()->map(function (LessonVideo $video) use ($user) {
                $completed = VideoCompletion::where('user_id', $user->id)
                    ->where('lesson_video_id', $video->id)
                    ->exists();
                $progress = VideoProgress::where('user_id', $user->id)
                    ->where('lesson_video_id', $video->id)
                    ->first();

                return [
                    'id' => $video->id,
                    'title' => $video->title,
                    'video_url' => $video->video_url ?: ($video->video_path ? url("/api/videos/{$video->id}/stream") : null),
                    'duration_seconds' => $video->duration_seconds,
                    'order' => $video->order,
                    'completed' => $completed,
                    'watched_seconds' => $progress?->watched_seconds ?? 0,
                    'last_position' => $progress?->last_position ?? 0,
                ];
            });

            $completedVideos = $videos->where('completed', true)->count();
            $totalVideos = max($videos->count(), 1);
            return [
                'id' => $lesson->id,
                'title' => $lesson->title,
                'description' => $lesson->description,
                'duration_seconds' => $lesson->duration_seconds,
                'order' => $lesson->order,
                'completed' => $completedVideos === $totalVideos && $videos->count() > 0,
                'videos' => $videos,
            ];
        });

        $allVideos = $lessons->flatMap(fn ($lesson) => $lesson['videos']);
        $completedCount = $allVideos->where('completed', true)->count();
        $total = max($allVideos->count(), 1);
        $progress = (int) floor(($completedCount / $total) * 100);

        $questions = $course->questions()->get()->map(function ($q) {
            return [
                'id' => $q->id,
                'text' => $q->text,
                'question_type' => $q->question_type ?: 'open_ended',
                'options' => is_array($q->options) ? array_values($q->options) : [],
                'correct_index' => (int) ($q->correct_index ?? 0),
                'order' => (int) $q->order,
            ];
        });

        return response()->json([
            'course' => [
                'id' => $course->id,
                'title' => $course->title,
                'instructor' => $course->instructor,
                'instructor_image' => $course->instructor_image,
                'instructor_image_url' => $course->instructor_image ? Storage::url($course->instructor_image) : null,
                'description' => $course->description,
                'cover_image' => $course->cover_image,
                'cover_image_url' => $course->cover_image ? Storage::url($course->cover_image) : null,
                'certificate_title' => $course->certificate_title,
                'certificate_description' => $course->certificate_description,
                'is_room_training' => (bool) $course->is_room_training,
                'progress' => $progress,
            ],
            'lessons' => $lessons,
            'questions' => $questions,
        ]);
    }

    public function completeVideo(Request $request, LessonVideo $video)
    {
        $user = $request->user();

        VideoCompletion::firstOrCreate(
            [
                'user_id' => $user->id,
                'lesson_video_id' => $video->id,
            ],
            [
                'completed_at' => Carbon::now(),
            ]
        );

        $course = $video->lesson->course;
        $lessonIds = $course->lessons()->pluck('id');
        $videoIds = LessonVideo::whereIn('lesson_id', $lessonIds)->pluck('id');
        $totalVideos = $videoIds->count();
        $completedVideos = VideoCompletion::where('user_id', $user->id)
            ->whereIn('lesson_video_id', $videoIds)
            ->count();

        if ($totalVideos > 0 && $completedVideos === $totalVideos && !$course->is_room_training) {
            $this->issueCourseCertificate($user, $course);
            $this->finalizeRoomTrainingApproval($user, $course);
        }

        return response()->json([
            'completed_videos' => $completedVideos,
            'total_videos' => $totalVideos,
            'progress' => $totalVideos > 0 ? (int) floor(($completedVideos / $totalVideos) * 100) : 0,
        ]);
    }

    public function roomTrainingFinalExam(Request $request)
    {
        $user = $request->user();
        $courseQuestions = $this->roomTrainingQuestions();
        $latestSubmission = $this->latestRoomTrainingExamSubmission($user);

        return response()->json([
            'is_available' => $this->allRoomTrainingVideosCompleted($user),
            'questions' => $courseQuestions->map(fn ($question) => [
                'id' => $question->id,
                'text' => $question->text,
                'question_type' => $question->question_type ?: 'open_ended',
                'order' => (int) $question->order,
            ])->values(),
            'submission' => $latestSubmission ? [
                'id' => $latestSubmission->id,
                'status' => $latestSubmission->status,
                'rejection_reason' => $latestSubmission->rejection_reason,
                'reviewed_at' => $latestSubmission->reviewed_at,
                'submitted_at' => $latestSubmission->created_at,
                'answers' => $latestSubmission->answers->map(fn (CourseExamSubmissionAnswer $answer) => [
                    'course_question_id' => $answer->course_question_id,
                    'answer_text' => $answer->answer_text,
                ])->values(),
            ] : null,
        ]);
    }

    public function submitRoomTrainingFinalExam(Request $request)
    {
        $user = $request->user();
        $courseQuestions = $this->roomTrainingQuestions();
        if ($courseQuestions->isEmpty()) {
            return response()->json(['message' => 'Final sınav için soru tanımlı değil.'], 422);
        }

        $data = $request->validate([
            'answers' => 'required|array|min:1',
            'answers.*.question_id' => 'required|integer',
            'answers.*.answer_text' => 'required|string',
        ]);

        if (!$this->allRoomTrainingVideosCompleted($user)) {
            return response()->json(['message' => 'Final sınavdan önce tüm eğitim videolarını tamamlamalısınız.'], 422);
        }

        $questionIds = $courseQuestions->pluck('id')->map(fn ($id) => (int) $id)->all();
        $answersByQuestion = collect($data['answers'])
            ->mapWithKeys(fn ($answer) => [(int) $answer['question_id'] => trim((string) $answer['answer_text'])]);

        foreach ($questionIds as $questionId) {
            if (!$answersByQuestion->has($questionId) || $answersByQuestion[$questionId] === '') {
                return response()->json(['message' => 'Tüm açık uçlu soruları yanıtlamalısınız.'], 422);
            }
        }

        $latestSubmission = $this->latestRoomTrainingExamSubmission($user);

        if ($latestSubmission?->status === 'pending') {
            return response()->json([
                'message' => 'Final sınavınız zaten admin incelemesinde.',
                'submission' => [
                    'id' => $latestSubmission->id,
                    'status' => $latestSubmission->status,
                    'submitted_at' => $latestSubmission->created_at,
                ],
            ], 422);
        }

        if ($latestSubmission?->status === 'approved') {
            return response()->json([
                'message' => 'Final sınavınız zaten onaylandı.',
                'submission' => [
                    'id' => $latestSubmission->id,
                    'status' => $latestSubmission->status,
                    'submitted_at' => $latestSubmission->created_at,
                    'reviewed_at' => $latestSubmission->reviewed_at,
                ],
            ], 422);
        }

        $submission = DB::transaction(function () use ($answersByQuestion, $user) {
            $submission = CourseExamSubmission::create([
                'user_id' => $user->id,
                'course_id' => null,
                'exam_type' => 'room_training_final',
                'status' => 'pending',
            ]);

            foreach ($answersByQuestion as $questionId => $answerText) {
                CourseExamSubmissionAnswer::create([
                    'submission_id' => $submission->id,
                    'course_question_id' => $questionId,
                    'answer_text' => $answerText,
                ]);
            }

            return $submission->load('answers');
        });

        return response()->json([
            'message' => 'Final sınav yanıtlarınız admin onayına gönderildi.',
            'submission' => [
                'id' => $submission->id,
                'status' => $submission->status,
                'submitted_at' => $submission->created_at,
                'answers' => $submission->answers->map(fn (CourseExamSubmissionAnswer $answer) => [
                    'course_question_id' => $answer->course_question_id,
                    'answer_text' => $answer->answer_text,
                ])->values(),
            ],
        ], 201);
    }

    public function saveProgress(Request $request, LessonVideo $video)
    {
        $user = $request->user();

        $data = $request->validate([
            'watched_seconds' => 'required|integer|min:0',
            'last_position' => 'required|integer|min:0',
        ]);

        VideoProgress::updateOrCreate(
            [
                'user_id' => $user->id,
                'lesson_video_id' => $video->id,
            ],
            [
                'watched_seconds' => $data['watched_seconds'],
                'last_position' => $data['last_position'],
            ]
        );

        return response()->json(['message' => 'Progress kaydedildi.']);
    }

    public function watchedLessons(Request $request)
    {
        $user = $request->user();

        $progressVideoIds = VideoProgress::where('user_id', $user->id)->pluck('lesson_video_id');
        $completedVideoIds = VideoCompletion::where('user_id', $user->id)->pluck('lesson_video_id');
        $videoIds = $progressVideoIds->merge($completedVideoIds)->unique();

        $lessonIds = LessonVideo::whereIn('id', $videoIds)->pluck('lesson_id')->unique();

        $lessons = Lesson::with('course')
            ->whereIn('id', $lessonIds)
            ->get()
            ->map(function (Lesson $lesson) use ($user) {
                $videoIds = $lesson->videos()->pluck('id');
                $total = $videoIds->count();
                $completed = VideoCompletion::where('user_id', $user->id)
                    ->whereIn('lesson_video_id', $videoIds)
                    ->count();
                $progress = $total > 0 ? (int) floor(($completed / $total) * 100) : 0;

                $lastProgress = VideoProgress::where('user_id', $user->id)
                    ->whereIn('lesson_video_id', $videoIds)
                    ->orderByDesc('updated_at')
                    ->first();

                return [
                    'id' => $lesson->id,
                    'title' => $lesson->title,
                    'course_id' => $lesson->course_id,
                    'course_title' => $lesson->course?->title,
                    'progress' => $progress,
                    'completed_videos' => $completed,
                    'total_videos' => $total,
                    'last_watched_at' => $lastProgress?->updated_at,
                ];
            })
            ->sortByDesc('last_watched_at')
            ->values();

        return response()->json($lessons);
    }

    public function removeFromMyCourses(Request $request, Course $course)
    {
        $user = $request->user();
        $lessonIds = $course->lessons()->pluck('id');
        $videoIds = LessonVideo::whereIn('lesson_id', $lessonIds)->pluck('id');

        DB::transaction(function () use ($user, $course, $videoIds) {
            if ($videoIds->isNotEmpty()) {
                VideoProgress::where('user_id', $user->id)
                    ->whereIn('lesson_video_id', $videoIds)
                    ->delete();

                VideoCompletion::where('user_id', $user->id)
                    ->whereIn('lesson_video_id', $videoIds)
                    ->delete();
            }

            Certificate::where('user_id', $user->id)
                ->where('course_id', $course->id)
                ->delete();
        });

        if ($course->is_room_training) {
            $this->syncRoomPermissionForUser($user);
        }

        return response()->json([
            'status' => 'removed',
            'course_id' => $course->id,
        ]);
    }

    public function streamVideo(Request $request, LessonVideo $video)
    {
        $token = $request->query('token');
        if (!$token) {
            abort(401, 'Token gerekli.');
        }

        $accessToken = PersonalAccessToken::findToken($token);
        if (!$accessToken) {
            abort(401, 'Token geçersiz.');
        }

        $path = Storage::disk('public')->path($video->video_path);
        if (!is_file($path)) {
            abort(404, 'Video bulunamadı.');
        }

        $size = filesize($path);
        $start = 0;
        $end = $size - 1;
        $range = $request->header('Range');

        if ($range && preg_match('/bytes=(\d+)-(\d*)/', $range, $matches)) {
            $start = (int) $matches[1];
            if ($matches[2] !== '') {
                $end = (int) $matches[2];
            }
            $end = min($end, $size - 1);
            if ($start > $end) {
                abort(416, 'Geçersiz aralık.');
            }
        }

        $length = $end - $start + 1;

        $response = new StreamedResponse(function () use ($path, $start, $length) {
            $handle = fopen($path, 'rb');
            fseek($handle, $start);
            $buffer = 1024 * 1024;
            $bytesLeft = $length;
            while ($bytesLeft > 0 && !feof($handle)) {
                $read = ($bytesLeft > $buffer) ? $buffer : $bytesLeft;
                $data = fread($handle, $read);
                echo $data;
                $bytesLeft -= strlen($data);
                flush();
            }
            fclose($handle);
        });

        $status = $range ? 206 : 200;
        $response->setStatusCode($status);
        $response->headers->set('Content-Type', 'video/mp4');
        $response->headers->set('Accept-Ranges', 'bytes');
        $response->headers->set('Content-Length', (string) $length);
        if ($range) {
            $response->headers->set('Content-Range', "bytes {$start}-{$end}/{$size}");
        }

        return $response;
    }
}
