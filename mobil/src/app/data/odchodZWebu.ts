/**
 * Webová verze: tiket se zapomene i při odchodu z celé stránky, ne jen z obrazovky výsledku.
 *
 * Angular uklízí dočasný tiket v `DestroyRef.onDestroy` obrazovky výsledku. Když ale uživatel
 * odejde ve stejné kartě na jiný web, prohlížeč může celý dokument odložit do back/forward
 * cache — komponenta nezanikne a tlačítko Zpět by obnovilo vsazená čísla i výhru. Proto se
 * při `pagehide` tiket zapomene a obsah skryje (snímek v cache je pak prázdný) a při návratu
 * z cache (`pageshow` s `persisted`) se stránka načte znovu, takže i formulář začne načisto.
 *
 * Modul je bez Angularu a bez `window`, aby šel otestovat s atrapou (`test/web.test.ts`).
 */

export interface UdalostStranky {
  readonly persisted?: boolean;
}

export interface OknoStranky {
  addEventListener(typ: 'pagehide' | 'pageshow', posluchac: (udalost: UdalostStranky) => void): void;
  removeEventListener(typ: 'pagehide' | 'pageshow', posluchac: (udalost: UdalostStranky) => void): void;
}

export interface UklidPriOdchodu {
  /** Zapomene dočasný tiket. */
  zapomen(): void;
  /** Skryje obsah stránky, aby v odloženém dokumentu nezůstal vidět. */
  skryj(): void;
  /** Načte stránku znovu — po návratu z back/forward cache. */
  obnov(): void;
}

/** Zaregistruje úklid; vrací funkci, která posluchače zase odebere. */
export function zapomenPriOdchodu(okno: OknoStranky, uklid: UklidPriOdchodu): () => void {
  const priOdchodu = () => {
    uklid.zapomen();
    uklid.skryj();
  };
  const priNavratu = (udalost: UdalostStranky) => {
    if (udalost.persisted === true) uklid.obnov();
  };
  okno.addEventListener('pagehide', priOdchodu);
  okno.addEventListener('pageshow', priNavratu);
  return () => {
    okno.removeEventListener('pagehide', priOdchodu);
    okno.removeEventListener('pageshow', priNavratu);
  };
}
