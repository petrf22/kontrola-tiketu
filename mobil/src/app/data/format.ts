/**
 * České formátování dat a časů.
 *
 * Aplikace uvnitř pracuje s ISO tvarem `RRRR-MM-DD`, protože se dobře řadí a porovnává.
 * Uživateli se ale nikdy nemá ukazovat — čte se špatně a v Česku se tak datum nepíše.
 */

import type { Hra, Problem, RozpisCeny } from '@kontrola-tiketu/jadro';

/**
 * Kalendářní datum bez času (`RRRR-MM-DD`) se formátuje v UTC, protože tak se i čte. Místní
 * zóna by ho v New Yorku posunula na předchozí den (review 1.2.1, bod 17).
 */
const DATUM = new Intl.DateTimeFormat('cs-CZ', {
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Losuje se podle pražského času, ať je telefon kdekoli. */
const PRAHA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Prague',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});

const DATUM_CAS = new Intl.DateTimeFormat('cs-CZ', {
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const DNY: Readonly<Record<string, string>> = {
  po: 'pondělí', ut: 'úterý', st: 'středa', ct: 'čtvrtek',
  pa: 'pátek', so: 'sobota', ne: 'neděle',
};

/** `2026-09-08` → `8. 9. 2026`, v každé časové zóně stejně. Nesrozumitelný vstup vrací beze změny. */
export function formatujDatum(iso: string): string {
  const shoda = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  const datum = shoda === null
    ? new Date(iso)
    : new Date(Date.UTC(Number(shoda[1]), Number(shoda[2]) - 1, Number(shoda[3])));
  return Number.isNaN(datum.getTime()) ? iso : DATUM.format(datum);
}

/** `2026-09-09T17:11:57Z` → `9. 9. 2026 19:11` v místním čase. */
export function formatujDatumCas(iso: string): string {
  const datum = new Date(iso);
  return Number.isNaN(datum.getTime()) ? iso : DATUM_CAS.format(datum);
}

/** Datum a hodina okamžiku v Praze. */
export function vPraze(ted: Date): { readonly datum: string; readonly hodina: number } {
  const casti = Object.fromEntries(PRAHA.formatToParts(ted).map((c) => [c.type, c.value]));
  return { datum: `${casti['year']}-${casti['month']}-${casti['day']}`, hodina: Number(casti['hour']) };
}

/**
 * Dnešní datum v ISO tvaru podle pražského času. Slosování jsou česká, takže „dnes“ je dnes
 * v Praze — ani `toISOString` (UTC, kolem půlnoci včerejšek), ani zóna telefonu na cestách.
 */
export function dnesniDatum(ted = new Date()): string {
  return vPraze(ted).datum;
}

const KORUNY = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });

/** `61160` → `61 160 Kč`, `-400` → `-400 Kč`. U víc slosování jdou částky do tisíců. */
export function formatujKc(castka: number): string {
  return `${KORUNY.format(castka)} Kč`;
}

/** Rozsah kontroly virtuálního tiketu: `od 12. 9. 2023, bez konce`, `od 1. 9. do 8. 9. 2026`. */
export function popisRozsahuKontroly(kontrola: { readonly od: string; readonly do: string | null }): string {
  return kontrola.do === null
    ? `od ${formatujDatum(kontrola.od)}, bez konce`
    : `od ${formatujDatum(kontrola.od)} do ${formatujDatum(kontrola.do)}`;
}

/** `1 slosování`, `3 slosování` — slovo se nemění, ale číslo se hodí formátovat. */
export function pocetSlosovani(pocet: number): string {
  return `${KORUNY.format(pocet)} slosování`;
}

export function nazevDne(zkratka: string): string {
  return DNY[zkratka] ?? zkratka;
}

const VE_DNECH: Readonly<Record<string, string>> = {
  po: 'v pondělí', ut: 'v úterý', st: 've středu', ct: 've čtvrtek',
  pa: 'v pátek', so: 'v sobotu', ne: 'v neděli',
};

/**
 * `['st', 'ne']` → `jen ve středu a v neděli`. Tiket na všechna slosování (`null`) nemá
 * co upřesňovat, vrací prázdný řetězec.
 */
export function popisDnuSlosovani(dny: readonly string[] | null): string {
  if (dny === null || dny.length === 0) return '';
  const nazvy = dny.map((den) => VE_DNECH[den] ?? den);
  const posledni = nazvy.pop()!;
  return `jen ${nazvy.length > 0 ? `${nazvy.join(', ')} a ${posledni}` : posledni}`;
}

/**
 * Názvy pořadí doplňkové hry. Šance je má i v listině (`popis`), Extra 6 ale ne, takže by
 * se uživateli jinak ukázal holý klíč z modelu — „pořadí trojcisli“.
 */
const PORADI_DOPLNKOVE: Readonly<Record<string, string>> = {
  sestecisli: 'šestičíslí',
  peticisli: 'pětičíslí',
  ctyrcisli: 'čtyřčíslí',
  trojcisli: 'trojčíslí',
  dvojcisli: 'dvojčíslí',
  'koncove-cislo': 'koncové číslo',
  'sousedni-cislo': 'sousední číslo',
};

export function nazevPoradiDoplnkoveHry(klic: string): string {
  return PORADI_DOPLNKOVE[klic] ?? klic;
}

const NAZVY_HER: Readonly<Record<Hra, string>> = {
  eurojackpot: 'Eurojackpot',
  sportka: 'Sportka',
  euromiliony: 'Euromiliony',
};

/** Hry v pořadí, v jakém je aplikace nabízí. */
export const HRY: readonly Hra[] = ['eurojackpot', 'sportka', 'euromiliony'];

export function nazevHry(hra: Hra): string {
  return NAZVY_HER[hra];
}

const NAZVY_DOPLNKOVYCH_HER: Readonly<Record<Hra, string>> = {
  eurojackpot: 'Extra 6',
  sportka: 'Šance',
  euromiliony: 'Eurošance',
};

/** Extra 6, Šance, nebo Eurošance. */
export function nazevDoplnkoveHry(hra: Hra): string {
  return NAZVY_DOPLNKOVYCH_HER[hra];
}

/**
 * Z čeho se skládá cena tiketu, např. `6 × 60 Kč + Extra 6 40 Kč = 400 Kč` nebo
 * `(8 × 30 Kč + Šance 30 Kč) × 3 slosování = 810 Kč`.
 */
export function popisRozpisuCeny(hra: Hra, rozpis: RozpisCeny): string {
  const sloupce = `${rozpis.sloupcu} × ${formatujKc(rozpis.sloupecKc)}`;
  const vklad =
    rozpis.doplnkovaHraKc === null
      ? sloupce
      : `${sloupce} + ${nazevDoplnkoveHry(hra)} ${formatujKc(rozpis.doplnkovaHraKc)}`;
  const celkem = formatujKc(rozpis.celkemKc);
  if (rozpis.slosovani === 1) return `${vklad} = ${celkem}`;
  const zavorka = rozpis.doplnkovaHraKc === null ? vklad : `(${vklad})`;
  return `${zavorka} × ${pocetSlosovani(rozpis.slosovani)} = ${celkem}`;
}

/** `1 sloupec`, `3 sloupce`, `5 sloupců` — čeština má tři tvary, ne dva. */
export function pocetSloupcu(pocet: number): string {
  if (pocet === 1) return '1 sloupec';
  if (pocet >= 2 && pocet <= 4) return `${pocet} sloupce`;
  return `${pocet} sloupců`;
}

/** Pole sloupce ve formuláři. Euročísla i druhé osudí sdílejí jedno políčko. */
export type PoleSloupce = 'cisla' | 'druhe';

const CESTA_SLOUPCE = /^sloupce\[(\d+)\]\.(cisla|eurocisla|druheOsudi)(?:\[|$)/;

const NAZVY_POLI: Readonly<Record<string, string>> = {
  cisla: 'čísla',
  eurocisla: 'euročísla',
  druheOsudi: 'druhé osudí',
};

/**
 * `sloupce[1].eurocisla[0]` → `{ index: 1, pole: 'druhe', nazev: 'euročísla' }`. Problém mimo
 * sloupce (kód doplňkové hry, slosování) vrací `null`.
 */
export function mistoVeSloupci(
  cesta: string,
): { index: number; pole: PoleSloupce; nazev: string } | null {
  const shoda = CESTA_SLOUPCE.exec(cesta);
  if (shoda === null) return null;
  const klic = shoda[2]!;
  return { index: Number(shoda[1]), pole: klic === 'cisla' ? 'cisla' : 'druhe', nazev: NAZVY_POLI[klic]! };
}

/**
 * Hláška pro uživatele: `2. sloupec, euročísla: Očekávají se 2 čísla, zadáno 0.` Bez místa
 * by u víc sloupců nebylo poznat, kde chyba je. Pořadí sloupce se píše jako ve formuláři.
 */
export function popisProblemu(problem: Problem): string {
  const misto = mistoVeSloupci(problem.cesta);
  return misto === null ? problem.zprava : `${misto.index + 1}. sloupec, ${misto.nazev}: ${problem.zprava}`;
}
