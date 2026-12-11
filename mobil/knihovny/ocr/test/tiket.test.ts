import { describe, expect, it } from 'vitest';
import { vyhodnotTiket, zkontrolujTiket, type Tah } from '@kontrola-tiketu/jadro';
import {
  jeBezProblemu,
  naTiket,
  prectiTiket,
  vsazeneDny,
  type Hlavicka,
  type RozpoznanyText,
} from '../src/index.js';
import { tiketEJ } from './pomocnici.js';
import {
  EUROJACKPOT_11_12,
  EUROJACKPOT_14_9,
  EUROJACKPOT_SAZKA_2021,
  EUROMILIONY_11_12,
  EUROMILIONY_14_9,
  ROVNE,
  SPORTKA_11_12,
  SPORTKA_14_9,
} from './tiketyZFotek.js';

/** Tiket Eurojackpotu přesně podle rozvržení ze zadání, včetně hlavičky a oddělovačů. */
const CELY_TIKET: readonly string[][] = [
  ['SLOSOVÁNÍ: 1 (ÚT)', '08.09.2026'],
  ['------------------------------------------------'],
  ['1: 23 30 33 37 47', '02 03 NT'],
  ['2: 02 22 37 39 40', '02 12 NT'],
  ['3: 04 06 07 12 33', '01 11 NT'],
  ['------------------------------------------------'],
];

describe('prectiTiket — Eurojackpot', () => {
  const vysledek = prectiTiket(tiketEJ(CELY_TIKET), 'eurojackpot');

  it('přečte tři sloupce', () => {
    expect(vysledek.sloupce).toHaveLength(3);
  });

  it('rozdělí čísla a euročísla podle rozvržení tiketu', () => {
    expect(vysledek.sloupce[0]?.cisla).toEqual([23, 30, 33, 37, 47]);
    expect(vysledek.sloupce[0]?.druheOsudi).toEqual([2, 3]);
    expect(vysledek.sloupce[2]?.cisla).toEqual([4, 6, 7, 12, 33]);
    expect(vysledek.sloupce[2]?.druheOsudi).toEqual([1, 11]);
  });

  it('zapamatuje si pořadí sloupce z tiketu', () => {
    expect(vysledek.sloupce.map((s) => s.poradi)).toEqual([1, 2, 3]);
  });

  it('nepovažuje NT za číslo', () => {
    expect(vysledek.sloupce.every((s) => s.druheOsudi.length === 2)).toBe(true);
  });

  it('oddělovací čáry ani hlavičku nebere jako sloupec', () => {
    expect(vysledek.nepouziteRadky.some((r) => r.startsWith('---'))).toBe(true);
    expect(vysledek.sloupce.every((s) => s.problemy.length === 0)).toBe(true);
  });

  it('přečte z hlavičky datum, den i počet slosování', () => {
    expect(vysledek.hlavicka).toEqual({ pocetSlosovani: 1, dny: ['ut'], datum: '2026-09-08' });
  });

  it('čistý tiket nemá co potvrzovat navíc', () => {
    expect(jeBezProblemu(vysledek)).toBe(true);
  });
});

describe('prectiTiket — nakloněný snímek', () => {
  for (const sklon of [-6, 0, 6]) {
    it(`dá stejný výsledek při náklonu ${sklon}°`, () => {
      const vysledek = prectiTiket(tiketEJ(CELY_TIKET, { sklonStupnu: sklon }), 'eurojackpot');
      expect(vysledek.sloupce.map((s) => s.cisla)).toEqual([
        [23, 30, 33, 37, 47],
        [2, 22, 37, 39, 40],
        [4, 6, 7, 12, 33],
      ]);
      expect(vysledek.sloupce.map((s) => s.druheOsudi)).toEqual([
        [2, 3],
        [2, 12],
        [1, 11],
      ]);
    });
  }
});

describe('prectiTiket — vadné čtení', () => {
  it('opravené záměny označí, aby je uživatel mohl zkontrolovat', () => {
    const vysledek = prectiTiket(
      tiketEJ([['1: 23 3O 33 37 47', 'O2 03 NT']]),
      'eurojackpot',
    );
    expect(vysledek.sloupce[0]?.cisla).toEqual([23, 30, 33, 37, 47]);
    expect(vysledek.sloupce[0]?.opravene).toEqual(['3O', 'O2']);
    expect(jeBezProblemu(vysledek)).toBe(false);
  });

  it('chybějící číslo nezakryje — pošle ho dál jako problém k opravě', () => {
    const vysledek = prectiTiket(tiketEJ([['1: 23 30 33 37', '02 03 NT']]), 'eurojackpot');
    expect(vysledek.sloupce[0]?.cisla).toEqual([23, 30, 33, 37, 2]);
    expect(vysledek.sloupce[0]?.problemy.map((p) => p.kod)).toContain('spatny-pocet-cisel');
  });

  it('číslo mimo rozsah projde dál označené, ne zahozené', () => {
    const vysledek = prectiTiket(tiketEJ([['1: 23 30 33 37 99', '02 03 NT']]), 'eurojackpot');
    expect(vysledek.sloupce[0]?.cisla).toContain(99);
    expect(vysledek.sloupce[0]?.problemy.map((p) => p.kod)).toContain('cislo-mimo-rozsah');
  });

  it('přebytečné číslo se nezahodí, ale zviditelní', () => {
    const vysledek = prectiTiket(tiketEJ([['1: 23 30 33 37 47', '02 03 04 NT']]), 'eurojackpot');
    expect(vysledek.sloupce[0]?.druheOsudi).toEqual([2, 3, 4]);
    expect(vysledek.sloupce[0]?.problemy.map((p) => p.kod)).toContain('spatny-pocet-cisel');
  });

  it('nechá si původní text řádku, ať je co porovnat s papírem', () => {
    const vysledek = prectiTiket(tiketEJ([['1: 23 30 33 37 47', '02 03 NT']]), 'eurojackpot');
    expect(vysledek.sloupce[0]?.text).toBe('1: 23 30 33 37 47 02 03 NT');
  });

  it('řádek s datem a dvoucifernou cenou není sloupec a cena se přečte', () => {
    const vysledek = prectiTiket(
      tiketEJ([...CELY_TIKET, ['Extra 6:  123456', 'NE'], ['11.12.2026  60 Kč', '13:20:10']]),
      'eurojackpot',
      ROVNE,
    );
    expect(vysledek.sloupce).toHaveLength(3);
    expect(vysledek.cenaKc).toBe(60);
  });

  it('pořadí s tečkou zůstává sloupcem, když za ním není datum', () => {
    const vysledek = prectiTiket(tiketEJ([['1. 23 30 33 37 47', '02 03 NT']]), 'eurojackpot', ROVNE);
    expect(vysledek.sloupce.map((s) => s.cisla)).toEqual([[23, 30, 33, 37, 47]]);
  });

  it('nic nerozpoznaného nedá žádný sloupec, ne vymyšlený', () => {
    const smeti: RozpoznanyText[] = [
      { text: 'ALLWYN', ramecek: { x: 0, y: 0, sirka: 80, vyska: 20 } },
      { text: 'DĚKUJEME', ramecek: { x: 0, y: 40, sirka: 90, vyska: 20 } },
    ];
    const vysledek = prectiTiket(smeti, 'eurojackpot');
    expect(vysledek.sloupce).toEqual([]);
    expect(jeBezProblemu(vysledek)).toBe(false);
  });
});

describe('prectiTiket — slepená čísla', () => {
  it('euročísla přilepená k NT se neztratí', () => {
    const vysledek = prectiTiket(tiketEJ([['1: 23 30 33 37 47', '02 03NT']]), 'eurojackpot');
    expect(vysledek.sloupce[0]?.druheOsudi).toEqual([2, 3]);
    expect(vysledek.sloupce[0]?.problemy).toEqual([]);
  });

  it('slepená euročísla rozdělí a útržek jednou označí', () => {
    const vysledek = prectiTiket(tiketEJ([['1: 23 30 33 37 47', '0203 NT']]), 'eurojackpot');
    expect(vysledek.sloupce[0]?.druheOsudi).toEqual([2, 3]);
    expect(vysledek.sloupce[0]?.opravene).toEqual(['0203']);
    expect(jeBezProblemu(vysledek)).toBe(false);
  });

  it('pořadí přilepené k prvnímu číslu nesebere číslo', () => {
    const vysledek = prectiTiket(tiketEJ([['1:23 30 33 37 47', '02 03 NT']]), 'eurojackpot');
    expect(vysledek.sloupce[0]?.poradi).toBe(1);
    expect(vysledek.sloupce[0]?.cisla).toEqual([23, 30, 33, 37, 47]);
  });

  it('jednociferné číslo projde označené k ověření', () => {
    const vysledek = prectiTiket(tiketEJ([['1: 23 30 3 37 47', '02 03 NT']]), 'eurojackpot');
    expect(vysledek.sloupce[0]?.cisla).toEqual([23, 30, 3, 37, 47]);
    expect(vysledek.sloupce[0]?.opravene).toEqual(['3']);
  });
});

describe('prectiTiket — datum v hlavičce', () => {
  const hlavicka = (radky: readonly string[][]) =>
    prectiTiket(tiketEJ([...radky, ...CELY_TIKET.slice(1)]), 'eurojackpot').hlavicka;

  for (const datum of ['O8.09.2O26', '08. 09. 2026', '08,09.2026', '08 .09. 2026']) {
    it(`přečte datum i v podobě „${datum}“`, () => {
      expect(hlavicka([['SLOSOVÁNÍ: 1 (ÚT)', datum]]).datum).toBe('2026-09-08');
    });
  }

  for (const datum of ['28.05.21', '28. 05. 21', '2B.O5.21']) {
    it(`přečte rok dvěma číslicemi v podobě „${datum}“`, () => {
      expect(hlavicka([['POČET SLOSOVÁNÍ: 1', datum]]).datum).toBe('2021-05-28');
    });
  }

  it('dvouciferný rok nevykousne z delšího data', () => {
    expect(hlavicka([['SLOSOVÁNÍ: 1 (ÚT)', '08.09.2026']]).datum).toBe('2026-09-08');
  });

  it('krátké datum složené hlavně z písmen nebere', () => {
    expect(hlavicka([['SLOSOVÁNÍ: 1', 'OB.O5.2l']]).datum).toBeNull();
  });

  it('nesmyslné datum nedomýšlí', () => {
    expect(hlavicka([['SLOSOVÁNÍ: 1 (ÚT)', '38.19.2026']]).datum).toBeNull();
  });

  it('datum složené hlavně z písmen nebere', () => {
    expect(hlavicka([['SLOSOVÁNÍ: 1 (ÚT)', 'OO.OO.2O26']]).datum).toBeNull();
  });

  it('jiné datum nad řádkem SLOSOVÁNÍ nevyhraje', () => {
    const vysledek = hlavicka([['PODÁNO', '05.09.2026'], ['SLOSOVÁNÍ: 1 (ÚT)', '08.09.2026']]);
    expect(vysledek).toEqual({ pocetSlosovani: 1, dny: ['ut'], datum: '2026-09-08' });
  });

  it('datum odtržené od SLOSOVÁNÍ do vedlejšího řádku vezme to nejbližší', () => {
    const vysledek = hlavicka([['PODÁNO 05.09.2026'], ['-----'], ['SLOSOVÁNÍ: 1 (ÚT)'], ['08.09.2026']]);
    expect(vysledek).toEqual({ pocetSlosovani: 1, dny: ['ut'], datum: '2026-09-08' });
  });

  it('nepřečtené datum je null, ne dnešek', () => {
    expect(hlavicka([['SLOSOVÁNÍ: 1 (ÚT)']]).datum).toBeNull();
  });
});

describe('prectiTiket — hlavička s rozsahem a víc dny', () => {
  const hlavicka = (radky: readonly string[][]) =>
    prectiTiket(tiketEJ([...radky, ...CELY_TIKET.slice(1)]), 'eurojackpot').hlavicka;

  it('z rozsahu dat vezme první slosování', () => {
    expect(hlavicka([['SLOSOVÁNÍ: 4 (ÚT,PÁ)', '15.09.2026-25.09.2026']])).toEqual({
      pocetSlosovani: 4,
      dny: ['ut', 'pa'],
      datum: '2026-09-15',
    });
  });

  it('přečte tři dny i s mezerami za čárkou', () => {
    expect(hlavicka([['SLOSOVÁNÍ: 6 (ST, PA, NE) 16.09.2026-27.09.2026']]).dny).toEqual([
      'st',
      'pa',
      'ne',
    ]);
  });

  it('počet slosování přečte i bez závorky se dny', () => {
    expect(hlavicka([['SLOSOVÁNÍ: 4', '15.09.2026-26.09.2026']])).toEqual({
      pocetSlosovani: 4,
      dny: null,
      datum: '2026-09-15',
    });
  });

  it('když se počet nepřečetl, nevezme místo něj začátek data', () => {
    expect(hlavicka([['SLOSOVÁNÍ:', '15.09.2026-26.09.2026']]).pocetSlosovani).toBeNull();
    expect(hlavicka([['SLOSOVÁNÍ: 15.09.2026-26.09.2026']]).pocetSlosovani).toBeNull();
  });

  it('bez čitelného popisku vezme číslo před závorkou', () => {
    expect(hlavicka([['SL0SDVANl: 2 (PÁ)', '18.09.2026']]).pocetSlosovani).toBe(2);
  });
});

describe('vsazeneDny', () => {
  const h = (pocetSlosovani: number | null, dny: Hlavicka['dny']): Hlavicka => ({
    pocetSlosovani,
    dny,
    datum: '2026-09-15',
  });

  it('závorka se všemi dny hry neznamená výběr', () => {
    expect(vsazeneDny(h(4, ['ut', 'pa']), 'eurojackpot')).toBeNull();
    expect(vsazeneDny(h(6, ['st', 'pa', 'ne']), 'sportka')).toBeNull();
  });

  it('méně dnů, než by pokryla sázka na všechny, je výběr', () => {
    expect(vsazeneDny(h(4, ['ut']), 'eurojackpot')).toEqual(['ut']);
    expect(vsazeneDny(h(6, ['ne', 'st']), 'sportka')).toEqual(['st', 'ne']);
    expect(vsazeneDny(h(2, ['ne']), 'sportka')).toEqual(['ne']);
  });

  it('krátký tiket s tolika dny, kolik slosování, výběr nedokazuje', () => {
    // Sportka na dvě slosování od středy pokryje středu a pátek i při sázce na všechny dny.
    expect(vsazeneDny(h(2, ['st', 'pa']), 'sportka')).toBeNull();
  });

  it('jedno slosování má den podle data', () => {
    // 15. 9. 2026 je úterý, 28. 5. 2021 pátek.
    expect(vsazeneDny(h(1, null), 'eurojackpot')).toEqual(['ut']);
    expect(vsazeneDny(h(1, ['ut']), 'eurojackpot')).toEqual(['ut']);
    expect(vsazeneDny({ pocetSlosovani: 1, dny: null, datum: '2021-05-28' }, 'eurojackpot')).toEqual(['pa']);
  });

  it('u jednoho slosování nic nedomýšlí, když datum nesedí', () => {
    // Závorka odporuje datu.
    expect(vsazeneDny(h(1, ['pa']), 'eurojackpot')).toBeNull();
    // V úterý Sportka nelosuje — datum je přečtené špatně.
    expect(vsazeneDny(h(1, null), 'sportka')).toBeNull();
    // Bez data den poznat nejde.
    expect(vsazeneDny({ pocetSlosovani: 1, dny: ['ut'], datum: null }, 'eurojackpot')).toBeNull();
  });

  it('bez závorky, bez počtu nebo s cizím dnem nic nedomýšlí', () => {
    expect(vsazeneDny(h(4, null), 'euromiliony')).toBeNull();
    expect(vsazeneDny(h(null, ['ut']), 'eurojackpot')).toBeNull();
    expect(vsazeneDny(h(4, ['ne']), 'eurojackpot')).toBeNull();
  });
});

describe('prectiTiket — přepisy tiketů ze 14. 9. 2026', () => {
  it('Eurojackpot', () => {
    const vysledek = prectiTiket(tiketEJ(EUROJACKPOT_14_9), 'eurojackpot', ROVNE);
    expect(vysledek.hlavicka).toEqual({ pocetSlosovani: 4, dny: ['ut', 'pa'], datum: '2026-09-15' });
    expect(vysledek.sloupce.map((s) => [s.cisla, s.druheOsudi])).toEqual([
      [[3, 11, 24, 36, 48], [2, 9]],
      [[5, 17, 29, 33, 41], [4, 10]],
    ]);
    expect(vysledek.kodDoplnkoveHry).toBe('123456');
    expect(vysledek.vsazenaDoplnkovaHra).toBe(true);
    expect(vysledek.cenaKc).toBe(640);
    expect(jeBezProblemu(vysledek)).toBe(true);
  });

  it('Sportka', () => {
    const vysledek = prectiTiket(tiketEJ(SPORTKA_14_9), 'sportka', ROVNE);
    expect(vysledek.hlavicka).toEqual({
      pocetSlosovani: 6,
      dny: ['st', 'pa', 'ne'],
      datum: '2026-09-16',
    });
    expect(vysledek.sloupce.map((s) => s.cisla)).toEqual([
      [1, 9, 18, 26, 38, 44],
      [6, 12, 21, 30, 39, 45],
      [7, 14, 20, 28, 35, 49],
    ]);
    expect(vysledek.kodDoplnkoveHry).toBe('654321');
    expect(vysledek.vsazenaDoplnkovaHra).toBe(true);
    expect(vysledek.cenaKc).toBe(720);
    expect(jeBezProblemu(vysledek)).toBe(true);
  });

  it('Eurojackpot, starší tiket Sazky na jedno slosování', () => {
    const vysledek = prectiTiket(tiketEJ(EUROJACKPOT_SAZKA_2021), 'eurojackpot', ROVNE);
    // Datum sázky 25.05.21 níž na tiketu nesmí přebít datum slosování.
    expect(vysledek.hlavicka).toEqual({ pocetSlosovani: 1, dny: null, datum: '2021-05-28' });
    expect(vsazeneDny(vysledek.hlavicka, 'eurojackpot')).toEqual(['pa']);
    expect(vysledek.sloupce.map((s) => [s.cisla, s.druheOsudi])).toEqual([
      [[3, 9, 17, 26, 44], [1, 8]],
      [[6, 13, 21, 38, 45], [3, 10]],
      [[2, 11, 27, 32, 48], [2, 5]],
      [[7, 15, 23, 30, 41], [4, 9]],
      [[10, 19, 25, 36, 47], [6, 11]],
    ]);
    expect(vysledek.kodDoplnkoveHry).toBe('112233');
    expect(vysledek.vsazenaDoplnkovaHra).toBe(true);
    expect(vysledek.cenaKc).toBe(340);
    expect(jeBezProblemu(vysledek)).toBe(true);
  });

  it('Euromiliony — pomlčka před číslem z druhého osudí se nepočítá', () => {
    const vysledek = prectiTiket(tiketEJ(EUROMILIONY_14_9), 'euromiliony', ROVNE);
    expect(vysledek.hlavicka).toEqual({ pocetSlosovani: 4, dny: null, datum: '2026-09-15' });
    expect(vysledek.sloupce.map((s) => [s.cisla, s.druheOsudi])).toEqual([
      [[2, 6, 13, 19, 24, 30, 34], [4]],
      [[3, 8, 10, 17, 21, 26, 31], [2]],
    ]);
    expect(vysledek.kodDoplnkoveHry).toBe('24680');
    expect(vysledek.vsazenaDoplnkovaHra).toBe(true);
    expect(vysledek.cenaKc).toBe(360);
    expect(jeBezProblemu(vysledek)).toBe(true);
  });
});

describe('prectiTiket — přepisy tiketů s NE z 11. 12. 2026', () => {
  it('Eurojackpot — Extra 6 za NE se nevyplní', () => {
    const vysledek = prectiTiket(tiketEJ(EUROJACKPOT_11_12), 'eurojackpot', ROVNE);
    expect(vysledek.hlavicka).toEqual({ pocetSlosovani: 1, dny: ['pa'], datum: '2026-12-11' });
    expect(vsazeneDny(vysledek.hlavicka, 'eurojackpot')).toEqual(['pa']);
    expect(vysledek.sloupce.map((s) => [s.cisla, s.druheOsudi])).toEqual([[[4, 15, 22, 37, 46], [3, 11]]]);
    expect(vysledek.kodDoplnkoveHry).toBeNull();
    expect(vysledek.vsazenaDoplnkovaHra).toBe(false);
    expect(vysledek.cenaKc).toBe(60);
    expect(jeBezProblemu(vysledek)).toBe(true);
  });

  it('Sportka — Šance za NE se nevyplní', () => {
    const vysledek = prectiTiket(tiketEJ(SPORTKA_11_12), 'sportka', ROVNE);
    expect(vysledek.hlavicka).toEqual({ pocetSlosovani: 1, dny: ['pa'], datum: '2026-12-11' });
    expect(vsazeneDny(vysledek.hlavicka, 'sportka')).toEqual(['pa']);
    expect(vysledek.sloupce.map((s) => s.cisla)).toEqual([[5, 13, 19, 27, 40, 48]]);
    expect(vysledek.kodDoplnkoveHry).toBeNull();
    expect(vysledek.vsazenaDoplnkovaHra).toBe(false);
    expect(vysledek.cenaKc).toBe(30);
    expect(jeBezProblemu(vysledek)).toBe(true);
  });

  it('Euromiliony — Eurošance za NE se nevyplní', () => {
    const vysledek = prectiTiket(tiketEJ(EUROMILIONY_11_12), 'euromiliony', ROVNE);
    expect(vysledek.hlavicka).toEqual({ pocetSlosovani: 1, dny: null, datum: '2026-12-12' });
    expect(vsazeneDny(vysledek.hlavicka, 'euromiliony')).toEqual(['so']);
    expect(vysledek.sloupce.map((s) => [s.cisla, s.druheOsudi])).toEqual([[[3, 9, 14, 18, 27, 29, 33], [2]]]);
    expect(vysledek.kodDoplnkoveHry).toBeNull();
    expect(vysledek.vsazenaDoplnkovaHra).toBe(false);
    expect(vysledek.cenaKc).toBe(30);
    expect(jeBezProblemu(vysledek)).toBe(true);
  });

  it('naTiket sestaví tiket bez doplňkové hry', () => {
    const tiket = naTiket(prectiTiket(tiketEJ(SPORTKA_11_12), 'sportka', ROVNE), { id: 'ne' });
    expect(tiket.kodDoplnkoveHry).toBeNull();
  });
});

describe('prectiTiket — Sportka', () => {
  it('čte šest čísel a žádná euročísla', () => {
    const vysledek = prectiTiket(
      tiketEJ([['1: 05 12 23 31 40 49'], ['2: 01 02 03 04 05 06']]),
      'sportka',
    );
    expect(vysledek.sloupce[0]?.cisla).toEqual([5, 12, 23, 31, 40, 49]);
    expect(vysledek.sloupce[0]?.druheOsudi).toEqual([]);
    expect(vysledek.sloupce[0]?.problemy).toEqual([]);
  });

  it('u Sportky je 50 mimo rozsah', () => {
    const vysledek = prectiTiket(tiketEJ([['1: 50 12 23 31 40 49']]), 'sportka');
    expect(vysledek.sloupce[0]?.problemy.map((p) => p.kod)).toContain('cislo-mimo-rozsah');
  });
});

describe('naTiket', () => {
  const vysledek = prectiTiket(tiketEJ(CELY_TIKET), 'eurojackpot');

  it('sestaví tiket, který projde kontrolou jádra', () => {
    const tiket = naTiket(vysledek, { id: 'abc', vlozeno: '2026-09-07T10:00:00Z' });
    expect(zkontrolujTiket(tiket)).toEqual([]);
  });

  it('převezme datum a počet slosování z hlavičky', () => {
    const tiket = naTiket(vysledek, { id: 'abc' });
    expect(tiket.slosovani.prvni).toBe('2026-09-08');
    expect(tiket.slosovani.pocet).toBe(1);
  });

  it('dny vezme z hlavičky, jen když dokazuje výběr', () => {
    // Jedno slosování 8. 9. 2026 — úterý.
    expect(naTiket(vysledek, { id: 'a' }).slosovani.dny).toEqual(['ut']);
    const jenUtery = prectiTiket(
      tiketEJ([['SLOSOVÁNÍ: 4 (ÚT)', '15.09.2026-06.10.2026'], ...CELY_TIKET.slice(1)]),
      'eurojackpot',
    );
    expect(naTiket(jenUtery, { id: 'a' }).slosovani.dny).toEqual(['ut']);
    expect(naTiket(jenUtery, { id: 'a', dny: null }).slosovani.dny).toBeNull();
  });

  it('kód doplňkové hry bere zvenčí, ne z OCR — je v čárovém kódu', () => {
    expect(naTiket(vysledek, { id: 'a' }).kodDoplnkoveHry).toBeNull();
    expect(naTiket(vysledek, { id: 'a', kodDoplnkoveHry: '912799' }).kodDoplnkoveHry).toBe('912799');
  });

  it('sestavený tiket jde rovnou vyhodnotit', async () => {
    const { EJ_2026_09_08 } = (await import(
      '../../jadro/test/fixtures/eurojackpot.js'
    )) as { EJ_2026_09_08: Tah };

    const tiket = naTiket(vysledek, { id: 'abc' });
    const hodnoceni = vyhodnotTiket(tiket, [EJ_2026_09_08]);

    expect(hodnoceni.slosovani).toHaveLength(1);
    expect(hodnoceni.chybejicichSlosovani).toBe(0);
    // Tažená čísla 47 14 27 34 36 / 4 3 — první sloupec trefil 47, druhý nic navíc.
    expect(hodnoceni.slosovani[0]?.sloupce).toHaveLength(3);
  });
});

describe('kód doplňkové hry ze snímku', () => {
  const S_EXTRA6 = [
    ['SLOSOVÁNÍ: 1 (ÚT)', '08.09.2026'],
    ['1: 23 30 33 37 47', '02 03 NT'],
    ['Extra 6: 845991'],
  ];

  it('přečte se spolu se sloupci', () => {
    const vysledek = prectiTiket(tiketEJ(S_EXTRA6), 'eurojackpot');
    expect(vysledek.kodDoplnkoveHry).toBe('845991');
    expect(vysledek.sloupce).toHaveLength(1);
  });

  it('bez řádku Extra 6 zůstane null, ne vymyšlený kód', () => {
    const vysledek = prectiTiket(tiketEJ(CELY_TIKET), 'eurojackpot');
    expect(vysledek.kodDoplnkoveHry).toBeNull();
  });

  it('naTiket ho převezme, když se nepředá jiný', () => {
    const vysledek = prectiTiket(tiketEJ(S_EXTRA6), 'eurojackpot');
    expect(naTiket(vysledek, { id: 'a' }).kodDoplnkoveHry).toBe('845991');
  });

  it('předaný kód má přednost před přečteným', () => {
    // Volající může vědět víc — třeba že uživatel kód právě opravil.
    const vysledek = prectiTiket(tiketEJ(S_EXTRA6), 'eurojackpot');
    expect(naTiket(vysledek, { id: 'a', kodDoplnkoveHry: '000000' }).kodDoplnkoveHry).toBe('000000');
  });
});

/**
 * Tiket Euromilionů. Na papíře ověřený není — rozvržení se předpokládá stejné jako
 * u Eurojackpotu (sedm čísel vlevo, číslo z druhého osudí vpravo). Proto se všechno
 * přečtené dál potvrzuje ve formuláři.
 */
describe('prectiTiket — Euromiliony', () => {
  // Tři sloupce a oddělovače jako u Eurojackpotu. Útržky pomocníka nenesou úhel, takže se
  // sklon odhaduje z rozložení — a to potřebuje víc než dva řádky čísel. Skutečný tiket
  // Euromilionů závorku se dny netiskne (`tiketyZFotek.ts`); tahle syntetická ji má.
  const TIKET_EM: readonly string[][] = [
    ['SLOSOVÁNÍ: 2 (ÚT)', '08.09.2026'],
    ['------------------------------------------------'],
    ['1: 02 03 12 17 18 22 28', '05'],
    ['2: 01 04 09 14 20 31 35', '02'],
    ['3: 06 07 08 10 11 13 15', '01'],
    ['------------------------------------------------'],
    ['Eurošance: 37960'],
    ['Druhá šance: 12345'],
  ];
  const vysledek = prectiTiket(tiketEJ(TIKET_EM), 'euromiliony');

  it('rozdělí sedm čísel a jedno z druhého osudí', () => {
    expect(vysledek.sloupce.map((s) => s.cisla)).toEqual([
      [2, 3, 12, 17, 18, 22, 28],
      [1, 4, 9, 14, 20, 31, 35],
      [6, 7, 8, 10, 11, 13, 15],
    ]);
    expect(vysledek.sloupce.map((s) => s.druheOsudi)).toEqual([[5], [2], [1]]);
    expect(jeBezProblemu(vysledek)).toBe(true);
  });

  it('přečte Eurošanci a nesplete si ji s Druhou šancí', () => {
    expect(vysledek.kodDoplnkoveHry).toBe('37960');
  });

  it('naTiket sestaví tiket, který jde vyhodnotit', () => {
    const tiket = naTiket(vysledek, { id: 'em' });
    expect(zkontrolujTiket(tiket)).toEqual([]);
    expect(tiket.sloupce[0]).toEqual({ hra: 'euromiliony', cisla: [2, 3, 12, 17, 18, 22, 28], druheOsudi: [5] });
    // Dvě slosování jen s úterkem v závorce — sázka na všechny dny by pokryla i sobotu.
    expect(tiket.slosovani).toEqual({ prvni: '2026-09-08', pocet: 2, dny: ['ut'] });
  });

  it('číslo 6 v druhém osudí je mimo rozsah', () => {
    const spatny = prectiTiket(tiketEJ([['1: 02 03 12 17 18 22 28', '06']]), 'euromiliony');
    expect(spatny.sloupce[0]?.problemy.map((p) => p.kod)).toEqual(['cislo-mimo-rozsah']);
  });
});

describe('vytištěné pořadí sloupců (review 1.2.1, bod 16)', () => {
  const precti = (...sloupce: string[][]) =>
    prectiTiket(tiketEJ([['SLOSOVÁNÍ: 1 (ÚT)', '08.09.2026'], ...sloupce]), 'eurojackpot').poradiSloupcu;

  it('ohlásí sloupec, který mezi přečtenými chybí', () => {
    expect(precti(['1: 23 30 33 37 47', '02 03 NT'], ['3: 01 02 03 04 05', '06 07 NT'])).toEqual({ chybi: [2], zdvojene: [] });
  });

  it('ohlásí pořadí přečtené dvakrát', () => {
    expect(precti(['1: 23 30 33 37 47', '02 03 NT'], ['1: 01 02 03 04 05', '06 07 NT'])).toEqual({ chybi: [], zdvojene: [1] });
  });

  it('souvislá řada je v pořádku', () => {
    expect(precti(['1: 23 30 33 37 47', '02 03 NT'], ['2: 01 02 03 04 05', '06 07 NT'])).toEqual({ chybi: [], zdvojene: [] });
  });
});
