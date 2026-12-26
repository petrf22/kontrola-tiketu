import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { VERZE_FORMATU } from '@kontrola-tiketu/jadro';
import { SP_2026_09_06 } from '../../../knihovny/jadro/test/fixtures/sportka';
import { Stav } from '../data/stav';
import { ULOZISTE } from '../data/tokeny';
import { UlozisteVPameti } from '../data/uloziste';
import { NovyTiket } from './novy-tiket';

describe('Mimořádné slosování ve formuláři', () => {
  it('místo výběru dnů řekne, že tiket platí jen na ten den', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ULOZISTE, useClass: UlozisteVPameti }] });
    const stav = TestBed.inject(Stav);
    await stav.nacti();
    expect((await stav.importuj(JSON.stringify({
      verzeFormatu: VERZE_FORMATU, vygenerovano: '2026-09-09T06:00:00.000Z', zdroj: 'https://www.allwyn.cz/system/vyherka',
      obdobi: null, sazbyExtra6: [], tahy: [SP_2026_09_06], mimoradnaLosovani: [{ hra: 'sportka', datum: '2026-12-31' }],
    }))).uspech).toBe(true);

    const f = TestBed.createComponent(NovyTiket);
    const formular = f.componentInstance as unknown as { zmenHru(hra: string): void; prvni: { set(d: string): void }; pocet: { set(n: number): void } };
    const dnu = () => (f.nativeElement as HTMLElement).querySelectorAll('input[name="dny"]').length;
    const veta = () => (f.nativeElement as HTMLElement).textContent!.includes('Mimořádné slosování — tiket platí jen na tento den.');
    formular.zmenHru('sportka');
    formular.prvni.set('2026-12-31');
    await f.whenStable();
    expect([veta(), dnu()]).toEqual([true, 0]);

    formular.pocet.set(2);
    await f.whenStable();
    expect([veta(), dnu()]).toEqual([false, 3]);

    formular.pocet.set(1);
    formular.prvni.set('2026-12-30');
    await f.whenStable();
    expect([veta(), dnu()]).toEqual([false, 3]);
  });
});
