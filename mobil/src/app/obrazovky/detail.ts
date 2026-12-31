import { Dialog, Dialogy } from './dialog.js';
import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, DestroyRef, ElementRef, computed, effect, inject, input, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  platnyCenik,
  pocetSlosovaniPodleCeny,
  clenuTiketu,
  rozpisCenyTiketu,
  type Tiket,
  zkontrolujTiket,
  type Hra,
  type Problem,
  type Sloupec,
  type VysledekSlosovani,
  type VysledekTiketu,
  type Vyhra,
} from '@kontrola-tiketu/jadro';
import {
  cenaZaSlosovaniZPapiru,
  konecPodlePapiru,
  prectiCastku,
  sestavKontrolu,
  sRozsahem,
} from '../data/kontrola.js';
import {
  formatujDatum,
  dnesniDatum,
  formatujDatumCas,
  formatujKc,
  nazevDne,
  nazevDoplnkoveHry,
  nazevHry,
  nazevPoradiDoplnkoveHry,
  pocetSloupcu,
  pocetSlosovani,
  popisDnuSlosovani,
  popisRozpisuCeny,
  popisRozsahuKontroly,
} from '../data/format.js';
import { DocasnyTiket } from '../data/docasnyTiket.js';
import { maTrvaleUloziste } from '../data/tokeny.js';
import { WEB } from '../data/rezim.js';
import { DuplicitniTiket, Stav } from '../data/stav.js';
import { platnyPocetClenu } from '../data/nazvyTiketu.js';
import { NazevTiketu } from './nazev-tiketu.js';
import { VyhryTahu } from './vyhry-tahu.js';
import { zobrazTah, type ZobrazenyTah } from '../data/zobrazeniTahu.js';
import {
  cekaniNaSlosovani,
  dosudJisty,
  historieTiketu,
  neuplneSlosovani,
  popisTerminu,
  semaforBilance,
  semaforVyhry,
  sUpravenouCenou,
  type FiltrHistorie,
} from '../data/zobrazeniTiketu.js';

/** Kolik koncových číslic se u kterého pořadí shoduje. */
const DELKA_SHODY: Readonly<Record<string, number>> = {
  sestecisli: 6,
  peticisli: 5,
  ctyrcisli: 4,
  trojcisli: 3,
  dvojcisli: 2,
  'koncove-cislo': 1,
  // Sousední číslo se žádnou číslicí neshoduje — je o jednu vedle, proto nula.
  'sousedni-cislo': 0,
};

const POPIS_VYHRADY: Readonly<Record<string, string>> = {
  'delene-prvni-poradi': 'při více než dvou výhrách se první pořadí dělí, částka je horní odhad',
  'chybi-v-tabulce': 'listina tohle pořadí neuvádí',
};

/** Euročísla, nebo číslo z druhého osudí; Sportka druhé osudí nemá. */
function druheOsudiSloupce(sloupec: Sloupec | undefined): readonly number[] {
  if (sloupec === undefined || sloupec.hra === 'sportka') return [];
  return sloupec.hra === 'eurojackpot' ? sloupec.eurocisla : sloupec.druheOsudi;
}

/** Která úprava rozsahu je rozdělaná. Dvoukrokově místo systémového dialogu — ten blokuje webview. */
type Uprava = 'zadna' | 'ukonceni' | 'rozsah' | 'cena' | 'nazev';

@Component({
  selector: 'app-detail',
  imports: [Dialog, NgTemplateOutlet, RouterLink, NazevTiketu, VyhryTahu],
  template: `
    @if (tiket(); as t) {
      @if (docasny()) {
        <a class="zpet" [routerLink]="web ? '/tiket/novy' : '/pridat'">← {{ web ? 'Nová kontrola' : 'Přidat tiket' }}</a>
      } @else {
      <div class="akce-tiketu">
        <a routerLink="/" [queryParams]="t.archivovany ? {archiv: '1'} : {}">← {{ t.archivovany ? 'Archiv' : 'Tikety' }}</a>
        <button type="button" (click)="nabidkaAkci.otevri()">Akce tiketu</button>
      </div>
      <!-- Dialog mimo lištu: jako další položka flexu by tlačítko odsunul od pravého okraje. -->
      <app-dialog #nabidkaAkci nadpis="Akce tiketu" [spodni]="true" [zavritPozadim]="true">
        <div class="nabidka-akci" (click)="zavriAkce($event)">
          <button type="button" [disabled]="uklada()" (click)="zacniUpravuNazvu()">Pojmenovat tiket</button>
          <button type="button" [disabled]="uklada()" (click)="zacniUpravuCeny()">Upravit cenu</button>
          <button type="button" [disabled]="uklada()" (click)="zacniUpravuRozsahu()">Upravit rozsah kontroly</button>
          @if (t.kontrola?.do === null) {
            <button type="button" [disabled]="uklada()" (click)="zacniUkonceni()">Ukončit kontrolu</button>
          } @else if (t.kontrola) {
            <button type="button" [disabled]="uklada()" (click)="pokracujBezKonce()">Pokračovat bez konce</button>
          }
          <button type="button" [disabled]="uklada()" (click)="archivuj()">{{ t.archivovany ? 'Vrátit z archivu' : 'Archivovat' }}</button>
          <button type="button" class="smazat" [disabled]="uklada()" (click)="otevriMazani()">Smazat tiket</button>
          <button type="button">Zavřít nabídku</button>
        </div>
      </app-dialog>
      }
      <h2>{{ t.nazev ? t.nazev + ' · ' : '' }}{{ nazevHry(t.hra) }} @if (t.kontrola) { <span class="stitek">virtuální</span> }
        @if (docasny()) { <span class="stitek">bez uložení</span> }</h2>
      <!-- Při kontrole bez uložení jde o výsledek, proto rovnou pod nadpis. -->
      @if (docasny() && vysledek(); as v) {
        <ng-container *ngTemplateOutlet="souhrn; context: { $implicit: v }" />
      }
      @if (t.archivovany) {
        <p class="info">V archivu. Tiket se dál započítává do bilance.
          @if (t.kontrola?.do === null) { Průběžná kontrola pokračuje. }
        </p>
      }
      @if (zpravaAkce(); as zprava) {
        <p class="zprava-akce" role="status">{{ zprava }}
          @if (vratitelnyArchiv() !== null) { <button type="button" [disabled]="uklada()" (click)="vratArchiv()">Zpět</button> }
        </p>
      }
      @if (!docasny() && !dialogy.otevreny() && chybaAkce(); as chyba) { <p id="chyba-akce" class="chyba-akce" role="alert">{{ chyba }}</p> }
      <p class="popis">
        {{ pocetSloupcu(t.sloupce.length) }} ·
        @if (t.kontrola; as k) { Kontrola {{ popisRozsahuKontroly(k) }} }
        @else { {{ pocetSlosovani(t.slosovani.pocet) }} od {{ formatujDatum(t.slosovani.prvni) }} }
        {{ t.slosovani.dny ? ' · ' + popisDnuSlosovani(t.slosovani.dny) : '' }}
      </p>
      <ng-container *ngTemplateOutlet="upravaRozsahu; context: { $implicit: t }" />
      @if (uprava() === 'nazev') {
        <form class="uprava" (submit)="ulozNazev($event)">
          <app-nazev-tiketu [hodnota]="novyNazev()" (zmena)="novyNazev.set($event)" />
          <label>Počet členů skupiny (nepovinný)
            <input name="clenu" type="number" min="1" max="99" step="1" inputmode="numeric" placeholder="1 = sázím sám"
              [value]="noviClenove()" (input)="noviClenove.set($any($event.target).value)" />
          </label>
          <p class="tlumene">Vklad i výhra se dělí počtem členů. Počet se zapamatuje k názvu pro další tikety.</p>
          <div class="tlacitka"><button type="submit" class="hlavni" [disabled]="uklada()">Uložit název</button><button type="button" (click)="uprava.set('zadna')">Zrušit</button></div>
        </form>
      }
      @if (uprava() === 'cena') {
        <form class="uprava" (submit)="ulozCenu($event)">
          <label>{{ t.kontrola ? 'Cena za jedno slosování v Kč' : 'Cena celého tiketu v Kč' }}
            <input type="text" inputmode="decimal" [value]="novaCena()" (input)="novaCena.set($any($event.target).value)" [attr.aria-invalid]="chybaAkce() !== null" [attr.aria-describedby]="chybaAkce() ? 'napoveda-ceny chyba-akce' : 'napoveda-ceny'" />
          </label>
          <p id="napoveda-ceny" class="tlumene">Prázdné pole použije ceník. Zadaná cena má přednost.</p>
          @if (t.kontrola) {
            @if (rozpisZaSlosovani(); as r) {
              <p class="tlumene">Cena jednoho slosování podle ceníku: {{ popisRozpisuCeny(t.hra, r) }}.</p>
            }
          } @else if (rozpisCeny(); as r) {
            <p class="tlumene">Cena papírového tiketu podle ceníku: {{ formatujKc(r.celkemKc) }} ({{ r.sloupcu }} × {{ formatujKc(r.sloupecKc) }}@if (r.doplnkovaHraKc !== null) { + {{ formatujKc(r.doplnkovaHraKc) }} } za slosování, {{ pocetSlosovani(r.slosovani) }}).</p>
          }
          <div class="tlacitka"><button type="submit" class="hlavni" [disabled]="uklada()">Uložit cenu</button><button type="button" (click)="uprava.set('zadna')">Zrušit</button></div>
        </form>
      }
      <ng-template #souhrn let-v>
        @if (clenu() > 1) {
          <p class="clenove-skupiny" data-test="clenove">Skupina: {{ clenu() }} členů</p>
        }
        <dl class="souhrn-tiketu">
          <div>
            <dt>{{ t.kontrola ? 'Vsazeno' : 'Cena tiketu' }}</dt>
            <dd>{{ v.vsazenoKc === null ? 'Neznámá' : formatujKc(v.vsazenoKc) }}</dd>
          </div>
          <!-- Semafor jako v seznamu tiketů; čekající tiket má místo částek „--- Kč“. -->
          @if (cekani()) {
            <div><dt>Výhra</dt><dd class="semafor-nehotovy">--- Kč</dd></div>
            <div><dt>Bilance</dt><dd class="semafor-nehotovy">--- Kč</dd></div>
          } @else {
            <div>
              <dt>Výhra</dt>
              <dd [class]="'semafor-' + semaforVyhry(v.celkemKc, jisty())">{{ formatujKc(v.celkemKc) }}@if (!v.soucetJisty) { * }</dd>
            </div>
            <div>
              <dt>Bilance</dt>
              <dd [class]="'semafor-' + semaforBilance(v.celkemKc, v.bilanceKc, jisty())">{{ v.bilanceKc === null ? 'Nelze určit' : (v.bilanceKc > 0 ? '+' : '') + formatujKc(v.bilanceKc) }}</dd>
            </div>
          }
        </dl>
        @if (!cekani() && v.hornyOdhad) {
          <!-- Horní odhad nesmí vypadat jako známá částka (review 1.2.1, bod 19). -->
          <p class="info horni-odhad">
            Potvrzeno {{ formatujKc(v.potvrzenoKc) }}{{ clenu() > 1 ? ', na jednoho ' + formatujKc(v.potvrzenoKc / clenu()) : '' }}.
            Výhra v I. pořadí Extra 6 se dělí, když ho trefí víc než dva — uvedená částka je nejvyšší možná.
          </p>
        }
        @if (clenu() > 1) {
          <!-- Podíl jednoho člena skupiny: vklad, výhra a bilance dělené počtem členů. -->
          <dl class="souhrn-tiketu na-jednoho" data-test="na-jednoho" [attr.aria-label]="'Na jednoho z ' + clenu() + ' členů'">
            <div>
              <dt>Vklad na jednoho</dt>
              <dd>{{ v.vsazenoKc === null ? 'Neznámý' : formatujKc(v.vsazenoKc / clenu()) }}</dd>
            </div>
            @if (cekani()) {
              <div><dt>Výhra na jednoho</dt><dd class="semafor-nehotovy">--- Kč</dd></div>
              <div><dt>Bilance na jednoho</dt><dd class="semafor-nehotovy">--- Kč</dd></div>
            } @else {
              <div>
                <dt>Výhra na jednoho</dt>
                <dd>{{ formatujKc(v.celkemKc / clenu()) }}@if (!v.soucetJisty) { * }</dd>
              </div>
              <div>
                <dt>Bilance na jednoho</dt>
                <dd [class]="'semafor-' + semaforBilance(v.celkemKc, v.bilanceKc, jisty())">{{ v.bilanceKc === null ? 'Nelze určit' : (v.bilanceKc > 0 ? '+' : '') + formatujKc(v.bilanceKc / clenu()) }}</dd>
              </div>
            }
          </dl>
        }
      </ng-template>
      @if (vysledek(); as v) {
        <!--
          Série tiketů: další rovnou bez návratu do nabídky, po kontrole bez uložení i po uložení
          nově přidaného. Tiket jen ke kontrole se odchodem zapomene (onDestroy); replaceUrl drží
          historii mělkou, takže „zpět“ vede vždy na Přidat tiket, resp. na seznam.
        -->
        <ng-template #dalsiTiket let-serie>
          <div class="dalsi-tiket">
            <p>Máš další tiket?</p>
            @if (naZarizeni) {
              <a class="hlavni" routerLink="/sken-cisel" [queryParams]="serie" replaceUrl>Vyfotit další tiket</a>
              <p class="tlumene">
                <a routerLink="/z-obrazku" [queryParams]="serie" replaceUrl>z obrázku</a> ·
                <a routerLink="/tiket/novy" [queryParams]="serie" replaceUrl>zadat ručně</a>
              </p>
            } @else {
              <a class="hlavni" routerLink="/tiket/novy" [queryParams]="serie" replaceUrl>Zadat další tiket ručně</a>
            }
          </div>
        </ng-template>
        @if (!docasny()) {
          <ng-container *ngTemplateOutlet="souhrn; context: { $implicit: v }" />
          @if (pridany()) {
            <ng-container *ngTemplateOutlet="dalsiTiket; context: { $implicit: {} }" />
          }
        }
        @if (docasny()) {
          <ng-container *ngTemplateOutlet="dalsiTiket; context: { $implicit: serie }" />
          <div class="zapomenuti" role="status">
            <p>Tiket není uložený. Odchodem z této obrazovky se tiket i vsazená čísla odstraní.</p>
            @if (chybaAkce(); as chyba) { <p id="chyba-akce" class="chyba" role="alert">{{ chyba }}</p> }
            @if (!web) {
              <button type="button" [disabled]="uklada()" (click)="ulozDocasny()">Přesto uložit mezi mé tikety</button>
            }
          </div>
        }

        <p class="tlumene">
          @if (t.kontrola) {
            @if (t.kontrola.cenaZaSlosovaniKc !== null) {
              {{ pocetSlosovani(v.slosovani.length) }} × {{ formatujKc(t.kontrola.cenaZaSlosovaniKc) }} za slosování.
            } @else { Cena podle ceníku platného pro jednotlivá slosování. }
          } @else { {{ t.cenaKc === null ? 'Cena podle ceníku.' : 'Cena z tiketu nebo ručně upravená.' }} }
          @if (v.vsazenoKc === null && !cekani()) { Cena není známá, bilanci nelze spočítat. }
        </p>
        @if (cekani(); as c) {
          @if (c.duvod === 'pred-slosovanim') {
            <p class="info cekani">
              Tiket zatím nebyl slosován — {{ t.kontrola ? 'kontrola začíná' : 'první slosování je' }}
              {{ formatujDatum(c.od) }}. Výhru a bilanci uvidíš po slosování, až si stáhneš výsledky.
            </p>
          } @else {
            <p class="varovani cekani">
              Slosování {{ t.kontrola ? 'od' : 'z' }} {{ formatujDatum(c.od) }} už proběhlo, ale výsledky
              v aplikaci zatím nejsou. <a routerLink="/import">Aktualizovat výsledky</a>.
            </p>
          }
        } @else if (!v.soucetJisty) { <p class="info">Průběžný výsledek: výhra ani bilance nejsou konečné.</p> }
        <!-- Duplicity z doby před kontrolou při ukládání; nové se uložit nedají. -->
        @for (p of prekryvyTiketu(); track p.tiketId) {
          <p class="varovani duplicita">
            <b>Duplicitní tiket.</b> Stejné sloupce na {{ pocetSlosovani(p.data.length) }} má i
            <a [routerLink]="['/tiket', p.tiketId]">{{ popisJinehoTiketu(p.tiketId) }}</a>.
            Výhry i vsazené částky těch slosování se v přehledu počítají dvakrát — jeden z tiketů smaž.
          </p>
        }
        @if (!t.kontrola && t.cenaKc !== null && rozpisCeny(); as r) {
          @if (t.cenaKc !== r.celkemKc) {
            <div class="varovani nesouhlas-ceny">
              <p>Cena tiketu {{ formatujKc(t.cenaKc) }} nesedí s ceníkem: {{ popisRozpisuCeny(t.hra, r) }}.
                Zkontroluj počet sloupců, {{ nazevDoplnkoveHry(t.hra) }} a počet slosování
                ({{ pocetSlosovani(t.slosovani.pocet) }}) proti papíru. Dokud to neopravíš, počítá se
                s cenou {{ formatujKc(t.cenaKc) }}.
                @if (pocetPodleCeny(); as n) { <b>Cena vychází na {{ pocetSlosovani(n) }} — počet slosování byl nejspíš přečtený špatně. Tiket smaž a naskenuj znovu.</b> }</p>
              <div class="tlacitka">
                <button type="button" [disabled]="uklada()" (click)="pouzijCenik()">Použít cenu podle ceníku</button>
                <button type="button" [disabled]="uklada()" (click)="zacniUpravuCeny()">Upravit cenu</button>
              </div>
            </div>
          }
        }

        @if (!cekani()) {
          @if (v.pokracuje) {
            <p class="info">
              Zkontrolováno {{ pocetSlosovani(v.slosovani.length) }}.
              Kontroluje se dál s každým dalším staženým slosováním.
            </p>
          }


          @if (v.chybejicichSlosovani > 0) {
            <p class="varovani">
              Chybí výsledky {{ v.chybejicichSlosovani }} slosování, takže tohle není konečná
              částka. <a routerLink="/import">Aktualizovat výsledky</a>.
            </p>
          }
        }

        <!--
          Tiket na jedno slosování nemá co skládat: vsazená čísla i detail slosování jsou rovnou
          vidět bez rámečků. Rámeček a historie mají smysl až u víc slosování.
        -->
        @if (jedineSlosovani()) {
          @if (cekani()) {
            <h3>Vsazená čísla</h3>
            <ng-container *ngTemplateOutlet="vsazenaCisla; context: { $implicit: t }" />
          } @else if (v.slosovani[0]; as slosovani) {
            <h3>Slosování {{ formatujDatum(slosovani.datum) }}{{ denSlosovani(slosovani) }}</h3>
            <ng-container *ngTemplateOutlet="sekce; context: { $implicit: slosovani }" />
          }
        } @else {
          <details class="obsah-tiketu">
            <summary>Vsazená čísla · {{ pocetSloupcu(t.sloupce.length) }}</summary>
            <ng-container *ngTemplateOutlet="vsazenaCisla; context: { $implicit: t }" />
          </details>
        }
        @if (!cekani() && !jedineSlosovani()) {
          <h3>Historie slosování</h3>
          <div class="prepinace" aria-label="Filtr historie">
            <button type="button" [attr.aria-pressed]="filtrHistorie() === 'vsechna'" (click)="zmenFiltr('vsechna')">Všechna</button>
            <button type="button" [attr.aria-pressed]="filtrHistorie() === 'vyherni'" (click)="zmenFiltr('vyherni')">Výherní</button>
            <button type="button" [attr.aria-pressed]="filtrHistorie() === 'neuplna'" (click)="zmenFiltr('neuplna')">Neúplná</button>
          </div>
          <p class="tlumene">Zobrazeno {{ zobrazenaSlosovani().length }} z {{ historie().length }} slosování.</p>
          @for (slosovani of zobrazenaSlosovani(); track slosovani.datum) {
            <!-- Karta jako v seznamu tiketů: datum, částka v barvě semaforu, neúplné s rámečkem důrazu. -->
            <details class="historie-radek" [class.nehotovy]="neuplne(slosovani)">
              <summary>
                <span class="datum">{{ formatujDatum(slosovani.datum) }}{{ denSlosovani(slosovani) }}</span>
                <span class="castka" [class]="'semafor-' + semaforVyhry(slosovani.celkemKc, !neuplne(slosovani))">{{ formatujKc(slosovani.celkemKc) }}</span>
                @if (neuplne(slosovani)) { <small>Neúplné vyhodnocení</small> }
              </summary>
              <ng-container *ngTemplateOutlet="sekce; context: { $implicit: slosovani }" />
            </details>
          } @empty { <p class="tlumene">Tomuto filtru zatím neodpovídá žádné slosování.</p> }
          @if (zobrazenaSlosovani().length < historie().length) {
            <button type="button" class="rozbalit" (click)="limitHistorie.update(dalsiStrana)">Načíst dalších 20</button>
          }
        }
        @if (!cekani() && !v.soucetJisty) {
          <p class="poznamka">* Součet není úplný — viz poznámky výše.</p>
        }
      }

      <!-- Řádek sloupce vypadá stejně před slosováním i po něm; po něm přibudou jen shody a pořadí. -->
      <ng-template #radkySloupcu let-radky let-vsazene="vsazene">
        <ol class="sloupce" [class.vsazene]="vsazene">
          @for (radek of radky; track radek.index) {
            <li>
              <span class="sloupec-cislo" [attr.aria-label]="'Sloupec ' + (radek.index + 1)">{{ radek.index + 1 }}</span>
              <div class="obsah-sloupce">
                <span class="kulicky">
                  @for (c of radek.cisla; track $index) {
                    <span class="kulicka" [class.shoda]="c.shoda">{{ c.hodnota }}</span>
                  }
                </span>
                @if (radek.druheOsudi.length > 0) {
                  <span class="kulicky druhe-osudi">
                    @for (c of radek.druheOsudi; track $index) {
                      <span class="kulicka" [class.shoda]="c.shoda">{{ c.hodnota }}</span>
                    }
                  </span>
                }
                @if (radek.popis !== null) { <span class="poradi">{{ radek.popis }}</span> }
              </div>
            </li>
          }
        </ol>
      </ng-template>

      <ng-template #vsazenaCisla let-t>
        <ng-container *ngTemplateOutlet="radkySloupcu; context: { $implicit: vsazeneRadky(t), vsazene: true }" />
        @if (t.kodDoplnkoveHry) { <p>{{ nazevDoplnkoveHry(t.hra) }}: {{ t.kodDoplnkoveHry }}</p> }
      </ng-template>

      <ng-template #sekce let-slosovani>
        <section>


          <!--
            Vsazená čísla se zvýrazněnými shodami. Bez nich se nedá zkontrolovat, jestli
            aplikace tiket přečetla správně — a právě to je u naOCRovaného tiketu potřeba.
            Sportka losuje dva tahy, každý má vlastní shody i pořadí, proto zvlášť.
          -->
          @for (skupina of sloupceKZobrazeni(slosovani); track skupina.tah) {
          @if (skupina.tah !== null) { <h3>{{ skupina.tah }}. tah</h3> }
          <ng-container *ngTemplateOutlet="radkySloupcu; context: { $implicit: skupina.radky }" />
          }

          @if (doplnkovaKZobrazeni(slosovani); as d) {
            <div class="doplnkova">
              <span class="nazev">{{ d.nazev }}</span>
              <span class="kulicky">
                @for (c of d.tvoje; track $index) {
                  <span class="kulicka" [class.shoda]="c.shoda">{{ c.hodnota }}</span>
                }
              </span>
              @if (d.vylosovane) {
                <span class="tazene">vylosováno {{ d.vylosovane }}</span>
              }
              @if (d.sousedni) {
                <span class="tazene">koncové číslo o jednu vedle</span>
              }
              @if (slosovani.cekaNaDoplnkovouHru) {
                <span class="tazene">čeká na výsledek {{ d.nazev }}</span>
              }
            </div>
          }

          @if (slosovani.vyhry.length === 0 && slosovani.cekaNaDoplnkovouHru) {
            <p class="bez-vyhry">Zatím bez výhry, výsledek {{ doplnkovaKZobrazeni(slosovani)?.nazev }} ještě není.</p>
          } @else if (slosovani.vyhry.length === 0) {
            <p class="bez-vyhry">Bez výhry.</p>
          } @else {
            <ul class="vyhry">
              @for (vyhra of slosovani.vyhry; track $index) {
                <li>
                  <span>{{ popisVyhry(vyhra) }}</span>
                  <span class="castka">
                    {{ vyhra.castkaKc === null ? '?' : vyhra.castkaKc + ' Kč' }}
                  </span>
                  @if (vyhra.vyhrada) {
                    <small class="vyhrada">{{ popisVyhrady(vyhra.vyhrada) }}</small>
                  }
                </li>
              }
            </ul>
          }

          @if (tahySlosovani().get(slosovani.datum); as z) {
            <details class="tabulka-vyher">
              <summary>Tabulka výher</summary>
              <app-vyhry-tahu [tah]="z" [cisla]="true" />
            </details>
          }
        </section>
      </ng-template>

      <!--
        Úprava rozsahu kontroly. Virtuální tiket bez konce jde ukončit k datu, kdy se přestalo
        sázet; ukončený zase pustit dál. Rozsah jde změnit i u papírového tiketu.
      -->
      <ng-template #upravaRozsahu let-t>
        @switch (uprava()) {
          @case ('ukonceni') {
            <div class="uprava">
              <label>Poslední kontrolované slosování
                <input type="date" [value]="upravaDo()" aria-describedby="chyby-rozsahu" [attr.aria-invalid]="problemyUpravy().length > 0" (input)="upravaDo.set($any($event.target).value)" />
              </label>
              <div id="chyby-rozsahu" aria-live="polite">
              @for (problem of problemyUpravy(); track problem.cesta + problem.kod) {
                <p class="chyba">{{ problem.zprava }}</p>
              }
              </div>
              <div class="tlacitka">
                <button type="button" class="hlavni" [disabled]="uklada()" (click)="ulozRozsah()">Ukončit</button>
                <button type="button" (click)="uprava.set('zadna')">Zpět</button>
              </div>
            </div>
          }
          @case ('rozsah') {
            <div class="uprava">
              <div class="dvojice">
                <label>Od
                  <input type="date" [value]="upravaOd()" aria-describedby="chyby-rozsahu" [attr.aria-invalid]="problemyUpravy().length > 0" (input)="upravaOd.set($any($event.target).value)" />
                </label>
                <label>Do (prázdné = bez konce)
                  <input type="date" [value]="upravaDo()" aria-describedby="chyby-rozsahu" [attr.aria-invalid]="problemyUpravy().length > 0" (input)="upravaDo.set($any($event.target).value)" />
                </label>
              </div>
              @if (upravenyTiket()?.kontrola) {
                <label>Cena za jedno slosování v Kč (prázdné = podle ceníku)
                  <input type="number" min="0" step="any" inputmode="decimal"
                    [value]="upravaCena()" aria-describedby="chyby-rozsahu" [attr.aria-invalid]="problemyUpravy().length > 0" (input)="upravaCena.set($any($event.target).value)" />
                </label>
              } @else {
                <p class="tazene">Rozsah odpovídá tiketu — tiket se kontroluje podle papíru.</p>
              }
              <div id="chyby-rozsahu" aria-live="polite">
              @for (problem of problemyUpravy(); track problem.cesta + problem.kod) {
                <p class="chyba">{{ problem.zprava }}</p>
              }
              </div>
              <div class="tlacitka">
                <button type="button" class="hlavni" [disabled]="uklada()" (click)="ulozRozsah()">Uložit rozsah</button>
                @if (t.kontrola) {
                  <button type="button" (click)="podleTiketu()">Podle tiketu</button>
                }
                <button type="button" (click)="uprava.set('zadna')">Zpět</button>
              </div>
            </div>
          }
        }
      </ng-template>

      <details>
        <summary>{{ t.kontrola ? 'Původní tiket a údaje' : 'Údaje o tiketu' }}</summary>
        <p>{{ pocetSlosovani(t.slosovani.pocet) }} od {{ formatujDatum(t.slosovani.prvni) }} · Cena papírového tiketu: {{ t.cenaKc === null ? 'Neznámá' : formatujKc(t.cenaKc) }}</p>
      <dl class="puvod">
        @if (serioveCislo(); as cislo) {
          <dt>Sériové číslo z čárového kódu</dt>
          <dd class="serie">{{ cislo }}</dd>
        }
        <dt>Přidáno</dt>
        <dd>{{ formatujDatumCas(t.vlozeno) }}</dd>
      </dl>

      <p class="overeni">
        Čísla si můžeš ověřit na
        <a [href]="odkazNaVysledky()" target="_blank" rel="noopener noreferrer">stránkách Allwyn</a>.
        Odkaz otevře prohlížeč; aplikace sama na stránky Allwyn nechodí a nic jim neposílá.
      </p>

      </details>
      <app-dialog #dialogMazani nadpis="Smazat tiket" [pracuje]="uklada()">
        @if (chybaAkce(); as chyba) { <p role="alert" class="chyba-akce">{{ chyba }}</p> }
        <p id="potvrzeni-text">Opravdu smazat tenhle tiket? Vrátit to nepůjde.</p>
        <div>
          <button type="button" class="smazat" [disabled]="uklada()" (click)="smaz()">Ano, smazat</button>
          <button type="button" autofocus [disabled]="uklada()" (click)="ponechat()">Ponechat</button>
        </div>
      </app-dialog>
    } @else if (docasny()) {
      <a class="zpet" [routerLink]="web ? '/tiket/novy' : '/pridat'">← {{ web ? 'Nová kontrola' : 'Přidat tiket' }}</a>
      <p>Tiket z kontroly bez uložení už byl zapomenut.</p>
    } @else {
      <p>Tiket nenalezen.</p>
    }
  `,
  styles: `
    .nabidka-akci { display: grid; gap: .5rem; }
    .nabidka-akci button { text-align: left; }
    .historie-radek { border-radius: .85rem; padding: 0 .75rem; }
    .historie-radek.nehotovy { border-color: var(--barva-duraz); }
    .historie-radek summary {
      display: grid; grid-template-columns: 1fr auto; gap: .15rem 1rem; padding: .75rem .25rem; list-style: none;
    }
    .historie-radek summary::-webkit-details-marker { display: none; }
    .historie-radek summary .castka { text-align: right; }
    .historie-radek summary small { grid-column: 1 / -1; font-size: .8rem; font-weight: 400; color: var(--barva-text-tlumeny); }
    /* Jediné slosování má nadpis rovnou nad sebou, bez mezery jako mezi kartami. */
    h3 + section { margin-top: 0; }

    h2 { overflow-wrap: anywhere; }
    .popis { color: var(--barva-text-tlumeny); font-size: 0.85rem; }
    .stitek {
      margin-left: 0.4rem; padding: 0.05rem 0.45rem; border: 1px solid var(--barva-duraz);
      border-radius: 999px; color: var(--barva-duraz); font-size: 0.7rem; font-weight: 600;
      text-transform: uppercase; letter-spacing: 0.05em; vertical-align: middle;
    }
    .info {
      padding: 0.6rem 0.75rem; background: var(--barva-plocha);
      border-left: 3px solid var(--barva-ok); font-size: 0.85rem;
    }
    .uprava {
      display: grid; gap: 0.6rem; margin: 0.75rem 0; padding: 0.75rem;
      border: 1px solid var(--barva-ram); border-radius: 4px;
    }
    .uprava label { display: block; font-size: 0.85rem; }
    .uprava input {
      width: 100%; padding: 0.45rem; margin-top: 0.2rem;
      border: 1px solid var(--barva-ram); border-radius: 4px;
      background: var(--barva-plocha); color: inherit; font: inherit;
    }
    .dvojice { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
    @media (max-width: 480px) { .dvojice { grid-template-columns: minmax(0, 1fr); } }
    .chyba { margin: 0; color: var(--barva-chyba); font-size: 0.85rem; }
    .tlacitka { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.5rem 0; }
    .rozbalit { margin-top: 1.25rem; width: 100%; }
    .varovani {
      padding: 0.6rem 0.75rem; background: var(--barva-plocha);
      border-left: 3px solid var(--barva-duraz); font-size: 0.85rem;
    }
    section { margin-top: 1.25rem; }
    h3 { margin: 0 0 0.35rem; font-size: 0.95rem; }
    .bez-vyhry { margin: 0; color: var(--barva-text-tlumeny); font-size: 0.85rem; }
    .sloupce { list-style: none; margin: 0 0 0.75rem; padding: 0; }
    .sloupce li {
      display: flex; align-items: flex-start; gap: 0.5rem;
      padding: 0.3rem 0; border-bottom: 1px solid var(--barva-ram);
    }
    /* Co se nevejde na řádek, zalomí se pod čísla, ne pod číslo sloupce. */
    .obsah-sloupce {
      flex: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem;
    }
    .kulicka.shoda { background: var(--barva-duraz); color: var(--barva-pozadi); font-weight: 600; }
    /* Číslo sloupce nesmí vypadat jako vsazené číslo: menší, tlumené, bez dlaždice, za čarou. */
    .sloupec-cislo {
      flex: none; min-width: 1.4rem; padding: 0.2rem 0.5rem 0.2rem 0;
      border-right: 1px solid var(--barva-ram);
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .poradi { margin-left: auto; font-size: 0.8rem; color: var(--barva-text-tlumeny); }
    .doplnkova {
      display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 0.6rem;
      margin-bottom: 0.75rem; padding-bottom: 0.5rem;
      border-bottom: 1px solid var(--barva-ram);
    }
    .doplnkova .nazev { font-size: 0.85rem; color: var(--barva-text-tlumeny); }
    .sloupec-cislo, .tazene, .vyhrada { font-size: 0.75rem; color: var(--barva-text-tlumeny); }
    .vyhry { list-style: none; margin: 0; padding: 0; }
    .vyhry li {
      display: grid; grid-template-columns: 1fr auto; gap: 0 1rem;
      padding: 0.35rem 0; border-bottom: 1px solid var(--barva-ram);
    }
    .castka { font-variant-numeric: tabular-nums; }
    .tabulka-vyher { margin-top: .75rem; }
    .vyhrada { grid-column: 1 / -1; }
    .poznamka { font-size: 0.8rem; color: var(--barva-text-tlumeny); }
    .serie { font-family: ui-monospace, monospace; letter-spacing: 0.04em; }
    .puvod {
      margin: 1.75rem 0 0; padding-top: 0.75rem;
      border-top: 1px solid var(--barva-ram); font-size: 0.8rem;
    }
    .puvod dt { color: var(--barva-text-tlumeny); }
    .puvod dd { margin: 0 0 0.5rem; }
    .overeni {
      margin-top: 1.5rem; font-size: 0.8rem; color: var(--barva-text-tlumeny);
    }
    .smazat { color: var(--barva-chyba); }
    .zapomenuti {
      display: grid; gap: 0.5rem; padding: 0.6rem 0.75rem; background: var(--barva-plocha);
      border-left: 3px solid var(--barva-duraz); font-size: 0.85rem; line-height: 1.5;
    }
    .zapomenuti p { margin: 0; }
    /* Pozadí obrazovky, jinak obrysové tlačítko na ploše upozornění splývá s textem. */
    .zapomenuti button { background: var(--barva-pozadi); }
    .dalsi-tiket {
      display: grid; gap: 0.5rem; margin: 1rem 0; padding: 0.75rem;
      border: 1px solid var(--barva-ram); border-radius: 0.85rem;
    }
    .dalsi-tiket p { margin: 0; }
    .dalsi-tiket .hlavni {
      display: block; padding: 0.85rem 1rem; border: 1px solid transparent; border-radius: 0.65rem;
      background: var(--barva-duraz); color: var(--barva-pozadi);
      text-align: center; text-decoration: none; font-weight: 600;
    }
  `,
})
export class Detail {
  readonly id = input('');
  /** Tiket zadaný jen ke kontrole (trasa `/kontrola`): drží ho `DocasnyTiket`, ne úložiště. */
  readonly docasny = input(false);
  /**
   * Tiket právě přidaný z formuláře nebo z kontroly bez uložení (`?pridany=1`): detail nabídne
   * další tiket. Při pozdějším otevření ze seznamu parametr chybí a nabídka se neukáže.
   */
  readonly pridany = input(false, { transform: booleanAttribute });

  protected readonly stav = inject(Stav);
  private readonly router = inject(Router);
  private readonly docasnyTiket = inject(DocasnyTiket);
  protected readonly naZarizeni = maTrvaleUloziste();
  /** Webová verze nic neukládá (`rezim.ts`). */
  protected readonly web = WEB;
  /** Příznak série kontrol bez uložení pro další tiket; formulář podle něj předvybere volbu. */
  protected readonly serie = { kontrola: '1' };

  protected readonly tiket = computed(() =>
    this.docasny()
      ? (this.docasnyTiket.tiket() ?? undefined)
      : this.stav.tikety().find((t) => t.id === this.id()),
  );

  /**
   * Potvrzení mazání. HTML `<dialog>` je modál uvnitř webview: neblokuje ho jako `window.confirm`
   * a na rozdíl od nativního dialogu (samostatné okno) ho kryje FLAG_SECURE aktivity.
   */
  private readonly dialogMazani = viewChild<Dialog>('dialogMazani');
  private readonly nabidkaAkci = viewChild<Dialog>('nabidkaAkci');
  protected readonly dialogy = inject(Dialogy);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly formatujDatum = formatujDatum;
  protected readonly formatujDatumCas = formatujDatumCas;
  protected readonly formatujKc = formatujKc;
  protected readonly pocetSlosovani = pocetSlosovani;
  protected readonly popisRozpisuCeny = popisRozpisuCeny;
  protected readonly popisRozsahuKontroly = popisRozsahuKontroly;
  protected readonly nazevHry = nazevHry;
  protected readonly nazevDoplnkoveHry = nazevDoplnkoveHry;
  protected readonly popisDnuSlosovani = popisDnuSlosovani;
  protected readonly pocetSloupcu = pocetSloupcu;

  /**
   * Sériové číslo tiketu, pokud pochází z čárového kódu.
   *
   * Ručně zadaný tiket má vyrobené id, které uživateli nic neřekne, tak se nezobrazuje.
   * Číslo klubové karty tu není a být nemůže — do modelu se nikdy nedostane.
   */
  protected readonly serioveCislo = computed(() => {
    const id = this.tiket()?.id ?? '';
    return /^\d{20}$/.test(id) ? id : null;
  });

  protected readonly odkazNaVysledky = computed(
    () => `https://www.allwyn.cz/loterie/${this.tiket()?.hra ?? 'eurojackpot'}/kontrola-a-vysledky`,
  );

  protected denSlosovani(slosovani: VysledekSlosovani): string {
    const hra = this.tiket()?.hra;
    const tah = this.stav.tahy().find((t) => t.datum === slosovani.datum && t.hra === hra);
    return tah === undefined ? '' : ` (${nazevDne(tah.den)})`;
  }

  /** Tiket na jediné slosování — papír na jedno, nebo virtuální s rozsahem na jeden den. */
  protected readonly jedineSlosovani = computed(() => {
    const t = this.tiket();
    if (t === undefined) return false;
    return t.kontrola ? t.kontrola.do === t.kontrola.od : t.slosovani.pocet === 1;
  });

  protected readonly vysledek = computed<VysledekTiketu | null>(() => {
    if (!this.docasny()) return this.stav.vysledky().get(this.id()) ?? null;
    const t = this.tiket();
    return t === undefined ? null : this.stav.vyhodnot(t);
  });

  /** Tiket bez jediného vyhodnoceného slosování — místo nulové výhry a záporné bilance se čeká. */
  protected readonly cekani = computed(() => {
    const t = this.tiket(), v = this.vysledek();
    return t === undefined || v === null ? null : cekaniNaSlosovani(t, v, dnesniDatum(this.stav.ted()));
  });

  /** Dosavadní výsledek je konečný — rozhoduje o barvě částek stejně jako v seznamu. */
  protected readonly jisty = computed(() => { const v = this.vysledek(); return v !== null && dosudJisty(v); });
  protected readonly semaforVyhry = semaforVyhry;
  protected readonly semaforBilance = semaforBilance;

  // Neuložený tiket se do přehledu nezapočítá, takže se ani nic nezapočte dvakrát.
  protected readonly prekryvyTiketu = computed(() => (this.docasny() ? [] : (this.stav.prekryvy().get(this.id()) ?? [])));

  protected readonly filtrHistorie = linkedSignal<FiltrHistorie>(() => { this.id(); return 'vsechna'; });
  protected readonly limitHistorie = linkedSignal(() => { this.id(); return 20; });
  protected readonly historie = computed(() => historieTiketu(this.vysledek()?.slosovani ?? [], this.filtrHistorie()));
  protected readonly zobrazenaSlosovani = computed(() => this.historie().slice(0, this.limitHistorie()));
  protected readonly dalsiStrana = (n: number) => n + 20;
  /** Vylosovaná čísla a tabulky výher jen pro zobrazená slosování, podle data. */
  protected readonly tahySlosovani = computed(() => {
    const hra = this.tiket()?.hra;
    const tahy = new Map<string, ZobrazenyTah>();
    for (const s of this.zobrazenaSlosovani()) {
      const tah = this.stav.tahy().find((t) => t.datum === s.datum && t.hra === hra);
      if (tah !== undefined) tahy.set(s.datum, zobrazTah(tah, this.stav.sazby(), this.stav.sazbyEurosance()));
    }
    return tahy;
  });
  protected readonly neuplne = neuplneSlosovani;
  protected zmenFiltr(filtr: FiltrHistorie): void {
    this.filtrHistorie.set(filtr);
    this.limitHistorie.set(20);
  }
  protected readonly novyNazev = signal('');
  protected readonly noviClenove = signal('');
  /** Počet členů skupiny tiketu; 1 = sázím sám. */
  protected readonly clenu = computed(() => { const t = this.tiket(); return t ? clenuTiketu(t) : 1; });

  protected zacniUpravuNazvu(): void {
    this.novyNazev.set(this.tiket()?.nazev ?? '');
    this.noviClenove.set(String(this.tiket()?.clenu ?? ''));
    this.uprava.set('nazev');
  }

  protected async ulozNazev(e: Event): Promise<void> {
    e.preventDefault();
    const t = this.tiket();
    if (!t) return;
    const clenu = Number(this.noviClenove());
    const { clenu: _stary, ...bezClenu } = t;
    const upraveny: Tiket = { ...bezClenu, nazev: this.novyNazev(), ...(platnyPocetClenu(clenu) ? { clenu } : {}) };
    if (await this.provedAkci(() => this.stav.ulozTiket(upraveny))) {
      // Výchozí počet skupiny se mění jen vědomou změnou pole; oprava názvu ho nesmí přepsat
      // historickou hodnotou tohoto tiketu.
      if (upraveny.clenu !== t.clenu) {
        const ulozeny = this.stav.tikety().find(x => x.id === t.id);
        try { await this.stav.ulozSkupinu(ulozeny?.nazev, ulozeny?.clenu); } catch { /* jen se nepředvyplní */ }
      }
      this.uprava.set('zadna');
      this.zpravaAkce.set('Název a skupina byly uloženy.');
    }
  }

  protected readonly novaCena = signal('');
  protected readonly rozpisCeny = computed(() => {
    const t = this.tiket();
    return t ? rozpisCenyTiketu(t, this.stav.ceny()) : null;
  });

  /**
   * Týž rozpis přepočtený na jedno slosování. Virtuální tiket se zadává cenou za slosování,
   * takže rozpis za celý papír by mluvil o jiné veličině, než je v poli nad ním.
   */
  /** Na kolik slosování uložená cena vychází, když ne na to z tiketu. */
  protected readonly pocetPodleCeny = computed(() => {
    const t = this.tiket();
    return t && !t.kontrola && t.cenaKc !== null ? pocetSlosovaniPodleCeny(t, t.cenaKc, this.stav.ceny()) : null;
  });

  protected readonly rozpisZaSlosovani = computed(() => {
    const r = this.rozpisCeny();
    return r === null ? null : { ...r, slosovani: 1, celkemKc: r.sloupcu * r.sloupecKc + (r.doplnkovaHraKc ?? 0) };
  });
  protected readonly uklada = signal(false);
  protected readonly chybaAkce = signal<string | null>(null);
  protected readonly zpravaAkce = signal<string | null>(null);
  protected readonly vratitelnyArchiv = signal<boolean | null>(null);

  constructor() {
    // Potvrzujeme jen stav při příchodu, nikoli nová slosování přibývající během čtení detailu.
    effect(() => {
      const id = this.id();
      if (this.docasny() || !this.stav.nacteno()) return;
      untracked(() => {
        const ids = this.stav.oznameni.neprectene().filter(p => p.tiketId === id).map(p => p.id);
        if (ids.length > 0) void this.stav.oznameni.potvrdit(ids);
      });
    });
    effect(() => {
      const uprava = this.uprava();
      this.dialogy.upravuje.set(uprava !== 'zadna' || this.uklada());
      if (uprava !== 'zadna') requestAnimationFrame(() => {
        if (!this.element.nativeElement.isConnected) return;
        this.element.nativeElement.querySelector<HTMLElement>('.uprava input, .uprava select')?.focus();
      });
    });
    effect(() => {
      this.id();
      this.uprava.set('zadna');
      this.vratitelnyArchiv.set(null);
      this.zpravaAkce.set(null);
      this.chybaAkce.set(null);
    });
    // Odchodem z výsledku — zpět, spodní nabídkou i odkazem — se tiket jen ke kontrole zapomene.
    inject(DestroyRef).onDestroy(() => {
      this.dialogy.upravuje.set(false);
      if (this.docasny()) this.docasnyTiket.zapomen();
    });
  }

  /** Uživatel si to rozmyslel: tiket z kontroly uloží a přejde na jeho běžný detail. */
  protected async ulozDocasny(): Promise<void> {
    const t = this.tiket();
    if (!t) return;
    if (await this.provedAkci(() => this.stav.ulozTiket(t, { zdeditClenu: true }))) {
      this.docasnyTiket.zapomen();
      await this.router.navigate(['/tiket', t.id], { queryParams: { pridany: '1' }, replaceUrl: true });
    }
  }

  protected zavriAkce(e: Event): void {
    if ((e.target as HTMLElement).closest('button')) this.nabidkaAkci()?.zavri();
  }

  /**
   * Chyba ukládání zůstane viditelná; oznámení úspěchu až po zápisu. Hlášku i nabídku vrácení
   * maže hned na začátku, aby po neúspěchu nezůstala svítit vedle chyby z minulé akce.
   */
  private async provedAkci(akce: () => Promise<void>): Promise<boolean> {
    if (this.uklada()) return false;
    this.uklada.set(true);
    this.chybaAkce.set(null);
    this.zpravaAkce.set(null);
    this.vratitelnyArchiv.set(null);
    const id = this.id();
    try {
      await akce();
      if (id !== this.id()) return false;
      return true;
    }
    catch (chyba) {
      this.chybaAkce.set(chyba instanceof DuplicitniTiket
        ? 'Změna se neuložila: na některá z těch slosování už stejné sloupce kontroluje jiný tiket a výhry by se počítaly dvakrát.'
        : 'Změnu se nepodařilo uložit. Zkus to znovu.');
      return false;
    }
    finally {
      this.uklada.set(false);
      requestAnimationFrame(() => {
        if (this.dialogy.otevreny()) return;
        const zprava = this.element.nativeElement.querySelector<HTMLElement>('.chyba-akce, .zprava-akce');
        zprava?.scrollIntoView?.({ block: 'nearest' });
      });
    }
  }

  protected async archivuj(): Promise<void> {
    const t = this.tiket();
    if (!t) return;
    if (await this.provedAkci(() => this.stav.ulozTiket({ ...t, archivovany: !t.archivovany }))) {
      this.vratitelnyArchiv.set(!!t.archivovany);
      this.zpravaAkce.set(t.archivovany ? 'Tiket byl vrácen mezi aktuální.' : 'Tiket byl přesunut do archivu.');
    }
  }

  protected async vratArchiv(): Promise<void> {
    const t = this.tiket(), archivovany = this.vratitelnyArchiv();
    if (!t || archivovany === null) return;
    if (await this.provedAkci(() => this.stav.ulozTiket({ ...t, archivovany }))) this.zpravaAkce.set('Přesun byl vrácen.');
  }

  /** Zahodí uloženou cenu; tiket se pak počítá podle ceníku. */
  protected async pouzijCenik(): Promise<void> {
    const t = this.tiket();
    if (!t) return;
    if (await this.provedAkci(() => this.stav.ulozTiket(sUpravenouCenou(t, '')))) {
      this.zpravaAkce.set('Cena se teď počítá podle ceníku.');
    }
  }

  /** Název druhého tiketu z duplicity, jinak hra a termín. */
  protected popisJinehoTiketu(id: string): string {
    const jiny = this.stav.tikety().find((x) => x.id === id);
    if (!jiny) return 'jiný tiket';
    return jiny.nazev || `${nazevHry(jiny.hra)} ${popisTerminu(jiny, this.stav.tahy(), this.stav.chybejici())}`;
  }

  protected zacniUpravuCeny(): void {
    const t = this.tiket();
    if (!t) return;
    this.novaCena.set(String((t.kontrola ? t.kontrola.cenaZaSlosovaniKc : t.cenaKc) ?? ''));
    this.uprava.set('cena');
  }

  protected async ulozCenu(e: Event): Promise<void> {
    e.preventDefault();
    const t = this.tiket();
    if (!t) return;
    let upraveny: Tiket;
    try { upraveny = sUpravenouCenou(t, this.novaCena()); }
    catch (chyba) { this.chybaAkce.set((chyba as Error).message); return; }
    if (await this.provedAkci(() => this.stav.ulozTiket(upraveny))) {
      this.uprava.set('zadna');
      this.zpravaAkce.set('Cena byla uložena.');
    }
  }

  protected readonly uprava = signal<Uprava>('zadna');
  protected readonly upravaOd = signal('');
  protected readonly upravaDo = signal('');
  protected readonly upravaCena = signal('');
  private readonly overitUpravu = signal(false);

  /** Tiket, jak by vypadal po uložení rozdělané úpravy. */
  protected readonly upravenyTiket = computed(() => {
    const tiket = this.tiket();
    if (tiket === undefined) return undefined;
    const doData = this.upravaDo() === '' ? null : this.upravaDo();
    const kontrola = sestavKontrolu(tiket, this.upravaOd(), doData, prectiCastku(this.upravaCena()), this.stav.tahy(), this.stav.chybejici());
    return sRozsahem(tiket, kontrola);
  });

  protected readonly problemyUpravy = computed<readonly Problem[]>(() => {
    const tiket = this.upravenyTiket();
    if (tiket === undefined || !this.overitUpravu()) return [];
    const problemy = zkontrolujTiket(tiket).filter((p) => p.cesta.startsWith('kontrola'));
    if (this.uprava() === 'ukonceni' && this.upravaDo() === '') {
      // Prázdné datum by tiket nechalo běžet dál — opak toho, co tlačítko slibuje.
      problemy.push({ kod: 'spatne-datum', zprava: 'Vyber datum, kdy kontrola skončí.', cesta: 'kontrola.do' });
    }
    return problemy;
  });

  /** Poslední slosování hry, pro které má aplikace výsledky. */
  private posledniZnameSlosovani(hra: Hra): string | null {
    return this.stav.tahy().reduce<string | null>(
      (max, t) => (t.hra === hra && (max === null || t.datum > max) ? t.datum : max),
      null,
    );
  }

  protected zacniUkonceni(): void {
    const tiket = this.tiket();
    if (tiket?.kontrola === undefined) return;
    this.upravaOd.set(tiket.kontrola.od);
    this.upravaCena.set(String(tiket.kontrola.cenaZaSlosovaniKc ?? ''));
    // Poslední slosování, které tiket opravdu zkontroloval — u tiketu jen na úterý to nemá být pátek.
    const posledni = this.vysledek()?.slosovani.at(-1)?.datum ?? this.posledniZnameSlosovani(tiket.hra);
    this.upravaDo.set(posledni ?? dnesniDatum());
    this.overitUpravu.set(false);
    this.uprava.set('ukonceni');
  }

  protected zacniUpravuRozsahu(): void {
    const tiket = this.tiket();
    if (tiket === undefined) return;
    const k = tiket.kontrola;
    this.upravaOd.set(k?.od ?? tiket.slosovani.prvni);
    this.upravaDo.set(k === undefined ? (konecPodlePapiru(tiket, this.stav.tahy(), this.stav.chybejici()) ?? '') : (k.do ?? ''));
    // Nový rozsah se počítá podle ceníku, když ho ceník pro první slosování zná; jinak podle papíru.
    const cenikZna = platnyCenik(this.stav.ceny(), tiket.hra, tiket.slosovani.prvni) !== null;
    const cena = k !== undefined ? k.cenaZaSlosovaniKc : cenikZna ? null : cenaZaSlosovaniZPapiru(tiket);
    this.upravaCena.set(cena === null ? '' : String(cena));
    this.overitUpravu.set(false);
    this.uprava.set('rozsah');
  }

  protected async ulozRozsah(): Promise<void> {
    this.overitUpravu.set(true);
    const tiket = this.upravenyTiket();
    if (tiket === undefined || this.problemyUpravy().length > 0) return;
    if (await this.provedAkci(() => this.stav.ulozTiket(tiket))) this.uprava.set('zadna');
  }

  protected async pokracujBezKonce(): Promise<void> {
    const tiket = this.tiket();
    if (tiket?.kontrola === undefined) return;
    await this.provedAkci(() => this.stav.ulozTiket(sRozsahem(tiket, { ...tiket.kontrola!, do: null })));
  }

  protected async podleTiketu(): Promise<void> {
    const tiket = this.tiket();
    if (tiket === undefined) return;
    if (await this.provedAkci(() => this.stav.ulozTiket(sRozsahem(tiket, null)))) this.uprava.set('zadna');
  }

  /** Vsazená čísla bez vztahu k slosování — řádky téhož tvaru jako `sloupceKZobrazeni`. */
  protected vsazeneRadky(tiket: Tiket) {
    const bezShody = (cisla: readonly number[]) => cisla.map((hodnota) => ({ hodnota, shoda: false }));
    return tiket.sloupce.map((sloupec, index) => ({
      index,
      cisla: bezShody(sloupec.cisla),
      druheOsudi: bezShody(druheOsudiSloupce(sloupec)),
      popis: null,
    }));
  }

  /**
   * Poskládá vsazená čísla s příznakem, jestli padla.
   *
   * Sportka losuje v každém slosování dva tahy a sloupec hraje v obou. Shody se proto
   * ukazují po tazích — sloučené by tvrdily, že padlo víc čísel, než kolik padlo v kterémkoli
   * z nich (3 v prvním a 2 jiná ve druhém by se ukázala jako 5). Ostatní hry mají jednu skupinu
   * s `tah: null`.
   */
  protected sloupceKZobrazeni(slosovani: VysledekSlosovani) {
    const tiket = this.tiket();
    if (tiket === undefined) return [];

    const oznac = (cisla: readonly number[], kde: readonly number[]) =>
      cisla.map((hodnota) => ({ hodnota, shoda: kde.includes(hodnota) }));
    const popis = (poradi: string | null) => (poradi === null ? '—' : `pořadí ${poradi}`);

    if (tiket.hra === 'sportka') {
      return ([1, 2] as const).map((tah) => ({
        tah,
        radky: slosovani.sloupce.flatMap((s) => {
          if (s.hra !== 'sportka') return [];
          const v = s.vysledky.find((x) => x.poradiTahu === tah);
          return [{
            index: s.index,
            cisla: oznac(tiket.sloupce[s.index]?.cisla ?? [], v?.shoda.cisla ?? []),
            druheOsudi: [],
            popis: popis(v?.poradi ?? null),
          }];
        }),
      }));
    }

    return [{
      tah: null,
      radky: slosovani.sloupce.flatMap((s) => {
        if (s.hra === 'sportka') return [];
        const sloupec: Sloupec | undefined = tiket.sloupce[s.index];
        const druhe = s.hra === 'eurojackpot' ? s.vysledek.shoda.euroCisla : s.vysledek.shoda.druheCisla;
        return [{
          index: s.index,
          cisla: oznac(sloupec?.cisla ?? [], s.vysledek.shoda.hlavniCisla),
          druheOsudi: oznac(druheOsudiSloupce(sloupec), druhe),
          popis: popis(s.vysledek.poradi),
        }];
      }),
    }];
  }

  /**
   * Kód doplňkové hry se zvýrazněnou shodnou koncovkou.
   *
   * Vyhodnocuje se shodou koncových číslic, takže se dá ukázat přesně ta část kódu, která
   * padla. Sedmé pořadí je výjimka — sousední číslo se neshoduje se žádnou číslicí, proto
   * se nezvýrazňuje nic a místo toho se to napíše slovy.
   */
  protected doplnkovaKZobrazeni(slosovani: VysledekSlosovani) {
    const tiket = this.tiket();
    const kod = tiket?.kodDoplnkoveHry;
    if (tiket === undefined || kod == null) return null;

    const vyhra = slosovani.vyhry.find((v) => v.zdroj === 'doplnkova-hra');
    const shodnych = vyhra === undefined ? 0 : (DELKA_SHODY[vyhra.poradi] ?? 0);

    const tah = this.stav.tahy().find((t) => t.datum === slosovani.datum && t.hra === tiket.hra);
    const vylosovane =
      tah === undefined
        ? null
        : tah.hra === 'eurojackpot'
          ? tah.extra6
          : tah.hra === 'euromiliony'
            ? tah.eurosance
            : (tah.sance?.cislice ?? null);

    return {
      nazev: nazevDoplnkoveHry(tiket.hra),
      // Shoda se počítá od konce, proto se index porovnává s délkou.
      tvoje: [...kod].map((hodnota, i) => ({ hodnota, shoda: i >= kod.length - shodnych })),
      vylosovane,
      sousedni: vyhra?.poradi === 'sousedni-cislo',
    };
  }

  protected popisVyhry(vyhra: Vyhra): string {
    const casti: string[] = [];
    if (vyhra.zdroj === 'bonus') casti.push('Bonus');
    else if (vyhra.zdroj === 'doplnkova-hra') casti.push('Doplňková hra');
    else casti.push(`Sloupec ${(vyhra.indexSloupce ?? 0) + 1}`);

    if (vyhra.poradiTahu !== null) casti.push(`${vyhra.poradiTahu}. tah`);

    // Bonus žádné pořadí nemá — jeho klíč je jen „bonus“, takže by z toho vyšlo
    // „Bonus · pořadí bonus“. Doplňková hra má místo římské číslice název koncovky.
    if (vyhra.zdroj === 'doplnkova-hra') casti.push(nazevPoradiDoplnkoveHry(vyhra.poradi));
    else if (vyhra.zdroj !== 'bonus') casti.push(`pořadí ${vyhra.poradi}`);

    return casti.join(' · ');
  }

  protected popisVyhrady(vyhrada: string): string {
    const hra: Hra = this.tiket()?.hra ?? 'eurojackpot';
    if (vyhrada === 'chybi-sazby') {
      return `chybí sazby ${nazevDoplnkoveHry(hra)} — stáhni nebo naimportuj novější výsledky`;
    }
    return POPIS_VYHRADY[vyhrada] ?? vyhrada;
  }

  protected otevriMazani(): void {
    this.nabidkaAkci()?.zavri();
    this.chybaAkce.set(null);
    this.dialogMazani()?.otevri();
  }

  protected ponechat(): void {
    this.dialogMazani()?.zavri();
  }

  protected async smaz(): Promise<void> {
    if (await this.provedAkci(() => this.stav.smazTiket(this.id()))) {
      this.dialogMazani()?.zavri(true);
      await this.router.navigate(['/']);
    }
  }
}
