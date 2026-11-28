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
    const { hra, datum } = polozka as Record<string, unknown>;
    if (typeof hra !== 'string' || typeof datum !== 'string' || !DATUM.test(datum)) return null;
    if (ZNAME_HRY.includes(hra as Hra)) vysledek.push({ hra: hra as Hra, datum });
  }
  return vysledek;
}

/**
 * Díry po načtení balíku. Balík nese všechny díry ve svém rozsahu (od prvního do posledního
 * data, které obsahuje), takže uložené díry v tom rozsahu nahradí — a díra, kterou backend
 * mezitím zaplnil, zmizí. Díry mimo rozsah balíku (jiný rok) zůstanou.
 */
export function sloucChybejici(
  ulozene: readonly ChybejiciTah[],
  balik: { readonly tahy: readonly Tah[]; readonly chybejiciTahy: readonly ChybejiciTah[] },
): ChybejiciTah[] {
  const data = [...balik.tahy, ...balik.chybejiciTahy].map((t) => t.datum).sort();
  const od = data[0];
  const doData = data.at(-1);
  if (od === undefined || doData === undefined) return [...ulozene];
  const klic = (c: ChybejiciTah) => `${c.datum}|${c.hra}`;
  const podleKlice = new Map<string, ChybejiciTah>();
  for (const c of ulozene) if (c.datum < od || c.datum > doData) podleKlice.set(klic(c), c);
  for (const c of balik.chybejiciTahy) podleKlice.set(klic(c), c);
  return [...podleKlice.values()].sort((a, b) => klic(a).localeCompare(klic(b)));
}

/** Díry, ke kterým aplikace tah pořád nemá. Doplněný tah (třeba ručním importem) díru zavře. */
export function platneChybejici(chybejici: readonly ChybejiciTah[], tahy: readonly Tah[]): ChybejiciTah[] {
  const zname = new Set(tahy.map((t) => `${t.hra}|${t.datum}`));
  return chybejici.filter((c) => !zname.has(`${c.hra}|${c.datum}`));
}
