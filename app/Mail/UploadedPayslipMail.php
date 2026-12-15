<?php

namespace App\Mail;

use App\Services\PayslipPdfService;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

class UploadedPayslipMail extends Mailable
{
    public function __construct(
        private string $employeeName,
        private string $path,
        private string $filename,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Your Divertex payslip');
    }

    public function content(): Content
    {
        return new Content(view: 'emails.payslip', with: [
            'companyName' => PayslipPdfService::COMPANY_NAME,
            'employeeName' => $this->employeeName,
        ]);
    }

    public function attachments(): array
    {
        return [Attachment::fromStorageDisk('local', $this->path)->as($this->filename)->withMime('application/pdf')];
    }
}
