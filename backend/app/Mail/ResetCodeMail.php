<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

class ResetCodeMail extends Mailable
{
    public function __construct(public string $name, public string $code, public int $minutes) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: __(':code est ton code Nexus', ['code' => $this->code]));
    }

    public function content(): Content
    {
        return new Content(view: 'mail.reset-code', text: 'mail.reset-code-text');
    }
}
