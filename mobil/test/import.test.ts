import { describe, expect, it } from 'vitest';
import { NEJSTARSI_VERZE_FORMATU, VERZE_FORMATU } from '@kontrola-tiketu/jadro';
import { nactiVysledky, shrnutiImportu, type UspesnyImport } from '../src/app/data/import.js';
import { EJ_2026_09_01, EJ_2026_09_08 } from '../knihovny/jadro/test/fixtures/eurojackpot.js';
import { SP_2026_09_02 } from '../knihovny/jadro/test/fixtures/sportka.js';
import { EM_2026_09_08 } from '../knihovny/jadro/test/fixtures/euromiliony.js';
import { readFileSync } from 'node:fs';

/** Skutečný balík od backendu: sazby i tahy se v testech kontroly opisují z něj. */
const BALIK = JSON.parse(readFileSync(new URL('fixtures/vysledky-2026-35-az-37.json', import.meta.url), 'utf8'));
const BALIK_38_40 = readFileSync(new URL('fixtures/vysledky-2026-38-az-40.json', import.meta.url), 'utf8');

function soubor(zmeny: Record<string, unknown> = {}): string {
  return JSON.stringify({
    verzeFormatu: VERZE_FORMATU,
    vygenerovano: '2026-09-09T06:00:00.000Z',
    zdroj: 'https://www.allwyn.cz/system/vyherka',
    obdobi: { od: '2026-35', do: '2026-37' },
    sazbyExtra6: [],
    tahy: [EJ_2026_09_01, SP_2026_09_02, EJ_2026_09_08],
    ...zmeny,
  });
}

describe('nactiVysledky — platný soubor', () => {
  const vysledek = nactiVysledky(soubor());

  it('načte tahy i metadata', () => {
    expect(vysledek.stav).toBe('ok');
    if (vysledek.stav !== 'ok') return;
    expect(vysledek.tahy).toHaveLength(3);
    expect(vysledek.vygenerovano).toBe('2026-09-09T06:00:00.000Z');
    expect(vysledek.obdobi).toEqual({ od: '2026-35', do: '2026-37' });
  });

  it('chybějící sazby Extra 6 nejsou chyba — jádro si s tím poradí', () => {
    const bezSazeb = nactiVysledky(soubor({ sazbyExtra6: undefined }));
    expect(bezSazeb.stav).toBe('ok');
    if (bezSazeb.stav === 'ok') expect(bezSazeb.sazbyExtra6).toEqual([]);
  });

  it('přečte Euromiliony i sazby Eurošance', () => {
    const sazba = BALIK.sazbyEurosance[0];
    const v = nactiVysledky(soubor({ tahy: [EM_2026_09_08], sazbyEurosance: [sazba] }));
    expect(v.stav).toBe('ok');
    if (v.stav !== 'ok') return;
    expect(v.tahy).toEqual([EM_2026_09_08]);
    expect(v.sazbyEurosance).toEqual([sazba]);
  });

  it('chybějící sazby Eurošance nejsou chyba', () => {
    const v = nactiVysledky(soubor());
    expect(v.stav === 'ok' && v.sazbyEurosance).toEqual([]);
  });

  it('tah hry, kterou aplikace nezná, přeskočí a zbytek přečte', () => {
    // Přibude-li na serveru další hra, aplikace kvůli ní nesmí přestat stahovat.
    const v = nactiVysledky(soubor({ tahy: [EJ_2026_09_01, { hra: 'keno', datum: '2026-09-01', cokoliv: 1 }] }));
    expect(v.stav).toBe('ok');
    if (v.stav === 'ok') expect(v.tahy).toEqual([EJ_2026_09_01]);
  });

  it('přečte ceník, starší balík bez něj a cenu hry, kterou aplikace nezná, přeskočí', () => {
    const cena = { hra: 'sportka', platnostOd: '2024-10-02', sloupecKc: 30, doplnkovaHraKc: 30, zdroj: 'test' };
    const keno = { hra: 'keno', platnostOd: '2024-10-02', sloupecKc: 20, doplnkovaHraKc: null, zdroj: 'test' };
    const v = nactiVysledky(soubor({ ceny: [cena, keno] }));
    expect(v.stav === 'ok' && v.ceny).toEqual([cena]);
    const bez = nactiVysledky(soubor());
    expect(bez.stav === 'ok' && bez.ceny).toEqual([]);
  });

  it('chybějící období nezabrání importu', () => {
    const bezObdobi = nactiVysledky(soubor({ obdobi: undefined }));
    expect(bezObdobi.stav).toBe('ok');
    if (bezObdobi.stav === 'ok') expect(bezObdobi.obdobi).toBeNull();
  });
});

describe('nactiVysledky — vadný soubor', () => {
  const duvod = (text: string) => {
    const v = nactiVysledky(text);
    return v.stav === 'chyba' ? v.duvod : '(prošlo)';
  };

  it('odmítne, co není JSON', () => {
    expect(duvod('tohle není json')).toMatch(/není platný JSON/);
  });

  it('odmítne cizí JSON bez verze formátu', () => {
    expect(duvod('{"neco":"jineho"}')).toMatch(/verzi formátu/);
  });

  it('u starší verze poradí stáhnout aktuální balík', () => {
    expect(duvod(soubor({ verzeFormatu: NEJSTARSI_VERZE_FORMATU - 1 }))).toMatch(/starší.*aktuální balík/s);
  });

  it('přijme verzi 2 (balík bez děr) i 3 (balík s dírou)', () => {
    expect(nactiVysledky(soubor({ verzeFormatu: 2 })).stav).toBe('ok');
    expect(nactiVysledky(soubor({ verzeFormatu: 3, chybejiciTahy: [{ hra: 'eurojackpot', datum: '2026-09-04' }] })).stav).toBe('ok');
  });

  it('u novější verze poradí aktualizovat aplikaci', () => {
    expect(duvod(soubor({ verzeFormatu: VERZE_FORMATU + 1 }))).toMatch(/novější.*aplikaci/s);
  });

  it('odmítne soubor bez tahů', () => {
    expect(duvod(soubor({ tahy: undefined }))).toMatch(/seznam tahů/);
    expect(duvod(soubor({ tahy: [] }))).toMatch(/žádný tah/);
  });

  it('odmítne pole místo objektu', () => {
    expect(duvod('[]')).toMatch(/čekal se objekt/);
  });

  it('pozná tah bez uvedené hry', () => {
    expect(duvod(soubor({ tahy: [{ datum: '2026-09-01' }] }))).toMatch(/nemá uvedenou hru/);
  });

  it('pozná Euromiliony bez Eurošance', () => {
    const { eurosance, ...bezEurosance } = EM_2026_09_08;
    expect(duvod(soubor({ tahy: [bezEurosance] }))).toMatch(/Eurošanci/);
  });

  it('pozná tah, kterému pole s tabulkou výher úplně chybí', () => {
    const { poradi, ...bezPole } = EJ_2026_09_01;
    expect(duvod(soubor({ tahy: [bezPole] }))).toMatch(/tabulku výher/);
  });

  it('prázdnou tabulku přijme — u starších tahů ji Allwyn nezveřejnil', () => {
    // Vyhodnocení pak řekne „pořadí znám, částku ne“ místo aby tah zmizel.
    const bezTabulky = { ...EJ_2026_09_01, poradi: [] };
    expect(nactiVysledky(soubor({ tahy: [bezTabulky] })).stav).toBe('ok');
  });

  it('pozná Sportku bez dvojice tahů', () => {
    const jenJeden = { ...SP_2026_09_02, tahy: [SP_2026_09_02.tahy[0]] };
    expect(duvod(soubor({ tahy: [jenJeden] }))).toMatch(/dva tahy Sportky/);
  });

  it('odmítne ceník s neplatnou cenou — zkreslil by bilanci', () => {
    const cena = { hra: 'sportka', platnostOd: '2024-10-02', sloupecKc: 30, doplnkovaHraKc: null, zdroj: 'test' };
    expect(duvod(soubor({ ceny: [cena, { ...cena, sloupecKc: '30' }] }))).toBe('Cena č. 2 nemá kladnou cenu sloupce.');
    expect(duvod(soubor({ ceny: [{ ...cena, platnostOd: '2. 10. 2024' }] }))).toContain('platnostOd');
    expect(duvod(soubor({ ceny: [{ ...cena, doplnkovaHraKc: 0 }] }))).toContain('doplňkové hry');
  });

  it('řekne, který tah je vadný', () => {
    expect(duvod(soubor({ tahy: [EJ_2026_09_01, { hra: 'sportka', datum: 'včera' }] }))).toMatch(
      /Tah č. 2/,
    );
  });
});

describe('shrnutiImportu', () => {
  it('řekne, kolik čeho a za jaké období se načetlo', () => {
    const vysledek = nactiVysledky(soubor()) as UspesnyImport;
    const shrnuti = shrnutiImportu(vysledek);
    expect(shrnuti).toContain('3 tahů');
    expect(shrnuti).toContain('1. 9. 2026');
    expect(shrnuti).toContain('eurojackpot: 2');
    expect(shrnuti).toContain('sportka: 1');
  });
});

describe('nactiVysledky — úplná kontrola před zápisem (review 1.2.1, bod 8)', () => {
  const tahy = (zmena: (t: Record<string, unknown>) => void, zaklad: unknown = SP_2026_09_02) => {
    const tah = structuredClone(zaklad) as Record<string, unknown>;
    zmena(tah);
    return soubor({ tahy: [EJ_2026_09_01, tah] });
  };
  const duvod = (text: string) => {
    const v = nactiVysledky(text);
    return v.stav === 'chyba' ? v.duvod : 'ok';
  };

  it('oba skutečné balíky od backendu projdou celé', () => {
    expect(nactiVysledky(JSON.stringify(BALIK)).stav).toBe('ok');
    expect(nactiVysledky(BALIK_38_40).stav).toBe('ok');
  });

  it('Sportka s null místo tahů neprojde a hláška ukáže záznam', () => {
    expect(duvod(tahy((t) => { t['tahy'] = [null, null]; }))).toBe('Tah č. 2 (sportka 2026-09-02): 1. tah není objekt.');
  });

  it('čísla mimo rozsah, ve špatném počtu nebo dvakrát neprojdou', () => {
    expect(duvod(tahy((t) => { (t['cisla'] as number[])[0] = 51; }, EJ_2026_09_08))).toMatch(/„cisla“ obsahuje 51 mimo rozsah 1–50/);
    expect(duvod(tahy((t) => { t['eurocisla'] = [4]; }, EJ_2026_09_08))).toMatch(/„eurocisla“ má 1 čísel místo 2/);
    expect(duvod(tahy((t) => { (t['cisla'] as number[])[1] = (t['cisla'] as number[])[0]!; }, EM_2026_09_08))).toMatch(/dvakrát/);
    expect(duvod(tahy((t) => { t['druheOsudi'] = 6; }, EM_2026_09_08))).toMatch(/„druheOsudi“/);
    expect(duvod(tahy((t) => { ((t['tahy'] as Record<string, unknown>[])[1]!)['dodatkove'] = 0; }))).toMatch(/2\. tah nemá platné dodatkové/);
  });

  it('neexistující datum a den, který s datem nesedí, neprojdou', () => {
    expect(duvod(tahy((t) => { t['datum'] = '2026-02-31'; }))).toMatch(/nemá platné datum/);
    expect(duvod(tahy((t) => { t['den'] = 'ct'; }))).toMatch(/den „ct“ nesedí s datem/);
  });

  it('vadná tabulka výher nebo Šance neprojde, prázdná ano', () => {
    expect(duvod(tahy((t) => { ((t['tahy'] as Record<string, unknown>[])[0]!)['poradi'] = [{ klic: 'I' }]; }))).toMatch(/tabulka výher „poradi“ řádek 1 nemá popis/);
    expect(duvod(tahy((t) => { (t['sance'] as Record<string, unknown>)['cislice'] = '12345'; }))).toMatch(/Šance nemá šest číslic/);
    expect(duvod(tahy((t) => { t['sance'] = null; }))).toBe('ok');
    expect(duvod(tahy((t) => { t['poradi'] = []; }, EJ_2026_09_08))).toBe('ok');
  });

  it('tentýž tah dvakrát neprojde', () => {
    expect(duvod(soubor({ tahy: [EJ_2026_09_01, EJ_2026_09_01] }))).toMatch(/je v souboru podruhé/);
  });

  it('vadné sazby neprojdou, i když tahy jsou v pořádku', () => {
    const extra6 = structuredClone(BALIK.sazbyExtra6[0]);
    extra6.nasobky.peticisli = 'hodně';
    expect(duvod(soubor({ sazbyExtra6: [extra6] }))).toMatch(/Sazba č. 1 v „sazbyExtra6“ nemá platnou hodnotu pro „peticisli“/);
    const eurosance = structuredClone(BALIK.sazbyEurosance[0]);
    delete eurosance.vyhryKc.dvojcisli;
    expect(duvod(soubor({ sazbyEurosance: [eurosance] }))).toMatch(/„sazbyEurosance“ nemá platnou hodnotu pro „dvojcisli“/);
    expect(duvod(soubor({ sazbyExtra6: 'žádné' }))).toMatch(/není seznam/);
  });

  it('validní a vadný záznam v jednom souboru shodí celý soubor', () => {
    const vadny = structuredClone(EJ_2026_09_08) as unknown as Record<string, unknown>;
    vadny['extra6'] = 912799;
    expect(duvod(soubor({ tahy: [EJ_2026_09_01, vadny] }))).toBe('Tah č. 2 (eurojackpot 2026-09-08): pole „extra6“ nemá šest číslic.');
  });
});
