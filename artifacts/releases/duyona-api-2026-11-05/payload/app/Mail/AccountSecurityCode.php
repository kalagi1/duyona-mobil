<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

class AccountSecurityCode extends Mailable
{
    public function __construct(public string $code, public string $purpose) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Duyona hesap güvenliği doğrulama kodu');
    }

    public function content(): Content
    {
        return new Content(view: 'emails.account-security-code');
    }
}
