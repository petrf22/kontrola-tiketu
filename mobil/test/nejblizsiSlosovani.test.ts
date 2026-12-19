import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { TahEurojackpot, TahSportka } from '@kontrola-tiketu/jadro';
import { nactiVysledky } from '../src/app/data/import.js';
import { nejblizsiVyhry } from '../src/app/data/nejblizsiSlosovani.js';

/** Všechny částky v očekáváních jsou opsané z balíku, tedy z výherních listin. */
const nactene = nactiVysledky(readFileSync(new URL('fixtures/vysledky-2026-35-az-37.json', import.meta.url), 'utf8'));
if (nactene.stav !== 'ok') throw new Error('Balík výsledků se nenačetl.');
const { tahy } = nactene;

// Balík končí Eurojackpotem v úterý 8. 9., Sportkou v neděli 6. 9. a Euromiliony v sobotu 12. 9.
const NEDELE_13_9 = new Date('2026-09-13T12:00:00+02:00');

describe('výhry na nejbližší slosování', () => {
  it('vezme částky z listiny posledního tahu a dopočítá další slosování podle rozvrhu', () => {
    expect(nejblizsiVyhry(tahy, new Date('2026-09-08T22:00:00+02:00'))).toEqual([
      { hra: 'eurojackpot', datum: '2026-09-11', zTahu: '2026-09-08', zastarale: false,
        vyhry: [{ nazev: 'Jackpot', castkaKc: 968_000_000 }] },
      { hra: 'sportka', datum: '2026-09-09', zTahu: '2026-09-06', zastarale: false,
        vyhry: [{ nazev: 'Jackpot 1. pořadí', castkaKc: 9_300_000 }, { nazev: 'Superjackpot', castkaKc: 259_000_000 }] },
      { hra: 'euromiliony', datum: '2026-09-15', zTahu: '2026-09-12', zastarale: false,
        vyhry: [{ nazev: 'Jackpot', castkaKc: 89_500_000 }] },
    ]);
  });

  it('slosování, které už proběhlo a nemá výsledky, označí jako zastaralé', () => {
    const stav = nejblizsiVyhry(tahy, NEDELE_13_9);
    expect(stav.map((s) => [s.hra, s.zastarale])).toEqual([
      ['eurojackpot', true], ['sportka', true], ['euromiliony', false],
    ]);
  });

  it('dnešní slosování před 19. hodinou je ještě nejbližší, od 19 hodin už ne', () => {
    const em = (ted: string) => nejblizsiVyhry(tahy, new Date(ted)).find((s) => s.hra === 'euromiliony')!;
    expect(em('2026-09-15T18:59:00+02:00').zastarale).toBe(false);
    expect(em('2026-09-15T19:00:00+02:00').zastarale).toBe(true);
  });

  it('počítá podle pražského času, ať je telefon v kterékoli zóně', () => {
    // 15. 9. 2026 17:30 UTC je v Praze 19:30, v New Yorku ještě odpoledne téhož dne.
    const em = nejblizsiVyhry(tahy, new Date('2026-09-15T17:30:00Z')).find((s) => s.hra === 'euromiliony')!;
    expect(em.zastarale).toBe(true);
    // 10. 9. 2026 23:30 UTC je v Praze už pátek 11. 9. — den losování, ale ráno.
    const ej = nejblizsiVyhry(tahy, new Date('2026-09-10T23:30:00Z')).find((s) => s.hra === 'eurojackpot')!;
    expect(ej).toMatchObject({ datum: '2026-09-11', zastarale: false });
  });

  it('zrušené losování přeskočí', () => {
    const stav = nejblizsiVyhry(tahy, NEDELE_13_9, [{ hra: 'euromiliony', datum: '2026-09-15', zruseno: true }]);
    expect(stav.find((s) => s.hra === 'euromiliony')!.datum).toBe('2026-09-19');
  });

  it('chybějící a nulové částky vynechá, hru bez částek i bez tahu nevrátí', () => {
    const ej = tahy.find((t): t is TahEurojackpot => t.hra === 'eurojackpot' && t.datum === '2026-09-08')!;
    const sp = tahy.find((t): t is TahSportka => t.hra === 'sportka' && t.datum === '2026-09-06')!;
    const bezSuper: TahSportka = { ...sp, superJackpotKc: null };
    expect(nejblizsiVyhry([{ ...ej, jackpotKc: 0 }, bezSuper], NEDELE_13_9)).toEqual([
      { hra: 'sportka', datum: '2026-09-09', zTahu: '2026-09-06', zastarale: true,
        vyhry: [{ nazev: 'Jackpot 1. pořadí', castkaKc: 9_300_000 }] },
    ]);
    expect(nejblizsiVyhry([], NEDELE_13_9)).toEqual([]);
  });
});
