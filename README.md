# YouTube Quick Lists

Chrome/Arc rozšíření pro rychlou správu YouTube playlistů klávesovými zkratkami a pravým tlačítkem myši.

## Funkce

| Akce | Kde | Co udělá |
|---|---|---|
| `W` | kdekoli (dlaždice videa pod kurzorem, nebo přehrávané video na `/watch`) | přidá video do Watch Later |
| `R` | stránka playlistu (`youtube.com/playlist?list=…`) | odebere video pod kurzorem myši z playlistu |
| `R` | kdekoli jinde (dlaždice pod kurzorem, nebo přehrávané video na `/watch`) | odebere video z Watch Later |
| pravý klik na video | homepage, výsledky hledání, sidebar, playlisty | otevře dialog „Uložit video do…" se všemi tvými playlisty — vidíš, kde video je (zaškrtnuto), a zaškrtnutím ho přidáš/odebereš do jednoho i více listů |
| pravý klik na přehrávané video | stránka `/watch` (přehrávač nebo oblast pod ním) | otevře stejný dialog pro právě přehrávané video |
| `Shift` + pravý klik | kdekoli | normální kontextové menu prohlížeče (rozšíření se nezapojí) |
| dokoukání videa | přehrávání z Watch Later (`&list=WL`) | vpravo dole vyskočí nabídka „odebrat z Watch Later?" s tlačítky Odebrat / Nechat |

Zkratka `R` se ignoruje, když píšeš do vyhledávání nebo jiného textového pole.

V levém panelu YouTube je nad tlačítkem Domů mini přehled zkratek
a tlačítko **Celý návod** s podrobnostmi.

## Instalace

### 1. Stáhni si kód

Buď klonuj gitem:

```
git clone https://github.com/HanzCZ/youtubeQuickLists.git
```

…nebo na GitHubu klikni na zelené tlačítko **Code → Download ZIP** a rozbal ho kamkoli.
Složka musí zůstat na disku i po instalaci — prohlížeč z ní rozšíření načítá.

### 2a. Arc

1. Do adresního řádku napiš `arc://extensions` a potvrď.
2. Vpravo nahoře zapni **Developer mode**.
3. Klikni **Load unpacked** (Načíst rozbalené) a vyber složku s rozšířením
   (tu, ve které je soubor `manifest.json`).
4. Obnov otevřené stránky YouTube (F5 / Cmd+R).

### 2b. Chrome

1. Do adresního řádku napiš `chrome://extensions` a potvrď.
2. Vpravo nahoře zapni **Režim pro vývojáře** (Developer mode).
3. Klikni **Načíst rozbalené** (Load unpacked) a vyber složku s rozšířením
   (tu, ve které je soubor `manifest.json`).
4. Obnov otevřené stránky YouTube (F5 / Cmd+R).

## Použití

- Otevři playlist, např. [Watch Later](https://www.youtube.com/playlist?list=WL),
  najeď myší na video a zmáčkni `R` — video se odebere a dole se ukáže potvrzení.
- Kdekoli na YouTube klikni **pravým tlačítkem** na dlaždici videa — otevře se
  dialog s playlisty. Zaškrtávátka ukazují, ve kterých listech video už je;
  kliknutím je přidáš/odebereš, křížkem dialog zavřeš.

## Poznámky

- Položky v menu YouTube se poznávají podle SVG ikon, ne podle textu,
  takže rozšíření funguje nezávisle na jazyku rozhraní YouTube.
- YouTube občas mění strukturu stránky — pokud něco přestane fungovat,
  ukáže se dole červené upozornění s popisem, co se nenašlo.

## Aktualizace

Stáhni novou verzi (git pull / nový ZIP do stejné složky) a na stránce
`arc://extensions` / `chrome://extensions` klikni u rozšíření na ↻ (Reload).
