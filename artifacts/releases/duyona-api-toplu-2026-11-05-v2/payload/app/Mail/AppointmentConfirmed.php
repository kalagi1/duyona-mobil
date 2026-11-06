<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class AppointmentConfirmed extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public string $userName,
        public string $psychologistName,
        public string $date,
        public string $time,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Randevunuz Onaylandı — Duyona',
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.appointment-confirmed',
        );
    }
}
