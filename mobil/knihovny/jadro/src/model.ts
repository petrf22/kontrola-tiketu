/**
 * Datový model losování a tiketů.
 *
 * Zdrojem struktury je výherní listina Allwyn (viz backend/docs/data-source.md), zdrojem pravidel
 * herní plán. Model záměrně neobsahuje žádné výherní částky — ty vždy pocházejí z konkrétního
 * tahu. Výjimkou jsou Extra 6 a Eurošance, jejichž sazby listina nepublikuje; ty se načítají
 * zvlášť jako data, ne jako konstanty v kódu.
 */

/**
 * Nejnovější verze formátu JSON, který publikuje backend a konzumuje aplikace.
 *
 * 2 (13. 9. 2026): Euromiliony a `sazbyEurosance`.
 * 3 (28. 11. 2026): balík s `chybejiciTahy`. Backend ji dává jen balíku, ve kterém díra je —
 *   aplikace, která díry nezná, ho tak odmítne místo tichého „nevyhrál“. Balík bez děr
 *   zůstává ve verzi 2.
 */
export const VERZE_FORMATU = 3;

/** Nejstarší verze formátu, kterou aplikace ještě přijme. */
export const NEJSTARSI_VERZE_FORMATU = 2;

export type Hra = 'eurojackpot' | 'sportka' | 'euromiliony';

export type Den = 'po' | 'ut' | 'st' | 'ct' | 'pa' | 'so' | 'ne';

/** Datum ve tvaru `RRRR-MM-DD`. Primární klíč tahu — číslo tahu listina neuvádí. */
export type Datum = string;

// ---------------------------------------------------------------------------
// Výherní pořadí
// ---------------------------------------------------------------------------

/** Eurojackpot má dvanáct pořadí, I (5+2) až XII (2+1). */
export type PoradiEurojackpot =
  | 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI'
  | 'VII' | 'VIII' | 'IX' | 'X' | 'XI' | 'XII';

/** Euromiliony mají deset pořadí, I (7+1) až X (2+1). */
export type PoradiEuromiliony =
  | 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI' | 'VII' | 'VIII' | 'IX' | 'X';

/** Sportka má pět pořadí na tah a společný Bonus. */
export type PoradiSportka = 'bonus' | 'I' | 'II' | 'III' | 'IV' | 'V';

/**
 * Šance, Extra 6 i Eurošance se vyhodnocují shodou koncových číslic sázenky. `sousedni-cislo`
 * je 7. pořadí Šance a Extra 6 — sázka na čísla o jednu vyšší a nižší než koncové. Eurošance
 * má jen pět číslic a sousední číslo nezná, takže `sestecisli` ani `sousedni-cislo` nedosáhne.
 */
export type PoradiKoncoveCislice =
  | 'sestecisli' | 'peticisli' | 'ctyrcisli' | 'trojcisli'
  | 'dvojcisli' | 'koncove-cislo' | 'sousedni-cislo';

/**
 * Jeden řádek tabulky výher tak, jak ho publikuje listina konkrétního tahu.
 *
 * Pozor: `vyseVyhryKc` bývá nenulová i tam, kde je `pocetVyher` nula. Vyhodnocení se proto
 * řídí výhradně shodou čísel; `pocetVyher` je informativní údaj, ne podmínka výhry.
 */
export interface Poradi<K extends string = string> {
  readonly klic: K;
  /** Popis z listiny, např. `5+2`, `5+dodatkové`, `koncové číslo +/- 1`. */
  readonly popis: string;
  readonly pocetVyher: number;
  readonly vyseVyhryKc: number;
}

/** Řádek tabulky Šance navíc nese vylosovaný podřetězec, kterým se pořadí získává. */
export interface PoradiSance extends Poradi<PoradiKoncoveCislice> {
  /** Např. `36412` u pětičíslí. U `sousedni-cislo` listina vzor neuvádí. */
  readonly vzor: string | null;
}

// ---------------------------------------------------------------------------
// Tahy
// ---------------------------------------------------------------------------

export interface TahZaklad {
  readonly hra: Hra;
  readonly datum: Datum;
  readonly den: Den;
  readonly sazkovyTyden: { readonly rok: number; readonly tyden: number };
  readonly vsazenoKc: number;
  /** U historických tahů listina občas uvádí nulu nebo údaj chybí. */
  readonly naVyhryKc: number | null;
}

export interface TahEurojackpot extends TahZaklad {
  readonly hra: 'eurojackpot';
  /** Pět čísel z 1–50, v pořadí vylosování. */
  readonly cisla: readonly number[];
  /** Dvě euročísla z 1–12, v pořadí vylosování. */
  readonly eurocisla: readonly number[];
  /** Šest číslic Extra 6 jako řetězec — vedoucí nuly jsou významné. */
  readonly extra6: string;
  readonly poradi: readonly Poradi<PoradiEurojackpot>[];
  readonly jackpotKc: number | null;
}

export interface TahEuromiliony extends TahZaklad {
  readonly hra: 'euromiliony';
  /** Sedm čísel z 1–35, v pořadí vylosování. */
  readonly cisla: readonly number[];
  /** Jedno číslo z 1–5 z druhého osudí. */
  readonly druheOsudi: number;
  /** Pět číslic Eurošance jako řetězec — vedoucí nuly jsou významné. */
  readonly eurosance: string;
  readonly poradi: readonly Poradi<PoradiEuromiliony>[];
  readonly prevodHlavniCastKc: number | null;
  readonly jackpotKc: number | null;
}

/** Jeden z dvojice tahů Sportky. Čísla sloupce hrají v obou tazích, viz herní plán, bod 1. */
export interface SportkaTah {
  readonly poradiTahu: 1 | 2;
  /** Šest čísel z 1–49, v pořadí vylosování. */
  readonly cisla: readonly number[];
  readonly dodatkove: number;
  readonly poradi: readonly Poradi<PoradiSportka>[];
  readonly prevod1PoradiKc: number | null;
  readonly jackpot1PoradiKc: number | null;
  readonly prevod2PoradiKc: number | null;
  readonly jackpot2PoradiKc: number | null;
}

export interface LosovaniSance {
  readonly datum: Datum;
  /** Šest číslic jako řetězec — vedoucí nuly jsou významné. */
  readonly cislice: string;
  readonly vsazenoKc: number;
  readonly poradi: readonly PoradiSance[];
}

export interface TahSportka extends TahZaklad {
  readonly hra: 'sportka';
  readonly tahy: readonly [SportkaTah, SportkaTah];
  readonly sance: LosovaniSance | null;
  readonly prevodBonusKc: number | null;
  readonly superJackpotKc: number | null;
}

export type Tah = TahEurojackpot | TahSportka | TahEuromiliony;

/**
 * Losování, které podle rozvrhu proběhlo, ale v datech chybí, ačkoliv pozdější tah téže hry
 * už je — díra po listině, kterou backend nezpracoval. Hlásí je backend v `chybejiciTahy`.
 *
 * Bez nich by se díra tvářila jako den bez losování: papírový tiket by se vyhodnotil proti
 * pozdějšímu tahu a mohl by skončit konečným „nevyhrál“.
 */
export interface ChybejiciTah {
  readonly hra: Hra;
  readonly datum: Datum;
  /**
   * Losování podle rozvrhu, které se potvrzeně nekonalo (`zrusenaLosovani` v balíku). Není to
   * díra — tiket na něj neplatí —, ale říká, že data tam jsou úplná: mezeru v tazích kolem něj
   * kalendář nebere jako chybějící data.
   */
  readonly zruseno?: true;
  /**
   * Losování mimo pravidelné dny hry, na které se sází zvlášť (`mimoradnaLosovani` v balíku) —
   * Štědrý den, Silvestr. Není to díra: položka je tu i předem a zůstává i vedle svého tahu.
   * Platí jen pro tiket, jehož první slosování je právě tento den; ostatní ho přeskočí.
   */
  readonly mimoradne?: true;
}

// ---------------------------------------------------------------------------
// Tikety
// ---------------------------------------------------------------------------

export interface SloupecEurojackpot {
  readonly hra: 'eurojackpot';
  readonly cisla: readonly number[];
  readonly eurocisla: readonly number[];
}

export interface SloupecSportka {
  readonly hra: 'sportka';
  readonly cisla: readonly number[];
}

/**
 * Druhé osudí je seznam, i když se tipuje jediné číslo — validace i formulář s ním pak
 * zacházejí stejně jako s euročísly. Systémové sázky (víc čísel z druhého osudí) model nezná.
 */
export interface SloupecEuromiliony {
  readonly hra: 'euromiliony';
  readonly cisla: readonly number[];
  readonly druheOsudi: readonly number[];
}

export type Sloupec = SloupecEurojackpot | SloupecSportka | SloupecEuromiliony;

/**
 * Na která slosování tiket platí.
 *
 * Sportka se losuje třikrát týdně a tiket může platit jen na vybrané dny (herní plán, bod 4),
 * proto samotný počet slosování nestačí. `dny === null` znamená všechna slosování hry.
 */
export interface RozsahSlosovani {
  readonly prvni: Datum;
  readonly pocet: number;
  readonly dny: readonly Den[] | null;
}

/**
 * Na která slosování se tiket kontroluje, když to není přesně podle papíru.
 *
 * Kdo sází pořád stejná čísla, nemusí fotit každý tiket — jeden tiket se dá kontrolovat
 * zpětně i dopředu. Dny slosování se berou z {@link RozsahSlosovani.dny} tiketu.
 */
export interface RozsahKontroly {
  readonly od: Datum;
  /** Poslední den kontroly včetně. `null` = každé další slosování, bez konce. */
  readonly do: Datum | null;
  /**
   * Kolik stojí jedno slosování, když to uživatel zadal ručně. Přepíše ceník pro všechna
   * slosování v rozsahu.
   *
   * `null` = podle ceníku: každé slosování za cenu platnou v jeho den. Allwyn ceny mění
   * (Sportka 2014 a 2024), takže jedna pevná částka by starší slosování zkreslila.
   */
  readonly cenaZaSlosovaniKc: number | null;
}

/**
 * Tiket tak, jak ho drží uživatel.
 *
 * Číslo klubové karty se v modelu nevyskytuje záměrně — čte se z čárového kódu, ale nikdy se
 * nepředává dál, takže není co zapomenout zahodit.
 */
export interface Tiket {
  /** Vlastní název pro seskupení napříč hrami. Starší tikety jej nemají; null název odstraní. */
  readonly nazev?: string | null;
  /**
   * Skupinové sázení: kolik lidí se o vklad i výhru dělí (celé číslo ≥ 2). Chybí = sázím sám.
   * Hodnota je kopie z výchozí hodnoty skupiny v době uložení — pozdější změna skupiny
   * stará čísla nemění.
   */
  readonly clenu?: number;
  /** Lokální identifikátor odvozený ze sériového čísla tiketu. Slouží k deduplikaci. */
  readonly id: string;
  readonly hra: Hra;
  readonly sloupce: readonly Sloupec[];
  readonly slosovani: RozsahSlosovani;
  /**
   * Šest číslic Extra 6 (Eurojackpot) nebo Šance (Sportka), pět číslic Eurošance (Euromiliony);
   * `null`, pokud nebyla vsazena.
   */
  readonly kodDoplnkoveHry: string | null;
  /**
   * Kolik tiket stál. `null`, když se nepodařilo přečíst a uživatel ho nedoplnil — vsazená
   * částka se pak spočítá z ceníku, když ho aplikace má.
   *
   * Neslouží k vyhodnocení výhry — ta se počítá výhradně z tabulek tahů. Je to údaj pro
   * uživatele, aby viděl, jak si stojí.
   */
  readonly cenaKc: number | null;
  readonly vlozeno: string;
  /** Archiv ovlivňuje jen seznam; vyhodnocení a bilance pokračují. */
  readonly archivovany?: boolean;
  /**
   * Rozsah kontroly odlišný od papíru. Když chybí, tiket se kontroluje podle `slosovani`;
   * když je vyplněný, tiket je virtuální. Údaje z papíru (`slosovani`, `cenaKc`) zůstávají
   * beze změny.
   *
   * Pole je nepovinné, aby tikety uložené dřív zůstaly platné bez migrace.
   */
  readonly kontrola?: RozsahKontroly;
}

// ---------------------------------------------------------------------------
// Sazby Extra 6
// ---------------------------------------------------------------------------

/**
 * Výhry v Extra 6 jsou stanovené násobkem sázky (herní plán, bod 25), ne totalizátorem,
 * a výherní listina je nepublikuje. Ukládají se proto jako data s obdobím platnosti —
 * v kódu nesmí být natvrdo.
 */
export interface SazbyExtra6 {
  readonly platnostOd: Datum;
  readonly sazkaKc: number;
  /**
   * `null` znamená, že pořadí v tomto období herní plán nezná — shoda v něm nevyhrává.
   * Tak je to se sousedním číslem před 29. 3. 2024.
   */
  readonly nasobky: Readonly<Record<PoradiKoncoveCislice, number | null>>;
  /** Zdroj, ze kterého byly sazby opsány — kvůli dohledatelnosti. */
  readonly zdroj: string;
}

// ---------------------------------------------------------------------------
// Sazby Eurošance
// ---------------------------------------------------------------------------

/** Pořadí, která Eurošance zná (herní plán, Euromiliony bod 10). */
export type PoradiEurosance = Exclude<PoradiKoncoveCislice, 'sestecisli' | 'sousedni-cislo'>;

/**
 * Výhry v Eurošanci jsou pevné (herní plán, Euromiliony bod 16) a listina je nepublikuje.
 * Na rozdíl od Extra 6 se vedou přímo v korunách: násobky v plánu jsou zaokrouhlené
 * (1,66667násobek) a vedly by na necelé koruny, kdežto částky v závorkách jsou přesné.
 */
export interface SazbyEurosance {
  readonly platnostOd: Datum;
  readonly sazkaKc: number;
  readonly vyhryKc: Readonly<Record<PoradiEurosance, number>>;
  /** Zdroj, ze kterého byly sazby opsány — kvůli dohledatelnosti. */
  readonly zdroj: string;
}

// ---------------------------------------------------------------------------
// Ceník sázek
// ---------------------------------------------------------------------------

/**
 * Cena sloupce a doplňkové hry od jednoho data slosování do dalšího záznamu téže hry.
 *
 * Ceny stanovuje herní plán a výherní listina je neuvádí. Backend je proto vede ručně
 * a posílá je v balíku jako `ceny`. Před nejstarším záznamem hry cena známá není.
 */
export interface CenikHry {
  readonly hra: Hra;
  /** První den slosování za tuto cenu. */
  readonly platnostOd: Datum;
  readonly sloupecKc: number;
  /** Šance, Extra 6 nebo Eurošance. `null` = doplňková hra tehdy neexistovala. */
  readonly doplnkovaHraKc: number | null;
  /** Herní plán, ze kterého byla cena opsána. */
  readonly zdroj: string;
}
