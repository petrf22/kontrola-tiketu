<?php

declare(strict_types=1);

namespace KontrolaTiketu;

/**
 * Tvar dat, která backend čte z listiny a publikuje aplikaci.
 *
 * Tvar je smlouva s aplikací (docs/backend.md, API) a musí sedět do posledního klíče. Tahy
 * jsou proto obyčejná asociativní pole, ne objekty: na **pořadí klíčů** stojí bajtová shoda
 * s ukázkovým balíkem, kterou hlídá `tests/VystupZFixturTest.php`.
 *
 * @phpstan-type SazkovyTyden array{rok: int, tyden: int}
 * @phpstan-type Poradi array{klic: string, popis: string, pocetVyher: int, vyseVyhryKc: int}
 * @phpstan-type PoradiSance array{klic: string, popis: string, vzor: ?string, pocetVyher: int, vyseVyhryKc: int}
 * @phpstan-type TahEurojackpot array{
 *     hra: 'eurojackpot',
 *     datum: string,
 *     den: string,
 *     sazkovyTyden: SazkovyTyden,
 *     vsazenoKc: int,
 *     naVyhryKc: ?int,
 *     cisla: list<int>,
 *     eurocisla: list<int>,
 *     extra6: string,
 *     poradi: list<Poradi>,
 *     jackpotKc: ?int
 * }
 * @phpstan-type TahEuromiliony array{
 *     hra: 'euromiliony',
 *     datum: string,
 *     den: string,
 *     sazkovyTyden: SazkovyTyden,
 *     vsazenoKc: int,
 *     naVyhryKc: ?int,
 *     cisla: list<int>,
 *     druheOsudi: int,
 *     eurosance: string,
 *     poradi: list<Poradi>,
 *     prevodHlavniCastKc: ?int,
 *     jackpotKc: ?int
 * }
 * @phpstan-type SportkaTah array{
 *     poradiTahu: int,
 *     cisla: list<int>,
 *     dodatkove: int,
 *     poradi: list<Poradi>,
 *     prevod1PoradiKc: ?int,
 *     jackpot1PoradiKc: ?int,
 *     prevod2PoradiKc: ?int,
 *     jackpot2PoradiKc: ?int
 * }
 * @phpstan-type LosovaniSance array{datum: string, cislice: string, vsazenoKc: int, poradi: list<PoradiSance>}
 * @phpstan-type TahSportka array{
 *     hra: 'sportka',
 *     datum: string,
 *     den: string,
 *     sazkovyTyden: SazkovyTyden,
 *     vsazenoKc: int,
 *     naVyhryKc: ?int,
 *     tahy: array{SportkaTah, SportkaTah},
 *     sance: ?LosovaniSance,
 *     prevodBonusKc: ?int,
 *     superJackpotKc: ?int
 * }
 * @phpstan-type Tah TahEurojackpot|TahSportka|TahEuromiliony
 */
final class Model
{
    /**
     * Verze formátu JSON. Aplikace balík s jinou verzí odmítne.
     *
     * 2 (13. 9. 2026): Euromiliony a `sazbyEurosance`.
     */
    public const VERZE_FORMATU = 2;

    /**
     * Verze balíku, který nese `chybejiciTahy` (28. 11. 2026).
     *
     * Díry nejsou údaj, který jde bezpečně ignorovat: aplikace, která je nezná, by tiket
     * vyhodnotila proti pozdějšímu tahu a ukázala konečné „nevyhrál“. Proto ji balík s dírou
     * musí odmítnout s výzvou k aktualizaci. Balík bez děr zůstává ve verzi 2, aby starší
     * aplikace fungovaly dál, dokud se nic nepokazí.
     */
    public const VERZE_FORMATU_S_DIRAMI = 3;

    /** @var list<string> */
    public const HRY = ['eurojackpot', 'sportka', 'euromiliony'];

    private function __construct()
    {
    }
}
