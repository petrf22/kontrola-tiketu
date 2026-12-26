/**
 * Čtení balíku s výsledky — staženého z backendu, nebo naimportovaného jako soubor (formát je týž).
 *
 * Každá cesta, kudy se do aplikace dostanou výsledky, jde přes tuhle kontrolu. O to
 * důležitější je poznat, že je něco špatně, a říct to. Tiše přečtený
 * cizí nebo starý soubor by znamenal špatně vyhodnocený tiket — a uživatel by se to dozvěděl
 * až u přepážky.
 */

import {
  denVTydnu,
  jePlatneDatum,
  NEJSTARSI_VERZE_FORMATU,
  ROZSAHY,
  VERZE_FORMATU,
  type CenikHry,
  type ChybejiciTah,
  type Hra,
  type SazbyEurosance,
  type SazbyExtra6,
  type Tah,
} from '@kontrola-tiketu/jadro';
import { prectiMezery } from './chybejiciTahy.js';
import { formatujDatum } from './format.js';

export interface UspesnyImport {
  readonly stav: 'ok';
  readonly tahy: readonly Tah[];
  readonly sazbyExtra6: readonly SazbyExtra6[];
  readonly sazbyEurosance: readonly SazbyEurosance[];
  /** Ceník sázek. Starší balík ho nemá, pak je prázdný. */
  readonly ceny: readonly CenikHry[];
  /** Díry v tazích zrušená (`zruseno`) a mimořádná (`mimoradne`) losování, jak je hlásí backend. Balík bez nich žádné nemá. */
  readonly chybejiciTahy: readonly ChybejiciTah[];
  readonly vygenerovano: string | null;
  readonly obdobi: { readonly od: string; readonly do: string } | null;
}

export interface NeuspesnyImport {
  readonly stav: 'chyba';
  /** Věta, kterou lze ukázat uživateli tak, jak je. */
  readonly duvod: string;
}

export type VysledekImportu = UspesnyImport | NeuspesnyImport;

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

const ZNAME_HRY: readonly Hra[] = ['eurojackpot', 'sportka', 'euromiliony'];

/**
 * Hra, kterou aplikace nezná, v balíku není chyba — přibude-li na backendu další, starší
 * aplikace ji přeskočí a zbytek balíku přečte. Tiket takové hry v ní stejně být nemůže.
 */
function jeZnamaHra(tah: unknown): boolean {
  return jeObjekt(tah) && ZNAME_HRY.includes(tah['hra'] as Hra);
}

function chyba(duvod: string): NeuspesnyImport {
  return { stav: 'chyba', duvod };
}

function jeObjekt(hodnota: unknown): hodnota is Record<string, unknown> {
  return typeof hodnota === 'object' && hodnota !== null && !Array.isArray(hodnota);
}

/**
 * Záznam ceníku, se kterým jde počítat. Špatná cena by zkreslila bilanci, proto vadný
 * ceník shodí celý soubor stejně jako vadný tah.
 */
function zkontrolujCenu(cena: unknown, poradi: number): string | null {
  const kde = `Cena č. ${poradi + 1}`;
  if (!jeObjekt(cena)) return `${kde} není objekt.`;
  if (typeof cena['hra'] !== 'string') return `${kde} nemá hru.`;
  if (typeof cena['platnostOd'] !== 'string' || !DATUM.test(cena['platnostOd'])) {
    return `${kde} nemá platné datum „platnostOd“.`;
  }
  const kladna = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x > 0;
  if (!kladna(cena['sloupecKc'])) return `${kde} nemá kladnou cenu sloupce.`;
  if (cena['doplnkovaHraKc'] !== null && !kladna(cena['doplnkovaHraKc'])) {
    return `${kde} má neplatnou cenu doplňkové hry.`;
  }
  return null;
}

/** Celé nezáporné číslo, nebo `null`, když hodnota není konečné číslo. */
const jeCislo = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/**
 * Vylosovaná čísla: pole celých čísel v rozsahu hry, bez opakování a v počtu podle herního
 * plánu. Vrací popis problému, nebo `null`.
 */
function zkontrolujCisla(hodnota: unknown, rozsah: { readonly pocet: number; readonly min: number; readonly max: number }): string | null {
  if (!Array.isArray(hodnota)) return 'chybí';
  if (hodnota.length !== rozsah.pocet) return `má ${hodnota.length} čísel místo ${rozsah.pocet}`;
  for (const c of hodnota) {
    if (!Number.isInteger(c) || (c as number) < rozsah.min || (c as number) > rozsah.max) {
      return `obsahuje ${JSON.stringify(c)} mimo rozsah ${rozsah.min}–${rozsah.max}`;
    }
  }
  if (new Set(hodnota).size !== hodnota.length) return 'obsahuje některé číslo dvakrát';
  return null;
}

/**
 * Tabulka výher. Prázdná je legitimní — u některých starších tahů Allwyn výsledky nezveřejnil
 * a jádro pak řekne „pořadí jsi trefil, ale částku neznám“. Chybějící pole nebo vadný řádek
 * znamená cizí nebo poškozený soubor.
 */
function zkontrolujTabulku(hodnota: unknown, sVzorem = false): string | null {
  if (!Array.isArray(hodnota)) return 'chybí: tah nemá tabulku výher, bez ní se nedá spočítat výhra';
  const klice = new Set<string>();
  for (const [i, radek] of hodnota.entries()) {
    const kde = `řádek ${i + 1}`;
    if (!jeObjekt(radek)) return `${kde} není objekt`;
    if (typeof radek['klic'] !== 'string' || radek['klic'] === '') return `${kde} nemá klíč pořadí`;
    if (klice.has(radek['klic'])) return `pořadí ${radek['klic']} je v tabulce dvakrát`;
    klice.add(radek['klic']);
    if (typeof radek['popis'] !== 'string') return `${kde} nemá popis`;
    if (!jeCislo(radek['vyseVyhryKc']) || radek['vyseVyhryKc'] < 0) return `${kde} nemá platnou výši výhry`;
    if (!jeCislo(radek['pocetVyher']) || radek['pocetVyher'] < 0) return `${kde} nemá platný počet výher`;
    if (sVzorem && radek['vzor'] !== null && typeof radek['vzor'] !== 'string') return `${kde} má neplatný vzor`;
  }
  return null;
}

const CISLICE = (delka: number) => new RegExp(`^\\d{${delka}}$`);

/** Jeden z dvojice tahů Sportky. */
function zkontrolujTahSportky(tah: unknown, poradiTahu: 1 | 2): string | null {
  if (!jeObjekt(tah)) return 'není objekt';
  if (tah['poradiTahu'] !== poradiTahu) return 'má špatné pořadí tahu';
  const cisla = zkontrolujCisla(tah['cisla'], ROZSAHY.sportka.cisla);
  if (cisla !== null) return `pole „cisla“ ${cisla}`;
  const dodatkove = tah['dodatkove'];
  if (!Number.isInteger(dodatkove) || (dodatkove as number) < 1 || (dodatkove as number) > 49) {
    return 'nemá platné dodatkové číslo';
  }
  if ((tah['cisla'] as number[]).includes(dodatkove as number)) return 'má dodatkové číslo mezi taženými';
  const tabulka = zkontrolujTabulku(tah['poradi']);
  return tabulka === null ? null : `tabulka výher „poradi“ ${tabulka}`;
}

/**
 * Úplná kontrola tahu před zápisem (review 1.2.1, bod 8): skutečné datum a den, počty a
 * rozsahy čísel, duplicity, tabulky výher. Tah, který projde, jádro umí vyhodnotit — vadný by
 * se jinak uložil a spadl až při vyhodnocení konkrétního tiketu.
 */
function zkontrolujTah(tah: unknown, poradi: number): string | null {
  const kde = `Tah č. ${poradi + 1}`;
  if (!jeObjekt(tah)) return `${kde} není objekt.`;
  if (typeof tah['hra'] !== 'string') {
    return `${kde} nemá uvedenou hru.`;
  }
  // Neznámou hru nemá smysl kontrolovat — přeskočí se, viz jeZnamaHra.
  if (!jeZnamaHra(tah)) return null;
  const datum = tah['datum'];
  if (typeof datum !== 'string' || !DATUM.test(datum) || !jePlatneDatum(datum)) {
    return `${kde} nemá platné datum ve tvaru RRRR-MM-DD.`;
  }
  const tahKde = `${kde} (${tah['hra']} ${datum})`;
  const pole = (nazev: string, problem: string | null) => (problem === null ? null : `${tahKde}: pole „${nazev}“ ${problem}.`);
  if (tah['den'] !== denVTydnu(datum)) return `${tahKde}: den „${String(tah['den'])}“ nesedí s datem.`;
  if (!jeCislo(tah['vsazenoKc'])) return `${tahKde}: chybí vsazená částka.`;

  if (tah['hra'] === 'eurojackpot') {
    return pole('cisla', zkontrolujCisla(tah['cisla'], ROZSAHY.eurojackpot.cisla))
      ?? pole('eurocisla', zkontrolujCisla(tah['eurocisla'], ROZSAHY.eurojackpot.eurocisla))
      ?? pole('extra6', typeof tah['extra6'] === 'string' && CISLICE(6).test(tah['extra6']) ? null : 'nemá šest číslic')
      ?? pole('poradi', zkontrolujTabulku(tah['poradi']));
  }
  if (tah['hra'] === 'euromiliony') {
    return pole('cisla', zkontrolujCisla(tah['cisla'], ROZSAHY.euromiliony.cisla))
      ?? pole('druheOsudi', zkontrolujCisla([tah['druheOsudi']], ROZSAHY.euromiliony.druheOsudi))
      ?? pole('eurosance', typeof tah['eurosance'] === 'string' && CISLICE(5).test(tah['eurosance']) ? null : 'nemá vylosovanou Eurošanci (pět číslic)')
      ?? pole('poradi', zkontrolujTabulku(tah['poradi']));
  }
  const tahy = tah['tahy'];
  if (!Array.isArray(tahy) || tahy.length !== 2) return `${tahKde}: pole „tahy“ nemá dva tahy Sportky.`;
  for (const [i, t] of tahy.entries()) {
    const problem = zkontrolujTahSportky(t, (i + 1) as 1 | 2);
    if (problem !== null) return `${tahKde}: ${i + 1}. tah ${problem}.`;
  }
  const sance = tah['sance'];
  if (sance !== null) {
    if (!jeObjekt(sance)) return `${tahKde}: pole „sance“ není objekt.`;
    if (typeof sance['cislice'] !== 'string' || !CISLICE(6).test(sance['cislice'])) {
      return `${tahKde}: Šance nemá šest číslic.`;
    }
    const tabulka = zkontrolujTabulku(sance['poradi'], true);
    if (tabulka !== null) return `${tahKde}: tabulka výher Šance ${tabulka}.`;
  }
  return null;
}

const PORADI_EXTRA6 = ['sestecisli', 'peticisli', 'ctyrcisli', 'trojcisli', 'dvojcisli', 'koncove-cislo', 'sousedni-cislo'] as const;
const PORADI_EUROSANCE = ['peticisli', 'ctyrcisli', 'trojcisli', 'dvojcisli', 'koncove-cislo'] as const;

/**
 * Sazby doplňkové hry. Z nich jde částka výhry, takže vadná sazba shodí celý soubor stejně
 * jako vadný tah. Chybějící klíč je prázdný seznam.
 */
function zkontrolujSazby(hodnota: unknown, nazev: 'sazbyExtra6' | 'sazbyEurosance'): string | null {
  if (hodnota === undefined) return null;
  if (!Array.isArray(hodnota)) return `Pole „${nazev}“ není seznam.`;
  for (const [i, sazba] of hodnota.entries()) {
    const kde = `Sazba č. ${i + 1} v „${nazev}“`;
    if (!jeObjekt(sazba)) return `${kde} není objekt.`;
    if (typeof sazba['platnostOd'] !== 'string' || !jePlatneDatum(sazba['platnostOd'])) return `${kde} nemá platné datum „platnostOd“.`;
    if (!jeCislo(sazba['sazkaKc']) || sazba['sazkaKc'] <= 0) return `${kde} nemá kladnou sázku.`;
    const castky = nazev === 'sazbyExtra6' ? sazba['nasobky'] : sazba['vyhryKc'];
    if (!jeObjekt(castky)) return `${kde} nemá tabulku ${nazev === 'sazbyExtra6' ? 'násobků' : 'výher'}.`;
    for (const poradi of nazev === 'sazbyExtra6' ? PORADI_EXTRA6 : PORADI_EUROSANCE) {
      const x = castky[poradi];
      // Násobek `null` znamená, že pořadí tehdy nevyhrávalo (sousední číslo před 29. 3. 2024).
      if (!(nazev === 'sazbyExtra6' && x === null) && (!jeCislo(x) || x <= 0)) return `${kde} nemá platnou hodnotu pro „${poradi}“.`;
    }
  }
  return null;
}

export function nactiVysledky(text: string): VysledekImportu {
  let obsah: unknown;
  try {
    obsah = JSON.parse(text);
  } catch {
    return chyba('Soubor není platný JSON. Vybral jsi opravdu balík s výsledky?');
  }

  if (!jeObjekt(obsah)) {
    return chyba('Soubor neobsahuje očekávaná data — čekal se objekt s tahy.');
  }

  const verze = obsah['verzeFormatu'];
  if (verze === undefined) {
    return chyba(
      'Soubor nemá uvedenou verzi formátu. Nejspíš to není balík s výsledky pro tuhle aplikaci.',
    );
  }
  if (typeof verze !== 'number' || !Number.isInteger(verze) || verze < NEJSTARSI_VERZE_FORMATU || verze > VERZE_FORMATU) {
    const smer = typeof verze === 'number' && verze > VERZE_FORMATU ? 'novější' : 'starší';
    return chyba(
      `Soubor je ve formátu verze ${String(verze)}, aplikace umí verze ${NEJSTARSI_VERZE_FORMATU} až ${VERZE_FORMATU}. ` +
        `Je ${smer}, než aplikace očekává — ${smer === 'novější' ? 'aktualizuj aplikaci' : 'stáhni aktuální balík ze serveru'}.`,
    );
  }

  const tahy = obsah['tahy'];
  if (!Array.isArray(tahy)) {
    return chyba('Soubor neobsahuje seznam tahů.');
  }
  if (tahy.length === 0) {
    return chyba('Soubor neobsahuje žádný tah. Zkontroluj období, za které jsi ho vyrobil.');
  }

  const klice = new Set<string>();
  for (const [i, tah] of tahy.entries()) {
    const problem = zkontrolujTah(tah, i);
    if (problem !== null) return chyba(problem);
    if (!jeZnamaHra(tah)) continue;
    const t = tah as { hra: string; datum: string };
    const klic = `${t.hra} ${t.datum}`;
    if (klice.has(klic)) return chyba(`Tah č. ${i + 1} (${klic}) je v souboru podruhé.`);
    klice.add(klic);
  }

  const sazby = obsah['sazbyExtra6'];
  const sazbyEurosance = obsah['sazbyEurosance'];
  const problemSazeb = zkontrolujSazby(sazby, 'sazbyExtra6') ?? zkontrolujSazby(sazbyEurosance, 'sazbyEurosance');
  if (problemSazeb !== null) return chyba(problemSazeb);
  const obdobi = obsah['obdobi'];
  const ceny = Array.isArray(obsah['ceny']) ? (obsah['ceny'] as unknown[]) : [];
  for (const [i, cena] of ceny.entries()) {
    const problem = zkontrolujCenu(cena, i);
    if (problem !== null) return chyba(problem);
  }

  const chybejiciTahy = prectiMezery(obsah['chybejiciTahy'], obsah['zrusenaLosovani'], obsah['mimoradnaLosovani']);
  if (chybejiciTahy === null) {
    return chyba('Soubor má vadný seznam chybějících nebo zrušených losování. Stáhni aktuální balík ze serveru.');
  }

  return {
    stav: 'ok',
    tahy: tahy.filter(jeZnamaHra) as Tah[],
    sazbyExtra6: Array.isArray(sazby) ? (sazby as SazbyExtra6[]) : [],
    sazbyEurosance: Array.isArray(sazbyEurosance) ? (sazbyEurosance as SazbyEurosance[]) : [],
    ceny: ceny.filter(jeZnamaHra) as CenikHry[],
    chybejiciTahy,
    vygenerovano: typeof obsah['vygenerovano'] === 'string' ? obsah['vygenerovano'] : null,
    obdobi:
      jeObjekt(obdobi) && typeof obdobi['od'] === 'string' && typeof obdobi['do'] === 'string'
        ? { od: obdobi['od'], do: obdobi['do'] }
        : null,
  };
}

/** Krátké shrnutí pro uživatele po úspěšném importu. */
export function shrnutiImportu(vysledek: UspesnyImport): string {
  const podleHry = new Map<string, number>();
  for (const tah of vysledek.tahy) {
    podleHry.set(tah.hra, (podleHry.get(tah.hra) ?? 0) + 1);
  }
  const casti = [...podleHry.entries()].map(([hra, pocet]) => `${hra}: ${pocet}`);
  const rozsah =
    vysledek.tahy.length === 0
      ? ''
      : ` (${formatujDatum(vysledek.tahy[0]!.datum)} až ${formatujDatum(vysledek.tahy.at(-1)!.datum)})`;
  return `Načteno ${vysledek.tahy.length} tahů${rozsah} — ${casti.join(', ')}.`;
}
