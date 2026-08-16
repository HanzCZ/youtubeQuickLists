// YouTube Quick Lists
// R           = odebrat video z playlistu (na stránce /playlist, video pod kurzorem myši)
// pravý klik  = otevřít dialog „Uložit video do…" se všemi playlisty (stav + přidat/odebrat)
//               Shift + pravý klik = normální kontextové menu prohlížeče
// dokoukání videa z Watch Later (list=WL) = nabídka na jeho odebrání z Watch Later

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

  let hoveredVideo = null;
  let busy = false;

  // ---------- R: odebrat z playlistu ----------

  document.addEventListener('mouseover', (e) => {
    const row = e.target.closest?.('ytd-playlist-video-renderer');
    if (row) hoveredVideo = row;
  }, true);

  document.addEventListener('mouseout', (e) => {
    if (hoveredVideo && e.target.closest?.('ytd-playlist-video-renderer') === hoveredVideo
        && !hoveredVideo.contains(e.relatedTarget)) {
      hoveredVideo = null;
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'r') return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (isTypingContext(e.target)) return;
    if (location.pathname !== '/playlist') return;
    if (!hoveredVideo || !hoveredVideo.isConnected || busy) return;

    e.preventDefault();
    e.stopPropagation();
    removeVideo(hoveredVideo);
  }, true);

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
    } catch (err) {
      toast(`⚠️ ${err.message}`, true);
    } finally {
      setTimeout(() => { busy = false; }, 300);
    }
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
