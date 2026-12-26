/**
 * Do kdy má aplikace výsledky — u každé hry zvlášť.
 *
 * Jedno společné datum klame: v úterý večer dorazí Euromiliony dřív než Eurojackpot, a „výsledky
 * do 13. 10.“ by pak platilo jen pro jednu z nich. Kdo čeká na Eurojackpot, nepozná, jestli
 * se má divit. Proto se tu počítá i to, které losování podle rozvrhu už proběhlo, ale
 * výsledky k němu chybí.
 */

import { denVTydnu, DNY_LOSOVANI, type ChybejiciTah, type Den, type Hra, type Tah } from '@kontrola-tiketu/jadro';
import { formatujDatum, HRY, nazevHry, vPraze } from './format.js';

/**
 * Od kdy se dnešní losování počítá jako proběhlé. Euromiliony losují od 19 hodin (herní plán,
 * bod 7), Eurojackpot a Sportka později. Dřív by patička v den losování hlásila chybějící
 * výsledky celé dopoledne — a to je pět dní v týdnu.
 */
export const LOSUJE_SE_OD_HODIN = 19;

/** Starší chybějící losování se nevypisují; na výpadek stačí upozornit tím nejstarším z týdne. */
const DNU_ZPETNE = 7;

export interface StavVysledkuHry {
  readonly hra: Hra;
  /** Poslední tah hry, který aplikace má. */
  readonly posledni: string;
  /**
   * Losování, která už proběhla a výsledky k nim chybí, od nejstaršího: podle rozvrhu po
   * `posledni` a díry před ním, které hlásí backend (`chybejiciTahy`).
   */
  readonly chybi: readonly string[];
}

/**
 * Stav výsledků her, od kterých má aplikace aspoň jeden tah, v pořadí nabídky her.
 *
 * Díry (`chybejici`) se hlásí bez ohledu na stáří: tiket na takové slosování zůstane
 * nevyhodnocený, dokud backend listinu nezpracuje, a uživatel má vědět proč.
 */
export function stavVysledku(
  tahy: readonly Pick<Tah, 'hra' | 'datum'>[],
  ted: Date,
  chybejici: readonly ChybejiciTah[] = [],
): readonly StavVysledkuHry[] {
  const zname = new Set(tahy.map((t) => `${t.hra}|${t.datum}`));
  const posledni = new Map<Hra, string>();
  for (const tah of tahy) {
    const drive = posledni.get(tah.hra);
    if (drive === undefined || tah.datum > drive) posledni.set(tah.hra, tah.datum);
  }

  // Losuje se podle pražského času, ať je telefon v kterékoli zóně. Dny se odpočítávají
  // v kalendáři (UTC), takže je neposune ani přechod na letní čas.
  const praha = vPraze(ted);
  const [rok, mesic, den] = praha.datum.split('-').map(Number) as [number, number, number];
  const dny: { datum: string; den: Den }[] = [];
  for (let zpet = DNU_ZPETNE; zpet >= 0; zpet--) {
    if (zpet === 0 && praha.hodina < LOSUJE_SE_OD_HODIN) continue;
    const datum = new Date(Date.UTC(rok, mesic - 1, den - zpet)).toISOString().slice(0, 10);
    dny.push({ datum, den: denVTydnu(datum) });
  }

  return HRY.flatMap((hra) => {
    const datum = posledni.get(hra);
    if (datum === undefined) return [];
    // Mimořádné losování je v seznamu i se svým tahem; chybí, jen když tah není.
    const diry = chybejici
      .filter((c) => c.hra === hra && c.datum < datum && c.zruseno !== true && !zname.has(`${hra}|${c.datum}`))
      .map((c) => c.datum);
    const zrusena = new Set(chybejici.filter((c) => c.hra === hra && c.zruseno === true).map((c) => c.datum));
    const mimoradna = new Set(chybejici.filter((c) => c.hra === hra && c.mimoradne === true).map((c) => c.datum));
    const poPoslednim = dny
      .filter((d) => d.datum > datum && (DNY_LOSOVANI[hra].includes(d.den) || mimoradna.has(d.datum)) && !zrusena.has(d.datum))
      .map((d) => d.datum);
    return [{ hra, posledni: datum, chybi: [...new Set([...diry, ...poPoslednim])].sort() }];
  });
}

/** `Eurojackpot 9. 10. 2026` — do kdy hra výsledky má. */
export function popisPoslednihoTahu(stav: StavVysledkuHry): string {
  return `${nazevHry(stav.hra)} ${formatujDatum(stav.posledni)}`;
}

/** `Eurojackpot 13. 10. 2026 zatím není.` Prázdné, když nic nechybí. */
export function vetaOChybejicich(stav: StavVysledkuHry): string {
  if (stav.chybi.length === 0) return '';
  const data = stav.chybi.map(formatujDatum);
  const vycet = data.length === 1 ? data[0]! : `${data.slice(0, -1).join(', ')} a ${data.at(-1)!}`;
  return `${nazevHry(stav.hra)} ${vycet} ${data.length === 1 ? 'zatím není' : 'zatím nejsou'}.`;
}
