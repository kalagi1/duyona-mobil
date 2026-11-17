<?php
namespace Tests\Feature;
use Tests\TestCase;
use Tests\Support\AppleSigningFixture;
use App\Models\User;
use App\Services\{ApplePremiumService,AppleSignedDataVerifier};
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\{Schema,Http,DB};
use Laravel\Sanctum\Sanctum;

class ApplePremiumTest extends TestCase
{
    private AppleSigningFixture $signer;
    protected function setUp(): void
    {
        parent::setUp();$this->assertSame(':memory:',config('database.connections.sqlite.database'));
        Schema::create('users',function(Blueprint $t){$t->id();$t->string('name');$t->boolean('is_premium')->default(false);$t->timestamp('premium_until')->nullable();$t->softDeletes();$t->timestamps();});
        (require database_path('migrations/2026_11_06_200000_create_apple_premium_subscriptions.php'))->up();
        foreach([42,91]as$id)User::forceCreate(['id'=>$id,'name'=>'Test '.$id]);Sanctum::actingAs(User::find(42));
        $this->signer=new AppleSigningFixture();
        config(['apple-premium.root_certificate'=>$this->signer->rootFile,'apple-premium.issuer_id'=>'fixture-issuer','apple-premium.key_id'=>'fixture-key','apple-premium.private_key_path'=>$this->signer->privateFile,'apple-premium.allow_sandbox'=>false,'apple-premium.legacy_before'=>now()->subDay()->toISOString()]);
        Http::preventStrayRequests();
    }
    private function tx(array $extra=[]):array {return [...['bundleId'=>'com.duyonaPsyApp','environment'=>'Production','productId'=>'com.duyona.premium.monthly','type'=>'Auto-Renewable Subscription','transactionId'=>'100000001','originalTransactionId'=>'100000000','originalPurchaseDate'=>now()->getTimestampMs(),'appAccountToken'=>app(ApplePremiumService::class)->accountToken(42),'expiresDate'=>now()->addMonth()->startOfSecond()->getTimestampMs()],...$extra];}
    private function fake(array $tx,int $status=1):void {
        Http::swap(new \Illuminate\Http\Client\Factory());Http::preventStrayRequests();
        Http::fake(['api.storekit.apple.com/inApps/v1/subscriptions/*'=>Http::response(['bundleId'=>'com.duyonaPsyApp','environment'=>'Production','data'=>[['lastTransactions'=>[['originalTransactionId'=>$tx['originalTransactionId'],'status'=>$status,'signedTransactionInfo'=>$this->signer->sign($tx)]]]]])]);
    }
    private function confirm(array $tx){return $this->postJson('/api/premium/apple/confirm',['signed_transaction'=>$this->signer->sign($tx)]);}
    public function test_real_signed_chain_and_apple_server_status_unlock_profile_once():void {
        $tx=$this->tx();$this->fake($tx);$this->confirm($tx)->assertOk()->assertJsonPath('status','paid')->assertJsonPath('is_premium',true);
        $this->confirm($tx)->assertOk();$this->assertDatabaseCount('apple_premium_subscriptions',1);$this->assertTrue(User::find(42)->is_premium);
        Http::assertSent(function($request){$jwt=explode(' ',$request->header('Authorization')[0])[1];$payload=json_decode(base64_decode(strtr(explode('.',$jwt)[1],'-_','+/')),true);return $payload['bid']==='com.duyonaPsyApp' && $payload['aud']==='appstoreconnect-v1';});
    }
    public function test_server_expiration_refund_and_billing_retry_never_grant_access():void {
        foreach([[2,[]],[5,['revocationDate'=>now()->getTimestampMs()]],[3,[]],[1,['expiresDate'=>now()->subSecond()->getTimestampMs()]]]as[$status,$extra]){
            $tx=$this->tx($extra);$this->fake($tx,$status);$this->confirm($tx)->assertOk()->assertJsonPath('status','inactive')->assertJsonPath('is_premium',false);
        }
    }
    public function test_wrong_app_product_environment_and_account_fail_closed():void {
        foreach([['bundleId'=>'other.app'],['productId'=>'donation'],['environment'=>'Xcode'],['environment'=>'Sandbox'],['appAccountToken'=>app(ApplePremiumService::class)->accountToken(91),'originalPurchaseDate'=>now()->addDay()->getTimestampMs()]]as$extra)$this->assertContains($this->confirm($this->tx($extra))->status(),[409,422]);
        $this->assertFalse(User::find(42)->is_premium);Http::assertNothingSent();
    }
    public function test_legacy_receipt_restores_but_cannot_be_claimed_by_another_account():void {
        $tx=$this->tx(['originalPurchaseDate'=>strtotime('2026-01-01')*1000,'appAccountToken'=>null]);$this->fake($tx);$this->confirm($tx)->assertOk()->assertJsonPath('is_premium',true);
        Sanctum::actingAs(User::find(91));$this->confirm($tx)->assertConflict();$this->assertFalse(User::find(91)->is_premium);
    }
    public function test_unsigned_forged_or_untrusted_certificates_are_rejected():void {
        $tx=$this->tx();$signed=$this->signer->sign($tx);$parts=explode('.',$signed);$parts[1]=AppleSignedDataVerifier::base64url(json_encode($this->tx(['productId'=>'fake'])));
        $this->postJson('/api/premium/apple/confirm',['signed_transaction'=>implode('.',$parts)])->assertStatus(502);
        $other=new AppleSigningFixture();$this->postJson('/api/premium/apple/confirm',['signed_transaction'=>$other->sign($tx)])->assertStatus(502);
        $this->assertFalse(User::find(42)->is_premium);Http::assertNothingSent();
    }
    public function test_sync_and_notifications_recheck_live_state_and_remove_revoked_badge():void {
        $tx=$this->tx();$this->fake($tx);$this->confirm($tx)->assertOk();
        $revoked=$this->tx(['revocationDate'=>now()->getTimestampMs()]);$this->fake($revoked,5);
        $notification=$this->signer->sign(['notificationType'=>'REFUND','data'=>['bundleId'=>'com.duyonaPsyApp','environment'=>'Production','signedTransactionInfo'=>$this->signer->sign($revoked)]]);
        $this->postJson('/api/premium/apple/notifications',['signedPayload'=>$notification])->assertOk();
        $this->assertFalse(User::find(42)->is_premium);
        $this->postJson('/api/premium/apple/sync')->assertOk()->assertJsonPath('is_premium',false);
    }
    public function test_provider_failure_does_not_revoke_existing_access():void {
        $tx=$this->tx();$this->fake($tx);$this->confirm($tx)->assertOk();Http::swap(new \Illuminate\Http\Client\Factory());Http::fake(['*'=>Http::response([],503)]);
        $this->postJson('/api/premium/apple/sync')->assertStatus(502);$this->assertTrue(User::find(42)->is_premium);
    }
    public function test_grace_period_uses_signed_renewal_deadline_and_recovers_renewal():void {
        $tx=$this->tx(['expiresDate'=>now()->subMinute()->getTimestampMs()]);
        $renewal=$this->signer->sign(['originalTransactionId'=>$tx['originalTransactionId'],'environment'=>'Production','gracePeriodExpiresDate'=>now()->addDay()->getTimestampMs()]);
        Http::fake(['*'=>Http::response(['bundleId'=>'com.duyonaPsyApp','environment'=>'Production','data'=>[['lastTransactions'=>[['originalTransactionId'=>$tx['originalTransactionId'],'status'=>4,'signedTransactionInfo'=>$this->signer->sign($tx),'signedRenewalInfo'=>$renewal]]]]])]);
        $this->confirm($tx)->assertOk()->assertJsonPath('is_premium',true);
        $renewed=$this->tx(['expiresDate'=>now()->addMonths(2)->getTimestampMs()]);$this->fake($renewed);
        $this->postJson('/api/premium/apple/sync')->assertOk()->assertJsonPath('is_premium',true);
        $this->assertGreaterThan(now()->addMonth()->getTimestamp(),User::find(42)->premium_until->getTimestamp());
    }
    public function test_apple_test_notification_validates_signed_bundle_and_handles_no_transaction():void {
        $data=['notificationType'=>'TEST','data'=>['bundleId'=>'com.duyonaPsyApp','environment'=>'Production']];
        $this->postJson('/api/premium/apple/notifications',['signedPayload'=>$this->signer->sign($data)])->assertOk();
        $data['data']['bundleId']='another.app';$this->postJson('/api/premium/apple/notifications',['signedPayload'=>$this->signer->sign($data)])->assertUnprocessable();
        Http::assertNothingSent();
    }
    public function test_missing_keys_block_purchase_before_charging():void {
        config(['apple-premium.key_id'=>null]);$this->postJson('/api/premium/apple/start',['plan'=>'monthly'])->assertStatus(503);Http::assertNothingSent();
    }

    public function test_readable_file_without_an_apple_signing_key_blocks_purchase_before_charging(): void
    {
        config(['apple-premium.private_key_path' => $this->signer->rootFile]);

        $this->postJson('/api/premium/apple/start', ['plan' => 'monthly'])->assertServiceUnavailable();
        Http::assertNothingSent();
    }
}
