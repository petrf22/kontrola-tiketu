import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { prectiTiket } from '@kontrola-tiketu/ocr';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tiketEJ } from '../../../knihovny/ocr/test/pomocnici';
import { RozpracovanyTiket } from '../data/sken';
import { NovyTiket } from './novy-tiket';
import { kamera, Sken } from './sken';

/**
 * Rozpracovaný tiket: kód, fotka a ruční úpravy patří k jednomu tiketu a odchodem ze
 * zadávání se zahodí (review 1.2.1, body 5 a 15).
 */
const cteni = () => prectiTiket(tiketEJ([
  ['SLOSOVÁNÍ: 1 (ÚT)', '08.09.2026'], ['1: 23 30 33 37 47', '02 03 NT'],
]), 'eurojackpot');

const prazdna = { template: '' };

function vypln(f: ComponentFixture<unknown>, selektor: string, hodnota: string) {
  const pole = (f.nativeElement as HTMLElement).querySelector(selektor) as HTMLInputElement;
  expect(pole, selektor).not.toBeNull();
  pole.value = hodnota;
  pole.dispatchEvent(new Event('input', { bubbles: true }));
}
const hodnota = (f: ComponentFixture<unknown>, selektor: string) =>
  ((f.nativeElement as HTMLElement).querySelector(selektor) as HTMLInputElement).value;
const text = (f: ComponentFixture<unknown>) => ((f.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

async function formular() {
  const f = TestBed.createComponent(NovyTiket);
  await f.whenStable();
  return f;
}

describe('Rozpracovaný tiket', () => {
  afterEach(() => vi.restoreAllMocks());

  function nastav() {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: '', component: prazdna as never }, { path: 'tiket/novy', component: prazdna as never }])],
    });
    return TestBed.inject(RozpracovanyTiket);
  }

  it('po odchodu přes hlavní navigaci nový ruční tiket nepřevezme sériové číslo předchozího', async () => {
    const koncept = nastav();
    koncept.ulozKod('A-123', 'sportka');
    expect((await formular()).nativeElement.textContent).toContain('A-123');
    await TestBed.inject(Router).navigateByUrl('/');
    const b = await formular();
    expect(b.nativeElement.textContent).not.toContain('A-123');
    expect(koncept.serioveCislo()).toBeNull();
  });

  it('kód → fotka: zachová sériové číslo, ručně zadané datum i režim uložení', async () => {
    const koncept = nastav();
    koncept.ulozKod('KOD-1', 'eurojackpot');
    const a = await formular();
    vypln(a, '[data-cesta="slosovani.prvni"]', '2026-09-04');
    // „Pouze kontrola bez uložení“.
    (a.componentInstance as unknown as { jenKontrola: { set(v: boolean): void } }).jenKontrola.set(true);
    await a.whenStable();
    a.destroy();

    // Fotka téhož tiketu bez čitelného kódu.
    koncept.ulozCteni(cteni(), ['hlavička']);
    const b = await formular();
    expect(text(b)).toContain('KOD-1');
    expect(hodnota(b, '[data-cesta="slosovani.prvni"]')).toBe('2026-09-04');
    expect(hodnota(b, '.sloupec input:not(.euro)')).toBe('23 30 33 37 47');
    expect((b.componentInstance as unknown as { jenKontrola: () => boolean }).jenKontrola()).toBe(true);
  });

  it('fotka → kód: opravená čísla přežijí doskenování a sériové číslo se doplní', async () => {
    const koncept = nastav();
    koncept.ulozCteni(cteni(), ['hlavička']);
    const a = await formular();
    vypln(a, '.sloupec input:not(.euro)', '23 30 33 37 48');
    await a.whenStable();
    a.destroy();

    koncept.ulozKod('KOD-2', 'eurojackpot');
    const b = await formular();
    expect(text(b)).toContain('KOD-2');
    expect(hodnota(b, '.sloupec input:not(.euro)')).toBe('23 30 33 37 48');
    expect(hodnota(b, '[data-cesta="slosovani.prvni"]')).toBe('2026-09-08');
  });

  it('sken dokončený po odchodu do nového konceptu nezapíše', async () => {
    const koncept = nastav();
    const generace = koncept.generace();
    await TestBed.inject(Router).navigateByUrl('/');
    koncept.ulozKod('POZDE', 'eurojackpot', generace);
    koncept.ulozCteni(cteni(), ['hlavička'], generace);
    expect(koncept.serioveCislo()).toBeNull();
    expect(koncept.cteni()).toBeNull();
  });
});

describe('Vynechaný sloupec na fotce (review 1.2.1, bod 16)', () => {
  const fotka = (...sloupce: string[][]) =>
    prectiTiket(tiketEJ([['SLOSOVÁNÍ: 1 (ÚT)', '08.09.2026'], ...sloupce]), 'eurojackpot');

  it('sloupce 1 a 3 ukáže na svých místech a druhý označí jako chybějící', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(RozpracovanyTiket).ulozCteni(fotka(['1: 23 30 33 37 47', '02 03 NT'], ['3: 01 02 03 04 05', '06 07 NT']), ['hlavička']);
    const f = await formular();
    const pole = [...(f.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('.sloupec input:not(.euro)')].map((p) => p.value);
    expect(pole).toEqual(['23 30 33 37 47', '', '1 2 3 4 5']);
    expect(text(f)).toContain('Sloupec 2 na fotce chybí');
    // Domyšlená čísla se nepoužijí: prázdný sloupec je chyba, dokud ho uživatel nedoplní.
    expect((f.componentInstance as unknown as { problemy: () => unknown[] }).problemy().length).toBeGreaterThan(0);
    vypln(f, '[data-cesta="sloupce[1].cisla"]', '10 11 12 13 14');
    await f.whenStable();
    expect(text(f)).not.toContain('Sloupec 2 na fotce chybí');
  });

  it('zdvojené pořadí ohlásí a sloupce nechá, jak se přečetly', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(RozpracovanyTiket).ulozCteni(fotka(['1: 23 30 33 37 47', '02 03 NT'], ['1: 01 02 03 04 05', '06 07 NT']), ['hlavička']);
    const f = await formular();
    expect(text(f)).toContain('Pořadí 1 je na fotce dvakrát');
    expect(f.nativeElement.querySelectorAll('.sloupec')).toHaveLength(2);
  });

  it('souvislá řada nic nehlásí', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(RozpracovanyTiket).ulozCteni(fotka(['1: 23 30 33 37 47', '02 03 NT'], ['2: 01 02 03 04 05', '06 07 NT']), ['hlavička']);
    const f = await formular();
    expect(text(f)).not.toContain('na fotce chybí');
    expect(text(f)).not.toContain('dvakrát');
  });
});

describe('Sken kódu a kamera', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.classList.remove('skenuje');
  });

  function sken() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const f = TestBed.createComponent(Sken);
    return { f, spust: () => (f.componentInstance as unknown as { spust(): Promise<void> }).spust() };
  }

  it('Zpět během žádosti o oprávnění kameru po návratu nespustí', async () => {
    let povol!: (v: { camera: 'granted' }) => void;
    vi.spyOn(kamera, 'requestPermissions').mockReturnValue(new Promise((r) => { povol = r; }) as never);
    const posluchac = vi.spyOn(kamera, 'addListener');
    const start = vi.spyOn(kamera, 'startScan');
    const { f, spust } = sken();
    const beh = spust();
    f.destroy();
    povol({ camera: 'granted' });
    await beh;
    expect(posluchac).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
    expect(document.body.classList.contains('skenuje')).toBe(false);
  });

  it('když kamera po registraci posluchače nenaběhne, posluchač odebere', async () => {
    vi.spyOn(kamera, 'requestPermissions').mockResolvedValue({ camera: 'granted' } as never);
    const remove = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(kamera, 'addListener').mockResolvedValue({ remove } as never);
    vi.spyOn(kamera, 'startScan').mockRejectedValue(new Error('kamera'));
    const { f, spust } = sken();
    await spust();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(document.body.classList.contains('skenuje')).toBe(false);
    await f.whenStable();
    expect(f.nativeElement.querySelector('[role=alert]')).not.toBeNull();
  });

  it('selhání zastavení kamery nezabrání úklidu posluchačů ani stránky', async () => {
    vi.spyOn(kamera, 'requestPermissions').mockResolvedValue({ camera: 'granted' } as never);
    vi.spyOn(kamera, 'addListener').mockResolvedValue({ remove: vi.fn() } as never);
    vi.spyOn(kamera, 'startScan').mockResolvedValue(undefined);
    vi.spyOn(kamera, 'stopScan').mockRejectedValue(new Error('stop'));
    const odeber = vi.spyOn(kamera, 'removeAllListeners').mockResolvedValue(undefined);
    const { f, spust } = sken();
    await spust();
    expect(document.body.classList.contains('skenuje')).toBe(true);
    await expect((f.componentInstance as unknown as { zastav(): Promise<void> }).zastav()).rejects.toThrow('stop');
    expect(odeber).toHaveBeenCalled();
    expect(document.body.classList.contains('skenuje')).toBe(false);
  });
});
