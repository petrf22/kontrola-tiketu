import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { vyhodnotTiket, type Tah, type Tiket } from '@kontrola-tiketu/jadro';
import { platneChybejici, prectiChybejici, sloucChybejici } from '../src/app/data/chybejiciTahy.js';
import { nactiVysledky } from '../src/app/data/import.js';

/**
 * Díra v tazích: listina 4. 9. 2026 se na backendu „nezpracovala“, tah 8. 9. je. Balík je
 * skutečný výstup backendu, jen bez jednoho tahu a s klíčem `chybejiciTahy`, který by k němu
 * backend přidal.
 */
const SOUBOR = readFileSync(new URL('fixtures/vysledky-2026-35-az-37.json', import.meta.url), 'utf8');
const DIRA = { hra: 'eurojackpot', datum: '2026-09-04' } as const;

function balikSDirou(): string {
  const balik = JSON.parse(SOUBOR) as { tahy: Tah[]; chybejiciTahy?: unknown };
  balik.tahy = balik.tahy.filter((t) => !(t.hra === DIRA.hra && t.datum === DIRA.datum));
  balik.chybejiciTahy = [DIRA];
  return JSON.stringify(balik);
}

// 4+1 v tahu 8. 9. 2026 dává 5 780 Kč (listina), 1. 9. tentýž sloupec nevyhrál nic.
const TIKET: Tiket = {
  id: 'dira',
  hra: 'eurojackpot',
  sloupce: [{ hra: 'eurojackpot', cisla: [47, 14, 27, 34, 1], eurocisla: [4, 1] }],
  slosovani: { prvni: '2026-09-01', pocet: 2, dny: null },
  kodDoplnkoveHry: null,
  cenaKc: null,
  vlozeno: '2026-08-31T10:00:00Z',
};

describe('díra v tazích od balíku k vyhodnocení', () => {
  it('import díru přečte a tiket na ni nevyhodnotí jako konečný', () => {
    const nactene = nactiVysledky(balikSDirou());
    if (nactene.stav !== 'ok') throw new Error(nactene.duvod);
    expect(nactene.chybejiciTahy).toEqual([DIRA]);

    const v = vyhodnotTiket(TIKET, nactene.tahy, nactene.sazbyExtra6, [], [], nactene.chybejiciTahy);
    expect(v.slosovani.map((s) => s.datum)).toEqual(['2026-09-01']);
    expect(v.chybejicichSlosovani).toBe(1);
    expect(v.soucetJisty).toBe(false);
  });

  it('balík bez klíče žádné díry nemá', () => {
    const nactene = nactiVysledky(SOUBOR);
    expect(nactene.stav === 'ok' && nactene.chybejiciTahy).toEqual([]);
  });

  it('vadný seznam děr balík odmítne — tiše zahozená díra by vypadala jako vyhodnocený tiket', () => {
    const balik = JSON.parse(SOUBOR) as Record<string, unknown>;
    balik['chybejiciTahy'] = [{ hra: 'eurojackpot', datum: '4. 9. 2026' }];
    expect(nactiVysledky(JSON.stringify(balik)).stav).toBe('chyba');
  });
});

describe('prectiChybejici', () => {
  it('neznámou hru přeskočí, ostatní nechá', () => {
    expect(prectiChybejici([DIRA, { hra: 'loto', datum: '2026-09-04' }])).toEqual([DIRA]);
  });

  it('chybějící hodnota znamená žádné díry, nesmysl je chyba', () => {
    expect(prectiChybejici(undefined)).toEqual([]);
    expect(prectiChybejici(null)).toEqual([]);
    expect(prectiChybejici('2026-09-04')).toBeNull();
    expect(prectiChybejici([{ hra: 'eurojackpot' }])).toBeNull();
  });
});

describe('sloucChybejici', () => {
  const tah = (datum: string) => ({ hra: 'eurojackpot', datum }) as Tah;

  it('balík bez děr zavře uloženou díru ve svém rozsahu', () => {
    expect(sloucChybejici([DIRA], { tahy: [tah('2026-09-01'), tah('2026-09-08')], chybejiciTahy: [] })).toEqual([]);
  });

  it('díru mimo rozsah balíku (jiný rok) nechá', () => {
    const lonska = { hra: 'sportka', datum: '2025-12-28' } as const;
    expect(sloucChybejici([lonska], { tahy: [tah('2026-01-02')], chybejiciTahy: [DIRA] })).toEqual([lonska, DIRA]);
  });

  it('díra na konci roku, kterou hlásí balík bez tahu toho dne, se uloží', () => {
    const prosincova = { hra: 'eurojackpot', datum: '2026-12-29' } as const;
    expect(sloucChybejici([], { tahy: [tah('2026-12-25')], chybejiciTahy: [prosincova] })).toEqual([prosincova]);
  });

  it('prázdný balík nic nezmění', () => {
    expect(sloucChybejici([DIRA], { tahy: [], chybejiciTahy: [] })).toEqual([DIRA]);
  });
});

describe('platneChybejici', () => {
  it('doplněný tah díru zavře', () => {
    expect(platneChybejici([DIRA], [{ hra: 'eurojackpot', datum: '2026-09-04' } as Tah])).toEqual([]);
    expect(platneChybejici([DIRA], [{ hra: 'sportka', datum: '2026-09-04' } as Tah])).toEqual([DIRA]);
  });
});
