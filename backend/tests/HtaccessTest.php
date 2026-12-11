<?php

declare(strict_types=1);

namespace KontrolaTiketu\Test;

use PHPUnit\Framework\TestCase;

/**
 * Pravidla webu, na kterých závisí aplikace. Apache se v testech spustit nedá, tak se hlídá
 * aspoň to, že v souboru jsou — jejich skutečné chování se ověří po nasazení (docs/backend.md).
 */
final class HtaccessTest extends TestCase
{
    private static function htaccess(): string
    {
        return Fixtury::soubor('public/.htaccess');
    }

    public function testJsonJdeVenJakoTextPlain(): void
    {
        // S application/json by Capacitor odpověď rozparsoval a aplikace by neověřila hash.
        self::assertMatchesRegularExpression('/AddType "text\/plain; charset=utf-8" \.json/', self::htaccess());
        self::assertDoesNotMatchRegularExpression('/AddType\s+"?application\/json/', self::htaccess());
    }

    public function testVenPoustiJenBalikyARobots(): void
    {
        self::assertStringContainsString('RewriteRule ^(robots\.txt|v1/[a-z0-9-]+\.json)$ - [L]', self::htaccess());
        self::assertStringContainsString('RewriteRule ^ - [F]', self::htaccess());
        self::assertStringContainsString('Options -Indexes', self::htaccess());
    }

    public function testWebovaVerzePoustiJenIndexASouborySHashem(): void
    {
        $pravidla = self::htaccess();
        self::assertStringContainsString('DirectoryIndex index.html', $pravidla);
        if (preg_match('/^\s*RewriteRule (\^\(\|index\S*) - \[L\]$/m', $pravidla, $shoda) !== 1) {
            self::fail('pravidlo pro webovou verzi chybí');
        }
        $vzor = '#' . $shoda[1] . '#';

        foreach (['', 'index.html', 'favicon.ico', 'main-SSH72D3B.js', 'chunk-C-Fsdvsj.js', 'styles-D7GLIGOD.css'] as $cesta) {
            self::assertSame(1, preg_match($vzor, $cesta), "„{$cesta}“ má jít ven");
        }
        foreach (['index.php', 'main.js', 'chunk-abc.js.map', '../config/x.js', 'var/tik.log', 'cron/', 'jiny-abc.js', 'v1/', 'v1/index.html'] as $cesta) {
            self::assertSame(0, preg_match($vzor, $cesta), "„{$cesta}“ ven nesmí");
        }
    }

    public function testWebovaVerzeMaPrisnouCsp(): void
    {
        if (preg_match('/<FilesMatch "\^index\\\\\.html\$">(.*?)<\/FilesMatch>/s', self::htaccess(), $blok) !== 1) {
            self::fail('hlavičky pro index.html chybí');
        }
        if (preg_match('/Content-Security-Policy "([^"]+)"/', $blok[1], $csp) !== 1) {
            self::fail('CSP chybí');
        }
        $smernice = [];
        foreach (explode(';', $csp[1]) as $s) {
            $casti = preg_split('/\s+/', trim($s)) ?: [];
            $smernice[(string) array_shift($casti)] = $casti;
        }
        // Skripty a dotazy jen z vlastní domény: čísla tiketu nemá kam odejít a cizí kód nenaběhne.
        self::assertSame(["'none'"], $smernice['default-src'] ?? null);
        self::assertSame(["'self'"], $smernice['script-src'] ?? null);
        self::assertSame(["'self'"], $smernice['connect-src'] ?? null);
        self::assertSame(["'none'"], $smernice['form-action'] ?? null);
        self::assertSame(["'none'"], $smernice['frame-ancestors'] ?? null);
        self::assertStringNotContainsString('http', $csp[1]);
        // Ani mezipaměť, ani back/forward cache: zkontrolovaný tiket se nemá vrátit tlačítkem Zpět.
        self::assertStringContainsString('Header set Cache-Control "no-store"', $blok[1]);
        self::assertStringContainsString('camera=()', $blok[1]);
    }

    public function testJedinePhpJeSpoustecCronuPodTajnymJmenem(): void
    {
        $pravidla = self::htaccess();
        self::assertStringContainsString("RewriteCond %{REQUEST_FILENAME} -f\n    RewriteRule ^cron/[0-9a-f]{32}\\.php$ - [L]", $pravidla);
        $bezKomentaru = (string) preg_replace('/^\\s*#.*$/m', '', $pravidla);
        self::assertSame(1, preg_match_all('/php/i', $bezKomentaru), 'jiné PHP ven nesmí');
        self::assertSame([], glob(Fixtury::KOREN . '/public/cron/*') ?: [], 'tajné jméno do gitu nepatří');
    }

    public function testDocasneSouboryPublikaceVenNesmi(): void
    {
        self::assertMatchesRegularExpression('/<FilesMatch "\^\\\\\.">\s*Require all denied/', self::htaccess());
    }

    public function testJsonSeNeukladaDoMezipameti(): void
    {
        // Nový balík aplikace pozná podle hashe v manifestu; starý manifest z mezipaměti by ho skryl.
        self::assertMatchesRegularExpression('/<FilesMatch "\\\\.json\$">.*Header set Cache-Control "no-cache".*Header unset Expires.*<\/FilesMatch>/s', self::htaccess());
    }

    public function testNeposilaCookies(): void
    {
        self::assertStringContainsString('Header always unset Set-Cookie', self::htaccess());
    }

    public function testVyhledavaceNemajCoIndexovat(): void
    {
        self::assertSame("User-agent: *\nDisallow: /\n", Fixtury::soubor('public/robots.txt'));
    }
}
