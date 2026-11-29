/**
 * Rozpracovaný tiket — co o právě zadávaném tiketu vědí sken kódu, fotka a formulář.
 *
 * Drží se jen v paměti. Patří k jednomu tiketu: kód, čísla z fotky i ruční úpravy formuláře
 * přežijí cestu mezi obrazovkami zadávání (doskenování kódu po fotce i fotku po kódu), ale
 * odchodem mimo zadávání se zahodí. Dřív se sériové číslo drželo, dokud ho neuklidilo
 * uložení, takže ruční tiket B po odchodu ze skenu A převzal identitu A a mohl A přepsat
 * (review 1.2.1, bod 5).
 *
 * Každý koncept má generaci. Sken, který doběhne až po odchodu (kamera, OCR), zapisuje se
 * generací, se kterou začal — do nového konceptu se tak nepromítne.
 */

import { Injectable, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import type { Hra } from '@kontrola-tiketu/jadro';
import type { VysledekCteni } from '@kontrola-tiketu/ocr';

/** Obrazovky zadávání jednoho tiketu. Odchod jinam koncept zahodí. */
const ZADAVANI = ['/sken', '/sken-cisel', '/z-obrazku', '/tiket/novy'];

export function jeZadavani(url: string): boolean {
  return ZADAVANI.includes(url.split(/[?#]/)[0] ?? '');
}

export interface NactenyTiket {
  readonly cteni: VysledekCteni;
  readonly hraPodle: readonly string[];
}

/** Pole formuláře, která uživatel změnil proti tomu, co formulář předvyplnil. */
export type UpravyFormulare = Readonly<Record<string, unknown>>;

@Injectable({ providedIn: 'root' })
export class RozpracovanyTiket {
  private readonly generaceKonceptu = signal(1);
  private readonly kod = signal<{ readonly serioveCislo: string; readonly hra: Hra | null } | null>(null);
  private readonly nacteno = signal<NactenyTiket | null>(null);
  private readonly upraveno = signal<UpravyFormulare>({});

  constructor() {
    inject(Router, { optional: true })?.events.subscribe((udalost) => {
      if (udalost instanceof NavigationEnd && !jeZadavani(udalost.urlAfterRedirects)) this.zahod();
    });
  }

  /** Generace právě rozpracovaného tiketu. Sken si ji vezme na začátku a zapisuje s ní. */
  generace(): number {
    return this.generaceKonceptu();
  }

  /** Platí ještě koncept, se kterým akce začala? */
  plati(generace: number): boolean {
    return generace === this.generaceKonceptu();
  }

  /** Sériové číslo a hra z čárového kódu. `hra` je `null`, když ji kód neurčil. */
  ulozKod(serioveCislo: string, hra: Hra | null, generace = this.generace()): void {
    if (this.plati(generace)) this.kod.set({ serioveCislo, hra });
  }

  /** Čísla z fotky. `hraPodle` říká, čím se hra poznala — nebo že ji zvolil uživatel. */
  ulozCteni(cteni: VysledekCteni, hraPodle: readonly string[], generace = this.generace()): void {
    if (this.plati(generace)) this.nacteno.set({ cteni, hraPodle });
  }

  /** Ruční úpravy formuláře, aby přežily doskenování. */
  ulozUpravy(upravy: UpravyFormulare): void {
    this.upraveno.set(upravy);
  }

  serioveCislo(): string | null {
    return this.kod()?.serioveCislo ?? null;
  }

  /** Hra z čárového kódu. Formulář ji nabídne, když nepřišel výsledek z fotky. */
  hraZKodu(): Hra | null {
    return this.kod()?.hra ?? null;
  }

  /** Čísla z fotky. Čtou se opakovaně — formulář se po doskenování staví znovu. */
  cteni(): NactenyTiket | null {
    return this.nacteno();
  }

  upravy(): UpravyFormulare {
    return this.upraveno();
  }

  /** Zahodí koncept: po uložení, po kontrole bez uložení a při odchodu ze zadávání. */
  zahod(): void {
    this.kod.set(null);
    this.nacteno.set(null);
    this.upraveno.set({});
    this.generaceKonceptu.update((g) => g + 1);
  }
}
