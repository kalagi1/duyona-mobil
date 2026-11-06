<?php
namespace Tests\Support;
use App\Services\AppleSignedDataVerifier;
class AppleSigningFixture
{
    public string $rootFile;
    public string $privateFile;
    public array $certs;
    private $leafKey;
    private string $dir;
    public function __construct()
    {
        $this->dir = sys_get_temp_dir().'/apple-test-'.bin2hex(random_bytes(8)); mkdir($this->dir,0700); putenv('RANDFILE='.$this->dir.'/rand');
        $config = $this->dir.'/openssl.cnf';
        file_put_contents($config,"RANDFILE=".$this->dir."/rand\n[req]\ndistinguished_name=dn\n[dn]\n[root]\nbasicConstraints=critical,CA:true,pathlen:2\nkeyUsage=critical,keyCertSign,cRLSign\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid:always\n[intermediate]\nbasicConstraints=critical,CA:true,pathlen:0\nkeyUsage=critical,keyCertSign,cRLSign\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid:always\n1.2.840.113635.100.6.2.1=ASN1:NULL\n[leaf]\nbasicConstraints=critical,CA:false\nkeyUsage=critical,digitalSignature\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid:always\n1.2.840.113635.100.6.11.1=ASN1:NULL\n");
        $keys=[];$certs=[];
        foreach (['root','intermediate','leaf'] as $i=>$name) {
            $key=openssl_pkey_new(['private_key_type'=>OPENSSL_KEYTYPE_EC,'curve_name'=>'prime256v1','config'=>$config]);
            $csr=openssl_csr_new(['commonName'=>'Fixture '.$name,'countryName'=>'TR','organizationName'=>'Test'],$key,['digest_alg'=>'sha256','config'=>$config]);
            $cert=openssl_csr_sign($csr,$i ? $certs[$i-1] : null,$i ? $keys[$i-1] : $key,30,['digest_alg'=>'sha256','x509_extensions'=>$name,'config'=>$config],$i+1);
            if (!$cert) throw new \RuntimeException('Test certificate generation failed.');
            $keys[]=$key;$certs[]=$cert;
        }
        $pem=[];foreach ($certs as $cert) {openssl_x509_export($cert,$value);$pem[]=$value;}
        $this->rootFile=$this->dir.'/root.pem';file_put_contents($this->rootFile,$pem[0]);
        $this->privateFile=$this->dir.'/key.p8';openssl_pkey_export($keys[2],$private);file_put_contents($this->privateFile,$private);
        $this->certs=array_reverse(array_map(fn($value)=>preg_replace('/-----[^-]+-----|\s/','',$value),$pem));$this->leafKey=$keys[2];
    }
    public function sign(array $data): string
    {
        $header=AppleSignedDataVerifier::base64url(json_encode(['alg'=>'ES256','x5c'=>$this->certs]));
        $payload=AppleSignedDataVerifier::base64url(json_encode(['signedDate'=>(int)floor(microtime(true)*1000),...$data]));
        openssl_sign($header.'.'.$payload,$signature,$this->leafKey,OPENSSL_ALGO_SHA256);
        return $header.'.'.$payload.'.'.AppleSignedDataVerifier::base64url(AppleSignedDataVerifier::rawSignature($signature));
    }
    public function __destruct() { foreach(glob($this->dir.'/*') as $path)@unlink($path);@rmdir($this->dir); }
}
