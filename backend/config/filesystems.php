<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Default Filesystem Disk
    |--------------------------------------------------------------------------
    |
    | Here you may specify the default filesystem disk that should be used
    | by the framework. The "local" disk, as well as a variety of cloud
    | based disks are available to your application for file storage.
    |
    */

    'default' => env('FILESYSTEM_DISK', 'local'),

    /*
    |--------------------------------------------------------------------------
    | Filesystem Disks
    |--------------------------------------------------------------------------
    |
    | Below you may configure as many filesystem disks as necessary, and you
    | may even configure multiple disks for the same driver. Examples for
    | most supported storage drivers are configured here for reference.
    |
    | Supported drivers: "local", "ftp", "sftp", "s3"
    |
    */

    'disks' => [

        'local' => [
            'driver' => 'local',
            'root' => storage_path('app/private'),
            'serve' => false,
            'throw' => false,
            'report' => false,
        ],

        'public' => [
            'driver' => 'local',
            'root' => storage_path('app/public'),
            'url' => rtrim(env('APP_URL', 'http://localhost'), '/').'/storage',
            'visibility' => 'public',
            'throw' => false,
            'report' => false,
        ],

        // Supabase Storage, ou tout autre stockage compatible S3.
        's3' => [
            // Le pilote S3 de Laravel, sans ce que Supabase ne gère pas (voir AppServiceProvider).
            'driver' => 'supabase',
            'key' => env('STORAGE_KEY'),
            'secret' => env('STORAGE_SECRET'),
            'region' => env('STORAGE_REGION'),
            'bucket' => env('STORAGE_BUCKET', 'palabre'),
            'endpoint' => env('STORAGE_ENDPOINT'),
            'use_path_style_endpoint' => true,
            // Supabase ne connaît pas les sommes de contrôle ajoutées d'office par le SDK d'Amazon.
            'request_checksum_calculation' => 'when_required',
            'response_checksum_validation' => 'when_required',
            // Un fichier mal enregistré doit annuler l'envoi du message, pas passer inaperçu.
            'throw' => true,
        ],

    ],

    /*
    |--------------------------------------------------------------------------
    | Symbolic Links
    |--------------------------------------------------------------------------
    |
    | Here you may configure the symbolic links that will be created when the
    | `storage:link` Artisan command is executed. The array keys should be
    | the locations of the links and the values should be their targets.
    |
    */

    'links' => [
        public_path('storage') => storage_path('app/public'),
    ],

];
