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

    public function testStaraDiraNezmiziUplynutimCasu(): void
    {
        // Díra z června zůstává, i když od ní poslední tah 8. 9. dělí přes dva měsíce —
        // zmizet smí, až se tah doplní nebo se losování zapíše jako zrušené.
        $prvni = array_values(array_filter($this->tahy, static fn (array $t): bool => $t['hra'] === 'eurojackpot'))[0];
        $stary = [...$prvni, 'datum' => '2026-06-02'];
        $diry = ChybejiciTahy::najdi([$stary, ...$this->tahy], $this->konfigurace->rozvrh, []);
        $eurojackpot = array_column(array_filter($diry, static fn (array $d): bool => $d['hra'] === 'eurojackpot'), 'datum');
        self::assertSame('2026-06-05', $eurojackpot[0]);
        self::assertSame('2026-08-28', $eurojackpot[count($eurojackpot) - 1]);
        self::assertCount(25, $eurojackpot);
    }

    public function testPredPlatnostiRozvrhuDiryNehleda(): void
    {
        // Březen 2015: Sportka se losovala jen ve středu a v neděli. Pátek 6. 3. díra není.
        $vysledek = Preparsovani::zArchivu(
            new Archiv(Fixtury::LISTINY),
            ['sportka'],
            Obdobi::parsujTyden('2015-10'),
            Obdobi::parsujTyden('2015-10'),
        );
        self::assertCount(2, $vysledek['tahy']);
        self::assertSame([], ChybejiciTahy::najdi($vysledek['tahy'], $this->konfigurace->rozvrh, []));

        // Eurojackpot losuje v úterý až od 29. 3. 2022 — dřív úterý bez tahu díra není.
        $ej = array_values(array_filter($this->tahy, static fn (array $t): bool => $t['hra'] === 'eurojackpot'))[0];
        $patky = [[...$ej, 'datum' => '2022-03-18'], [...$ej, 'datum' => '2022-03-25']];
        self::assertSame([], ChybejiciTahy::najdi($patky, $this->konfigurace->rozvrh, []));
    }

    public function testBezLosovaniVKonfiguraciJdePrecist(): void
    {
        self::assertSame([], array_filter(
            ChybejiciTahy::nactiBezLosovani($this->konfigurace->bezLosovani),
            static fn (array $z): bool => !in_array($z['hra'], Model::HRY, true),
        ));
    }

    public function testMimoradnaLosovaniVKonfiguraciJsouMimoRozvrh(): void
    {
        // Zápis pravidelného dne by ho běžným tiketům ubral.
        $dny = [1 => 'po', 'ut', 'st', 'ct', 'pa', 'so', 'ne'];
        $mimoradna = ChybejiciTahy::nactiMimoradna($this->konfigurace->mimoradnaLosovani);
        self::assertNotSame([], $mimoradna);
        foreach ($mimoradna as $m) {
            $den = $dny[(int) (new \DateTimeImmutable($m['datum']))->format('N')];
            self::assertNotContains($den, $this->konfigurace->rozvrh[$m['hra']]['dny'], "{$m['hra']} {$m['datum']}");
        }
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
        // Balík s dírou nesmí přijmout aplikace, která díry nezná.
        self::assertSame(Model::VERZE_FORMATU_S_DIRAMI, $balik['verzeFormatu']);

        // Doplněný tah díru zavře a klíč z balíku zmizí.
        $db->ulozTahy($this->tahy, $ted);
        Publikace::publikuj($db, $k, $ted);
        $balik = Json::cti((string) file_get_contents("{$koren}/v1/2026.json"));
        self::assertIsArray($balik);
        self::assertArrayNotHasKey('chybejiciTahy', $balik);
        self::assertSame(Model::VERZE_FORMATU, $balik['verzeFormatu']);
    }

    /** @return array{0: Konfigurace, 1: Databaze, 2: string} */
    private function publikace(string $bezLosovani = '[]', string $mimoradna = '[]'): array
    {
        $koren = $this->docasny();
        $vychozi = require Konfigurace::KOREN . '/config/konfigurace.php';
        self::assertIsArray($vychozi);
        file_put_contents("{$koren}/bez-losovani.json", "{\"bezLosovani\": {$bezLosovani}}");
        file_put_contents("{$koren}/mimoradna-losovani.json", "{\"mimoradnaLosovani\": {$mimoradna}}");
        $k = Konfigurace::zPole([
            ...$vychozi,
            'mimoradnaLosovani' => "{$koren}/mimoradna-losovani.json",
            'databaze' => "{$koren}/stav.sqlite",
            'verejne' => "{$koren}/v1",
            'bezLosovani' => "{$koren}/bez-losovani.json",
        ]);
        return [$k, Databaze::otevri($k->databaze), $koren];
    }

    public function testDiraNaKonciProsinceJdeDoBalikuStarehoRoku(): void
    {
        // Eurojackpot: pátek 25. 12. 2026 je, úterý 29. 12. chybí, pátek 1. 1. 2027 už je.
        [$k, $db, $koren] = $this->publikace();
        $ej = array_values(array_filter($this->tahy, static fn (array $t): bool => $t['hra'] === 'eurojackpot'))[0];
        $ted = new \DateTimeImmutable('2027-01-04 10:00');
        $db->ulozTahy([
            [...$ej, 'datum' => '2026-12-25', 'den' => 'pa', 'sazkovyTyden' => ['rok' => 2026, 'tyden' => 52]],
            [...$ej, 'datum' => '2027-01-01', 'den' => 'pa', 'sazkovyTyden' => ['rok' => 2026, 'tyden' => 53]],
        ], $ted);
        Publikace::publikuj($db, $k, $ted);
        $stary = Json::cti((string) file_get_contents("{$koren}/v1/2026.json"));
        $novy = Json::cti((string) file_get_contents("{$koren}/v1/2027.json"));
        self::assertIsArray($stary);
        self::assertIsArray($novy);
        self::assertSame([['hra' => 'eurojackpot', 'datum' => '2026-12-29']], $stary['chybejiciTahy'] ?? null);
        self::assertArrayNotHasKey('chybejiciTahy', $novy);
    }

    public function testZruseneLosovaniJdeDoBalikuSvehoRoku(): void
    {
        [$k, $db, $koren] = $this->publikace('[{"hra": "sportka", "datum": "2026-09-04", "duvod": "test"}]');
        $ted = new \DateTimeImmutable('2026-09-14 10:00');
        $bezTahu = array_values(array_filter($this->tahy, static fn (array $t): bool => "{$t['hra']} {$t['datum']}" !== 'sportka 2026-09-04'));
        $db->ulozTahy($bezTahu, $ted);
        Publikace::publikuj($db, $k, $ted);
        $balik = Json::cti((string) file_get_contents("{$koren}/v1/2026.json"));
        self::assertIsArray($balik);
        self::assertArrayNotHasKey('chybejiciTahy', $balik);
        self::assertSame([['hra' => 'sportka', 'datum' => '2026-09-04']], $balik['zrusenaLosovani'] ?? null);
        // Zrušené losování verzi formátu nezvedá: starší aplikace klíč jen přeskočí.
        self::assertSame(Model::VERZE_FORMATU, $balik['verzeFormatu']);
    }

    public function testMimoradneLosovaniJdeDoBalikuSvehoRokuIPredTahem(): void
    {
        [$k, $db, $koren] = $this->publikace('[]', '[{"hra": "sportka", "datum": "2026-12-31"}, {"hra": "sportka", "datum": "2024-12-24"}]');
        $ted = new \DateTimeImmutable('2026-09-14 10:00');
        $db->ulozTahy($this->tahy, $ted);
        Publikace::publikuj($db, $k, $ted);
        $balik = Json::cti((string) file_get_contents("{$koren}/v1/2026.json"));
        self::assertIsArray($balik);
        self::assertSame([['hra' => 'sportka', 'datum' => '2026-12-31']], $balik['mimoradnaLosovani'] ?? null);
        self::assertArrayNotHasKey('chybejiciTahy', $balik);
        self::assertSame(Model::VERZE_FORMATU, $balik['verzeFormatu']);
    }
}
