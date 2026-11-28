import { TestBed } from '@angular/core/testing';
import { VERZE_FORMATU, type Tiket } from '@kontrola-tiketu/jadro';
import { EJ_2026_09_01, EJ_2026_09_04, EJ_2026_09_08 } from '../../../knihovny/jadro/test/fixtures/eurojackpot';
import { Stav } from './stav';
import { SIT, ULOZISTE } from './tokeny';
import { ZAKLADNI_URL, type Sit } from './stahovani';
import { UlozisteVPameti } from './uloziste';

const tiket: Tiket = {
  id: 'test', hra: 'eurojackpot', sloupce: [{ hra: 'eurojackpot', cisla: [47, 14, 27, 34, 1], eurocisla: [4, 1] }],
  slosovani: { prvni: '2026-09-04', pocet: 2, dny: null }, kodDoplnkoveHry: null, cenaKc: null, vlozeno: '2026-09-04T12:00:00Z',
};
const soubor = JSON.stringify({
  verzeFormatu: VERZE_FORMATU, vygenerovano: '2026-09-09T06:00:00.000Z', zdroj: 'https://www.allwyn.cz/system/vyherka',
  obdobi: { od: '2026-37', do: '2026-37' }, sazbyExtra6: [], tahy: [EJ_2026_09_08],
});
const kolo = () => new Promise(resolve => setTimeout(resolve));

describe('Stav a upozornění na nové výsledky', () => {
  let uloziste: UlozisteVPameti;
  let stav: Stav;
  beforeEach(async () => {
    uloziste = new UlozisteVPameti();
    TestBed.configureTestingModule({ providers: [{ provide: ULOZISTE, useValue: uloziste }] });
    stav = TestBed.inject(Stav);
    stav.tahy.set([EJ_2026_09_04]);
    await stav.ulozTiket(tiket);
  });

  it('uložení tiketu uprostřed importu neumlčí výhru z nového tahu', async () => {
    const aktualizuj = stav.oznameni.aktualizuj.bind(stav.oznameni);
    let pust!: () => void;
    const ceka = new Promise<void>(resolve => { pust = resolve; });
    vi.spyOn(stav.oznameni, 'aktualizuj').mockImplementationOnce(async (...a) => { await ceka; return aktualizuj(...a); });
    const import_ = stav.importuj(soubor);
    await kolo();
    const uprava = stav.ulozTiket({ ...tiket, nazev: 'Přejmenovaný' });
    await kolo();
    pust();
    await Promise.all([import_, uprava]);
    expect(stav.oznameni.neprectene()).toMatchObject([{ tiketId: tiket.id, datum: EJ_2026_09_08.datum, vyhra: true }]);
  });

  // Krátký tiket zná jen 4. 9.; rozšíření rozsahu na virtuální dodá výsledek 8. 9. úpravou, ne stažením.
  const kratky: Tiket = { ...tiket, slosovani: { ...tiket.slosovani, pocet: 1 } };
  const virtualni: Tiket = { ...kratky, kontrola: { od: '2026-09-01', do: null, cenaZaSlosovaniKc: null } };

  it('chyba při mazání nahrazeného tiketu nezpůsobí falešné hlášení rozšířeného rozsahu', async () => {
    stav.tahy.set([EJ_2026_09_04, EJ_2026_09_08]);
    await stav.ulozTiket(kratky);
    await stav.ulozTiket({ ...kratky, id: 'jiny', sloupce: [{ hra: 'eurojackpot', cisla: [1, 2, 3, 4, 5], eurocisla: [1, 2] }] });
    expect(stav.oznameni.neprectene()).toEqual([]);
    vi.spyOn(uloziste, 'smazTiket').mockRejectedValueOnce(new Error('disk'));
    await expect(stav.ulozTiket(virtualni, { nahradit: ['jiny'] })).rejects.toThrow('disk');
    expect(stav.tikety().find(t => t.id === tiket.id)?.kontrola).toEqual(virtualni.kontrola);
    await stav.oznameni.aktualizuj(stav.vysledky(), stav.vysledky());
    expect(stav.oznameni.neprectene()).toEqual([]);
  });

  it('ani selhané načtení tiketů po uložení nezpůsobí falešné hlášení', async () => {
    stav.tahy.set([EJ_2026_09_04, EJ_2026_09_08]);
    await stav.ulozTiket(kratky);
    vi.spyOn(uloziste, 'nactiTikety').mockRejectedValueOnce(new Error('disk'));
    await expect(stav.ulozTiket(virtualni)).rejects.toThrow('disk');
    expect(stav.tikety().find(t => t.id === tiket.id)?.kontrola).toEqual(virtualni.kontrola);
    await stav.oznameni.aktualizuj(stav.vysledky(), stav.vysledky());
    expect(stav.oznameni.neprectene()).toEqual([]);
  });
});

describe('Stav a díry v tazích', () => {
  const dira = { hra: 'eurojackpot', datum: '2026-09-04' } as const;
  const balik = (tahy: readonly unknown[], chybejiciTahy?: readonly unknown[]) => JSON.stringify({
    verzeFormatu: VERZE_FORMATU, vygenerovano: '2026-09-09T06:00:00.000Z', zdroj: 'https://www.allwyn.cz/system/vyherka',
    obdobi: { od: '2026-36', do: '2026-37' }, sazbyExtra6: [], tahy, ...(chybejiciTahy ? { chybejiciTahy } : {}),
  });
  const odPrvniho: Tiket = { ...tiket, slosovani: { prvni: '2026-09-01', pocet: 2, dny: null } };
  let uloziste: UlozisteVPameti;
  const novyStav = async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: ULOZISTE, useValue: uloziste }] });
    const s = TestBed.inject(Stav);
    await s.nacti();
    return s;
  };

  beforeEach(() => { uloziste = new UlozisteVPameti(); });

  it('díra z balíku přežije restart a tiket na ni nevyhodnotí jako konečný', async () => {
    const stav = await novyStav();
    await stav.importuj(balik([EJ_2026_09_01, EJ_2026_09_08], [dira]));
    await stav.ulozTiket(odPrvniho);
    expect(stav.vysledky().get(odPrvniho.id)).toMatchObject({ chybejicichSlosovani: 1, soucetJisty: false });

    const poRestartu = await novyStav();
    expect(poRestartu.chybejici()).toEqual([dira]);
    expect(poRestartu.vysledky().get(odPrvniho.id)).toMatchObject({ chybejicichSlosovani: 1, soucetJisty: false });
  });

  it('balík, který díru zaplní, ji zavře i v úložišti', async () => {
    const stav = await novyStav();
    await stav.importuj(balik([EJ_2026_09_01, EJ_2026_09_08], [dira]));
    await stav.importuj(balik([EJ_2026_09_01, EJ_2026_09_04, EJ_2026_09_08]));
    expect(stav.chybejici()).toEqual([]);
    expect(await uloziste.nactiNastaveni('chybejiciTahy')).toEqual([]);
  });
});

describe('Stav a díry ze serveru', () => {
  const dira = { hra: 'eurojackpot', datum: '2026-09-04' } as const;
  const text = JSON.stringify({
    verzeFormatu: 3, vygenerovano: '2026-09-09T06:00:00.000Z', zdroj: 'https://www.allwyn.cz/system/vyherka',
    obdobi: { od: '2026-36', do: '2026-37' }, sazbyExtra6: [], tahy: [EJ_2026_09_01, EJ_2026_09_08], chybejiciTahy: [dira],
  });
  const bajty = new TextEncoder().encode(text);
  let hash: string;
  let stazeniBaliku: number;
  let uloziste: UlozisteVPameti;
  const sit: Sit = async (url) => {
    if (url === `${ZAKLADNI_URL}manifest.json`) {
      const manifest = { verzeManifestu: 1, kontrola: {}, baliky: [{ soubor: '2026.json', hash }] };
      return { stav: 200, telo: new TextEncoder().encode(JSON.stringify(manifest)) };
    }
    if (url === `${ZAKLADNI_URL}2026.json`) { stazeniBaliku += 1; return { stav: 200, telo: bajty }; }
    return { stav: 404, telo: new Uint8Array() };
  };
  const novyStav = async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: ULOZISTE, useValue: uloziste }, { provide: SIT, useValue: sit }] });
    const s = TestBed.inject(Stav);
    await s.nacti();
    return s;
  };

  beforeEach(async () => {
    const otisk = new Uint8Array(await crypto.subtle.digest('SHA-256', bajty));
    hash = `sha256:${[...otisk].map(b => b.toString(16).padStart(2, '0')).join('')}`;
    stazeniBaliku = 0;
    uloziste = new UlozisteVPameti();
  });

  it('po přechodu ze starší aplikace stáhne i nezměněný balík znovu, aby znal jeho díry', async () => {
    // Aplikace do 1.2.1 uložila tahy i hash balíku, ale díry ne.
    await uloziste.ulozTahy([EJ_2026_09_01, EJ_2026_09_08]);
    await uloziste.ulozHash('2026.json', hash);
    const stav = await novyStav();
    expect((await stav.stahniVysledky()).uspech).toBe(true);
    expect(stazeniBaliku).toBe(1);
    expect(stav.chybejici()).toEqual([dira]);

    // Teď už díry zná, nezměněný balík podruhé přeskočí.
    const znovu = await novyStav();
    expect(znovu.chybejici()).toEqual([dira]);
    await znovu.stahniVysledky();
    expect(stazeniBaliku).toBe(1);
  });

  it('poškozený záznam děr se nebere jako „žádné díry“ a stažení ho obnoví', async () => {
    await uloziste.ulozHash('2026.json', hash);
    await uloziste.ulozNastaveni('chybejiciTahy', 'nesmysl');
    const stav = await novyStav();
    await stav.stahniVysledky();
    expect(stazeniBaliku).toBe(1);
    expect(await uloziste.nactiNastaveni('chybejiciTahy')).toEqual([dira]);
  });

  it('díra se uloží dřív než tahy — pád mezi zápisy nenechá pozdější tah bez ní', async () => {
    await uloziste.ulozNastaveni('chybejiciTahy', []);
    const stav = await novyStav();
    vi.spyOn(uloziste, 'ulozTahy').mockRejectedValueOnce(new Error('disk'));
    expect((await stav.stahniVysledky()).uspech).toBe(false);
    expect(await uloziste.nactiNastaveni('chybejiciTahy')).toEqual([dira]);
  });
});
