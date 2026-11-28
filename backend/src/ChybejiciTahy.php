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
 * Hledá se jen v okně před posledním tahem hry, a nikdy před prvním tahem hry v datech (balík
 * za zvolené období, ruční import). Rozvrhy her se v minulosti měnily, takže starší dny
 * z dnešního rozvrhu nic neříkají. Okno se počítá od dat, ne od aktuálního času — balík tak
 * zůstává deterministický. Losování, které se opravdu nekonalo, se zapíše do
 * `config/bez-losovani.json` a dírou není.
 *
 * @phpstan-import-type Tah from Model
 * @phpstan-type ChybejiciTah array{hra: string, datum: string}
 */
final class ChybejiciTahy
{
    /** Kolik dní před posledním tahem hry se díry hledají. */
    public const OKNO_DNU = 56;

    private const DNY = ['ne', 'po', 'ut', 'st', 'ct', 'pa', 'so'];

    private function __construct()
    {
    }

    /**
     * @param list<Tah> $tahy
     * @param array<string, array{dny: list<string>, ...}> $rozvrh Dny losování podle hry.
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
            $dny = $rozvrh[$hra]['dny'] ?? [];
            $znama = array_flip($dataHry);
            $posledni = max($dataHry);
            $den = max(
                (new \DateTimeImmutable("{$posledni} 12:00", $utc))->modify('-' . self::OKNO_DNU . ' days'),
                new \DateTimeImmutable(min($dataHry) . ' 12:00', $utc),
            );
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

        usort($diry, static fn (array $a, array $b): int => strcmp($a['datum'], $b['datum']) ?: strcmp($a['hra'], $b['hra']));
        return $diry;
    }

    /**
     * Načte `config/bez-losovani.json`.
     *
     * @return list<ChybejiciTah>
     */
    public static function nactiBezLosovani(string $cesta): array
    {
        $text = file_get_contents($cesta);
        if ($text === false) {
            throw new \RuntimeException("Soubor {$cesta} nejde přečíst.");
        }
        $obsah = Json::cti($text);
        if (!is_array($obsah) || !isset($obsah['bezLosovani']) || !is_array($obsah['bezLosovani'])) {
            throw new \RuntimeException("Soubor {$cesta} nemá pole „bezLosovani“.");
        }
        $vysledek = [];
        foreach ($obsah['bezLosovani'] as $z) {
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
