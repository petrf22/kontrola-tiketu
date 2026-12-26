/**
 * Výhry ohlášené na nejbližší slosování každé hry.
 *
 * Výherní listina za každým tahem uvádí, kolik se hraje příště: „JACKPOT“ u Eurojackpotu
 * a Euromilionů, „JACKPOT 1. pořadí“ a „SuperJACKPOT“ u Sportky. Backend je publikuje v balících
 * (`jackpotKc`, `jackpot1PoradiKc`, `superJackpotKc`), takže tu stačí vzít poslední stažený tah
 * a dopočítat, na které slosování se částka vztahuje. Nic se nestahuje — jen data v zařízení.
 */

import { denVTydnu, DNY_LOSOVANI, type ChybejiciTah, type Hra, type Tah } from '@kontrola-tiketu/jadro';
import { HRY, vPraze } from './format.js';
import { LOSUJE_SE_OD_HODIN } from './stavVysledku.js';

export interface VyhraNaSlosovani {
  readonly nazev: string;
  readonly castkaKc: number;
}

export interface NejblizsiSlosovani {
  readonly hra: Hra;
  /** Slosování, na které částky platí (`RRRR-MM-DD`). */
  readonly datum: string;
  /** Poslední stažený tah, z jehož listiny částky jsou. */
  readonly zTahu: string;
  readonly vyhry: readonly VyhraNaSlosovani[];
  /**
   * Slosování už podle pražského času proběhlo, ale jeho výsledky aplikace nemá. Částky pak
   * nepatří k nejbližšímu slosování a nemají se jako takové ukazovat.
   */
  readonly zastarale: boolean;
}

/** Pojistka proti nekonečné smyčce, kdyby byla zrušená všechna losování na měsíc dopředu. */
const NEJVYS_DNU_DOPREDU = 31;

function vyhryZTahu(tah: Tah): VyhraNaSlosovani[] {
  const vyhra = (nazev: string, castkaKc: number | null | undefined): VyhraNaSlosovani[] =>
    castkaKc === null || castkaKc === undefined || castkaKc === 0 ? [] : [{ nazev, castkaKc }];
  switch (tah.hra) {
    case 'eurojackpot':
    case 'euromiliony':
      return vyhra('Jackpot', tah.jackpotKc);
    case 'sportka':
      return [...vyhra('Jackpot 1. pořadí', tah.tahy[0]?.jackpot1PoradiKc), ...vyhra('Superjackpot', tah.superJackpotKc)];
  }
}

/** První losování hry po `datum` podle rozvrhu a ohlášených mimořádných, zrušená přeskočí. Dny jdou v kalendáři (UTC). */
function dalsiLosovani(hra: Hra, datum: string, zrusena: ReadonlySet<string>, mimoradna: ReadonlySet<string>): string | null {
  const [rok, mesic, den] = datum.split('-').map(Number) as [number, number, number];
  for (let dopredu = 1; dopredu <= NEJVYS_DNU_DOPREDU; dopredu++) {
    const kandidat = new Date(Date.UTC(rok, mesic - 1, den + dopredu)).toISOString().slice(0, 10);
    if (mimoradna.has(kandidat)) return kandidat;
    if (DNY_LOSOVANI[hra].includes(denVTydnu(kandidat)) && !zrusena.has(kandidat)) return kandidat;
  }
  return null;
}

/** Nejbližší slosování her, od kterých má aplikace tah s ohlášenou částkou, v pořadí nabídky her. */
export function nejblizsiVyhry(
  tahy: readonly Tah[],
  ted: Date,
  chybejici: readonly ChybejiciTah[] = [],
): readonly NejblizsiSlosovani[] {
  const posledni = new Map<Hra, Tah>();
  for (const tah of tahy) {
    const drive = posledni.get(tah.hra);
    if (drive === undefined || tah.datum > drive.datum) posledni.set(tah.hra, tah);
  }
  const praha = vPraze(ted);

  return HRY.flatMap((hra) => {
    const tah = posledni.get(hra);
    if (tah === undefined) return [];
    const vyhry = vyhryZTahu(tah);
    if (vyhry.length === 0) return [];
    const zrusena = new Set(chybejici.filter((c) => c.hra === hra && c.zruseno === true).map((c) => c.datum));
    const mimoradna = new Set(chybejici.filter((c) => c.hra === hra && c.mimoradne === true).map((c) => c.datum));
    const datum = dalsiLosovani(hra, tah.datum, zrusena, mimoradna);
    if (datum === null) return [];
    const zastarale = datum < praha.datum || (datum === praha.datum && praha.hodina >= LOSUJE_SE_OD_HODIN);
    return [{ hra, datum, zTahu: tah.datum, vyhry, zastarale }];
  });
}
