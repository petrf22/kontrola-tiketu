<?php

declare(strict_types=1);

namespace KontrolaTiketu\Test;

use KontrolaTiketu\Archiv;
use KontrolaTiketu\ChybejiciTahy;
use KontrolaTiketu\Databaze;
use KontrolaTiketu\Json;
use KontrolaTiketu\Konfigurace;
use KontrolaTiketu\Model;
use KontrolaTiketu\Obdobi;
use KontrolaTiketu\Preparsovani;
use KontrolaTiketu\Publikace;
use PHPUnit\Framework\TestCase;

/**
 * Díry se hledají nad skutečnými tahy z fixtur (týdny 2026-36 a 37). Ty jsou úplné, takže díru
 * vyrobí odebrání tahu.
 *
 * @phpstan-import-type Tah from Model
 */
final class ChybejiciTahyTest extends TestCase
{
    use DocasnyAdresar;

    /** @var list<Tah> */
    private array $tahy;
    private Konfigurace $konfigurace;

    protected function setUp(): void
    {
        $vysledek = Preparsovani::zArchivu(
            new Archiv(Fixtury::LISTINY),
            Model::HRY,
            Obdobi::parsujTyden('2026-35'),
            Obdobi::parsujTyden('2026-37'),
        );
        $this->tahy = $vysledek['tahy'];
        $this->konfigurace = Konfigurace::nacti();
    }

    /**
     * @param list<array{hra: string, datum: string}> $bezLosovani
     * @return list<array{hra: string, datum: string}>
     */
    private function diry(array $bezLosovani = [], string ...$odebrat): array
    {
        $tahy = array_values(array_filter(
            $this->tahy,
            static fn (array $t): bool => !in_array("{$t['hra']} {$t['datum']}", $odebrat, true),
        ));
        return ChybejiciTahy::najdi($tahy, $this->konfigurace->rozvrh, $bezLosovani);
    }

    public function testUplneTahyNemajiDiru(): void
    {
        self::assertSame([], $this->diry());
    }

    public function testChybejiciTahUprostredJeDira(): void
    {
        self::assertSame(
            [['hra' => 'eurojackpot', 'datum' => '2026-09-04']],
            $this->diry([], 'eurojackpot 2026-09-04'),
        );
    }

    public function testChybejiciPosledniTahDirouNeni(): void
    {
        // Za posledním známým tahem chybějící losování pozná aplikace sama.
        self::assertSame([], $this->diry([], 'euromiliony 2026-09-12'));
    }

    public function testZruseneLosovaniDirouNeni(): void
    {
        self::assertSame([], $this->diry([['hra' => 'sportka', 'datum' => '2026-09-04']], 'sportka 2026-09-04'));
    }

    public function testLosovaniMimoRozvrhDiruNezpusobi(): void
    {
        // Sportka se v archivu jednou losovala v úterý. Takový tah je navíc, nic nechybí.
        $sportka = array_values(array_filter($this->tahy, static fn (array $t): bool => $t['hra'] === 'sportka'))[0];
        $navic = [...$this->tahy, [...$sportka, 'datum' => '2026-09-08', 'den' => 'ut']];
        self::assertSame([], ChybejiciTahy::najdi($navic, $this->konfigurace->rozvrh, []));
    }

    public function testOknoSahaOsmTydnuPredPosledniTah(): void
    {
        $prvni = array_values(array_filter($this->tahy, static fn (array $t): bool => $t['hra'] === 'eurojackpot'))[0];
        $stary = [...$prvni, 'datum' => '2026-06-02'];
        $diry = ChybejiciTahy::najdi([$stary, ...$this->tahy], $this->konfigurace->rozvrh, []);
        $eurojackpot = array_column(array_filter($diry, static fn (array $d): bool => $d['hra'] === 'eurojackpot'), 'datum');
        // Poslední tah 8. 9., okno od 14. 7.: červen ani začátek července se nehlásí.
        self::assertSame('2026-07-14', $eurojackpot[0]);
        self::assertSame('2026-08-28', $eurojackpot[count($eurojackpot) - 1]);
    }

    public function testBezLosovaniVKonfiguraciJdePrecist(): void
    {
        self::assertSame([], array_filter(
            ChybejiciTahy::nactiBezLosovani($this->konfigurace->bezLosovani),
            static fn (array $z): bool => !in_array($z['hra'], Model::HRY, true),
        ));
    }

    public function testPublikaceDiruZapiseDoBalikuRoku(): void
    {
        $koren = $this->docasny();
        $vychozi = require Konfigurace::KOREN . '/config/konfigurace.php';
        self::assertIsArray($vychozi);
        $k = Konfigurace::zPole([...$vychozi, 'databaze' => "{$koren}/stav.sqlite", 'verejne' => "{$koren}/v1"]);
        $db = Databaze::otevri($k->databaze);
        $ted = new \DateTimeImmutable('2026-09-14 10:00');

        $bezTahu = array_values(array_filter($this->tahy, static fn (array $t): bool => "{$t['hra']} {$t['datum']}" !== 'sportka 2026-09-04'));
        $db->ulozTahy($bezTahu, $ted);
        Publikace::publikuj($db, $k, $ted);
        $balik = Json::cti((string) file_get_contents("{$koren}/v1/2026.json"));
        self::assertIsArray($balik);
        self::assertSame([['hra' => 'sportka', 'datum' => '2026-09-04']], $balik['chybejiciTahy'] ?? null);

        // Doplněný tah díru zavře a klíč z balíku zmizí.
        $db->ulozTahy($this->tahy, $ted);
        Publikace::publikuj($db, $k, $ted);
        $balik = Json::cti((string) file_get_contents("{$koren}/v1/2026.json"));
        self::assertIsArray($balik);
        self::assertArrayNotHasKey('chybejiciTahy', $balik);
    }
}
