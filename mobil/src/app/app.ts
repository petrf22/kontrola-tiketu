import { Component, DestroyRef, computed, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { App as AplikaceCapacitor } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { filter, map } from 'rxjs';
import { formatujDatum, formatujDatumCas, nazevHry } from './data/format.js';
import type { StavHry } from './data/stahovani.js';
import { OznameniPanel } from './obrazovky/oznameni-panel.js';
import { Dialogy } from './obrazovky/dialog.js';
import { Stav } from './data/stav.js';
import { WEB } from './data/rezim.js';
import { DocasnyTiket } from './data/docasnyTiket.js';
import { zapomenPriOdchodu } from './data/odchodZWebu.js';
import { popisPoslednihoTahu, vetaOChybejicich } from './data/stavVysledku.js';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, OznameniPanel],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly dialogy = inject(Dialogy);
  private readonly router = inject(Router);
  /** Webová verze: jen kontrola bez uložení, jiná navigace (`rezim.ts`). */
  protected readonly web = WEB;
  protected readonly adresa = toSignal(this.router.events.pipe(
    filter((e): e is NavigationEnd => e instanceof NavigationEnd), map(e => e.urlAfterRedirects),
  ), { initialValue: this.router.url });
  protected readonly sekce = computed(() => {
    const url = this.adresa().split('?')[0] ?? '/';
    return url === '/prehled' ? 'prehled' : ['/dalsi', '/import', '/o-aplikaci', '/nastaveni'].includes(url) ? 'dalsi' : 'tikety';
  });
  protected readonly stav = inject(Stav);

  protected readonly formatujDatum = formatujDatum;
  protected readonly formatujDatumCas = formatujDatumCas;

  /** Do kdy má aplikace výsledky u každé hry a která losování chybí. Přepočítá se s každým stažením. */
  protected readonly vysledkyHer = this.stav.vysledkyHer;
  protected readonly doKdy = computed(() => this.vysledkyHer().map(popisPoslednihoTahu).join(' · '));
  protected readonly chybi = computed(() => this.vysledkyHer().map(vetaOChybejicich).filter(v => v !== ''));

  /** Hry, u kterých server zná tažená čísla, ale Allwyn ještě nezveřejnil tabulku výher. */
  protected readonly cekaNaTabulku = computed(() => {
    const kontrola = this.stav.kontrolaServeru();
    if (kontrola === null) return [];
    const hry: [string, StavHry | null][] = [
      [nazevHry('eurojackpot'), kontrola.eurojackpot],
      [nazevHry('sportka'), kontrola.sportka],
      [nazevHry('euromiliony'), kontrola.euromiliony],
    ];
    return hry.flatMap(([nazev, hra]) =>
      hra !== null && !hra.uplny ? [`${nazev} ${formatujDatum(hra.posledniTah)}`] : [],
    );
  });

  protected nactiZnovu(): void {
    void this.stav.nactiZnovu().catch(() => undefined);
  }

  constructor() {
    // Po otevření se výsledky rovnou stáhnou — uživatel chce vidět, jestli už kontrola
    // proběhla, ne hledat tlačítko. Bez sítě se nic nestane, jen zůstanou dosavadní.
    void this.stav.nacti()
      .then(() => (this.stav.chybaUloziste() === null ? this.stav.stahniVysledky() : undefined))
      .catch(() => undefined);

    if (WEB) {
      // Odchod na jiný web ve stejné kartě nemusí komponentu zrušit (back/forward cache),
      // takže se tiket zapomíná i při odchodu z celé stránky — viz odchodZWebu.ts.
      const docasny = inject(DocasnyTiket);
      const zrus = zapomenPriOdchodu(window, {
        zapomen: () => docasny.zapomen(),
        skryj: () => { document.body.hidden = true; },
        obnov: () => location.reload(),
      });
      inject(DestroyRef).onDestroy(zrus);
    }

    // Systémové „zpět“ vrací po historii obrazovek; na první obrazovce aplikaci zavře.
    // Bez posluchače by Android zavřel aplikaci odkudkoliv.
    if (Capacitor.isNativePlatform()) {
      // Pracovní snímky, které po sobě nechal přerušený běh, se uklidí při startu a při každém
      // návratu do popředí (review 1.2.1, bod 7). Moduly kamery se načtou až teď, mimo start.
      const uklid = () => void Promise.all([import('./data/snimekTiketu.js'), import('./data/snimekTiketu-capacitor.js')])
        .then(([postup, capacitor]) => postup.uklidPracovnichSouboru(capacitor.pracovniSouboryCapacitor))
        .catch(() => undefined);
      uklid();
      const aktivita = AplikaceCapacitor.addListener('appStateChange', ({ isActive }) => {
        this.dialogy.aktivni.set(isActive);
        if (!isActive) return;
        uklid();
        // Co už mělo být vylosované, se počítá podle času návratu, ne podle stažení.
        this.stav.ted.set(new Date());
      });
      inject(DestroyRef).onDestroy(() => { void aktivita.then(p => p.remove()); });
      void AplikaceCapacitor.addListener('backButton', ({ canGoBack }) => {
        if (this.dialogy.zpet()) return;
        if (canGoBack) history.back();
        else void AplikaceCapacitor.exitApp();
      });
    }
  }
}
