<?php

namespace App\Support;

use Aws\Exception\AwsException;
use Throwable;

class StorageError
{
    private const HELP = [
        'NoSuchBucket' => 'Le bucket n\'existe pas : recrée-le dans Supabase, ou corrige STORAGE_BUCKET.',
        'InvalidAccessKeyId' => 'La clé d\'accès n\'existe plus : crée-en une nouvelle, puis remplace STORAGE_KEY et STORAGE_SECRET.',
        'SignatureDoesNotMatch' => 'STORAGE_SECRET ne correspond pas à STORAGE_KEY, ou STORAGE_REGION est fausse.',
        'AccessDenied' => 'Accès refusé : vérifie la clé d\'accès S3 et STORAGE_REGION.',
        'connexion' => 'Supabase est injoignable : vérifie STORAGE_ENDPOINT, et les certificats de php.ini sur ton ordinateur.',
    ];

    /** Motif renvoyé par le stockage, par exemple « NoSuchBucket ». */
    public static function code(Throwable $error): string
    {
        for ($cause = $error; $cause; $cause = $cause->getPrevious()) {
            if ($cause instanceof AwsException) {
                return $cause->getAwsErrorCode() ?: 'connexion';
            }
        }

        return 'configuration';
    }

    public static function help(Throwable $error): string
    {
        $code = self::code($error);

        return "$code. ".(self::HELP[$code] ?? $error->getMessage());
    }
}
