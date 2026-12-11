import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes, webovaTrasa } from '../src/app/app.routes.js';
import { sitWeb } from '../src/app/data/stahovani.js';

/**
 * Webová verze (`ng build --configuration web`) běží na kontrolatiketu.petrf22.cz/.
 * Nemá šifrované úložiště ani ML Kit, takže umí jen ruční zadání a kontrolu bez uložení.
 * Tenhle test drží, aby do prohlížeče nic trvalého ani nic cizího neproniklo.
 */

const KOREN = new URL('../', import.meta.url).pathname;
const SRC = join(KOREN, 'src');
const cti = (cesta: string) => readFileSync(join(KOREN, cesta), 'utf8');

function zdrojaky(adresar = SRC): { jmeno: string; kod: string }[] {
  return readdirSync(adresar).flatMap((j) => {
    const cesta = join(adresar, j);
    if (statSync(cesta).isDirectory()) return zdrojaky(cesta);
    if (!/\.(ts|html)$/.test(j) || /\.spec\.ts$/.test(j)) return [];
    const kod = readFileSync(cesta, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    return [{ jmeno: relative(SRC, cesta), kod }];
  });
}

interface Konfigurace {
  outputPath?: string;
  optimization?: { styles?: { inlineCritical?: boolean } };
  fileReplacements?: { replace: string; with: string }[];
}

function konfigurace(): Record<string, Konfigurace> {
  const angular = JSON.parse(cti('angular.json'));
  const projekt = Object.values(angular.projects)[0] as {
    architect: { build: { configurations: Record<string, Konfigurace> } };
  };
  return projekt.architect.build.configurations;
}

describe('sestavení pro web', () => {
  const web = konfigurace()['web']!;

  it('nahrazuje jen přepínač režimu, adresu backendu nechává ostrou', () => {
    expect(web.fileReplacements).toEqual([
      { replace: 'src/app/data/rezim.ts', with: 'src/app/data/rezim.web.ts' },
    ]);
  });

  it('jde do vlastního adresáře, ne do toho, ze kterého Capacitor bere aplikaci', () => {
    const webDir = /webDir:\s*'([^']+)'/.exec(cti('capacitor.config.ts'))?.[1] ?? '';
    expect(webDir).not.toBe('');
    expect(web.outputPath).toBe('dist/web');
    expect(webDir.startsWith(web.outputPath!)).toBe(false);
  });

  it('nevkládá do index.html inline skript, který by přísná CSP zablokovala', () => {
    // Vkládání kritického CSS (beasties) přidává <script> do index.html.
    expect(web.optimization?.styles?.inlineCritical).toBe(false);
    const sestaveny = join(KOREN, 'dist/web/browser/index.html');
    if (!existsSync(sestaveny)) return;
    const html = readFileSync(sestaveny, 'utf8');
    for (const [znacka] of html.matchAll(/<script\b[^>]*>/g)) expect(znacka).toMatch(/\bsrc=/);
    expect(html).not.toMatch(/\son[a-z]+\s*=/i);
  });

  it('aplikace pro telefon jede s vypnutým webovým režimem', () => {
    expect(cti('src/app/data/rezim.ts')).toMatch(/export const WEB: boolean = false;/);
    expect(cti('src/app/data/rezim.web.ts')).toMatch(/export const WEB: boolean = true;/);
    for (const [nazev, k] of Object.entries(konfigurace())) {
      if (nazev === 'web') continue;
      expect(k.fileReplacements?.some((n) => n.replace.endsWith('rezim.ts')) ?? false, nazev).toBe(false);
    }
  });
});

describe('webové trasy', () => {
  it('nechávají jen obrazovky, které nic neukládají ani nesahají na kameru', () => {
    const cesty = routes.map((t) => t.path);
    const webove = cesty.filter(webovaTrasa).sort();
    expect(webove).toEqual(['import', 'kontrola', 'o-aplikaci', 'tiket/novy']);
    for (const cesta of ['', 'prehled', 'pridat', 'sken', 'sken-cisel', 'z-obrazku', 'nastaveni', 'tiket/:id']) {
      expect(cesty, cesta).toContain(cesta);
      expect(webovaTrasa(cesta), cesta).toBe(false);
    }
  });
});

describe('v prohlížeči nic trvalého', () => {
  /** Všechno, čím by stránka něco nechala v profilu prohlížeče. */
  const TRVALA_API = [
    /\blocalStorage\b/,
    /\bsessionStorage\b/,
    /\bindexedDB\b/,
    /document\.cookie/,
    /\bserviceWorker\b/,
    /\bcaches\./,
    /\bstorage\.persist/,
  ];

  it('aplikace nepoužívá úložiště prohlížeče, cookies ani service worker', () => {
    const soubory = zdrojaky();
    expect(soubory.length).toBeGreaterThan(15);
    for (const { jmeno, kod } of soubory) {
      for (const vzor of TRVALA_API) expect(kod, `${jmeno} používá ${vzor}`).not.toMatch(vzor);
    }
  });

  it('index.html nenačítá nic z cizích adres', () => {
    const html = cti('src/index.html');
    expect(html).not.toMatch(/(src|href)\s*=\s*["']?(https?:)?\/\//i);
  });

  it('styly nenačítají cizí písma ani obrázky', () => {
    expect(cti('src/styles.css')).not.toMatch(/url\(\s*["']?(https?:)?\/\//i);
    expect(cti('src/styles.css')).not.toMatch(/@import/);
  });
});

describe('síť webové verze', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pošle holý GET bez cookies, Refereru a mezipaměti a vrátí surové bajty', async () => {
    const fetch = vi.fn(async () => new Response(new Uint8Array([123, 125, 10]), { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const odpoved = await sitWeb('https://example.test/v1/manifest.json');
    expect(odpoved.stav).toBe(200);
    expect([...odpoved.telo]).toEqual([123, 125, 10]);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, volby] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://example.test/v1/manifest.json');
    expect(volby.method).toBeUndefined();
    expect(volby.headers).toBeUndefined();
    expect(volby.body).toBeUndefined();
    expect(volby).toMatchObject({
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    });
  });

  it('jinou odpověď než 200 vrátí bez těla, jako síť aplikace', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nic', { status: 404 })));
    const odpoved = await sitWeb('https://example.test/v1/2026.json');
    expect(odpoved.stav).toBe(404);
    expect(odpoved.telo.length).toBe(0);
  });
});
