<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;
use Illuminate\Mail\MailManager;
use Symfony\Component\Mailer\Transport\Smtp\EsmtpTransport;
use Symfony\Component\Mailer\Transport\Smtp\Stream\SocketStream;

class MailServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->extend('mail.manager', function (MailManager $manager) {
            return new class($this->app) extends MailManager {
                protected function createSmtpTransport(array $config): EsmtpTransport
                {
                    $transport = parent::createSmtpTransport($config);

                    $stream = $transport->getStream();
                    if ($stream instanceof SocketStream) {
                        $stream->setStreamOptions([
                            'ssl' => [
                                'allow_self_signed' => true,
                                'verify_peer' => false,
                                'verify_peer_name' => false,
                            ],
                        ]);
                    }

                    return $transport;
                }
            };
        });
    }
}
