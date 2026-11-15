<?php

namespace App\Mail;

use App\Models\EmployeeDocumentRequest;
use App\Services\FileMalwareScanner;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class EmployeeDocumentReady extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public EmployeeDocumentRequest $documentRequest) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Your requested HR document is ready');
    }

    public function content(): Content
    {
        return new Content(markdown: 'mail.employee-document-ready');
    }

    public function attachments(): array
    {
        app(FileMalwareScanner::class)->assertStoredFileSafe($this->documentRequest->file_disk, $this->documentRequest->file_path, 'employee_document_email', target: $this->documentRequest);

        return [Attachment::fromStorageDisk($this->documentRequest->file_disk, $this->documentRequest->file_path)
            ->as($this->documentRequest->original_filename)->withMime($this->documentRequest->mime_type)];
    }
}
