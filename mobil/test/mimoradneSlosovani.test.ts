import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  duplicity,
  terminyTiketu,
  vyberSlosovani,
  vyhodnotTiket,
  type ChybejiciTah,
  type Tiket,
} from '@kontrola-tiketu/jadro';
import { rozpoznejHru } from '@kontrola-tiketu/ocr';
import { platneChybejici, sloucChybejiciZImportu } from '../src/app/data/chybejiciTahy.js';
import { nactiVysledky } from '../src/app/data/import.js';
import { nejblizsiVyhry } from '../src/app/data/nejblizsiSlosovani.js';
import { stavVysledku } from '../src/app/data/stavVysledku.js';

/**
 * Sportka o Vánocích 2026: středa 23. 12., mimořádný čtvrtek 24. 12., pátek 25. 12. a ohlášený
 * čtvrtek 31. 12. Tahy i částky jsou z balíku serveru, tedy z výherních listin.
 */
const TEXT = readFileSync(new URL('fixtures/vysledky-2026-vanoce.json', import.meta.url), 'utf8');
const balik = nactiVysledky(TEXT);
if (balik.stav !== 'ok') throw new Error(balik.duvod);
const { tahy, chybejiciTahy: mezery } = balik;
const doData = (datum: string) => tahy.filter((t) => t.datum <= datum);

const tiket = (over: Partial<Tiket> = {}): Tiket => ({
  id: 'vanoce',
  hra: 'sportka',
  sloupce: [{ hra: 'sportka', cisla: [24, 38, 22, 44, 1, 2] }],
  slosovani: { prvni: '2026-12-24', pocet: 1, dny: null },
  kodDoplnkoveHry: null,
  cenaKc: null,
  vlozeno: '2026-12-22T10:00:00Z',
  ...over,
});
const data = (t: Tiket, z = tahy, m: readonly ChybejiciTah[] = mezery) => vyberSlosovani(t, z, m).pouzite.map((x) => x.datum);

describe('mimořádné slosování', () => {
  it('balík je přečte a zůstanou i vedle svého tahu', () => {
    expect(mezery).toEqual([
      { hra: 'sportka', datum: '2026-12-24', mimoradne: true },
      { hra: 'sportka', datum: '2026-12-31', mimoradne: true },
    ]);
    expect(platneChybejici(mezery, tahy)).toEqual(mezery);
    expect(sloucChybejiciZImportu(mezery, { tahy, chybejiciTahy: [] })).toEqual(mezery);
  });

  it('vadný seznam balík odmítne', () => {
    const vadny = { ...JSON.parse(TEXT), mimoradnaLosovani: [{ hra: 'sportka' }] };
    expect(nactiVysledky(JSON.stringify(vadny)).stav).toBe('chyba');
  });

  it('tiket na Štědrý den se vyhodnotí podle jeho tahu', () => {
    const v = vyhodnotTiket(tiket(), tahy, [], [], [], mezery);
    expect(v.slosovani.map((s) => s.datum)).toEqual(['2026-12-24']);
    expect(v.celkemKc).toBe(922); // čtyři čísla v prvním tahu, listina 24. 12. 2026
    expect(v.soucetJisty).toBe(true);
  });

  it('dokud tah není, čeká na svůj den a nedostane páteční', () => {
    expect(terminyTiketu(tiket(), doData('2026-12-23'), mezery, '2026-12-24')).toEqual({ pristi: '2026-12-24', posledni: '2026-12-24' });
    const bezCtvrtka = tahy.filter((t) => t.datum !== '2026-12-24');
    expect(vyberSlosovani(tiket(), bezCtvrtka, mezery)).toEqual({ pouzite: [], chybi: 1 });
    const silvestr = tiket({ slosovani: { prvni: '2026-12-31', pocet: 1, dny: null } });
    expect(terminyTiketu(silvestr, tahy, mezery, '2026-12-26').pristi).toBe('2026-12-31');
  });

  it('běžný tiket na víc slosování ho přeskočí', () => {
    const bezny = tiket({ slosovani: { prvni: '2026-12-23', pocet: 3, dny: null } });
    expect(data(bezny)).toEqual(['2026-12-23', '2026-12-25']);
    expect(terminyTiketu(bezny, tahy, mezery, '2026-12-26')).toEqual({ pristi: '2026-12-27', posledni: '2026-12-27' });
  });

  it('virtuální tiket ho přeskočí, pokud jím nezačíná', () => {
    const kontrola = { od: '2026-12-20', do: null, cenaZaSlosovaniKc: null };
    expect(data(tiket({ slosovani: { prvni: '2026-12-20', pocet: 1, dny: null }, kontrola }))).toEqual(['2026-12-20', '2026-12-23', '2026-12-25']);
    expect(data(tiket({ kontrola: { ...kontrola, od: '2026-12-24' } }))).toEqual(['2026-12-24', '2026-12-25']);
  });

  it('běžný tiket se stejnými čísly přes Vánoce není duplicita', () => {
    const bezny = tiket({ id: 'bezny', slosovani: { prvni: '2026-12-23', pocet: 3, dny: null } });
    expect(duplicity(tiket(), [bezny], tahy, mezery)).toEqual([]);
  });

  it('bez seznamu od backendu se tah mimo rozvrh započítá jako dřív', () => {
    expect(data(tiket({ slosovani: { prvni: '2026-12-23', pocet: 3, dny: null } }), tahy, [])).toEqual(['2026-12-23', '2026-12-24', '2026-12-25']);
  });

  it('patička ho hlásí, jen když proběhlo a výsledek chybí', () => {
    const chybi = (z: typeof tahy, ted: string) => stavVysledku(z, new Date(ted), mezery)[0]!.chybi;
    expect(chybi(tahy, '2026-12-26T12:00:00+01:00')).toEqual([]);
    expect(chybi(doData('2026-12-23'), '2026-12-24T12:00:00+01:00')).toEqual([]);
    expect(chybi(doData('2026-12-23'), '2026-12-24T22:00:00+01:00')).toEqual(['2026-12-24']);
    expect(chybi(tahy.filter((t) => t.datum !== '2026-12-24'), '2026-12-26T12:00:00+01:00')).toEqual(['2026-12-24']);
  });

  it('je nejbližším slosováním po posledním tahu', () => {
    expect(nejblizsiVyhry(doData('2026-12-23'), new Date('2026-12-24T10:00:00+01:00'), mezery)[0])
      .toMatchObject({ hra: 'sportka', datum: '2026-12-24', zastarale: false });
  });

  it('čtvrtek v hlavičce tiketu hru nevyřadí', () => {
    expect(rozpoznejHru(['SLOSOVÁNÍ: 1 (ČT) 24.12.2026', 'Šance: 123456 ANO'], null).hra).toBe('sportka');
    expect(rozpoznejHru(['SLOSOVÁNÍ: 1 (ČT) 24.12.2026'], null).hra).toBeNull();
  });
});
