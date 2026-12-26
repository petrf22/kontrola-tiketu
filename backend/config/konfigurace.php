<?php

declare(strict_types=1);

/*
 * Výchozí nastavení backendu. Na hostingu se jednotlivé hodnoty přepisují
 * v config/konfigurace.lokalni.php, který se do gitu nedává.
 *
 * Obsah je ve vlastní funkci: soubor se načítá přes require a proměnná tady by jinak přepsala
 * stejnojmennou proměnnou u volajícího.
 */

return (static function (): array {
    $koren = dirname(__DIR__);

    return [
        // Archiv listin <hra>-<rok>-<TT>.html.gz — naplní se nahráním archivu z desktopu.
        'archiv' => "{$koren}/var/archiv",
        'databaze' => "{$koren}/var/stav.sqlite",
        // Web servíruje tenhle adresář jako /v1/. Musí ležet v document rootu, var/ naopak mimo něj.
        'verejne' => "{$koren}/public/v1",
        // Pevné částky Extra 6 z herního plánu — jediný zdroj pravdy o sazbách.
        'sazby' => "{$koren}/config/sazby-extra6.json",
        // Pevné částky Eurošance (Euromiliony) z herního plánu — listina je taky nepublikuje.
        'sazbyEurosance' => "{$koren}/config/sazby-eurosance.json",
        // Ceny sloupce a doplňkové hry v čase — aplikace z nich počítá cenu tiketu.
        'ceny' => "{$koren}/config/ceny.json",
        // Losování, která se podle rozvrhu měla konat, ale nekonala — bez nich by to byla díra.
        'bezLosovani' => "{$koren}/config/bez-losovani.json",
        // Losování mimo dny z rozvrhu, na která se sází zvlášť (Štědrý den, Silvestr).
        'mimoradnaLosovani' => "{$koren}/config/mimoradna-losovani.json",
        // Aplikace dostává výsledky od roku 2021; starší tahy zůstávají jen v databázi a archivu.
        'odRoku' => 2021,

        /*
         * Dny losování zjištěné z archivu (1190 tahů 2021–2026). Nejsou dogma: jeden tah Sportky
         * se v archivu losoval v úterý. Ohlášené výjimky patří do mimoradna-losovani.json,
         * neohlášené chytá uzavírání týdne.
         *
         * Časy prvního dotazu jsou odhad, ne ověřený údaj. Nevadí to, rozvrh se v okně ptá každou
         * hodinu, dokud výsledek nemá. Databáze si u tahu zapisuje, kdy byl poprvé úplný — podle
         * toho se časy po pár týdnech upraví na změřené (`bin/vyherka stav` je vypíše).
         *
         * `platiOd` je den, odkdy dny losování platí — ověřeno na tazích 2021–2026 (28. 11. 2026):
         * Eurojackpot losuje v úterý až od 29. 3. 2022, Sportka a Euromiliony sedí od začátku dat.
         * Jen od toho dne se hledají díry v tazích (`ChybejiciTahy`); dřív se rozvrhy lišily
         * (Sportka v roce 2015 jen středa a neděle) a den bez tahu díra být nemusí. Kdo rozvrh
         * hry změní, posune i `platiOd`.
         *
         * Okno je omezené schválně: kdyby se v plánovaný den nelosovalo, „ptej se, dokud to není“
         * by bez omezení znamenalo dotaz každou hodinu po celý týden. Co okno nestihne, dožene
         * jedno denní stažení.
         */
        'rozvrh' => [
            // Losuje se v Helsinkách mezi 20 a 21 hodinou, až po nahlášení sázek ze všech zemí.
            // Dřív 22:00 — v úterý pak Euromiliony z 21:00 předběhly Eurojackpot o hodinu.
            'eurojackpot' => ['dny' => ['ut', 'pa'], 'platiOd' => '2022-03-25', 'prvniDotaz' => '21:00', 'oknoHodin' => 4],
            'sportka' => ['dny' => ['st', 'pa', 'ne'], 'platiOd' => '2021-01-01', 'prvniDotaz' => '21:00', 'oknoHodin' => 4],
            // Losuje se od 19 do 23 hodin (herní plán, Euromiliony bod 7); čas je zatím odhad.
            'euromiliony' => ['dny' => ['ut', 'so'], 'platiOd' => '2021-01-01', 'prvniDotaz' => '21:00', 'oknoHodin' => 4],
        ],
        // Jednou denně se zkusí, co okno nestihlo, a v pondělí se uzavře minulý týden.
        'denniDohaneni' => '10:00',
        // Pojistka proti bušení do zdroje, kdyby se rozvrh někdy zbláznil. Počítá i robots.txt.
        'maxDotazuNaBeh' => 6,
    ];
})();
