/**
 * Rozhraní úložiště.
 *
 * Aplikace pracuje jen s tímhle rozhraním, takže se dá vyměnit implementace, aniž by se
 * sáhlo na obrazovky. Ostrá implementace musí být podle zadání šifrovaná (SQLCipher, klíč
 * v Android Keystore) — viz UlozisteVPameti níž, kde je stav popsaný.
 */

import {
  sloucTahy,
  type CenikHry,
  type SazbyEurosance,
  type SazbyExtra6,
  type Tah,
  type Tiket,
} from '@kontrola-tiketu/jadro';

/**
 * Všechno, co přináší jeden balík s výsledky, k zápisu najednou. Seznam sazeb nebo ceníku
 * (`undefined` = nechat dosavadní) se ukládá celý — co v něm není, zmizí.
 */
export interface ZapisVysledku {
  readonly tahy: readonly Tah[];
  readonly sazbyExtra6?: readonly SazbyExtra6[];
  readonly sazbyEurosance?: readonly SazbyEurosance[];
  readonly ceny?: readonly CenikHry[];
  /** Nastavení, která k výsledkům patří — díry v tazích. */
  readonly nastaveni?: readonly (readonly [string, unknown])[];
  /** Hash staženého balíku; uloží se jen spolu s jeho daty. */
  readonly hash?: { readonly soubor: string; readonly hash: string };
  /** Hashe balíků, které už neodpovídají uloženým datům (ruční import do jejich roku). */
  readonly smazatHashe?: readonly string[];
}

export interface Uloziste {
  /**
   * Otevře úložiště. Volá se jednou před vším ostatním.
   *
   * Když selže, aplikace se nesmí tvářit, že funguje — nešifrované náhradní úložiště by
   * bylo horší než hlášená chyba.
   */
  pripoj?(): Promise<void>;

  nactiTikety(): Promise<Tiket[]>;
  ulozTiket(tiket: Tiket): Promise<void>;
  smazTiket(id: string): Promise<void>;

  nactiTahy(): Promise<Tah[]>;
  /**
   * Doplní tahy. Tah se stejnou hrou a datem přepíše, ostatní nechá být — stačí tedy
   * předat jen to nové, ne celý seznam.
   */
  ulozTahy(tahy: readonly Tah[]): Promise<void>;

  nactiSazby(): Promise<SazbyExtra6[]>;
  ulozSazby(sazby: readonly SazbyExtra6[]): Promise<void>;

  /** Sazby Eurošance. Vedou se zvlášť — mohou mít stejné datum platnosti jako Extra 6. */
  nactiSazbyEurosance(): Promise<SazbyEurosance[]>;
  ulozSazbyEurosance(sazby: readonly SazbyEurosance[]): Promise<void>;

  /**
   * Ceník sázek všech her. Ukládá se vždy celý: backend ho posílá v každém balíku úplný,
   * takže opravený nebo smazaný záznam nesmí přežít.
   */
  nactiCeny(): Promise<CenikHry[]>;
  ulozCeny(ceny: readonly CenikHry[]): Promise<void>;

  /**
   * Zapíše tahy, sazby, ceník, díry a hash jednoho balíku v jedné transakci (review 1.2.1,
   * bod 8): buď všechno, nebo nic. Pád uprostřed tak nenechá tahy bez děr ani hash bez dat.
   */
  ulozVysledky(zapis: ZapisVysledku): Promise<void>;

  /** Hashe balíků stažených z backendu (`soubor` → `hash`) — co se znovu stahovat nemusí. */
  nactiHashe(): Promise<Map<string, string>>;
  ulozHash(soubor: string, hash: string): Promise<void>;

  /**
   * Nastavení aplikace pod klíčem, jako JSON. `null`, když uložené není.
   *
   * Patří do šifrovaného úložiště — filtr seznamu obsahuje názvy tiketů.
   */
  nactiNastaveni(klic: string): Promise<unknown>;
  ulozNastaveni(klic: string, hodnota: unknown): Promise<void>;
}

/**
 * Úložiště v paměti.
 *
 * Slouží pro vývoj v prohlížeči a pro testy. **Nic nepřežije zavření aplikace** a záměrně
 * to nic nikam nezapisuje: dokud není hotové šifrované úložiště, je lepší o data přijít
 * než je nechat nešifrovaná na disku.
 */
export class UlozisteVPameti implements Uloziste {
  private tikety = new Map<string, Tiket>();
  private tahy: Tah[] = [];
  private sazby: SazbyExtra6[] = [];
  private sazbyEurosance: SazbyEurosance[] = [];
  private ceny: CenikHry[] = [];
  private hashe = new Map<string, string>();
  private nastaveni = new Map<string, string>();

  async nactiTikety(): Promise<Tiket[]> {
    return [...this.tikety.values()].sort((a, b) => b.vlozeno.localeCompare(a.vlozeno));
  }

  async ulozTiket(tiket: Tiket): Promise<void> {
    // Klíčem je lokální id ze sériového čísla, takže druhý sken téhož tiketu ho jen přepíše.
    this.tikety.set(tiket.id, tiket);
  }

  async smazTiket(id: string): Promise<void> {
    this.tikety.delete(id);
  }

  async nactiTahy(): Promise<Tah[]> {
    return [...this.tahy];
  }

  async ulozTahy(tahy: readonly Tah[]): Promise<void> {
    this.tahy = sloucTahy(this.tahy, tahy);
  }

  async nactiSazby(): Promise<SazbyExtra6[]> {
    return [...this.sazby];
  }

  async ulozSazby(sazby: readonly SazbyExtra6[]): Promise<void> {
    this.sazby = [...sazby];
  }

  async nactiSazbyEurosance(): Promise<SazbyEurosance[]> {
    return [...this.sazbyEurosance];
  }

  async ulozSazbyEurosance(sazby: readonly SazbyEurosance[]): Promise<void> {
    this.sazbyEurosance = [...sazby];
  }

  async nactiCeny(): Promise<CenikHry[]> {
    return [...this.ceny];
  }

  async ulozCeny(ceny: readonly CenikHry[]): Promise<void> {
    this.ceny = [...ceny];
  }

  async ulozVysledky(zapis: ZapisVysledku): Promise<void> {
    this.tahy = sloucTahy(this.tahy, zapis.tahy);
    if (zapis.sazbyExtra6 !== undefined) this.sazby = [...zapis.sazbyExtra6];
    if (zapis.sazbyEurosance !== undefined) this.sazbyEurosance = [...zapis.sazbyEurosance];
    if (zapis.ceny !== undefined) this.ceny = [...zapis.ceny];
    for (const [klic, hodnota] of zapis.nastaveni ?? []) this.nastaveni.set(klic, JSON.stringify(hodnota));
    for (const soubor of zapis.smazatHashe ?? []) this.hashe.delete(soubor);
    if (zapis.hash !== undefined) this.hashe.set(zapis.hash.soubor, zapis.hash.hash);
  }

  async nactiHashe(): Promise<Map<string, string>> {
    return new Map(this.hashe);
  }

  async ulozHash(soubor: string, hash: string): Promise<void> {
    this.hashe.set(soubor, hash);
  }

  async nactiNastaveni(klic: string): Promise<unknown> {
    const data = this.nastaveni.get(klic);
    return data === undefined ? null : JSON.parse(data);
  }

  async ulozNastaveni(klic: string, hodnota: unknown): Promise<void> {
    // Přes JSON, aby se volající nemohl spolehnout na sdílený objekt — SQLite ho taky nemá.
    this.nastaveni.set(klic, JSON.stringify(hodnota));
  }
}
