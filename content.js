// YouTube Quick Lists
// W           = přidat video pod kurzorem myši do Watch Later (kdekoli na YouTube)
// R           = odebrat video z playlistu (na stránce /playlist, video pod kurzorem myši)
// pravý klik  = otevřít dialog „Uložit video do…" se všemi playlisty (stav + přidat/odebrat)
//               Shift + pravý klik = normální kontextové menu prohlížeče
// dokoukání videa z Watch Later (list=WL) = nabídka na jeho odebrání z Watch Later
// mini návod v levém panelu nad „Domů" + tlačítko s celým návodem v modalu

(() => {
  'use strict';

  // Fragmenty SVG cest ikon v nabídkách YouTube — nezávislé na jazyku rozhraní
  // (staré i nové ikony; YouTube v 2025/26 postupně mění ikonovou sadu)
  const TRASH_ICONS = [
    'M11 17H9V8h2v9z',                                        // koš (staré UI)
    'M19 3h-4V2a1 1 0 00-1-1',                                // koš (nové UI)
  ];
  const SAVE_ICONS = [
    'M22 13h-4v4h-2v-4h-4v-2h4V7h2v4h4v2z',                   // playlist-add (staré UI)
    'M18 4v15.06l-5.42-3.87',                                 // záložka (staré UI)
    'M5 3v18l7-5 7 5V3',                                      // záložka (varianta)
    'M19 2H5a2 2 0 00-2 2v16.8',                              // záložka (nové UI)
  ];
  const REMOVE_TEXT_RE = /(remove from|odstranit z|odebrat z)/i;
  const SAVE_TEXT_RE = /^(uložit do playlistu|save to playlist|uložit|save)$/i;
  const WL_ICONS = [
    'M14.97,16.95L10,13.87V7h2v5.76',                         // hodiny Watch Later (staré UI)
  ];
  const WL_TEXT_RE = /^(save to watch later|add to watch later|uložit do (playlistu )?zhlédnout později|přidat do (playlistu )?zhlédnout později)$/i;

  // Všechny druhy "dlaždic" s videem (homepage, výsledky hledání, sidebar, playlist…)
  const VIDEO_RENDERERS = [
    'ytd-rich-item-renderer',
    'ytd-video-renderer',
    'ytd-compact-video-renderer',
    'ytd-grid-video-renderer',
    'ytd-playlist-video-renderer',
    'ytd-playlist-panel-video-renderer',
    'yt-lockup-view-model',
  ].join(', ');

  let hoveredVideo = null;    // řádek playlistu (pro R)
  let hoveredAnyVideo = null; // jakákoli dlaždice videa (pro W)
  let busy = false;

  // ---------- R: odebrat z playlistu / W: přidat do Watch Later ----------

  document.addEventListener('mouseover', (e) => {
    const row = e.target.closest?.('ytd-playlist-video-renderer');
    if (row) hoveredVideo = row;
    const any = e.target.closest?.(VIDEO_RENDERERS);
    if (any) hoveredAnyVideo = any;
  }, true);

  document.addEventListener('mouseout', (e) => {
    if (hoveredVideo && e.target.closest?.('ytd-playlist-video-renderer') === hoveredVideo
        && !hoveredVideo.contains(e.relatedTarget)) {
      hoveredVideo = null;
    }
    if (hoveredAnyVideo && e.target.closest?.(VIDEO_RENDERERS) === hoveredAnyVideo
        && !hoveredAnyVideo.contains(e.relatedTarget)) {
      hoveredAnyVideo = null;
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (key !== 'r' && key !== 'w') return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (isTypingContext(e.target)) return;
    if (busy) return;

    if (key === 'r') {
      // R = odebrat: na stránce playlistu z něj, jinde z Watch Later
      if (location.pathname === '/playlist') {
        if (!hoveredVideo || !hoveredVideo.isConnected) return;
        e.preventDefault();
        e.stopPropagation();
        removeVideo(hoveredVideo);
      } else if (hoveredAnyVideo && hoveredAnyVideo.isConnected) {
        e.preventDefault();
        e.stopPropagation();
        setWatchLater(hoveredAnyVideo, false);
      } else if (location.pathname === '/watch') {
        e.preventDefault();
        e.stopPropagation();
        setWatchLater(null, false); // právě přehrávané video
      }
      return;
    }

    // W = přidat do Watch Later: najetá dlaždice, jinak přehrávané video na /watch
    if (hoveredAnyVideo && hoveredAnyVideo.isConnected) {
      e.preventDefault();
      e.stopPropagation();
      addToWatchLater(hoveredAnyVideo);
    } else if (location.pathname === '/watch') {
      e.preventDefault();
      e.stopPropagation();
      setWatchLater(null, true);
    }
  }, true);

  async function addToWatchLater(renderer) {
    busy = true;
    const title = renderer.querySelector('#video-title, h3')?.textContent?.trim() ?? '';
    try {
      flash(renderer);
      await openItemMenu(renderer);
      const item = await waitFor(() => findMenuItem(WL_ICONS, WL_TEXT_RE), 5000);
      if (!item) {
        closeMenu();
        throw new Error('V nabídce jsem nenašel položku „Uložit do Watch Later".');
      }
      item.click();
      toast(`Přidáno do Watch Later${title ? `: ${title}` : ''}`);
    } catch (err) {
      toast(`⚠️ ${err.message}`, true);
    } finally {
      setTimeout(() => { busy = false; }, 300);
    }
  }

  async function removeVideo(row) {
    busy = true;
    const title = row.querySelector('#video-title')?.textContent?.trim() ?? '';
    try {
      flash(row);
      await openItemMenu(row);
      const item = await waitFor(() => findMenuItem(TRASH_ICONS, REMOVE_TEXT_RE), 5000);
      if (!item) {
        closeMenu();
        throw new Error('V nabídce jsem nenašel položku pro odstranění z playlistu.');
      }
      item.click();
      toast(`Odstraněno: ${title || 'video'}`);
    } catch (err) {
      toast(`⚠️ ${err.message}`, true);
    } finally {
      setTimeout(() => { busy = false; }, 300);
    }
  }

  // ---------- Pravý klik: dialog „Uložit video do…" ----------

  document.addEventListener('contextmenu', (e) => {
    if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return; // únik na nativní menu
    if (busy) return;

    const renderer = e.target.closest?.(VIDEO_RENDERERS);
    if (renderer) {
      e.preventDefault();
      e.stopPropagation();
      openSaveDialogForRenderer(renderer);
      return;
    }

    // Právě přehrávané video na /watch (klik do přehrávače nebo na titulek/akce pod ním)
    if (location.pathname === '/watch'
        && e.target.closest?.('#movie_player, ytd-watch-metadata')) {
      e.preventDefault();
      e.stopPropagation();
      openSaveDialogForCurrentVideo();
    }
  }, true);

  async function openSaveDialogForRenderer(renderer) {
    busy = true;
    try {
      await openItemMenu(renderer);
      const item = await waitFor(() => findMenuItem(SAVE_ICONS, SAVE_TEXT_RE), 5000);
      if (!item) {
        closeMenu();
        throw new Error('V nabídce jsem nenašel položku „Uložit do playlistu".');
      }
      item.click();
    } catch (err) {
      toast(`⚠️ ${err.message}`, true);
    } finally {
      setTimeout(() => { busy = false; }, 300);
    }
  }

  async function openSaveDialogForCurrentVideo() {
    busy = true;
    try {
      await triggerSaveDialogForCurrentVideo();
    } catch (err) {
      toast(`⚠️ ${err.message}`, true);
    } finally {
      setTimeout(() => { busy = false; }, 300);
    }
  }

  async function triggerSaveDialogForCurrentVideo() {
    const actions = document.querySelector('#actions, ytd-watch-metadata');

    // 1) přímé tlačítko „Uložit", pokud není schované v přetékajícím menu
    const direct = [...(actions?.querySelectorAll('button[aria-label]') ?? [])]
      .find((b) => SAVE_TEXT_RE.test(normalize(b.getAttribute('aria-label'))));
    if (direct) { direct.click(); return; }

    // 2) tlačítko „…" (další akce) a v něm položka Uložit
    const more = actions?.querySelector(
      'ytd-menu-renderer #button-shape button, ytd-menu-renderer yt-icon-button button'
    );
    if (!more) throw new Error('Nenašel jsem tlačítko akcí u přehrávaného videa.');
    more.click();
    const item = await waitFor(() => findMenuItem(SAVE_ICONS, SAVE_TEXT_RE), 5000);
    if (!item) {
      closeMenu();
      throw new Error('V nabídce jsem nenašel položku „Uložit do playlistu".');
    }
    item.click();
  }

  // ---------- Přepínání Watch Later přes dialog „Uložit do…" ----------

  const WL_ROW_RE = /watch later|zhlédnout později/i;

  // renderer = dlaždice videa; null = právě přehrávané video na /watch
  async function setWatchLater(renderer, shouldBeIn) {
    busy = true;
    const title = renderer?.querySelector('#video-title, h3')?.textContent?.trim()
      ?? normalize(document.querySelector('ytd-watch-metadata #title')?.textContent ?? '');
    try {
      if (renderer) {
        flash(renderer);
        await openItemMenu(renderer);
        const item = await waitFor(() => findMenuItem(SAVE_ICONS, SAVE_TEXT_RE), 5000);
        if (!item) {
          closeMenu();
          throw new Error('V nabídce jsem nenašel položku „Uložit do playlistu".');
        }
        item.click();
      } else {
        await triggerSaveDialogForCurrentVideo();
      }

      const wl = await waitFor(() => findWatchLaterToggle(), 5000);
      if (!wl) throw new Error('V dialogu jsem nenašel řádek Watch Later.');

      const isIn = wlToggleChecked(wl);
      if (isIn === shouldBeIn) {
        toast(shouldBeIn ? 'Video už ve Watch Later je.' : 'Video ve Watch Later není.');
      } else {
        wl.click();
        toast(shouldBeIn
          ? `Přidáno do Watch Later${title ? `: ${title}` : ''}`
          : `Odebráno z Watch Later${title ? `: ${title}` : ''}`);
      }
      setTimeout(closeSaveDialog, 200);
    } catch (err) {
      toast(`⚠️ ${err.message}`, true);
    } finally {
      setTimeout(() => { busy = false; }, 500);
    }
  }

  function findWatchLaterToggle() {
    // nové UI: yt-sheet-view-model, řádky = <button aria-pressed aria-label="Watch later, …">
    for (const dlg of document.querySelectorAll('yt-sheet-view-model')) {
      if (!dlg.getBoundingClientRect().width) continue;
      const btn = [...dlg.querySelectorAll('button[aria-pressed]')]
        .find((b) => WL_ROW_RE.test(b.getAttribute('aria-label') ?? ''));
      if (btn) return btn;
    }
    // staré UI: ytd-add-to-playlist-renderer s checkboxy
    for (const opt of document.querySelectorAll('ytd-add-to-playlist-renderer ytd-playlist-add-to-option-renderer')) {
      if (!opt.getBoundingClientRect().width) continue;
      if (WL_ROW_RE.test(opt.textContent ?? '')) {
        return opt.querySelector('tp-yt-paper-checkbox') ?? opt;
      }
    }
    return null;
  }

  function wlToggleChecked(el) {
    if (el.hasAttribute('aria-pressed')) return el.getAttribute('aria-pressed') === 'true';
    if (el.hasAttribute('checked')) return true;
    return el.getAttribute('aria-checked') === 'true';
  }

  function closeSaveDialog() {
    // staré UI má zavírací ✕ v paper-dialogu
    const oldClose = document.querySelector('ytd-add-to-playlist-renderer')
      ?.closest('tp-yt-paper-dialog')
      ?.querySelector('yt-icon-button#close-button button, button[aria-label*="lose" i], button[aria-label*="avřít" i]');
    if (oldClose) { oldClose.click(); return; }
    // nový sheet zavírá Escape
    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true,
    }));
  }

  // ---------- Prompt po dokoukání videa z Watch Later ----------

  let lastPromptedId = null;

  // 'ended' nebubla, ale capture fáze ho na documentu zachytí
  document.addEventListener('ended', (e) => {
    if (!(e.target instanceof HTMLVideoElement)) return;
    if (!e.target.closest('#movie_player')) return;
    const params = new URLSearchParams(location.search);
    if (params.get('list') !== 'WL') return;
    const videoId = params.get('v');
    if (!videoId || videoId === lastPromptedId) return;
    lastPromptedId = videoId;
    const title = normalize(
      document.querySelector('ytd-watch-metadata #title')?.textContent ?? ''
    );
    showRemovePrompt(videoId, title);
  }, true);

  function showRemovePrompt(videoId, title) {
    document.getElementById('yql-prompt')?.remove();

    const box = document.createElement('div');
    box.id = 'yql-prompt';
    Object.assign(box.style, {
      position: 'fixed', bottom: '24px', right: '24px', zIndex: 99999,
      background: 'rgba(20,20,20,.97)', color: '#fff', padding: '14px 16px',
      borderRadius: '10px', fontSize: '14px', maxWidth: '340px',
      fontFamily: 'Roboto, Arial, sans-serif',
      boxShadow: '0 4px 24px rgba(0,0,0,.5)',
    });

    const text = document.createElement('div');
    text.textContent = title
      ? `Dokoukáno: „${title}" — odebrat z Watch Later?`
      : 'Video dokoukáno — odebrat z Watch Later?';
    text.style.marginBottom = '10px';

    const buttons = document.createElement('div');
    Object.assign(buttons.style, { display: 'flex', gap: '8px', justifyContent: 'flex-end' });

    const removeBtn = promptButton('Odebrat', '#c00');
    const keepBtn = promptButton('Nechat', '#3a3a3a');
    removeBtn.addEventListener('click', () => { box.remove(); removeFromWatchLaterPanel(videoId); });
    keepBtn.addEventListener('click', () => box.remove());

    buttons.append(removeBtn, keepBtn);
    box.append(text, buttons);
    document.body.appendChild(box);

    setTimeout(() => box.remove(), 30000);
  }

  function promptButton(label, bg) {
    const b = document.createElement('button');
    b.textContent = label;
    Object.assign(b.style, {
      background: bg, color: '#fff', border: 'none', borderRadius: '6px',
      padding: '6px 14px', fontSize: '13px', cursor: 'pointer',
      fontFamily: 'inherit',
    });
    return b;
  }

  async function removeFromWatchLaterPanel(videoId) {
    busy = true;
    try {
      const row = [...document.querySelectorAll('ytd-playlist-panel-video-renderer')]
        .find((r) => r.querySelector('a[href*="v="]')?.href.includes(`v=${videoId}`));
      if (!row) throw new Error('Video jsem v panelu playlistu nenašel.');
      await openItemMenu(row);
      const item = await waitFor(() => findMenuItem(TRASH_ICONS, REMOVE_TEXT_RE), 5000);
      if (!item) {
        closeMenu();
        throw new Error('V nabídce jsem nenašel položku pro odstranění z playlistu.');
      }
      item.click();
      toast('Odebráno z Watch Later');
    } catch (err) {
      toast(`⚠️ ${err.message}`, true);
    } finally {
      setTimeout(() => { busy = false; }, 300);
    }
  }

  // ---------- Mini návod v levém panelu + modal ----------

  const GUIDE_ID = 'yql-guide';
  const MODAL_ID = 'yql-modal';

  injectGuideStyles();
  ensureGuidePanel();
  // YouTube panel překresluje při SPA navigaci — držíme návod na místě
  new MutationObserver(() => ensureGuidePanel())
    .observe(document.documentElement, { childList: true, subtree: true });

  // YouTube vynucuje Trusted Types CSP — innerHTML vyhazuje výjimku,
  // proto se veškeré UI skládá přes createElement
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs ?? {})) {
      if (k === 'class') node.className = v;
      else if (k === 'onclick') node.addEventListener('click', v);
      else node.setAttribute(k, v);
    }
    node.append(...children);
    return node;
  }

  function ensureGuidePanel() {
    if (document.getElementById(GUIDE_ID)) return;
    const sections = document.querySelector('ytd-guide-renderer #sections');
    if (!sections) return;

    const panel = el('div', { id: GUIDE_ID },
      el('div', { class: 'yql-g-title' }, 'Quick Lists'),
      el('div', { class: 'yql-g-row' },
        el('kbd', null, 'W'), el('span', null, 'přidat do Watch Later')),
      el('div', { class: 'yql-g-row' },
        el('kbd', null, 'R'), el('span', null, 'odebrat z listu / WL')),
      el('div', { class: 'yql-g-row' },
        el('span', { class: 'yql-g-mouse' }, 'pravý klik'),
        el('span', null, 'uložit do playlistů')),
      el('button', { type: 'button', class: 'yql-g-btn', onclick: openHelpModal }, 'Celý návod'),
    );
    sections.prepend(panel);
  }

  function openHelpModal() {
    document.getElementById(MODAL_ID)?.remove();

    const section = (title, ...body) => [
      el('h3', null, ...title),
      el('p', null, ...body),
    ];

    const card = el('div', { class: 'yql-m-card', role: 'dialog', 'aria-label': 'Návod YouTube Quick Lists' },
      el('div', { class: 'yql-m-head' },
        el('span', null, 'YouTube Quick Lists — návod'),
        el('button', { type: 'button', class: 'yql-m-close', 'aria-label': 'Zavřít', onclick: closeHelpModal }, '✕'),
      ),
      el('div', { class: 'yql-m-body' },
        ...section(
          [el('kbd', null, 'W'), ' — přidat do Watch Later'],
          'Najeď myší na video (homepage, hledání, odběry, doporučená…) a zmáčkni ',
          el('kbd', null, 'W'), '. Na stránce videa funguje i bez najetí — přidá právě přehrávané video.'),
        ...section(
          [el('kbd', null, 'R'), ' — odebrat video z playlistu / Watch Later'],
          'Na stránce playlistu (např. ', el('a', { href: '/playlist?list=WL' }, 'Watch Later'),
          ') najeď myší na video a zmáčkni ', el('kbd', null, 'R'),
          ' — odebere ho z toho playlistu. Kdekoli jinde odebere najeté video z Watch Later; ',
          'na stránce videa funguje i bez najetí. Když píšeš do vyhledávání, zkratky se ignorují.'),
        ...section(
          ['Pravý klik — uložit do playlistů'],
          'Klikni pravým tlačítkem na dlaždici videa kdekoli na YouTube (domovská stránka, hledání, ',
          'odběry, playlisty) nebo na právě přehrávané video. Otevře se dialog ',
          el('em', null, '„Uložit video do…"'),
          ' se všemi tvými playlisty — zaškrtnutí ukazuje, kde video už je, a kliknutím ho přidáš ',
          'nebo odebereš i do více listů najednou.'),
        ...section(
          [el('kbd', null, 'Shift'), ' + pravý klik — menu prohlížeče'],
          'Když výjimečně potřebuješ normální kontextové menu prohlížeče (uložit obrázek, ',
          'kopírovat adresu…), podrž při pravém kliku ', el('kbd', null, 'Shift'), '.'),
        ...section(
          ['Dokoukání videa z Watch Later'],
          'Když doběhne video puštěné z Watch Later, vpravo dole vyskočí nabídka ',
          el('em', null, '„odebrat z Watch Later?"'), ' s tlačítky ',
          el('strong', null, 'Odebrat'), ' / ', el('strong', null, 'Nechat'),
          '. Sama zmizí po 30 sekundách.'),
        ...section(
          ['Když něco drhne'],
          'Červený proužek dole znamená, že YouTube změnil strukturu stránky — opiš si text hlášky. ',
          'Po aktualizaci rozšíření nezapomeň obnovit YouTube taby (Cmd+R).'),
      ),
    );

    const overlay = el('div', { id: MODAL_ID }, card);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeHelpModal();
    });
    document.addEventListener('keydown', modalEscHandler, true);
    document.body.appendChild(overlay);
  }

  function closeHelpModal() {
    document.getElementById(MODAL_ID)?.remove();
    document.removeEventListener('keydown', modalEscHandler, true);
  }

  function modalEscHandler(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    closeHelpModal();
  }

  function injectGuideStyles() {
    if (document.getElementById('yql-styles')) return;
    const style = document.createElement('style');
    style.id = 'yql-styles';
    style.textContent = `
      #${GUIDE_ID} {
        margin: 8px 12px 4px;
        padding: 10px 12px 12px;
        border-radius: 10px;
        background: rgba(128, 128, 128, .08);
        border: 1px solid rgba(128, 128, 128, .18);
        font-family: "Roboto", Arial, sans-serif;
        color: var(--yt-spec-text-primary, #0f0f0f);
        font-size: 12px;
        line-height: 1.5;
      }
      #${GUIDE_ID} .yql-g-title {
        font-size: 11px;
        font-weight: 600;
        letter-spacing: .08em;
        text-transform: uppercase;
        opacity: .65;
        margin-bottom: 7px;
      }
      #${GUIDE_ID} .yql-g-row {
        display: flex;
        align-items: baseline;
        gap: 7px;
        margin: 3px 0;
      }
      #${GUIDE_ID} kbd,
      #${MODAL_ID} kbd {
        font-family: ui-monospace, "SF Mono", Consolas, monospace;
        font-size: 11px;
        font-weight: 600;
        padding: 0 6px 1px;
        border-radius: 4px;
        border: 1px solid rgba(128, 128, 128, .45);
        border-bottom-width: 2px;
        background: rgba(128, 128, 128, .12);
        white-space: nowrap;
      }
      #${GUIDE_ID} .yql-g-mouse {
        font-size: 11px;
        font-weight: 600;
        padding: 0 6px 1px;
        border-radius: 4px;
        border: 1px solid rgba(128, 128, 128, .45);
        background: rgba(128, 128, 128, .12);
        white-space: nowrap;
      }
      #${GUIDE_ID} .yql-g-btn {
        margin-top: 9px;
        width: 100%;
        padding: 6px 0;
        border: none;
        border-radius: 8px;
        background: rgba(128, 128, 128, .16);
        color: inherit;
        font: 500 12px "Roboto", Arial, sans-serif;
        cursor: pointer;
      }
      #${GUIDE_ID} .yql-g-btn:hover { background: rgba(128, 128, 128, .26); }
      #${MODAL_ID} {
        position: fixed;
        inset: 0;
        z-index: 100000;
        background: rgba(0, 0, 0, .55);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
      }
      #${MODAL_ID} .yql-m-card {
        background: var(--yt-spec-base-background, #fff);
        color: var(--yt-spec-text-primary, #0f0f0f);
        border-radius: 14px;
        max-width: 560px;
        width: 100%;
        max-height: 85vh;
        display: flex;
        flex-direction: column;
        box-shadow: 0 12px 48px rgba(0, 0, 0, .4);
        font-family: "Roboto", Arial, sans-serif;
      }
      #${MODAL_ID} .yql-m-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 16px 20px;
        border-bottom: 1px solid rgba(128, 128, 128, .25);
        font-size: 16px;
        font-weight: 600;
      }
      #${MODAL_ID} .yql-m-close {
        border: none;
        background: none;
        color: inherit;
        font-size: 16px;
        cursor: pointer;
        padding: 4px 8px;
        border-radius: 6px;
      }
      #${MODAL_ID} .yql-m-close:hover { background: rgba(128, 128, 128, .2); }
      #${MODAL_ID} .yql-m-body {
        padding: 6px 20px 20px;
        overflow-y: auto;
        font-size: 14px;
        line-height: 1.6;
      }
      #${MODAL_ID} .yql-m-body h3 {
        font-size: 14px;
        font-weight: 600;
        margin: 18px 0 4px;
      }
      #${MODAL_ID} .yql-m-body p { margin: 0; opacity: .85; }
      #${MODAL_ID} .yql-m-body a { color: #3ea6ff; }
    `;
    document.documentElement.appendChild(style);
  }

  // ---------- Společné pomocné funkce ----------

  async function openItemMenu(renderer) {
    let btn = renderer.querySelector(
      'ytd-menu-renderer yt-icon-button button, ytd-menu-renderer button, #menu button'
    );
    if (!btn) {
      // nové rozhraní (yt-lockup-view-model) — tlačítko podle aria-labelu
      btn = [...renderer.querySelectorAll('button[aria-label]')]
        .find((b) => /(další|more|akce|action|menu|nabídk)/i.test(b.getAttribute('aria-label')));
    }
    if (!btn) throw new Error('Nenašel jsem tlačítko nabídky videa.');
    btn.click();
  }

  function findMenuItem(iconFragments, textRe) {
    const items = document.querySelectorAll([
      'ytd-popup-container ytd-menu-service-item-renderer',
      'ytd-popup-container ytd-menu-navigation-item-renderer',
      'ytd-popup-container yt-list-item-view-model',
      'tp-yt-iron-dropdown yt-list-item-view-model',
    ].join(', '));
    for (const item of items) {
      // skryté položky ze starších popupů — offsetParent nefunguje (dropdown má position:fixed)
      const rect = item.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const path = item.querySelector('yt-icon path, svg path')?.getAttribute('d') ?? '';
      const text = normalize(item.textContent);
      if (iconFragments.some((f) => path.includes(f)) || textRe.test(text)) {
        // klikat se musí na vnitřní klikatelný element (nové UI má <button>, staré tp-yt-paper-item)
        return item.querySelector('tp-yt-paper-item, button') ?? item;
      }
    }
    return null;
  }

  function isTypingContext(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable
      || !!el.closest?.('ytd-searchbox, #contenteditable-root');
  }

  function normalize(s) {
    return (s ?? '').replace(/\s+/g, ' ').trim();
  }

  function closeMenu() {
    // tp-yt-iron-dropdown má imperativní API; syntetický Escape nové UI ignoruje
    document.querySelectorAll('ytd-popup-container tp-yt-iron-dropdown').forEach((d) => d.close?.());
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }

  // Čeká na výsledek přes MutationObserver — reaguje hned a funguje i v tabu na pozadí,
  // kde prohlížeč škrtí setTimeout/requestAnimationFrame
  function waitFor(fn, timeoutMs) {
    return new Promise((resolve) => {
      const existing = fn();
      if (existing) return resolve(existing);
      const obs = new MutationObserver(() => {
        const result = fn();
        if (result) {
          obs.disconnect();
          clearTimeout(timer);
          resolve(result);
        }
      });
      obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
      const timer = setTimeout(() => { obs.disconnect(); resolve(null); }, timeoutMs);
    });
  }

  function flash(row) {
    row.style.transition = 'opacity .2s';
    row.style.opacity = '0.35';
    setTimeout(() => { row.style.opacity = ''; }, 600);
  }

  function toast(message, isError = false) {
    let el = document.getElementById('yql-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'yql-toast';
      Object.assign(el.style, {
        position: 'fixed', bottom: '24px', left: '50%', transform: 'translateX(-50%)',
        background: 'rgba(0,0,0,.85)', color: '#fff', padding: '10px 18px',
        borderRadius: '8px', zIndex: 99999, fontSize: '14px',
        fontFamily: 'Roboto, Arial, sans-serif', pointerEvents: 'none',
        transition: 'opacity .3s', maxWidth: '70vw', whiteSpace: 'nowrap',
        overflow: 'hidden', textOverflow: 'ellipsis',
      });
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.style.background = isError ? 'rgba(160,30,30,.9)' : 'rgba(0,0,0,.85)';
    el.style.opacity = '1';
    clearTimeout(el._hideTimer);
    el._hideTimer = setTimeout(() => { el.style.opacity = '0'; }, 2200);
  }
})();
