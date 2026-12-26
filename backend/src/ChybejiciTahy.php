<?php

declare(strict_types=1);

namespace KontrolaTiketu;

/**
 * Díry v tazích: losování podle rozvrhu, které v datech chybí, ačkoliv pozdější tah téže hry už je.
 *
 * Bez nich by aplikace chybějící tah nepoznala. Papírový tiket na dvě slosování by vyhodnotila
 * proti dalšímu tahu, který má, a mohla by ukázat konečné „nevyhrál“, přestože jedno jeho
 * slosování nikdy nezkontrolovala. Chybějící tah za posledním známým aplikace pozná sama, ten
 * sem proto nepatří.
 *
 * Hledá se od dne, odkdy platí dnešní rozvrh hry (`rozvrh.*.platiOd`), a nikdy před prvním tahem
 * hry v datech (balík za zvolené období, ruční import). Dřív se rozvrhy lišily, takže den bez tahu
 * díra být nemusí. Konec hledání je poslední tah hry — žádné posuvné okno: nalezená díra nesmí
 * zmizet jen proto, že od ní uběhl čas. Zmizí, až se tah doplní, nebo až se losování zapíše do
 * `config/bez-losovani.json` jako zrušené. Výpočet závisí jen na datech, balík zůstává
 * deterministický.
 *
 * @phpstan-import-type Tah from Model
 * @phpstan-type ChybejiciTah array{hra: string, datum: string}
 */
final class ChybejiciTahy
{
    private const DNY = ['ne', 'po', 'ut', 'st', 'ct', 'pa', 'so'];

    private function __construct()
    {
    }

    /**
     * @param list<Tah> $tahy
     * @param array<string, array{dny: list<string>, platiOd: string, ...}> $rozvrh Dny losování podle hry a odkdy platí.
     * @param list<ChybejiciTah> $bezLosovani Losování, která se nekonala.
     * @return list<ChybejiciTah> Seřazené podle data a hry.
     */
    public static function najdi(array $tahy, array $rozvrh, array $bezLosovani): array
    {
        /** @var array<string, non-empty-list<string>> $data */
        $data = [];
        foreach ($tahy as $tah) {
            $data[$tah['hra']][] = $tah['datum'];
        }
        $zrusene = [];
        foreach ($bezLosovani as $z) {
            $zrusene["{$z['hra']}|{$z['datum']}"] = true;
        }

        $utc = new \DateTimeZone('UTC');
        $diry = [];
        foreach ($data as $hra => $dataHry) {
            if (!isset($rozvrh[$hra])) {
                continue;
            }
            $dny = $rozvrh[$hra]['dny'];
            $znama = array_flip($dataHry);
            $posledni = max($dataHry);
            $den = new \DateTimeImmutable(max(min($dataHry), $rozvrh[$hra]['platiOd']) . ' 12:00', $utc);
            for (; ($datum = $den->format('Y-m-d')) < $posledni; $den = $den->modify('+1 day')) {
                if (
                    in_array(self::DNY[(int) $den->format('w')], $dny, true)
                    && !isset($znama[$datum])
                    && !isset($zrusene["{$hra}|{$datum}"])
                ) {
                    $diry[] = ['hra' => $hra, 'datum' => $datum];
                }
            }
        }

        return self::serad($diry);
    }

    /**
     * Seřadí podle data a hry — deterministicky, protože na bajtech balíku stojí hash.
     *
     * @param list<ChybejiciTah> $polozky
     * @return list<ChybejiciTah>
     */
    public static function serad(array $polozky): array
    {
        usort($polozky, static fn (array $a, array $b): int => strcmp($a['datum'], $b['datum']) ?: strcmp($a['hra'], $b['hra']));
        return $polozky;
    }

    /**
     * Načte `config/bez-losovani.json`.
     *
     * @return list<ChybejiciTah>
     */
    public static function nactiBezLosovani(string $cesta): array
    {
        return self::nactiLosovani($cesta, 'bezLosovani');
    }

    /**
     * Načte `config/mimoradna-losovani.json` — losování mimo dny z rozvrhu, na která se sází zvlášť.
     *
     * @return list<ChybejiciTah>
     */
    public static function nactiMimoradna(string $cesta): array
    {
        return self::nactiLosovani($cesta, 'mimoradnaLosovani');
    }

    /** @return list<ChybejiciTah> */
    private static function nactiLosovani(string $cesta, string $klic): array
    {
        $text = file_get_contents($cesta);
        if ($text === false) {
            throw new \RuntimeException("Soubor {$cesta} nejde přečíst.");
        }
        $obsah = Json::cti($text);
        if (!is_array($obsah) || !isset($obsah[$klic]) || !is_array($obsah[$klic])) {
            throw new \RuntimeException("Soubor {$cesta} nemá pole „{$klic}“.");
        }
        $vysledek = [];
        foreach ($obsah[$klic] as $z) {
            if (
                !is_array($z)
                || !is_string($z['hra'] ?? null) || !in_array($z['hra'], Model::HRY, true)
                || !is_string($z['datum'] ?? null) || preg_match('/^\d{4}-\d{2}-\d{2}$/', $z['datum']) !== 1
            ) {
                throw new \RuntimeException("Soubor {$cesta}: každá položka potřebuje známou „hra“ a „datum“ RRRR-MM-DD.");
            }
            $vysledek[] = ['hra' => $z['hra'], 'datum' => $z['datum']];
        }
        return $vysledek;
    }
}
