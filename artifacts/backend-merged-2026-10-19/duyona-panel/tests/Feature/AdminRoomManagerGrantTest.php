<?php
namespace Tests\Feature;
use Tests\TestCase;
use App\Models\{User,Course,Lesson,LessonVideo,Certificate,CourseExamSubmission,VideoCompletion};
use App\Http\Controllers\Api\RoomController;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\{Schema,Storage,Http};
use Barryvdh\DomPDF\Facade\Pdf;
class AdminRoomManagerGrantTest extends TestCase {
    protected function setUp(): void {
        parent::setUp();
        $this->assertSame(':memory:',config('database.connections.sqlite.database'));
        config(['app.key'=>'base64:'.base64_encode(str_repeat('t',32))]);
        (require database_path('migrations/0001_01_01_000000_create_users_table.php'))->up();
        Schema::table('users',function(Blueprint $t){
            $t->string('role')->default('user');$t->boolean('is_banned')->default(false);$t->boolean('is_suspended')->default(false);
            $t->boolean('can_create_room')->default(false);$t->boolean('is_room_manager_candidate')->default(false);
            $t->boolean('applied_room_manager')->default(false);
            $t->timestamp('room_manager_rejected_at')->nullable();$t->string('room_manager_rejection_reason')->nullable();$t->softDeletes();
        });
        foreach(['2026_02_03_112259_create_personal_access_tokens_table','2026_02_03_120000_create_courses_table','2026_04_04_210000_add_is_room_training_to_courses_table','2026_02_03_120010_create_lessons_table','2026_02_03_130000_create_lesson_videos_table','2026_02_03_131000_remove_video_url_from_lessons_table','2026_02_03_130010_create_video_completions_table','2026_02_03_132000_create_video_progress_table','2026_02_03_120030_create_certificates_table','2026_02_03_170010_add_file_path_to_certificates_table','2026_06_21_120100_create_course_exam_submissions_table'] as $migration) (require database_path('migrations/'.$migration.'.php'))->up();
        Storage::fake('public');Http::preventStrayRequests();Http::fake(['quickchart.io/*'=>Http::response('',503)]);
        Pdf::shouldReceive('loadView')->andReturnSelf();Pdf::shouldReceive('output')->andReturn('%PDF-test');
    }
    private function user(string $role='user'): User {return User::create(['name'=>'Test','email'=>uniqid().'@example.test','password'=>'test-password','role'=>$role]);}
    private function course(bool $room=true): Course {
        $c=Course::create(['title'=>'Eğitim','is_room_training'=>$room]);
        $l=Lesson::create(['course_id'=>$c->id,'title'=>'Ders','order'=>0]);
        LessonVideo::create(['lesson_id'=>$l->id,'title'=>'Video','video_path'=>'test.mp4']);return $c;
    }
    private function grant(User $user) {return $this->postJson('/api/admin/users/'.$user->id.'/room-manager-grant');}
    public function test_only_admin_can_grant(): void {
        $u=$this->user();$this->grant($u)->assertUnauthorized();
        $this->actingAs($u,'sanctum');$this->grant($u)->assertForbidden();
        $admin=$this->user('admin');$admin->is_banned=true;$this->actingAs($admin,'sanctum');$this->grant($u)->assertForbidden();
        $this->assertDatabaseCount('certificates',0);
    }
    public function test_grant_completes_training_and_enables_existing_mobile_permission_without_duplicates(): void {
        $admin=$this->user('admin');$u=$this->user();$this->course();$this->course();$other=$this->course(false);
        $this->actingAs($admin,'sanctum');$this->grant($u)->assertOk()->assertJsonPath('can_create_room',true);
        $this->grant($u)->assertOk();
        $this->assertDatabaseCount('certificates',1);$this->assertDatabaseCount('course_exam_submissions',1);$this->assertDatabaseCount('video_completions',2);
        $this->assertDatabaseHas('course_exam_submissions',['user_id'=>$u->id,'reviewed_by'=>$admin->id,'status'=>'approved']);
        $this->assertDatabaseMissing('certificates',['course_id'=>$other->id]);
        $u->refresh();$this->assertTrue($u->is_room_manager_candidate);$this->assertTrue($u->can_create_room);
        $permission=new \ReflectionMethod(RoomController::class,'canCreateRoom');$this->assertTrue($permission->invoke(app(RoomController::class),$u));
        $this->actingAs($u,'sanctum')->getJson('/api/me')->assertOk()->assertJsonPath('can_create_room',true);
        $courses=$this->getJson('/api/courses')->assertOk()->json();$this->assertCount(2,$courses);foreach($courses as $c){$this->assertSame(100,$c['progress']);$this->assertTrue($c['is_completed']);}
        $this->assertNull(Certificate::first()->file_path);
        Http::assertNothingSent();
    }
    public function test_missing_training_or_restricted_target_does_not_grant(): void {
        $admin=$this->user('admin');$u=$this->user();$this->actingAs($admin,'sanctum');$this->grant($u)->assertUnprocessable();
        $this->course();$u->forceFill(['is_suspended'=>true])->save();$this->grant($u)->assertUnprocessable();
        $this->grant($admin)->assertUnprocessable();$this->assertDatabaseCount('certificates',0);$this->assertFalse($u->fresh()->can_create_room);
    }
    public function test_psychologist_keeps_role_and_existing_submission_is_reviewed(): void {
        $admin=$this->user('admin');$u=$this->user('psychologist');$c=$this->course();
        $exam=CourseExamSubmission::create(['user_id'=>$u->id,'course_id'=>$c->id,'exam_type'=>'room_training_final','status'=>'pending']);
        $this->actingAs($admin,'sanctum');$this->grant($u)->assertOk();
        $this->assertSame('psychologist',$u->fresh()->role);$this->assertSame('approved',$exam->fresh()->status);$this->assertDatabaseCount('course_exam_submissions',1);
    }
    public function test_grant_does_not_call_pdf_renderer_or_external_qr_service(): void {
        $this->course();$u=$this->user();$this->actingAs($this->user('admin'),'sanctum');
        Pdf::swap(\Mockery::mock()->shouldReceive('loadView')->andThrow(new \RuntimeException('PDF failed'))->getMock());
        $this->grant($u)->assertOk();$this->assertTrue($u->fresh()->can_create_room);$this->assertDatabaseCount('video_completions',1);$this->assertDatabaseCount('certificates',1);Http::assertNothingSent();$this->assertNull(Certificate::first()->file_path);
    }
}
