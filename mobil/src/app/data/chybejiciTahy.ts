/**
 * Díry v tazích od backendu (`chybejiciTahy` v balíku) — jak je přečíst, sloučit a uložit.
 *
 * Díra je losování, které proběhlo, ale k němu nejsou výsledky, přestože pozdější tah téže hry
 * aplikace má. Bez ní by se tiket na takové slosování tvářil jako vyhodnocený. Proto musí díry
 * přežít restart bez sítě a uloží se vedle tahů.
 */

import type { ChybejiciTah, Hra, Tah } from '@kontrola-tiketu/jadro';

const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const ZNAME_HRY: readonly Hra[] = ['eurojackpot', 'sportka', 'euromiliony'];

/**
 * Přečte díry z balíku nebo úložiště. Chybějící klíč znamená „žádné díry“; vadná položka je
 * chyba (`null`) — tiše zahozená díra by znamenala tiket vyhodnocený bez jednoho slosování.
 * Díra hry, kterou aplikace nezná, se přeskočí jako tah takové hry.
 */
export function prectiChybejici(hodnota: unknown): ChybejiciTah[] | null {
  if (hodnota === undefined || hodnota === null) return [];
  if (!Array.isArray(hodnota)) return null;
  const vysledek: ChybejiciTah[] = [];
  for (const polozka of hodnota) {
    if (typeof polozka !== 'object' || polozka === null) return null;
    const { hra, datum, zruseno, mimoradne } = polozka as Record<string, unknown>;
    if (typeof hra !== 'string' || typeof datum !== 'string' || !DATUM.test(datum)) return null;
    if (zruseno !== undefined && zruseno !== true) return null;
    if (mimoradne !== undefined && mimoradne !== true) return null;
    if (!ZNAME_HRY.includes(hra as Hra)) continue;
    vysledek.push({ hra: hra as Hra, datum, ...(zruseno ? { zruseno } : {}), ...(mimoradne ? { mimoradne } : {}) });
  }
  return vysledek;
}

/**
 * Díry, zrušená a mimořádná losování z balíku v jednom seznamu. Zrušené losování nese `zruseno` a díru
 * na stejném místě při slučování nahradí — backend ho zapsal až po ověření na listině.
 */
export function prectiMezery(diry: unknown, zrusena: unknown, mimoradna?: unknown): ChybejiciTah[] | null {
  const d = prectiChybejici(diry);
  const z = prectiChybejici(zrusena);
  const m = prectiChybejici(mimoradna);
  if (d === null || z === null || m === null) return null;
  return serazene([
    ...d,
    ...z.map((c) => ({ hra: c.hra, datum: c.datum, zruseno: true as const })),
    ...m.map((c) => ({ hra: c.hra, datum: c.datum, mimoradne: true as const })),
  ]);
}

const klic = (c: { readonly hra: Hra; readonly datum: string }) => `${c.datum}|${c.hra}`;

function serazene(chybejici: Iterable<ChybejiciTah>): ChybejiciTah[] {
  const podleKlice = new Map<string, ChybejiciTah>();
  for (const c of chybejici) podleKlice.set(klic(c), c);
  return [...podleKlice.values()].sort((a, b) => klic(a).localeCompare(klic(b)));
}

/** Uložené díry rozšířené o nově hlášené, nic neubere. */
export function sjednotChybejici(ulozene: readonly ChybejiciTah[], nove: readonly ChybejiciTah[]): ChybejiciTah[] {
  return serazene([...ulozene, ...nove]);
}

/**
 * Díry po stažení ročního balíku ze serveru. Ten je za svůj kalendářní rok autoritativní —
 * nese všechny díry roku, takže uložené díry toho roku nahradí. Díra, kterou backend zaplnil
 * nebo zapsal jako zrušené losování, tak zmizí, i když balík to datum už vůbec neobsahuje.
 * Díry jiných let zůstanou.
 */
export function sloucChybejiciZeServeru(
  ulozene: readonly ChybejiciTah[],
  balik: { readonly tahy: readonly Tah[]; readonly chybejiciTahy: readonly ChybejiciTah[] },
): ChybejiciTah[] {
  const rok = (balik.tahy[0] ?? balik.chybejiciTahy[0])?.datum.slice(0, 4);
  if (rok === undefined) return [...ulozene];
  return serazene([...ulozene.filter((c) => !c.datum.startsWith(rok)), ...balik.chybejiciTahy]);
}

/**
 * Díry po ručním importu. Soubor nemusí pokrývat všechny hry ani celé období (`preparsuj --hra
 * sportka`), takže o dírách mimo to, co přinesl, nic neříká: hlášené přidá a zavře jen ty,
 * ke kterým soubor dodal tah. Mimořádné losování tahem nekončí — tikety se podle něj řídí dál.
 */
export function sloucChybejiciZImportu(
  ulozene: readonly ChybejiciTah[],
  balik: { readonly tahy: readonly Tah[]; readonly chybejiciTahy: readonly ChybejiciTah[] },
): ChybejiciTah[] {
  const dodane = new Set(balik.tahy.map(klic));
  return sjednotChybejici(ulozene, balik.chybejiciTahy).filter((c) => c.mimoradne === true || !dodane.has(klic(c)));
}

/**
 * Díry, ke kterým aplikace tah pořád nemá, a zrušená losování. Doplněný tah (třeba ručním
 * importem) díru zavře. Mimořádná losování zůstávají i se svým tahem.
 */
export function platneChybejici(chybejici: readonly ChybejiciTah[], tahy: readonly Tah[]): ChybejiciTah[] {
  const zname = new Set(tahy.map((t) => `${t.hra}|${t.datum}`));
  return chybejici.filter((c) => c.mimoradne === true || !zname.has(`${c.hra}|${c.datum}`));
}
