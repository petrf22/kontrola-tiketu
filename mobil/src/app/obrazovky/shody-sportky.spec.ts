import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Tiket } from '@kontrola-tiketu/jadro';
import { SP_2026_09_02, SP_2026_09_06 } from '../../../knihovny/jadro/test/fixtures/sportka';
import { Detail } from './detail';
import { Stav } from '../data/stav';
import { ULOZISTE } from '../data/tokeny';
import { UlozisteVPameti } from '../data/uloziste';

/**
 * Sportka losuje dva tahy. Sloupec 21 5 37 40 15 1 má v prvním tahu (21 5 37 18 34 19) tři
 * shody a V. pořadí, ve druhém (40 15 34 32 24 22) dvě jiné. Sloučené shody by ukázaly pět
 * zvýrazněných čísel — tak to aplikace dělala do 4. 10. 2026 u tiketu uživatele.
 */
const tiket: Tiket = {
  id: 'sp', hra: 'sportka', sloupce: [{ hra: 'sportka', cisla: [21, 5, 37, 40, 15, 1] }],
  slosovani: { prvni: SP_2026_09_02.datum, pocet: 1, dny: null }, kodDoplnkoveHry: null, cenaKc: null,
  vlozeno: '2026-09-02T12:00:00Z',
};

it('detail Sportky ukazuje shody každého tahu zvlášť', async () => {
  TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ULOZISTE, useClass: UlozisteVPameti }] });
  const stav = TestBed.inject(Stav);
  stav.tahy.set([SP_2026_09_02]);
  await stav.ulozTiket(tiket);
  const f = TestBed.createComponent(Detail);
  f.componentRef.setInput('id', tiket.id);
  await f.whenStable();

  const sekce = (f.nativeElement as HTMLElement).querySelector('section ol.sloupce:not(.vsazene)')!.closest('section')!;
  expect([...sekce.querySelectorAll('h3')].map(h => h.textContent?.trim())).toEqual(['1. tah', '2. tah']);
  const tahy = [...sekce.querySelectorAll('ol.sloupce')].map(ol => ({
    sloupec: ol.querySelector('.sloupec-cislo')!.textContent,
    shody: [...ol.querySelectorAll('.kulicka.shoda')].map(k => Number(k.textContent)),
    poradi: ol.querySelector('.poradi')!.textContent?.trim(),
  }));
  expect(tahy).toEqual([
    { sloupec: '1', shody: [21, 5, 37], poradi: 'pořadí V' },
    { sloupec: '1', shody: [40, 15], poradi: '—' },
  ]);
});

it('detail Sportky bez výsledku Šance ukáže, že na ni čeká (review 1.2.1, bod 3)', async () => {
  TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ULOZISTE, useClass: UlozisteVPameti }] });
  const stav = TestBed.inject(Stav);
  stav.tahy.set([{ ...SP_2026_09_06, sance: null }]);
  await stav.ulozTiket({
    ...tiket, id: 'sp-sance', sloupce: [{ hra: 'sportka', cisla: [1, 2, 3, 4, 5, 6] }],
    slosovani: { prvni: '2026-09-06', pocet: 1, dny: null }, kodDoplnkoveHry: '123456',
  });
  const f = TestBed.createComponent(Detail);
  f.componentRef.setInput('id', 'sp-sance');
  await f.whenStable();
  const text = ((f.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  expect(text).toContain('čeká na výsledek Šance');
  expect(text).toContain('Zatím bez výhry, výsledek Šance ještě není.');
  expect(text).not.toContain('Bez výhry.');
  expect(stav.vysledky().get('sp-sance')?.soucetJisty).toBe(false);
});
