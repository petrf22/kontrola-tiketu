import { Component, DestroyRef, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  BarcodeFormat,
  BarcodeScanner,
  type Barcode,
} from '@capacitor-mlkit/barcode-scanning';
import { ChybaCarovehoKodu, prectiCarovyKod, type PrectenyKod } from '@kontrola-tiketu/ocr';
import { chybaProUzivatele } from '../data/chybaProUzivatele.js';
import { RozpracovanyTiket } from '../data/sken.js';
import { maTrvaleUloziste } from '../data/tokeny.js';

/**
 * Volání čtečky. Plugin je proxy Capacitoru, takže testy podvrhují tenhle objekt — stejně jako
 * `zavislostiCapacitor` u fotky.
 */
export const kamera = {
  requestPermissions: () => BarcodeScanner.requestPermissions(),
  addListener: (udalost: 'barcodesScanned', posluchac: (u: { barcodes: Barcode[] }) => void) =>
    BarcodeScanner.addListener(udalost, posluchac),
  startScan: () => BarcodeScanner.startScan({ formats: [BarcodeFormat.Pdf417] }),
  stopScan: () => BarcodeScanner.stopScan(),
  removeAllListeners: () => BarcodeScanner.removeAllListeners(),
};

/**
 * Sken čárového kódu tiketu.
 *
 * Používá se proudový režim (`startScan`), ne pohodlnější `scan()`. Ten totiž jede přes
 * modul Google Play, který se stahuje ze sítě — a aplikace síť nemá a mít nemá.
 * Snímky se tak zpracovávají za běhu a nikam se neukládají.
 *
 * Z kódu se bere sériové číslo jako lokální identifikátor tiketu a hra z hlavičky.
 * Vsazená čísla v něm čitelná nejsou a číslo klubové karty se zahazuje.
 */
@Component({
  selector: 'app-sken',
  imports: [RouterLink],
  template: `
    @if (!skenuje()) { <a class="zpet" routerLink="/pridat">← Přidat tiket</a><h2>Naskenovat kód</h2> }
    @if (!naZarizeni) {
      <p class="poznamka">
        Sken funguje jen v aplikaci na telefonu. V prohlížeči zadej tiket ručně.
      </p>
    } @else {
      <p class="poznamka">
        Obvykle tuhle obrazovku nepotřebuješ — <a routerLink="/sken-cisel">vyfocení tiketu</a>
        přečte čísla i čárový kód najednou. Hodí se, když fotka kód nezachytila, nebo když
        nechceš pořizovat snímek vůbec: tady se nic neukládá ani dočasně.
      </p>
      @if (!skenuje()) {
        <button type="button" (click)="spust()">Spustit sken</button>
      } @else {
        <button type="button" (click)="zastav()">Zrušit</button>
      }
    }

    @if (chyba(); as text) {
      <p class="chyba-akce" role="alert">{{ text }}</p>
    }
    @if (!skenuje()) { <a class="zpet" routerLink="/tiket/novy">Zadat tiket ručně</a> }
  `,
  styles: `
    .poznamka { color: var(--barva-text-tlumeny); font-size: 0.9rem; }
    .chyba { color: var(--barva-chyba); }
  `,
  host: { '[class.skenuje]': 'skenuje()' },
})
export class Sken {
  private readonly router = inject(Router);
  private readonly koncept = inject(RozpracovanyTiket);

  protected readonly naZarizeni = maTrvaleUloziste();
  protected readonly skenuje = signal(false);
  protected readonly chyba = signal<string | null>(null);
  /**
   * Obrazovka už neexistuje. Kontroluje se po každém čekání na kameru: Zpět během žádosti
   * o oprávnění nesmí po návratu spustit kameru na mrtvé obrazovce (review 1.2.1, bod 15).
   */
  private zruseno = false;

  constructor() {
    // Systémové „zpět“ odejde z obrazovky i uprostřed skenu — kamera nesmí běžet dál.
    inject(DestroyRef).onDestroy(() => {
      this.zruseno = true;
      if (this.skenuje()) void this.zastav().catch(() => undefined);
    });
  }

  protected async spust(): Promise<void> {
    this.chyba.set(null);
    const generace = this.koncept.generace();
    let posluchac: { remove(): Promise<void> } | null = null;
    try {
      const opravneni = await kamera.requestPermissions();
      if (this.zruseno) return;
      if (opravneni.camera !== 'granted' && opravneni.camera !== 'limited') {
        this.chyba.set('Bez přístupu ke kameře sken nepůjde. Tiket můžeš zadat ručně.');
        return;
      }

      this.skenuje.set(true);
      document.body.classList.add('skenuje');

      const zaregistrovany = await kamera.addListener('barcodesScanned', (udalost) => {
        const kod = udalost.barcodes[0];
        if (kod !== undefined) void this.zpracuj(kod, generace, zaregistrovany.remove.bind(zaregistrovany));
      });
      posluchac = zaregistrovany;
      if (this.zruseno) return void (await this.zastav());

      await kamera.startScan();
      if (this.zruseno) await this.zastav();
    } catch (potiz) {
      // Posluchač se zaregistroval, ale kamera nenaběhla — nesmí zůstat viset.
      await posluchac?.remove().catch(() => undefined);
      this.skenuje.set(false);
      document.body.classList.remove('skenuje');
      if (!this.zruseno) {
        this.chyba.set(chybaProUzivatele(potiz, 'Čtečku kódu se nepodařilo spustit. Zkus to znovu, nebo zadej tiket ručně.'));
      }
    }
  }

  /** Zastaví kameru a uklidí vždy: i když zastavení selže, posluchače a průhledná stránka nezůstanou. */
  protected async zastav(): Promise<void> {
    try {
      await kamera.stopScan();
    } finally {
      try {
        await kamera.removeAllListeners();
      } finally {
        this.skenuje.set(false);
        document.body.classList.remove('skenuje');
      }
    }
  }

  private async zpracuj(kod: Barcode, generace: number, odeberPosluchac: () => Promise<void>): Promise<void> {
    // Čtečka vrací rawValue jako undefined, protože payload tiketu není platný text.
    // Bajty ale dodá, a ty jsou přesně to, co je potřeba — struktura pak sedí na offsety
    // ze zadání. Přicházejí jako znaménkové Java bajty, proto maskování na 0–255.
    const bajty = kod.bytes;
    if (bajty === undefined || bajty.length === 0) {
      this.chyba.set('Kód se přečetl, ale bez dat. Zkus lepší záběr.');
      return;
    }

    let prectenyKod: PrectenyKod;
    try {
      prectenyKod = prectiCarovyKod(Uint8Array.from(bajty, (b) => b & 0xff));
    } catch (potiz) {
      this.chyba.set(
        potiz instanceof ChybaCarovehoKodu
          ? `Kód se přečetl, ale nevypadá jako tiket Allwyn: ${potiz.message}`
          : String(potiz),
      );
      return;
    }

    await odeberPosluchac();
    await this.zastav();
    // Kód přečtený až po odchodu z obrazovky nesmí změnit nový formulář.
    if (this.zruseno || !this.koncept.plati(generace)) return;
    // Hlavička kódu určuje i hru, takže ji formulář rovnou předvybere.
    this.koncept.ulozKod(prectenyKod.serioveCislo, prectenyKod.hra, generace);
    await this.router.navigate(['/tiket/novy']);
  }
}
