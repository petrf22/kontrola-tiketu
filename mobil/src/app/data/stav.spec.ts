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
    expect(await uloziste.nactiNastaveni('mezeryLosovani')).toEqual([]);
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

  it('po přechodu z 1.4.2 stáhne nezměněné balíky znovu, aby znal mimořádná losování', async () => {
    await uloziste.ulozTahy([EJ_2026_09_01, EJ_2026_09_08]);
    await uloziste.ulozHash('2026.json', hash);
    await uloziste.ulozHash('2025.json', 'sha256:stary');
    await uloziste.ulozNastaveni('chybejiciTahy', [dira]);
    const stav = await novyStav();
    // Než se stáhne nový seznam, platí dosavadní díry.
    expect(stav.chybejici()).toEqual([dira]);
    await stav.stahniVysledky();
    expect(stazeniBaliku).toBe(1);
    expect([...(await uloziste.nactiHashe()).keys()]).toEqual(['2026.json']);
    await (await novyStav()).stahniVysledky();
    expect(stazeniBaliku).toBe(1);
  });

  it('poškozený záznam děr se nebere jako „žádné díry“ a stažení ho obnoví', async () => {
    await uloziste.ulozHash('2026.json', hash);
    await uloziste.ulozNastaveni('mezeryLosovani', 'nesmysl');
    const stav = await novyStav();
    await stav.stahniVysledky();
    expect(stazeniBaliku).toBe(1);
    expect(await uloziste.nactiNastaveni('mezeryLosovani')).toEqual([dira]);
  });

  it('balík se zapíše celý, nebo vůbec — po chybě zápisu zůstane stav i úložiště jako dřív (review 1.2.1, bod 8)', async () => {
    await uloziste.ulozNastaveni('mezeryLosovani', []);
    const stav = await novyStav();
    vi.spyOn(uloziste, 'ulozVysledky').mockRejectedValueOnce(new Error('disk'));
    expect((await stav.stahniVysledky()).uspech).toBe(false);
    expect(stav.tahy()).toEqual([]);
    expect(stav.chybejici()).toEqual([]);
    expect(await uloziste.nactiTahy()).toEqual([]);
    expect(await uloziste.nactiHashe()).toEqual(new Map());

    // Po restartu se balík stáhne znovu a tentokrát uloží.
    const poRestartu = await novyStav();
    expect((await poRestartu.stahniVysledky()).uspech).toBe(true);
    expect(stazeniBaliku).toBe(2);
    expect(poRestartu.chybejici()).toEqual([dira]);
  });

  it('ruční import do staženého roku zahodí jeho hash a aktualizace serverová data vrátí (review 1.2.1, bod 11)', async () => {
    const stav = await novyStav();
    await stav.stahniVysledky();
    expect(stazeniBaliku).toBe(1);

    // Starší ruční soubor: tah 8. 9. s prázdnou tabulkou výher a tah z roku bez balíku.
    const starsi = { ...EJ_2026_09_08, poradi: [] };
    const stary2019 = { ...EJ_2026_09_01, datum: '2019-09-03', den: 'ut' as const, sazkovyTyden: { rok: 2019, tyden: 36 } };
    expect((await stav.importuj(JSON.stringify({
      verzeFormatu: VERZE_FORMATU, vygenerovano: '2026-09-09T06:00:00.000Z', zdroj: 'https://www.allwyn.cz/system/vyherka',
      obdobi: null, sazbyExtra6: [], tahy: [starsi, stary2019],
    }))).uspech).toBe(true);
    expect(stav.tahy().find(t => t.datum === '2026-09-08')).toEqual(starsi);
    expect(await uloziste.nactiHashe()).toEqual(new Map());

    // Aktualizace se stejným manifestem ročník stáhne znovu, ruční historie zůstane.
    await stav.stahniVysledky();
    expect(stazeniBaliku).toBe(2);
    const poRestartu = await novyStav();
    expect(poRestartu.tahy().find(t => t.datum === '2026-09-08')).toEqual(EJ_2026_09_08);
    expect(poRestartu.tahy().some(t => t.datum === '2019-09-03')).toBe(true);
    expect(poRestartu.chybejici()).toEqual([dira]);
  });
});

describe('Stav a sazby', () => {
  // Obě sazby Extra 6 opsané z test/fixtures/vysledky-2026-35-az-37.json (zdroj zkrácený).
  const stara = {
    platnostOd: '2014-10-10', sazkaKc: 40, zdroj: 'fixtura',
    nasobky: { sestecisli: 50000, peticisli: 5000, ctyrcisli: 500, trojcisli: 50, dvojcisli: 5, 'koncove-cislo': 3, 'sousedni-cislo': null },
  };
  const nova = {
    platnostOd: '2024-03-29', sazkaKc: 40, zdroj: 'fixtura',
    nasobky: { sestecisli: 25000, peticisli: 2500, ctyrcisli: 250, trojcisli: 25, dvojcisli: 2.5, 'koncove-cislo': 1.5, 'sousedni-cislo': 1.5 },
  };
  const BALIK = {
    verzeFormatu: VERZE_FORMATU, vygenerovano: '2026-09-09T06:00:00.000Z', zdroj: 'https://www.allwyn.cz/system/vyherka',
    obdobi: null, sazbyExtra6: [stara, nova], tahy: [EJ_2026_09_08],
  };

  it('ruční soubor sazby doplní, nic neubere, a po restartu platí totéž co v paměti', async () => {
    const uloziste = new UlozisteVPameti();
    TestBed.configureTestingModule({ providers: [{ provide: ULOZISTE, useValue: uloziste }] });
    const stav = TestBed.inject(Stav);
    await stav.nacti();
    await stav.importuj(JSON.stringify(BALIK));
    expect(stav.sazby()).toEqual([stara, nova]);
    // Starší soubor zná jen první sazbu — pozdější nesmí zmizet.
    await stav.importuj(JSON.stringify({ ...BALIK, sazbyExtra6: [stara] }));
    expect(stav.sazby()).toEqual([stara, nova]);
    expect(await uloziste.nactiSazby()).toEqual([stara, nova]);
  });
});

describe('Stav a chyba čtení databáze (review 1.2.1, bod 14)', () => {
  let uloziste: UlozisteVPameti;
  beforeEach(() => {
    uloziste = new UlozisteVPameti();
    TestBed.configureTestingModule({ providers: [{ provide: ULOZISTE, useValue: uloziste }] });
  });

  it('chyba dotazu po otevření se ukáže česky, zápisy zablokuje a po odstranění příčiny jde načíst znovu', async () => {
    await uloziste.ulozTiket({ ...tiket, archivovany: false });
    const stav = TestBed.inject(Stav);
    vi.spyOn(uloziste, 'nactiTikety').mockRejectedValueOnce(new Error('disk I/O error'));
    await stav.nacti();
    expect(stav.nacteno()).toBe(true);
    expect(stav.chybaUloziste()).toMatch(/^Uložené tikety a výsledky se nepodařilo načíst\. Data v šifrované databázi zůstala beze změny\./);
    expect(stav.lzeNacistZnovu()).toBe(true);
    await expect(stav.ulozTiket({ ...tiket, id: 'jiny' })).rejects.toThrow(/nepodařilo načíst/);
    expect((await stav.importuj(soubor)).uspech).toBe(false);
    // Uložený tiket je pořád v databázi.
    expect((await uloziste.nactiTikety()).map(t => t.id)).toEqual(['test']);

    vi.spyOn(stav, 'stahniVysledky').mockResolvedValue({ uspech: true, zprava: '' });
    await stav.nactiZnovu();
    expect(stav.chybaUloziste()).toBeNull();
    expect(stav.tikety().map(t => t.id)).toEqual(['test']);
    expect(stav.stahniVysledky).toHaveBeenCalled();
  });

  it('vadný JSON v nastavení se nebere jako prázdné nastavení', async () => {
    vi.spyOn(uloziste, 'nactiNastaveni').mockRejectedValueOnce(new SyntaxError('Unexpected token'));
    const stav = TestBed.inject(Stav);
    await stav.nacti();
    expect(stav.chybaUloziste()).toMatch(/nepodařilo načíst/);
    expect(stav.lzeNacistZnovu()).toBe(true);
  });
});
