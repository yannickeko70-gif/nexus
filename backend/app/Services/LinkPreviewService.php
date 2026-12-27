<?php

namespace App\Services;

use App\Models\LinkPreview;
use App\Models\Message;
use App\Support\SafeHttp;
use DOMDocument;
use DOMXPath;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/** Titre, description et image d'un site partagé dans un message. */
class LinkPreviewService
{
    private const PAGE_BYTES = 600 * 1024;

    private const IMAGE_BYTES = 1024 * 1024;

    private const IMAGES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'];

    public function __construct(private SafeHttp $http) {}

    /** Première adresse web d'un texte, sans la ponctuation qui la suit. */
    public static function firstUrl(?string $text): ?string
    {
        if (! preg_match('~https?://[^\s<>"]+~i', (string) $text, $match)) {
            return null;
        }

        $url = rtrim($match[0], '.,;:!?»\'');

        // « (voir https://site.fr/page) » : la parenthèse fermante n'appartient pas à l'adresse.
        return str_ends_with($url, ')') && ! str_contains($url, '(') ? substr($url, 0, -1) : $url;
    }

    public function create(Message $message): ?LinkPreview
    {
        $url = self::firstUrl($message->body);
        $page = $url && strlen($url) <= 2000 ? $this->http->get($url, self::PAGE_BYTES) : null;
        if (! $page || ! str_contains($page['type'], 'html')) {
            return null;
        }

        $data = $this->read($page['body'], $page['type']);
        if ($data['title'] === null) {
            return null;
        }

        [$path, $mime] = $this->image($message, $data['image'], $page['url']);

        // Deux demandes au même instant : une seule est gardée.
        $preview = LinkPreview::createOrFirst(['message_id' => $message->id], [
            'url' => $url,
            'site' => $data['site'] ?? Str::limit(preg_replace('/^www\./', '', parse_url($page['url'], PHP_URL_HOST)), 90),
            'title' => $data['title'],
            'description' => $data['description'],
            'image_path' => $path,
            'image_mime' => $mime,
        ]);
        if ($path && $preview->image_path !== $path) {
            Storage::delete($path);
        }

        return $preview;
    }

    public function forget(Message $message): void
    {
        $preview = $message->linkPreview()->first();
        $preview?->delete();
        if ($preview?->image_path) {
            Storage::delete($preview->image_path);
        }
    }

    /** @return array{title: ?string, description: ?string, site: ?string, image: ?string} */
    private function read(string $html, string $type): array
    {
        $charset = preg_match('/charset=["\']?([\w-]+)/i', $type, $match) || preg_match('/<meta[^>]+charset=["\']?([\w-]+)/i', $html, $match)
            ? $match[1]
            : 'UTF-8';
        $html = @iconv($charset, 'UTF-8//IGNORE', $html) ?: mb_scrub($html, 'UTF-8');

        $document = new DOMDocument;
        $previous = libxml_use_internal_errors(true);
        $document->loadHTML('<?xml encoding="UTF-8">'.$html, LIBXML_NONET);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);
        $xpath = new DOMXPath($document);

        $meta = [];
        foreach ($xpath->query('//meta[@content]') as $tag) {
            $name = strtolower($tag->getAttribute('property') ?: $tag->getAttribute('name'));
            $value = trim(preg_replace('/\s+/u', ' ', $tag->getAttribute('content')) ?? '');
            if ($name !== '' && $value !== '') {
                $meta[$name] ??= $value;
            }
        }
        $first = function (int $limit, ?string ...$values): ?string {
            foreach ($values as $value) {
                if (filled($value)) {
                    return mb_strimwidth($value, 0, $limit, '…', 'UTF-8');
                }
            }

            return null;
        };
        $title = trim(preg_replace('/\s+/u', ' ', $xpath->query('//title')->item(0)?->textContent ?? '') ?? '');

        return [
            'title' => $first(160, $meta['og:title'] ?? null, $meta['twitter:title'] ?? null, $title),
            'description' => $first(240, $meta['og:description'] ?? null, $meta['twitter:description'] ?? null, $meta['description'] ?? null),
            'site' => $first(90, $meta['og:site_name'] ?? null),
            'image' => $meta['og:image'] ?? $meta['og:image:url'] ?? $meta['twitter:image'] ?? null,
        ];
    }

    /**
     * L'image est copiée chez nous : afficher un message ne doit pas révéler l'adresse IP des membres au site.
     *
     * @return array{0: ?string, 1: ?string}
     */
    private function image(Message $message, ?string $image, string $pageUrl): array
    {
        $file = $image ? $this->http->get($this->absolute($image, $pageUrl), self::IMAGE_BYTES) : null;
        $size = $file && $file['complete'] ? @getimagesizefromstring($file['body']) : false;
        $extension = self::IMAGES[$size['mime'] ?? ''] ?? null;
        if (! $extension) {
            return [null, null];
        }

        $path = "attachments/{$message->conversation_id}/lien-".Str::random(40).".$extension";
        Storage::put($path, $file['body']);

        return [$path, $size['mime']];
    }

    private function absolute(string $path, string $page): string
    {
        if (preg_match('~^https?://~i', $path)) {
            return $path;
        }
        $parts = parse_url($page);
        if (str_starts_with($path, '//')) {
            return "{$parts['scheme']}:$path";
        }
        $folder = str_starts_with($path, '/') ? '' : preg_replace('~/[^/]*$~', '/', $parts['path'] ?? '/');

        return "{$parts['scheme']}://{$parts['host']}".$folder.$path;
    }
}
