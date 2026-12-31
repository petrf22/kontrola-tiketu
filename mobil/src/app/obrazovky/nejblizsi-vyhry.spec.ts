import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EJ_2026_09_08 } from '../../../knihovny/jadro/test/fixtures/eurojackpot';
import { SP_2026_09_06 } from '../../../knihovny/jadro/test/fixtures/sportka';
import { EM_2026_09_08 } from '../../../knihovny/jadro/test/fixtures/euromiliony';
import { ImportVysledku } from './import-vysledku';
import { Prehled } from './prehled';
import { Stav } from '../data/stav';
import { ULOZISTE } from '../data/tokeny';
import { UlozisteVPameti } from '../data/uloziste';

/** Částky opsané z fixtur jádra, tedy z výherních listin. */
describe('Příště se hraje o', () => {
  const blok = (f: ComponentFixture<unknown>) => (f.nativeElement as HTMLElement).querySelector('.nejblizsi');
  const text = (f: ComponentFixture<unknown>, hra: string) =>
    [...(blok(f)?.querySelector(`[data-hra="${hra}"]`)?.querySelectorAll('.hra, .datum, dt, dd, p') ?? [])]
      .map(el => el.textContent?.replace(/\s+/g, ' ').trim()).join(' ');

  function priprav(ted: string) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ULOZISTE, useClass: UlozisteVPameti }] });
    const stav = TestBed.inject(Stav);
    stav.tahy.set([EJ_2026_09_08, SP_2026_09_06, EM_2026_09_08]);
    stav.ted.set(new Date(ted));
  }

  it('Přehled ukáže částky i bez jediného tiketu', async () => {
    priprav('2026-09-09T10:00:00+02:00');
    const f = TestBed.createComponent(Prehled);
    await f.whenStable();
    expect(blok(f)?.querySelector('h3')?.textContent).toBe('Příště se hraje o');
    expect(text(f, 'eurojackpot')).toBe('Eurojackpot pátek 11. 9. 2026 Jackpot 968 000 000 Kč');
    expect(text(f, 'sportka')).toBe('Sportka středa 9. 9. 2026 Jackpot 1. pořadí 9 300 000 Kč Superjackpot 259 000 000 Kč');
    expect(text(f, 'euromiliony')).toBe('Euromiliony sobota 12. 9. 2026 Jackpot 89 400 000 Kč');
    expect((f.nativeElement as HTMLElement).textContent).toContain('Zatím tu nic není.');
  });

  it('Výsledky losování ho ukážou; proběhlé slosování bez výsledků místo částky jen vysvětlí', async () => {
    priprav('2026-09-09T20:00:00+02:00');
    const f = TestBed.createComponent(ImportVysledku);
    await f.whenStable();
    expect(text(f, 'sportka')).toBe('Sportka středa 9. 9. 2026 Částka na další slosování bude známa po stažení výsledků z 9. 9. 2026.');
    expect(text(f, 'eurojackpot')).toContain('968 000 000 Kč');
  });

  it('bez stažených výsledků se nevykreslí', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ULOZISTE, useClass: UlozisteVPameti }] });
    const f = TestBed.createComponent(Prehled);
    await f.whenStable();
    expect(blok(f)).toBeNull();
  });
});
