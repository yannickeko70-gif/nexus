<?php

namespace Tests\Feature;

use App\Support\SafeHttp;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\Process\PhpExecutableFinder;
use Symfony\Component\Process\Process;
use Tests\TestCase;

/** De vraies requêtes, vers un petit serveur local que l'on fait passer pour un site public. */
class SafeHttpTest extends TestCase
{
    private const PORT = 8977;

    private static Process $server;

    private static string $file;

    public static function setUpBeforeClass(): void
    {
        self::$file = tempnam(sys_get_temp_dir(), 'site').'.php';
        file_put_contents(self::$file, <<<'PHP'
            <?php
            $path = strtok($_SERVER['REQUEST_URI'], '?');
            if ($path === '/hote') { echo $_SERVER['HTTP_HOST']; }
            elseif ($path === '/suite') { header('Location: /hote', true, 302); }
            elseif ($path === '/interne') { header('Location: http://interne.site.fr:8977/hote', true, 302); }
            elseif ($path === '/boucle') { header('Location: /boucle', true, 302); }
            elseif ($path === '/fichier') { header('Location: file:///etc/passwd', true, 302); }
            elseif ($path === '/gros') { echo str_repeat('a', 300000); }
            else { http_response_code(404); }
            PHP);
        self::$server = new Process([(new PhpExecutableFinder)->find(), '-S', '127.0.0.1:'.self::PORT, self::$file]);
        self::$server->start();
        for ($i = 0; $i < 50 && ! @fsockopen('127.0.0.1', self::PORT); $i++) {
            usleep(50000);
        }
    }

    public static function tearDownAfterClass(): void
    {
        self::$server->stop();
        @unlink(self::$file);
    }

    /** « site.fr » est traité comme public ; tout le reste suit les vraies règles. */
    private function http(): SafeHttp
    {
        return new class extends SafeHttp
        {
            protected function allowsPort(int $port): bool
            {
                return $port === 8977;
            }

            protected function resolve(string $host): array
            {
                return $host === 'site.fr' ? ['127.0.0.1'] : ['127.0.0.2'];
            }

            protected function isPublic(string $ip): bool
            {
                return $ip === '127.0.0.1' || parent::isPublic($ip);
            }
        };
    }

    private function page(string $path, int $max = 100000): ?array
    {
        return $this->http()->get('http://site.fr:'.self::PORT.$path, $max);
    }

    public function test_page_et_redirection(): void
    {
        $this->assertSame('site.fr:8977', $this->page('/hote')['body']);
        $this->assertSame('http://site.fr:8977/hote', $this->page('/suite')['url']);
        $this->assertNull($this->page('/absent'));
    }

    public function test_une_redirection_ne_mene_pas_a_l_interieur(): void
    {
        $this->assertNull($this->page('/interne'));
        $this->assertNull($this->page('/fichier'));
        $this->assertNull($this->page('/boucle'));
    }

    public function test_taille_limitee(): void
    {
        $page = $this->page('/gros', 1000);
        $this->assertSame(1000, strlen($page['body']));
        $this->assertFalse($page['complete']);
    }

    #[DataProvider('refused')]
    public function test_adresses_refusees(string $url, string $ip = '93.184.216.34'): void
    {
        $http = new class($ip) extends SafeHttp
        {
            public function __construct(private string $ip) {}

            protected function resolve(string $host): array
            {
                return [$this->ip];
            }
        };
        $target = new \ReflectionMethod(SafeHttp::class, 'target');
        $this->assertNull($target->invoke($http, $url));
        $this->assertNotNull($target->invoke(new class extends SafeHttp
        {
            protected function resolve(string $host): array
            {
                return ['93.184.216.34'];
            }
        }, 'https://exemple.fr/page'));
    }

    public static function refused(): array
    {
        return [
            ['http://127.0.0.1/'], ['http://2130706433/'], ['http://0x7f.1/'], ['http://[::1]/'], ['http://localhost/'],
            ['ftp://exemple.fr/'], ['file:///etc/passwd'], ['https://exemple.fr:8080/'], ['https://moi:secret@exemple.fr/'],
            ['https://exemple.fr/', '127.0.0.1'], ['https://exemple.fr/', '10.0.0.8'], ['https://exemple.fr/', '192.168.1.1'],
            ['https://exemple.fr/', '169.254.169.254'], ['https://exemple.fr/', '100.64.0.1'], ['https://exemple.fr/', '0.0.0.0'], ['https://exemple.fr/', '224.0.0.1'],
        ];
    }
}
