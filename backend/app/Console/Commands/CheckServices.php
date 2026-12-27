<?php

namespace App\Console\Commands;

use App\Services\WebPush;
use App\Support\StorageError;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use League\Flysystem\FilesystemException;
use RuntimeException;
use Throwable;

/** Essaie pour de vrai chaque service extérieur avec les réglages de backend/.env. */
class CheckServices extends Command
{
    protected $signature = 'nexus:check';

    protected $description = 'Vérifie la base, les fichiers, le temps réel, les notifications et les e-mails';

    public function handle(): int
    {
        $results = [
            $this->check('Base de données', fn () => DB::table('users')->count()),
            $this->check('Fichiers', $this->files(...)),
            $this->check('Temps réel', $this->realtime(...)),
            $this->check('Notifications', fn () => WebPush::fromConfig() ?? throw new RuntimeException(
                'Clés absentes ou fausses. Efface les valeurs de VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY, puis lance « npm run env ».'
            )),
            $this->check('E-mails', $this->mail(...)),
        ];

        return in_array(false, $results, true) ? self::FAILURE : self::SUCCESS;
    }

    private function check(string $name, callable $test): bool
    {
        try {
            $test();
            $this->line("<info>OK</info>     $name");

            return true;
        } catch (Throwable $error) {
            $reason = $error instanceof FilesystemException ? StorageError::help($error) : Str::limit($error->getMessage(), 300);
            $this->line("<error>ERREUR</error> $name : $reason");

            return false;
        }
    }

    private function files(): void
    {
        $path = 'attachments/test-'.Str::random(12).'.txt';
        Storage::put($path, 'Nexus');
        $content = Storage::get($path);
        Storage::delete($path);
        if ($content !== 'Nexus') {
            throw new RuntimeException('Le fichier relu est différent du fichier envoyé.');
        }
    }

    private function realtime(): void
    {
        $driver = Broadcast::driver();
        if (method_exists($driver, 'getPusher')) {
            $driver->getPusher()->getChannels();
        }
    }

    private function mail(): void
    {
        $transport = Mail::mailer()->getSymfonyTransport();
        if (method_exists($transport, 'start')) {
            $transport->start();
            $transport->stop();
        }
    }
}
