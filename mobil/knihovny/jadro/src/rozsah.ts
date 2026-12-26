/**
 * Rozsah kontroly a virtuální tikety.
 *
 * Papírový tiket platí na `slosovani.pocet` tahů. Kdo sází pořád stejná čísla, může tentýž
 * tiket kontrolovat zpětně i dopředu — takový tiket je virtuální. Tady je to, co k tomu
 * potřebuje formulář (výchozí konec rozsahu) a kontrola duplicit: dva tikety se stejnými
 * sloupci na totéž slosování by se započítaly dvakrát, proto se takový tiket uložit nedá.
 */

import type { ChybejiciTah, Datum, Den, Hra, RozsahSlosovani, Sloupec, Tah, Tiket } from './model.js';
import { DNY_LOSOVANI } from './validace.js';

/** Den v týdnu podle `Date.getUTCDay()`, tedy od neděle. */
const DNY_TYDNE: readonly Den[] = ['ne', 'po', 'ut', 'st', 'ct', 'pa', 'so'];

const DEN_MS = 24 * 60 * 60 * 1000;

export function jeVirtualni(tiket: Tiket): boolean {
  return tiket.kontrola !== undefined;
}

function naMs(datum: Datum): number {
  return Date.UTC(Number(datum.slice(0, 4)), Number(datum.slice(5, 7)) - 1, Number(datum.slice(8, 10)));
}

function zMs(ms: number): Datum {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Den v týdnu pro datum `RRRR-MM-DD`. Počítá se v UTC, takže nezávisí na časové zóně. */
export function denVTydnu(datum: Datum): Den {
  return DNY_TYDNE[new Date(naMs(datum)).getUTCDay()]!;
}

/** Nejdelší mezera mezi dvěma známými losováními, kterou ještě považujeme za souvislá data. */
const MEZERA_POKRYTI_DNU = 7;

/**
 * Úseky, kde aplikace tahy hry má souvisle: sousední známá losování (tahy i díry) od sebe
 * nejvýš týden. Delší mezera znamená, že data chybějí — třeba mezi ručně naimportovaným
 * starým ročníkem a daty ze serveru —, ne že se nelosovalo.
 */
function pokryteUseky(znama: readonly Datum[]): readonly (readonly [Datum, Datum])[] {
  const useky: [Datum, Datum][] = [];
  for (const datum of znama) {
    const posledni = useky.at(-1);
    if (posledni !== undefined && naMs(datum) - naMs(posledni[1]) <= MEZERA_POKRYTI_DNU * DEN_MS) posledni[1] = datum;
    else useky.push([datum, datum]);
  }
  return useky;
}

/** Bez konce rozsahu se nehledá dál než deset let — pojistka proti nekonečné smyčce. */
const NEJVYS_HLEDAT_MS = 3660 * DEN_MS;

/**
 * Kalendář slosování hry: platí tiket se dny `dny` v daný den?
 *
 * Kde aplikace tahy hry má souvisle, řídí se jimi, takže sedí i losování mimo rozvrh
 * a historické rozvrhy. Mimo tyto úseky — před prvním, za posledním známým tahem i v mezeře
 * bez dat — doplní data z kalendáře podle dnů losování hry (nebo dnů vybraných na tiketu).
 * Losování mimo rozvrh tam odhadne špatně; tiket pak čeká na výsledek, který nepřijde, ale
 * nikdy nedostane výsledek losování, na které neplatí.
 *
 * Chybějící tah (díra od backendu) je losování, které proběhlo — jen k němu nejsou výsledky.
 *
 * Na mimořádné losování (`mimoradne`) se sází zvlášť: platí jen pro tiket, který jím začíná
 * (`prvni`), a to bez ohledu na dny i na to, jestli už tah je. Losování mimo rozvrh, které
 * backend jako mimořádné neuvádí, se řídí tahy v datech jako dosud.
 */
function kalendarSlosovani(
  hra: Hra,
  prvni: Datum,
  dny: readonly Den[] | null,
  tahy: readonly Tah[],
  vsechnyMezery: readonly ChybejiciTah[],
): (datum: Datum) => boolean {
  const mimoradna = new Set(vsechnyMezery.filter((c) => c.hra === hra && c.mimoradne === true).map((c) => c.datum));
  // Mimořádné losování může být až v budoucnu, o pokrytí dat nic neříká.
  const chybejici = vsechnyMezery.filter((c) => c.mimoradne !== true);
  const hry = <T extends { readonly hra: Hra; readonly datum: Datum }>(x: readonly T[]) =>
    x.filter((t) => t.hra === hra).map((t) => t.datum);
  // Zrušené losování data pokrývá, ale losováním není.
  const useky = pokryteUseky([...new Set([...hry(tahy), ...hry(chybejici)])].sort());
  const znamy = (datum: Datum) => useky.some(([a, b]) => datum >= a && datum <= b);

  const znameTahy = new Set([...hry(tahy), ...hry(chybejici.filter((c) => c.zruseno !== true))]);
  const vRozvrhu = dny ?? DNY_LOSOVANI[hra];
  return (datum) => {
    if (mimoradna.has(datum)) return datum === prvni;
    return znamy(datum)
      ? znameTahy.has(datum) && (dny === null || dny.includes(denVTydnu(datum)))
      : vRozvrhu.includes(denVTydnu(datum));
  };
}

/** Data slosování hry od `od` dál (nejvýš do `doData` včetně) podle `kalendarSlosovani`. */
function* slosovaniPodleRozvrhu(
  hra: Hra,
  od: Datum,
  { prvni, dny }: Pick<RozsahSlosovani, 'prvni' | 'dny'>,
  tahy: readonly Tah[],
  chybejici: readonly ChybejiciTah[] = [],
  doData?: Datum,
): Generator<Datum> {
  const losuje = kalendarSlosovani(hra, prvni, dny, tahy, chybejici);
  let ms = naMs(od);
  const mez = doData === undefined ? ms + NEJVYS_HLEDAT_MS : naMs(doData);
  for (; ms <= mez; ms += DEN_MS) {
    const datum = zMs(ms);
    if (losuje(datum)) yield datum;
  }
}

/**
 * Datum posledního slosování, na které tiket z papíru platí — výchozí konec rozsahu kontroly.
 * Uživatel datum vidí a může ho přepsat.
 */
export function datumPoslednihoSlosovani(
  hra: Hra,
  slosovani: RozsahSlosovani,
  tahy: readonly Tah[],
  chybejici: readonly ChybejiciTah[] = [],
): Datum {
  const { prvni, pocet } = slosovani;
  let zbyva = Math.max(1, pocet);
  let posledni = prvni;
  for (const datum of slosovaniPodleRozvrhu(hra, prvni, slosovani, tahy, chybejici)) {
    posledni = datum;
    zbyva -= 1;
    if (zbyva === 0) break;
  }
  return posledni;
}

/**
 * Všechna slosování, na která tiket platí — i ta, která ještě nemají výsledky. `null` u
 * virtuálního tiketu bez konce.
 */
function planovanaSlosovani(tiket: Tiket, tahy: readonly Tah[], chybejici: readonly ChybejiciTah[]): Datum[] | null {
  const { kontrola, slosovani } = tiket;
  if (kontrola?.do === null) return null;
  const data: Datum[] = [];
  for (const datum of slosovaniPodleRozvrhu(tiket.hra, kontrola?.od ?? slosovani.prvni, slosovani, tahy, chybejici, kontrola?.do)) {
    if (kontrola === undefined ? data.length >= Math.max(1, slosovani.pocet) : datum > kontrola.do) break;
    data.push(datum);
  }
  return data;
}

/**
 * Slosování, podle kterých se tiket vyhodnocuje — stejný kalendář, jaký používá kontrola
 * duplicit, takže detail, přehled i formulář vidí táž slosování.
 *
 * Papírový tiket: prvních `pocet` slosování od data na tiketu, i ta, která ještě nemají
 * výsledky. Virtuální tiket: slosování v rozsahu kontroly, nejvýš do posledního známého
 * tahu hry — o pozdějších rozhoduje příznak `pokracuje` ve vyhodnocení.
 */
export function slosovaniKVyhodnoceni(
  tiket: Tiket,
  tahy: readonly Tah[],
  chybejici: readonly ChybejiciTah[] = [],
): Datum[] {
  const { kontrola, slosovani } = tiket;
  if (kontrola === undefined) return planovanaSlosovani(tiket, tahy, chybejici) ?? [];
  const posledni = tahy.reduce<Datum | null>(
    (max, t) => (t.hra === tiket.hra && (max === null || t.datum > max) ? t.datum : max),
    null,
  );
  if (posledni === null) return [];
  const konec = kontrola.do === null || kontrola.do > posledni ? posledni : kontrola.do;
  if (kontrola.od > konec) return [];
  return [...slosovaniPodleRozvrhu(tiket.hra, kontrola.od, slosovani, tahy, chybejici, konec)];
}

export interface TerminyTiketu {
  /** Nejbližší slosování ode dneška, které ještě nemá výsledek; `null`, když už žádné nezbývá. */
  readonly pristi: Datum | null;
  /** Poslední slosování tiketu; `null` u kontroly bez konce a u rozsahu, ve kterém se nelosuje. */
  readonly posledni: Datum | null;
}

/**
 * Na co tiket čeká a kdy skončí — pro řazení seznamu. Dnešní slosování se počítá jako příští,
 * dokud k němu není tah. Díra od backendu už proběhla, takže se na ni nečeká.
 *
 * Rozsah virtuálního tiketu se neprochází celý: konec může být omylem i v roce 9999 a řazení
 * běží při každém přepočtu seznamu. Příští slosování se hledá ode dneška, poslední od konce.
 */
export function terminyTiketu(
  tiket: Tiket,
  tahy: readonly Tah[],
  chybejici: readonly ChybejiciTah[],
  dnes: Datum,
): TerminyTiketu {
  const znama = [...tahy, ...chybejici.filter((c) => c.mimoradne !== true)];
  const probehlo = (datum: Datum) =>
    datum < dnes || znama.some((t) => t.hra === tiket.hra && t.datum === datum);
  const { kontrola } = tiket;
  if (kontrola === undefined) {
    const plan = planovanaSlosovani(tiket, tahy, chybejici) ?? [];
    return { pristi: plan.find((d) => !probehlo(d)) ?? null, posledni: plan.at(-1) ?? null };
  }

  const losuje = kalendarSlosovani(tiket.hra, tiket.slosovani.prvni, tiket.slosovani.dny, tahy, chybejici);
  const najdi = (od: number, krok: 1 | -1, mez: number, plati: (datum: Datum) => boolean): Datum | null => {
    for (let ms = od; krok === 1 ? ms <= mez : ms >= mez; ms += krok * DEN_MS) {
      const datum = zMs(ms);
      if (plati(datum)) return datum;
    }
    return null;
  };
  const zacatek = naMs(kontrola.od);
  const odDneska = Math.max(zacatek, naMs(dnes));
  const konec = kontrola.do === null ? null : naMs(kontrola.do);
  const mezDopredu = Math.min(konec ?? Infinity, odDneska + NEJVYS_HLEDAT_MS);
  return {
    pristi: najdi(odDneska, 1, mezDopredu, (d) => losuje(d) && !probehlo(d)),
    posledni: konec === null ? null : najdi(konec, -1, Math.max(zacatek, konec - NEJVYS_HLEDAT_MS), losuje),
  };
}

/** Porovnatelný zápis sloupce: čísla bez ohledu na pořadí, v jakém jsou na tiketu. */
function klicSloupce(sloupec: Sloupec): string {
  const serazene = (cisla: readonly number[]) => [...cisla].sort((a, b) => a - b).join('.');
  switch (sloupec.hra) {
    case 'eurojackpot':
      return `${serazene(sloupec.cisla)}+${serazene(sloupec.eurocisla)}`;
    case 'euromiliony':
      return `${serazene(sloupec.cisla)}+${serazene(sloupec.druheOsudi)}`;
    case 'sportka':
      return serazene(sloupec.cisla);
  }
}

/**
 * Mají tikety stejné sloupce? Stejná hra a stejná čísla bez ohledu na pořadí sloupců i čísel.
 *
 * Kód doplňkové hry se schválně neporovnává: duplicitu určují vsazená čísla a rozpoznávač
 * kód z fotky občas přečte jinak — dva skeny téhož tiketu by se pak za duplicitu nepovažovaly.
 */
export function stejneSloupce(a: Tiket, b: Tiket): boolean {
  if (a.hra !== b.hra || a.sloupce.length !== b.sloupce.length) return false;
  const klice = (t: Tiket) => t.sloupce.map(klicSloupce).sort();
  const ka = klice(a);
  const kb = klice(b);
  return ka.every((k, i) => k === kb[i]);
}

/**
 * Slosování, na která platí oba tikety. U dvou tiketů bez konce stačí ukázat, že se potkají:
 * vrátí společná slosování od pozdějšího začátku do posledního známého tahu, nejméně dva týdny.
 *
 * Chybějící tah (díra od backendu) je slosování, které proběhlo — stejně jako při vyhodnocení,
 * jinak by se tiket na díru posunul na pozdější losování a koliduje s tiketem, který na něm je.
 */
export function spolecnaSlosovani(a: Tiket, b: Tiket, tahy: readonly Tah[], chybejici: readonly ChybejiciTah[] = []): Datum[] {
  if (a.hra !== b.hra) return [];
  const planA = planovanaSlosovani(a, tahy, chybejici);
  const planB = planovanaSlosovani(b, tahy, chybejici);
  if (planA !== null && planB !== null) {
    const setB = new Set(planB);
    return planA.filter((d) => setB.has(d));
  }
  if (planA !== null || planB !== null) {
    const [omezeny, bezKonce] = planA !== null ? [planA, b] : [planB!, a];
    return omezeny.filter((d) => platiBezKonce(bezKonce, d, tahy, chybejici));
  }
  const od = [a.kontrola!.od, b.kontrola!.od].sort()[1]!;
  const posledniZnamy = tahy.reduce((max, t) => (t.hra === a.hra && t.datum > max ? t.datum : max), '');
  const doData = [zMs(naMs(od) + 13 * DEN_MS), posledniZnamy].sort()[1]!;
  const vysledek: Datum[] = [];
  for (const datum of slosovaniPodleRozvrhu(a.hra, od, a.slosovani, tahy, chybejici)) {
    if (datum > doData) break;
    if (platiBezKonce(b, datum, tahy, chybejici)) vysledek.push(datum);
  }
  return vysledek;
}

/** Platí virtuální tiket bez konce na dané slosování? */
function platiBezKonce(tiket: Tiket, datum: Datum, tahy: readonly Tah[], chybejici: readonly ChybejiciTah[]): boolean {
  const od = tiket.kontrola!.od;
  if (datum < od) return false;
  return slosovaniPodleRozvrhu(tiket.hra, datum, tiket.slosovani, tahy, chybejici).next().value === datum;
}

export interface Prekryv {
  /** Druhý tiket se stejnými sloupci. */
  readonly tiketId: string;
  /** Slosování, na která platí oba. */
  readonly data: readonly Datum[];
}

/**
 * Uložené tikety, se kterými by `tiket` byl duplicitní: stejné sloupce aspoň na jedno společné
 * slosování. Výhry i ceny by se pak započítaly dvakrát. Tiket se stejným id se nepočítá —
 * to je tentýž tiket, uložení ho přepíše.
 */
export function duplicity(
  tiket: Tiket,
  ostatni: readonly Tiket[],
  tahy: readonly Tah[],
  chybejici: readonly ChybejiciTah[] = [],
): Prekryv[] {
  const vysledek: Prekryv[] = [];
  for (const jiny of ostatni) {
    if (jiny.id === tiket.id || !stejneSloupce(tiket, jiny)) continue;
    const data = spolecnaSlosovani(tiket, jiny, tahy, chybejici);
    if (data.length > 0) vysledek.push({ tiketId: jiny.id, data });
  }
  return vysledek;
}

/**
 * Duplicitní tikety mezi uloženými. Nové duplicity se uložit nedají, ale ty z doby před
 * kontrolou v databázi zůstaly — aplikace je ukáže, aby uživatel jeden z dvojice smazal.
 * Klíčem výsledku je id tiketu; tiket bez duplicity ve výsledku není.
 */
export function prekryvy(
  tikety: readonly Tiket[],
  tahy: readonly Tah[],
  chybejici: readonly ChybejiciTah[] = [],
): Map<string, Prekryv[]> {
  const vysledek = new Map<string, Prekryv[]>();
  for (const [i, a] of tikety.entries()) {
    for (const p of duplicity(a, tikety.slice(i + 1), tahy, chybejici)) {
      vysledek.set(a.id, [...(vysledek.get(a.id) ?? []), p]);
      vysledek.set(p.tiketId, [...(vysledek.get(p.tiketId) ?? []), { tiketId: a.id, data: p.data }]);
    }
  }
  return vysledek;
}
