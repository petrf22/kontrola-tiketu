import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  PLNA_SAZENKA_SPORTKA,
  splnujePodminkyBonusu,
  vyberSlosovani,
  vyhodnotTiket,
  type SazbyEurosance,
  type SazbyExtra6,
  type Sloupec,
  type Tah,
  type TahSportka,
  type Tiket,
} from '../src/index.js';
import { EJ_2026_09_01, EJ_2026_09_04, EJ_2026_09_08 } from './fixtures/eurojackpot.js';
import { SP_2026_09_02, SP_2026_09_04, SP_2026_09_06 } from './fixtures/sportka.js';
import { EM_2026_09_08, EM_2026_09_12 } from './fixtures/euromiliony.js';

const BALIK = JSON.parse(
  readFileSync(new URL('../../../test/fixtures/vysledky-2026-35-az-37.json', import.meta.url), 'utf8'),
);
const SAZBY: readonly SazbyExtra6[] = BALIK.sazbyExtra6;
const SAZBY_EUROSANCE: readonly SazbyEurosance[] = BALIK.sazbyEurosance;

const TAHY_EJ: readonly Tah[] = [EJ_2026_09_01, EJ_2026_09_04, EJ_2026_09_08];
const TAHY_SP: readonly Tah[] = [SP_2026_09_02, SP_2026_09_04, SP_2026_09_06];
const TAHY_EM: readonly Tah[] = [EM_2026_09_08, EM_2026_09_12];

function tiketEJ(over: Partial<Tiket> = {}): Tiket {
  return {
    id: 'ej-test',
    hra: 'eurojackpot',
    sloupce: [{ hra: 'eurojackpot', cisla: [47, 14, 27, 34, 36], eurocisla: [4, 3] }],
    slosovani: { prvni: '2026-09-08', pocet: 1, dny: null },
    kodDoplnkoveHry: null,
    cenaKc: null,
    vlozeno: '2026-09-07T10:00:00Z',
    ...over,
  };
}

function tiketSP(over: Partial<Tiket> = {}): Tiket {
  return {
    id: 'sp-test',
    hra: 'sportka',
    sloupce: [{ hra: 'sportka', cisla: [21, 5, 37, 18, 34, 19] }],
    slosovani: { prvni: '2026-09-02', pocet: 1, dny: null },
    kodDoplnkoveHry: null,
    cenaKc: null,
    vlozeno: '2026-09-01T10:00:00Z',
    ...over,
  };
}

describe('vyberSlosovani', () => {
  it('vezme slosování od prvního data, v počtu podle tiketu', () => {
    const t = tiketEJ({ slosovani: { prvni: '2026-09-01', pocet: 2, dny: null } });
    const { pouzite, chybi } = vyberSlosovani(t, TAHY_EJ);
    expect(pouzite.map((x) => x.datum)).toEqual(['2026-09-01', '2026-09-04']);
    expect(chybi).toBe(0);
  });

  it('ignoruje slosování před prvním datem', () => {
    const t = tiketEJ({ slosovani: { prvni: '2026-09-04', pocet: 5, dny: null } });
    expect(vyberSlosovani(t, TAHY_EJ).pouzite.map((x) => x.datum)).toEqual([
      '2026-09-04',
      '2026-09-08',
    ]);
  });

  it('hlásí, kolik slosování v datech chybí', () => {
    const t = tiketEJ({ slosovani: { prvni: '2026-09-04', pocet: 5, dny: null } });
    expect(vyberSlosovani(t, TAHY_EJ).chybi).toBe(3);
  });

  it('nemíchá hry', () => {
    const t = tiketEJ({ slosovani: { prvni: '2026-09-01', pocet: 9, dny: null } });
    const { pouzite } = vyberSlosovani(t, [...TAHY_EJ, ...TAHY_SP]);
    expect(pouzite.every((x) => x.hra === 'eurojackpot')).toBe(true);
    expect(pouzite).toHaveLength(3);
  });

  it('respektuje výběr dnů — tiket Sportky jen na neděli', () => {
    const t = tiketSP({ slosovani: { prvni: '2026-09-02', pocet: 1, dny: ['ne'] } });
    expect(vyberSlosovani(t, TAHY_SP).pouzite.map((x) => x.datum)).toEqual(['2026-09-06']);
  });

  it('řadí podle data i při zamíchaném vstupu', () => {
    const t = tiketEJ({ slosovani: { prvni: '2026-09-01', pocet: 3, dny: null } });
    const zamichane = [EJ_2026_09_08, EJ_2026_09_01, EJ_2026_09_04];
    expect(vyberSlosovani(t, zamichane).pouzite.map((x) => x.datum)).toEqual([
      '2026-09-01',
      '2026-09-04',
      '2026-09-08',
    ]);
  });
});

describe('vyberSlosovani — jen slosování, na která papír platí (review 1.2.1, bod 2)', () => {
  // Tah 4. 9. 2026 přenesený na 4. 9. 2020 — jen jako „správný tah“ dodaný ručním importem;
  // částky se z něj v testu neověřují.
  const EJ_2020_09_04: Tah = { ...EJ_2026_09_04, datum: '2020-09-04', sazkovyTyden: { rok: 2020, tyden: 36 } };

  it('páteční tiket z roku 2020 nedostane tah z roku 2026', () => {
    const t = tiketEJ({ slosovani: { prvni: '2020-09-04', pocet: 1, dny: null } });
    expect(vyberSlosovani(t, TAHY_EJ)).toEqual({ pouzite: [], chybi: 1 });
    const v = vyhodnotTiket(t, TAHY_EJ, SAZBY);
    expect(v.slosovani).toEqual([]);
    expect(v.chybejicichSlosovani).toBe(1);
    expect(v.soucetJisty).toBe(false);
  });

  it('po importu správného tahu se tiket vyhodnotí', () => {
    const t = tiketEJ({ slosovani: { prvni: '2020-09-04', pocet: 1, dny: null } });
    expect(vyberSlosovani(t, [EJ_2020_09_04, ...TAHY_EJ])).toEqual({ pouzite: [EJ_2020_09_04], chybi: 0 });
  });

  it('mezera mezi starým importem a novými daty se nepřeskočí', () => {
    // Pátek 5. 5. 2023: data jsou jen z roku 2020 a z 2026, mezi nimi nic.
    const t = tiketEJ({ slosovani: { prvni: '2023-05-05', pocet: 2, dny: null } });
    expect(vyberSlosovani(t, [EJ_2020_09_04, ...TAHY_EJ])).toEqual({ pouzite: [], chybi: 2 });
  });

  it('balík začíná uprostřed víceslosovacího tiketu', () => {
    // Út 25. 8. a pá 28. 8. jsou před daty, 1. 9. a 4. 9. v nich; 8. 9. už na tiket nepatří.
    const t = tiketEJ({ slosovani: { prvni: '2026-08-25', pocet: 4, dny: null } });
    const { pouzite, chybi } = vyberSlosovani(t, TAHY_EJ);
    expect(pouzite.map((x) => x.datum)).toEqual(['2026-09-01', '2026-09-04']);
    expect(chybi).toBe(2);
  });

  it('virtuální interval celý před daty není jistá nula', () => {
    // Srpen 2026: úterky a pátky 4.–28. 8., tedy osm slosování.
    const t = tiketEJ({ kontrola: { od: '2026-08-01', do: '2026-08-31', cenaZaSlosovaniKc: null } });
    expect(vyberSlosovani(t, TAHY_EJ)).toEqual({ pouzite: [], chybi: 8 });
    const v = vyhodnotTiket(t, TAHY_EJ, SAZBY);
    expect(v.celkemKc).toBe(0);
    expect(v.soucetJisty).toBe(false);
  });

  it('virtuální interval krytý jen zčásti', () => {
    const t = tiketEJ({ kontrola: { od: '2026-08-25', do: '2026-09-04', cenaZaSlosovaniKc: null } });
    const { pouzite, chybi } = vyberSlosovani(t, TAHY_EJ);
    expect(pouzite.map((x) => x.datum)).toEqual(['2026-09-01', '2026-09-04']);
    expect(chybi).toBe(2);
    expect(vyhodnotTiket(t, TAHY_EJ, SAZBY).soucetJisty).toBe(false);
  });

  it('virtuální tiket v datech je dál jistý a budoucí slosování nechá na `pokracuje`', () => {
    const uzavreny = tiketEJ({ kontrola: { od: '2026-09-01', do: '2026-09-08', cenaZaSlosovaniKc: null } });
    expect(vyberSlosovani(uzavreny, TAHY_EJ).chybi).toBe(0);
    expect(vyhodnotTiket(uzavreny, TAHY_EJ, SAZBY).soucetJisty).toBe(true);
    const bezKonce = tiketEJ({ kontrola: { od: '2026-09-01', do: null, cenaZaSlosovaniKc: null } });
    expect(vyberSlosovani(bezKonce, TAHY_EJ)).toEqual({ pouzite: TAHY_EJ, chybi: 0 });
  });

  it('zrušená losování mezeru v datech vyplní, takže tiket platí na další skutečné', () => {
    // Dva týdny bez Eurojackpotu (8.–18. 9.) a pak tah 22. 9. — bez zápisu o zrušení by to
    // byla mezera bez dat a tiket ze 8. 9. by čekal; se zápisem platí na 22. 9.
    const EJ_22: Tah = { ...EJ_2026_09_08, datum: '2026-09-22' };
    const tahy = [EJ_2026_09_01, EJ_2026_09_04, EJ_22];
    const t = tiketEJ({ slosovani: { prvni: '2026-09-08', pocet: 1, dny: null } });
    expect(vyberSlosovani(t, tahy)).toEqual({ pouzite: [], chybi: 1 });
    const zrusena = ['2026-09-08', '2026-09-11', '2026-09-15', '2026-09-18']
      .map((datum) => ({ hra: 'eurojackpot', datum, zruseno: true }) as const);
    expect(vyberSlosovani(t, tahy, zrusena)).toEqual({ pouzite: [EJ_22], chybi: 0 });
  });

  it('mimořádný tah uvnitř dat se započítá i mimo rozvrh', () => {
    // Středa 2. 9. 2026 není den Eurojackpotu; tah v datech přesto je.
    const mimoradny: Tah = { ...EJ_2026_09_04, datum: '2026-09-02', den: 'st' };
    const t = tiketEJ({ slosovani: { prvni: '2026-09-01', pocet: 3, dny: null } });
    expect(vyberSlosovani(t, [...TAHY_EJ, mimoradny]).pouzite.map((x) => x.datum))
      .toEqual(['2026-09-01', '2026-09-02', '2026-09-04']);
  });
});

describe('Sportka bez výsledku Šance (review 1.2.1, bod 3)', () => {
  // Sloupec 1–6 v tazích 6. 9. 2026 nevyhrává (35 28 15 13 37 11 / 3 43 4 19 21 44).
  const bezSance: TahSportka = { ...SP_2026_09_06, sance: null };
  const sloupce: readonly Sloupec[] = [{ hra: 'sportka', cisla: [1, 2, 3, 4, 5, 6] }];
  const slosovani = { prvni: '2026-09-06', pocet: 1, dny: null } as const;

  it('vsazená Šance bez výsledku čeká, není jistá nula', () => {
    const v = vyhodnotTiket(tiketSP({ sloupce, slosovani, kodDoplnkoveHry: '123456' }), [bezSance]);
    expect(v.celkemKc).toBe(0);
    expect(v.slosovani[0]).toMatchObject({ cekaNaDoplnkovouHru: true, nejistychVyher: 1 });
    expect(v.soucetJisty).toBe(false);
  });

  it('tiket bez Šance se uzavře podle hlavních tahů', () => {
    const v = vyhodnotTiket(tiketSP({ sloupce, slosovani, kodDoplnkoveHry: null }), [bezSance]);
    expect(v.slosovani[0]).toMatchObject({ cekaNaDoplnkovouHru: false, nejistychVyher: 0 });
    expect(v.soucetJisty).toBe(true);
  });

  it('po doplnění Šance se vyhodnotí s jistou částkou', () => {
    // Kód 111110: koncové 0 vedle vylosované 1 (229511) — sedmé pořadí, 30 Kč podle listiny.
    const v = vyhodnotTiket(tiketSP({ sloupce, slosovani, kodDoplnkoveHry: '111110' }), [SP_2026_09_06]);
    expect(v.celkemKc).toBe(30);
    expect(v.soucetJisty).toBe(true);
  });
});

describe('horní odhad dělené výhry Extra 6 (review 1.2.1, bod 19)', () => {
  it('jistá hlavní výhra a dělené první pořadí Extra 6 dají potvrzený mezisoučet a odhad', () => {
    // 8. 9. 2026: 4+1 za 5 780 Kč (listina) a Extra 6 912799 — šestičíslí 25 000 × 40 Kč (sazby z fixtury).
    const t = tiketEJ({ sloupce: [{ hra: 'eurojackpot', cisla: [47, 14, 27, 34, 1], eurocisla: [4, 1] }], kodDoplnkoveHry: '912799' });
    const v = vyhodnotTiket(t, TAHY_EJ, SAZBY);
    expect(v.celkemKc).toBe(1005780);
    expect(v.potvrzenoKc).toBe(5780);
    expect(v.hornyOdhad).toBe(true);
    expect(v.soucetJisty).toBe(false);
    expect(v.slosovani[0]).toMatchObject({ potvrzenoKc: 5780, hornyOdhad: true, nejistychVyher: 1 });
  });

  it('bez dělené výhry je potvrzeno všechno', () => {
    const v = vyhodnotTiket(tiketEJ({ sloupce: [{ hra: 'eurojackpot', cisla: [47, 14, 27, 34, 1], eurocisla: [4, 1] }] }), TAHY_EJ, SAZBY);
    expect(v.potvrzenoKc).toBe(v.celkemKc);
    expect(v.hornyOdhad).toBe(false);
  });
});

describe('vyhodnotTiket — Eurojackpot', () => {
  it('plná shoda dá I. pořadí a částku z listiny', () => {
    const v = vyhodnotTiket(tiketEJ(), TAHY_EJ, SAZBY);
    expect(v.slosovani).toHaveLength(1);
    const vyhry = v.slosovani[0]!.vyhry;
    expect(vyhry).toHaveLength(1);
    expect(vyhry[0]!.poradi).toBe('I');
    expect(vyhry[0]!.castkaKc).toBe(0); // 8. 9. 2026 nemělo v I. pořadí výherce ani částku
  });

  it('sčítá výhry přes všechna slosování tiketu', () => {
    // Sloupec, který v každém ze tří tahů trefí právě tři hlavní čísla.
    const t = tiketEJ({
      sloupce: [{ hra: 'eurojackpot', cisla: [47, 14, 27, 9, 35], eurocisla: [11, 12] }],
      slosovani: { prvni: '2026-09-01', pocet: 3, dny: null },
    });
    const v = vyhodnotTiket(t, TAHY_EJ, SAZBY);
    const soucet = v.slosovani.reduce((s, x) => s + x.celkemKc, 0);
    expect(v.celkemKc).toBe(soucet);
    expect(v.slosovani).toHaveLength(3);
  });

  it('Extra 6 přidá výhru navíc k výhře ze sloupce', () => {
    const t = tiketEJ({ kodDoplnkoveHry: '000799' }); // tažené 912799 → trojčíslí
    const vyhry = vyhodnotTiket(t, TAHY_EJ, SAZBY).slosovani[0]!.vyhry;
    expect(vyhry.map((x) => x.zdroj)).toEqual(['sloupec', 'doplnkova-hra']);
    expect(vyhry[1]!.poradi).toBe('trojcisli');
    expect(vyhry[1]!.castkaKc).toBe(1000);
  });

  it('bez vsazené doplňkové hry se Extra 6 nevyhodnocuje', () => {
    const vyhry = vyhodnotTiket(tiketEJ({ kodDoplnkoveHry: null }), TAHY_EJ, SAZBY)
      .slosovani[0]!.vyhry;
    expect(vyhry.every((x) => x.zdroj !== 'doplnkova-hra')).toBe(true);
  });
});

describe('vyhodnotTiket — Sportka', () => {
  it('jeden sloupec vyhodnotí v obou tazích slosování', () => {
    const v = vyhodnotTiket(tiketSP(), TAHY_SP, SAZBY);
    const sloupce = v.slosovani[0]!.sloupce;
    expect(sloupce).toHaveLength(1);
    expect(sloupce[0]!.hra).toBe('sportka');
    if (sloupce[0]!.hra === 'sportka') {
      expect(sloupce[0]!.vysledky.map((x) => x.poradiTahu)).toEqual([1, 2]);
    }
  });

  it('výhra nese, ve kterém tahu vznikla', () => {
    const t = tiketSP({ sloupce: [{ hra: 'sportka', cisla: [40, 15, 34, 32, 24, 1] }] });
    const vyhry = vyhodnotTiket(t, TAHY_SP, SAZBY).slosovani[0]!.vyhry;
    const vDruhemTahu = vyhry.filter((x) => x.poradiTahu === 2);
    expect(vDruhemTahu).toHaveLength(1);
    expect(vDruhemTahu[0]!.poradi).toBe('III'); // 5 čísel bez dodatkového
    expect(vDruhemTahu[0]!.castkaKc).toBe(27252);
  });

  it('Šance se vyhodnotí samostatně, nezávisle na sloupcích', () => {
    const t = tiketSP({
      sloupce: [{ hra: 'sportka', cisla: [1, 2, 3, 4, 6, 7] }], // nevýherní sloupec
      kodDoplnkoveHry: '996412', // tažené 236412 → čtyřčíslí
    });
    const vyhry = vyhodnotTiket(t, TAHY_SP, SAZBY).slosovani[0]!.vyhry;
    expect(vyhry).toHaveLength(1);
    expect(vyhry[0]!.zdroj).toBe('doplnkova-hra');
    expect(vyhry[0]!.castkaKc).toBe(10000);
  });
});

describe('Bonus Sportky', () => {
  const osmSloupcu = (prvni: Sloupec): Sloupec[] => [
    prvni,
    ...Array.from({ length: PLNA_SAZENKA_SPORTKA - 1 }, (_, i) => ({
      hra: 'sportka' as const,
      cisla: [1 + i, 2 + i, 3 + i, 40, 41, 42].slice(0, 6),
    })),
  ];
  const vyherniSloupec: Sloupec = { hra: 'sportka', cisla: [21, 5, 37, 18, 34, 19] };

  it('podmínky vyžadují plnou sázenku i vsazenou Šanci', () => {
    expect(splnujePodminkyBonusu(tiketSP({ sloupce: [vyherniSloupec], kodDoplnkoveHry: '236412' })))
      .toBe(false);
    expect(splnujePodminkyBonusu(tiketSP({ sloupce: osmSloupcu(vyherniSloupec), kodDoplnkoveHry: null })))
      .toBe(false);
    expect(
      splnujePodminkyBonusu(
        tiketSP({ sloupce: osmSloupcu(vyherniSloupec), kodDoplnkoveHry: '236412' }),
      ),
    ).toBe(true);
  });

  it('přizná se k šestce, když Šance vyhrála mimo sedmé pořadí', () => {
    const t = tiketSP({ sloupce: osmSloupcu(vyherniSloupec), kodDoplnkoveHry: '996412' });
    const vyhry = vyhodnotTiket(t, TAHY_SP, SAZBY).slosovani[0]!.vyhry;
    const bonus = vyhry.filter((x) => x.zdroj === 'bonus');
    expect(bonus).toHaveLength(1);
    expect(bonus[0]!.poradiTahu).toBe(1);
  });

  it('nepřizná se, když Šance vyhrála jen sedmé pořadí', () => {
    // Tažené 236412, koncové 2; sázenka s koncovým 1 trefí sousední číslo.
    const t = tiketSP({ sloupce: osmSloupcu(vyherniSloupec), kodDoplnkoveHry: '999991' });
    const vyhry = vyhodnotTiket(t, TAHY_SP, SAZBY).slosovani[0]!.vyhry;
    expect(vyhry.some((x) => x.zdroj === 'bonus')).toBe(false);
    expect(vyhry.some((x) => x.poradi === 'sousedni-cislo')).toBe(true);
  });

  it('nepřizná se bez šestky, ani když je Šance výherní', () => {
    const bezSestky: Sloupec = { hra: 'sportka', cisla: [21, 5, 37, 18, 34, 1] };
    const t = tiketSP({ sloupce: osmSloupcu(bezSestky), kodDoplnkoveHry: '996412' });
    const vyhry = vyhodnotTiket(t, TAHY_SP, SAZBY).slosovani[0]!.vyhry;
    expect(vyhry.some((x) => x.zdroj === 'bonus')).toBe(false);
  });

  it('nepřizná se na neplnou sázenku', () => {
    const t = tiketSP({ sloupce: [vyherniSloupec], kodDoplnkoveHry: '996412' });
    const vyhry = vyhodnotTiket(t, TAHY_SP, SAZBY).slosovani[0]!.vyhry;
    expect(vyhry.some((x) => x.zdroj === 'bonus')).toBe(false);
  });
});

describe('vyhodnotTiket — Euromiliony', () => {
  function tiketEM(over: Partial<Tiket> = {}): Tiket {
    return {
      id: 'em-test',
      hra: 'euromiliony',
      // 8. 9. 2026: 18 17 28 3 2 12 22 | 5 → 6+1, III. pořadí 22 047 Kč.
      sloupce: [{ hra: 'euromiliony', cisla: [18, 17, 28, 3, 2, 12, 1], druheOsudi: [5] }],
      slosovani: { prvni: '2026-09-08', pocet: 1, dny: null },
      kodDoplnkoveHry: null,
      cenaKc: null,
      vlozeno: '2026-09-07T10:00:00Z',
      ...over,
    };
  }

  it('sloupec vyhraje částku z tabulky tahu', () => {
    const v = vyhodnotTiket(tiketEM(), TAHY_EM, SAZBY, SAZBY_EUROSANCE);
    expect(v.slosovani[0]!.vyhry).toEqual([
      { zdroj: 'sloupec', indexSloupce: 0, poradiTahu: null, poradi: 'III', castkaKc: 22047, vyhrada: null },
    ]);
    expect(v.soucetJisty).toBe(true);
  });

  it('Eurošance přidá pevnou výhru jako doplňkovou hru', () => {
    // 8. 9. 2026 vylosováno 37960; kód 11160 trefí dvojčíslí za 200 Kč.
    const v = vyhodnotTiket(tiketEM({ kodDoplnkoveHry: '11160' }), TAHY_EM, SAZBY, SAZBY_EUROSANCE);
    const doplnkova = v.slosovani[0]!.vyhry.find((x) => x.zdroj === 'doplnkova-hra');
    expect(doplnkova).toEqual({
      zdroj: 'doplnkova-hra', indexSloupce: null, poradiTahu: null,
      poradi: 'dvojcisli', castkaKc: 200, vyhrada: null,
    });
    expect(v.celkemKc).toBe(22047 + 200);
  });

  it('bez sazeb Eurošance je součet neúplný', () => {
    const v = vyhodnotTiket(tiketEM({ kodDoplnkoveHry: '11160' }), TAHY_EM, SAZBY);
    expect(v.slosovani[0]!.nejistychVyher).toBe(1);
    expect(v.soucetJisty).toBe(false);
  });

  it('tiket na víc slosování vyhodnotí úterý i sobotu', () => {
    const t = tiketEM({ slosovani: { prvni: '2026-09-08', pocet: 2, dny: null } });
    const v = vyhodnotTiket(t, [...TAHY_EM, ...TAHY_EJ], SAZBY, SAZBY_EUROSANCE);
    expect(v.slosovani.map((s) => s.datum)).toEqual(['2026-09-08', '2026-09-12']);
    // 12. 9. 2026: 6 17 9 34 3 12 29 | 2 — sloupec trefí 17, 3, 12 bez druhého osudí, nic.
    expect(v.slosovani[1]!.vyhry).toEqual([]);
    expect(v.celkemKc).toBe(22047);
  });
});

describe('jistota součtu', () => {
  it('je jistý, když jsou všechna slosování k dispozici a nic nemá výhradu', () => {
    const v = vyhodnotTiket(tiketEJ(), TAHY_EJ, SAZBY);
    expect(v.chybejicichSlosovani).toBe(0);
    expect(v.soucetJisty).toBe(true);
  });

  it('není jistý, když chybí slosování — „nevyhrál jsi“ není totéž co „zatím nevím“', () => {
    const t = tiketEJ({ slosovani: { prvni: '2026-09-08', pocet: 4, dny: null } });
    const v = vyhodnotTiket(t, TAHY_EJ, SAZBY);
    expect(v.chybejicichSlosovani).toBe(3);
    expect(v.soucetJisty).toBe(false);
  });

  it('není jistý u prvního pořadí Extra 6, kde se výhra může dělit', () => {
    const t = tiketEJ({ kodDoplnkoveHry: '912799' }); // plná shoda s taženým 912799
    const v = vyhodnotTiket(t, TAHY_EJ, SAZBY);
    expect(v.slosovani[0]!.nejistychVyher).toBe(1);
    expect(v.soucetJisty).toBe(false);
  });

  it('bez sazeb Extra 6 se částka nedopočítá a součet je neúplný', () => {
    const t = tiketEJ({ kodDoplnkoveHry: '000799' });
    const v = vyhodnotTiket(t, TAHY_EJ, []);
    const doplnkova = v.slosovani[0]!.vyhry.find((x) => x.zdroj === 'doplnkova-hra');
    expect(doplnkova?.castkaKc).toBeNull();
    expect(doplnkova?.vyhrada).toBe('chybi-sazby');
    expect(v.soucetJisty).toBe(false);
  });

  it('prázdný vstup dá nulový součet, ne chybu', () => {
    const v = vyhodnotTiket(tiketEJ(), [], SAZBY);
    expect(v.slosovani).toEqual([]);
    expect(v.celkemKc).toBe(0);
    expect(v.chybejicichSlosovani).toBe(1);
    expect(v.soucetJisty).toBe(false);
  });
});

describe('bilance tiketu', () => {
  it('spočítá výhru minus cenu', () => {
    // 4+1 v tahu 8. 9. 2026 dává 5 780 Kč; tiket za 400 Kč tedy vydělal.
    const t: Tiket = {
      ...tiketEJ(),
      sloupce: [{ hra: 'eurojackpot', cisla: [47, 14, 27, 34, 1], eurocisla: [4, 1] }],
      cenaKc: 400,
    };
    const v = vyhodnotTiket(t, TAHY_EJ, SAZBY);
    expect(v.celkemKc).toBe(5780);
    expect(v.bilanceKc).toBe(5380);
  });

  it('u prodělečného tiketu je bilance záporná', () => {
    const t: Tiket = { ...tiketEJ({ sloupce: [{ hra: 'eurojackpot', cisla: [1, 2, 3, 4, 5], eurocisla: [11, 12] }] }), cenaKc: 400 };
    const v = vyhodnotTiket(t, TAHY_EJ, SAZBY);
    expect(v.celkemKc).toBe(0);
    expect(v.bilanceKc).toBe(-400);
  });

  it('bez známé ceny je bilance null, ne nula', () => {
    // Nula by tvrdila, že tiket byl zadarmo.
    expect(vyhodnotTiket(tiketEJ(), TAHY_EJ, SAZBY).bilanceKc).toBeNull();
  });

  it('cena nemá vliv na vyhodnocení výher', () => {
    const bez = vyhodnotTiket(tiketEJ(), TAHY_EJ, SAZBY);
    const s = vyhodnotTiket({ ...tiketEJ(), cenaKc: 400 }, TAHY_EJ, SAZBY);
    expect(s.celkemKc).toBe(bez.celkemKc);
    expect(s.slosovani).toEqual(bez.slosovani);
  });
});

describe('virtuální tiket', () => {
  // 4+1 v tahu 8. 9. 2026 dává 5 780 Kč (listina), 1. a 4. 9. tentýž sloupec nevyhrál nic.
  const sloupce: readonly Sloupec[] = [{ hra: 'eurojackpot', cisla: [47, 14, 27, 34, 1], eurocisla: [4, 1] }];

  it('bere všechna slosování v rozsahu od–do, bez ohledu na počet z papíru', () => {
    const t = tiketEJ({ sloupce, kontrola: { od: '2026-09-01', do: '2026-09-04', cenaZaSlosovaniKc: null } });
    const { pouzite, chybi } = vyberSlosovani(t, TAHY_EJ);
    expect(pouzite.map((x) => x.datum)).toEqual(['2026-09-01', '2026-09-04']);
    expect(chybi).toBe(0);
  });

  it('bez konce vezme i slosování po datu z papíru', () => {
    const t = tiketEJ({ sloupce, kontrola: { od: '2026-09-01', do: null, cenaZaSlosovaniKc: null } });
    expect(vyberSlosovani(t, TAHY_EJ).pouzite).toHaveLength(3);
  });

  it('respektuje dny zadané u tiketu', () => {
    const t = tiketEJ({
      sloupce,
      slosovani: { prvni: '2026-09-08', pocet: 1, dny: ['ut'] },
      kontrola: { od: '2026-09-01', do: null, cenaZaSlosovaniKc: null },
    });
    expect(vyberSlosovani(t, TAHY_EJ).pouzite.map((x) => x.datum)).toEqual(['2026-09-01', '2026-09-08']);
  });

  it('nemíchá hry', () => {
    const t = tiketEJ({ sloupce, kontrola: { od: '2000-01-01', do: null, cenaZaSlosovaniKc: null } });
    expect(vyberSlosovani(t, [...TAHY_EJ, ...TAHY_SP, ...TAHY_EM]).pouzite).toHaveLength(3);
  });

  it('vsazeno je cena za slosování krát počet zkontrolovaných slosování', () => {
    const t = tiketEJ({ sloupce, cenaKc: 400, kontrola: { od: '2026-09-01', do: null, cenaZaSlosovaniKc: 400 } });
    const v = vyhodnotTiket(t, TAHY_EJ, SAZBY);
    expect(v.celkemKc).toBe(5780);
    expect(v.vsazenoKc).toBe(1200);
    expect(v.bilanceKc).toBe(4580);
  });

  it('bez ceny za slosování je vsazeno i bilance null, i když papír cenu má', () => {
    const t = tiketEJ({ sloupce, cenaKc: 400, kontrola: { od: '2026-09-01', do: null, cenaZaSlosovaniKc: null } });
    const v = vyhodnotTiket(t, TAHY_EJ, SAZBY);
    expect(v.vsazenoKc).toBeNull();
    expect(v.bilanceKc).toBeNull();
  });

  it('bez konce pokračuje a součet není jistý', () => {
    const t = tiketEJ({ sloupce, kontrola: { od: '2026-09-01', do: null, cenaZaSlosovaniKc: null } });
    const v = vyhodnotTiket(t, TAHY_EJ, SAZBY);
    expect(v.pokracuje).toBe(true);
    expect(v.soucetJisty).toBe(false);
    expect(v.chybejicichSlosovani).toBe(0);
  });

  it('s koncem do posledního známého tahu nepokračuje, s koncem v budoucnu ano', () => {
    const ukonceny = tiketEJ({ sloupce, kontrola: { od: '2026-09-01', do: '2026-09-08', cenaZaSlosovaniKc: null } });
    expect(vyhodnotTiket(ukonceny, TAHY_EJ, SAZBY).pokracuje).toBe(false);
    expect(vyhodnotTiket(ukonceny, TAHY_EJ, SAZBY).soucetJisty).toBe(true);

    const doBudoucna = tiketEJ({ sloupce, kontrola: { od: '2026-09-01', do: '2026-12-31', cenaZaSlosovaniKc: null } });
    expect(vyhodnotTiket(doBudoucna, TAHY_EJ, SAZBY).pokracuje).toBe(true);
  });

  it('papírový tiket nepokračuje a vsazeno je jeho cena', () => {
    const v = vyhodnotTiket(tiketEJ({ cenaKc: 400 }), TAHY_EJ, SAZBY);
    expect(v.pokracuje).toBe(false);
    expect(v.vsazenoKc).toBe(400);
  });
});

describe('chybějící tah uprostřed (díra od backendu)', () => {
  // Tentýž sloupec jako u virtuálního tiketu: 4+1 v tahu 8. 9. 2026 dává 5 780 Kč (listina),
  // 1. 9. nevyhrál nic. Listina 4. 9. se „nezpracovala“ — tah chybí, pozdější tah 8. 9. je.
  const sloupce: readonly Sloupec[] = [{ hra: 'eurojackpot', cisla: [47, 14, 27, 34, 1], eurocisla: [4, 1] }];
  const bezTahu = [EJ_2026_09_01, EJ_2026_09_08];
  const dira = [{ hra: 'eurojackpot', datum: '2026-09-04' }] as const;
  const papir = tiketEJ({ sloupce, slosovani: { prvni: '2026-09-01', pocet: 2, dny: null } });

  it('bez hlášení díry by papírový tiket přeskočil na pozdější tah — proto se díra hlásí', () => {
    const v = vyhodnotTiket(papir, bezTahu, SAZBY);
    expect(v.slosovani.map((s) => s.datum)).toEqual(['2026-09-01', '2026-09-08']);
    expect(v.soucetJisty).toBe(true);
  });

  it('papírový tiket na díru nepřeskočí: slosování chybí a součet není jistý', () => {
    const v = vyhodnotTiket(papir, bezTahu, SAZBY, [], [], dira);
    expect(v.slosovani.map((s) => s.datum)).toEqual(['2026-09-01']);
    expect(v.celkemKc).toBe(0);
    expect(v.chybejicichSlosovani).toBe(1);
    expect(v.soucetJisty).toBe(false);
  });

  it('díra mimo dny tiketu nebo před jeho začátkem tiket neovlivní', () => {
    const jenUtery = tiketEJ({ sloupce, slosovani: { prvni: '2026-09-01', pocet: 2, dny: ['ut'] } });
    expect(vyberSlosovani(jenUtery, bezTahu, dira)).toEqual({ pouzite: bezTahu, chybi: 0 });
    const odOsmeho = tiketEJ({ sloupce, slosovani: { prvni: '2026-09-08', pocet: 1, dny: null } });
    expect(vyberSlosovani(odOsmeho, bezTahu, dira)).toEqual({ pouzite: [EJ_2026_09_08], chybi: 0 });
  });

  it('díra jiné hry tiket neovlivní', () => {
    expect(vyberSlosovani(papir, bezTahu, [{ hra: 'sportka', datum: '2026-09-04' }]).chybi).toBe(0);
  });

  it('virtuální tiket díru v rozsahu počítá jako chybějící slosování', () => {
    const t = tiketEJ({ sloupce, kontrola: { od: '2026-09-01', do: '2026-09-08', cenaZaSlosovaniKc: null } });
    const v = vyhodnotTiket(t, bezTahu, SAZBY, [], [], dira);
    expect(v.slosovani.map((s) => s.datum)).toEqual(['2026-09-01', '2026-09-08']);
    expect(v.celkemKc).toBe(5780);
    expect(v.chybejicichSlosovani).toBe(1);
    expect(v.soucetJisty).toBe(false);
  });
});
