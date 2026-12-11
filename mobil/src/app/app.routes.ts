import type { Routes } from '@angular/router';
import { WEB } from './data/rezim.js';

/** Obrazovky aplikace. Webová verze z nich nechá jen ty, které nic neukládají (`webovaTrasa`). */
const vsechny: Routes = [
  { path: 'nastaveni', loadComponent: () => import('./obrazovky/nastaveni.js').then(m => m.Nastaveni), title: 'Nastavení' },
  { path: 'pridat', loadComponent: () => import('./obrazovky/nabidky.js').then(m => m.PridatTiket), title: 'Přidat tiket' },
  { path: 'dalsi', loadComponent: () => import('./obrazovky/nabidky.js').then(m => m.Dalsi), title: 'Další' },
  {
    path: '',
    loadComponent: () => import('./obrazovky/seznam.js').then((m) => m.Seznam),
    title: 'Tikety',
  },
  {
    path: 'prehled',
    loadComponent: () => import('./obrazovky/prehled.js').then((m) => m.Prehled),
    title: 'Přehled',
  },
  {
    path: 'tiket/novy',
    loadComponent: () => import('./obrazovky/novy-tiket.js').then((m) => m.NovyTiket),
    title: 'Zadat tiket ručně',
  },
  {
    path: 'sken',
    loadComponent: () => import('./obrazovky/sken.js').then((m) => m.Sken),
    title: 'Sken tiketu',
  },
  {
    path: 'sken-cisel',
    loadComponent: () => import('./obrazovky/sken-cisel.js').then((m) => m.SkenCisel),
    title: 'Vyfotit tiket',
  },
  {
    path: 'z-obrazku',
    loadComponent: () => import('./obrazovky/sken-cisel.js').then((m) => m.SkenCisel),
    data: { zdroj: 'galerie' },
    title: 'Vložit z obrázku',
  },
  {
    path: 'tiket/:id',
    loadComponent: () => import('./obrazovky/detail.js').then((m) => m.Detail),
    title: 'Vyhodnocení tiketu',
  },
  {
    path: 'kontrola',
    loadComponent: () => import('./obrazovky/detail.js').then((m) => m.Detail),
    data: { docasny: true },
    title: 'Kontrola bez uložení',
  },
  {
    path: 'import',
    loadComponent: () => import('./obrazovky/import-vysledku.js').then((m) => m.ImportVysledku),
    title: 'Výsledky losování',
  },
  {
    path: 'o-aplikaci',
    loadComponent: () => import('./obrazovky/o-aplikaci.js').then((m) => m.OAplikaci),
    title: 'O aplikaci',
  },
  { path: '**', redirectTo: '' },
];

/**
 * Webová verze: jen ruční zadání, kontrola bez uložení, výsledky losování a informace.
 * Seznam, přehled a nastavení by bez trvalého úložiště neměly smysl, focení a sken kódu
 * potřebují ML Kit, který v prohlížeči není.
 */
const WEBOVE_TRASY = new Set(['tiket/novy', 'kontrola', 'import', 'o-aplikaci']);

export function webovaTrasa(cesta: string | undefined): boolean {
  return cesta !== undefined && WEBOVE_TRASY.has(cesta);
}

export const routes: Routes = WEB
  ? [
      ...vsechny.filter((t) => webovaTrasa(t.path)),
      { path: '**', redirectTo: 'tiket/novy' },
    ]
  : vsechny;
