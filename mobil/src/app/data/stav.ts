/**
 * Stav aplikace nad úložištěm.
 *
 * Drží tikety, tahy a sazby, umí je uložit a vyhodnotit. Obrazovky se tak nemusí starat
 * o pořadí operací ani o slučování importů a stažení.
 */

import { Injectable, computed, inject, signal } from '@angular/core';
import {
  duplicity,
  prekryvy,
  sloucTahy,
  vyhodnotTiket,
  type CenikHry,
  type ChybejiciTah,
  type Prekryv,
  type SazbyEurosance,
  type SazbyExtra6,
  type Tah,
  type Tiket,
  type VysledekTiketu,
} from '@kontrola-tiketu/jadro';
import { chybaProUzivatele } from './chybaProUzivatele.js';
import { platneChybejici, prectiChybejici, sloucChybejiciZeServeru, sloucChybejiciZImportu } from './chybejiciTahy.js';
import { maTrvaleUloziste, SIT, ULOZISTE } from './tokeny.js';
import type { ZapisVysledku } from './uloziste.js';
import { nactiVysledky, shrnutiImportu, type VysledekImportu } from './import.js';
import { stahniVysledky, type KontrolaServeru } from './stahovani.js';
import { shrnutiStazeni, zpracujStazene } from './vysledkyZeServeru.js';
import { klicNazvu, nactenaSkupiny, platnyPocetClenu, seskupPodleNazvu, upravNazev, type Skupiny } from './nazvyTiketu.js';
import { nactenyFiltrSeznamu, VYCHOZI_FILTR_SEZNAMU, type FiltrSeznamu } from './zobrazeniTiketu.js';
import { Oznameni } from './oznameni.js';
import { stavVysledku, type StavVysledkuHry } from './stavVysledku.js';
import { nejblizsiVyhry, type NejblizsiSlosovani } from './nejblizsiSlosovani.js';

const KLIC_FILTRU_SEZNAMU = 'filtrSeznamu';
const KLIC_SKUPIN = 'skupiny';
/** Díry v tazích od backendu. V nastavení, ne v tabulce — je jich pár a schéma se nemění. */
const KLIC_CHYBEJICICH = 'mezeryLosovani';
/**
 * Záznam aplikace do 1.4.2. Mimořádná losování v něm nejsou, ačkoliv balík, ze kterého je,
 * je mít mohl — proto se bere jen do prvního stažení, které projde všechny balíky znovu.
 */
const KLIC_CHYBEJICICH_STARY = 'chybejiciTahy';

/** Co se z jednoho balíku zapíše a pak převezme do paměti. Sazby `undefined` = nechat. */
interface NovyStavVysledku {
  readonly tahy: readonly Tah[];
  readonly diry: readonly ChybejiciTah[];
  readonly sazbyExtra6?: readonly SazbyExtra6[];
  readonly sazbyEurosance?: readonly SazbyEurosance[];
  readonly ceny?: readonly CenikHry[];
}

function zapisZeStavu(novy: NovyStavVysledku): ZapisVysledku {
  return {
    tahy: novy.tahy,
    nastaveni: [[KLIC_CHYBEJICICH, novy.diry]],
    ...(novy.sazbyExtra6 === undefined ? {} : { sazbyExtra6: novy.sazbyExtra6 }),
    ...(novy.sazbyEurosance === undefined ? {} : { sazbyEurosance: novy.sazbyEurosance }),
    ...(novy.ceny === undefined ? {} : { ceny: novy.ceny }),
  };
}

/** Sloučí záznamy podle klíče; nový se stejným klíčem přepíše starý. Řadí podle klíče. */
function sloucPodleKlice<T>(stare: readonly T[], nove: readonly T[], klic: (x: T) => string): T[] {
  const mapa = new Map(stare.map((x) => [klic(x), x] as const));
  for (const x of nove) mapa.set(klic(x), x);
  return [...mapa.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, x]) => x);
}

/**
 * Sazby a ceník z ručně importovaného souboru: starší soubor nemusí znát pozdější záznamy,
 * takže je doplní, nic neubere. Soubor bez nich nemění nic.
 */
function doplnPodlePlatnosti(
  stav: { sazby(): readonly SazbyExtra6[]; sazbyEurosance(): readonly SazbyEurosance[]; ceny(): readonly CenikHry[] },
  soubor: { readonly sazbyExtra6: readonly SazbyExtra6[]; readonly sazbyEurosance: readonly SazbyEurosance[]; readonly ceny: readonly CenikHry[] },
): Pick<NovyStavVysledku, 'sazbyExtra6' | 'sazbyEurosance' | 'ceny'> {
  return {
    ...(soubor.sazbyExtra6.length > 0 ? { sazbyExtra6: sloucPodleKlice(stav.sazby(), soubor.sazbyExtra6, (s) => s.platnostOd) } : {}),
    ...(soubor.sazbyEurosance.length > 0 ? { sazbyEurosance: sloucPodleKlice(stav.sazbyEurosance(), soubor.sazbyEurosance, (s) => s.platnostOd) } : {}),
    ...(soubor.ceny.length > 0 ? { ceny: sloucPodleKlice(stav.ceny(), soubor.ceny, (c) => `${c.hra}|${c.platnostOd}`) } : {}),
  };
}

/**
 * Tiket by se uložil vedle jiného se stejnými sloupci na totéž slosování. Výhry i vsazené
 * částky by se pak počítaly dvakrát — typicky druhý sken téhož papíru, když jeden z nich
 * nepřečetl čárový kód a tikety tak dostaly různá id.
 */
export class DuplicitniTiket extends Error {
  constructor(readonly duplicity: readonly Prekryv[]) {
    super('Tiket se stejnými sloupci na stejná slosování už je uložený.');
    this.name = 'DuplicitniTiket';
  }
}

export interface Zprava {
  readonly uspech: boolean;
  readonly zprava: string;
}

@Injectable({ providedIn: 'root' })
export class Stav {
  private readonly uloziste = inject(ULOZISTE);
  private readonly sit = inject(SIT);
  readonly oznameni = inject(Oznameni);

  readonly tikety = signal<readonly Tiket[]>([]);
  readonly skupinyNazvu = computed(() => seskupPodleNazvu(this.tikety(), t => t.nazev));
  /** Výchozí počet členů skupin (skupinové sázení) podle `klicNazvu`. */
  readonly skupiny = signal<Skupiny>({});
  readonly tahy = signal<readonly Tah[]>([]);
  readonly sazby = signal<readonly SazbyExtra6[]>([]);
  readonly sazbyEurosance = signal<readonly SazbyEurosance[]>([]);
  readonly ceny = signal<readonly CenikHry[]>([]);
  /** Díry v tazích, jak je naposledy hlásil backend (`chybejiciTahy.ts`). */
  private readonly ulozeneChybejici = signal<readonly ChybejiciTah[]>([]);
  /**
   * Odpovídají uložené díry staženým balíkům? Ne, když záznam chybí (aplikace do 1.2.1 díry
   * neukládala, do 1.4.2 mimořádná losování, ale hash balíku ano) nebo je poškozený. Pak se při stažení vezmou všechny
   * balíky znovu, jinak by nezměněný balík s dírou zůstal přeskočený.
   */
  private chybejiciZname = false;
  /**
   * Losování, která proběhla, ale výsledky k nim chybí, ačkoliv pozdější tahy aplikace má.
   * Tikety je počítají jako nevyhodnocená slosování, patička je hlásí.
   */
  readonly chybejici = computed(() => platneChybejici(this.ulozeneChybejici(), this.tahy()));
  readonly nacteno = signal(false);

  /** Filtr seznamu tiketů, jak ho uživatel naposledy nastavil. */
  readonly filtrSeznamu = signal<FiltrSeznamu>(VYCHOZI_FILTR_SEZNAMU);

  /** Proč se úložiště nepodařilo otevřít. `null`, když je všechno v pořádku. */
  readonly chybaUloziste = signal<string | null>(null);
  /** Databáze se otevřela, ale nešla přečíst — má smysl zkusit načtení znovu. */
  readonly lzeNacistZnovu = signal(false);

  /** Uloží se data doopravdy, nebo jen do paměti do zavření aplikace? */
  readonly trvaleUloziste = maTrvaleUloziste();

  /**
   * Okamžik, ke kterému se počítá, která losování už mají mít výsledky. Obnoví se po každém
   * stažení, i když se nic nezměnilo.
   */
  readonly ted = signal(new Date());

  /**
   * Do kdy má aplikace výsledky u každé hry a která losování chybí. Jediný zdroj pro patičku
   * i správu výsledků, aby o úplnosti výsledků neříkaly každá něco jiného.
   */
  readonly vysledkyHer = computed<readonly StavVysledkuHry[]>(() =>
    stavVysledku(this.tahy(), this.ted(), this.chybejici()),
  );

  /** Výhry ohlášené na nejbližší slosování každé hry, z listiny posledního staženého tahu. */
  readonly nejblizsiVyhry = computed<readonly NejblizsiSlosovani[]>(() =>
    nejblizsiVyhry(this.tahy(), this.ted(), this.chybejici()),
  );

  /** Do kdy má aplikace výsledky. Uživatel tak ví, jestli má smysl něco doimportovat. */
  readonly vysledkyDo = computed(() => this.tahy().at(-1)?.datum ?? null);

  /**
   * Vyhodnocení všech tiketů podle id. Seznam, detail i přehled ho sdílejí, takže se tiket
   * kontrolovaný přes stovky slosování nepřepočítává pro každou obrazovku znovu.
   */
  readonly vysledky = computed<ReadonlyMap<string, VysledekTiketu>>(
    () => new Map(this.tikety().map((tiket) => [tiket.id, this.vyhodnot(tiket)])),
  );

  /**
   * Duplicitní tikety — stejné sloupce na stejná slosování, započítaly by se dvakrát. Nové se
   * uložit nedají, ukazují se ty z dřívějška.
   */
  readonly prekryvy = computed<ReadonlyMap<string, readonly Prekryv[]>>(() =>
    prekryvy(this.tikety(), this.tahy(), this.chybejici()),
  );

  /** Právě se stahují výsledky ze serveru. */
  readonly stahuje = signal(false);

  /** Co server hlásil o poslední kontrole losování. `null`, dokud se stažení nepovedlo. */
  readonly kontrolaServeru = signal<KontrolaServeru | null>(null);

  /** Kdy se naposledy povedlo stažení do telefonu. Odliší chybu sítě od výsledků, které ještě nejsou. */
  readonly stazenoV = signal<string | null>(null);

  /** Jak dopadl poslední pokus o stažení — pro obrazovku výsledků. */
  readonly posledniStazeni = signal<Zprava | null>(null);

  private fronta: Promise<unknown> = Promise.resolve();

  async nacti(): Promise<void> {
    try {
      await this.uloziste.pripoj?.();
    } catch (chyba) {
      this.chybaUloziste.set(
        `Nepodařilo se otevřít šifrovanou databázi. ${chybaProUzivatele(chyba, 'Zkus aplikaci zavřít a otevřít znovu.')}`,
      );
      this.nacteno.set(true);
      return;
    }

    try {
      await this.prectiUlozene();
    } catch (chyba) {
      // Databáze je otevřená, ale data z ní nejdou přečíst. Nic se nepřepisuje: zápisy jsou
      // zablokované, aby prázdný stav v paměti nepřepsal uložená data (review 1.2.1, bod 14).
      this.chybaUloziste.set(
        `Uložené tikety a výsledky se nepodařilo načíst. Data v šifrované databázi zůstala beze změny. ${chybaProUzivatele(chyba, 'Zkus načíst znovu.')}`,
      );
      this.lzeNacistZnovu.set(true);
    }
    this.nacteno.set(true);
  }

  /**
   * Zkusí načíst znovu po chybě čtení — třeba když se uvolnila paměť nebo úložiště. Po
   * úspěchu rovnou stáhne výsledky, jak by to udělal start aplikace.
   */
  async nactiZnovu(): Promise<void> {
    this.chybaUloziste.set(null);
    this.lzeNacistZnovu.set(false);
    this.nacteno.set(false);
    await this.nacti();
    if (this.chybaUloziste() === null) await this.stahniVysledky();
  }

  private async prectiUlozene(): Promise<void> {
    const [tikety, tahy, sazby, sazbyEurosance, ceny, filtr, skupiny, chybejici, chybejiciStare] = await Promise.all([
      this.uloziste.nactiTikety(),
      this.uloziste.nactiTahy(),
      this.uloziste.nactiSazby(),
      this.uloziste.nactiSazbyEurosance(),
      this.uloziste.nactiCeny(),
      this.uloziste.nactiNastaveni(KLIC_FILTRU_SEZNAMU),
      this.uloziste.nactiNastaveni(KLIC_SKUPIN),
      this.uloziste.nactiNastaveni(KLIC_CHYBEJICICH),
      this.uloziste.nactiNastaveni(KLIC_CHYBEJICICH_STARY),
    ]);
    this.skupiny.set(nactenaSkupiny(skupiny));
    this.filtrSeznamu.set(nactenyFiltrSeznamu(filtr));
    this.tikety.set(tikety);
    this.tahy.set(tahy);
    this.sazby.set(sazby);
    this.sazbyEurosance.set(sazbyEurosance);
    this.ceny.set(ceny);
    // Chybějící nebo poškozený záznam není totéž co „žádné díry“ — příští stažení ho obnoví.
    const prectene = chybejici === null ? null : prectiChybejici(chybejici);
    this.ulozeneChybejici.set(prectene ?? prectiChybejici(chybejiciStare) ?? []);
    this.chybejiciZname = prectene !== null;
    await this.oznameni.nacti(this.vysledky());
  }

  /** Bez otevřené a přečtené databáze se nesmí zapisovat — viz `chybaUloziste`. */
  private overZapis(): void {
    const chyba = this.chybaUloziste();
    if (chyba !== null) throw new Error(chyba);
  }

  async ulozFiltrSeznamu(zmena: Partial<FiltrSeznamu>): Promise<void> {
    this.filtrSeznamu.update(f => ({ ...f, ...zmena }));
    if (this.chybaUloziste() !== null) return;
    await this.uloziste.ulozNastaveni(KLIC_FILTRU_SEZNAMU, this.filtrSeznamu());
  }

  /**
   * Zapamatuje výchozí počet členů skupiny, aby se příště při zadání tiketu stejného názvu
   * předvyplnil. Jeden člen (nebo nesmysl) skupinu smaže; bez názvu se nic neukládá.
   */
  async ulozSkupinu(nazev: string | null | undefined, clenu: number | null | undefined): Promise<void> {
    const klic = klicNazvu(nazev);
    if (klic === '') return;
    this.overZapis();
    const dalsi = { ...this.skupiny() };
    if (platnyPocetClenu(clenu)) dalsi[klic] = clenu;
    else delete dalsi[klic];
    this.skupiny.set(dalsi);
    await this.uloziste.ulozNastaveni(KLIC_SKUPIN, dalsi);
  }

  /**
   * Uloží tiket. Když by vznikla duplicita, nic neuloží a vyhodí {@link DuplicitniTiket};
   * tikety v `nahradit` se po uložení smažou — tak se úplnější sken prosadí místo staršího.
   * Duplicitu, kterou tiket měl už před úpravou, uložení netrestá: přejmenovat nebo
   * archivovat se musí dát i tiket z doby před touto kontrolou.
   */
  ulozTiket(
    tiket: Tiket,
    { nahradit = [], zdeditClenu = false }: { readonly nahradit?: readonly string[]; readonly zdeditClenu?: boolean } = {},
  ): Promise<void> {
    return this.vyhradne(async () => {
      this.overZapis();
      const pred = this.vysledky();
      const tikety = this.tikety();
      const puvodni = tikety.find(t => t.id === tiket.id);
      const drivejsi = new Set(puvodni === undefined ? [] : duplicity(puvodni, tikety, this.tahy(), this.chybejici()).map(d => d.tiketId));
      const nove = duplicity(tiket, tikety, this.tahy(), this.chybejici()).filter(d => !nahradit.includes(d.tiketId) && !drivejsi.has(d.tiketId));
      if (nove.length > 0) throw new DuplicitniTiket(nove);

      const nahrazeny = tikety.find(t => t.id !== tiket.id && nahradit.includes(t.id));
      // Nový sken bez názvu zachová původní; explicitní null nebo prázdný text jej odstraní.
      // Vynechaný počet členů znamená „sázím sám“, ne „nech původní“ — uživatel ho ve formuláři
      // vždy rozhodl. Zdědí se jen na výslovnou žádost (`zdeditClenu`): tiket, který počet nemohl
      // zadat, např. dočasný kontrolovaný bez uložení a pak uložený přes stejné sériové číslo.
      const zdedit = tiket.nazev === undefined;
      const clenu = tiket.clenu ?? (zdeditClenu ? (puvodni?.clenu ?? nahrazeny?.clenu) : undefined);
      const { clenu: _zahodit, ...bezClenu } = tiket;
      const ulozeny: Tiket = {
        ...bezClenu,
        nazev: upravNazev(zdedit ? (puvodni?.nazev ?? nahrazeny?.nazev) : tiket.nazev),
        ...(platnyPocetClenu(clenu) ? { clenu } : {}),
        archivovany: tiket.archivovany ?? puvodni?.archivovany ?? false,
      };
      await this.uloziste.ulozTiket(ulozeny);
      const smazane = new Set<string>();
      try {
        for (const id of nahradit) if (id !== tiket.id) { await this.uloziste.smazTiket(id); smazane.add(id); }
      } finally {
        // Tiket už je uložený. Upozornění musí jeho úpravu znát i po chybě, jinak by ji
        // příští stažení ohlásilo jako nové výsledky.
        let chybaNacteni: unknown = null;
        try {
          this.tikety.set(await this.uloziste.nactiTikety());
        } catch (chyba) {
          chybaNacteni = chyba;
          this.tikety.set([...tikety.filter(t => t.id !== tiket.id && !smazane.has(t.id)), ulozeny]);
        }
        await this.oznameni.aktualizuj(pred, this.vysledky(), [tiket.id, ...nahradit]);
        if (chybaNacteni !== null) throw chybaNacteni;
      }
    });
  }

  smazTiket(id: string): Promise<void> {
    return this.vyhradne(async () => {
      this.overZapis();
      const pred = this.vysledky();
      await this.uloziste.smazTiket(id);
      this.tikety.set(await this.uloziste.nactiTikety());
      await this.oznameni.aktualizuj(pred, this.vysledky(), [id]);
    });
  }

  /**
   * Naimportuje soubor s výsledky. Vrací větu pro uživatele — ať už se povedlo, nebo ne.
   */
  async importuj(text: string): Promise<{ uspech: boolean; zprava: string }> {
    const vysledek: VysledekImportu = nactiVysledky(text);
    if (vysledek.stav === 'chyba') {
      return { uspech: false, zprava: vysledek.duvod };
    }
    if (this.chybaUloziste() !== null) {
      return { uspech: false, zprava: 'Bez načtené databáze se výsledky nemají kam uložit.' };
    }

    try {
      await this.vyhradne(async () => {
        const pred = this.vysledky();
        // Ruční soubor doplňuje: sazby a ceník sloučí podle data platnosti, díry jen přidá
        // a zavře ty, ke kterým dodal tah. Přepsal-li data roku staženého ze serveru, hash
        // toho roku se zahodí, takže příští aktualizace ročník stáhne znovu a serverová data
        // vrátí; historie mimo serverové pokrytí zůstane (review 1.2.1, bod 11).
        const roky = new Set([...vysledek.tahy, ...vysledek.chybejiciTahy].map((t) => `${t.datum.slice(0, 4)}.json`));
        const hashe = await this.uloziste.nactiHashe();
        const novy: NovyStavVysledku = {
          tahy: vysledek.tahy,
          diry: sloucChybejiciZImportu(this.ulozeneChybejici(), vysledek),
          ...doplnPodlePlatnosti(this, vysledek),
        };
        await this.uloziste.ulozVysledky({
          ...zapisZeStavu(novy),
          // Zápis děr by je prohlásil za úplné; dokud nejsou, musí se stáhnout všechny balíky.
          smazatHashe: [...hashe.keys()].filter((soubor) => !this.chybejiciZname || roky.has(soubor)),
        });
        this.prevezmi(novy);
        await this.oznameni.aktualizuj(pred, this.vysledky());
      });
    } catch (chyba) {
      return { uspech: false, zprava: `Výsledky se nepodařilo uložit, zůstaly dosavadní. ${chybaProUzivatele(chyba, 'Zkus to znovu.')}` };
    }

    return { uspech: true, zprava: shrnutiImportu(vysledek) };
  }

  /**
   * Stáhne ze serveru všechny balíky výsledků, které se od minula změnily.
   *
   * Spouští se po otevření aplikace a tlačítkem na obrazovce výsledků. Selhání je běžný
   * stav — telefon bývá offline — a nesmí rozbít nic, co už aplikace má.
   */
  async stahniVysledky(): Promise<Zprava> {
    if (this.chybaUloziste() !== null) {
      return this.zapis({ uspech: false, zprava: 'Bez databáze se výsledky nemají kam uložit.' });
    }
    if (this.stahuje()) return { uspech: false, zprava: 'Stahování už běží.' };

    this.stahuje.set(true);
    try {
      const hashe = this.chybejiciZname ? await this.uloziste.nactiHashe() : new Map<string, string>();
      const stazeno = await stahniVysledky(this.sit, hashe);
      if (stazeno.stav === 'chyba') return this.zapis({ uspech: false, zprava: stazeno.duvod });

      // Síť proběhla mimo frontu; uložení tiketu tak na stahování nečeká.
      return await this.vyhradne(async () => {
        const zpracovano = zpracujStazene(this.tahy(), stazeno.nove);
        if (zpracovano.stav === 'chyba') return this.zapis({ uspech: false, zprava: zpracovano.duvod });

        const pred = this.vysledky();
        // Bez úplných děr neplatí žádný starý hash. Zahodí se s prvním balíkem, aby přerušené
        // stahování nenechalo zbylé ročníky přeskočené.
        let neplatneHashe = this.chybejiciZname ? [] : [...(await this.uloziste.nactiHashe()).keys()];
        for (const balik of zpracovano.baliky) {
          // Balík ze serveru je autoritativní: díry svého roku nahradí, sazby a ceník taky
          // celé. Tahy, díry, sazby i hash jdou v jedné transakci, stav v paměti až po ní.
          const novy: NovyStavVysledku = {
            tahy: balik.tahy,
            diry: sloucChybejiciZeServeru(this.ulozeneChybejici(), balik),
            ...(balik.sazbyExtra6.length > 0 ? { sazbyExtra6: balik.sazbyExtra6 } : {}),
            ...(balik.sazbyEurosance.length > 0 ? { sazbyEurosance: balik.sazbyEurosance } : {}),
            ...(balik.ceny.length > 0 ? { ceny: balik.ceny } : {}),
          };
          await this.uloziste.ulozVysledky({
            ...zapisZeStavu(novy),
            smazatHashe: neplatneHashe,
            hash: { soubor: balik.soubor, hash: balik.hash },
          });
          neplatneHashe = [];
          this.prevezmi(novy);
        }
        if (!this.chybejiciZname) {
          // Všechny balíky prošly znovu, uložené díry teď odpovídají serveru.
          await this.zapisChybejici(this.ulozeneChybejici(), true);
          this.chybejiciZname = true;
        }

        await this.oznameni.aktualizuj(pred, this.vysledky());
        this.kontrolaServeru.set(stazeno.manifest.kontrola);
        this.stazenoV.set(new Date().toISOString());
        return this.zapis({ uspech: true, zprava: shrnutiStazeni(zpracovano.pribylo, zpracovano.zmeneno) });
      });
    } catch (chyba) {
      return this.zapis({
        uspech: false,
        zprava: `Výsledky se nepodařilo uložit. ${chybaProUzivatele(chyba, 'Zkus to znovu.')}`,
      });
    } finally {
      this.stahuje.set(false);
      this.ted.set(new Date());
    }
  }

  /** Převezme zapsaný balík do stavu v paměti — až když je zápis v úložišti hotový. */
  private prevezmi(novy: NovyStavVysledku): void {
    this.tahy.set(sloucTahy(this.tahy(), novy.tahy));
    this.ulozeneChybejici.set(novy.diry);
    if (novy.sazbyExtra6 !== undefined) this.sazby.set(novy.sazbyExtra6);
    if (novy.sazbyEurosance !== undefined) this.sazbyEurosance.set(novy.sazbyEurosance);
    if (novy.ceny !== undefined) this.ceny.set(novy.ceny);
  }

  /** Uloží díry; beze změny nezapisuje, pokud není `vzdy`. */
  private async zapisChybejici(dalsi: readonly ChybejiciTah[], vzdy = false): Promise<void> {
    if (!vzdy && JSON.stringify(dalsi) === JSON.stringify(this.ulozeneChybejici())) return;
    await this.uloziste.ulozNastaveni(KLIC_CHYBEJICICH, dalsi);
    this.ulozeneChybejici.set(dalsi);
  }

  /**
   * Změny tiketů a výsledků jedna po druhé. Jinak by uložení tiketu uprostřed stahování
   * srovnalo upozornění proti tahům, které stahování ještě neohlásilo, a výhru umlčelo.
   */
  private vyhradne<T>(akce: () => Promise<T>): Promise<T> {
    const beh = this.fronta.then(akce);
    this.fronta = beh.catch(() => {});
    return beh;
  }

  private zapis(zprava: Zprava): Zprava {
    this.posledniStazeni.set(zprava);
    return zprava;
  }

  vyhodnot(tiket: Tiket): VysledekTiketu {
    return vyhodnotTiket(tiket, this.tahy(), this.sazby(), this.sazbyEurosance(), this.ceny(), this.chybejici());
  }
}
