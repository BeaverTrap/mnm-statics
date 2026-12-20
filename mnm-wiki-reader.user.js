// ==UserScript==
// @name         MnM Wiki Reader
// @namespace    metricsmastery
// @version      1.59.43
// @description  Optional Arcane view for the Monsters and Memories wiki. The wiki view is left untouched except for a floating wiki / arcane switch. Does not download or copy the wiki.
// @match        https://monstersandmemories.wiki/*
// @match        https://arcaneledger.tools/*
// @match        http://127.0.0.1:8765/statics.html
// @match        https://beavertrap.github.io/mnm-statics/
// @match        https://beavertrap.github.io/mnm-statics/*
// @exclude      https://beavertrap.github.io/mnm-statics/*.js
// @exclude      https://raw.githubusercontent.com/*
// @downloadURL  https://raw.githubusercontent.com/BeaverTrap/mnm-statics/main/mnm-wiki-reader.user.js
// @updateURL    https://raw.githubusercontent.com/BeaverTrap/mnm-statics/main/mnm-wiki-reader.user.js
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      grgqazqlibuipeijidxv.supabase.co
// @connect      arcaneledger.tools
// ==/UserScript==

(function () {
  'use strict'

  const page = typeof unsafeWindow === 'undefined' ? window : unsafeWindow
  const skinVersion = '1.59.43'
  if (/\.js$/i.test(page.location.pathname)) {
    return
  }
  if (page.__mmWikiReaderVersion === skinVersion) {
    return
  }
  const olderCopy = Boolean(page.__mmWikiReaderInstalled)
  page.__mmWikiReaderInstalled = true
  page.__mmWikiReaderVersion = skinVersion
    if (olderCopy && page.location.hostname === 'monstersandmemories.wiki') {
    const bootGuild = () => {
      startArcaneCatalogSync()
      refreshGuildNeeds(true)
      page.setInterval(() => {
        refreshGuildNeeds()
        paintGuildOnBar()
        watchLevelingPage()
      }, 2000)
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bootGuild, { once: true })
    } else {
      bootGuild()
    }
    return
  }

  const staticPage = (page.location.hostname === '127.0.0.1' && /\/statics\.html$/.test(page.location.pathname))
    || (page.location.hostname === 'beavertrap.github.io' && page.location.pathname.startsWith('/mnm-statics'))
  if (staticPage) {
    armStaticPage()
    return
  }

  if (page.location.hostname === 'arcaneledger.tools') {
    watchLedger()
    return
  }

  if (page.location.hostname !== 'monstersandmemories.wiki') {
    return
  }

  const storageKey = 'mm-wiki-reader'
  const themeKey = 'mnm_theme'
  const modeKey = 'mm-leveling-mode'

  const brandMarkup = `<svg viewBox="-32 -32 64 64" aria-hidden="true" focusable="false"><circle class="ring" r="29"></circle><circle class="ticks" r="29"></circle><circle class="dashed" r="19"></circle><path class="star" d="M0-13L3-3L13 0L3 3L0 13L-3 3L-13 0L-3-3Z"></path></svg><span>Arcane Ledger</span>`

  const css = `
    @import url("https://fonts.googleapis.com/css2?family=IBM+Plex+Mono&family=IM+Fell+English+SC&display=swap");
    #mm-view-switch {
      position: fixed !important;
      right: 16px !important;
      bottom: 16px !important;
      z-index: 2147483000 !important;
      display: flex !important;
      align-items: center !important;
      gap: 0 !important;
      margin: 0 !important;
      padding: 3px !important;
      border: 1px solid #2d3644 !important;
      border-radius: 999px !important;
      background: rgba(17, 21, 27, 0.92) !important;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35) !important;
      font: 600 12px/1 ui-sans-serif, system-ui, sans-serif !important;
    }
    #mm-view-switch button {
      border: 0 !important;
      margin: 0 !important;
      background: transparent !important;
      color: #98a1ad !important;
      border-radius: 999px !important;
      padding: 6px 10px !important;
      font: inherit !important;
      letter-spacing: 0.04em !important;
      cursor: pointer !important;
      box-shadow: none !important;
    }
    #mm-view-switch button.mm-on {
      background: #1f2630 !important;
      color: #e7e0d2 !important;
    }
    #mm-view-switch span {
      color: #5c6774 !important;
      padding: 0 1px !important;
    }
    #mm-gear {
      display: grid;
      gap: 6px;
      margin: 12px 0 4px;
      padding: 12px 14px;
      max-width: none;
      width: 100%;
      box-sizing: border-box;
      overflow: visible;
      border: 1px solid hsl(var(--border));
      border-radius: 8px;
      background: hsl(var(--card));
      color: hsl(var(--foreground));
      font: 16px/1.45 Georgia, "Palatino Linotype", serif;
    }
    #mm-gear .mm-up { color: #86b6ff; }
    #mm-gear .mm-down { color: #c4847a; }
    #mm-gear .mm-muted { color: hsl(var(--muted-foreground)); }
    #mm-gear .mm-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
    }
    #mm-gear .mm-head a {
      color: hsl(var(--primary));
      font-size: 13px;
      font-weight: 600;
      text-decoration: none;
    }
    #mm-gear .mm-head a:hover { text-decoration: underline; }
    #mm-gear .mm-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    #mm-gear button {
      border: 1px solid hsl(var(--border));
      background: transparent;
      color: inherit;
      border-radius: 8px;
      padding: 3px 8px;
      font: 600 13px/1.2 Georgia, "Palatino Linotype", serif;
      cursor: pointer;
    }
    #mm-gear button.mm-on { border-color: hsl(var(--primary)); }
    #mm-gear button.mm-want.mm-on { border-color: #cfa64e; color: #cfa64e; }
    #mm-gear button.mm-have.mm-on { border-color: #74c483; color: #74c483; }
    #mm-ledger-frame {
      position: fixed;
      width: 0;
      height: 0;
      border: 0;
      opacity: 0;
      pointer-events: none;
    }
    a.mm-brand {
      display: inline-flex !important;
      align-items: center !important;
      gap: 10px !important;
      margin: 0 !important;
      padding: 0 !important;
      background: transparent !important;
      background-image: none !important;
      border: 0 !important;
      box-shadow: none !important;
      text-decoration: none !important;
      color: #e7e0d2 !important;
      flex: 0 0 auto;
    }
    a.mm-brand svg {
      width: 36px;
      height: 36px;
      flex: 0 0 auto;
      fill: none;
      stroke: #cfa64e;
      stroke-width: 1.4;
    }
    a.mm-brand .ticks {
      stroke-width: 4;
      stroke-dasharray: 0.8 5.27;
      opacity: 0.7;
    }
    a.mm-brand .dashed {
      stroke-dasharray: 2 3;
      opacity: 0.6;
    }
    a.mm-brand .star {
      fill: #86b6ff;
      stroke: none;
    }
    a.mm-brand span {
      font-family: "IM Fell English SC", Palatino, "Palatino Linotype", Georgia, serif !important;
      font-size: 26px !important;
      font-weight: 400 !important;
      line-height: 1 !important;
      letter-spacing: 0.01em !important;
      color: #e7e0d2 !important;
      text-decoration: none !important;
      white-space: nowrap;
    }
    a.mm-brand:hover span { color: #86b6ff !important; }
    #mm-arcane-nav a.mm-brand {
      margin-right: 8px !important;
      padding-right: 8px !important;
    }
    #mm-arcane-nav a.mm-brand,
    #mm-arcane-nav a.mm-brand span {
      text-transform: none !important;
      letter-spacing: 0.01em !important;
    }
    #mm-arcane-nav a.mm-brand svg { width: 22px; height: 22px; }
    #mm-arcane-nav a.mm-brand span { font-size: 18px !important; }
    #mm-gear .mm-head a.mm-brand,
    #mm-gear .mm-head a.mm-brand:hover {
      color: #e7e0d2 !important;
      font-size: inherit !important;
      text-decoration: none !important;
    }
    #mm-gear a.mm-brand svg { width: 22px; height: 22px; }
    #mm-gear a.mm-brand span { font-size: 18px !important; }

    #mm-chars {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      margin-top: 8px;
    }
    #mm-chars .mm-note {
      color: #98a1ad;
      font: 13px/1.4 "IBM Plex Mono", ui-monospace, monospace;
    }
    #mm-chars button {
      border: 1px solid hsl(var(--border));
      background: hsl(var(--card));
      color: hsl(var(--foreground));
      border-radius: 8px;
      padding: 4px 10px;
      font: 600 13px/1.2 Georgia, "Palatino Linotype", serif;
      cursor: pointer;
    }
    #mm-chars button.mm-on { border-color: hsl(var(--primary)); }
    #mm-chars button:hover { border-color: hsl(var(--primary)); }
    #mm-gear .mm-static, #mm-chars .mm-static {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }
    #mm-gear .mm-who, #mm-chars .mm-who {
      color: hsl(var(--muted-foreground));
      font-size: 12px;
    }
    html.mm-reader li.mm-hunt {
      flex-wrap: wrap;
      border-radius: 0 4px 4px 0;
      border-left: 3px solid #86b6ff;
      padding: 1px 4px 1px 6px;
      background: rgba(134, 182, 255, 0.08);
      background-clip: padding-box;
    }
    html.mm-reader li.mm-hunt-want {
      border-left-color: #cfa64e;
      background: rgba(207, 166, 78, 0.1);
    }
    html.mm-reader .mm-hunt-note {
      flex-basis: 100%;
      padding: 1px 0 2px;
      font: 12px/1.35 "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    html.mm-reader .mm-hunt-note .mm-want { color: #cfa64e; }
    html.mm-reader .mm-hunt-note .mm-up { color: #86b6ff; }
    #mm-farm-gear {
      margin: 18px 0 8px;
      padding: 12px 14px;
      background: hsl(var(--card));
      border: 1px solid hsl(var(--border));
    }
    #mm-farm-gear h2 { margin: 0 0 4px; font-size: 1.15rem; }
    #mm-farm-gear .mm-farm-note { margin: 0 0 12px; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-farm-gear h3 { margin: 14px 0 6px; font-size: 1rem; }
    #mm-farm-gear h3 a { color: hsl(var(--primary)); }
    #mm-farm-gear .mm-farm-npc { margin: 8px 0 2px; font-size: 14px; }
    #mm-farm-gear .mm-farm-npc a { color: hsl(var(--foreground)); }
    #mm-farm-gear .mm-farm-level { margin-left: 6px; color: hsl(var(--muted-foreground)); font-size: 12px; }
    #mm-farm-gear ul { margin: 0 0 4px 18px; padding: 0; }
    #mm-farm-gear li { margin: 2px 0; }
    #mm-farm-gear li a { color: hsl(var(--primary)); }
    #mm-farm-gear .mm-up { margin-left: 6px; color: #86b6ff; font-size: 12px; }
    #mm-power-level {
      margin: 18px 0 8px;
      padding: 12px 14px;
      background: hsl(var(--card));
      border: 1px solid hsl(var(--border));
    }
    #mm-power-level h2 { margin: 0 0 4px; font-size: 1.15rem; }
    #mm-power-level .mm-farm-note { margin: 0 0 12px; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-level-chars, #mm-power-level .mm-power-picks { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 8px 0 12px; }
    #mm-level-chars button, #mm-power-level .mm-power-picks button {
      border: 1px solid hsl(var(--border));
      background: hsl(var(--card));
      color: hsl(var(--foreground));
      border-radius: 8px;
      padding: 4px 10px;
      font: 600 13px/1.2 Georgia, "Palatino Linotype", serif;
      cursor: pointer;
    }
    #mm-level-chars button.mm-on, #mm-power-level .mm-power-picks button.mm-on { border-color: hsl(var(--primary)); color: hsl(var(--primary)); }
    #mm-power-level .mm-power-who { width: 100%; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-power-level .mm-power-other { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 0 0 12px; }
    #mm-power-level .mm-power-other label { display: flex; align-items: center; gap: 6px; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-power-level .mm-power-other input, #mm-power-level .mm-power-other select {
      border: 1px solid hsl(var(--border));
      background: hsl(var(--card));
      color: hsl(var(--foreground));
      border-radius: 8px;
      padding: 4px 8px;
      font: 600 13px/1.2 Georgia, "Palatino Linotype", serif;
    }
    #mm-power-level .mm-power-other input[type="number"] { width: 4.5rem; }
    #mm-power-level .mm-power-other input[type="text"] { width: 9rem; }
    #mm-power-level .mm-power-tier { margin: 16px 0 4px; font-size: 1.05rem; }
    #mm-power-level h3 { margin: 14px 0 6px; font-size: 1rem; }
    #mm-power-level h3 a { color: hsl(var(--primary)); }
    #mm-power-level .mm-farm-npc { margin: 6px 0 2px; font-size: 14px; }
    #mm-power-level .mm-farm-npc a { color: hsl(var(--foreground)); }
    #mm-power-level .mm-farm-level { margin-left: 6px; color: hsl(var(--muted-foreground)); font-size: 12px; }
    #mm-power-level .mm-power-con { margin-left: 8px; color: hsl(var(--muted-foreground)); font-size: 12px; }
    #mm-power-level .mm-power-why { margin: 0 0 6px; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-power-level ul { margin: 0 0 4px 18px; padding: 0; }
    #mm-power-level li { margin: 2px 0; }
    #mm-power-level li a { color: hsl(var(--primary)); }
    #mm-power-level .mm-up { margin-left: 6px; color: #86b6ff; font-size: 12px; }
    #mm-power-level .mm-power-loot { margin: 0 0 6px 18px; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-power-level .mm-power-loot a { color: hsl(var(--primary)); }
    #mm-power-level .mm-power-mats { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 12px; }
    #mm-power-level .mm-power-mats button {
      border: 1px solid hsl(var(--border));
      background: hsl(var(--card));
      color: hsl(var(--foreground));
      border-radius: 8px;
      padding: 4px 10px;
      font: 600 13px/1.2 Georgia, "Palatino Linotype", serif;
      cursor: pointer;
    }
    #mm-power-level .mm-power-mats button.mm-on { border-color: hsl(var(--primary)); color: hsl(var(--primary)); }
    #mm-power-level .mm-power-kind { margin: 12px 0 4px; font-size: 0.98rem; }
    #mm-level-chars .mm-level-pick { display: flex; align-items: center; gap: 6px; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-level-chars .mm-level-pick input {
      width: 4.5rem;
      border: 1px solid hsl(var(--border));
      background: hsl(var(--card));
      color: hsl(var(--foreground));
      border-radius: 8px;
      padding: 4px 8px;
      font: 600 13px/1.2 Georgia, "Palatino Linotype", serif;
    }
    #mm-farm-mats {
      margin: 18px 0 8px;
      padding: 12px 14px;
      background: hsl(var(--card));
      border: 1px solid hsl(var(--border));
    }
    #mm-farm-mats h2 { margin: 0 0 4px; font-size: 1.15rem; }
    #mm-farm-mats .mm-farm-note { margin: 0 0 12px; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-farm-mats h3 { margin: 14px 0 6px; font-size: 1rem; }
    #mm-farm-mats h3 a { color: hsl(var(--primary)); }
    #mm-farm-mats .mm-farm-npc { margin: 6px 0 2px; font-size: 14px; }
    #mm-farm-mats .mm-farm-npc a { color: hsl(var(--foreground)); }
    #mm-farm-mats .mm-farm-level { margin-left: 6px; color: hsl(var(--muted-foreground)); font-size: 12px; }
    #mm-farm-mats .mm-power-con { margin-left: 8px; color: hsl(var(--muted-foreground)); font-size: 12px; }
    #mm-farm-mats .mm-power-loot { margin: 0 0 6px 18px; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-farm-mats .mm-power-loot a { color: hsl(var(--primary)); }
    #mm-farm-mats .mm-power-mats { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 12px; }
    #mm-farm-mats .mm-power-mats button {
      border: 1px solid hsl(var(--border));
      background: hsl(var(--card));
      color: hsl(var(--foreground));
      border-radius: 8px;
      padding: 4px 10px;
      font: 600 13px/1.2 Georgia, "Palatino Linotype", serif;
      cursor: pointer;
    }
    #mm-farm-mats .mm-power-mats button.mm-on { border-color: hsl(var(--primary)); color: hsl(var(--primary)); }
    #mm-farm-mats .mm-farm-picks { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 0 0 12px; }
    #mm-farm-mats .mm-farm-picks label { display: flex; align-items: center; gap: 6px; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-farm-mats .mm-farm-picks select, #mm-farm-mats .mm-farm-picks input {
      border: 1px solid hsl(var(--border));
      background: hsl(var(--card));
      color: hsl(var(--foreground));
      border-radius: 8px;
      padding: 4px 8px;
      font: 600 13px/1.2 Georgia, "Palatino Linotype", serif;
    }
    #mm-farm-mats .mm-farm-picks input[type="number"] { width: 4.5rem; }
    #mm-farm-mats .mm-farm-best { margin: 0 0 8px; }
    #mm-place-gear {
      margin: 18px 0 8px;
      padding: 12px 14px;
      background: hsl(var(--card));
      border: 1px solid hsl(var(--border));
    }
    #mm-place-gear h2 { margin: 0 0 4px; font-size: 1.15rem; }
    #mm-place-gear .mm-farm-note { margin: 0 0 12px; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-place-gear .mm-place-picks { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 0 0 12px; }
    #mm-place-gear .mm-place-picks label { display: flex; align-items: center; gap: 6px; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-place-gear .mm-place-picks select {
      min-width: 16rem;
      border: 1px solid hsl(var(--border));
      background: hsl(var(--card));
      color: hsl(var(--foreground));
      border-radius: 8px;
      padding: 4px 8px;
      font: 600 13px/1.2 Georgia, "Palatino Linotype", serif;
    }
    #mm-place-gear h3 { margin: 14px 0 6px; font-size: 1rem; }
    #mm-place-gear h3 a { color: hsl(var(--primary)); }
    #mm-place-gear .mm-up { margin-left: 6px; font-size: 12px; }
    #mm-place-gear .mm-place-cards {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
    }
    #mm-place-gear .mm-place-card {
      border: 1px solid hsl(var(--border));
      background: hsl(var(--background));
      padding: 12px;
      max-height: 28rem;
      overflow: auto;
    }
    #mm-place-gear .mm-place-card.mm-place-open { grid-column: 1 / -1; max-height: 36rem; }
    #mm-place-gear .mm-place-card h3 { margin: 0 0 4px; font-size: 1.05rem; }
    #mm-place-gear .mm-place-meta { margin: 0 0 10px; color: hsl(var(--muted-foreground)); font-size: 12px; }
    #mm-place-gear .mm-place-named { margin: 10px 0 4px; font-size: 12px; color: hsl(var(--muted-foreground)); }
    #mm-place-gear .mm-place-row {
      display: flex;
      align-items: baseline;
      gap: 8px;
      margin: 3px 0;
      font-size: 13px;
    }
    #mm-place-gear .mm-place-row a { color: hsl(var(--foreground)); text-decoration: none; }
    #mm-place-gear .mm-farm-level { margin-left: auto; color: hsl(var(--muted-foreground)); font-size: 12px; white-space: nowrap; }
    #mm-place-gear .mm-place-drop { margin: 0 0 8px 18px; color: hsl(var(--muted-foreground)); font-size: 12px; line-height: 1.45; }
    #mm-place-gear .mm-place-drop a { color: #74c483; }
    @media (max-width: 900px) {
      #mm-place-gear .mm-place-cards { grid-template-columns: 1fr; }
    }
    #mm-mob-types {
      margin: 18px 0 8px;
      padding: 12px 14px;
      background: hsl(var(--card));
      border: 1px solid hsl(var(--border));
    }
    #mm-mob-types h2 { margin: 0 0 4px; font-size: 1.15rem; }
    #mm-mob-types .mm-farm-note { margin: 0 0 12px; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-mob-types .mm-mob-picks { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 0 0 12px; }
    #mm-mob-types .mm-mob-picks label { display: flex; align-items: center; gap: 6px; color: hsl(var(--muted-foreground)); font-size: 13px; }
    #mm-mob-types .mm-mob-picks select {
      min-width: 16rem;
      border: 1px solid hsl(var(--border));
      background: hsl(var(--card));
      color: hsl(var(--foreground));
      border-radius: 8px;
      padding: 4px 8px;
      font: 600 13px/1.2 Georgia, "Palatino Linotype", serif;
    }
    #mm-mob-types .mm-place-cards {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
    }
    #mm-mob-types .mm-place-card {
      border: 1px solid hsl(var(--border));
      background: hsl(var(--background));
      padding: 12px;
      max-height: 28rem;
      overflow: auto;
    }
    #mm-mob-types .mm-place-card h3 { margin: 0 0 4px; font-size: 1.05rem; }
    #mm-mob-types .mm-place-card h3 a { color: hsl(var(--primary)); }
    #mm-mob-types .mm-place-meta { margin: 0 0 10px; color: hsl(var(--muted-foreground)); font-size: 12px; }
    #mm-mob-types .mm-place-row {
      display: flex;
      align-items: baseline;
      gap: 8px;
      margin: 3px 0;
      font-size: 13px;
    }
    #mm-mob-types .mm-place-row a { color: hsl(var(--foreground)); text-decoration: none; }
    #mm-mob-types .mm-farm-level { margin-left: auto; color: hsl(var(--muted-foreground)); font-size: 12px; white-space: nowrap; }
    #mm-mob-types .mm-place-drop { margin: 0 0 8px 18px; color: hsl(var(--muted-foreground)); font-size: 12px; line-height: 1.45; }
    #mm-mob-types .mm-place-drop a { color: #74c483; }
    #mm-mob-types .mm-up { margin-left: 6px; font-size: 12px; }
    @media (max-width: 900px) {
      #mm-mob-types .mm-place-cards { grid-template-columns: 1fr; }
    }
    html.mm-reader .mm-grade {
      margin-left: 6px;
      font: 11px/1 "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      white-space: nowrap;
      vertical-align: 1px;
    }
    html.mm-reader .mm-grade.mm-up { color: #86b6ff; }
    html.mm-reader .mm-grade.mm-down { color: #c4847a; }
    html.mm-reader .mm-grade.mm-same { color: #98a1ad; }
    html.mm-reader .mm-grade.mm-want { color: #cfa64e; }
    html.mm-reader .mm-grade.mm-have { color: #74c483; }
    html.mm-reader .mm-guild-need {
      margin-left: 6px;
      color: #cfa64e;
      font: 11px/1 "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      white-space: nowrap;
    }

    html.mm-reader,
    html.mm-reader body,
    html.mm-reader #app,
    html.mm-reader #app > .min-h-screen {
      height: 100%;
      max-height: 100%;
      min-height: 0 !important;
      overflow: hidden !important;
    }
    html.mm-reader header {
      position: sticky !important;
      top: 0 !important;
      left: auto !important;
      right: auto !important;
      flex: 0 0 auto;
      z-index: 80 !important;
    }
    html.mm-reader #app main {
      flex: 1 1 auto;
      min-height: 0 !important;
      height: auto !important;
      max-height: none !important;
      overflow: auto !important;
    }
    html.mm-reader .ts-form {
      position: static !important;
      top: auto !important;
    }
    html.mm-reader main > :first-child {
      height: auto !important;
      max-height: none !important;
      overflow: visible !important;
      padding-top: 16px !important;
    }
    html.mm-reader header {
      height: auto !important;
      max-height: none !important;
      overflow: visible !important;
      background: #11151b !important;
      background-image: none !important;
      box-shadow: none !important;
    }
    html.mm-reader header .h-14 {
      flex-wrap: wrap !important;
      height: auto !important;
      align-content: flex-start;
      row-gap: 12px;
      padding-top: 10px;
      padding-bottom: 16px !important;
      background: transparent !important;
      background-image: none !important;
    }
    html.mm-reader header .page-width {
      background: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
    }
    html.mm-reader header .h-14 > .ml-auto {
      margin-left: auto !important;
    }
    html.mm-reader header .lg\\:hidden {
      display: none !important;
    }
    html.mm-reader header form.hidden:not(.min-\\[1440px\\]\\:hidden) {
      display: flex !important;
      flex: 1 1 100% !important;
      order: 5;
      width: 100% !important;
      max-width: none !important;
      margin: 0 !important;
    }
    html.mm-reader header form.hidden.min-\\[1440px\\]\\:hidden {
      display: none !important;
    }
    html.mm-reader header form.hidden input[type="text"] {
      font-size: 22px !important;
      line-height: 1.3 !important;
      min-height: 58px;
      padding-top: 14px !important;
      padding-bottom: 14px !important;
      padding-left: 46px !important;
      border: 1px solid #2d3644 !important;
      border-radius: 12px !important;
      background: #181e26 !important;
      color: #e7e0d2 !important;
    }
    html.mm-reader header form.hidden input[type="text"]:focus {
      border-color: #86b6ff !important;
      outline: none !important;
    }
    html.mm-reader header form.hidden button {
      min-height: 58px;
      padding-left: 18px !important;
      padding-right: 18px !important;
      font-size: 16px !important;
      background: #86b6ff !important;
      color: #11151b !important;
      border: 0 !important;
    }
    html.mm-reader header [role="status"],
    html.mm-reader header [class*="z-[200]"] {
      font-size: 16px !important;
      line-height: 1.4 !important;
    }
    html.mm-reader .mm-hide { display: none !important; }
    html.mm-reader :is(.hgn-row, .mm-wiki-nav) {
      justify-content: center !important;
      align-items: stretch !important;
      gap: 2px;
      width: 100% !important;
    }
    html.mm-reader :is(.hgn-row, .mm-wiki-nav) > :not(.mm-hide) {
      flex: 0 0 auto !important;
      display: flex !important;
      justify-content: center !important;
    }
    html.mm-reader :is(.hgn-row, .mm-wiki-nav) button,
    html.mm-reader :is(.hgn-row, .mm-wiki-nav) > a,
    html.mm-reader #mm-ledger-link {
      flex: 0 0 auto !important;
      align-items: center;
      justify-content: center !important;
      gap: 6px;
      margin: 0 !important;
      padding: 9px 16px !important;
      background: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
      border-radius: 0 !important;
      color: #98a1ad !important;
      font-family: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
      font-size: 11px !important;
      font-weight: 400 !important;
      letter-spacing: 0.04em !important;
      text-transform: uppercase !important;
      text-decoration: none !important;
      text-shadow: none !important;
    }
    html.mm-reader :is(.hgn-row, .mm-wiki-nav) button:hover,
    html.mm-reader :is(.hgn-row, .mm-wiki-nav) > a:hover,
    html.mm-reader #mm-ledger-link:hover {
      color: #e7e0d2 !important;
      background: rgba(134, 182, 255, 0.08) !important;
    }
    html.mm-reader :is(.hgn-row, .mm-wiki-nav) button:has(.absolute),
    html.mm-reader :is(.hgn-row, .mm-wiki-nav) button.mm-on {
      color: #86b6ff !important;
    }
    html.mm-reader :is(.hgn-row, .mm-wiki-nav) button.mm-on {
      box-shadow: inset 0 -2px 0 #86b6ff !important;
    }
    html.mm-reader :is(.hgn-row, .mm-wiki-nav) img,
    html.mm-reader .hgn-menu img {
      display: none !important;
    }
    html.mm-reader :is(.hgn-row, .mm-wiki-nav) button .absolute {
      left: 16px !important;
      right: 16px !important;
      height: 2px !important;
      border-radius: 0 !important;
      background: #86b6ff !important;
      background-image: none !important;
    }
    html.mm-reader :is(.hgn-row, .mm-wiki-nav) button span {
      filter: none !important;
    }
    html.mm-reader .hgn-menu {
      background: rgba(17, 21, 27, 0.96) !important;
      background-image: none !important;
      border: 1px solid #2d3644 !important;
      border-radius: 8px !important;
      box-shadow: 0 14px 32px rgba(0, 0, 0, 0.45) !important;
    }
    html.mm-reader .hgn-menu a,
    html.mm-reader .hgn-menu a * {
      text-decoration: none !important;
    }
    html.mm-reader .hgn-menu a {
      color: #e7e0d2 !important;
      background: transparent !important;
      border-radius: 6px !important;
    }
    html.mm-reader .hgn-menu a .leading-tight {
      color: #e7e0d2 !important;
      font-family: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
      font-size: 12px !important;
      letter-spacing: 0.04em !important;
      text-transform: uppercase !important;
    }
    html.mm-reader .hgn-menu a span.block + span.block {
      color: #98a1ad !important;
      font-family: "Segoe UI", sans-serif !important;
      font-size: 12px !important;
      letter-spacing: 0 !important;
      text-transform: none !important;
    }
    html.mm-reader .hgn-menu a:hover {
      color: #86b6ff !important;
      background: rgba(134, 182, 255, 0.1) !important;
    }
    html.mm-reader .hgn-menu a:hover .leading-tight {
      color: #86b6ff !important;
    }
    html.mm-reader header .block {
      background: #11151b !important;
      background-image: none !important;
      border-top: 1px solid #2d3644;
      border-bottom: 1px solid #2d3644;
      box-shadow: none !important;
    }
    html.mm-reader #mm-arcane-nav {
      display: flex !important;
      justify-content: center;
      align-items: center;
      gap: 2px;
      width: 100%;
      margin: 0;
      padding: 0 12px;
      background: #0d1218 !important;
      border-bottom: 1px solid #2d3644;
    }
    html.mm-reader #mm-arcane-nav a {
      padding: 8px 14px !important;
      color: #98a1ad !important;
      background: transparent !important;
      font-family: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
      font-size: 11px !important;
      font-weight: 400 !important;
      letter-spacing: 0.04em !important;
      text-transform: uppercase !important;
      text-decoration: none !important;
    }
    html.mm-reader #mm-arcane-nav a:hover {
      color: #86b6ff !important;
      background: rgba(134, 182, 255, 0.08) !important;
    }
    html.mm-reader #mm-arcane-nav button {
      margin: 0;
      border: 0;
      padding: 8px 14px !important;
      color: #98a1ad !important;
      background: transparent !important;
      font-family: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
      font-size: 11px !important;
      font-weight: 400 !important;
      letter-spacing: 0.04em !important;
      text-transform: uppercase !important;
      cursor: pointer;
    }
    html.mm-reader #mm-arcane-nav button:hover,
    html.mm-reader #mm-arcane-nav button.mm-on {
      color: #86b6ff !important;
      background: rgba(134, 182, 255, 0.08) !important;
    }
    html.mm-reader #mm-chars {
      display: flex !important;
      flex-wrap: wrap;
      justify-content: center;
      align-items: center;
      gap: 6px;
      width: 100%;
      margin: 0;
      padding: 6px 12px 8px;
      background: #0d1218 !important;
      border-bottom: 1px solid #2d3644;
    }
    html.mm-reader #mm-chars .mm-who {
      color: #98a1ad !important;
      font: 11px/1 "IBM Plex Mono", ui-monospace, monospace !important;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    html.mm-reader #mm-chars button {
      border: 1px solid #2d3644 !important;
      background: #181e26 !important;
      color: #e7e0d2 !important;
    }
    html.mm-reader #mm-chars button.mm-on {
      border-color: #86b6ff !important;
      color: #86b6ff !important;
    }
    #mm-loot {
      position: fixed;
      top: var(--mm-header, 104px);
      right: 0;
      bottom: 0;
      left: 0;
      z-index: 30;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: #11151b;
      color: #e7e0d2;
    }
    #mm-loot .mm-loot-bar {
      flex: 0 0 auto;
      z-index: 2;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      background: #0d1218;
      border-bottom: 1px solid #2d3644;
    }
    #mm-loot .mm-loot-title {
      font-family: "IM Fell English SC", Palatino, Georgia, serif;
      font-size: 22px;
      line-height: 1;
      color: #e7e0d2;
    }
    #mm-loot .mm-classes {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      flex: 1 1 280px;
      min-width: 0;
    }
    #mm-loot .mm-classes button,
    #mm-loot .mm-close {
      border: 1px solid #2d3644;
      background: #181e26;
      color: #e7e0d2;
      border-radius: 8px;
      padding: 4px 10px;
      font: 600 13px/1.2 Georgia, "Palatino Linotype", serif;
      cursor: pointer;
    }
    #mm-loot .mm-classes button.mm-on,
    #mm-loot .mm-classes button:hover,
    #mm-loot .mm-close:hover {
      border-color: #86b6ff;
      color: #86b6ff;
    }
    #mm-loot .mm-loot-main {
      display: flex;
      flex: 1 1 auto;
      min-height: 0;
    }
    #mm-loot .mm-loot-side {
      flex: 0 0 232px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      overflow: auto;
      padding: 18px 16px 24px;
      background: #0d1218;
      border-right: 1px solid #1c2430;
    }
    #mm-loot .mm-side-label {
      margin: 0;
      color: #6f7b8a;
      font: 11px/1 "IBM Plex Mono", ui-monospace, monospace;
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }
    #mm-loot .mm-cast {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin-top: -8px;
    }
    #mm-loot .mm-cast-row {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 3px;
      width: 100%;
      margin: 0;
      padding: 8px 10px;
      border: 0;
      border-radius: 10px;
      background: transparent;
      color: #e7e0d2;
      text-align: left;
      cursor: pointer;
    }
    #mm-loot .mm-cast-row:hover { background: rgba(134, 182, 255, 0.06); }
    #mm-loot .mm-cast-row.mm-on { background: rgba(134, 182, 255, 0.12); }
    #mm-loot .mm-cast-name {
      font: 15px/1.2 "Segoe UI", sans-serif;
    }
    #mm-loot .mm-cast-row.mm-on .mm-cast-name { color: #86b6ff; }
    #mm-loot .mm-cast-meta {
      color: #8b95a3;
      font: 12px/1 "IBM Plex Mono", ui-monospace, monospace;
    }
    #mm-loot .mm-cast-empty {
      margin: 0;
      color: #8b95a3;
      font: 12px/1.4 "Segoe UI", sans-serif;
    }
    #mm-loot .mm-level { margin-top: -6px; }
    #mm-loot .mm-level-read {
      display: flex;
      align-items: baseline;
      gap: 8px;
      margin-bottom: 4px;
    }
    #mm-loot .mm-level-num {
      color: #e7e0d2;
      font: 500 28px/1 "Segoe UI", sans-serif;
      font-variant-numeric: tabular-nums;
    }
    #mm-loot .mm-level-caption {
      color: #8b95a3;
      font: 12px/1 "IBM Plex Mono", ui-monospace, monospace;
    }
    #mm-loot .mm-level-range {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 22px;
      margin: 0;
      background: transparent;
      cursor: pointer;
    }
    #mm-loot .mm-level-range:disabled { cursor: default; opacity: 0.4; }
    #mm-loot .mm-level-range::-webkit-slider-runnable-track {
      height: 2px;
      border-radius: 99px;
      background: #2d3644;
    }
    #mm-loot .mm-level-range::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: 14px;
      height: 14px;
      margin-top: -6px;
      border: 0;
      border-radius: 50%;
      background: #86b6ff;
    }
    #mm-loot .mm-level-range::-moz-range-track {
      height: 2px;
      border: 0;
      border-radius: 99px;
      background: #2d3644;
    }
    #mm-loot .mm-level-range::-moz-range-thumb {
      width: 14px;
      height: 14px;
      border: 0;
      border-radius: 50%;
      background: #86b6ff;
    }
    #mm-loot .mm-loot-find input {
      width: 100%;
      box-sizing: border-box;
      border: 0;
      border-radius: 10px;
      background: #181e26;
      color: #e7e0d2;
      padding: 9px 10px;
      font: 13px/1.2 "Segoe UI", sans-serif;
    }
    #mm-loot .mm-loot-find input:focus {
      outline: 1px solid #86b6ff;
    }
    #mm-loot .mm-upgrades {
      align-self: flex-start;
      border: 0;
      border-radius: 999px;
      background: #181e26;
      color: #c8c2b4;
      padding: 6px 12px;
      font: 600 12px/1 "Segoe UI", sans-serif;
      cursor: pointer;
    }
    #mm-loot .mm-upgrades.mm-on,
    #mm-loot .mm-upgrades:hover {
      background: rgba(134, 182, 255, 0.14);
      color: #86b6ff;
    }
    #mm-loot .mm-loot-count {
      margin: -6px 0 0;
      color: #6f7b8a;
      font: 12px/1 "IBM Plex Mono", ui-monospace, monospace;
    }
    #mm-loot .mm-loot-body {
      flex: 1 1 auto;
      min-width: 0;
      overflow: auto;
      padding-bottom: 70vh;
      box-sizing: border-box;
    }
    #mm-loot h2 {
      position: sticky;
      top: 0;
      margin: 0;
      padding: 14px 16px 6px;
      background: #11151b;
      font: 12px/1 "IBM Plex Mono", ui-monospace, monospace;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #cfa64e;
    }
    @media (max-width: 800px) {
      #mm-loot .mm-loot-main { flex-direction: column; }
      #mm-loot .mm-loot-side {
        flex-basis: auto;
        max-height: 280px;
        border-right: 0;
        border-bottom: 1px solid #2d3644;
      }
    }
    #mm-loot h2.mm-now { color: #86b6ff; }
    #mm-loot .mm-loot-row {
      display: grid;
      grid-template-columns: minmax(220px, 1.6fr) 150px minmax(200px, 1fr);
      gap: 4px 16px;
      align-items: baseline;
      padding: 4px 16px;
      border-bottom: 1px solid #1c2430;
    }
    #mm-loot .mm-loot-row a {
      color: #00ff00;
      text-decoration: none;
    }
    #mm-loot .mm-loot-row a:hover { text-decoration: underline; }
    #mm-loot .mm-slot,
    #mm-loot .mm-drop,
    #mm-loot .mm-empty {
      color: #98a1ad;
      font: 12px/1.35 "IBM Plex Mono", ui-monospace, monospace;
    }
    #mm-loot .mm-empty { margin: 16px; }
    html.mm-reader main .absolute.inset-0.pointer-events-none {
      display: none !important;
    }
    html.mm-reader .iw .absolute.inset-0.pointer-events-none {
      display: block !important;
    }
    html.mm-reader .filter-search {
      max-width: none !important;
      flex: 1 1 100% !important;
    }
    html.mm-reader .filter-search input,
    html.mm-reader.mm-search main input[type="text"] {
      font-size: 20px !important;
      min-height: 52px;
      padding-top: 12px !important;
      padding-bottom: 12px !important;
    }
    html.mm-reader table thead th {
      top: 0 !important;
      z-index: 3;
      background: hsl(var(--card)) !important;
    }
    html.mm-reader table tbody th.sticky {
      z-index: 2;
      background: hsl(var(--background)) !important;
      box-shadow: 1px 0 0 hsl(var(--border));
    }

    html.mm-reader {
      --primary: 216 100% 76%;
      --primary-foreground: 216 28% 8%;
      --primary-light: 216 100% 84%;
      --ring: 216 100% 76%;
      --glow-primary: 216 100% 76%;
      --background: 216 23% 9%;
      --foreground: 40 30% 86%;
      --card: 214 23% 12%;
      --card-foreground: 40 30% 86%;
      --popover: 214 23% 12%;
      --popover-foreground: 40 30% 86%;
      --border: 217 20% 22%;
      --input: 217 20% 22%;
      --muted: 214 23% 12%;
      --muted-foreground: 214 11% 64%;
      --accent: 216 100% 76%;
      --accent-foreground: 216 28% 8%;
      --secondary: 215 21% 16%;
      --secondary-foreground: 40 30% 86%;
      --header-bg: 216 23% 9%;
      --surface-raised: 215 21% 16%;
      --surface-sunken: 220 24% 8%;
      --surface-overlay: 214 23% 12%;
      --surface-deep: 220 28% 7%;
      background-color: #11151b !important;
      background-image: radial-gradient(1100px 520px at 72% -120px, #1c2a4a, transparent 70%) !important;
    }
    html.mm-reader body {
      background: transparent !important;
      background-image: none !important;
    }
    html.mm-reader .iw {
      --primary: 22 75% 56%;
      --primary-light: 22 75% 62%;
      --primary-foreground: 22 55% 7%;
      --accent: 190 58% 60%;
      --secondary: 190 58% 60%;
      --ring: 22 75% 56%;
      --glow-primary: 22 75% 56%;
      --foreground: 40 38% 87%;
      --card-foreground: 40 38% 87%;
      --muted-foreground: 38 12% 66%;
      --muted: 240 4% 16%;
      --card: 240 4% 16%;
      --border: 240 5% 26%;
    }
    html.mm-reader {
      --primary: 216 100% 76% !important;
      --primary-foreground: 216 28% 8% !important;
      --primary-light: 216 100% 84% !important;
      --ring: 216 100% 76% !important;
      --glow-primary: 216 100% 76% !important;
      --accent: 216 100% 76% !important;
      --accent-foreground: 216 28% 8% !important;
      --foreground: 40 30% 86% !important;
      --card-foreground: 40 30% 86% !important;
      --popover-foreground: 40 30% 86% !important;
      --muted-foreground: 214 11% 64% !important;
      --border: 217 20% 22% !important;
      --sidebar-primary: 216 100% 76% !important;
      --sidebar-accent: 216 100% 76% !important;
    }
    html.mm-reader .iw {
      --primary: 22 75% 56% !important;
      --primary-light: 22 75% 62% !important;
      --primary-foreground: 22 55% 7% !important;
      --accent: 190 58% 60% !important;
      --secondary: 190 58% 60% !important;
      --ring: 22 75% 56% !important;
      --glow-primary: 22 75% 56% !important;
      --foreground: 40 38% 87% !important;
      --card-foreground: 40 38% 87% !important;
      --muted-foreground: 38 12% 66% !important;
      --sidebar-primary: 22 75% 56% !important;
      --sidebar-accent: 190 58% 60% !important;
    }
    html.mm-reader a[href^="/items/"] {
      color: #00ff00 !important;
    }
    html.mm-reader a[href^="/items/"].mm-cant {
      color: #e08a80 !important;
    }
    html.mm-reader .iw a[href^="/items/"] {
      color: inherit !important;
    }
    html.mm-reader .bg-card:not(.iw):not(.iw *),
    html.mm-reader .parchment:not(.iw):not(.iw *),
    html.mm-reader [style*="background:hsl(var(--card))"]:not(.iw):not(.iw *),
    html.mm-reader [style*="background: hsl(var(--card))"]:not(.iw):not(.iw *) {
      --card: 214 23% 12% !important;
      --card-foreground: 40 30% 86% !important;
      --popover: 214 23% 12% !important;
      --popover-foreground: 40 30% 86% !important;
      --background: 216 23% 9% !important;
      --foreground: 40 30% 86% !important;
      --muted-foreground: 214 11% 64% !important;
      --border: 217 20% 22% !important;
      --input: 217 20% 22% !important;
      --primary: 216 100% 76% !important;
      --primary-foreground: 216 28% 8% !important;
      --primary-light: 216 100% 84% !important;
      --ring: 216 100% 76% !important;
      --accent: 216 100% 76% !important;
      --accent-foreground: 216 28% 8% !important;
      --secondary: 215 21% 16% !important;
      --ingame-link: 120 100% 50% !important;
      --category-blue: 210 90% 52% !important;
      --category-cyan: 185 100% 40% !important;
      --category-green: 145 70% 42% !important;
      --category-purple: 258 90% 66% !important;
      --category-amber: 38 92% 50% !important;
      --category-teal: 174 72% 40% !important;
      --category-red: 4 85% 55% !important;
      --rarity-common: 220 9% 65% !important;
      --rarity-uncommon: 142 69% 58% !important;
      --rarity-rare: 213 93% 68% !important;
      --rarity-epic: 270 95% 75% !important;
      --rarity-legendary: 43 96% 56% !important;
      color: #e7e0d2 !important;
      background: #181e26 !important;
      background-image: none !important;
      box-shadow: none !important;
      border-style: solid !important;
      border-width: 1px !important;
      border-color: #2d3644 !important;
      border-radius: 8px !important;
    }
    html.mm-reader #app > div[style*="z-index:-2"] {
      display: none !important;
    }
    html.mm-reader #app {
      position: relative;
      z-index: 1;
      background: transparent !important;
    }
    #mm-sky { display: none; }
    html.mm-reader #mm-sky {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 0;
      pointer-events: none;
      overflow: hidden;
    }
    #mm-sky .mm-far,
    #mm-sky .mm-near,
    #mm-sky .mm-twinkle {
      position: absolute;
      pointer-events: none;
    }
    #mm-sky .mm-far {
      inset: 0 -480px -480px 0;
      background: rgb(214 224 255 / .7);
      opacity: .9;
    }
    #mm-sky .mm-near {
      inset: 0 -720px -720px 0;
      background: rgb(214 224 255 / .7);
      opacity: .5;
    }
    #mm-sky .mm-twinkle {
      inset: 0 -480px -480px 0;
    }
    #mm-sky .mm-twinkle i {
      position: absolute;
      inset: 0;
      background: color-mix(in srgb, rgb(214 224 255 / .7), #e7e0d2 45%);
      opacity: .5;
    }
    #mm-sky .mm-meteor {
      position: absolute;
      left: 0;
      top: 0;
      width: 140px;
      height: 1.5px;
      border-radius: 1px;
      opacity: 0;
      background: linear-gradient(to right, #86b6ff, rgb(214 224 255 / .35) 42%, transparent);
    }
    @media (prefers-reduced-motion: no-preference) {
      html.mm-reader #mm-sky .mm-twinkle i { animation: mm-twinkle 5.3s ease-in-out infinite; }
      html.mm-reader #mm-sky .mm-twinkle i:nth-child(2) { animation-duration: 7.1s; animation-delay: -2.4s; }
      html.mm-reader #mm-sky .mm-twinkle i:nth-child(3) { animation-duration: 9.7s; animation-delay: -6.2s; }
    }
    @keyframes mm-twinkle { 0%, 100% { opacity: .25; } 50% { opacity: 1; } }

    html.mm-reader .mm-facts { position: relative; z-index: 2; }
    html.mm-reader .mm-facts aside {
      background: #181e26 !important;
      border: 1px solid #2d3644 !important;
      border-radius: 8px !important;
    }
    html.mm-reader #mm-drop { display: grid; gap: 6px; margin: 2px 0 14px; }
    html.mm-reader #mm-drop .mm-kicker {
      color: #98a1ad;
      font-family: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    html.mm-reader #mm-drop .mm-who {
      color: #e7e0d2 !important;
      font-family: "IM Fell English SC", Palatino, "Palatino Linotype", Georgia, serif;
      font-size: 28px;
      line-height: 1.05;
      text-decoration: none !important;
    }
    html.mm-reader #mm-drop .mm-who:hover { color: #86b6ff !important; }
    html.mm-reader #mm-drop .mm-zone {
      color: #86b6ff !important;
      font-size: 14px;
      text-decoration: none !important;
    }
    html.mm-reader #mm-drop .mm-map {
      display: block;
      margin-top: 4px;
      border: 1px solid #2d3644;
      border-radius: 8px;
      overflow: hidden;
      background: #11151b;
    }
    html.mm-reader #mm-drop .mm-map img { display: block; width: 100%; height: auto; }
    html.mm-reader #mm-rail {
      flex: 0 0 340px;
      width: 340px;
      max-width: 42%;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 10px;
      margin-left: 20px;
    }
    html.mm-reader #mm-gear #mm-chat {
      display: grid;
      gap: 2px;
      padding: 4px 0 2px;
      color: #e7e0d2;
      font: 15px/1.35 "Trebuchet MS", Verdana, sans-serif;
    }
    html.mm-reader #mm-chat a {
      color: #00ff00 !important;
      text-decoration: none !important;
    }
    html.mm-reader #mm-chat a:hover { text-decoration: underline !important; }
    html.mm-reader #mm-chat .mm-row { gap: 8px; }

    html.mm-reader .mm-quiet,
    html.mm-reader .item-notice { display: none !important; }
    html.mm-reader footer { display: none !important; }

    html.mm-reader.mm-read main .space-y-6 {
      font-size: 16.5px;
      line-height: 1.6;
    }
    html.mm-reader.mm-search main a.card-hover {
      padding-top: 10px !important;
      padding-bottom: 10px !important;
    }

    html.mm-reader[data-theme="dark"] :is(
      .bg-card,
      .parchment,
      [style*="background:hsl(var(--card))"],
      [style*="background: hsl(var(--card))"]
    ):not(.iw, .iw *) {
      --card: 214 23% 12%;
      --card-foreground: 40 30% 86%;
      --popover: 214 23% 12%;
      --popover-foreground: 40 30% 86%;
      --background: 216 23% 9%;
      --surface-sunken: 220 24% 8%;
      --surface-raised: 215 21% 16%;
      --surface-overlay: 214 23% 12%;
      --surface-deep: 220 28% 7%;
      --muted: 214 23% 12%;
      --foreground: 40 30% 86%;
      --muted-foreground: 214 11% 64%;
      --border: 217 20% 22%;
      --input: 217 20% 22%;
      background-image: none !important;
      background-color: #181e26 !important;
      color: #e7e0d2;
      border-width: 1px !important;
      border-style: solid !important;
      border-color: #2d3644 !important;
      box-shadow: none !important;
    }
    html.mm-reader[data-theme="dark"] :is(input[type="text"], input[type="search"], input:not([type]), textarea, select):not(.iw, .iw *) {
      background-color: #11151b !important;
      color: #e7e0d2 !important;
      border-color: #2d3644 !important;
    }
    html.mm-reader[data-theme="dark"] [style*="--card"]:not(.iw),
    html.mm-reader[data-theme="dark"] .mm-frame {
      --card: 214 23% 12%;
      --card-foreground: 40 30% 86%;
      --popover: 214 23% 12%;
      --popover-foreground: 40 30% 86%;
      --background: 216 23% 9%;
      --surface-sunken: 220 24% 8%;
      --surface-raised: 215 21% 16%;
      --surface-overlay: 214 23% 12%;
      --surface-deep: 220 28% 7%;
      --muted: 214 23% 12%;
      --foreground: 40 30% 86%;
      --muted-foreground: 214 11% 64%;
      --border: 217 20% 22%;
      --input: 217 20% 22%;
      background-image: none !important;
      background-color: #181e26 !important;
      color: #e7e0d2;
      border-width: 1px !important;
      border-style: solid !important;
      border-color: #2d3644 !important;
      box-shadow: none !important;
    }
  `

  function readerOn() {
    try {
      return page.localStorage.getItem(storageKey) !== 'off'
    } catch {
      return true
    }
  }

  const themeBackupKey = 'mm-theme-backup'
  const themeStampKey = 'mm-theme-stamp'
  let holdingTheme = false

  function knownTheme(value) {
    return value === 'dark' || value === 'light' || value === 'auto'
  }

  function wikiThemeSaved() {
    try {
      const stamp = page.localStorage.getItem(themeStampKey)
      const backup = page.localStorage.getItem(themeBackupKey)
      if ((stamp === 'wiki' || stamp === 'arcane') && knownTheme(backup)) {
        return backup
      }
    } catch {
      /* private mode */
    }
    return 'light'
  }

  function rememberWikiTheme() {
    try {
      if (page.localStorage.getItem(themeStampKey) === 'arcane') {
        return
      }
      const current = page.localStorage.getItem(themeKey)
      const trust = page.localStorage.getItem(themeStampKey) === 'wiki' && knownTheme(current)
      page.localStorage.setItem(themeBackupKey, trust ? current : 'light')
      page.localStorage.setItem(themeStampKey, 'arcane')
    } catch {
      /* private mode */
    }
  }

  function applyMode() {
    const on = readerOn()
    const root = document.documentElement
    root.classList.toggle('mm-reader', on)
    if (on) {
      if (!holdingTheme) {
        rememberWikiTheme()
        holdingTheme = true
      }
      applyTheme(true)
      return
    }
    leaveArcane()
    holdingTheme = false
  }

  function leaveArcane() {
    const saved = wikiThemeSaved()
    const mode = saved === 'auto'
      ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
      : saved
    try {
      page.localStorage.setItem(themeKey, saved)
      page.localStorage.setItem(themeBackupKey, saved)
      page.localStorage.setItem(themeStampKey, 'wiki')
    } catch {
      /* private mode */
    }
    const root = document.documentElement
    root.dataset.theme = mode
    root.style.colorScheme = mode
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', mode === 'dark' ? '#18181b' : '#cdbb9a')
    }
  }

  const switchCss = `
    #mm-view-switch {
      position: fixed !important;
      right: 16px !important;
      bottom: 16px !important;
      z-index: 2147483000 !important;
      display: flex !important;
      align-items: center !important;
      gap: 0 !important;
      margin: 0 !important;
      padding: 3px !important;
      border: 1px solid #2d3644 !important;
      border-radius: 999px !important;
      background: rgba(17, 21, 27, 0.92) !important;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35) !important;
      font: 600 12px/1 ui-sans-serif, system-ui, sans-serif !important;
    }
    #mm-view-switch button {
      border: 0 !important;
      margin: 0 !important;
      background: transparent !important;
      color: #98a1ad !important;
      border-radius: 999px !important;
      padding: 6px 10px !important;
      font: inherit !important;
      letter-spacing: 0.04em !important;
      cursor: pointer !important;
      box-shadow: none !important;
    }
    #mm-view-switch button.mm-on {
      background: #1f2630 !important;
      color: #e7e0d2 !important;
    }
    #mm-view-switch span {
      color: #5c6774 !important;
      padding: 0 1px !important;
    }
  `

  function addStyle() {
    if (!document.getElementById('mm-switch-style')) {
      const toggle = document.createElement('style')
      toggle.id = 'mm-switch-style'
      toggle.textContent = switchCss
      document.documentElement.appendChild(toggle)
    }
    const existing = document.getElementById('mm-wiki-reader')
    if (!readerOn()) {
      if (existing) {
        existing.remove()
      }
      return
    }
    if (existing) {
      return
    }
    const style = document.createElement('style')
    style.id = 'mm-wiki-reader'
    style.textContent = css
    document.documentElement.appendChild(style)
  }

  function visibleHeaderSearch() {
    return [...document.querySelectorAll('header input[type="text"]')].find((input) => {
      return input.getBoundingClientRect().width > 0
    })
  }

  function oneHeaderSearch() {
    const header = document.querySelector('header')
    if (!header) {
      return
    }
    const forms = [...header.querySelectorAll('form')].filter((form) => form.querySelector('input[type="text"]'))
    const keep = forms.find((form) => form.querySelector('button') && !form.className.includes('min-[1440px]:hidden')) || forms[0]
    if (!keep) {
      return
    }
    for (const form of forms) {
      form.classList.toggle('mm-hide', form !== keep)
    }
    for (const box of header.querySelectorAll('div')) {
      if (box.contains(keep)) {
        continue
      }
      const nested = [...box.querySelectorAll('form')].filter((form) => form.querySelector('input[type="text"]'))
      if (nested.length && nested.every((form) => form !== keep)) {
        box.classList.add('mm-hide')
      }
    }
  }

  function wikiMenuRow() {
    const named = document.querySelector('.hgn-row')
    if (named) {
      return named
    }
    const adventuring = [...document.querySelectorAll('header button, header a')].find((el) => {
      return (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim() === 'Adventuring'
    })
    return adventuring ? adventuring.parentElement : null
  }

  function stripChrome() {
    oneHeaderSearch()
    const row = wikiMenuRow()
    if (row) {
      for (const el of row.querySelectorAll('a, button')) {
        const blob = `${el.textContent || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('href') || ''}`
        const label = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim()
        if (/gromple|quill companion|player tools|player-tools/i.test(blob) || /^community\b/i.test(label)) {
          const item = el.closest('.hgn-row > *, .mm-wiki-nav > *') || el
          item.classList.add('mm-hide')
        }
      }
      for (const el of row.querySelectorAll('span.self-center')) {
        el.classList.add('mm-hide')
      }
    }
    for (const el of document.querySelectorAll('a, button')) {
      if (el.closest('.hgn-row, .mm-wiki-nav, nav')) {
        continue
      }
      const blob = `${el.textContent || ''} ${el.getAttribute('href') || ''}`
      if (/discord|gromple|quill companion|twitch\.tv/i.test(blob)) {
        const item = el.closest('li') || el
        item.classList.add('mm-hide')
      }
    }
    for (const el of document.querySelectorAll('header div, header span, header p')) {
      if (el.querySelector('input, form, a, button')) {
        continue
      }
      const text = (el.innerText || '').replace(/\s+/g, ' ').trim()
      if (/^GAME TIME\b/i.test(text) && text.length < 180) {
        el.classList.add('mm-hide')
      }
    }
  }

  let headerWatch = null
  let headerObserver = null
  let headerEvents = false

  function measureHeader() {
    const header = document.querySelector('header')
    const arcane = document.getElementById('mm-arcane-nav')
    let bottom = 0
    if (header) {
      bottom = Math.max(bottom, header.getBoundingClientRect().bottom)
    }
    if (arcane && !(header && header.contains(arcane))) {
      bottom = Math.max(bottom, arcane.getBoundingClientRect().bottom)
    }
    const height = bottom > 8 ? Math.ceil(bottom) : 104
    document.documentElement.style.setProperty('--mm-header', `${height}px`)
  }

  function pinHeader() {
    measureHeader()
    if (!headerEvents) {
      headerEvents = true
      document.addEventListener('scroll', measureHeader, true)
      window.addEventListener('resize', measureHeader)
    }
    const header = document.querySelector('header')
    if (!header || header === headerWatch || typeof ResizeObserver === 'undefined') {
      return
    }
    if (headerObserver) {
      headerObserver.disconnect()
    }
    headerWatch = header
    headerObserver = new ResizeObserver(measureHeader)
    headerObserver.observe(header)
  }

  function unpinHeader() {
    if (headerEvents) {
      document.removeEventListener('scroll', measureHeader, true)
      window.removeEventListener('resize', measureHeader)
      headerEvents = false
    }
    if (headerObserver) {
      headerObserver.disconnect()
      headerObserver = null
    }
    headerWatch = null
  }

  function pageKind() {
    const path = location.pathname
    document.documentElement.classList.toggle('mm-search', path === '/search')
    document.documentElement.classList.toggle('mm-read', /^\/(quests|guides|lore|mechanics)\//.test(path))
  }

  function contentLink(anchor) {
    const href = anchor.getAttribute('href') || ''
    const label = (anchor.textContent || '').replace(/\s+/g, ' ').trim()
    if (/suggest edit|report a price|write its opening|add a screenshot|sign in|log in/i.test(label)) {
      return false
    }
    return href.startsWith('/') && !href.startsWith('/login')
  }

  function hideEmptyChrome() {
    const nodes = document.querySelectorAll('section, aside, .item-part, .item-lead, .overflow-hidden, p')
    for (const el of nodes) {
      if (el.querySelector('table, .filter-stack')) {
        el.classList.remove('mm-quiet')
        continue
      }
      const text = (el.innerText || '').replace(/\s+/g, ' ').trim()
      const empty = text.length > 0
        && text.length < 360
        && /not recorded yet|no screenshots yet|no comments yet|no market price yet|no prices reported|no player has written this|be the first to share/i.test(text)
      const linked = [...el.querySelectorAll('a[href]')].some(contentLink)
      el.classList.toggle('mm-quiet', empty && !linked)
    }
    for (const heading of document.querySelectorAll('h2')) {
      if (heading.closest('header')) {
        continue
      }
      if (!/^contribute$/i.test(heading.textContent.trim())) {
        continue
      }
      const box = heading.closest('section') || heading.parentElement
      if (box) {
        box.classList.add('mm-quiet')
      }
    }
  }

  function darkOn() {
    return document.documentElement.dataset.theme === 'dark'
  }

  function applyTheme(dark) {
    const mode = dark ? 'dark' : 'light'
    try {
      page.localStorage.setItem(themeKey, mode)
    } catch {
      /* private mode */
    }
    const root = document.documentElement
    root.dataset.theme = mode
    root.style.colorScheme = mode
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', dark ? '#18181b' : '#cdbb9a')
    }
  }

  function setReader(on) {
    if (on === readerOn()) {
      ensureSwitch()
      return
    }
    try {
      page.localStorage.setItem(storageKey, on ? 'on' : 'off')
    } catch {
      /* private mode */
    }
    if (!on) {
      document.documentElement.classList.remove('mm-reader', 'mm-search', 'mm-read')
      leaveArcane()
      holdingTheme = false
      releasePage()
      addStyle()
      quietPage()
      ensureSwitch()
      page.location.reload()
      return
    }
    refresh()
  }

  function ensureSwitch() {
    const stale = document.getElementById('mm-reader-bar')
    if (stale) {
      stale.remove()
    }
    const theme = document.getElementById('mm-theme-toggle')
    if (theme) {
      theme.remove()
    }
    let bar = document.getElementById('mm-view-switch')
    if (!bar) {
      bar = document.createElement('div')
      bar.id = 'mm-view-switch'
      bar.setAttribute('role', 'group')
      bar.setAttribute('aria-label', 'Wiki view')
      const wiki = document.createElement('button')
      wiki.type = 'button'

      wiki.dataset.mode = 'wiki'
      wiki.textContent = 'wiki'
      const slash = document.createElement('span')
      slash.textContent = '/'
      slash.setAttribute('aria-hidden', 'true')
      const arcane = document.createElement('button')
      arcane.type = 'button'
      arcane.dataset.mode = 'arcane'
      arcane.textContent = 'arcane'
      bar.append(wiki, slash, arcane)
      bar.addEventListener('click', (event) => {
        const button = event.target.closest('button')
        if (!button) {
          return
        }
        setReader(button.dataset.mode === 'arcane')
      })
      document.documentElement.append(bar)
    }
    const on = readerOn()
    for (const button of bar.querySelectorAll('button')) {
      const active = (button.dataset.mode === 'arcane') === on
      button.classList.toggle('mm-on', active)
      button.setAttribute('aria-pressed', active ? 'true' : 'false')
    }
  }

  function ensureBrand() {
    const home = document.querySelector('header a[aria-label="Monsters and Memories Wiki home"]')
    if (home) {
      home.classList.remove('mm-hide')
    }
    const navLink = document.getElementById('mm-ledger-link')
    if (navLink) {
      navLink.remove()
    }
  }

  const arcaneNav = [
    ['Guild', 'https://beavertrap.github.io/mnm-statics/'],
    ['Characters', 'https://arcaneledger.tools/'],
    ['Upgrades', 'https://arcaneledger.tools/upgrades'],
    ['Best in Slot', 'https://arcaneledger.tools/best-in-slot'],
    ['Camps', 'https://arcaneledger.tools/camps'],
    ['Items', 'https://arcaneledger.tools/items'],
  ]

  function ensureArcaneNav() {
    const row = wikiMenuRow()
    const block = document.querySelector('header .block') || row
    if (!block) {
      return
    }
    if (row) {
      row.classList.add('mm-wiki-nav')
    }
    let bar = document.getElementById('mm-arcane-nav')
    if (!bar) {
      bar = document.createElement('nav')
      bar.id = 'mm-arcane-nav'
      bar.setAttribute('aria-label', 'Arcane Ledger')
      for (const [label, href] of arcaneNav) {
        const link = document.createElement('a')
        link.href = href
        link.target = '_blank'
        link.rel = 'noreferrer'
        link.textContent = label
        bar.append(link)
      }
    }
    let brand = document.getElementById('mm-brand')
    if (!brand) {
      brand = document.createElement('a')
      brand.id = 'mm-brand'
      brand.className = 'mm-brand'
      brand.href = 'https://arcaneledger.tools/'
      brand.target = '_blank'
      brand.rel = 'noreferrer'
      brand.setAttribute('aria-label', 'Arcane Ledger')
      brand.innerHTML = brandMarkup
    }
    if (bar.firstElementChild !== brand) {
      bar.prepend(brand)
    }
    if (bar.previousElementSibling !== block) {
      block.insertAdjacentElement('afterend', bar)
    }
    let chars = document.getElementById('mm-chars')
    if (!chars) {
      chars = document.createElement('div')
      chars.id = 'mm-chars'
    }
    if (chars.previousElementSibling !== bar) {
      bar.insertAdjacentElement('afterend', chars)
    }
    paintCharBar()
    const stray = bar.querySelector('button[data-mm-loot]')
    if (stray) {
      stray.remove()
    }
  }

  function ensureLootButton() {
    const row = wikiMenuRow()
    if (!row) {
      return
    }
    let loot = row.querySelector(':scope > button[data-mm-loot]')
    if (!loot) {
      loot = document.createElement('button')
      loot.type = 'button'
      loot.dataset.mmLoot = '1'
      loot.textContent = 'Loot'
      loot.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        lootOpen = !lootOpen
        ensureLoot()
      })
      row.append(loot)
    }
  }

  function paintFrames() {
    const dark = darkOn()
    for (const el of document.querySelectorAll('[style*="--card"], .bg-card, .parchment')) {
      if (el.closest('.iw')) {
        el.classList.remove('mm-frame')
        continue
      }
      el.classList.toggle('mm-frame', dark)
    }
  }

  function loadJson(key, fallback) {
    try {
      const value = JSON.parse(page.localStorage.getItem(key) || '')
      return value ?? fallback
    } catch {
      return fallback
    }
  }

  const wikiClass = {
    ARC: 'archer',
    BRD: 'bard',
    BST: 'beastmaster',
    CLR: 'cleric',
    DRU: 'druid',
    ELE: 'elementalist',
    ENC: 'enchanter',
    FTR: 'fighter',
    INQ: 'inquisitor',
    MNK: 'monk',
    NEC: 'necromancer',
    PAL: 'paladin',
    RNG: 'ranger',
    ROG: 'rogue',
    SHD: 'shadow_knight',
    SHM: 'shaman',
    SPB: 'spellblade',
    WIZ: 'wizard',
  }

  function wikiGuild() {
    const saved = GM_getValue('guild-wiki-cache', null)
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
      return { ready: false, guilds: [], guildId: '', sheets: [] }
    }
    return {
      ready: Boolean(saved.ready),
      guilds: Array.isArray(saved.guilds) ? saved.guilds : [],
      guildId: typeof saved.guildId === 'string' ? saved.guildId : '',
      sheets: Array.isArray(saved.sheets) ? saved.sheets : [],
    }
  }

  function arcaneRoster() {
    const data = readGear()
    const local = (Array.isArray(data.characters) ? data.characters : []).filter((row) => row && row.id && row.name)
    const guildPeople = wikiGuild().sheets.filter((row) => row && row.id && row.name)
    const characters = [...local]
    const seen = new Set(local.map((row) => row.id))
    const names = new Set(local.map((row) => String(row.name || '').trim().toLowerCase() + '|' + String(row.class || '').trim().toUpperCase()))
    for (const row of guildPeople) {
      const key = String(row.name || '').trim().toLowerCase() + '|' + String(row.class || '').trim().toUpperCase()
      if (seen.has(row.id) || names.has(key)) {
        continue
      }
      seen.add(row.id)
      names.add(key)
      characters.push(row)
    }
    const selectedId = characters.some((row) => row.id === data.view)
      ? data.view
      : (characters.some((row) => row.id === data.active) ? data.active : '')
    const character = characters.find((row) => row.id === selectedId) || characters[0] || null
    return { characters, character }
  }

  function paintGuildChoices(parent) {
    const guilds = wikiGuild().guilds
    if (!guilds.length) {
      return
    }
    const selected = wikiGuild().guildId
    const row = document.createElement('div')
    row.className = 'mm-static'
    const label = document.createElement('span')
    label.className = 'mm-who'
    label.textContent = 'Guild'
    row.append(label)
    for (const guild of guilds) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = guild.name
      if (guild.id === selected) {
        button.classList.add('mm-on')
      }
      button.addEventListener('click', () => {
        GM_setValue('guild-selected', guild.id)
        const box = document.getElementById('mm-chars')
        if (box) {
          box.dataset.sig = ''
        }
        const gear = document.getElementById('mm-gear')
        if (gear) {
          gear.dataset.sig = ''
        }
        gradeCache = { key: '', map: null }
        refreshGuildNeeds(true)
      })
      row.append(button)
    }
    parent.append(row)
    const members = wikiGuild().sheets.filter((person) => person && person.id && person.name)
    if (!members.length) {
      return
    }
    const data = readGear()
    const local = Array.isArray(data.characters) ? data.characters : []
    const active = arcaneRoster().character
    const memberRow = document.createElement('div')
    memberRow.className = 'mm-static'
    const memberLabel = document.createElement('span')
    memberLabel.className = 'mm-who'
    memberLabel.textContent = 'Members'
    memberRow.append(memberLabel)
    for (const person of members) {
      const button = document.createElement('button')
      button.type = 'button'
      const named = classLabel[person.class] || person.class || ''
      button.textContent = named ? `${person.name} · ${named} ${person.level}` : `${person.name} · ${person.level}`
      const same = active && (
        active.id === person.id
        || (String(active.name || '').trim().toLowerCase() === String(person.name || '').trim().toLowerCase()
          && String(active.class || '').trim().toUpperCase() === String(person.class || '').trim().toUpperCase())
      )
      if (same) {
        button.classList.add('mm-on')
      }
      button.addEventListener('click', () => {
        const match = local.find((row) => row && row.id === person.id)
          || local.find((row) => row && String(row.name || '').trim().toLowerCase() === String(person.name || '').trim().toLowerCase()
            && String(row.class || '').trim().toUpperCase() === String(person.class || '').trim().toUpperCase())
        chooseCharacter(match ? match.id : person.id)
      })
      memberRow.append(button)
    }
    parent.append(memberRow)
  }

  function paintStaticChoices(parent) {
    const groups = Array.isArray(page.__mmGroups) ? page.__mmGroups : []
    const selected = staticPrefs().selected
    if (!groups.length && !selected) {
      return
    }
    const row = document.createElement('div')
    row.className = 'mm-static'
    const label = document.createElement('span')
    label.className = 'mm-who'
    label.textContent = 'Static'
    row.append(label)
    const shown = groups.length ? groups : [{ id: selected, name: 'This static' }]
    for (const group of shown) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = group.name
      button.classList.toggle('mm-on', group.id === selected)
      button.addEventListener('click', () => {
        const prefs = staticPrefs()
        saveStaticPrefs({ selected: group.id, publish: prefs.publish || {} })
        refreshStaticCast(true)
      })
      row.append(button)
    }
    parent.append(row)
  }

  function modeMap() {
    const saved = loadJson(modeKey, {})
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
      return {}
    }
    return saved
  }

  function modeFor(id, fallback) {
    const mode = modeMap()[id]
    if (mode === 'group' || mode === 'solo') {
      return mode
    }
    return fallback === 'group' ? 'group' : 'solo'
  }

  function rememberMode(id, mode) {
    if (!id) {
      return
    }
    const modes = modeMap()
    modes[id] = mode === 'group' ? 'group' : 'solo'
    try {
      page.localStorage.setItem(modeKey, JSON.stringify(modes))
    } catch {
      /* private mode */
    }
  }

  function pickFor(character, fallbackMode) {
    return {
      level: clampLevel(character.level),
      class: wikiClass[character.class] || '',
      mode: modeFor(character.id, fallbackMode),
    }
  }

  function clampLevel(value) {
    const level = Math.round(Number(value))
    if (!Number.isFinite(level)) {
      return 1
    }
    return Math.min(60, Math.max(1, level))
  }

  function storedYouLevel() {
    const saved = Math.round(Number(GM_getValue('mm-you-level', 0)))
    if (saved >= 1 && saved <= 60) {
      return saved
    }
    return 0
  }

  function rememberYouLevel(level) {
    const next = clampLevel(level)
    GM_setValue('mm-you-level', next)
    const input = document.getElementById('mm-you-level')
    if (input && document.activeElement !== input) {
      input.value = String(next)
    }
  }

  function conBand(low, high, you) {
    const gap = Math.round((low + high) / 2) - you
    if (gap >= 3) {
      return ['red', '#d93b3b']
    }
    if (gap >= 1) {
      return ['yellow', '#e8c547']
    }
    if (gap === 0) {
      return ['white', '#f2f2f2']
    }
    if (gap >= -3) {
      return ['blue', '#3b6fd9']
    }
    if (gap >= -6) {
      return ['light blue', '#6fc6ef']
    }
    if (gap >= -10) {
      return ['green', '#4caf50']
    }
    return ['light green', '#9be36b']
  }

  function ensureYouLevel(controls) {
    const wikiLabel = controls.level.closest('label')
    if (!wikiLabel || !controls.bar) {
      return
    }
    for (const node of wikiLabel.childNodes) {
      if (node.nodeType === 3 && node.textContent.includes("I'm level")) {
        node.textContent = 'Farming '
      }
    }
    controls.level.title = 'Level you are farming. The list follows this.'
    let label = document.getElementById('mm-you-level-label')
    if (!label) {
      label = document.createElement('label')
      label.id = 'mm-you-level-label'
      label.className = wikiLabel.className
      label.style.cssText = wikiLabel.style.cssText
      const input = document.createElement('input')
      input.id = 'mm-you-level'
      input.type = 'number'
      input.min = '1'
      input.max = '60'
      input.className = controls.level.className
      input.style.cssText = controls.level.style.cssText
      input.setAttribute('aria-label', "I'm level")
      input.title = 'Your level. The colors follow this.'
      const saved = storedYouLevel() || clampLevel(controls.level.value)
      input.value = String(saved)
      if (!storedYouLevel()) {
        GM_setValue('mm-you-level', saved)
      }
      label.append(document.createTextNode("I'm level "), input)
      input.addEventListener('input', () => {
        rememberYouLevel(input.value)
        paintCons()
      })
      controls.bar.insertBefore(label, wikiLabel)
    }
    const input = document.getElementById('mm-you-level')
    const saved = storedYouLevel()
    if (input && saved && document.activeElement !== input && input.value !== String(saved)) {
      input.value = String(saved)
    }
  }

  function paintCons() {
    if (page.location.pathname !== '/leveling') {
      return
    }
    const you = storedYouLevel()
    if (!you) {
      return
    }
    const controls = findLeveling()
    const farm = controls ? clampLevel(controls.level.value) : you
    for (const square of document.querySelectorAll('span[title^="About "]')) {
      const row = square.parentElement
      const levelText = row && row.querySelector('span.ml-auto')
      const nums = levelText ? String(levelText.textContent).match(/\d+/g) : null
      if (!nums) {
        continue
      }
      const [name, hex] = conBand(Number(nums[0]), Number(nums[nums.length - 1]), you)
      square.title = `About ${name} to level ${you}`
      square.style.background = hex
    }
    let note = document.getElementById('mm-con-note')
    if (controls && farm !== you) {
      if (!note) {
        note = document.createElement('p')
        note.id = 'mm-con-note'
        note.className = 'text-sm'
        note.style.margin = '8px 0 0'
        note.style.color = 'hsl(var(--muted-foreground))'
        controls.bar.insertAdjacentElement('afterend', note)
      }
      note.textContent = `Colors against level ${you}`
    } else if (note) {
      note.remove()
    }
  }

  let conWatch = false
  const zoneGearCache = new Map()

  function gainColor(gain, best) {
    const ratio = best > 0 ? gain / best : 1
    if (ratio >= 0.85) {
      return ['#74c483', 'Big upgrade']
    }
    if (ratio >= 0.55) {
      return ['#86b6ff', 'Solid upgrade']
    }
    if (ratio >= 0.3) {
      return ['#cfa64e', 'Small upgrade']
    }
    return ['#e07a6e', 'Tiny upgrade']
  }

  function farmingLevel() {
    const controls = findLeveling()
    return controls ? clampLevel(controls.level.value) : 1
  }

  function className(code) {
    const names = {
      ARC: 'Archer', BRD: 'Bard', BST: 'Beastmaster', CLR: 'Cleric', DRU: 'Druid',
      ELE: 'Elementalist', ENC: 'Enchanter', FTR: 'Fighter', INQ: 'Inquisitor', MNK: 'Monk',
      NEC: 'Necromancer', PAL: 'Paladin', RNG: 'Ranger', ROG: 'Rogue', SHD: 'Shadow Knight',
      SHM: 'Shaman', SPB: 'Spellblade', WIZ: 'Wizard',
    }
    return names[code] || code || ''
  }

  function levelingClassCode() {
    const controls = findLeveling()
    if (!controls) {
      return ''
    }
    const value = controls.klass.value
    const found = Object.entries(wikiClass).find(([, slug]) => slug === value)
    return found ? found[0] : ''
  }

  function characterForClass(code) {
    const { characters, character } = arcaneRoster()
    if (character && (!code || character.class === code)) {
      return character
    }
    return characters.find((row) => row.class === code) || null
  }

  function levelPair(text) {
    const nums = String(text || '').match(/\d+/g)
    if (!nums) {
      return null
    }
    return { low: Number(nums[0]), high: Number(nums[nums.length - 1]) }
  }

  function dropLabel(drop) {
    if (typeof drop === 'string') {
      return drop.trim()
    }
    if (!drop || typeof drop !== 'object') {
      return ''
    }
    const nested = drop.item && typeof drop.item === 'object' ? drop.item : null
    return String(drop.item_name || drop.name || (nested && (nested.item_name || nested.name)) || '').trim()
  }

  function pageZones() {
    const zones = []
    const seen = new Set()
    for (const link of document.querySelectorAll('main a[href^="/zones/"]')) {
      if (link.closest('#mm-place-gear, #mm-power-level, #mm-farm-mats, #mm-farm-gear, #mm-mob-types')) {
        continue
      }
      const slug = (link.getAttribute('href') || '').replace(/^\/zones\//, '').split(/[?#]/)[0]
      if (!slug || slug.includes('/') || seen.has(slug)) {
        continue
      }
      seen.add(slug)
      zones.push({ slug, name: link.textContent.replace(/\s+/g, ' ').trim() || slug })
      if (zones.length >= 12) {
        break
      }
    }
    return zones
  }

  function cardOf(link) {
    let node = link.parentElement
    let card = node
    while (node && node.parentElement && node.parentElement.tagName !== 'MAIN') {
      const zones = node.parentElement.querySelectorAll('a[href^="/zones/"]')
      if (zones.length !== 1) {
        break
      }
      card = node.parentElement
      node = node.parentElement
    }
    return card
  }

  function readZoneCards() {
    const bySlug = new Map()
    for (const link of document.querySelectorAll('main a[href^="/zones/"]')) {
      const slug = (link.getAttribute('href') || '').replace(/^\/zones\//, '').split(/[?#]/)[0]
      if (!slug || slug.includes('/') || bySlug.has(slug)) {
        continue
      }
      const card = cardOf(link)
      const named = []
      if (card) {
        for (const npcLink of card.querySelectorAll('a[href^="/npcs/"]')) {
          const row = npcLink.closest('li') || npcLink.parentElement
          const drops = row
            ? [...row.querySelectorAll('a[href^="/items/"]')].map((item) => item.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean)
            : []
          named.push({
            npc: {
              name: npcLink.textContent.replace(/\s+/g, ' ').trim(),
              level: row ? row.textContent : '',
            },
            drops,
          })
        }
      }
      bySlug.set(slug, { named })
    }
    return bySlug
  }

  let placeQuery = ''

  function catalogZones(byId) {
    const names = new Set()
    for (const item of Object.values(byId || {})) {
      for (const drop of Array.isArray(item && item.z) ? item.z : []) {
        const zone = drop && drop[1] ? String(drop[1]).trim() : ''
        if (zone) {
          names.add(zone)
        }
      }
    }
    for (const camp of powerCampList()) {
      if (camp.zone) {
        names.add(camp.zone)
      }
    }
    return [...names].sort((left, right) => left.localeCompare(right))
  }

  function placeCanonZone(name, zones) {
    const raw = String(name || '').replace(/\s+/g, ' ').trim()
    const list = Array.isArray(zones) ? zones : []
    const exact = list.find((zone) => zone.toLowerCase() === raw.toLowerCase())
    if (exact) {
      return exact
    }
    const stripped = raw.replace(/\s+\d+$/, '').trim()
    const hit = list.find((zone) => zone.toLowerCase() === stripped.toLowerCase())
    return hit || stripped || raw
  }

  function placeZoneSlug(zone) {
    const camp = placeZoneCamps(zone)[0]
    return camp && camp.slug ? camp.slug : itemSlug(zone)
  }

  function placeZoneCamps(zone) {
    const want = String(zone || '').trim().toLowerCase()
    return powerCampList().filter((camp) => camp.zone.toLowerCase() === want)
  }

  function placeZoneRange(camps) {
    let low = 99
    let high = 0
    for (const camp of camps) {
      const pair = levelPair(camp.level)
      if (!pair) {
        continue
      }
      low = Math.min(low, pair.low)
      high = Math.max(high, pair.high)
    }
    return low < 99 ? `${low}-${high}` : ''
  }

  function placeIsNamed(name) {
    return !/^(a|an|the) /i.test(String(name || '').trim())
  }

  function placeZoneDropIndex(zone, byId) {
    const want = String(zone || '').trim().toLowerCase()
    const byNpc = new Map()
    for (const item of Object.values(byId || {})) {
      if (!item || !item.n) {
        continue
      }
      for (const drop of Array.isArray(item.z) ? item.z : []) {
        if (!drop || String(drop[1] || '').trim().toLowerCase() !== want) {
          continue
        }
        const npc = String(drop[0] || '').trim()
        if (!npc) {
          continue
        }
        const key = npc.toLowerCase()
        const list = byNpc.get(key) || []
        if (!list.some((row) => row.name === item.n)) {
          list.push({ name: item.n, item })
        }
        byNpc.set(key, list)
      }
    }
    return byNpc
  }

  function placeNpcDrops(npc, dropIndex, character, byId, weights, you) {
    const rows = []
    for (const drop of dropIndex.get(String(npc || '').trim().toLowerCase()) || []) {
      let gain = 0
      let upgrade = false
      if (character && canWear(drop.item, character) && hasScore(drop.item) && !(drop.item.l && Number(drop.item.l) > you)) {
        const result = bestGain(drop.item, character, byId, weights)
        if (result && !result.worn && result.gain > 0) {
          gain = result.gain
          upgrade = true
        }
      }
      rows.push({ name: drop.name, gain, upgrade })
    }
    rows.sort((left, right) => Number(right.upgrade) - Number(left.upgrade) || right.gain - left.gain || left.name.localeCompare(right.name))
    return rows
  }

  function placeZoneMobs(zone, dropIndex) {
    const camps = placeZoneCamps(zone).slice()
    const seen = new Set(camps.map((camp) => camp.name.toLowerCase()))
    for (const npc of dropIndex.keys()) {
      if (seen.has(npc)) {
        continue
      }
      camps.push({ slug: '', zone, name: npc, level: '' })
    }
    camps.sort((left, right) => {
      const leftPair = levelPair(left.level)
      const rightPair = levelPair(right.level)
      const leftMid = leftPair ? Math.round((leftPair.low + leftPair.high) / 2) : 99
      const rightMid = rightPair ? Math.round((rightPair.low + rightPair.high) / 2) : 99
      return leftMid - rightMid || left.name.localeCompare(right.name)
    })
    return camps
  }

  function placeHuntMobs(camps, you) {
    const hunt = camps.filter((camp) => {
      const pair = levelPair(camp.level)
      return pair && pair.high >= you - 3 && pair.low <= you + 1
    })
    if (hunt.length) {
      return hunt
    }
    return camps.slice().sort((left, right) => {
      const leftPair = levelPair(left.level)
      const rightPair = levelPair(right.level)
      const leftGap = leftPair ? Math.abs(Math.round((leftPair.low + leftPair.high) / 2) - you) : 99
      const rightGap = rightPair ? Math.abs(Math.round((rightPair.low + rightPair.high) / 2) - you) : 99
      return leftGap - rightGap || left.name.localeCompare(right.name)
    }).slice(0, 8)
  }

  function placeOpenZone(zone) {
    placeQuery = zone
    const box = document.getElementById('mm-place-gear')
    const select = box && box.querySelector('select')
    if (select) {
      select.value = zone
    }
    if (box) {
      box.dataset.sig = ''
    }
    paintPlaceGear()
  }

  function placeEnsureSelect(box) {
    if (box.querySelector('select[aria-label="Place"]')) {
      return
    }
    const title = box.querySelector('h2') || document.createElement('h2')
    title.textContent = 'Gear in a place'
    const note = box.querySelector('.mm-farm-note') || document.createElement('p')
    note.className = 'mm-farm-note'
    const picks = document.createElement('div')
    picks.className = 'mm-place-picks'
    const label = document.createElement('label')
    label.textContent = 'Place'
    const select = document.createElement('select')
    select.setAttribute('aria-label', 'Place')
    label.append(select)
    picks.append(label)
    const results = box.querySelector('.mm-place-results') || document.createElement('div')
    results.className = 'mm-place-results'
    box.replaceChildren(title, note, picks, results)
    select.addEventListener('change', () => {
      placeQuery = select.value
      box.dataset.sig = ''
      paintPlaceGear()
    })
  }

  function placeAppendMob(parent, camp, drops, mats, you, bestShown, showDrops) {
    const line = document.createElement('div')
    line.className = 'mm-place-row'
    const pair = levelPair(camp.level)
    if (pair) {
      const [band, hex] = conBand(pair.low, pair.high, you)
      line.append(powerConSquare(band, hex, `About ${band} to level ${you}`))
    }
    const npcLink = document.createElement('a')
    npcLink.href = `/npcs/${itemSlug(camp.name)}`
    npcLink.textContent = camp.name
    line.append(npcLink)
    if (camp.level) {
      const level = document.createElement('span')
      level.className = 'mm-farm-level'
      level.textContent = camp.level
      line.append(level)
    }
    parent.append(line)
    if (!showDrops) {
      return
    }
    const upgrades = drops.filter((piece) => piece.upgrade)
    const shownDrops = upgrades.length ? upgrades : drops.slice(0, 6)
    if (!mats.length && !shownDrops.length) {
      return
    }
    const dropLine = document.createElement('p')
    dropLine.className = 'mm-place-drop'
    const bits = []
    for (const mat of mats) {
      bits.push({ name: mat.rate ? `${mat.name} ${mat.rate}%` : mat.name, href: mat.name, upgrade: false, gain: 0 })
    }
    for (const piece of shownDrops) {
      bits.push({ name: piece.name, href: piece.name, upgrade: piece.upgrade, gain: piece.gain })
    }
    bits.forEach((piece, index) => {
      if (index) {
        dropLine.append(document.createTextNode(' · '))
      }
      const link = document.createElement('a')
      link.href = `/items/${itemSlug(piece.href)}`
      link.textContent = piece.name
      dropLine.append(link)
      if (piece.upgrade) {
        const gain = document.createElement('span')
        const [color, label] = gainColor(piece.gain, bestShown)
        gain.className = 'mm-up'
        gain.style.color = color
        gain.title = label
        gain.textContent = formatGain(piece.gain)
        dropLine.append(gain)
      }
    })
    parent.append(dropLine)
  }

  function placeFillCard(card, zone, open, character, byId, weights, you) {
    const dropIndex = placeZoneDropIndex(zone, byId)
    const camps = placeZoneMobs(zone, dropIndex)
    const loot = powerLootList()
    const title = document.createElement('h3')
    const zoneLink = document.createElement('a')
    zoneLink.href = `/zones/${placeZoneSlug(zone)}`
    zoneLink.textContent = zone
    zoneLink.addEventListener('click', (event) => {
      if (open) {
        return
      }
      event.preventDefault()
      placeOpenZone(zone)
    })
    title.append(zoneLink)
    card.append(title)
    const meta = document.createElement('p')
    meta.className = 'mm-place-meta'
    const range = placeZoneRange(camps)
    meta.textContent = range
      ? `zone ${range} · ${camps.length} monsters`
      : `${camps.length} monsters`
    card.append(meta)
    const shown = open ? camps : placeHuntMobs(camps.filter((camp) => !placeIsNamed(camp.name)), you)
    const namedAll = camps.filter((camp) => placeIsNamed(camp.name))
    const named = open ? namedAll : placeHuntMobs(namedAll, you).slice(0, 4)
    const common = open ? shown.filter((camp) => !placeIsNamed(camp.name)) : shown
    let bestShown = 0
    for (const camp of camps) {
      for (const piece of placeNpcDrops(camp.name, dropIndex, character, byId, weights, you)) {
        if (piece.gain > bestShown) {
          bestShown = piece.gain
        }
      }
    }
    if (common.length) {
      const label = document.createElement('p')
      label.className = 'mm-place-named'
      label.textContent = open ? `Monsters (${common.length})` : `Monsters at your level (${common.length})`
      card.append(label)
      for (const camp of common) {
        placeAppendMob(
          card,
          camp,
          placeNpcDrops(camp.name, dropIndex, character, byId, weights, you),
          loot.get(camp.name.toLowerCase()) || [],
          you,
          bestShown,
          open,
        )
      }
    }
    if (named.length) {
      const label = document.createElement('p')
      label.className = 'mm-place-named'
      label.textContent = `Named (${named.length})`
      card.append(label)
      for (const camp of named) {
        placeAppendMob(
          card,
          camp,
          placeNpcDrops(camp.name, dropIndex, character, byId, weights, you),
          loot.get(camp.name.toLowerCase()) || [],
          you,
          bestShown,
          true,
        )
      }
    }
    if (!camps.length) {
      const empty = document.createElement('p')
      empty.className = 'mm-farm-note'
      empty.textContent = `No monsters are listed for ${zone}.`
      card.append(empty)
    }
  }

  function paintPlaceGear() {
    if (page.location.pathname !== '/leveling') {
      const stale = document.getElementById('mm-place-gear')
      if (stale) {
        stale.remove()
      }
      return
    }
    const heading = [...document.querySelectorAll('main h2')].find((node) => /^your route/i.test(node.textContent.trim()))
    if (!heading || !heading.parentElement) {
      return
    }
    let box = document.getElementById('mm-place-gear')
    if (!box) {
      box = document.createElement('section')
      box.id = 'mm-place-gear'
      box.setAttribute('aria-label', 'Gear in a place')
    }
    placeEnsureSelect(box)
    const power = document.getElementById('mm-power-level')
    const farm = document.getElementById('mm-farm-gear')
    const anchor = power && power.parentElement === heading.parentElement
      ? power
      : farm && farm.parentElement === heading.parentElement
        ? farm
        : heading
    if (box.nextElementSibling !== anchor) {
      heading.parentElement.insertBefore(box, anchor)
    }
    const you = storedYouLevel() || farmingLevel()
    const code = levelingClassCode()
    const character = characterForClass(code)
    const data = readGear()
    const zones = catalogZones(data.byId)
    const select = box.querySelector('select[aria-label="Place"]')
    if (select && select.dataset.sig !== zones.join('|')) {
      select.dataset.sig = zones.join('|')
      const keep = placeQuery
      select.replaceChildren()
      const all = document.createElement('option')
      all.value = ''
      all.textContent = 'Zones on this page'
      select.append(all)
      for (const zone of zones) {
        const option = document.createElement('option')
        option.value = zone
        option.textContent = zone
        select.append(option)
      }
      select.value = zones.includes(keep) ? keep : ''
      if (select.value !== keep) {
        placeQuery = select.value
      }
    } else if (select && document.activeElement !== select && select.value !== placeQuery) {
      select.value = zones.includes(placeQuery) ? placeQuery : ''
    }
    const note = box.querySelector('.mm-farm-note')
    const who = character ? `${character.name} · ${className(character.class)} ${character.level}` : 'this class'
    const levelZones = pageZones()
    if (note) {
      note.textContent = character
        ? `Pick a zone and this shows every monster there, the level, and what it has, for ${who}.`
        : 'Pick a zone and this shows every monster there, the level, and what it has.'
    }
    const signature = `${placeQuery}|${you}|${code}|${character ? character.id : ''}|${data.rev}|${zones.length}|${levelZones.map((zone) => zone.slug).join(',')}`
    if (box.dataset.sig === signature) {
      return
    }
    box.dataset.sig = signature
    const results = box.querySelector('.mm-place-results')
    if (!results) {
      return
    }
    results.replaceChildren()
    const query = placeQuery.trim()
    const weights = character ? weightsFor(character, data.classWeights) : {}
    const byId = data.byId || {}
    const cards = document.createElement('div')
    cards.className = 'mm-place-cards'
    if (!query) {
      const start = []
      const seen = new Set()
      const source = levelZones.length ? levelZones.map((zone) => zone.name) : zones.slice(0, 6)
      for (const raw of source) {
        const zone = placeCanonZone(raw, zones)
        const key = zone.toLowerCase()
        if (!zone || seen.has(key)) {
          continue
        }
        seen.add(key)
        start.push(zone)
      }
      for (const zone of start) {
        const card = document.createElement('article')
        card.className = 'mm-place-card'
        placeFillCard(card, zone, false, character, byId, weights, you)
        cards.append(card)
      }
      if (!start.length) {
        const empty = document.createElement('p')
        empty.className = 'mm-farm-note'
        empty.textContent = 'Pick a place to see every monster there and what it has.'
        results.append(empty)
        return
      }
      results.append(cards)
      return
    }
    const zone = placeCanonZone(query, zones)
    const card = document.createElement('article')
    card.className = 'mm-place-card mm-place-open'
    placeFillCard(card, zone, true, character, byId, weights, you)
    cards.append(card)
    results.append(cards)
  }

  function paintFarmGear() {
    if (page.location.pathname !== '/leveling') {
      const stale = document.getElementById('mm-farm-gear')
      if (stale) {
        stale.remove()
      }
      return
    }
    const heading = [...document.querySelectorAll('main h2')].find((node) => /^your route/i.test(node.textContent.trim()))
    if (!heading || !heading.parentElement) {
      return
    }
    let box = document.getElementById('mm-farm-gear')
    if (!box) {
      box = document.createElement('section')
      box.id = 'mm-farm-gear'
      box.setAttribute('aria-label', 'Where should I farm?')
    }
    if (box.nextElementSibling !== heading) {
      heading.parentElement.insertBefore(box, heading)
    }
    const farm = farmingLevel()
    const you = storedYouLevel() || farm
    const code = levelingClassCode()
    const character = characterForClass(code)
    const zones = pageZones()
    const data = readGear()
    const signature = `${farm}|${you}|${code}|${character ? character.id : ''}|${zones.map((zone) => zone.slug).join(',')}|${data.rev}|${zones.filter((zone) => zoneGearCache.has(zone.slug)).length}`
    if (box.dataset.sig === signature) {
      return
    }
    const missing = zones.filter((zone) => !zoneGearCache.has(zone.slug))
    if (missing.length) {
      const found = readZoneCards()
      for (const zone of missing) {
        zoneGearCache.set(zone.slug, found.get(zone.slug) || { named: [] })
      }
    }
    box.dataset.sig = signature
    box.replaceChildren()
    const title = document.createElement('h2')
    title.textContent = 'Where should I farm?'
    const note = document.createElement('p')
    note.className = 'mm-farm-note'
    const who = character ? `${character.name} · ${className(character.class)} ${character.level}` : 'this class'
    note.textContent = `Camps at level ${farm} and under that drop upgrades for ${who}. However far down. Colors against level ${you}.`
    box.append(title, note)
    if (!character) {
      const empty = document.createElement('p')
      empty.className = 'mm-farm-note'
      empty.textContent = 'Pick a character and this lists where to farm their upgrades.'
      box.append(empty)
      return
    }
    const weights = weightsFor(character, data.classWeights)
    const byId = data.byId || {}
    const byName = data.byName || {}
    const sections = []
    let bestShown = 0
    for (const zone of zones) {
      const payload = zoneGearCache.get(zone.slug)
      const named = payload && Array.isArray(payload.named) ? payload.named : []
      const camps = []
      for (const row of named) {
        const npc = row && row.npc ? row.npc : row
        const pair = npc && levelPair(npc.level)
        if (!npc || !npc.name || !pair || pair.high > farm) {
          continue
        }
        const drops = Array.isArray(row.drops) ? row.drops : []
        const gear = []
        const seenItem = new Set()
        for (const drop of drops) {
          const label = dropLabel(drop)
          const id = byName[gearName(label)]
          const item = id == null ? null : byId[String(id)]
          if (!label || !item || seenItem.has(String(item.i))) {
            continue
          }
          if (code && !itemWears(item, code)) {
            continue
          }
          if (!code && !itemWears(item, character.class)) {
            continue
          }
          if (item.l && Number(item.l) > you) {
            continue
          }
          const result = bestGain(item, character, byId, weights)
          if (!result || result.worn || !(result.gain > 0)) {
            continue
          }
          seenItem.add(String(item.i))
          gear.push({ name: item.n || label, gain: result.gain })
        }
        if (!gear.length) {
          continue
        }
        gear.sort((left, right) => right.gain - left.gain || left.name.localeCompare(right.name))
        camps.push({ name: npc.name, level: npc.level, pair, gear: gear.slice(0, 6) })
      }
      if (!camps.length) {
        continue
      }
      camps.sort((left, right) => left.pair.high - right.pair.high || left.name.localeCompare(right.name))
      for (const camp of camps) {
        for (const piece of camp.gear) {
          if (piece.gain > bestShown) {
            bestShown = piece.gain
          }
        }
      }
      sections.push({ zone, camps })
    }
    for (const section of sections) {
      const zoneTitle = document.createElement('h3')
      const zoneLink = document.createElement('a')
      zoneLink.href = `/zones/${section.zone.slug}`
      zoneLink.textContent = section.zone.name
      zoneTitle.append(zoneLink)
      box.append(zoneTitle)
      for (const camp of section.camps) {
        const line = document.createElement('div')
        line.className = 'mm-farm-npc'
        const [band, hex] = conBand(camp.pair.low, camp.pair.high, you)
        const square = document.createElement('span')
        square.title = `About ${band} to level ${you}`
        square.style.cssText = `display:inline-block;width:10px;height:10px;margin-right:6px;background:${hex};border:1px solid hsl(var(--border));vertical-align:middle`
        const npcLink = document.createElement('a')
        npcLink.href = `/npcs/${itemSlug(camp.name)}`
        npcLink.textContent = camp.name
        const level = document.createElement('span')
        level.className = 'mm-farm-level'
        level.textContent = camp.level
        line.append(square, npcLink, level)
        const list = document.createElement('ul')
        for (const piece of camp.gear) {
          const item = document.createElement('li')
          const link = document.createElement('a')
          link.href = `/items/${itemSlug(piece.name)}`
          link.textContent = piece.name
          const gain = document.createElement('span')
          const [color, label] = gainColor(piece.gain, bestShown)
          gain.className = 'mm-up'
          gain.style.color = color
          gain.title = label
          gain.textContent = formatGain(piece.gain)
          item.append(link, gain)
          list.append(item)
        }
        box.append(line, list)
      }
    }
    if (!sections.length) {
      const empty = document.createElement('p')
      empty.className = 'mm-farm-note'
      empty.textContent = 'Nothing at this farming level or under is an upgrade.'
      box.append(empty)
    }
  }

  const powerCampText = "ailvorith\tAil'Vorith\ta bejeweled skeleton\t16\nailvorith\tAil'Vorith\ta Bloodynose quarreler\t~8-11\nailvorith\tAil'Vorith\ta Bloodynose schemer\t13-14\nailvorith\tAil'Vorith\ta Bloodynose sergeant\t15\nailvorith\tAil'Vorith\ta Bloodynose spooker\t13-14\nailvorith\tAil'Vorith\ta Bloodynose witch doctor\t15\nailvorith\tAil'Vorith\ta bubbling oozeling\t5-7\nailvorith\tAil'Vorith\ta cave myconid\t5-7\nailvorith\tAil'Vorith\ta cave snake\t7-9\nailvorith\tAil'Vorith\ta cave sporeling\t2-3\nailvorith\tAil'Vorith\ta charred acolyte\t15\nailvorith\tAil'Vorith\ta city guard\t50+\nailvorith\tAil'Vorith\ta crowned skeleton\t16-17\nailvorith\tAil'Vorith\ta crystallized skeleton\t35-39\nailvorith\tAil'Vorith\ta cultist\t14 - 17\nailvorith\tAil'Vorith\ta cultist priestess\t5-7\nailvorith\tAil'Vorith\ta dark widow\t28-30\nailvorith\tAil'Vorith\ta deep beetle\t2-4\nailvorith\tAil'Vorith\ta Deepcut overseer\t5-6\nailvorith\tAil'Vorith\ta Deepgulp berserker\t10-11\nailvorith\tAil'Vorith\ta Deepgulp explorer\t5-7\nailvorith\tAil'Vorith\ta Deepgulp hunter\t10-11\nailvorith\tAil'Vorith\ta Deepgulp runt\t5-7\nailvorith\tAil'Vorith\ta Deepgulp scavenger\t10-11\nailvorith\tAil'Vorith\ta Deepgulp warrior\t10-11\nailvorith\tAil'Vorith\ta dirty dissolver\t6-7\nailvorith\tAil'Vorith\ta disgraced friar\t5-7\nailvorith\tAil'Vorith\ta dunes madman\t10\nailvorith\tAil'Vorith\ta dusty tracker\t~15\nailvorith\tAil'Vorith\ta failed experiment\t9-11\nailvorith\tAil'Vorith\ta Fellstone shaman\t9-11\nailvorith\tAil'Vorith\ta Fellstone tracker\t8-10\nailvorith\tAil'Vorith\ta filth forager\t7\nailvorith\tAil'Vorith\ta fleshless seer\t~50-54\nailvorith\tAil'Vorith\ta forsaken soul\t9-11\nailvorith\tAil'Vorith\ta fossergrim watcher\t9-11\nailvorith\tAil'Vorith\ta gnomish architect\t11-13\nailvorith\tAil'Vorith\ta gnomish engineer\t11 to 13\nailvorith\tAil'Vorith\ta gnomish surveyor\t11-13\nailvorith\tAil'Vorith\ta goblin sneak\t8-10\nailvorith\tAil'Vorith\ta goblin troublemaker\t9\nailvorith\tAil'Vorith\ta grave robber\t6\nailvorith\tAil'Vorith\ta hired tracker\t31-33\nailvorith\tAil'Vorith\ta hopeful pledge\t10\nailvorith\tAil'Vorith\ta houseless hacker\t7\nailvorith\tAil'Vorith\ta juvenile shark\t3-5\nailvorith\tAil'Vorith\ta majestic skeleton\t16\nailvorith\tAil'Vorith\ta muttering detainee\t3-4\nailvorith\tAil'Vorith\ta noble skeleton\t15\nailvorith\tAil'Vorith\ta predatory spider\t42\nailvorith\tAil'Vorith\ta risen zombie\t7 - 11\nailvorith\tAil'Vorith\ta rogue elemental\t9-11\nailvorith\tAil'Vorith\ta separated skull\t8 - 11\nailvorith\tAil'Vorith\ta sickened ashira\t15\nailvorith\tAil'Vorith\ta skeletal cavalier\t6-10\nailvorith\tAil'Vorith\ta skeletal cleric\t6 - 10\nailvorith\tAil'Vorith\ta skeletal deacon\t5-6\nailvorith\tAil'Vorith\ta skeletal guard\t~12-15\nailvorith\tAil'Vorith\ta skeletal marksman\t10\nailvorith\tAil'Vorith\ta skeletal researcher\t14-15\nailvorith\tAil'Vorith\ta skeletal slave\t31-32\nailvorith\tAil'Vorith\ta skeleton\t4-6\nailvorith\tAil'Vorith\ta Skintaker ritualist\t~11-14\nailvorith\tAil'Vorith\ta slime covered skeleton\t49-51\nailvorith\tAil'Vorith\ta sludge sifter\t3-6\nailvorith\tAil'Vorith\ta small beetle\t2-3\nailvorith\tAil'Vorith\ta soiled salvager\t7\nailvorith\tAil'Vorith\ta spectral remnant\t8-11\nailvorith\tAil'Vorith\ta stray elemental\t9-11\nailvorith\tAil'Vorith\ta sullen outcast\t7-8\nailvorith\tAil'Vorith\ta torn spirit\t9-11\nailvorith\tAil'Vorith\ta treacherous trainee\t6-7\nailvorith\tAil'Vorith\ta venerated spider\t27-29\nailvorith\tAil'Vorith\ta wandering skeleton\t30-32\nailvorith\tAil'Vorith\ta wandering soul\t9-11\nailvorith\tAil'Vorith\ta wererat fanatic\t10-12\nailvorith\tAil'Vorith\ta wererat lancer\t10-12\nailvorith\tAil'Vorith\ta wererat plaguespreader\t10-12\nailvorith\tAil'Vorith\ta wererat stalker\t10-12\nailvorith\tAil'Vorith\ta whirling elemental\t9-11\nailvorith\tAil'Vorith\ta Wyrmsbane crusader\t~15\nailvorith\tAil'Vorith\tAlaric Bromm\t~55\nailvorith\tAil'Vorith\tAllistaire the Black\t45\nailvorith\tAil'Vorith\tan agitated cultist\t5-7\nailvorith\tAil'Vorith\tan angry cultist\t5-7\nailvorith\tAil'Vorith\tan aspiring assassin\t7\nailvorith\tAil'Vorith\tan elder shadowbone\t10-12\nailvorith\tAil'Vorith\tan enslaved elf\t23-24\nailvorith\tAil'Vorith\tan infected inmate\t7\nailvorith\tAil'Vorith\tan infected prelate\t~50-54\nailvorith\tAil'Vorith\tan Unheard observer\t7\nailvorith\tAil'Vorith\tAriblast the Wicked\t10\nailvorith\tAil'Vorith\tBrahson the Butcher\t~17\nailvorith\tAil'Vorith\tBubbles\t9 - 13\nailvorith\tAil'Vorith\tCaptain Brey\t50\nailvorith\tAil'Vorith\tChief Glowgut\t13\nailvorith\tAil'Vorith\tCook Deepbite\t14-15\nailvorith\tAil'Vorith\tDario Numas\t10\nailvorith\tAil'Vorith\tDunemother Nezra\t32-33\nailvorith\tAil'Vorith\tFrimbus Darplefen\t14\nailvorith\tAil'Vorith\tHandmaiden Mira\t~52\nailvorith\tAil'Vorith\tHovarth Ezzadel\t51\nailvorith\tAil'Vorith\tJerek D'shadow\t16\nailvorith\tAil'Vorith\tMalchiok the Priest\t24-25\nailvorith\tAil'Vorith\tMerrisam Copperhelm\t24 - 26\nailvorith\tAil'Vorith\tResearcher Harseal\t16\nailvorith\tAil'Vorith\tRizik Goresnout\t~7\nailvorith\tAil'Vorith\tRunner Murtazam\t~50\nailvorith\tAil'Vorith\tSethrine the Unblinking\t7\nailvorith\tAil'Vorith\tSnar the Egg Collector\t8\nailvorith\tAil'Vorith\tSoulstitch\t31\nailvorith\tAil'Vorith\tToma the Two-Faced\t8-9\nailvorith\tAil'Vorith\tUnderboss Vekrizin\t10-12\nailvorith\tAil'Vorith\tYezkiel the Gatekeeper\t20+\nailvorith\tAil'Vorith\tZakariah Shriki\t31\nancient-crypt\tAncient Crypt\ta bandit\t10\nancient-crypt\tAncient Crypt\ta Blacktide acolyte\t23-24\nancient-crypt\tAncient Crypt\ta Blacktide bowman\t23-24\nancient-crypt\tAncient Crypt\ta Blacktide brute\t23-25\nancient-crypt\tAncient Crypt\ta Blacktide chef\t23-24\nancient-crypt\tAncient Crypt\ta Blacktide cleric\t23-24\nancient-crypt\tAncient Crypt\ta Blacktide guard\t23-24\nancient-crypt\tAncient Crypt\ta Blacktide mariner\t29\nancient-crypt\tAncient Crypt\ta Blacktide raider\t23-25\nancient-crypt\tAncient Crypt\ta Blacktide seer\t23-25\nancient-crypt\tAncient Crypt\ta Blacktide warmage\t23-24\nancient-crypt\tAncient Crypt\ta Bloodchain overseer\t25\nancient-crypt\tAncient Crypt\ta Bloodynose captain\t16\nancient-crypt\tAncient Crypt\ta Bloodynose hag\t15\nancient-crypt\tAncient Crypt\ta Bloodynose sergeant\t15\nancient-crypt\tAncient Crypt\ta Bloodynose spooker\t13-14\nancient-crypt\tAncient Crypt\ta Bloodynose stabber\t16-18\nancient-crypt\tAncient Crypt\ta Bloodynose voodooist\t15-18\nancient-crypt\tAncient Crypt\ta Bloodynose witch doctor\t15\nancient-crypt\tAncient Crypt\ta bodyguard\t26\nancient-crypt\tAncient Crypt\ta captured dockhand\t~23\nancient-crypt\tAncient Crypt\ta charred acolyte\t15\nancient-crypt\tAncient Crypt\ta cultist\t14 - 17\nancient-crypt\tAncient Crypt\ta deceptive trickster\t24+\nancient-crypt\tAncient Crypt\ta fallen sentinel\t19\nancient-crypt\tAncient Crypt\ta fleshless fighter\t22-24\nancient-crypt\tAncient Crypt\ta ghastly cook\t16\nancient-crypt\tAncient Crypt\ta ghoulish custodian\t16\nancient-crypt\tAncient Crypt\ta ghoulish librarian\t24\nancient-crypt\tAncient Crypt\ta gruff farmhand\t25\nancient-crypt\tAncient Crypt\ta henchman\t27\nancient-crypt\tAncient Crypt\ta hired tracker\t31-33\nancient-crypt\tAncient Crypt\ta lawbreaker\t17\nancient-crypt\tAncient Crypt\ta mad prophet\t~17\nancient-crypt\tAncient Crypt\ta Muggrah raider\t17-22\nancient-crypt\tAncient Crypt\ta poacher pathfinder\t28-30\nancient-crypt\tAncient Crypt\ta restless adept\t24+\nancient-crypt\tAncient Crypt\ta restless ghoul\t23-25\nancient-crypt\tAncient Crypt\ta shady farmer\t22-23\nancient-crypt\tAncient Crypt\ta skeletal acolyte\t17\nancient-crypt\tAncient Crypt\ta skeletal cleric\t6 - 10\nancient-crypt\tAncient Crypt\ta skeletal guard\t~12-15\nancient-crypt\tAncient Crypt\ta skeletal researcher\t14-15\nancient-crypt\tAncient Crypt\ta skeletal soldier\t17\nancient-crypt\tAncient Crypt\ta sly farmhand\t25\nancient-crypt\tAncient Crypt\ta traversed forefather\t16\nancient-crypt\tAncient Crypt\tan ashira ain guard\t16-19\nancient-crypt\tAncient Crypt\tan ashira supplier\t20+\nancient-crypt\tAncient Crypt\tan enraged fire elemental\t15\nancient-crypt\tAncient Crypt\tBaron Bigtent\t20\nancient-crypt\tAncient Crypt\tBrahson the Butcher\t~17\nancient-crypt\tAncient Crypt\tCommander Mangles\t20\nancient-crypt\tAncient Crypt\tGeneral Overlord Bloodynose\t21+\nancient-crypt\tAncient Crypt\tGhoulish Librarian\t25\nancient-crypt\tAncient Crypt\tKarif Jamah\t20+\nancient-crypt\tAncient Crypt\tLibrarian Gallier\t16\nancient-crypt\tAncient Crypt\tNizar al-Harith\t15\nancient-crypt\tAncient Crypt\tRarthan Wartide\t26\nancient-crypt\tAncient Crypt\tResearcher Harseal\t16\nancient-crypt\tAncient Crypt\tSkyseer Illya\t25\nblacktide-bay\tBlacktide Bay\ta beguiled builder\t~23\nblacktide-bay\tBlacktide Bay\ta Benu Dhai elder\t40\nblacktide-bay\tBlacktide Bay\ta Benu Dhai priest\t41\nblacktide-bay\tBlacktide Bay\ta Benu Dhai priestess\t41\nblacktide-bay\tBlacktide Bay\ta Blacktide acolyte\t23-24\nblacktide-bay\tBlacktide Bay\ta Blacktide bowman\t23-24\nblacktide-bay\tBlacktide Bay\ta Blacktide brute\t23-25\nblacktide-bay\tBlacktide Bay\ta Blacktide cleric\t23-24\nblacktide-bay\tBlacktide Bay\ta Blacktide mariner\t29\nblacktide-bay\tBlacktide Bay\ta Blacktide raider\t23-25\nblacktide-bay\tBlacktide Bay\ta Blacktide seer\t23-25\nblacktide-bay\tBlacktide Bay\ta Blacktide tracker\t23-24\nblacktide-bay\tBlacktide Bay\ta Blacktide warmage\t23-24\nblacktide-bay\tBlacktide Bay\ta Bloodchain champion\t23\nblacktide-bay\tBlacktide Bay\ta Bloodchain overseer\t25\nblacktide-bay\tBlacktide Bay\ta captured dockhand\t~23\nblacktide-bay\tBlacktide Bay\ta crocodile breeder\t38~\nblacktide-bay\tBlacktide Bay\ta cult attendant\t46\nblacktide-bay\tBlacktide Bay\ta Dustrend kennel master\t35\nblacktide-bay\tBlacktide Bay\ta Fellstone ragecaller\t9-11\nblacktide-bay\tBlacktide Bay\ta Fellstone ritualist\t14\nblacktide-bay\tBlacktide Bay\ta Fellstone tracker\t8-10\nblacktide-bay\tBlacktide Bay\ta fungal disperser\t~14\nblacktide-bay\tBlacktide Bay\ta gloom widow matron\t11\nblacktide-bay\tBlacktide Bay\ta gnomish architect\t11-13\nblacktide-bay\tBlacktide Bay\ta gnomish engineer\t11 to 13\nblacktide-bay\tBlacktide Bay\ta gnomish surveyor\t11-13\nblacktide-bay\tBlacktide Bay\ta lingering ghost\t31-32\nblacktide-bay\tBlacktide Bay\ta net weaver\t12\nblacktide-bay\tBlacktide Bay\ta pale senior\t42\nblacktide-bay\tBlacktide Bay\ta priestess of Kravvin\t32\nblacktide-bay\tBlacktide Bay\ta ratman sentry\t35\nblacktide-bay\tBlacktide Bay\ta shadow wolf\t12-15\nblacktide-bay\tBlacktide Bay\ta shady poacher\t34\nblacktide-bay\tBlacktide Bay\ta Skri'Var ambusher\t~36-37\nblacktide-bay\tBlacktide Bay\ta smuggler lookout\t28-30\nblacktide-bay\tBlacktide Bay\ta timber wolf\t~7-8\nblacktide-bay\tBlacktide Bay\ta tormented guardian\t47-50\nblacktide-bay\tBlacktide Bay\ta wandering skeleton\t30-32\nblacktide-bay\tBlacktide Bay\tan enslaved elf\t23-24\nblacktide-bay\tBlacktide Bay\tan enthralled adventurer\t~40\nblacktide-bay\tBlacktide Bay\tan orc supplier\t26-28\nblacktide-bay\tBlacktide Bay\tan unblinking overseer\t~35\nblacktide-bay\tBlacktide Bay\tAssassin Relki\t25\nblacktide-bay\tBlacktide Bay\tBloodchain Champion\t23\nblacktide-bay\tBlacktide Bay\tCaptain Kruush\t29\nblacktide-bay\tBlacktide Bay\tChampion of Muurtu\t~45\nblacktide-bay\tBlacktide Bay\tCommander Rursk\t15\nblacktide-bay\tBlacktide Bay\tDistiller Sybil\t~36-38\nblacktide-bay\tBlacktide Bay\tEsaneq\t51-52\nblacktide-bay\tBlacktide Bay\tFather Rau\t43-44\nblacktide-bay\tBlacktide Bay\tFrimbus Darplefen\t14\nblacktide-bay\tBlacktide Bay\tGore\t25\nblacktide-bay\tBlacktide Bay\tGurowl, The Beast\t14\nblacktide-bay\tBlacktide Bay\tHerald of Muurtu\t~45\nblacktide-bay\tBlacktide Bay\tHigh Priest of Muurtu\t~45\nblacktide-bay\tBlacktide Bay\tKrev Thistlehook\t36\nblacktide-bay\tBlacktide Bay\tLayla Faraj\t~30\nblacktide-bay\tBlacktide Bay\tMalik the Glass Viper\t~44\nblacktide-bay\tBlacktide Bay\tNimasu\t39\nblacktide-bay\tBlacktide Bay\tNurabek Brinehand\t34-35\nblacktide-bay\tBlacktide Bay\tPrince Mali'Tik\t18\nblacktide-bay\tBlacktide Bay\tRais Muzari\t32\nblacktide-bay\tBlacktide Bay\tServarator Vakraar\t37\nblacktide-bay\tBlacktide Bay\tSima Filipa\t44\nblacktide-bay\tBlacktide Bay\tTarakhan the Boulder\t40-41\nblacktide-bay\tBlacktide Bay\tVashkur Roostbound\t37\nblind-midden\tBlind Midden\ta beguiled builder\t~23\nblind-midden\tBlind Midden\ta Benu Dhai brother\t40\nblind-midden\tBlind Midden\ta Benu Dhai priest\t41\nblind-midden\tBlind Midden\ta Benu Dhai sister\t40\nblind-midden\tBlind Midden\ta Bloodynose frightener\t~15-18\nblind-midden\tBlind Midden\ta Bloodynose fumer\t11\nblind-midden\tBlind Midden\ta Bloodynose hag\t15\nblind-midden\tBlind Midden\ta Bloodynose muralist\t18\nblind-midden\tBlind Midden\ta Bloodynose scarer\t11\nblind-midden\tBlind Midden\ta Bloodynose schemer\t13-14\nblind-midden\tBlind Midden\ta Bloodynose sergeant\t15\nblind-midden\tBlind Midden\ta Bloodynose spooker\t13-14\nblind-midden\tBlind Midden\ta Bloodynose stabber\t16-18\nblind-midden\tBlind Midden\ta Bloodynose voodooist\t15-18\nblind-midden\tBlind Midden\ta Bloodynose witch doctor\t15\nblind-midden\tBlind Midden\ta Calafreyan soldier\t11 - 12\nblind-midden\tBlind Midden\ta calmed cleanser\t3-4\nblind-midden\tBlind Midden\ta captured dockhand\t~23\nblind-midden\tBlind Midden\ta charred acolyte\t15\nblind-midden\tBlind Midden\ta Claw aide\t40\nblind-midden\tBlind Midden\ta Claw blackguard\t~35\nblind-midden\tBlind Midden\ta Claw enforcer\t34-36\nblind-midden\tBlind Midden\ta Claw henchman\t35\nblind-midden\tBlind Midden\ta Claw rhetor\t37\nblind-midden\tBlind Midden\ta Claw shafi\t~35\nblind-midden\tBlind Midden\ta Claw vilicus\t34-36\nblind-midden\tBlind Midden\ta complicit conjurer\t7\nblind-midden\tBlind Midden\ta contrabandier\t17-18?\nblind-midden\tBlind Midden\ta convicted bookworm\t10-11\nblind-midden\tBlind Midden\ta corrupt clergyman\t26\nblind-midden\tBlind Midden\ta cult attendant\t46\nblind-midden\tBlind Midden\ta cult initiate\t41 - 50\nblind-midden\tBlind Midden\ta cultist\t14 - 17\nblind-midden\tBlind Midden\ta cultist guard\t44\nblind-midden\tBlind Midden\ta cultist lookout\t43\nblind-midden\tBlind Midden\ta cultist priestess\t5-7\nblind-midden\tBlind Midden\ta deceptive trickster\t24+\nblind-midden\tBlind Midden\ta Deepcut overseer\t5-6\nblind-midden\tBlind Midden\ta Deepgulp berserker\t10-11\nblind-midden\tBlind Midden\ta Deepgulp explorer\t5-7\nblind-midden\tBlind Midden\ta Deepgulp hunter\t10-11\nblind-midden\tBlind Midden\ta Deepgulp runt\t5-7\nblind-midden\tBlind Midden\ta Deepgulp scavenger\t10-11\nblind-midden\tBlind Midden\ta Deepgulp warrior\t10-11\nblind-midden\tBlind Midden\ta devoted cultist\t~31-32\nblind-midden\tBlind Midden\ta dirty dissolver\t6-7\nblind-midden\tBlind Midden\ta disgraced friar\t5-7\nblind-midden\tBlind Midden\ta drowned knight\t52\nblind-midden\tBlind Midden\ta dunes madman\t10\nblind-midden\tBlind Midden\ta dusty tracker\t~15\nblind-midden\tBlind Midden\ta Fellstone ragecaller\t9-11\nblind-midden\tBlind Midden\ta Fellstone shaman\t9-11\nblind-midden\tBlind Midden\ta Fellstone tracker\t8-10\nblind-midden\tBlind Midden\ta Fellstone warrior\t3-7\nblind-midden\tBlind Midden\ta filth forager\t7\nblind-midden\tBlind Midden\ta flame caller\t50\nblind-midden\tBlind Midden\ta forgotten foreigner\t16\nblind-midden\tBlind Midden\ta fossergrim watcher\t9-11\nblind-midden\tBlind Midden\ta ghost\t10-14\nblind-midden\tBlind Midden\ta ghoulish custodian\t16\nblind-midden\tBlind Midden\ta gnomish architect\t11-13\nblind-midden\tBlind Midden\ta gnomish engineer\t11 to 13\nblind-midden\tBlind Midden\ta gnomish surveyor\t11-13\nblind-midden\tBlind Midden\ta goblin drunk\t10\nblind-midden\tBlind Midden\ta goblin gambler\t10\nblind-midden\tBlind Midden\ta goblin overseer\t20\nblind-midden\tBlind Midden\ta goblin sneak\t8-10\nblind-midden\tBlind Midden\ta goblin squatter\t10\nblind-midden\tBlind Midden\ta goblin troublemaker\t9\nblind-midden\tBlind Midden\ta grave robber\t6\nblind-midden\tBlind Midden\ta greater shadowbone\t7-9\nblind-midden\tBlind Midden\ta Grimtide echohexer\t~48\nblind-midden\tBlind Midden\ta Grimtide fangbearer\t~48\nblind-midden\tBlind Midden\ta Grimtide kelpweaver\t~48\nblind-midden\tBlind Midden\ta Grimtide shellcaller\t~48\nblind-midden\tBlind Midden\ta grizzled raider\t~42-44\nblind-midden\tBlind Midden\ta grizzled smuggler\t~36-37\nblind-midden\tBlind Midden\ta herald\t55\nblind-midden\tBlind Midden\ta highwayman prospect\t36-38\nblind-midden\tBlind Midden\ta hired tracker\t31-33\nblind-midden\tBlind Midden\ta hopeful pledge\t10\nblind-midden\tBlind Midden\ta houseless hacker\t7\nblind-midden\tBlind Midden\ta human puppet\t22\nblind-midden\tBlind Midden\ta hungry harpooner\t7\nblind-midden\tBlind Midden\ta loyal protector\t18\nblind-midden\tBlind Midden\ta mad prophet\t~17\nblind-midden\tBlind Midden\ta mendicant\t15ish?\nblind-midden\tBlind Midden\ta mugger\t4\nblind-midden\tBlind Midden\ta Muggrah raider\t17-22\nblind-midden\tBlind Midden\ta muttering detainee\t3-4\nblind-midden\tBlind Midden\ta nurtured jelly\t11\nblind-midden\tBlind Midden\ta pale assistant\t42\nblind-midden\tBlind Midden\ta pale guard\t~40\nblind-midden\tBlind Midden\ta pale lieutenant\t~40\nblind-midden\tBlind Midden\ta pale seeker\t40\nblind-midden\tBlind Midden\ta pale senior\t42\nblind-midden\tBlind Midden\ta Plagueborn faithful\t36-37\nblind-midden\tBlind Midden\ta Plagueborn worshipper\t35-37\nblind-midden\tBlind Midden\ta pleading prospect\t10-11\nblind-midden\tBlind Midden\ta poacher herbalist\t28-30\nblind-midden\tBlind Midden\ta priestess of Kravvin\t32\nblind-midden\tBlind Midden\ta pyromantic sister\t45\nblind-midden\tBlind Midden\ta rabid rat\t11-13\nblind-midden\tBlind Midden\ta risen zombie\t7 - 11\nblind-midden\tBlind Midden\ta road captain\t~40-42\nblind-midden\tBlind Midden\ta road deacon\t~41-43\nblind-midden\tBlind Midden\ta seasoned marauder\t~40-42\nblind-midden\tBlind Midden\ta seasoned spellslinger\t36-38\nblind-midden\tBlind Midden\ta sentient shroom\t24\nblind-midden\tBlind Midden\ta shackled brawler\t3-4\nblind-midden\tBlind Midden\ta shadowed scribe\t~48-50\nblind-midden\tBlind Midden\ta shady farmer\t22-23\nblind-midden\tBlind Midden\ta shady poacher\t34\nblind-midden\tBlind Midden\ta sickened ashira\t15\nblind-midden\tBlind Midden\ta skeletal archer\t7-10\nblind-midden\tBlind Midden\ta skeletal cavalier\t6-10\nblind-midden\tBlind Midden\ta skeletal deacon\t5-6\nblind-midden\tBlind Midden\ta skeletal guard\t~12-15\nblind-midden\tBlind Midden\ta skeletal marksman\t10\nblind-midden\tBlind Midden\ta skeletal monk\t8-10\nblind-midden\tBlind Midden\ta skeletal priest\t6 - 8\nblind-midden\tBlind Midden\ta Skintaker bravo\t~11-14\nblind-midden\tBlind Midden\ta Skintaker ritualist\t~11-14\nblind-midden\tBlind Midden\ta Skintaker sneak\t~11-14\nblind-midden\tBlind Midden\ta sludge shifter\t3-4\nblind-midden\tBlind Midden\ta sludge sifter\t3-6\nblind-midden\tBlind Midden\ta smuggler laborer\t31-33\nblind-midden\tBlind Midden\ta smuggler lookout\t28-30\nblind-midden\tBlind Midden\ta soiled salvager\t7\nblind-midden\tBlind Midden\ta soothing gelmother\t11\nblind-midden\tBlind Midden\ta starving spearfisher\t4\nblind-midden\tBlind Midden\ta thoughtless ogre\t22\nblind-midden\tBlind Midden\ta traversed forefather\t16\nblind-midden\tBlind Midden\ta treacherous trainee\t6-7\nblind-midden\tBlind Midden\ta trusted treasurer\t12\nblind-midden\tBlind Midden\ta veiled emissary\t~48-50\nblind-midden\tBlind Midden\ta veteran brigand\t~38-42\nblind-midden\tBlind Midden\ta visiting cultist\t41 - 45\nblind-midden\tBlind Midden\ta wandering soul\t9-11\nblind-midden\tBlind Midden\ta werejackal cub\t40\nblind-midden\tBlind Midden\ta werejackal elder\t41\nblind-midden\tBlind Midden\ta werejackal sister\t41\nblind-midden\tBlind Midden\ta wererat fanatic\t10-12\nblind-midden\tBlind Midden\ta wererat fiend\t10-12\nblind-midden\tBlind Midden\ta wererat lancer\t10-12\nblind-midden\tBlind Midden\ta wererat plaguespreader\t10-12\nblind-midden\tBlind Midden\ta wererat stalker\t10-12\nblind-midden\tBlind Midden\ta Wyrmsbane crusader\t~15\nblind-midden\tBlind Midden\tAide Aida\t37-38\nblind-midden\tBlind Midden\tan agitated cultist\t5-7\nblind-midden\tBlind Midden\tan angry cultist\t5-7\nblind-midden\tBlind Midden\tan apostle\t55\nblind-midden\tBlind Midden\tan ashira fortune teller\t20\nblind-midden\tBlind Midden\tan ashira raider\t5-7\nblind-midden\tBlind Midden\tan ashira shaman scribe\t18-???\nblind-midden\tBlind Midden\tan aspiring assassin\t7\nblind-midden\tBlind Midden\tan elder shadowbone\t10-12\nblind-midden\tBlind Midden\tan emissary\t3\nblind-midden\tBlind Midden\tan enforcing eye\t10-11\nblind-midden\tBlind Midden\tan enslaved elf\t23-24\nblind-midden\tBlind Midden\tan enthralled adventurer\t~40\nblind-midden\tBlind Midden\tan enthralled druid\t~40\nblind-midden\tBlind Midden\tan enthralled explorer\t~40\nblind-midden\tBlind Midden\tan enthralled ranger\t~40\nblind-midden\tBlind Midden\tan enthralled wizard\t~40\nblind-midden\tBlind Midden\tan infected inmate\t7\nblind-midden\tBlind Midden\tan trusted treasurer\t12\nblind-midden\tBlind Midden\tan Unheard hand\t13\nblind-midden\tBlind Midden\tan Unheard observer\t7\nblind-midden\tBlind Midden\tan Unheard recruiter\t10\nblind-midden\tBlind Midden\tAriblast the Wicked\t10\nblind-midden\tBlind Midden\tAyip\t13\nblind-midden\tBlind Midden\tBaron Bigtent\t20\nblind-midden\tBlind Midden\tBiomass\t15\nblind-midden\tBlind Midden\tBlightcaller Vethis\t~55\nblind-midden\tBlind Midden\tBoss Gurrok\t18\nblind-midden\tBlind Midden\tBraggla the Spawnkeeper\t50\nblind-midden\tBlind Midden\tBrekka the Big Boss\t25?\nblind-midden\tBlind Midden\tBrother Luka\t42\nblind-midden\tBlind Midden\tCaptain Bilgesneak\t35\nblind-midden\tBlind Midden\tCedrius the Cutter\t12\nblind-midden\tBlind Midden\tChaim the Herald\t~55-56\nblind-midden\tBlind Midden\tCormac Renshaw\t~23\nblind-midden\tBlind Midden\tCrafty Rufkas\t16\nblind-midden\tBlind Midden\tDakkin the Diabolical\t15?\nblind-midden\tBlind Midden\tDario Numas\t10\nblind-midden\tBlind Midden\tDavosin the Domineering\t25\nblind-midden\tBlind Midden\tDistiller Sybil\t~36-38\nblind-midden\tBlind Midden\tDizzik\t~20\nblind-midden\tBlind Midden\tEamon Kassir\t25\nblind-midden\tBlind Midden\tEbon Scholar Myrddin\t~51-52\nblind-midden\tBlind Midden\tElixa the Experimentalist\t15\nblind-midden\tBlind Midden\tFather Rau\t43-44\nblind-midden\tBlind Midden\tFelix Rathmere\t45\nblind-midden\tBlind Midden\tFerg the Filthy\t15?\nblind-midden\tBlind Midden\tFernic the Cur\t28\nblind-midden\tBlind Midden\tFlashfreeze Fraegra\t15\nblind-midden\tBlind Midden\tFlavic the Fisher\t7\nblind-midden\tBlind Midden\tForager Frandrah\t15?\nblind-midden\tBlind Midden\tForeman Vikkit\t19-24?\nblind-midden\tBlind Midden\tGarran Grinholdt\t28\nblind-midden\tBlind Midden\tGelmother Jiggol\t15?\nblind-midden\tBlind Midden\tGeneral Overlord Bloodynose\t21+\nblind-midden\tBlind Midden\tGorgeous\t7\nblind-midden\tBlind Midden\tGrandmaster Gildas\t10\nblind-midden\tBlind Midden\tGrandmaster Obadiah\t10\nblind-midden\tBlind Midden\tGrantha Scrigglehex\t~7\nblind-midden\tBlind Midden\tGrubbfist\t9\nblind-midden\tBlind Midden\tGurm the Half-Woken\t15\nblind-midden\tBlind Midden\tHadhraman, First Among Alphas\t17+\nblind-midden\tBlind Midden\tHerbalist Qirfa\t23+\nblind-midden\tBlind Midden\tHigh Wyrmseer Valthrun\t53\nblind-midden\tBlind Midden\tKhalid al-Bahri\t~34-35\nblind-midden\tBlind Midden\tKing Jekom the Ancient\t22\nblind-midden\tBlind Midden\tKnuttoc Grobbins\t15\nblind-midden\tBlind Midden\tLeila al-Bahri\t~33-34\nblind-midden\tBlind Midden\tMalik the Glass Viper\t~44\nblind-midden\tBlind Midden\tMirella Nighthorn\t25-26\nblind-midden\tBlind Midden\tMother Gummer\t12\nblind-midden\tBlind Midden\tMucky Morgurah\t7\nblind-midden\tBlind Midden\tNajm the Mirage\t22+\nblind-midden\tBlind Midden\tNoel Klares\t3\nblind-midden\tBlind Midden\tOnis the Elder\t~30\nblind-midden\tBlind Midden\tPragrok the Pickaxe\t15?\nblind-midden\tBlind Midden\tPrince Ademaar Reims\t~45\nblind-midden\tBlind Midden\tQuartermaster Boothroy\t5\nblind-midden\tBlind Midden\tRed Hands Ellison\t20+\nblind-midden\tBlind Midden\tReviver Vlarek\t12\nblind-midden\tBlind Midden\tRizik Goresnout\t~7\nblind-midden\tBlind Midden\tSarveth the Unheard\t17\nblind-midden\tBlind Midden\tSeeric of Maelsin Thrys\t20+\nblind-midden\tBlind Midden\tSethrine the Unblinking\t7\nblind-midden\tBlind Midden\tSister Elsi\t42\nblind-midden\tBlind Midden\tSkizik the Schemer\t19\nblind-midden\tBlind Midden\tSnar the Egg Collector\t8\nblind-midden\tBlind Midden\tSoraya the Mirage\t40-41\nblind-midden\tBlind Midden\tTarakhan the Boulder\t40-41\nblind-midden\tBlind Midden\tTaskmaster Urka\t19\nblind-midden\tBlind Midden\tThoren Blackwood\t25\nblind-midden\tBlind Midden\tThorne Grinholdt\t28\nblind-midden\tBlind Midden\tTidecaller Selka\t50\nblind-midden\tBlind Midden\tTimmon Bell\t~8\nblind-midden\tBlind Midden\tToma the Two-Faced\t8-9\nblind-midden\tBlind Midden\tUnderboss Vekrizin\t10-12\nblind-midden\tBlind Midden\tVesska the Bloodbound\t50\nblind-midden\tBlind Midden\tVikar Brask\t16 or 17\nblind-midden\tBlind Midden\tWikket Two-Wands\t12\nblind-midden\tBlind Midden\tWillie the Watcher\t15?\nblind-midden\tBlind Midden\tWily Rufga\t< 15\nblind-midden\tBlind Midden\tYapala\t13\nblind-midden\tBlind Midden\tZahid the Calm\t16\ncaves-of-irem\tCaves of Irem\ta bandit\t10\ncaves-of-irem\tCaves of Irem\ta Blacktide bowman\t23-24\ncaves-of-irem\tCaves of Irem\ta Blacktide brute\t23-25\ncaves-of-irem\tCaves of Irem\ta Blacktide cleric\t23-24\ncaves-of-irem\tCaves of Irem\ta Blacktide guard\t23-24\ncaves-of-irem\tCaves of Irem\ta Blacktide mariner\t29\ncaves-of-irem\tCaves of Irem\ta Blacktide raider\t23-25\ncaves-of-irem\tCaves of Irem\ta Blacktide seer\t23-25\ncaves-of-irem\tCaves of Irem\ta Blacktide tracker\t23-24\ncaves-of-irem\tCaves of Irem\ta Blacktide warmage\t23-24\ncaves-of-irem\tCaves of Irem\ta Bloodchain overseer\t25\ncaves-of-irem\tCaves of Irem\ta Bloodynose captain\t16\ncaves-of-irem\tCaves of Irem\ta Bloodynose frightener\t~15-18\ncaves-of-irem\tCaves of Irem\ta Bloodynose fumer\t11\ncaves-of-irem\tCaves of Irem\ta Bloodynose muralist\t18\ncaves-of-irem\tCaves of Irem\ta Bloodynose quarreler\t~8-11\ncaves-of-irem\tCaves of Irem\ta Bloodynose scarer\t11\ncaves-of-irem\tCaves of Irem\ta Bloodynose schemer\t13-14\ncaves-of-irem\tCaves of Irem\ta Bloodynose sergeant\t15\ncaves-of-irem\tCaves of Irem\ta Bloodynose spooker\t13-14\ncaves-of-irem\tCaves of Irem\ta Bloodynose stabber\t16-18\ncaves-of-irem\tCaves of Irem\ta Bloodynose voodooist\t15-18\ncaves-of-irem\tCaves of Irem\ta Bloodynose witch doctor\t15\ncaves-of-irem\tCaves of Irem\ta Calafreyan soldier\t11 - 12\ncaves-of-irem\tCaves of Irem\ta calmed cleanser\t3-4\ncaves-of-irem\tCaves of Irem\ta captured dockhand\t~23\ncaves-of-irem\tCaves of Irem\ta charred acolyte\t15\ncaves-of-irem\tCaves of Irem\ta corrupt clergyman\t26\ncaves-of-irem\tCaves of Irem\ta cultist\t14 - 17\ncaves-of-irem\tCaves of Irem\ta cultist priestess\t5-7\ncaves-of-irem\tCaves of Irem\ta dark widow\t28-30\ncaves-of-irem\tCaves of Irem\ta deceptive trickster\t24+\ncaves-of-irem\tCaves of Irem\ta deep beetle\t2-4\ncaves-of-irem\tCaves of Irem\ta Deepcut miner\t3-5\ncaves-of-irem\tCaves of Irem\ta Deepcut overseer\t5-6\ncaves-of-irem\tCaves of Irem\ta Deepgulp berserker\t10-11\ncaves-of-irem\tCaves of Irem\ta Deepgulp explorer\t5-7\ncaves-of-irem\tCaves of Irem\ta Deepgulp hunter\t10-11\ncaves-of-irem\tCaves of Irem\ta Deepgulp runt\t5-7\ncaves-of-irem\tCaves of Irem\ta Deepgulp scavenger\t10-11\ncaves-of-irem\tCaves of Irem\ta Deepgulp warrior\t10-11\ncaves-of-irem\tCaves of Irem\ta dirty dissolver\t6-7\ncaves-of-irem\tCaves of Irem\ta dunes madman\t10\ncaves-of-irem\tCaves of Irem\ta dust asp\t26\ncaves-of-irem\tCaves of Irem\ta Dustrend patroller\t29-31\ncaves-of-irem\tCaves of Irem\ta fallen sentinel\t19\ncaves-of-irem\tCaves of Irem\ta famished ghoul\t33\ncaves-of-irem\tCaves of Irem\ta Fellstone necromancer\t9-11\ncaves-of-irem\tCaves of Irem\ta Fellstone ragecaller\t9-11\ncaves-of-irem\tCaves of Irem\ta Fellstone scout\t2\ncaves-of-irem\tCaves of Irem\ta Fellstone tracker\t8-10\ncaves-of-irem\tCaves of Irem\ta filth forager\t7\ncaves-of-irem\tCaves of Irem\ta fossergrim watcher\t9-11\ncaves-of-irem\tCaves of Irem\ta ghastly cook\t16\ncaves-of-irem\tCaves of Irem\ta ghost\t10-14\ncaves-of-irem\tCaves of Irem\ta ghoulish custodian\t16\ncaves-of-irem\tCaves of Irem\ta gnomish surveyor\t11-13\ncaves-of-irem\tCaves of Irem\ta goblin drunk\t10\ncaves-of-irem\tCaves of Irem\ta goblin gambler\t10\ncaves-of-irem\tCaves of Irem\ta goblin squatter\t10\ncaves-of-irem\tCaves of Irem\ta goblin troublemaker\t9\ncaves-of-irem\tCaves of Irem\ta grave robber\t6\ncaves-of-irem\tCaves of Irem\ta greater shadowbone\t7-9\ncaves-of-irem\tCaves of Irem\ta gruff farmhand\t25\ncaves-of-irem\tCaves of Irem\ta henchman\t27\ncaves-of-irem\tCaves of Irem\ta hired thug\t9\ncaves-of-irem\tCaves of Irem\ta hired tracker\t31-33\ncaves-of-irem\tCaves of Irem\ta hopeful pledge\t10\ncaves-of-irem\tCaves of Irem\ta houseless hacker\t7\ncaves-of-irem\tCaves of Irem\ta human puppet\t22\ncaves-of-irem\tCaves of Irem\ta lawbreaker\t17\ncaves-of-irem\tCaves of Irem\ta lesser observer\t25\ncaves-of-irem\tCaves of Irem\ta Muggrah raider\t17-22\ncaves-of-irem\tCaves of Irem\ta pleading prospect\t10-11\ncaves-of-irem\tCaves of Irem\ta predatory spider\t42\ncaves-of-irem\tCaves of Irem\ta razorwing roost\t~41\ncaves-of-irem\tCaves of Irem\ta restless ghoul\t23-25\ncaves-of-irem\tCaves of Irem\ta risen zombie\t7 - 11\ncaves-of-irem\tCaves of Irem\ta roostguard giant\t~39\ncaves-of-irem\tCaves of Irem\ta rotting skeleton\t1\ncaves-of-irem\tCaves of Irem\ta shady farmer\t22-23\ncaves-of-irem\tCaves of Irem\ta sickened ashira\t15\ncaves-of-irem\tCaves of Irem\ta skeletal acolyte\t17\ncaves-of-irem\tCaves of Irem\ta skeletal archer\t7-10\ncaves-of-irem\tCaves of Irem\ta skeletal cavalier\t6-10\ncaves-of-irem\tCaves of Irem\ta skeletal cleric\t6 - 10\ncaves-of-irem\tCaves of Irem\ta skeletal deacon\t5-6\ncaves-of-irem\tCaves of Irem\ta skeletal fighter\t3 - 10\ncaves-of-irem\tCaves of Irem\ta skeletal knight\t10+\ncaves-of-irem\tCaves of Irem\ta skeletal marksman\t10\ncaves-of-irem\tCaves of Irem\ta skeletal priest\t6 - 8\ncaves-of-irem\tCaves of Irem\ta skeletal researcher\t14-15\ncaves-of-irem\tCaves of Irem\ta skeletal warrior\t4 - 11\ncaves-of-irem\tCaves of Irem\ta skeleton\t4-6\ncaves-of-irem\tCaves of Irem\ta Skintaker ritualist\t~11-14\ncaves-of-irem\tCaves of Irem\ta Skintaker sneak\t~11-14\ncaves-of-irem\tCaves of Irem\ta Skri'Var lookout\t~21-24\ncaves-of-irem\tCaves of Irem\ta Skri'Var pillager\t~21-24\ncaves-of-irem\tCaves of Irem\ta Skri'Var slicer\t~21-24\ncaves-of-irem\tCaves of Irem\ta sludge sifter\t3-6\ncaves-of-irem\tCaves of Irem\ta sly farmhand\t25\ncaves-of-irem\tCaves of Irem\ta starving spearfisher\t4\ncaves-of-irem\tCaves of Irem\ta stumbling zombie\t8\ncaves-of-irem\tCaves of Irem\ta traversed forefather\t16\ncaves-of-irem\tCaves of Irem\ta venerated spider\t27-29\ncaves-of-irem\tCaves of Irem\ta wererat fanatic\t10-12\ncaves-of-irem\tCaves of Irem\ta wererat fiend\t10-12\ncaves-of-irem\tCaves of Irem\ta wererat lancer\t10-12\ncaves-of-irem\tCaves of Irem\ta wererat plaguespreader\t10-12\ncaves-of-irem\tCaves of Irem\ta wererat stalker\t10-12\ncaves-of-irem\tCaves of Irem\ta Wyrmsbane crusader\t~15\ncaves-of-irem\tCaves of Irem\tan agitated cultist\t5-7\ncaves-of-irem\tCaves of Irem\tan angry cultist\t5-7\ncaves-of-irem\tCaves of Irem\tan ashira ain guard\t16-19\ncaves-of-irem\tCaves of Irem\tan ashira raider\t5-7\ncaves-of-irem\tCaves of Irem\tan aspiring assassin\t7\ncaves-of-irem\tCaves of Irem\tan elder shadowbone\t10-12\ncaves-of-irem\tCaves of Irem\tan enthralled adventurer\t~40\ncaves-of-irem\tCaves of Irem\tan enthralled druid\t~40\ncaves-of-irem\tCaves of Irem\tan enthralled explorer\t~40\ncaves-of-irem\tCaves of Irem\tan enthralled giant\t~45\ncaves-of-irem\tCaves of Irem\tan enthralled mercenary\t~40\ncaves-of-irem\tCaves of Irem\tan enthralled ranger\t~40\ncaves-of-irem\tCaves of Irem\tan enthralled wizard\t~40\ncaves-of-irem\tCaves of Irem\tan enthralled zealot\t~40\ncaves-of-irem\tCaves of Irem\tan infected inmate\t7\ncaves-of-irem\tCaves of Irem\tan Unheard recruiter\t10\ncaves-of-irem\tCaves of Irem\tAshlight\t~30\ncaves-of-irem\tCaves of Irem\tBaron Bigtent\t20\ncaves-of-irem\tCaves of Irem\tBaron Xio\t44\ncaves-of-irem\tCaves of Irem\tBogwidow Resh\tBlue to 16\ncaves-of-irem\tCaves of Irem\tCrafty Rufkas\t16\ncaves-of-irem\tCaves of Irem\tDario Numas\t10\ncaves-of-irem\tCaves of Irem\tDunemother Nezra\t32-33\ncaves-of-irem\tCaves of Irem\tFirstborn\t24-25\ncaves-of-irem\tCaves of Irem\tFrimbus Darplefen\t14\ncaves-of-irem\tCaves of Irem\tGeneral Overlord Bloodynose\t21+\ncaves-of-irem\tCaves of Irem\tGorgeous\t7\ncaves-of-irem\tCaves of Irem\tGrukk'Tal the Ravener\t24\ncaves-of-irem\tCaves of Irem\tHallow Vessel\t40\ncaves-of-irem\tCaves of Irem\tHighblade\t36\ncaves-of-irem\tCaves of Irem\tJakob Geffrey\t8\ncaves-of-irem\tCaves of Irem\tKholvek the Groundtaker\t31\ncaves-of-irem\tCaves of Irem\tMalrec Veyne\tGreen to level 19\ncaves-of-irem\tCaves of Irem\tMucky Morgurah\t7\ncaves-of-irem\tCaves of Irem\tNurabek Brinehand\t34-35\ncaves-of-irem\tCaves of Irem\tOld Gholruun\t25\ncaves-of-irem\tCaves of Irem\tPrince Gorb\t44-45\ncaves-of-irem\tCaves of Irem\tResearcher Harseal\t16\ncaves-of-irem\tCaves of Irem\tRiotbloom the Unhurried\t~30\ncaves-of-irem\tCaves of Irem\tTaskmaster Urka\t19\ncaves-of-irem\tCaves of Irem\tThousandcap Gorger\t32\ncaves-of-irem\tCaves of Irem\tTimmon Bell\t~8\ncaves-of-irem\tCaves of Irem\tToma the Two-Faced\t8-9\ncaves-of-irem\tCaves of Irem\tVashkur Roostbound\t37\ncaves-of-irem\tCaves of Irem\tVikar Brask\t16 or 17\ncaves-of-irem\tCaves of Irem\tWarden Neh'Ma\t40\ndeep-dunes\tDeep Dunes\ta deep beetle\t2-4\ndeep-dunes\tDeep Dunes\ta famished ghoul\t33\nevershade-weald\tEvershade Weald\ta beguiled alpha wolf\t8-10\nevershade-weald\tEvershade Weald\ta beguiled bluecap\t14\nevershade-weald\tEvershade Weald\ta black bat\t1\nevershade-weald\tEvershade Weald\ta black widow hatchling\t2\nevershade-weald\tEvershade Weald\ta black wolf pup\t1\nevershade-weald\tEvershade Weald\ta Calafreyan soldier\t11 - 12\nevershade-weald\tEvershade Weald\ta dawn pixie\t< 20\nevershade-weald\tEvershade Weald\ta docile bluecap\t~13-15\nevershade-weald\tEvershade Weald\ta docile redcap\t~13-15\nevershade-weald\tEvershade Weald\ta dryad fawn\t1\nevershade-weald\tEvershade Weald\ta fae guardian\t36\nevershade-weald\tEvershade Weald\ta fae spellweaver\t36\nevershade-weald\tEvershade Weald\ta fae wanderer\t36\nevershade-weald\tEvershade Weald\ta Fellstone necromancer\t9-11\nevershade-weald\tEvershade Weald\ta Fellstone ragecaller\t9-11\nevershade-weald\tEvershade Weald\ta Fellstone scout\t2\nevershade-weald\tEvershade Weald\ta Fellstone shaman\t9-11\nevershade-weald\tEvershade Weald\ta Fellstone tracker\t8-10\nevershade-weald\tEvershade Weald\ta Fellstone warrior\t3-7\nevershade-weald\tEvershade Weald\ta fossergrim watcher\t9-11\nevershade-weald\tEvershade Weald\ta green drakeling\t5\nevershade-weald\tEvershade Weald\ta large black bat\t3\nevershade-weald\tEvershade Weald\ta Mezzatrain scion\t10-12\nevershade-weald\tEvershade Weald\ta Mezzatrian Broodling\t10-12\nevershade-weald\tEvershade Weald\ta mischievous faerie\t2\nevershade-weald\tEvershade Weald\ta rabid wolf\t4-6\nevershade-weald\tEvershade Weald\ta rambunctious redcap\t~13-15\nevershade-weald\tEvershade Weald\ta rotting skeleton\t1\nevershade-weald\tEvershade Weald\ta rowdy redcap\t15\nevershade-weald\tEvershade Weald\ta shrub bat\t1-4\nevershade-weald\tEvershade Weald\ta skeleton\t4-6\nevershade-weald\tEvershade Weald\ta spiteful sporeling\t13\nevershade-weald\tEvershade Weald\ta spoiled sporeling\t13\nevershade-weald\tEvershade Weald\ta twisted fae\t38\nevershade-weald\tEvershade Weald\ta warped fae\t35+\nevershade-weald\tEvershade Weald\ta wasp drone\t1\nevershade-weald\tEvershade Weald\ta wasp worker\t3-4\nevershade-weald\tEvershade Weald\ta widow matron\t9-10\nevershade-weald\tEvershade Weald\tan animated sporeling\t~13-15\nevershade-weald\tEvershade Weald\tan annoyed faefly\t9\nevershade-weald\tEvershade Weald\tan elder widow\t7-8\nevershade-weald\tEvershade Weald\tBewildered Gorakk Four-Toes\t11?\nevershade-weald\tEvershade Weald\tCommander Elydris Stormbough\t>= 56\nevershade-weald\tEvershade Weald\tDelugia Coldsong\tCons red at 8\nevershade-weald\tEvershade Weald\tKyros Emeraldscale\t8\nevershade-weald\tEvershade Weald\tMeluli Dawnglow\t8-12?\nevershade-weald\tEvershade Weald\tMezzatrian Boneweaver\t10-11\nevershade-weald\tEvershade Weald\tMistress Naelira\t17\nevershade-weald\tEvershade Weald\tMuleda Murktoe\t13\nevershade-weald\tEvershade Weald\tPolietta Two-tone\t10\nevershade-weald\tEvershade Weald\tRotmuzzle\t6\nevershade-weald\tEvershade Weald\tScout Grimgaze\t4 or 5\nevershade-weald\tEvershade Weald\tScout Leader Krindor\t6\nevershade-weald\tEvershade Weald\tTaeresh Deathcharmer\t14\nevershade-weald\tEvershade Weald\tVarilis Thornvine\t1\nevershade-weald\tEvershade Weald\tVorkuul Blighteye\t7\nevershade-weald\tEvershade Weald\tWasp Hive Protector\t3\nevershade-weald\tEvershade Weald\tWavecaller Hydronysa\t15\nfaelindral\tFaelindral\ta black widow hatchling\t2\nfaelindral\tFaelindral\tScout Leader Krindor\t6\nfallen-pass\tFallen Pass\ta bandit\t10\nfallen-pass\tFallen Pass\ta Blacktide brute\t23-25\nfallen-pass\tFallen Pass\ta Blacktide cleric\t23-24\nfallen-pass\tFallen Pass\ta Blacktide guard\t23-24\nfallen-pass\tFallen Pass\ta Blacktide mariner\t29\nfallen-pass\tFallen Pass\ta Blacktide raider\t23-25\nfallen-pass\tFallen Pass\ta Blacktide seer\t23-25\nfallen-pass\tFallen Pass\ta Blacktide tracker\t23-24\nfallen-pass\tFallen Pass\ta Blacktide warmonger\t26\nfallen-pass\tFallen Pass\ta Blightmaw drake\t38-40\nfallen-pass\tFallen Pass\ta bloated plague rat\t40\nfallen-pass\tFallen Pass\ta Bloodchain overseer\t25\nfallen-pass\tFallen Pass\ta Bloodynose voodooist\t15-18\nfallen-pass\tFallen Pass\ta Bloodynose witch doctor\t15\nfallen-pass\tFallen Pass\ta bone carver\t23-25\nfallen-pass\tFallen Pass\ta brittle surgeon\t51\nfallen-pass\tFallen Pass\ta corrupt clergyman\t26\nfallen-pass\tFallen Pass\ta crusader's remains\t29?\nfallen-pass\tFallen Pass\ta cultist\t14 - 17\nfallen-pass\tFallen Pass\ta cultist acolyte\t31-33\nfallen-pass\tFallen Pass\ta deceptive trickster\t24+\nfallen-pass\tFallen Pass\ta degenerating Mur'Hua\t37-38\nfallen-pass\tFallen Pass\ta devotee of Hapna\t36-37\nfallen-pass\tFallen Pass\ta druidic cultist\t31-33\nfallen-pass\tFallen Pass\ta Dustrend patroller\t29-31\nfallen-pass\tFallen Pass\ta fallen warden\t47-50\nfallen-pass\tFallen Pass\ta fleshless fighter\t22-24\nfallen-pass\tFallen Pass\ta fleshless seer\t~50-54\nfallen-pass\tFallen Pass\ta grizzled smuggler\t~36-37\nfallen-pass\tFallen Pass\ta gruff farmhand\t25\nfallen-pass\tFallen Pass\ta henchman\t27\nfallen-pass\tFallen Pass\ta hired tracker\t31-33\nfallen-pass\tFallen Pass\ta jailer's assistant\t38+\nfallen-pass\tFallen Pass\ta loyal protector\t18\nfallen-pass\tFallen Pass\ta Mur'Hua escapee\t~37-38\nfallen-pass\tFallen Pass\ta Mur'Hua harvester\t~37-38\nfallen-pass\tFallen Pass\ta Mur'Hua rebel\t~36-37\nfallen-pass\tFallen Pass\ta Mur'Hua scavenger\t30\nfallen-pass\tFallen Pass\ta Mur'Hua shaman\t~36-37\nfallen-pass\tFallen Pass\ta Mur'Hua slave\t~36-37\nfallen-pass\tFallen Pass\ta Mur'Hua tracker\t~36-37\nfallen-pass\tFallen Pass\ta Plagueborn citizen\t35-36\nfallen-pass\tFallen Pass\ta Plagueborn constable\t38\nfallen-pass\tFallen Pass\ta Plagueborn drake\t35-38\nfallen-pass\tFallen Pass\ta Plagueborn faithful\t36-37\nfallen-pass\tFallen Pass\ta Plagueborn knight\t38-43\nfallen-pass\tFallen Pass\ta Plagueborn patrolman\t34\nfallen-pass\tFallen Pass\ta Plagueborn scholar\t34\nfallen-pass\tFallen Pass\ta Plagueborn Skri'Var\t~45-50\nfallen-pass\tFallen Pass\ta Plagueborn veteran\t43-45\nfallen-pass\tFallen Pass\ta Plagueborn worshipper\t35-37\nfallen-pass\tFallen Pass\ta poacher pathfinder\t28-30\nfallen-pass\tFallen Pass\ta profane spiritist\t31-33\nfallen-pass\tFallen Pass\ta Pyrmos mercenary\t~30\nfallen-pass\tFallen Pass\ta restless adept\t24+\nfallen-pass\tFallen Pass\ta restless ghoul\t23-25\nfallen-pass\tFallen Pass\ta restless skeleton\t20-23\nfallen-pass\tFallen Pass\ta river pirate captain\t25-27\nfallen-pass\tFallen Pass\ta sand giant scout\t36 - 40+\nfallen-pass\tFallen Pass\ta sickly Mur'Hua\t~33-34\nfallen-pass\tFallen Pass\ta skeletal archer\t7-10\nfallen-pass\tFallen Pass\ta skeletal footman\t45-48\nfallen-pass\tFallen Pass\ta skeletal guard\t~12-15\nfallen-pass\tFallen Pass\ta skeletal quartermaster\t48–49\nfallen-pass\tFallen Pass\ta Skri'Var ambusher\t~36-37\nfallen-pass\tFallen Pass\ta Skri'Var guard\t~36-38\nfallen-pass\tFallen Pass\ta Skri'Var mystic\t~36-37\nfallen-pass\tFallen Pass\ta Skri'Var raider\t~36-37\nfallen-pass\tFallen Pass\ta Skri'Var slave hunter\t~36-37\nfallen-pass\tFallen Pass\ta Skri'Var taskmaster\t40\nfallen-pass\tFallen Pass\ta Skri'Var tracker\t~36-37\nfallen-pass\tFallen Pass\ta Skri'Var watchman\t~36-37\nfallen-pass\tFallen Pass\ta slime covered skeleton\t49-51\nfallen-pass\tFallen Pass\ta sly farmhand\t25\nfallen-pass\tFallen Pass\ta smuggler laborer\t31-33\nfallen-pass\tFallen Pass\ta smuggler lookout\t28-30\nfallen-pass\tFallen Pass\ta spirit\t40-43\nfallen-pass\tFallen Pass\ta tormented guardian\t47-50\nfallen-pass\tFallen Pass\ta wizard's remains\t24\nfallen-pass\tFallen Pass\tAidan Thrym\t~54\nfallen-pass\tFallen Pass\tAlaric Bromm\t~55\nfallen-pass\tFallen Pass\tAllistaire the Black\t45\nfallen-pass\tFallen Pass\tan infected prelate\t~50-54\nfallen-pass\tFallen Pass\tBlightcaller Ghora\t~55\nfallen-pass\tFallen Pass\tBlightcaller Harun\t~55\nfallen-pass\tFallen Pass\tBlightcaller Vethis\t~55\nfallen-pass\tFallen Pass\tBlightcaller Zirat\t~55\nfallen-pass\tFallen Pass\tCaptain Belvoir\t~50\nfallen-pass\tFallen Pass\tCaptain Brey\t50\nfallen-pass\tFallen Pass\tCaptain Haring\t45\nfallen-pass\tFallen Pass\tCommander Mangles\t20\nfallen-pass\tFallen Pass\tCrafty Rufkas\t16\nfallen-pass\tFallen Pass\tDame Lysandra Thrym\t~55\nfallen-pass\tFallen Pass\tDougal Bromm\t~53\nfallen-pass\tFallen Pass\tEdric Torvald\t53\nfallen-pass\tFallen Pass\tElda the Cook\t~54\nfallen-pass\tFallen Pass\tElder Luh'Kan\t~39+\nfallen-pass\tFallen Pass\tFaylan Torvald\t53\nfallen-pass\tFallen Pass\tFelix Rathmere\t45\nfallen-pass\tFallen Pass\tHandmaiden Mira\t~52\nfallen-pass\tFallen Pass\tHigh Watchman Albury\t45\nfallen-pass\tFallen Pass\tHovarth Ezzadel\t51\nfallen-pass\tFallen Pass\tIvor Thrym\t45\nfallen-pass\tFallen Pass\tJailer Kur'Mak\t40\nfallen-pass\tFallen Pass\tJokan'Daru\t41\nfallen-pass\tFallen Pass\tKallen Oison\t37\nfallen-pass\tFallen Pass\tKowmeh Lalen\t40\nfallen-pass\tFallen Pass\tLady Elana Torvald\t55\nfallen-pass\tFallen Pass\tLady Tristanya Thrym\t45\nfallen-pass\tFallen Pass\tMar'Tem\t~38+\nfallen-pass\tFallen Pass\tMerrisam Copperhelm\t24 - 26\nfallen-pass\tFallen Pass\tMia Tarcut\t63+\nfallen-pass\tFallen Pass\tMorthkara the Blight\t42\nfallen-pass\tFallen Pass\tNecroferius\t25\nfallen-pass\tFallen Pass\tObserver Samvel\t45\nfallen-pass\tFallen Pass\tOverseer Jaru'Kan\t~39\nfallen-pass\tFallen Pass\tOverseer Shuk'Naru\t41-42\nfallen-pass\tFallen Pass\tPak'Har\t~40+\nfallen-pass\tFallen Pass\tQassem Brolt\t34\nfallen-pass\tFallen Pass\tQuartermaster Girault\t50\nfallen-pass\tFallen Pass\tRiki'Tipa\t~40+\nfallen-pass\tFallen Pass\tRotfang\t25-26\nfallen-pass\tFallen Pass\tSeamas Growt\t~38+\nfallen-pass\tFallen Pass\tSivah Arjun\t32\nfallen-pass\tFallen Pass\tSkerrick\t24\nfallen-pass\tFallen Pass\tStablemaster Tomaz\t~55\nfallen-pass\tFallen Pass\tSteward Grimaldi\t~55\nfallen-pass\tFallen Pass\tTaskmaster Fek'Ney\t~40\nfallen-pass\tFallen Pass\tTaskmaster Nor'Tap\t41\nfallen-pass\tFallen Pass\tTaskmaster Urka\t19\nfallen-pass\tFallen Pass\tThorne Grinholdt\t28\nfallen-pass\tFallen Pass\tThuraya Aislingar\t~38-39\nfallen-pass\tFallen Pass\tTok'Nor\t~38+\nfallen-pass\tFallen Pass\tTora'Galdo\t38\nfallen-pass\tFallen Pass\tYeoman Borin Smythe\t~55\nfallen-pass\tFallen Pass\tYvette Gardener\t~52\nfallen-watch\tFallen Watch\ta bloated plague rat\t40\nfallen-watch\tFallen Watch\ta corrupted hill giant\t44-47\nfallen-watch\tFallen Watch\ta decaying reservist\t46\nfallen-watch\tFallen Watch\ta drowned attendant\t47-48\nfallen-watch\tFallen Watch\ta drowned knight\t52\nfallen-watch\tFallen Watch\ta drowned sentry\t54\nfallen-watch\tFallen Watch\ta fleshless seer\t~50-54\nfallen-watch\tFallen Watch\ta Grimtide fangbearer\t~48\nfallen-watch\tFallen Watch\ta haunted messenger\t45\nfallen-watch\tFallen Watch\ta hemorrhaging plague rat\t60\nfallen-watch\tFallen Watch\ta heretical zealot\t46-48\nfallen-watch\tFallen Watch\ta ratman ritualist\t~50-54\nfallen-watch\tFallen Watch\ta ratman rogue\t60\nfallen-watch\tFallen Watch\ta sand giant bandit\t~49-53\nfallen-watch\tFallen Watch\ta sand giant brigand\t~57-59+\nfallen-watch\tFallen Watch\ta skeletal quartermaster\t48–49\nfallen-watch\tFallen Watch\ta visiting cultist\t41 - 45\nfallen-watch\tFallen Watch\ta wyrmseer\t~48-50\nfallen-watch\tFallen Watch\ta wyrmseer vizier\t~48-50\nfallen-watch\tFallen Watch\tAdvisor Sargolin\t60\nfallen-watch\tFallen Watch\tan apostle\t55\nfallen-watch\tFallen Watch\tan ashen knight\t~48-51\nfallen-watch\tFallen Watch\tan enthralled giant\t~45\nfallen-watch\tFallen Watch\tan infected prelate\t~50-54\nfallen-watch\tFallen Watch\tBlightcaller Vethis\t~55\nfallen-watch\tFallen Watch\tFaylan Torvald\t53\nfallen-watch\tFallen Watch\tGnaw\t60\nfallen-watch\tFallen Watch\tHarrison The Hammer\t60\nfallen-watch\tFallen Watch\tHovarth Ezzadel\t51\nfallen-watch\tFallen Watch\tKnead\t60\nfallen-watch\tFallen Watch\tKruthurz\t58\nfallen-watch\tFallen Watch\tLibrarian Gallier\t16\nfallen-watch\tFallen Watch\tMarissa the Warmage\t60\nfallen-watch\tFallen Watch\tOsmund the Unspent\t58-59\nfallen-watch\tFallen Watch\tOsric the Hungry\t58-59\nfallen-watch\tFallen Watch\tOswin the Wailing\t~50\nfallen-watch\tFallen Watch\tPrince Ademaar Reims\t~45\nfallen-watch\tFallen Watch\tQuartermaster Girault\t50\nfallen-watch\tFallen Watch\tRavenous\t58\nfallen-watch\tFallen Watch\tSporemonger\t58\nfallen-watch\tFallen Watch\tTempleton\t60\nfallen-watch\tFallen Watch\tTwyst\t60\nfallen-watch\tFallen Watch\tVexil\t~52\nglass-flats\tGlass Flats\ta ancient basilisk\t~30\nglass-flats\tGlass Flats\ta barbed siphoner\t51-52\nglass-flats\tGlass Flats\ta black drake\t40-42\nglass-flats\tGlass Flats\ta bloated weaver\t51-52\nglass-flats\tGlass Flats\ta brackish basilisk\t30-31\nglass-flats\tGlass Flats\ta brittle surgeon\t51\nglass-flats\tGlass Flats\ta broodmistress\t54-55\nglass-flats\tGlass Flats\ta charred grovekeeper\t45-48\nglass-flats\tGlass Flats\ta charred peasant\t45-46\nglass-flats\tGlass Flats\ta charred ranger\t45-48\nglass-flats\tGlass Flats\ta coolwater basilisk\t26–28\nglass-flats\tGlass Flats\ta crystallized drake\t~40\nglass-flats\tGlass Flats\ta crystallized skeleton\t35-39\nglass-flats\tGlass Flats\ta cult initiate\t41 - 50\nglass-flats\tGlass Flats\ta cultist\t14 - 17\nglass-flats\tGlass Flats\ta cultist guard\t44\nglass-flats\tGlass Flats\ta cultist lookout\t43\nglass-flats\tGlass Flats\ta death's head scavenger\t47-48\nglass-flats\tGlass Flats\ta decaying drunk\t46-47\nglass-flats\tGlass Flats\ta decaying reservist\t46\nglass-flats\tGlass Flats\ta drowned knight\t52\nglass-flats\tGlass Flats\ta dust asp\t26\nglass-flats\tGlass Flats\ta dusty dire jackal\t24-26\nglass-flats\tGlass Flats\ta ebon acolyte\t~48-50\nglass-flats\tGlass Flats\ta fallen freeman\t45-48\nglass-flats\tGlass Flats\ta fallen warden\t47-50\nglass-flats\tGlass Flats\ta foul broodling\t49-50\nglass-flats\tGlass Flats\ta giant dust scarab\t27-28\nglass-flats\tGlass Flats\ta giant sand tick\t20\nglass-flats\tGlass Flats\ta Grimtide moondrowner\t~48\nglass-flats\tGlass Flats\ta Grimtide shellcaller\t~48\nglass-flats\tGlass Flats\ta Grimtide tidewatcher\t~48\nglass-flats\tGlass Flats\ta grizzled raider\t~42-44\nglass-flats\tGlass Flats\ta haunted messenger\t45\nglass-flats\tGlass Flats\ta herald\t55\nglass-flats\tGlass Flats\ta heretical zealot\t46-48\nglass-flats\tGlass Flats\ta highwayman prospect\t36-38\nglass-flats\tGlass Flats\ta Muggrah raider\t17-22\nglass-flats\tGlass Flats\ta Pyrmos mercenary\t~30\nglass-flats\tGlass Flats\ta ravenous creeper\t51-52\nglass-flats\tGlass Flats\ta road captain\t~40-42\nglass-flats\tGlass Flats\ta road deacon\t~41-43\nglass-flats\tGlass Flats\ta salt elemental\t~30-36\nglass-flats\tGlass Flats\ta salt gatherer\t~30\nglass-flats\tGlass Flats\ta sand giant scout\t36 - 40+\nglass-flats\tGlass Flats\ta sand strider\t24-26\nglass-flats\tGlass Flats\ta seasoned marauder\t~40-42\nglass-flats\tGlass Flats\ta seasoned spellslinger\t36-38\nglass-flats\tGlass Flats\ta shadowed scribe\t~48-50\nglass-flats\tGlass Flats\ta shard bat\t~33-35\nglass-flats\tGlass Flats\ta skeletal archer\t7-10\nglass-flats\tGlass Flats\ta skeletal footman\t45-48\nglass-flats\tGlass Flats\ta skeletal quartermaster\t48–49\nglass-flats\tGlass Flats\ta Szuurian viper\t24-26\nglass-flats\tGlass Flats\ta tormented guardian\t47-50\nglass-flats\tGlass Flats\ta veiled emissary\t~48-50\nglass-flats\tGlass Flats\ta venomous spiderling\t51-52\nglass-flats\tGlass Flats\ta veteran brigand\t~38-42\nglass-flats\tGlass Flats\ta visiting cultist\t41 - 45\nglass-flats\tGlass Flats\ta whirling warder\t47-50\nglass-flats\tGlass Flats\ta whispering adapt\t~48-50\nglass-flats\tGlass Flats\ta wyrmseer\t~48-50\nglass-flats\tGlass Flats\ta wyrmseer vizier\t~48-50\nglass-flats\tGlass Flats\tAdept Kossco\t~51-52\nglass-flats\tGlass Flats\tan abyssal emissary\t~48-50\nglass-flats\tGlass Flats\tan ancient basilisk\t>33\nglass-flats\tGlass Flats\tan apostle\t55\nglass-flats\tGlass Flats\tan ashen knight\t~48-51\nglass-flats\tGlass Flats\tan ashen seneschal\t46\nglass-flats\tGlass Flats\tan immolated grovekeeper\t47-50\nglass-flats\tGlass Flats\tan unfortunate foe\t45-46\nglass-flats\tGlass Flats\tBaron Bigtent\t20\nglass-flats\tGlass Flats\tBishop Aybram\t50\nglass-flats\tGlass Flats\tCaptain Brey\t50\nglass-flats\tGlass Flats\tChaim the Herald\t~55-56\nglass-flats\tGlass Flats\tDuneshell\t30\nglass-flats\tGlass Flats\tEbon Scholar Myrddin\t~51-52\nglass-flats\tGlass Flats\tEmissary Irina\t53\nglass-flats\tGlass Flats\tEsaneq\t51-52\nglass-flats\tGlass Flats\tFelix Rathmere\t45\nglass-flats\tGlass Flats\tFenrix Lightfoot\t50\nglass-flats\tGlass Flats\tGuillome the Accursed\t60\nglass-flats\tGlass Flats\tHigh Wyrmseer Valthrun\t53\nglass-flats\tGlass Flats\tHovarth Ezzadel\t51\nglass-flats\tGlass Flats\tLayla Faraj\t~30\nglass-flats\tGlass Flats\tLord Ga'Duuz\t61\nglass-flats\tGlass Flats\tMalik the Glass Viper\t~44\nglass-flats\tGlass Flats\tMaster Tracker Lark\t51\nglass-flats\tGlass Flats\tMistress Nephidna\t56\nglass-flats\tGlass Flats\tNadia al-Hakim\t~30\nglass-flats\tGlass Flats\tQuartermaster Girault\t50\nglass-flats\tGlass Flats\tRunner Murtazam\t~50\nglass-flats\tGlass Flats\tSami Hassoun\t~30\nglass-flats\tGlass Flats\tSelene Brightmantle\t45\nglass-flats\tGlass Flats\tSeneschal Kazmer\t49\nglass-flats\tGlass Flats\tServarator Vakraar\t37\nglass-flats\tGlass Flats\tShattershriek\t35\nglass-flats\tGlass Flats\tSoraya the Mirage\t40-41\nglass-flats\tGlass Flats\tStormcaller Tabigan\t~51-52\nglass-flats\tGlass Flats\tTarakhan the Boulder\t40-41\nglass-flats\tGlass Flats\tTarek Mansur\t~30\nglass-flats\tGlass Flats\tWar Wizard Leonath\t48\nglass-flats\tGlass Flats\tYealaroth the Consumed\t~40\nglinting-hollow\tGlinting Hollow\ta flourishing treant\t38+?\nglinting-hollow\tGlinting Hollow\ta forgotten shadow\t~45\nglinting-hollow\tGlinting Hollow\ta frostbloom dryad\t43-44\nglinting-hollow\tGlinting Hollow\ta glowing wisp\t42-44?\nglinting-hollow\tGlinting Hollow\ta large shadow\t42\nglinting-hollow\tGlinting Hollow\ta myconid prince\t46\nglinting-hollow\tGlinting Hollow\ta pale wisp\t42-44?\nglinting-hollow\tGlinting Hollow\ta predatory spider\t42\nglinting-hollow\tGlinting Hollow\ta prowling wolf\t38\nglinting-hollow\tGlinting Hollow\ta snarling wolf\t38\nglinting-hollow\tGlinting Hollow\ta snowhide bear\t43-44\nglinting-hollow\tGlinting Hollow\ta treant\t39\nglinting-hollow\tGlinting Hollow\ta wandering spider\t42\nglinting-hollow\tGlinting Hollow\ta whispering shadow\t42\nglinting-hollow\tGlinting Hollow\ta winterveil dryad\t43-44\nglinting-hollow\tGlinting Hollow\tGazer\t47\nglinting-hollow\tGlinting Hollow\tHrask\t~45\nglinting-hollow\tGlinting Hollow\tSoftpaws\t41\nglinting-hollow\tGlinting Hollow\tStrig\t~43\nglinting-hollow\tGlinting Hollow\tSylvara Winterveil\t~45\nglinting-hollow\tGlinting Hollow\tThornbark\t41\ngrain-cellar\tGrain Cellar\ta craven cultist\t31-32\ngrain-cellar\tGrain Cellar\ta devoted cultist\t~31-32\ngrain-cellar\tGrain Cellar\ta diminished ghost\t31-32\ngrain-cellar\tGrain Cellar\ta ghostly cleric\t30-32\ngrain-cellar\tGrain Cellar\ta ghostly fighter\t30-32\ngrain-cellar\tGrain Cellar\ta ghostly figure\t30-32\ngrain-cellar\tGrain Cellar\ta lingering ghost\t31-32\ngrain-cellar\tGrain Cellar\ta nefarious cultist\t~31-32\ngrain-cellar\tGrain Cellar\ta priestess of Kravvin\t32\ngrain-cellar\tGrain Cellar\ta skeletal captive\t31-32\ngrain-cellar\tGrain Cellar\ta skeletal slave\t31-32\ngrain-cellar\tGrain Cellar\ta skeletal worker\t30-32\ngrain-cellar\tGrain Cellar\ta wandering skeleton\t30-32\ngrain-cellar\tGrain Cellar\tKhalid al-Bahri\t~34-35\ngrain-cellar\tGrain Cellar\tLeila al-Bahri\t~33-34\ngrain-cellar\tGrain Cellar\tRais Muzari\t32\ngrain-cellar\tGrain Cellar\tZakariah Shriki\t31\ngreat-cavern-sea\tGreat Cavern Sea\ta Blacktide chef\t23-24\ngreat-cavern-sea\tGreat Cavern Sea\ta Blacktide cleric\t23-24\ngreat-cavern-sea\tGreat Cavern Sea\ta Blacktide guard\t23-24\ngreat-cavern-sea\tGreat Cavern Sea\ta Blacktide mariner\t29\ngreat-cavern-sea\tGreat Cavern Sea\ta Blacktide raider\t23-25\ngreat-cavern-sea\tGreat Cavern Sea\ta Blacktide seer\t23-25\ngreat-cavern-sea\tGreat Cavern Sea\ta Blacktide tracker\t23-24\ngreat-cavern-sea\tGreat Cavern Sea\ta Blacktide warmage\t23-24\ngreat-cavern-sea\tGreat Cavern Sea\ta Blacktide warmonger\t26\ngreat-cavern-sea\tGreat Cavern Sea\ta Bloodchain overseer\t25\ngreat-cavern-sea\tGreat Cavern Sea\ta Bloodynose captain\t16\ngreat-cavern-sea\tGreat Cavern Sea\ta Bloodynose frightener\t~15-18\ngreat-cavern-sea\tGreat Cavern Sea\ta Bloodynose schemer\t13-14\ngreat-cavern-sea\tGreat Cavern Sea\ta Bloodynose sergeant\t15\ngreat-cavern-sea\tGreat Cavern Sea\ta Bloodynose stabber\t16-18\ngreat-cavern-sea\tGreat Cavern Sea\ta Bloodynose voodooist\t15-18\ngreat-cavern-sea\tGreat Cavern Sea\ta captured dockhand\t~23\ngreat-cavern-sea\tGreat Cavern Sea\ta corrupt clergyman\t26\ngreat-cavern-sea\tGreat Cavern Sea\ta crocodile breeder\t38~\ngreat-cavern-sea\tGreat Cavern Sea\ta cult attendant\t46\ngreat-cavern-sea\tGreat Cavern Sea\ta cultist\t14 - 17\ngreat-cavern-sea\tGreat Cavern Sea\ta deceptive trickster\t24+\ngreat-cavern-sea\tGreat Cavern Sea\ta drowned attendant\t47-48\ngreat-cavern-sea\tGreat Cavern Sea\ta drowned rite-caster\t54\ngreat-cavern-sea\tGreat Cavern Sea\ta drowned sentry\t54\ngreat-cavern-sea\tGreat Cavern Sea\ta drowned warden\t54\ngreat-cavern-sea\tGreat Cavern Sea\ta Dustrend patroller\t29-31\ngreat-cavern-sea\tGreat Cavern Sea\ta fallen sentinel\t19\ngreat-cavern-sea\tGreat Cavern Sea\ta fire elemental\t45-48\ngreat-cavern-sea\tGreat Cavern Sea\ta flame caller\t50\ngreat-cavern-sea\tGreat Cavern Sea\ta gruff farmhand\t25\ngreat-cavern-sea\tGreat Cavern Sea\ta ratman sentry\t35\ngreat-cavern-sea\tGreat Cavern Sea\ta restless adept\t24+\ngreat-cavern-sea\tGreat Cavern Sea\ta shady farmer\t22-23\ngreat-cavern-sea\tGreat Cavern Sea\ta shallows basilisk\t17\ngreat-cavern-sea\tGreat Cavern Sea\ta shelter bat\t16\ngreat-cavern-sea\tGreat Cavern Sea\ta shore beetle\t15\ngreat-cavern-sea\tGreat Cavern Sea\ta skeletal acolyte\t17\ngreat-cavern-sea\tGreat Cavern Sea\ta skeletal cleric\t6 - 10\ngreat-cavern-sea\tGreat Cavern Sea\ta skeletal guard\t~12-15\ngreat-cavern-sea\tGreat Cavern Sea\ta skeletal soldier\t17\ngreat-cavern-sea\tGreat Cavern Sea\ta smuggler lookout\t28-30\ngreat-cavern-sea\tGreat Cavern Sea\ta strand wasp\t23-24\ngreat-cavern-sea\tGreat Cavern Sea\ta tidewall basilisk\t29\ngreat-cavern-sea\tGreat Cavern Sea\ta traversed forefather\t16\ngreat-cavern-sea\tGreat Cavern Sea\tan ashira ain guard\t16-19\ngreat-cavern-sea\tGreat Cavern Sea\tBoss Gurrok\t18\ngreat-cavern-sea\tGreat Cavern Sea\tCommander Mangles\t20\ngreat-cavern-sea\tGreat Cavern Sea\tCrafty Rufkas\t16\ngreat-cavern-sea\tGreat Cavern Sea\tDhurazzim\t~52\ngreat-cavern-sea\tGreat Cavern Sea\tDuneseer Hadi\t22\ngreat-cavern-sea\tGreat Cavern Sea\tEamon Kassir\t25\ngreat-cavern-sea\tGreat Cavern Sea\tElder Cavrisse\t52-54\ngreat-cavern-sea\tGreat Cavern Sea\tForeman Vikkit\t19-24?\ngreat-cavern-sea\tGreat Cavern Sea\tGeneral Overlord Bloodynose\t21+\ngreat-cavern-sea\tGreat Cavern Sea\tGholly the Runaway\t46-47\ngreat-cavern-sea\tGreat Cavern Sea\tKarif Jamah\t20+\ngreat-cavern-sea\tGreat Cavern Sea\tMorgak Foamscar\t20\ngreat-cavern-sea\tGreat Cavern Sea\tOld Brinehide\t20?\ngreat-cavern-sea\tGreat Cavern Sea\tOverseer Vashruk\t16 or 17\ngreat-cavern-sea\tGreat Cavern Sea\tResearcher Harseal\t16\ngreat-cavern-sea\tGreat Cavern Sea\tRuin Bat\t~42-44\ngreat-cavern-sea\tGreat Cavern Sea\tSkerrick\t24\ngreat-cavern-sea\tGreat Cavern Sea\tThorne Grinholdt\t28\ngreat-cavern-sea\tGreat Cavern Sea\tVhaleth Hal'kareth\t60\ngreat-cavern-sea\tGreat Cavern Sea\tVikar Brask\t16 or 17\ngrimtide-sanctum\tGrimtide Sanctum\ta Grimtide deepseeress\t~48\ngrimtide-sanctum\tGrimtide Sanctum\ta Grimtide echohexer\t~48\ngrimtide-sanctum\tGrimtide Sanctum\ta Grimtide fangbearer\t~48\ngrimtide-sanctum\tGrimtide Sanctum\ta Grimtide kelpweaver\t~48\ngrimtide-sanctum\tGrimtide Sanctum\ta Grimtide moondrowner\t~48\ngrimtide-sanctum\tGrimtide Sanctum\ta Grimtide reefshaper\t~48\ngrimtide-sanctum\tGrimtide Sanctum\ta Grimtide shellcaller\t~48\ngrimtide-sanctum\tGrimtide Sanctum\ta Grimtide tidewatcher\t~48\ngrimtide-sanctum\tGrimtide Sanctum\ta sanctum elemental\t~48\ngrimtide-sanctum\tGrimtide Sanctum\ta sanctum shark\t~48\ngrimtide-sanctum\tGrimtide Sanctum\ta slithering serpent\t~48\ngrimtide-sanctum\tGrimtide Sanctum\tBloatbelly\t50\ngrimtide-sanctum\tGrimtide Sanctum\tBraggla the Spawnkeeper\t50\ngrimtide-sanctum\tGrimtide Sanctum\tDevourhymn Glomenda\t~50\ngrimtide-sanctum\tGrimtide Sanctum\tSilent Nirra\t50\ngrimtide-sanctum\tGrimtide Sanctum\tTidecaller Selka\t50\ngrimtide-sanctum\tGrimtide Sanctum\tVesska the Bloodbound\t50\ninfested-crypt\tInfested Crypt\ta crypt broodmother\t17\ninfested-crypt\tInfested Crypt\ta frenzied crypt guardian\t16\nkeepers-bight\tKeeper's Bight\ta black bear\t10-12\nkeepers-bight\tKeeper's Bight\ta black drake\t40-42\nkeepers-bight\tKeeper's Bight\ta black serpent\t15+\nkeepers-bight\tKeeper's Bight\ta black wolf alpha\t23-25\nkeepers-bight\tKeeper's Bight\ta Blacktide acolyte\t23-24\nkeepers-bight\tKeeper's Bight\ta Blacktide bowman\t23-24\nkeepers-bight\tKeeper's Bight\ta Blacktide brute\t23-25\nkeepers-bight\tKeeper's Bight\ta Blacktide chef\t23-24\nkeepers-bight\tKeeper's Bight\ta Blacktide cleric\t23-24\nkeepers-bight\tKeeper's Bight\ta Blacktide guard\t23-24\nkeepers-bight\tKeeper's Bight\ta Blacktide mariner\t29\nkeepers-bight\tKeeper's Bight\ta Blacktide raider\t23-25\nkeepers-bight\tKeeper's Bight\ta Blacktide seer\t23-25\nkeepers-bight\tKeeper's Bight\ta Blacktide slaver\t23-25\nkeepers-bight\tKeeper's Bight\ta Blacktide tracker\t23-24\nkeepers-bight\tKeeper's Bight\ta Blacktide warmage\t23-24\nkeepers-bight\tKeeper's Bight\ta Blacktide warmonger\t26\nkeepers-bight\tKeeper's Bight\ta Bloodchain overseer\t25\nkeepers-bight\tKeeper's Bight\ta Bloodynose captain\t16\nkeepers-bight\tKeeper's Bight\ta Bloodynose scarer\t11\nkeepers-bight\tKeeper's Bight\ta Bloodynose schemer\t13-14\nkeepers-bight\tKeeper's Bight\ta Bloodynose sergeant\t15\nkeepers-bight\tKeeper's Bight\ta Bloodynose spooker\t13-14\nkeepers-bight\tKeeper's Bight\ta Bloodynose witch doctor\t15\nkeepers-bight\tKeeper's Bight\ta Calafreyan captain\t17\nkeepers-bight\tKeeper's Bight\ta Calafreyan soldier\t11 - 12\nkeepers-bight\tKeeper's Bight\ta calmed cleanser\t3-4\nkeepers-bight\tKeeper's Bight\ta canyon stalker\t25\nkeepers-bight\tKeeper's Bight\ta captured dockhand\t~23\nkeepers-bight\tKeeper's Bight\ta cave bear\t20-21\nkeepers-bight\tKeeper's Bight\ta charred acolyte\t15\nkeepers-bight\tKeeper's Bight\ta chasm drake\t25-27\nkeepers-bight\tKeeper's Bight\ta coolwater basilisk\t26–28\nkeepers-bight\tKeeper's Bight\ta corrupt clergyman\t26\nkeepers-bight\tKeeper's Bight\ta corrupted hill giant\t44-47\nkeepers-bight\tKeeper's Bight\ta cultist\t14 - 17\nkeepers-bight\tKeeper's Bight\ta Deepcut miner\t3-5\nkeepers-bight\tKeeper's Bight\ta Deepcut overseer\t5-6\nkeepers-bight\tKeeper's Bight\ta Deepgulp berserker\t10-11\nkeepers-bight\tKeeper's Bight\ta Deepgulp explorer\t5-7\nkeepers-bight\tKeeper's Bight\ta Deepgulp hunter\t10-11\nkeepers-bight\tKeeper's Bight\ta Deepgulp runt\t5-7\nkeepers-bight\tKeeper's Bight\ta Deepgulp scavenger\t10-11\nkeepers-bight\tKeeper's Bight\ta Deepgulp warrior\t10-11\nkeepers-bight\tKeeper's Bight\ta dirty dissolver\t6-7\nkeepers-bight\tKeeper's Bight\ta disgraced friar\t5-7\nkeepers-bight\tKeeper's Bight\ta dunes madman\t10\nkeepers-bight\tKeeper's Bight\ta fae guardian\t36\nkeepers-bight\tKeeper's Bight\ta fae wanderer\t36\nkeepers-bight\tKeeper's Bight\ta fallen sentinel\t19\nkeepers-bight\tKeeper's Bight\ta Fellstone ragecaller\t9-11\nkeepers-bight\tKeeper's Bight\ta Fellstone shaman\t9-11\nkeepers-bight\tKeeper's Bight\ta Fellstone tracker\t8-10\nkeepers-bight\tKeeper's Bight\ta filth forager\t7\nkeepers-bight\tKeeper's Bight\ta forest drakeling\t16-18\nkeepers-bight\tKeeper's Bight\ta forest stalker\t21\nkeepers-bight\tKeeper's Bight\ta forest whelp\t10\nkeepers-bight\tKeeper's Bight\ta fossergrim watcher\t9-11\nkeepers-bight\tKeeper's Bight\ta ghastly cook\t16\nkeepers-bight\tKeeper's Bight\ta ghost\t10-14\nkeepers-bight\tKeeper's Bight\ta gnomish architect\t11-13\nkeepers-bight\tKeeper's Bight\ta gnomish engineer\t11 to 13\nkeepers-bight\tKeeper's Bight\ta goblin drunk\t10\nkeepers-bight\tKeeper's Bight\ta goblin sneak\t8-10\nkeepers-bight\tKeeper's Bight\ta goblin troublemaker\t9\nkeepers-bight\tKeeper's Bight\ta grave robber\t6\nkeepers-bight\tKeeper's Bight\ta greater shadowbone\t7-9\nkeepers-bight\tKeeper's Bight\ta green drake\t32+\nkeepers-bight\tKeeper's Bight\ta henchman\t27\nkeepers-bight\tKeeper's Bight\ta hill giant bandit\t~45\nkeepers-bight\tKeeper's Bight\ta hopeful pledge\t10\nkeepers-bight\tKeeper's Bight\ta houseless hacker\t7\nkeepers-bight\tKeeper's Bight\ta lawbreaker\t17\nkeepers-bight\tKeeper's Bight\ta loyal protector\t18\nkeepers-bight\tKeeper's Bight\ta Muggrah raider\t17-22\nkeepers-bight\tKeeper's Bight\ta muttering detainee\t3-4\nkeepers-bight\tKeeper's Bight\ta pleading prospect\t10-11\nkeepers-bight\tKeeper's Bight\ta poacher bruiser\t28-30\nkeepers-bight\tKeeper's Bight\ta poacher herbalist\t28-30\nkeepers-bight\tKeeper's Bight\ta poacher pathfinder\t28-30\nkeepers-bight\tKeeper's Bight\ta reanimated elven archer\t10-11\nkeepers-bight\tKeeper's Bight\ta river pirate\t19\nkeepers-bight\tKeeper's Bight\ta shadow wolf\t12-15\nkeepers-bight\tKeeper's Bight\ta shady farmer\t22-23\nkeepers-bight\tKeeper's Bight\ta skeletal archer\t7-10\nkeepers-bight\tKeeper's Bight\ta skeletal cavalier\t6-10\nkeepers-bight\tKeeper's Bight\ta skeletal cleric\t6 - 10\nkeepers-bight\tKeeper's Bight\ta skeletal deacon\t5-6\nkeepers-bight\tKeeper's Bight\ta skeletal knight\t10+\nkeepers-bight\tKeeper's Bight\ta skeletal monk\t8-10\nkeepers-bight\tKeeper's Bight\ta skeletal soldier\t17\nkeepers-bight\tKeeper's Bight\ta Skintaker bravo\t~11-14\nkeepers-bight\tKeeper's Bight\ta Skintaker ritualist\t~11-14\nkeepers-bight\tKeeper's Bight\ta Skintaker sneak\t~11-14\nkeepers-bight\tKeeper's Bight\ta soothing gelmother\t11\nkeepers-bight\tKeeper's Bight\ta timber wolf\t~7-8\nkeepers-bight\tKeeper's Bight\ta traversed forefather\t16\nkeepers-bight\tKeeper's Bight\ta vicious bight asp\t~8\nkeepers-bight\tKeeper's Bight\ta wandering soul\t9-11\nkeepers-bight\tKeeper's Bight\ta wasp drone\t1\nkeepers-bight\tKeeper's Bight\ta wasp scout\t7-9\nkeepers-bight\tKeeper's Bight\ta wasp worker\t3-4\nkeepers-bight\tKeeper's Bight\ta wererat fanatic\t10-12\nkeepers-bight\tKeeper's Bight\ta wererat fiend\t10-12\nkeepers-bight\tKeeper's Bight\ta wererat lancer\t10-12\nkeepers-bight\tKeeper's Bight\ta wererat plaguespreader\t10-12\nkeepers-bight\tKeeper's Bight\ta wererat stalker\t10-12\nkeepers-bight\tKeeper's Bight\ta willowisp\t9\nkeepers-bight\tKeeper's Bight\ta Wyrmsbane crusader\t~15\nkeepers-bight\tKeeper's Bight\tan abominable ghoul\t18-20\nkeepers-bight\tKeeper's Bight\tan aggressive black bear\t10\nkeepers-bight\tKeeper's Bight\tan agitated cultist\t5-7\nkeepers-bight\tKeeper's Bight\tan aspiring assassin\t7\nkeepers-bight\tKeeper's Bight\tan elder black bear\t16+\nkeepers-bight\tKeeper's Bight\tan elder shadowbone\t10-12\nkeepers-bight\tKeeper's Bight\tan enslaved dwarf\t23-24\nkeepers-bight\tKeeper's Bight\tan enslaved elf\t23-24\nkeepers-bight\tKeeper's Bight\tan enslaved gnome\t23-24\nkeepers-bight\tKeeper's Bight\tan enslaved human\t23-24\nkeepers-bight\tKeeper's Bight\tan infected inmate\t7\nkeepers-bight\tKeeper's Bight\tan Unheard observer\t7\nkeepers-bight\tKeeper's Bight\tan Unheard recruiter\t10\nkeepers-bight\tKeeper's Bight\tBelthakar Dunecaller\t26\nkeepers-bight\tKeeper's Bight\tBrak'zul Bonecarver\t27~\nkeepers-bight\tKeeper's Bight\tBrukk Goldgut\t~46\nkeepers-bight\tKeeper's Bight\tCommander Mangles\t20\nkeepers-bight\tKeeper's Bight\tDubar Falshim\t42\nkeepers-bight\tKeeper's Bight\tEamon Kassir\t25\nkeepers-bight\tKeeper's Bight\tGerhardt Graves\t8 - 9\nkeepers-bight\tKeeper's Bight\tGrubbfist\t9\nkeepers-bight\tKeeper's Bight\tKarif Jamah\t20+\nkeepers-bight\tKeeper's Bight\tKrelvya Drynn\t60+\nkeepers-bight\tKeeper's Bight\tKyros Emeraldscale\t8\nkeepers-bight\tKeeper's Bight\tMalrec Veyne\tGreen to level 19\nkeepers-bight\tKeeper's Bight\tMirella Nighthorn\t25-26\nkeepers-bight\tKeeper's Bight\tMorthkara the Blight\t42\nkeepers-bight\tKeeper's Bight\tRarthan Wartide\t26\nkeepers-bight\tKeeper's Bight\tRedpaw\t25\nkeepers-bight\tKeeper's Bight\tRiddrick the Cursed\t14\nkeepers-bight\tKeeper's Bight\tSnar the Egg Collector\t8\nkeepers-bight\tKeeper's Bight\tThoren Blackwood\t25\nkeepers-bight\tKeeper's Bight\tTimberfang\t25-26\nkeepers-bight\tKeeper's Bight\tToma the Two-Faced\t8-9\nkeepers-bight\tKeeper's Bight\tWarlord Muggrah\t25\nkeepers-bight\tKeeper's Bight\tWidow Vethra\t16\nnight-harbor\tNight Harbor\ta bejeweled skeleton\t16\nnight-harbor\tNight Harbor\ta Bloodynose fumer\t11\nnight-harbor\tNight Harbor\ta Bloodynose scarer\t11\nnight-harbor\tNight Harbor\ta Bloodynose schemer\t13-14\nnight-harbor\tNight Harbor\ta Bloodynose sergeant\t15\nnight-harbor\tNight Harbor\ta Bloodynose spooker\t13-14\nnight-harbor\tNight Harbor\ta Bloodynose witch doctor\t15\nnight-harbor\tNight Harbor\ta Calafreyan soldier\t11 - 12\nnight-harbor\tNight Harbor\ta catacombs rat\t10\nnight-harbor\tNight Harbor\ta Claw aide\t40\nnight-harbor\tNight Harbor\ta Claw blackguard\t~35\nnight-harbor\tNight Harbor\ta Claw enforcer\t34-36\nnight-harbor\tNight Harbor\ta Claw henchman\t35\nnight-harbor\tNight Harbor\ta Claw rhetor\t37\nnight-harbor\tNight Harbor\ta Claw shafi\t~35\nnight-harbor\tNight Harbor\ta Claw steward\t35\nnight-harbor\tNight Harbor\ta Claw vilicus\t34-36\nnight-harbor\tNight Harbor\ta cobweave spider\t3-5\nnight-harbor\tNight Harbor\ta cobweaver avicularia\t5\nnight-harbor\tNight Harbor\ta cobweaver hatchling\t1\nnight-harbor\tNight Harbor\ta cobweaver spider\t5\nnight-harbor\tNight Harbor\ta contrabandier\t17-18?\nnight-harbor\tNight Harbor\ta cracked beetle\t12\nnight-harbor\tNight Harbor\ta crocodile\t11-13\nnight-harbor\tNight Harbor\ta crocodile hatchling\t3-4\nnight-harbor\tNight Harbor\ta crowned skeleton\t16-17\nnight-harbor\tNight Harbor\ta cultist\t14 - 17\nnight-harbor\tNight Harbor\ta deceptive trickster\t24+\nnight-harbor\tNight Harbor\ta Deepcut miner\t3-5\nnight-harbor\tNight Harbor\ta Deepgulp explorer\t5-7\nnight-harbor\tNight Harbor\ta Deepgulp hunter\t10-11\nnight-harbor\tNight Harbor\ta Deepgulp runt\t5-7\nnight-harbor\tNight Harbor\ta Deepgulp scavenger\t10-11\nnight-harbor\tNight Harbor\ta Deepgulp warrior\t10-11\nnight-harbor\tNight Harbor\ta desert bat\t1\nnight-harbor\tNight Harbor\ta dirty dissolver\t6-7\nnight-harbor\tNight Harbor\ta diseased bat\t10\nnight-harbor\tNight Harbor\ta disgraced friar\t5-7\nnight-harbor\tNight Harbor\ta dune scarab\t3\nnight-harbor\tNight Harbor\ta dunes madman\t10\nnight-harbor\tNight Harbor\ta dunes scarab\t3\nnight-harbor\tNight Harbor\ta dusty scarab\t11-12\nnight-harbor\tNight Harbor\ta Fellstone ragecaller\t9-11\nnight-harbor\tNight Harbor\ta Fellstone shaman\t9-11\nnight-harbor\tNight Harbor\ta Fellstone tracker\t8-10\nnight-harbor\tNight Harbor\ta filth forager\t7\nnight-harbor\tNight Harbor\ta fire beetle\t3\nnight-harbor\tNight Harbor\ta fossergrim watcher\t9-11\nnight-harbor\tNight Harbor\ta ghost\t10-14\nnight-harbor\tNight Harbor\ta ghoulish custodian\t16\nnight-harbor\tNight Harbor\ta gnomish engineer\t11 to 13\nnight-harbor\tNight Harbor\ta gnomish surveyor\t11-13\nnight-harbor\tNight Harbor\ta goblin drunk\t10\nnight-harbor\tNight Harbor\ta goblin gambler\t10\nnight-harbor\tNight Harbor\ta goblin squatter\t10\nnight-harbor\tNight Harbor\ta goblin troublemaker\t9\nnight-harbor\tNight Harbor\ta grave robber\t6\nnight-harbor\tNight Harbor\ta hired tracker\t31-33\nnight-harbor\tNight Harbor\ta hungry harpooner\t7\nnight-harbor\tNight Harbor\ta jackal\t4\nnight-harbor\tNight Harbor\ta jackal pup\t1\nnight-harbor\tNight Harbor\ta large desert bat\t3\nnight-harbor\tNight Harbor\ta large dunes bat\t3\nnight-harbor\tNight Harbor\ta large rat\t1\nnight-harbor\tNight Harbor\ta lawbreaker\t17\nnight-harbor\tNight Harbor\ta loyal protector\t18\nnight-harbor\tNight Harbor\ta mad prophet\t~17\nnight-harbor\tNight Harbor\ta majestic skeleton\t16\nnight-harbor\tNight Harbor\ta noble skeleton\t15\nnight-harbor\tNight Harbor\ta pale assistant\t42\nnight-harbor\tNight Harbor\ta pale guard\t~40\nnight-harbor\tNight Harbor\ta pale lieutenant\t~40\nnight-harbor\tNight Harbor\ta pale seeker\t40\nnight-harbor\tNight Harbor\ta pale senior\t42\nnight-harbor\tNight Harbor\ta pristine beetle\t14\nnight-harbor\tNight Harbor\ta rampaging wererat\t<20\nnight-harbor\tNight Harbor\ta rattlesnake\t4\nnight-harbor\tNight Harbor\ta reanimated elven archer\t10-11\nnight-harbor\tNight Harbor\ta risen zombie\t7 - 11\nnight-harbor\tNight Harbor\ta river pirate\t19\nnight-harbor\tNight Harbor\ta rotting skeleton\t1\nnight-harbor\tNight Harbor\ta sanguine bat\t13\nnight-harbor\tNight Harbor\ta scrawny rat\t~17\nnight-harbor\tNight Harbor\ta sickened ashira\t15\nnight-harbor\tNight Harbor\ta skeletal archer\t7-10\nnight-harbor\tNight Harbor\ta skeletal cavalier\t6-10\nnight-harbor\tNight Harbor\ta skeletal cleric\t6 - 10\nnight-harbor\tNight Harbor\ta skeletal deacon\t5-6\nnight-harbor\tNight Harbor\ta skeletal knight\t10+\nnight-harbor\tNight Harbor\ta skeletal marksman\t10\nnight-harbor\tNight Harbor\ta skeletal priest\t6 - 8\nnight-harbor\tNight Harbor\ta skeletal researcher\t14-15\nnight-harbor\tNight Harbor\ta skeleton\t4-6\nnight-harbor\tNight Harbor\ta Skintaker bravo\t~11-14\nnight-harbor\tNight Harbor\ta Skintaker ritualist\t~11-14\nnight-harbor\tNight Harbor\ta Skintaker sneak\t~11-14\nnight-harbor\tNight Harbor\ta sludge sifter\t3-6\nnight-harbor\tNight Harbor\ta soiled salvager\t7\nnight-harbor\tNight Harbor\ta spiderling\t2\nnight-harbor\tNight Harbor\ta starving spearfisher\t4\nnight-harbor\tNight Harbor\ta wererat fanatic\t10-12\nnight-harbor\tNight Harbor\ta wererat fiend\t10-12\nnight-harbor\tNight Harbor\ta wererat lancer\t10-12\nnight-harbor\tNight Harbor\ta wererat plaguespreader\t10-12\nnight-harbor\tNight Harbor\ta wererat stalker\t10-12\nnight-harbor\tNight Harbor\ta wharf rat\t3\nnight-harbor\tNight Harbor\ta Wyrmsbane crusader\t~15\nnight-harbor\tNight Harbor\tAaliyah\t40\nnight-harbor\tNight Harbor\tAide Aida\t37-38\nnight-harbor\tNight Harbor\tan agitated cultist\t5-7\nnight-harbor\tNight Harbor\tan angered spirit\t~13-14\nnight-harbor\tNight Harbor\tan aspiring assassin\t7\nnight-harbor\tNight Harbor\tan Easthymnite traveler\t1\nnight-harbor\tNight Harbor\tan emissary\t3\nnight-harbor\tNight Harbor\tan infamous swashbuckler\t21\nnight-harbor\tNight Harbor\tan infected inmate\t7\nnight-harbor\tNight Harbor\tan old scarab\t14\nnight-harbor\tNight Harbor\tan ornate beetle\t14\nnight-harbor\tNight Harbor\tan Unheard recruiter\t10\nnight-harbor\tNight Harbor\tan unrelenting don\t20-25\nnight-harbor\tNight Harbor\tAyip\t13\nnight-harbor\tNight Harbor\tAzursen\t5-10\nnight-harbor\tNight Harbor\tCormac Renshaw\t~23\nnight-harbor\tNight Harbor\tDario Numas\t10\nnight-harbor\tNight Harbor\tEamon Kassir\t25\nnight-harbor\tNight Harbor\tGatekeeper Nusder\tRed to 15\nnight-harbor\tNight Harbor\tGerhardt Graves\t8 - 9\nnight-harbor\tNight Harbor\tGrubbfist\t9\nnight-harbor\tNight Harbor\tGuard Halfsies\t40\nnight-harbor\tNight Harbor\tGuardian Crepus\t16\nnight-harbor\tNight Harbor\tGuardian Noctus\t16\nnight-harbor\tNight Harbor\tJumthem\t15\nnight-harbor\tNight Harbor\tKarif Jamah\t20+\nnight-harbor\tNight Harbor\tMalchiok the Priest\t24-25\nnight-harbor\tNight Harbor\tManciple Daphne\t42\nnight-harbor\tNight Harbor\tMayana\t15\nnight-harbor\tNight Harbor\tMila Dastan\t21\nnight-harbor\tNight Harbor\tNight Terror\t8\nnight-harbor\tNight Harbor\tNoel Klares\t3\nnight-harbor\tNight Harbor\tPasha Patrice\t35\nnight-harbor\tNight Harbor\tRiddrick the Cursed\t14\nnight-harbor\tNight Harbor\tRipper\t>60\nnight-harbor\tNight Harbor\tSahir Muzalal\t16 or 17\nnight-harbor\tNight Harbor\tShon Ibn Lail\t< 20\nnight-harbor\tNight Harbor\tSima Filipa\t44\nnight-harbor\tNight Harbor\tSnar the Egg Collector\t8\nnight-harbor\tNight Harbor\tTaeresh Deathcharmer\t14\nnight-harbor\tNight Harbor\tTansy Farwinds\t35?\nnight-harbor\tNight Harbor\tTimmon Bell\t~8\nnight-harbor\tNight Harbor\tToma the Two-Faced\t8-9\nnight-harbor\tNight Harbor\tVikar Brask\t16 or 17\nnight-harbor\tNight Harbor\tVorkuul Blighteye\t7\nnight-harbor\tNight Harbor\tWhiskey\t~12\nnight-harbor\tNight Harbor\tWilly\t5\nrothold\tRothold\ta Valtheris andrapodist\t40\nrothold\tRothold\ta Valtheris gaoler\t45\nrothold\tRothold\tan engorged feeder\t32\nrothold\tRothold\tBarkmother Aelindra\t40\nrothold\tRothold\tDistiller Sybil\t~36-38\nrothold\tRothold\tDuke Mygdrath\t35-39\nrothold\tRothold\tPrince Ademaar Reims\t~45\nscarwood\tScarwood\ta bandit\t10\nscarwood\tScarwood\ta black drake\t40-42\nscarwood\tScarwood\ta charred ranger\t45-48\nscarwood\tScarwood\ta corrupted hill giant\t44-47\nscarwood\tScarwood\ta cult initiate\t41 - 50\nscarwood\tScarwood\ta decaying reservist\t46\nscarwood\tScarwood\ta drowned knight\t52\nscarwood\tScarwood\ta drowned sentry\t54\nscarwood\tScarwood\ta emerald grass viper\t<30\nscarwood\tScarwood\ta green drake\t32+\nscarwood\tScarwood\ta Grimtide deepseeress\t~48\nscarwood\tScarwood\ta Grimtide tidewatcher\t~48\nscarwood\tScarwood\ta heretical zealot\t46-48\nscarwood\tScarwood\ta Mist Bat\t30-32\nscarwood\tScarwood\ta sand giant brigand\t~57-59+\nscarwood\tScarwood\ta shady poacher\t34\nscarwood\tScarwood\ta spirit\t40-43\nscarwood\tScarwood\ta timber wolf\t~7-8\nscarwood\tScarwood\ta visiting cultist\t41 - 45\nscarwood\tScarwood\ta wyrmseer vizier\t~48-50\nscarwood\tScarwood\tan abyssal emissary\t~48-50\nscarwood\tScarwood\tan Ail'trist cleric\t38\nscarwood\tScarwood\tan Ail'trist sentry\t38\nscarwood\tScarwood\tan ashen knight\t~48-51\nscarwood\tScarwood\tan emerald grass viper\t21-25\nscarwood\tScarwood\tan enthralled giant\t~45\nscarwood\tScarwood\tGarran Grinholdt\t28\nscarwood\tScarwood\tHigh Wyrmseer Valthrun\t53\nscarwood\tScarwood\tHovarth Ezzadel\t51\nscarwood\tScarwood\tKrev Thistlehook\t36\nscarwood\tScarwood\tLady Tristanya Thrym\t45\nscarwood\tScarwood\tThorne Grinholdt\t28\nscarwood\tScarwood\tVaslir Kareth\t45\nscarwood\tScarwood\tWitherwood\t~40\nscarwood\tScarwood\tYurl Rootrender\t46\nshaded-dunes\tShaded Dunes\ta bandit\t10\nshaded-dunes\tShaded Dunes\ta caiman\t8-10\nshaded-dunes\tShaded Dunes\ta crocodile\t11-13\nshaded-dunes\tShaded Dunes\ta crocodile hatchling\t3-4\nshaded-dunes\tShaded Dunes\ta cultist\t14 - 17\nshaded-dunes\tShaded Dunes\ta desert bat\t1\nshaded-dunes\tShaded Dunes\ta dunes madman\t10\nshaded-dunes\tShaded Dunes\ta dunes scarab\t3\nshaded-dunes\tShaded Dunes\ta fire beetle\t3\nshaded-dunes\tShaded Dunes\ta giant dunes scarab\t10\nshaded-dunes\tShaded Dunes\ta giant fire beetle\t7-8\nshaded-dunes\tShaded Dunes\ta jackal\t4\nshaded-dunes\tShaded Dunes\ta jackal pup\t1\nshaded-dunes\tShaded Dunes\ta large desert bat\t3\nshaded-dunes\tShaded Dunes\ta large dunes bat\t3\nshaded-dunes\tShaded Dunes\ta large rat\t1\nshaded-dunes\tShaded Dunes\ta League prospect\t15?\nshaded-dunes\tShaded Dunes\ta mendicant\t15ish?\nshaded-dunes\tShaded Dunes\ta rattlesnake\t4\nshaded-dunes\tShaded Dunes\ta rotting skeleton\t1\nshaded-dunes\tShaded Dunes\ta sand giant scout\t36 - 40+\nshaded-dunes\tShaded Dunes\ta shimmering shadow\t30s\nshaded-dunes\tShaded Dunes\ta sickened ashira\t15\nshaded-dunes\tShaded Dunes\ta skeleton\t4-6\nshaded-dunes\tShaded Dunes\ta spiderling\t2\nshaded-dunes\tShaded Dunes\ta stumbling zombie\t8\nshaded-dunes\tShaded Dunes\ta willowisp\t9\nshaded-dunes\tShaded Dunes\tan ashira raider\t5-7\nshaded-dunes\tShaded Dunes\tBlackscale\t~28\nshaded-dunes\tShaded Dunes\tChompers\t~16\nshaded-dunes\tShaded Dunes\tDaggermouth\t30\nshaded-dunes\tShaded Dunes\tDhajr Spitemaw\t8+\nshaded-dunes\tShaded Dunes\tMalrec Veyne\tGreen to level 19\nshaded-dunes\tShaded Dunes\tNimasu\t39\nshaded-dunes\tShaded Dunes\tToma the Two-Faced\t8-9\nshaded-dunes\tShaded Dunes\tYezkiel the Gatekeeper\t20+\nshallow-shoals\tShallow Shoals\ta Ba'haara storyteller\t39\nshallow-shoals\tShallow Shoals\ta Benu Dhai brother\t40\nshallow-shoals\tShallow Shoals\ta Benu Dhai elder\t40\nshallow-shoals\tShallow Shoals\ta Benu Dhai priest\t41\nshallow-shoals\tShallow Shoals\ta Benu Dhai priestess\t41\nshallow-shoals\tShallow Shoals\ta Benu Dhai sister\t40\nshallow-shoals\tShallow Shoals\ta black drake\t40-42\nshallow-shoals\tShallow Shoals\ta black wolf alpha\t23-25\nshallow-shoals\tShallow Shoals\ta black wolf pup\t1\nshallow-shoals\tShallow Shoals\ta contrabandier\t17-18?\nshallow-shoals\tShallow Shoals\ta craven cultist\t31-32\nshallow-shoals\tShallow Shoals\ta cult attendant\t46\nshallow-shoals\tShallow Shoals\ta cult initiate\t41 - 50\nshallow-shoals\tShallow Shoals\ta drowned knight\t52\nshallow-shoals\tShallow Shoals\ta Grimtide deepseeress\t~48\nshallow-shoals\tShallow Shoals\ta Grimtide fangbearer\t~48\nshallow-shoals\tShallow Shoals\ta Grimtide kelpweaver\t~48\nshallow-shoals\tShallow Shoals\ta Grimtide moondrowner\t~48\nshallow-shoals\tShallow Shoals\ta Grimtide shellcaller\t~48\nshallow-shoals\tShallow Shoals\ta herald\t55\nshallow-shoals\tShallow Shoals\ta heretical zealot\t46-48\nshallow-shoals\tShallow Shoals\ta nefarious cultist\t~31-32\nshallow-shoals\tShallow Shoals\ta pyromantic sister\t45\nshallow-shoals\tShallow Shoals\ta raging elemental\t38-40\nshallow-shoals\tShallow Shoals\ta salt elemental\t~30-36\nshallow-shoals\tShallow Shoals\ta sand giant fakir\t~54\nshallow-shoals\tShallow Shoals\ta sand giant raider\t~45\nshallow-shoals\tShallow Shoals\ta spectre frightener\t28\nshallow-shoals\tShallow Shoals\ta Syndicate channeler\t44-45\nshallow-shoals\tShallow Shoals\ta Syndicate hauler\t~39-40\nshallow-shoals\tShallow Shoals\ta Syndicate liaison\t~39-40\nshallow-shoals\tShallow Shoals\ta Syndicate negotiator\t~39-40\nshallow-shoals\tShallow Shoals\ta Syndicate trader\t~39-40\nshallow-shoals\tShallow Shoals\ta Syndicate worker\t~39-40\nshallow-shoals\tShallow Shoals\ta visiting cultist\t41 - 45\nshallow-shoals\tShallow Shoals\ta water basilisk\t35-36\nshallow-shoals\tShallow Shoals\ta water basilisk broodmother\t~37\nshallow-shoals\tShallow Shoals\ta werejackal brother\t41\nshallow-shoals\tShallow Shoals\ta werejackal cub\t40\nshallow-shoals\tShallow Shoals\ta werejackal elder\t41\nshallow-shoals\tShallow Shoals\ta werejackal sister\t41\nshallow-shoals\tShallow Shoals\ta Witchguard cultor\t~41\nshallow-shoals\tShallow Shoals\ta Witchguard Sacramir\t~39-41\nshallow-shoals\tShallow Shoals\ta Witchguard serverat\t~39-41\nshallow-shoals\tShallow Shoals\ta Witchguard signifer\t~41\nshallow-shoals\tShallow Shoals\ta Witchguard velite\t~39-41\nshallow-shoals\tShallow Shoals\ta wyrmseer\t~48-50\nshallow-shoals\tShallow Shoals\ta wyrmseer vizier\t~48-50\nshallow-shoals\tShallow Shoals\tan acolyte of Kravvin\t44ish\nshallow-shoals\tShallow Shoals\tan ashen knight\t~48-51\nshallow-shoals\tShallow Shoals\tan obedient sniffer\t~38-39\nshallow-shoals\tShallow Shoals\tBrother Luka\t42\nshallow-shoals\tShallow Shoals\tCaluzaan the Spurned\t30\nshallow-shoals\tShallow Shoals\tCaptain Bilgesneak\t35\nshallow-shoals\tShallow Shoals\tCaptain Jonas Cossa\t~45\nshallow-shoals\tShallow Shoals\tCaptain Zaedin Rahal\t40s\nshallow-shoals\tShallow Shoals\tChampion of Muurtu\t~45\nshallow-shoals\tShallow Shoals\tElder Mahir Sultaan\t~40\nshallow-shoals\tShallow Shoals\tEmissary Irina\t53\nshallow-shoals\tShallow Shoals\tFather Rau\t43-44\nshallow-shoals\tShallow Shoals\tFinnel Tidehook\t32\nshallow-shoals\tShallow Shoals\tFisherman Naaqi\t32\nshallow-shoals\tShallow Shoals\tHegumenia Mariam\t44\nshallow-shoals\tShallow Shoals\tHerald of Muurtu\t~45\nshallow-shoals\tShallow Shoals\tHigh Priest of Muurtu\t~45\nshallow-shoals\tShallow Shoals\tHigh-Mother Haathala\t45\nshallow-shoals\tShallow Shoals\tHigh-Sister Sarinius\t45\nshallow-shoals\tShallow Shoals\tKelra\t32\nshallow-shoals\tShallow Shoals\tMrvath Cinderhand\t40\nshallow-shoals\tShallow Shoals\tOld Marlin\t32\nshallow-shoals\tShallow Shoals\tRotmuzzle\t6\nshallow-shoals\tShallow Shoals\tSharkie\t~35\nshallow-shoals\tShallow Shoals\tSister Elsi\t42\nshallow-shoals\tShallow Shoals\tSkizzak Darkrain\t35\nshallow-shoals\tShallow Shoals\tTilda Brine\t32\nshallow-shoals\tShallow Shoals\tTimberfang\t25-26\nshallow-shoals\tShallow Shoals\tVeya Karn\t~40\nshallow-shoals\tShallow Shoals\tWitchguard Hellblade\t45\nshallow-shoals\tShallow Shoals\tWitchguard Primus\t~45\nshallow-shoals\tShallow Shoals\tWitchlord Kruurgal\t48\nsungreet-strand\tSungreet Strand\ta bandit\t10\nsungreet-strand\tSungreet Strand\ta Bloodynose fumer\t11\nsungreet-strand\tSungreet Strand\ta Bloodynose quarreler\t~8-11\nsungreet-strand\tSungreet Strand\ta Bloodynose scarer\t11\nsungreet-strand\tSungreet Strand\ta bodyguard\t26\nsungreet-strand\tSungreet Strand\ta caiman\t8-10\nsungreet-strand\tSungreet Strand\ta cinder carrier\t19-20\nsungreet-strand\tSungreet Strand\ta cinder drone\t21-22\nsungreet-strand\tSungreet Strand\ta cinder harvester\t14-15\nsungreet-strand\tSungreet Strand\ta cinder herald\t30\nsungreet-strand\tSungreet Strand\ta cinder scout\t19\nsungreet-strand\tSungreet Strand\ta cinder sentinel\t23 - 25\nsungreet-strand\tSungreet Strand\ta cinder worker\t16 - 18\nsungreet-strand\tSungreet Strand\ta corrupt clergyman\t26\nsungreet-strand\tSungreet Strand\ta crocodile\t11-13\nsungreet-strand\tSungreet Strand\ta crocodile hatchling\t3-4\nsungreet-strand\tSungreet Strand\ta defiled asp\t33-34\nsungreet-strand\tSungreet Strand\ta desert bat\t1\nsungreet-strand\tSungreet Strand\ta dismal cur\t25\nsungreet-strand\tSungreet Strand\ta dunes madman\t10\nsungreet-strand\tSungreet Strand\ta dunes scarab\t3\nsungreet-strand\tSungreet Strand\ta dusty tracker\t~15\nsungreet-strand\tSungreet Strand\ta Fellstone warrior\t3-7\nsungreet-strand\tSungreet Strand\ta fire beetle\t3\nsungreet-strand\tSungreet Strand\ta ghost\t10-14\nsungreet-strand\tSungreet Strand\ta giant dunes scarab\t10\nsungreet-strand\tSungreet Strand\ta giant fire beetle\t7-8\nsungreet-strand\tSungreet Strand\ta gloom widow matron\t11\nsungreet-strand\tSungreet Strand\ta goblin overseer\t20\nsungreet-strand\tSungreet Strand\ta goblin sneak\t8-10\nsungreet-strand\tSungreet Strand\ta green drakeling\t5\nsungreet-strand\tSungreet Strand\ta gruff farmhand\t25\nsungreet-strand\tSungreet Strand\ta henchman\t27\nsungreet-strand\tSungreet Strand\ta hired thug\t9\nsungreet-strand\tSungreet Strand\ta hired tracker\t31-33\nsungreet-strand\tSungreet Strand\ta jackal\t4\nsungreet-strand\tSungreet Strand\ta jackal pup\t1\nsungreet-strand\tSungreet Strand\ta large desert bat\t3\nsungreet-strand\tSungreet Strand\ta large dunes bat\t3\nsungreet-strand\tSungreet Strand\ta large rat\t1\nsungreet-strand\tSungreet Strand\ta Muggrah raider\t17-22\nsungreet-strand\tSungreet Strand\ta net weaver\t12\nsungreet-strand\tSungreet Strand\ta palm creeper\t21\nsungreet-strand\tSungreet Strand\ta palm hunter\t22\nsungreet-strand\tSungreet Strand\ta palm weaver\t22\nsungreet-strand\tSungreet Strand\ta rattlesnake\t4\nsungreet-strand\tSungreet Strand\ta river pirate\t19\nsungreet-strand\tSungreet Strand\ta river pirate captain\t25-27\nsungreet-strand\tSungreet Strand\ta rotting skeleton\t1\nsungreet-strand\tSungreet Strand\ta sanguine bat\t13\nsungreet-strand\tSungreet Strand\ta skeleton\t4-6\nsungreet-strand\tSungreet Strand\ta Skintaker bravo\t~11-14\nsungreet-strand\tSungreet Strand\ta skintaker pet\t~11-14\nsungreet-strand\tSungreet Strand\ta Skintaker ritualist\t~11-14\nsungreet-strand\tSungreet Strand\ta Skintaker sneak\t~11-14\nsungreet-strand\tSungreet Strand\ta slime covered bat\t49-51\nsungreet-strand\tSungreet Strand\ta slime covered scarab\t49-51\nsungreet-strand\tSungreet Strand\ta slime covered skeleton\t49-51\nsungreet-strand\tSungreet Strand\ta slime covered snake\t49-51\nsungreet-strand\tSungreet Strand\ta sly farmhand\t25\nsungreet-strand\tSungreet Strand\ta spiderling\t2\nsungreet-strand\tSungreet Strand\ta stumbling zombie\t8\nsungreet-strand\tSungreet Strand\ta water elementaling\t3\nsungreet-strand\tSungreet Strand\ta willowisp\t9\nsungreet-strand\tSungreet Strand\tan angered spirit\t~13-14\nsungreet-strand\tSungreet Strand\tan ashira packleader\t24+\nsungreet-strand\tSungreet Strand\tBalindor Silvertrowel\t~46\nsungreet-strand\tSungreet Strand\tBree Weatherstoll\t50\nsungreet-strand\tSungreet Strand\tChompers\t~16\nsungreet-strand\tSungreet Strand\tDizzik\t~20\nsungreet-strand\tSungreet Strand\tEmber\t28\nsungreet-strand\tSungreet Strand\tFrightweaver\t25\nsungreet-strand\tSungreet Strand\tGholly the Runaway\t46-47\nsungreet-strand\tSungreet Strand\tGrantha Scrigglehex\t~7\nsungreet-strand\tSungreet Strand\tIxelda Jackalfang\t16\nsungreet-strand\tSungreet Strand\tMercenary Captain Hulg\t~25\nsungreet-strand\tSungreet Strand\tMercenary Foldja\t25+\nsungreet-strand\tSungreet Strand\tNerguk\t24\nsungreet-strand\tSungreet Strand\tNizar al-Harith\t15\nsungreet-strand\tSungreet Strand\tOld Gholruun\t25\nsungreet-strand\tSungreet Strand\tRhakar Vexfang\t5\nsungreet-strand\tSungreet Strand\tRizik Goresnout\t~7\nsungreet-strand\tSungreet Strand\tSeeric of Maelsin Thrys\t20+\nsungreet-strand\tSungreet Strand\tTaskmaster Feeka\t~18\nsungreet-strand\tSungreet Strand\tTaskmaster Gitch\t~18\nsungreet-strand\tSungreet Strand\tTaskmaster Urka\t19\nsungreet-strand\tSungreet Strand\tVile Will\t15\nsungreet-strand\tSungreet Strand\tWarlord Muggrah\t25\nsunken-resort\tSunken Resort\tan Ethereal Corpse\t~36\nsunken-resort\tSunken Resort\tan unblinking overseer\t~35\nsunken-resort\tSunken Resort\tLady Seraphine Moonweave\t~34\nsunken-resort\tSunken Resort\tVesryn the Unmoored\t~35-36\nsunken-resort\tSunken Resort\tWaterlord Lin'Xa\t~36-38\ntel-ekir\tTel Ekir\ta Bloodynose captain\t16\ntel-ekir\tTel Ekir\ta Bloodynose frightener\t~15-18\ntel-ekir\tTel Ekir\ta Bloodynose fumer\t11\ntel-ekir\tTel Ekir\ta Bloodynose hag\t15\ntel-ekir\tTel Ekir\ta Bloodynose muralist\t18\ntel-ekir\tTel Ekir\ta Bloodynose quarreler\t~8-11\ntel-ekir\tTel Ekir\ta Bloodynose scarer\t11\ntel-ekir\tTel Ekir\ta Bloodynose schemer\t13-14\ntel-ekir\tTel Ekir\ta Bloodynose sergeant\t15\ntel-ekir\tTel Ekir\ta Bloodynose spooker\t13-14\ntel-ekir\tTel Ekir\ta Bloodynose stabber\t16-18\ntel-ekir\tTel Ekir\ta Bloodynose voodooist\t15-18\ntel-ekir\tTel Ekir\ta Bloodynose witch doctor\t15\ntel-ekir\tTel Ekir\ta bonded jackal\t30\ntel-ekir\tTel Ekir\ta Calafreyan soldier\t11 - 12\ntel-ekir\tTel Ekir\ta charred acolyte\t15\ntel-ekir\tTel Ekir\ta cultist\t14 - 17\ntel-ekir\tTel Ekir\ta cultist priestess\t5-7\ntel-ekir\tTel Ekir\ta Deepcut miner\t3-5\ntel-ekir\tTel Ekir\ta Deepcut overseer\t5-6\ntel-ekir\tTel Ekir\ta Deepgulp explorer\t5-7\ntel-ekir\tTel Ekir\ta Deepgulp hunter\t10-11\ntel-ekir\tTel Ekir\ta Deepgulp runt\t5-7\ntel-ekir\tTel Ekir\ta Deepgulp scavenger\t10-11\ntel-ekir\tTel Ekir\ta Deepgulp warrior\t10-11\ntel-ekir\tTel Ekir\ta dirty dissolver\t6-7\ntel-ekir\tTel Ekir\ta disgraced friar\t5-7\ntel-ekir\tTel Ekir\ta dunes madman\t10\ntel-ekir\tTel Ekir\ta dusty tracker\t~15\ntel-ekir\tTel Ekir\ta Fellstone ragecaller\t9-11\ntel-ekir\tTel Ekir\ta Fellstone shaman\t9-11\ntel-ekir\tTel Ekir\ta Fellstone warrior\t3-7\ntel-ekir\tTel Ekir\ta filth forager\t7\ntel-ekir\tTel Ekir\ta fossergrim watcher\t9-11\ntel-ekir\tTel Ekir\ta ghost\t10-14\ntel-ekir\tTel Ekir\ta goblin squatter\t10\ntel-ekir\tTel Ekir\ta goblin troublemaker\t9\ntel-ekir\tTel Ekir\ta grave robber\t6\ntel-ekir\tTel Ekir\ta hired tracker\t31-33\ntel-ekir\tTel Ekir\ta risen zombie\t7 - 11\ntel-ekir\tTel Ekir\ta skeletal archer\t7-10\ntel-ekir\tTel Ekir\ta skeletal cleric\t6 - 10\ntel-ekir\tTel Ekir\ta skeletal knight\t10+\ntel-ekir\tTel Ekir\ta skeletal marksman\t10\ntel-ekir\tTel Ekir\ta skeletal monk\t8-10\ntel-ekir\tTel Ekir\ta skeletal priest\t6 - 8\ntel-ekir\tTel Ekir\ta skeletal researcher\t14-15\ntel-ekir\tTel Ekir\ta skeletal warrior\t4 - 11\ntel-ekir\tTel Ekir\ta Skintaker ritualist\t~11-14\ntel-ekir\tTel Ekir\ta sludge sifter\t3-6\ntel-ekir\tTel Ekir\ta torn spirit\t9-11\ntel-ekir\tTel Ekir\ta traversed forefather\t16\ntel-ekir\tTel Ekir\ta treacherous trainee\t6-7\ntel-ekir\tTel Ekir\ta wererat fiend\t10-12\ntel-ekir\tTel Ekir\ta wererat lancer\t10-12\ntel-ekir\tTel Ekir\ta wererat stalker\t10-12\ntel-ekir\tTel Ekir\ta Wyrmsbane crusader\t~15\ntel-ekir\tTel Ekir\tan agitated cultist\t5-7\ntel-ekir\tTel Ekir\tan anguished spirit\t40+\ntel-ekir\tTel Ekir\tan ashira ain guard\t16-19\ntel-ekir\tTel Ekir\tan ashira alchemist\t20+\ntel-ekir\tTel Ekir\tan ashira fortune teller\t20\ntel-ekir\tTel Ekir\tan ashira raider\t5-7\ntel-ekir\tTel Ekir\tan ashira shaman scribe\t18-???\ntel-ekir\tTel Ekir\tan ashira supplier\t20+\ntel-ekir\tTel Ekir\tan elder shadowbone\t10-12\ntel-ekir\tTel Ekir\tan infected inmate\t7\ntel-ekir\tTel Ekir\tAnimist Wafi\t33\ntel-ekir\tTel Ekir\tAshir the Protector\t25\ntel-ekir\tTel Ekir\tAyip\t13\ntel-ekir\tTel Ekir\tCrafty Rufkas\t16\ntel-ekir\tTel Ekir\tDuneseer Hadi\t22\ntel-ekir\tTel Ekir\tFish Catcher Samak\t22\ntel-ekir\tTel Ekir\tFont Seeress Jumana\t32\ntel-ekir\tTel Ekir\tForge Master Jabbar\t20+\ntel-ekir\tTel Ekir\tGeneral Overlord Bloodynose\t21+\ntel-ekir\tTel Ekir\tGerhardt Graves\t8 - 9\ntel-ekir\tTel Ekir\tGuardian of the Life Font\t45\ntel-ekir\tTel Ekir\tHadhraman, First Among Alphas\t17+\ntel-ekir\tTel Ekir\tHerbalist Qirfa\t23+\ntel-ekir\tTel Ekir\tKaya Seefar\t22+\ntel-ekir\tTel Ekir\tNajm the Mirage\t22+\ntel-ekir\tTel Ekir\tQuartermaster Boothroy\t5\ntel-ekir\tTel Ekir\tRami Suresight\t24+\ntel-ekir\tTel Ekir\tSeeress Hamana\t26+\ntel-ekir\tTel Ekir\tShar the Silent\t30+\ntel-ekir\tTel Ekir\tTimmon Bell\t~8\ntel-ekir\tTel Ekir\tToma the Two-Faced\t8-9\ntel-ekir\tTel Ekir\tWily Rufga\t< 15\ntel-ekir\tTel Ekir\tYapala\t13\ntel-ekir\tTel Ekir\tZahid the Calm\t16\ntel-ekir\tTel Ekir\tZalia the Fierce\t34-35\nunderdocks\tUnderdocks\ta bandit\t10\nunderdocks\tUnderdocks\ta bejeweled skeleton\t16\nunderdocks\tUnderdocks\ta Benu Dhai brother\t40\nunderdocks\tUnderdocks\ta Benu Dhai elder\t40\nunderdocks\tUnderdocks\ta Benu Dhai priestess\t41\nunderdocks\tUnderdocks\ta Benu Dhai sister\t40\nunderdocks\tUnderdocks\ta black bat\t1\nunderdocks\tUnderdocks\ta Blacktide acolyte\t23-24\nunderdocks\tUnderdocks\ta Blacktide brute\t23-25\nunderdocks\tUnderdocks\ta Blacktide chef\t23-24\nunderdocks\tUnderdocks\ta Blacktide cleric\t23-24\nunderdocks\tUnderdocks\ta Blacktide guard\t23-24\nunderdocks\tUnderdocks\ta Blacktide mariner\t29\nunderdocks\tUnderdocks\ta Blacktide seer\t23-25\nunderdocks\tUnderdocks\ta Blacktide tracker\t23-24\nunderdocks\tUnderdocks\ta Blacktide warmage\t23-24\nunderdocks\tUnderdocks\ta Blacktide warmonger\t26\nunderdocks\tUnderdocks\ta Bloodchain champion\t23\nunderdocks\tUnderdocks\ta Bloodchain overseer\t25\nunderdocks\tUnderdocks\ta Bloodynose captain\t16\nunderdocks\tUnderdocks\ta Bloodynose fumer\t11\nunderdocks\tUnderdocks\ta Bloodynose hag\t15\nunderdocks\tUnderdocks\ta Bloodynose muralist\t18\nunderdocks\tUnderdocks\ta Bloodynose scarer\t11\nunderdocks\tUnderdocks\ta Bloodynose schemer\t13-14\nunderdocks\tUnderdocks\ta Bloodynose sergeant\t15\nunderdocks\tUnderdocks\ta Bloodynose spooker\t13-14\nunderdocks\tUnderdocks\ta Bloodynose stabber\t16-18\nunderdocks\tUnderdocks\ta Bloodynose voodooist\t15-18\nunderdocks\tUnderdocks\ta Bloodynose witch doctor\t15\nunderdocks\tUnderdocks\ta bodyguard\t26\nunderdocks\tUnderdocks\ta Calafreyan captain\t17\nunderdocks\tUnderdocks\ta captured dockhand\t~23\nunderdocks\tUnderdocks\ta Claw aide\t40\nunderdocks\tUnderdocks\ta Claw blackguard\t~35\nunderdocks\tUnderdocks\ta Claw enforcer\t34-36\nunderdocks\tUnderdocks\ta Claw henchman\t35\nunderdocks\tUnderdocks\ta Claw steward\t35\nunderdocks\tUnderdocks\ta Claw vilicus\t34-36\nunderdocks\tUnderdocks\ta contrabandier\t17-18?\nunderdocks\tUnderdocks\ta corrupt clergyman\t26\nunderdocks\tUnderdocks\ta crowned skeleton\t16-17\nunderdocks\tUnderdocks\ta cult attendant\t46\nunderdocks\tUnderdocks\ta cultist\t14 - 17\nunderdocks\tUnderdocks\ta deep beetle\t2-4\nunderdocks\tUnderdocks\ta Deepcut miner\t3-5\nunderdocks\tUnderdocks\ta Deepcut overseer\t5-6\nunderdocks\tUnderdocks\ta Deepgulp berserker\t10-11\nunderdocks\tUnderdocks\ta Deepgulp explorer\t5-7\nunderdocks\tUnderdocks\ta Deepgulp hunter\t10-11\nunderdocks\tUnderdocks\ta Deepgulp runt\t5-7\nunderdocks\tUnderdocks\ta Deepgulp scavenger\t10-11\nunderdocks\tUnderdocks\ta Deepgulp warrior\t10-11\nunderdocks\tUnderdocks\ta disgraced friar\t5-7\nunderdocks\tUnderdocks\ta drowned knight\t52\nunderdocks\tUnderdocks\ta Dustrend patroller\t29-31\nunderdocks\tUnderdocks\ta dusty tracker\t~15\nunderdocks\tUnderdocks\ta fallen sentinel\t19\nunderdocks\tUnderdocks\ta flame caller\t50\nunderdocks\tUnderdocks\ta fleshless fighter\t22-24\nunderdocks\tUnderdocks\ta forgotten foreigner\t16\nunderdocks\tUnderdocks\ta fossergrim watcher\t9-11\nunderdocks\tUnderdocks\ta ghastly cook\t16\nunderdocks\tUnderdocks\ta ghoulish librarian\t24\nunderdocks\tUnderdocks\ta goblin gambler\t10\nunderdocks\tUnderdocks\ta goblin overseer\t20\nunderdocks\tUnderdocks\ta goblin troublemaker\t9\nunderdocks\tUnderdocks\ta grave robber\t6\nunderdocks\tUnderdocks\ta greater shadowbone\t7-9\nunderdocks\tUnderdocks\ta Grimtide kelpweaver\t~48\nunderdocks\tUnderdocks\ta Grimtide shellcaller\t~48\nunderdocks\tUnderdocks\ta grizzled raider\t~42-44\nunderdocks\tUnderdocks\ta grizzled smuggler\t~36-37\nunderdocks\tUnderdocks\ta heretical zealot\t46-48\nunderdocks\tUnderdocks\ta highwayman prospect\t36-38\nunderdocks\tUnderdocks\ta hired tracker\t31-33\nunderdocks\tUnderdocks\ta human puppet\t22\nunderdocks\tUnderdocks\ta lawbreaker\t17\nunderdocks\tUnderdocks\ta longshoreman\t~11\nunderdocks\tUnderdocks\ta loyal protector\t18\nunderdocks\tUnderdocks\ta mad prophet\t~17\nunderdocks\tUnderdocks\ta majestic skeleton\t16\nunderdocks\tUnderdocks\ta mendicant\t15ish?\nunderdocks\tUnderdocks\ta mugger\t4\nunderdocks\tUnderdocks\ta noble skeleton\t15\nunderdocks\tUnderdocks\ta pale assistant\t42\nunderdocks\tUnderdocks\ta pale guard\t~40\nunderdocks\tUnderdocks\ta pale lieutenant\t~40\nunderdocks\tUnderdocks\ta pale seeker\t40\nunderdocks\tUnderdocks\ta pale senior\t42\nunderdocks\tUnderdocks\ta pyromantic sister\t45\nunderdocks\tUnderdocks\ta restless adept\t24+\nunderdocks\tUnderdocks\ta river pirate captain\t25-27\nunderdocks\tUnderdocks\ta road deacon\t~41-43\nunderdocks\tUnderdocks\ta sailmaker\t~11\nunderdocks\tUnderdocks\ta seasoned marauder\t~40-42\nunderdocks\tUnderdocks\ta seasoned spellslinger\t36-38\nunderdocks\tUnderdocks\ta shady farmer\t22-23\nunderdocks\tUnderdocks\ta shady poacher\t34\nunderdocks\tUnderdocks\ta sickened ashira\t15\nunderdocks\tUnderdocks\ta skeletal cleric\t6 - 10\nunderdocks\tUnderdocks\ta skeletal guard\t~12-15\nunderdocks\tUnderdocks\ta skeletal priest\t6 - 8\nunderdocks\tUnderdocks\ta Skintaker bravo\t~11-14\nunderdocks\tUnderdocks\ta Skintaker ritualist\t~11-14\nunderdocks\tUnderdocks\ta Skintaker sneak\t~11-14\nunderdocks\tUnderdocks\ta sly farmhand\t25\nunderdocks\tUnderdocks\ta smuggler lookout\t28-30\nunderdocks\tUnderdocks\ta thoughtless ogre\t22\nunderdocks\tUnderdocks\ta traversed forefather\t16\nunderdocks\tUnderdocks\ta veteran brigand\t~38-42\nunderdocks\tUnderdocks\ta visiting cultist\t41 - 45\nunderdocks\tUnderdocks\ta werejackal elder\t41\nunderdocks\tUnderdocks\ta werejackal sister\t41\nunderdocks\tUnderdocks\ta wererat fanatic\t10-12\nunderdocks\tUnderdocks\ta wererat fiend\t10-12\nunderdocks\tUnderdocks\ta wererat lancer\t10-12\nunderdocks\tUnderdocks\ta wererat plaguespreader\t10-12\nunderdocks\tUnderdocks\ta wererat stalker\t10-12\nunderdocks\tUnderdocks\ta woodcutter\t~11\nunderdocks\tUnderdocks\ta wyrmseer vizier\t~48-50\nunderdocks\tUnderdocks\tAide Aida\t37-38\nunderdocks\tUnderdocks\tan abominable ghoul\t18-20\nunderdocks\tUnderdocks\tan abyssal emissary\t~48-50\nunderdocks\tUnderdocks\tan apostle\t55\nunderdocks\tUnderdocks\tan apprentice shipwright\t11\nunderdocks\tUnderdocks\tan ashira ain guard\t16-19\nunderdocks\tUnderdocks\tan ashira alchemist\t20+\nunderdocks\tUnderdocks\tan ashira raider\t5-7\nunderdocks\tUnderdocks\tan elder shadowbone\t10-12\nunderdocks\tUnderdocks\tan enslaved elf\t23-24\nunderdocks\tUnderdocks\tan enthralled adventurer\t~40\nunderdocks\tUnderdocks\tan enthralled druid\t~40\nunderdocks\tUnderdocks\tan enthralled explorer\t~40\nunderdocks\tUnderdocks\tan enthralled mercenary\t~40\nunderdocks\tUnderdocks\tan enthralled ranger\t~40\nunderdocks\tUnderdocks\tan enthralled wizard\t~40\nunderdocks\tUnderdocks\tan orc supplier\t26-28\nunderdocks\tUnderdocks\tan undercap hunter\t5-10\nunderdocks\tUnderdocks\tan undercap scavenger\t5-8\nunderdocks\tUnderdocks\tAyip\t13\nunderdocks\tUnderdocks\tBaron Bigtent\t20\nunderdocks\tUnderdocks\tBelthakar Dunecaller\t26\nunderdocks\tUnderdocks\tBlightcaller Zirat\t~55\nunderdocks\tUnderdocks\tBoss Gurrok\t18\nunderdocks\tUnderdocks\tBrahson the Butcher\t~17\nunderdocks\tUnderdocks\tCaptain Bilgesneak\t35\nunderdocks\tUnderdocks\tChaim the Herald\t~55-56\nunderdocks\tUnderdocks\tChief Glowgut\t13\nunderdocks\tUnderdocks\tCommander Rursk\t15\nunderdocks\tUnderdocks\tCrafty Rufkas\t16\nunderdocks\tUnderdocks\tDavosin the Domineering\t25\nunderdocks\tUnderdocks\tDistiller Sybil\t~36-38\nunderdocks\tUnderdocks\tDizzik\t~20\nunderdocks\tUnderdocks\tDuneseer Hadi\t22\nunderdocks\tUnderdocks\tEamon Kassir\t25\nunderdocks\tUnderdocks\tFather Rau\t43-44\nunderdocks\tUnderdocks\tFelix Rathmere\t45\nunderdocks\tUnderdocks\tFerg the Filthy\t15?\nunderdocks\tUnderdocks\tFernic the Cur\t28\nunderdocks\tUnderdocks\tForeman Vikkit\t19-24?\nunderdocks\tUnderdocks\tGarran Grinholdt\t28\nunderdocks\tUnderdocks\tGeneral Overlord Bloodynose\t21+\nunderdocks\tUnderdocks\tGore\t25\nunderdocks\tUnderdocks\tGrantha Scrigglehex\t~7\nunderdocks\tUnderdocks\tGrubbfist\t9\nunderdocks\tUnderdocks\tHadhraman, First Among Alphas\t17+\nunderdocks\tUnderdocks\tHegumenia Mariam\t44\nunderdocks\tUnderdocks\tHerbalist Qirfa\t23+\nunderdocks\tUnderdocks\tHigh Wyrmseer Valthrun\t53\nunderdocks\tUnderdocks\tHigh-Mother Haathala\t45\nunderdocks\tUnderdocks\tKarif Jamah\t20+\nunderdocks\tUnderdocks\tKaya Seefar\t22+\nunderdocks\tUnderdocks\tKholvek the Groundtaker\t31\nunderdocks\tUnderdocks\tKing Jekom the Ancient\t22\nunderdocks\tUnderdocks\tKnuttoc Grobbins\t15\nunderdocks\tUnderdocks\tMalchiok the Priest\t24-25\nunderdocks\tUnderdocks\tMerrisam Copperhelm\t24 - 26\nunderdocks\tUnderdocks\tmindless blightspore\t13\nunderdocks\tUnderdocks\tMirella Nighthorn\t25-26\nunderdocks\tUnderdocks\tMistress Naelira\t17\nunderdocks\tUnderdocks\tMorgak Foamscar\t20\nunderdocks\tUnderdocks\tOnis the Elder\t~30\nunderdocks\tUnderdocks\tPrince Ademaar Reims\t~45\nunderdocks\tUnderdocks\tQassem Brolt\t34\nunderdocks\tUnderdocks\tRarthan Wartide\t26\nunderdocks\tUnderdocks\tResearcher Harseal\t16\nunderdocks\tUnderdocks\tRiddrick the Cursed\t14\nunderdocks\tUnderdocks\tRotfang\t25-26\nunderdocks\tUnderdocks\tShon Ibn Lail\t< 20\nunderdocks\tUnderdocks\tSimrut the Green\t40\nunderdocks\tUnderdocks\tSister Elsi\t42\nunderdocks\tUnderdocks\tSkerrick\t24\nunderdocks\tUnderdocks\tSnar the Egg Collector\t8\nunderdocks\tUnderdocks\tSoraya the Mirage\t40-41\nunderdocks\tUnderdocks\tTarakhan the Boulder\t40-41\nunderdocks\tUnderdocks\tTaskmaster Gitch\t~18\nunderdocks\tUnderdocks\tTaskmaster Urka\t19\nunderdocks\tUnderdocks\tThe Sporefather\t13-15\nunderdocks\tUnderdocks\tThoren Blackwood\t25\nunderdocks\tUnderdocks\tThorne Grinholdt\t28\nunderdocks\tUnderdocks\tTilda Brine\t32\nunderdocks\tUnderdocks\tWarlord Muggrah\t25\nunderdocks\tUnderdocks\tWily Rufga\t< 15\nunderdocks\tUnderdocks\tYezkiel the Gatekeeper\t20+\nvale-of-zintar\tVale of Zintar\ta bandit\t10\nvale-of-zintar\tVale of Zintar\ta Blacktide bowman\t23-24\nvale-of-zintar\tVale of Zintar\ta Blacktide brute\t23-25\nvale-of-zintar\tVale of Zintar\ta Blacktide cleric\t23-24\nvale-of-zintar\tVale of Zintar\ta Blacktide guard\t23-24\nvale-of-zintar\tVale of Zintar\ta Blacktide mariner\t29\nvale-of-zintar\tVale of Zintar\ta Blacktide raider\t23-25\nvale-of-zintar\tVale of Zintar\ta Blacktide seer\t23-25\nvale-of-zintar\tVale of Zintar\ta Blacktide tracker\t23-24\nvale-of-zintar\tVale of Zintar\ta Bloodchain overseer\t25\nvale-of-zintar\tVale of Zintar\ta Bloodynose captain\t16\nvale-of-zintar\tVale of Zintar\ta Bloodynose sergeant\t15\nvale-of-zintar\tVale of Zintar\ta Bloodynose stabber\t16-18\nvale-of-zintar\tVale of Zintar\ta Bloodynose voodooist\t15-18\nvale-of-zintar\tVale of Zintar\ta Bloodynose witch doctor\t15\nvale-of-zintar\tVale of Zintar\ta bodyguard\t26\nvale-of-zintar\tVale of Zintar\ta cave creeper\t24-26\nvale-of-zintar\tVale of Zintar\ta corrupt clergyman\t26\nvale-of-zintar\tVale of Zintar\ta cultist\t14 - 17\nvale-of-zintar\tVale of Zintar\ta defiled asp\t33-34\nvale-of-zintar\tVale of Zintar\ta dire wolf\t30–32 observed\nvale-of-zintar\tVale of Zintar\ta dire wolf patroller\t29\nvale-of-zintar\tVale of Zintar\ta Dustrend kennel master\t35\nvale-of-zintar\tVale of Zintar\ta Dustrend legionary\t31\nvale-of-zintar\tVale of Zintar\ta Dustrend patroller\t29-31\nvale-of-zintar\tVale of Zintar\ta Dustrend sacramir\t31\nvale-of-zintar\tVale of Zintar\ta fallen sentinel\t19\nvale-of-zintar\tVale of Zintar\ta ghastly cook\t16\nvale-of-zintar\tVale of Zintar\ta giant tomb burrower\t31-32\nvale-of-zintar\tVale of Zintar\ta giant wolf\t50-53\nvale-of-zintar\tVale of Zintar\ta gold devourer\t35\nvale-of-zintar\tVale of Zintar\ta gruff farmhand\t25\nvale-of-zintar\tVale of Zintar\ta henchman\t27\nvale-of-zintar\tVale of Zintar\ta hired tracker\t31-33\nvale-of-zintar\tVale of Zintar\ta lawbreaker\t17\nvale-of-zintar\tVale of Zintar\ta loyal protector\t18\nvale-of-zintar\tVale of Zintar\ta Muggrah raider\t17-22\nvale-of-zintar\tVale of Zintar\ta poacher pathfinder\t28-30\nvale-of-zintar\tVale of Zintar\ta restless ghoul\t23-25\nvale-of-zintar\tVale of Zintar\ta river pirate\t19\nvale-of-zintar\tVale of Zintar\ta river pirate captain\t25-27\nvale-of-zintar\tVale of Zintar\ta sand giant bandit\t~49-53\nvale-of-zintar\tVale of Zintar\ta sand giant brigand\t~57-59+\nvale-of-zintar\tVale of Zintar\ta sand giant fakir\t~54\nvale-of-zintar\tVale of Zintar\ta sand giant fisher\t~42\nvale-of-zintar\tVale of Zintar\ta sand giant geomancer\t~54-57\nvale-of-zintar\tVale of Zintar\ta sand giant raider\t~45\nvale-of-zintar\tVale of Zintar\ta sand giant suncaller\t~54-57\nvale-of-zintar\tVale of Zintar\ta shady farmer\t22-23\nvale-of-zintar\tVale of Zintar\ta silver devourer\t34\nvale-of-zintar\tVale of Zintar\ta skeletal cleric\t6 - 10\nvale-of-zintar\tVale of Zintar\ta skeletal giant\t38 - 42\nvale-of-zintar\tVale of Zintar\ta skeletal guard\t~12-15\nvale-of-zintar\tVale of Zintar\ta sly farmhand\t25\nvale-of-zintar\tVale of Zintar\ta smouldering servant\t~55\nvale-of-zintar\tVale of Zintar\ta smuggler lookout\t28-30\nvale-of-zintar\tVale of Zintar\ta tomb burrower\t30-31\nvale-of-zintar\tVale of Zintar\ta traversed forefather\t16\nvale-of-zintar\tVale of Zintar\ta young basilisk\t20\nvale-of-zintar\tVale of Zintar\ta Zintari asp\t22-25\nvale-of-zintar\tVale of Zintar\tan ancient tomb burrower\t33-34\nvale-of-zintar\tVale of Zintar\tan ashira ain guard\t16-19\nvale-of-zintar\tVale of Zintar\tan ashira fortune teller\t20\nvale-of-zintar\tVale of Zintar\tan elder cave creeper\t24-26\nvale-of-zintar\tVale of Zintar\tan elder tomb burrower\t33-34\nvale-of-zintar\tVale of Zintar\tan enslaved elf\t23-24\nvale-of-zintar\tVale of Zintar\tBaron Bigtent\t20\nvale-of-zintar\tVale of Zintar\tCormac Renshaw\t~23\nvale-of-zintar\tVale of Zintar\tEamon Kassir\t25\nvale-of-zintar\tVale of Zintar\tFernic the Cur\t28\nvale-of-zintar\tVale of Zintar\tGarran Grinholdt\t28\nvale-of-zintar\tVale of Zintar\tGeneral Overlord Bloodynose\t21+\nvale-of-zintar\tVale of Zintar\tGrand Vizier Al'Kithar\t55\nvale-of-zintar\tVale of Zintar\tHadir the Shipbreaker\t47\nvale-of-zintar\tVale of Zintar\tHemalmula the Hunter\t40\nvale-of-zintar\tVale of Zintar\tKhal'baar the Growler\t60\nvale-of-zintar\tVale of Zintar\tKing Jekom the Ancient\t22\nvale-of-zintar\tVale of Zintar\tOnis the Elder\t~30\nvale-of-zintar\tVale of Zintar\tRami Al-Qawwaas\t45\nvale-of-zintar\tVale of Zintar\tServarator Vakraar\t37\nvale-of-zintar\tVale of Zintar\tSpicy Raziq\t60\nvale-of-zintar\tVale of Zintar\tSularfaan the Flamekeeper\t59+\nvale-of-zintar\tVale of Zintar\tVikar Brask\t16 or 17\nvale-of-zintar\tVale of Zintar\tZubair Goldtongue\t59+\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\ta risen zombie\t7 - 11\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\ta skeletal archer\t7-10\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\ta skeletal cavalier\t6-10\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\ta skeletal cleric\t6 - 10\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\ta skeletal deacon\t5-6\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\ta skeletal fighter\t3 - 10\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\ta skeletal knight\t10+\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\ta skeletal marksman\t10\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\ta skeletal monk\t8-10\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\ta skeletal priest\t6 - 8\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\ta skeletal warrior\t4 - 11\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\ta Wyrmsbane crusader\t~15\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\tAriblast the Wicked\t10\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\tBone Construct\t63+\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\tDario Numas\t10\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\tGerhardt Graves\t8 - 9\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\tGrandmaster Gildas\t10\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\tGrandmaster Obadiah\t10\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\tHigh Marshal Fionna\t~15\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\tJakob Geffrey\t8\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\tLieutenant Gregan Snyde\t10\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\tQuartermaster Boothroy\t5\ntomb-of-the-last-wyrmsbane\tTomb of the Last Wyrmsbane\tTimmon Bell\t~8"

  let powerCampRows = null

  function powerCampList() {
    if (powerCampRows) {
      return powerCampRows
    }
    powerCampRows = []
    for (const line of powerCampText.split('\n')) {
      const [slug, zone, name, level] = line.split('\t')
      if (slug && zone && name && level) {
        powerCampRows.push({ slug, zone, name, level })
      }
    }
    return powerCampRows
  }

  const powerLootText = "a bandit\tCloth Scraps|Hide Scraps|Rawhide Scraps|Wool|Wool Scraps\na barbed siphoner\tTough Spider Silk\na beguiled builder\tBronze Scraps:75|Hide Scraps|Wool|Wool Scraps\na bejeweled skeleton\tBronze Scraps|Cloth Scraps|Rawhide Scraps|Wool|Wool Scraps\na Benu Dhai brother\tCotton Scraps:20|Leather Scraps:20|Iron Scraps\na Benu Dhai elder\tCotton Scraps|Iron Scraps|Leather Scraps\na Benu Dhai priest\tCotton Scraps|Iron Scraps|Leather Scraps\na Benu Dhai priestess\tCotton Scraps|Leather Scraps\na Benu Dhai sister\tCotton Scraps:50|Iron Scraps:10|Leather Scraps:10\na black bat\tBat Fur\na black bear\tLow-Quality Bear Pelt\na black serpent\tBight Serpent Skin\na black widow hatchling\tSpider Silk:100|Crude Spider Silk\na black wolf alpha\tMedium-Quality Wolf Pelt\na black wolf pup\tLow-Quality Wolf Pelt:33|Medium-Quality Wolf Pelt\na Blacktide acolyte\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Blacktide bowman\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Blacktide brute\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Blacktide chef\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Blacktide cleric\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Blacktide guard\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Blacktide mariner\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Blacktide raider\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Blacktide seer\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Blacktide slaver\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Blacktide tracker\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Blacktide warmage\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Blacktide warmonger\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na bloated weaver\tTough Spider Silk\na Bloodchain champion\tHide Scraps:40|Bronze Scraps:20|Wool|Wool Scraps\na Bloodchain overseer\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Bloodynose captain\tBronze Scraps:50|Wool Scraps:50|Hide Scraps|Wool\na Bloodynose frightener\tWool|Wool Scraps\na Bloodynose fumer\tCloth Scraps|Rawhide Scraps\na Bloodynose hag\tWool|Wool Scraps\na Bloodynose muralist\tWool|Wool Scraps\na Bloodynose quarreler\tCloth Scraps|Rawhide Scraps\na Bloodynose scarer\tCloth Scraps|Rawhide Scraps\na Bloodynose schemer\tBronze Scraps|Cloth Scraps|Hide Scraps|Rawhide Scraps|Wool|Wool Scraps\na Bloodynose sergeant\tCloth Scraps:29|Rawhide Scraps:14|Wool Scraps:14|Bronze Scraps|Hide Scraps|Wool\na Bloodynose spooker\tCloth Scraps|Rawhide Scraps|Wool|Wool Scraps\na Bloodynose stabber\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Bloodynose voodooist\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Bloodynose witch doctor\tBronze Scraps:33|Cloth Scraps:17|Hide Scraps:17|Rawhide Scraps:17|Wool|Wool Scraps\na bodyguard\tHide Scraps:23|Wool Scraps:21|Bronze Scraps:19|Wool\na bonded jackal\tMedium Quality Jackal Pelt\na brittle surgeon\tCloth Scraps|Linen Scraps|Padded Leather Scraps|Rawhide Scraps|Steel Scraps\na broodmistress\tTough Spider Silk\na caiman\tCrocodile Hide|Pristine Crocodile Hide\na Calafreyan captain\tHide Scraps|Wool|Wool Scraps\na Calafreyan soldier\tRawhide Scraps:38|Cloth Scraps:13\na calmed cleanser\tCloth Scraps|Gelskin|Rawhide Scraps\na canyon stalker\tLow-Quality Wolf Pelt|Medium-Quality Wolf Pelt\na captured dockhand\tBronze Scraps:30|Wool Scraps:22|Hide Scraps:13|Wool\na cave bear\tMedium-Quality Bear Pelt\na cave creeper\tRugged Spider Silk\na charred acolyte\tCloth Scraps|Rawhide Scraps\na charred grovekeeper\tLinen Scraps|Padded Leather Scraps|Steel Scraps|Zombie Skin\na charred peasant\tLinen Scraps|Padded Leather Scraps|Zombie Skin\na charred ranger\tLinen Scraps|Padded Leather Scraps|Steel Scraps|Zombie Skin\na Claw aide\tCotton Scraps|Iron Scraps|Leather Scraps\na Claw blackguard\tCotton Scraps|Iron Scraps|Leather Scraps\na Claw enforcer\tCotton Scraps|Iron Scraps|Leather Scraps\na Claw henchman\tCotton Scraps|Iron Scraps|Leather Scraps\na Claw rhetor\tCotton Scraps\na Claw shafi\tCotton Scraps|Iron Scraps|Leather Scraps\na Claw steward\tCotton Scraps|Iron Scraps|Leather Scraps\na Claw vilicus\tCotton Scraps|Leather Scraps\na cobweave spider\tCrude Spider Silk\na cobweaver avicularia\tCrude Spider Silk\na cobweaver hatchling\tCrude Spider Silk:90|Spider Silk\na cobweaver spider\tCrude Spider Silk:56\na complicit conjurer\tCloth Scraps\na contrabandier\tCotton Scraps|Wool|Wool Scraps\na corrupt clergyman\tBronze Scraps:13|Hide Scraps:13|Wool Scraps:13|Wool\na corrupted hill giant\tLinen Scraps:15\na craven cultist\tCotton Scraps:21|Iron Scraps:21|Leather Scraps:14\na crocodile\tCrocodile Hide|Pristine Crocodile Hide\na crocodile breeder\tLeather Scraps\na crocodile hatchling\tCrocodile Hide|Pristine Crocodile Hide\na crowned skeleton\tCloth Scraps|Rawhide Scraps|Wool|Wool Scraps\na crypt broodmother\tDreadweave Silk|Rugged Spider Silk\na crystallized skeleton\tCotton Scraps|Iron Scraps|Leather Scraps\na cult attendant\tCotton Scraps|Iron Scraps|Leather Scraps\na cult initiate\tLinen Scraps:29|Padded Leather Scraps:11\na cultist\tBronze Scraps|Cloth Scraps|Hide Scraps|Linen Scraps|Padded Leather Scraps|Rawhide Scraps|Steel Scraps|Wool|Wool Scraps\na cultist acolyte\tCotton Scraps|Iron Scraps|Leather Scraps\na cultist guard\tLeather Scraps:25\na cultist lookout\tCotton Scraps:24|Leather Scraps:13|Iron Scraps:11\na cultist priestess\tCloth Scraps|Rawhide Scraps\na dark widow\tRugged Spider Silk|Shadow Silk|Sturdy Spider Silk\na dawn pixie\tCloth Scraps|Rawhide Scraps\na decaying drunk\tLinen Scraps|Padded Leather Scraps|Steel Scraps|Zombie Skin\na decaying reservist\tLinen Scraps|Padded Leather Scraps|Steel Scraps|Zombie Skin\na deceptive trickster\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Deepcut miner\tCloth Scraps|Rawhide Scraps\na Deepcut overseer\tCloth Scraps|Rawhide Scraps\na Deepgulp berserker\tCloth Scraps|Rawhide Scraps\na Deepgulp explorer\tCloth Scraps|Rawhide Scraps\na Deepgulp hunter\tCloth Scraps|Rawhide Scraps\na Deepgulp runt\tCloth Scraps|Rawhide Scraps\na Deepgulp scavenger\tCloth Scraps|Rawhide Scraps\na Deepgulp warrior\tCloth Scraps|Rawhide Scraps\na defiled asp\tAsp Snake Skin|Defiled Snake Skin|Snake Skin\na degenerating Mur'Hua\tCotton Scraps|Iron Scraps|Leather Scraps\na desert bat\tBat Fur:35\na devoted cultist\tCotton Scraps:42|Leather Scraps:17|Iron Scraps\na devotee of Hapna\tCotton Scraps|Iron Scraps|Leather Scraps\na diminished ghost\tLeather Scraps:60|Cotton Scraps|Iron Scraps\na dire wolf\tHigh-Quality Wolf Pelt|Low-Quality Wolf Pelt\na dire wolf patroller\tMedium-Quality Wolf Pelt:17|High-Quality Wolf Pelt|Low-Quality Wolf Pelt\na dirty dissolver\tCloth Scraps|Gelskin|Rawhide Scraps\na diseased bat\tBat Fur\na disgraced friar\tCloth Scraps\na dismal cur\tMedium-Quality Wolf Pelt:54|Low-Quality Wolf Pelt\na drowned attendant\tLinen Scraps|Padded Leather Scraps|Steel Scraps|Zombie Skin\na drowned knight\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na drowned rite-caster\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na drowned sentry\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na drowned warden\tLinen Scraps|Padded Leather Scraps|Steel Scraps|Zombie Skin\na druidic cultist\tLeather Scraps:23|Iron Scraps\na dryad fawn\tCloth Scraps\na dunes madman\tCloth Scraps|Rawhide Scraps\na Dustrend kennel master\tLeather Scraps\na Dustrend legionary\tIron Scraps:35|Leather Scraps:30|Cotton Scraps:20\na Dustrend patroller\tCotton Scraps|Hide Scraps|Iron Scraps|Leather Scraps|Wool|Wool Scraps\na Dustrend sacramir\tIron Scraps:33|Leather Scraps:33|Cotton Scraps\na dusty dire jackal\tMedium Quality Jackal Pelt\na dusty tracker\tCloth Scraps|Rawhide Scraps\na ebon acolyte\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na fallen freeman\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na fallen sentinel\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na fallen warden\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na famished ghoul\tCotton Scraps:29|Leather Scraps:14|Iron Scraps\na Fellstone necromancer\tCloth Scraps|Rawhide Scraps\na Fellstone ragecaller\tRawhide Scraps:46|Cloth Scraps:23\na Fellstone ritualist\tCloth Scraps\na Fellstone scout\tCloth Scraps\na Fellstone shaman\tCloth Scraps|Rawhide Scraps\na Fellstone tracker\tRawhide Scraps:44|Cloth Scraps:31\na Fellstone warrior\tCloth Scraps:58|Rawhide Scraps:25\na filth forager\tCloth Scraps\na flame caller\tLinen Scraps\na fleshless fighter\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na fleshless seer\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na flourishing treant\tCotton Scraps|Leather Scraps\na forest stalker\tLow-Quality Wolf Pelt|Medium-Quality Wolf Pelt\na forgotten foreigner\tCloth Scraps|Wool|Wool Scraps\na forsaken soul\tCloth Scraps|Rawhide Scraps\na fossergrim watcher\tCloth Scraps|Rawhide Scraps\na foul broodling\tTough Spider Silk\na frenzied crypt guardian\tSpider Silk\na ghastly cook\tBronze Scraps|Ghoul Skin|Hide Scraps|Wool|Wool Scraps\na ghost\tCloth Scraps|Rawhide Scraps\na ghostly cleric\tCotton Scraps:33|Iron Scraps|Leather Scraps\na ghostly fighter\tCotton Scraps:50|Leather Scraps:13|Iron Scraps\na ghostly figure\tCotton Scraps:14|Leather Scraps:14\na ghoulish custodian\tCloth Scraps|Rawhide Scraps\na ghoulish librarian\tWool|Wool Scraps\na giant wolf\tExceptional-Quality Wolf Pelt\na gloom widow matron\tSpider Silk|Widow's Silk\na gnomish architect\tCloth Scraps|Rawhide Scraps\na gnomish engineer\tCloth Scraps|Rawhide Scraps\na gnomish surveyor\tCloth Scraps|Rawhide Scraps\na goblin drunk\tCloth Scraps|Rawhide Scraps\na goblin gambler\tCloth Scraps|Rawhide Scraps\na goblin overseer\tBronze Scraps:67|Hide Scraps|Wool|Wool Scraps\na goblin sneak\tCloth Scraps|Hide Scraps\na goblin squatter\tCloth Scraps|Rawhide Scraps\na goblin troublemaker\tCloth Scraps|Rawhide Scraps\na grave robber\tCloth Scraps|Rawhide Scraps\na greater shadowbone\tCloth Scraps|Rawhide Scraps\na green drakeling\tGreen Drakeling Hide\na Grimtide deepseeress\tLinen Scraps:22|Padded Leather Scraps:22|Steel Scraps\na Grimtide echohexer\tLinen Scraps:67|Padded Leather Scraps|Steel Scraps\na Grimtide fangbearer\tSteel Scraps:20|Padded Leather Scraps\na Grimtide kelpweaver\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na Grimtide moondrowner\tSteel Scraps:21|Linen Scraps:15|Padded Leather Scraps:3\na Grimtide reefshaper\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na Grimtide shellcaller\tLinen Scraps:62|Padded Leather Scraps|Steel Scraps\na Grimtide tidewatcher\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na grizzled raider\tCotton Scraps:38|Iron Scraps:14|Leather Scraps:14\na grizzled smuggler\tCotton Scraps:29|Leather Scraps:29|Iron Scraps\na gruff farmhand\tWool Scraps:20|Hide Scraps:15|Bronze Scraps:5|Wool\na haunted messenger\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na hemorrhaging plague rat\tLinen Scraps\na henchman\tWool Scraps:33|Hide Scraps:20|Bronze Scraps:15|Wool\na herald\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na heretical zealot\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na highwayman prospect\tCotton Scraps:40|Iron Scraps:10|Leather Scraps\na hill giant bandit\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na hired thug\tCloth Scraps|Rawhide Scraps\na hired tracker\tWool Scraps:28|Hide Scraps:13|Cloth Scraps|Iron Scraps|Leather Scraps|Rawhide Scraps|Wool\na hopeful pledge\tCloth Scraps\na houseless hacker\tCloth Scraps\na human puppet\tHide Scraps|Wool|Wool Scraps\na hungry harpooner\tCloth Scraps\na jackal\tLow-Quality Jackal Pelt|Medium Quality Jackal Pelt\na jackal pup\tLow-Quality Jackal Pelt:50|High-Quality Jackal Pelt|Medium Quality Jackal Pelt\na jailer's assistant\tCotton Scraps|Iron Scraps|Leather Scraps\na large black bat\tLarge Bat Fur\na large desert bat\tBat Fur|Large Bat Fur\na large dunes bat\tLarge Bat Fur\na lawbreaker\tHide Scraps:50|Bronze Scraps:13|Wool|Wool Scraps\na League prospect\tBronze Scraps\na lingering ghost\tCotton Scraps|Leather Scraps\na loyal protector\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na mad prophet\tWool|Wool Scraps\na majestic skeleton\tHide Scraps|Wool|Wool Scraps\na mendicant\tCloth Scraps\na Mezzatrain scion\tSpider Silk\na Mezzatrian Broodling\tSpider Silk\na mugger\tCloth Scraps\na Muggrah raider\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na Mur'Hua escapee\tCotton Scraps|Iron Scraps|Leather Scraps\na Mur'Hua harvester\tCotton Scraps|Iron Scraps|Leather Scraps\na Mur'Hua rebel\tCotton Scraps|Iron Scraps|Leather Scraps\na Mur'Hua scavenger\tCotton Scraps|Iron Scraps|Leather Scraps\na Mur'Hua shaman\tCotton Scraps|Iron Scraps|Leather Scraps\na Mur'Hua slave\tCotton Scraps|Iron Scraps|Leather Scraps\na Mur'Hua tracker\tCotton Scraps|Iron Scraps|Leather Scraps\na muttering detainee\tCloth Scraps|Rawhide Scraps\na nefarious cultist\tCotton Scraps:75|Iron Scraps|Leather Scraps\na net weaver\tSpider Silk\na noble skeleton\tCatacomb Silk|Wool|Wool Scraps\na pale assistant\tCotton Scraps\na pale guard\tCotton Scraps:32|Leather Scraps:21|Iron Scraps:14\na pale lieutenant\tLeather Scraps:33|Cotton Scraps:17|Iron Scraps\na pale seeker\tCotton Scraps:75\na pale senior\tLeather Scraps\na palm creeper\tCrude Spider Silk|Rugged Spider Silk\na palm hunter\tCrude Spider Silk|Rugged Spider Silk\na palm weaver\tRugged Spider Silk\na Plagueborn citizen\tCotton Scraps:27|Leather Scraps:25|Ghoul Skin:22\na Plagueborn constable\tCotton Scraps:30|Iron Scraps:20|Ghoul Skin:10|Leather Scraps:10\na Plagueborn faithful\tCotton Scraps|Iron Scraps|Leather Scraps\na Plagueborn knight\tCotton Scraps:33|Ghoul Skin:29|Leather Scraps:21|Iron Scraps\na Plagueborn patrolman\tGhoul Skin:28|Cotton Scraps:21|Leather Scraps:17|Iron Scraps:10\na Plagueborn scholar\tCotton Scraps:64|Ghoul Skin|Iron Scraps|Leather Scraps\na Plagueborn Skri'Var\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na Plagueborn veteran\tCotton Scraps:31|Ghoul Skin:15|Leather Scraps:15|Iron Scraps\na Plagueborn worshipper\tCotton Scraps:28|Leather Scraps:22|Iron Scraps\na pleading prospect\tCloth Scraps|Rawhide Scraps\na poacher bruiser\tCotton Scraps:30|Leather Scraps:20|Iron Scraps:14\na poacher herbalist\tCotton Scraps:29|Iron Scraps|Leather Scraps\na poacher pathfinder\tLeather Scraps:17|Cotton Scraps:13|Iron Scraps:10|Wool\na predatory spider\tRugged Spider Silk|Shadow Silk|Sturdy Spider Silk\na priestess of Kravvin\tCotton Scraps|Iron Scraps|Leather Scraps\na profane spiritist\tCotton Scraps|Iron Scraps|Leather Scraps\na prowling wolf\tHigh-Quality Wolf Pelt:50|Torn Fur\na pyromantic sister\tCotton Scraps\na rabid wolf\tLow-Quality Wolf Pelt:60|Diseased Wolf Pelt\na rampaging wererat\tBronze Scraps\na ratman ritualist\tCotton Scraps|Linen Scraps|Padded Leather Scraps|Steel Scraps\na ratman rogue\tLinen Scraps\na ratman sentry\tLeather Scraps\na rattlesnake\tRattlesnake Skin:33\na ravenous creeper\tTough Spider Silk\na reanimated elven archer\tCloth Scraps|Rawhide Scraps\na restless adept\tWool Scraps:75|Ghoul Skin:25|Wool\na restless ghoul\tHide Scraps:27|Bronze Scraps:24|Ghoul Skin:24|Wool Scraps:12|Wool\na restless skeleton\tBronze Scraps:24|Hide Scraps:19|Wool Scraps:16|Wool\na risen zombie\tCloth Scraps|Rawhide Scraps|Zombie Skin\na river pirate\tWool Scraps:24|Bronze Scraps:21|Wool\na river pirate captain\tWool|Wool Scraps\na road captain\tIron Scraps:22|Leather Scraps:11|Cotton Scraps\na road deacon\tIron Scraps:18|Steel Scraps\na roostguard giant\tCotton Scraps|Iron Scraps|Leather Scraps\na rotting skeleton\tCloth Scraps\na salt gatherer\tCotton Scraps\na sand giant bandit\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na sand giant brigand\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na sand giant fakir\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na sand giant fisher\tCotton Scraps|Iron Scraps|Leather Scraps\na sand giant geomancer\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na sand giant raider\tCotton Scraps|Iron Scraps|Leather Scraps|Linen Scraps|Padded Leather Scraps|Steel Scraps\na sand giant scout\tCotton Scraps|Iron Scraps|Leather Scraps\na sand giant suncaller\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na sanguine bat\tBat Fur\na seasoned marauder\tCotton Scraps:18|Leather Scraps:18\na seasoned spellslinger\tCotton Scraps:67|Iron Scraps|Leather Scraps\na shackled brawler\tCloth Scraps|Rawhide Scraps\na shadow wolf\tHigh-Quality Wolf Pelt|Low-Quality Wolf Pelt|Medium-Quality Wolf Pelt\na shadowed scribe\tLinen Scraps\na shady farmer\tBronze Scraps:29|Hide Scraps|Wool|Wool Scraps\na shady poacher\tCotton Scraps|Iron Scraps|Leather Scraps\na sickened ashira\tCloth Scraps|Wool|Wool Scraps\na sickly Mur'Hua\tCotton Scraps|Iron Scraps|Leather Scraps\na skeletal acolyte\tWool|Wool Scraps\na skeletal archer\tCloth Scraps:75|Rawhide Scraps:13|Linen Scraps|Padded Leather Scraps|Steel Scraps\na skeletal captive\tCotton Scraps:60|Leather Scraps\na skeletal cavalier\tRawhide Scraps:56|Cloth Scraps:38\na skeletal cleric\tBronze Scraps|Cloth Scraps|Wool|Wool Scraps\na skeletal deacon\tCloth Scraps|Rawhide Scraps\na skeletal fighter\tCloth Scraps:58\na skeletal footman\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na skeletal giant\tCotton Scraps|Iron Scraps|Leather Scraps\na skeletal guard\tBronze Scraps|Cloth Scraps|Hide Scraps|Rawhide Scraps|Wool|Wool Scraps\na skeletal knight\tRawhide Scraps:42|Cloth Scraps:39\na skeletal marksman\tRawhide Scraps:50|Cloth Scraps:42\na skeletal monk\tCloth Scraps:55|Rawhide Scraps:32\na skeletal priest\tCloth Scraps:48|Rawhide Scraps:24|Bronze Scraps|Wool|Wool Scraps\na skeletal quartermaster\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na skeletal researcher\tCloth Scraps|Rawhide Scraps\na skeletal slave\tCotton Scraps|Iron Scraps|Leather Scraps\na skeletal soldier\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na skeletal warrior\tCloth Scraps:53|Rawhide Scraps:46\na skeletal worker\tIron Scraps:25|Cotton Scraps|Leather Scraps\na skeleton\tCloth Scraps:41|Rawhide Scraps:38\na Skintaker bravo\tCloth Scraps|Rawhide Scraps\na skintaker pet\tCloth Scraps|Rawhide Scraps\na Skintaker ritualist\tCloth Scraps|Rawhide Scraps\na Skintaker sneak\tCloth Scraps|Rawhide Scraps\na Skri'Var ambusher\tCotton Scraps|Iron Scraps|Leather Scraps\na Skri'Var guard\tCotton Scraps|Iron Scraps|Leather Scraps\na Skri'Var lookout\tBronze Scraps|Hide Scraps|Wool Scraps\na Skri'Var mystic\tCotton Scraps|Iron Scraps|Leather Scraps\na Skri'Var pillager\tBronze Scraps|Hide Scraps|Wool Scraps\na Skri'Var raider\tCotton Scraps|Iron Scraps|Leather Scraps\na Skri'Var slave hunter\tCotton Scraps|Iron Scraps|Leather Scraps\na Skri'Var slicer\tBronze Scraps|Hide Scraps|Wool Scraps\na Skri'Var taskmaster\tCotton Scraps|Iron Scraps|Leather Scraps\na Skri'Var tracker\tCotton Scraps|Iron Scraps|Leather Scraps\na Skri'Var watchman\tCotton Scraps|Iron Scraps|Leather Scraps\na slime covered skeleton\tLinen Scraps:28|Padded Leather Scraps:13\na sludge sifter\tCloth Scraps|Rawhide Scraps\na sly farmhand\tWool Scraps:32|Bronze Scraps:11|Wool\na smuggler laborer\tCotton Scraps|Iron Scraps|Leather Scraps\na smuggler lookout\tBronze Scraps|Cotton Scraps|Hide Scraps|Iron Scraps|Leather Scraps|Wool|Wool Scraps\na snarling wolf\tHigh-Quality Wolf Pelt:17|Low-Quality Wolf Pelt\na snowhide bear\tHigh-Quality Bear Pelt\na soiled salvager\tCloth Scraps\na soothing gelmother\tCloth Scraps\na spiderling\tSpider Silk:100\na spirit\tIron Scraps|Linen Scraps|Padded Leather Scraps|Steel Scraps\na starving spearfisher\tCloth Scraps\na stumbling zombie\tCloth Scraps|Rawhide Scraps|Zombie Skin\na sullen outcast\tCloth Scraps\na Syndicate channeler\tCotton Scraps\na thoughtless ogre\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\na timber wolf\tMedium-Quality Wolf Pelt:67|High-Quality Wolf Pelt|Low-Quality Wolf Pelt\na tormented guardian\tCotton Scraps|Iron Scraps|Leather Scraps|Linen Scraps|Padded Leather Scraps|Steel Scraps\na torn spirit\tCloth Scraps|Rawhide Scraps\na traversed forefather\tCloth Scraps|Wool|Wool Scraps\na treacherous trainee\tCloth Scraps|Rawhide Scraps\na treant\tIron Scraps|Leather Scraps\na trusted treasurer\tCloth Scraps\na Valtheris andrapodist\tCotton Scraps|Iron Scraps\na veiled emissary\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na venerated spider\tRugged Spider Silk|Shadow Silk\na venomous spiderling\tTough Spider Silk\na veteran brigand\tCotton Scraps|Iron Scraps|Leather Scraps\na vicious bight asp\tBight Serpent Skin\na visiting cultist\tLinen Scraps:25|Padded Leather Scraps:17\na wandering skeleton\tCotton Scraps|Iron Scraps|Leather Scraps\na wandering soul\tCloth Scraps|Rawhide Scraps\na wandering spider\tSturdy Spider Silk\na werejackal brother\tCotton Scraps|Iron Scraps|Leather Scraps\na werejackal cub\tCotton Scraps:27|Iron Scraps\na werejackal elder\tLeather Scraps:40|Cotton Scraps|Iron Scraps\na werejackal sister\tCotton Scraps:40|Leather Scraps:20|Iron Scraps\na wererat fanatic\tCloth Scraps|Rawhide Scraps|Wererat Pelt\na wererat fiend\tCloth Scraps|Rawhide Scraps|Wererat Pelt\na wererat lancer\tCloth Scraps|Rawhide Scraps|Wererat Pelt\na wererat plaguespreader\tCloth Scraps|Rawhide Scraps|Wererat Pelt\na wererat stalker\tCloth Scraps|Rawhide Scraps|Wererat Pelt\na whirling warder\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na whispering adapt\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na widow matron\tSpider Silk\na Witchguard cultor\tCotton Scraps|Iron Scraps|Leather Scraps\na Witchguard Sacramir\tCotton Scraps|Iron Scraps|Leather Scraps\na Witchguard serverat\tCotton Scraps|Iron Scraps|Leather Scraps\na Witchguard signifer\tCotton Scraps|Iron Scraps|Leather Scraps\na Witchguard velite\tCotton Scraps|Iron Scraps|Leather Scraps\na wizard's remains\tBronze Scraps|Hide Scraps|Wool Scraps\na Wyrmsbane crusader\tCloth Scraps:53|Rawhide Scraps:50|Ghostly Cloth Scraps\na wyrmseer\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na wyrmseer vizier\tLinen Scraps|Padded Leather Scraps|Steel Scraps\na Zintari asp\tAsp Snake Skin|Snake Skin\nAidan Thrym\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nAide Aida\tCotton Scraps\nAlaric Bromm\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nAllistaire the Black\tLinen Scraps\nan abominable ghoul\tCloth Scraps|Rawhide Scraps\nan abyssal emissary\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nan agitated cultist\tCloth Scraps|Rawhide Scraps\nan angered spirit\tCloth Scraps\nan angry cultist\tCloth Scraps|Rawhide Scraps\nan apostle\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nan ashen knight\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nan ashen seneschal\tLinen Scraps|Padded Leather Scraps|Zombie Skin\nan ashira ain guard\tBronze Scraps|Cloth Scraps|Hide Scraps|Rawhide Scraps|Wool|Wool Scraps\nan ashira alchemist\tBronze Scraps|Wool|Wool Scraps\nan ashira fortune teller\tWool|Wool Scraps\nan ashira raider\tCloth Scraps:50|Rawhide Scraps:10\nan ashira shaman scribe\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nan ashira supplier\tBronze Scraps|Wool|Wool Scraps\nan aspiring assassin\tCloth Scraps\nan elder black bear\tMedium-Quality Bear Pelt:67\nan elder cave creeper\tRugged Spider Silk\nan elder shadowbone\tCloth Scraps|Rawhide Scraps\nan elder widow\tCrude Spider Silk|Spider Silk\nan emissary\tCloth Scraps\nan engorged feeder\tLarge Bat Fur|vampire Bat Hide\nan enslaved dwarf\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nan enslaved elf\tHide Scraps:33|Bronze Scraps|Wool|Wool Scraps\nan enslaved gnome\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nan enslaved human\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nan enthralled adventurer\tCotton Scraps|Iron Scraps|Leather Scraps\nan enthralled druid\tCotton Scraps|Iron Scraps|Leather Scraps\nan enthralled explorer\tCotton Scraps|Iron Scraps|Leather Scraps\nan enthralled giant\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nan enthralled mercenary\tCotton Scraps|Iron Scraps|Leather Scraps\nan enthralled ranger\tCotton Scraps|Iron Scraps|Leather Scraps\nan enthralled wizard\tCotton Scraps|Iron Scraps|Leather Scraps\nan enthralled zealot\tCotton Scraps|Iron Scraps|Leather Scraps\nan immolated grovekeeper\tLinen Scraps|Padded Leather Scraps|Steel Scraps|Zombie Skin\nan infamous swashbuckler\tBronze Scraps|Wool|Wool Scraps\nan infected inmate\tCloth Scraps\nan infected prelate\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nan obedient sniffer\tHigh-Quality Wolf Pelt|Low-Quality Wolf Pelt\nan orc supplier\tWool|Wool Scraps\nan unblinking overseer\tIron Scraps|Leather Scraps\nan Unheard hand\tCloth Scraps\nan Unheard observer\tCloth Scraps\nan Unheard recruiter\tCloth Scraps\nAriblast the Wicked\tCloth Scraps:33|Rawhide Scraps:33\nAshir the Protector\tBronze Scraps|Tel Ekir Warrior Pelt|Wool|Wool Scraps\nAyip\tCloth Scraps|Rawhide Scraps\nBalindor Silvertrowel\tPadded Leather Scraps|Steel Scraps\nBaron Bigtent\tWool|Wool Scraps\nBelthakar Dunecaller\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nBewildered Gorakk Four-Toes\tCloth Scraps\nBlightcaller Ghora\tLinen Scraps\nBlightcaller Vethis\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nBlightcaller Zirat\tLinen Scraps|Padded Leather Scraps\nBloatbelly\tLinen Scraps|Padded Leather Scraps|Zombie Skin\nBogwidow Resh\tCloth Scraps|Rawhide Scraps\nBoss Gurrok\tWool|Wool Scraps\nBraggla the Spawnkeeper\tPadded Leather Scraps|Steel Scraps\nBrahson the Butcher\tBronze Scraps|Ghoul Skin|Hide Scraps|Wool|Wool Scraps\nBree Weatherstoll\tPadded Leather Scraps\nBrother Luka\tIron Scraps:20|Cotton Scraps|Leather Scraps\nBrukk Goldgut\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nCaptain Belvoir\tPadded Leather Scraps\nCaptain Brey\tPadded Leather Scraps\nCaptain Haring\tLinen Scraps|Steel Scraps\nCaptain Kruush\tHide Scraps|Wool Scraps\nCedrius the Cutter\tCloth Scraps|Rawhide Scraps\nChaim the Herald\tLinen Scraps\nChampion of Muurtu\tIron Scraps|Leather Scraps\nChief Glowgut\tCloth Scraps|Rawhide Scraps\nChompers\tChomper's Hide|Pristine Crocodile Hide\nCommander Mangles\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nCommander Rursk\tHide Scraps:17|Wool|Wool Scraps\nCook Deepbite\tCloth Scraps\nCormac Renshaw\tBronze Scraps|Wool|Wool Scraps\nCrafty Rufkas\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nDame Lysandra Thrym\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nDario Numas\tCloth Scraps|Ghostly Cloth Scraps\nDavosin the Domineering\tWool|Wool Scraps\nDelugia Coldsong\tCloth Scraps|Rawhide Scraps\nDevourhymn Glomenda\tSteel Scraps\nDhajr Spitemaw\tCloth Scraps|Rawhide Scraps\nDistiller Sybil\tCotton Scraps|Iron Scraps|Leather Scraps\nDizzik\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nDougal Bromm\tLinen Scraps|Steel Scraps\nDunemother Nezra\tRugged Spider Silk|Sturdy Spider Silk\nDuneseer Hadi\tBronze Scraps|Wool|Wool Scraps\nEamon Kassir\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nEbon Scholar Myrddin\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nEdric Torvald\tLinen Scraps\nElda the Cook\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nElder Cavrisse\tLinen Scraps|Zombie Skin\nElder Luh'Kan\tCotton Scraps|Iron Scraps|Leather Scraps\nEmissary Irina\tLinen Scraps\nEsaneq\tLeather Scraps\nFather Rau\tCotton Scraps:33|Leather Scraps:33|Iron Scraps:17\nFaylan Torvald\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nFelix Rathmere\tLinen Scraps:11|Padded Leather Scraps|Steel Scraps\nFerg the Filthy\tWool|Wool Scraps\nFernic the Cur\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nFlashfreeze Fraegra\tCloth Scraps\nFlavic the Fisher\tCloth Scraps|Rawhide Scraps\nForeman Vikkit\tWool|Wool Scraps\nFrightweaver\tRugged Spider Silk\nFrimbus Darplefen\tCloth Scraps\nGarran Grinholdt\tWool|Wool Scraps\nGatekeeper Nusder\tIron Scraps\nGeneral Overlord Bloodynose\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nGerhardt Graves\tCloth Scraps|Ghostly Cloth Scraps|Rawhide Scraps\nGore\tWool|Wool Scraps\nGorgeous\tCloth Scraps|Rawhide Scraps\nGrandmaster Gildas\tCloth Scraps|Ghostly Cloth Scraps|Rawhide Scraps\nGrandmaster Obadiah\tCloth Scraps|Ghostly Cloth Scraps|Rawhide Scraps\nGrantha Scrigglehex\tCloth Scraps\nGrubbfist\tCloth Scraps\nGurowl, The Beast\tCloth Scraps:38|Rawhide Scraps:38\nHadhraman, First Among Alphas\tWool|Wool Scraps\nHadir the Shipbreaker\tLinen Scraps|Steel Scraps\nHegumenia Mariam\tCotton Scraps\nHemalmula the Hunter\tLeather Scraps\nHerald of Muurtu\tIron Scraps|Leather Scraps\nHerbalist Qirfa\tWool|Wool Scraps\nHigh Marshal Fionna\tGhostly Cloth Scraps|Wool Scraps\nHigh Priest of Muurtu\tCotton Scraps|Iron Scraps|Leather Scraps\nHigh Watchman Albury\tLinen Scraps\nHigh Wyrmseer Valthrun\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nHigh-Mother Haathala\tLinen Scraps\nHigh-Sister Sarinius\tLinen Scraps|Padded Leather Scraps\nHovarth Ezzadel\tLinen Scraps|Padded Leather Scraps\nHrask\tFrozen Bear Pelt\nIvor Thrym\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nJakob Geffrey\tCloth Scraps|Ghostly Cloth Scraps|Rawhide Scraps\nJokan'Daru\tCotton Scraps|Iron Scraps|Leather Scraps\nKallen Oison\tCotton Scraps:20|Iron Scraps:20|Ghoul Skin|Leather Scraps\nKarif Jamah\tHide Scraps|Wool|Wool Scraps\nKaya Seefar\tWool|Wool Scraps\nKhal'baar the Growler\tSilk Scraps|Thick Leather Scraps\nKhalid al-Bahri\tCotton Scraps|Iron Scraps|Leather Scraps\nKholvek the Groundtaker\tWool|Wool Scraps\nKing Jekom the Ancient\tWool|Wool Scraps\nKnuttoc Grobbins\tWool|Wool Scraps\nKowmeh Lalen\tCotton Scraps|Ghoul Skin|Iron Scraps|Leather Scraps\nKrev Thistlehook\tCotton Scraps|Iron Scraps|Leather Scraps\nLady Elana Torvald\tLinen Scraps\nLady Tristanya Thrym\tPadded Leather Scraps\nLayla Faraj\tLeather Scraps\nLeila al-Bahri\tCotton Scraps|Iron Scraps|Leather Scraps\nLibrarian Gallier\tWool|Wool Scraps\nLieutenant Gregan Snyde\tCloth Scraps|Ghostly Cloth Scraps|Rawhide Scraps\nMalchiok the Priest\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nMalik the Glass Viper\tCotton Scraps|Iron Scraps|Leather Scraps\nMalrec Veyne\tCloth Scraps|Rawhide Scraps\nManciple Daphne\tCotton Scraps\nMaster Tracker Lark\tLinen Scraps|Padded Leather Scraps\nMerrisam Copperhelm\tWool|Wool Scraps\nMezzatrian Boneweaver\tSpider Silk\nMila Dastan\tHide Scraps\nMirella Nighthorn\tWool|Wool Scraps\nMistress Naelira\tWool|Wool Scraps\nMistress Nephidna\tTough Spider Silk\nMorgak Foamscar\tWool|Wool Scraps\nMother Gummer\tCloth Scraps\nMucky Morgurah\tCloth Scraps|Rawhide Scraps\nMuleda Murktoe\tCloth Scraps\nNadia al-Hakim\tIron Scraps\nNajm the Mirage\tWool|Wool Scraps\nNerguk\tWool|Wool Scraps\nNight Terror\tNight Terror's Fur\nNimasu\tIron Scraps|Leather Scraps\nNizar al-Harith\tHide Scraps\nNoel Klares\tCloth Scraps\nNurabek Brinehand\tLeather Scraps\nObserver Samvel\tLinen Scraps:50\nOnis the Elder\tHide Scraps|Wool|Wool Scraps\nOsmund the Unspent\tLinen Scraps|Steel Scraps|Zombie Skin\nOsric the Hungry\tPadded Leather Scraps|Steel Scraps\nOswin the Wailing\tLinen Scraps|Padded Leather Scraps|Steel Scraps|Zombie Skin\nOverseer Shuk'Naru\tPadded Leather Scraps|Steel Scraps\nOverseer Vashruk\tHide Scraps\nPak'Har\tCotton Scraps|Iron Scraps|Leather Scraps\nPasha Patrice\tWool Scraps\nPolietta Two-tone\tCloth Scraps|Rawhide Scraps\nPrince Ademaar Reims\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nPrince Mali'Tik\tSkri'Var Silk\nQassem Brolt\tCotton Scraps|Iron Scraps|Leather Scraps\nQuartermaster Boothroy\tCloth Scraps|Rawhide Scraps|Zombie Skin\nQuartermaster Girault\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nRais Muzari\tLeather Scraps\nRami Al-Qawwaas\tLinen Scraps|Padded Leather Scraps\nRami Suresight\tWool|Wool Scraps\nRarthan Wartide\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nRedpaw\tMedium-Quality Bear Pelt\nResearcher Harseal\tWool|Wool Scraps\nReviver Vlarek\tCloth Scraps\nRhakar Vexfang\tCloth Scraps|Rawhide Scraps\nRiddrick the Cursed\tCloth Scraps|Rawhide Scraps\nRiki'Tipa\tCotton Scraps|Iron Scraps|Leather Scraps\nRizik Goresnout\tCloth Scraps|Rawhide Scraps\nRotfang\tWool|Wool Scraps\nSahir Muzalal\tWool|Wool Scraps\nSami Hassoun\tCotton Scraps\nSarveth the Unheard\tCloth Scraps\nScout Grimgaze\tCloth Scraps|Tanned Redstalker Hide\nScout Leader Krindor\tCloth Scraps|Rawhide Scraps\nSeamas Growt\tIron Scraps:14|Cotton Scraps|Leather Scraps\nSeeric of Maelsin Thrys\tBronze Scraps:33|Wool|Wool Scraps\nSeneschal Kazmer\tLinen Scraps|Padded Leather Scraps|Zombie Skin\nServarator Vakraar\tCotton Scraps|Leather Scraps\nSethrine the Unblinking\tCloth Scraps|Rawhide Scraps\nSharkie\tSleek Shark Skin:50\nShon Ibn Lail\tCloth Scraps|Wool|Wool Scraps\nSima Filipa\tCotton Scraps|Iron Scraps|Leather Scraps\nSister Elsi\tCotton Scraps:33|Iron Scraps|Leather Scraps\nSivah Arjun\tCotton Scraps:13\nSkerrick\tWool|Wool Scraps\nSkizzak Darkrain\tCotton Scraps\nSnar the Egg Collector\tCloth Scraps\nSoftpaws\tLow-Quality Wolf Pelt\nSoraya the Mirage\tCotton Scraps\nSoulstitch\tShadow Silk|Sturdy Spider Silk\nSpicy Raziq\tLinen Scraps|Padded Leather Scraps|Silk Scraps|Thick Leather Scraps\nStablemaster Tomaz\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nSteward Grimaldi\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nStormcaller Tabigan\tLinen Scraps|Padded Leather Scraps\nSularfaan the Flamekeeper\tLinen Scraps|Silk Scraps\nTaeresh Deathcharmer\tCloth Scraps|Rawhide Scraps\nTarakhan the Boulder\tLeather Scraps\nTarek Mansur\tCotton Scraps|Leather Scraps\nTaskmaster Feeka\tBronze Scraps|Wool|Wool Scraps\nTaskmaster Gitch\tBronze Scraps|Wool|Wool Scraps\nTaskmaster Urka\tHide Scraps:67|Wool|Wool Scraps\nThoren Blackwood\tWool|Wool Scraps\nThornbark\tIron Scraps\nThorne Grinholdt\tWool|Wool Scraps\nThuraya Aislingar\tCotton Scraps|Ghoul Skin|Iron Scraps|Leather Scraps\nTidecaller Selka\tLinen Scraps|Padded Leather Scraps\nTilda Brine\tWool|Wool Scraps\nTimberfang\tLow-Quality Wolf Pelt\nTimmon Bell\tCloth Scraps|Ghostly Cloth Scraps|Rawhide Scraps\nTok'Nor\tCotton Scraps|Iron Scraps|Leather Scraps\nToma the Two-Faced\tCloth Scraps|Rawhide Scraps|Wererat Pelt\nUnderboss Vekrizin\tCloth Scraps|Rawhide Scraps\nVashkur Roostbound\tLeather Scraps\nVesska the Bloodbound\tPadded Leather Scraps|Steel Scraps\nVikar Brask\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nVile Will\tBronze Scraps|Hide Scraps\nVorkuul Blighteye\tCloth Scraps\nWar Wizard Leonath\tLinen Scraps\nWarlord Muggrah\tBronze Scraps|Wool|Wool Scraps\nWidow Vethra\tBundle of Strong Silk|Crude Spider Silk|Rugged Spider Silk\nWily Rufga\tHide Scraps|Wool|Wool Scraps\nWitchguard Hellblade\tLinen Scraps|Padded Leather Scraps\nWitchguard Primus\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nWitchlord Kruurgal\tLinen Scraps\nYapala\tCloth Scraps|Rawhide Scraps\nYeoman Borin Smythe\tLinen Scraps|Padded Leather Scraps|Steel Scraps\nYezkiel the Gatekeeper\tBronze Scraps|Hide Scraps|Wool|Wool Scraps\nYurl Rootrender\tLinen Scraps|Padded Leather Scraps\nYvette Gardener\tLinen Scraps|Steel Scraps\nZahid the Calm\tHide Scraps|Wool|Wool Scraps\nZakariah Shriki\tCotton Scraps|Iron Scraps|Leather Scraps\nZubair Goldtongue\tLinen Scraps|Mithril Scraps|Padded Leather Scraps|Silk Scraps|Steel Scraps|Thick Leather Scraps"
  let powerLootRows = null

  function powerLootList() {
    if (powerLootRows) {
      return powerLootRows
    }
    powerLootRows = new Map()
    for (const line of powerLootText.split('\n')) {
      const tab = line.indexOf('\t')
      if (tab < 0) {
        continue
      }
      const name = line.slice(0, tab).trim().toLowerCase()
      const mats = []
      for (const piece of line.slice(tab + 1).split('|')) {
        const cut = piece.lastIndexOf(':')
        const rate = cut > 0 && /^\d+$/.test(piece.slice(cut + 1)) ? Number(piece.slice(cut + 1)) : 0
        const item = rate ? piece.slice(0, cut) : piece
        if (item) {
          mats.push({ name: item, rate })
        }
      }
      if (name && mats.length) {
        powerLootRows.set(name, mats)
      }
    }
    return powerLootRows
  }

  function powerOtherKey(key) {
    return key === 'mm-power-low-id' ? 'mm-power-low-other' : 'mm-power-help-other'
  }

  function powerOther(key) {
    const saved = GM_getValue(powerOtherKey(key), null)
    const row = saved && typeof saved === 'object' ? saved : {}
    const level = Math.round(Number(row.level))
    const klass = String(row.class || '')
    if (!Number.isFinite(level) || level < 1) {
      return null
    }
    const named = String(row.name || '').trim()
    return {
      id: 'other',
      name: named || (klass ? `Level ${clampLevel(level)} ${className(klass)}` : `Level ${clampLevel(level)}`),
      class: klass,
      level: clampLevel(level),
      wearing: {},
      marks: {},
      weights: {},
      dual: false,
    }
  }

  function powerCharacter(key) {
    const id = String(GM_getValue(key, '') || '')
    if (id === 'other') {
      return powerOther(key)
    }
    if (!id) {
      return null
    }
    return arcaneRoster().characters.find((row) => row.id === id) || null
  }

  function powerHelpCharacter() {
    const picked = powerCharacter('mm-power-help-id')
    if (picked) {
      return picked
    }
    if (String(GM_getValue('mm-power-help-id', '') || '')) {
      return null
    }
    const viewed = arcaneRoster().character
    const lowId = String(GM_getValue('mm-power-low-id', '') || '')
    if (viewed && viewed.id !== lowId) {
      return viewed
    }
    return null
  }

  function characterButton(row, on) {
    const button = document.createElement('button')
    button.type = 'button'
    const named = className(row.class) || row.class || ''
    button.textContent = named ? `${row.name} · ${named} ${row.level}` : `${row.name} · ${row.level}`
    button.classList.toggle('mm-on', on)
    return button
  }

  function paintPowerPicks(box) {
    const fields = box.querySelector('.mm-power-fields')
    if (!fields) {
      return
    }
    const { characters, character } = arcaneRoster()
    const lowId = String(GM_getValue('mm-power-low-id', '') || '')
    const helpSaved = String(GM_getValue('mm-power-help-id', '') || '')
    const helpId = helpSaved || (character && character.id !== lowId ? character.id : '')
    const lowOther = GM_getValue('mm-power-low-other', {}) || {}
    const helpOther = GM_getValue('mm-power-help-other', {}) || {}
    const lowChar = powerCharacter('mm-power-low-id')
    const helpChar = powerHelpCharacter()
    const signature = `${lowId}|${helpId}|${lowChar ? `${lowChar.level}:${lowChar.class}` : ''}|${helpChar ? `${helpChar.level}:${helpChar.class}` : ''}|${lowOther.level || ''}|${lowOther.class || ''}|${helpOther.level || ''}|${helpOther.class || ''}|${characters.map((row) => `${row.id}:${row.name}:${row.level}:${row.class}`).join(',')}`
    if (fields.dataset.sig === signature) {
      return
    }
    fields.dataset.sig = signature
    fields.replaceChildren()
    const rows = [
      ['Leveling', 'mm-power-low-id', lowId, helpId, lowChar],
      ['Helping', 'mm-power-help-id', helpId, lowId, helpChar],
    ]
    for (const [label, key, selected, blocked, picked] of rows) {
      const who = document.createElement('div')
      who.className = 'mm-power-who'
      who.textContent = label
      const picks = document.createElement('div')
      picks.className = 'mm-power-picks'
      for (const row of characters) {
        if (blocked && row.id === blocked) {
          continue
        }
        const button = characterButton(row, row.id === selected)
        button.addEventListener('click', () => {
          GM_setValue(key, row.id)
          GM_setValue(powerOtherKey(key), { name: row.name, level: row.level, class: row.class })
          const otherKey = key === 'mm-power-low-id' ? 'mm-power-help-id' : 'mm-power-low-id'
          if (String(GM_getValue(otherKey, '') || '') === row.id) {
            GM_setValue(otherKey, '')
          }
          box.dataset.sig = ''
          fields.dataset.sig = ''
          paintPowerLevel()
        })
        picks.append(button)
      }
      fields.append(who, picks)
      const saved = GM_getValue(powerOtherKey(key), {}) || {}
      const form = document.createElement('div')
      form.className = 'mm-power-other'
      const levelLabel = document.createElement('label')
      levelLabel.textContent = 'Level'
      const level = document.createElement('input')
      level.type = 'number'
      level.min = '1'
      level.max = '60'
      level.setAttribute('aria-label', `${label} level`)
      level.value = picked ? String(picked.level) : (saved.level ? String(saved.level) : '')
      const classLabel = document.createElement('label')
      classLabel.textContent = 'Class'
      const klass = document.createElement('select')
      klass.setAttribute('aria-label', `${label} class`)
      const blank = document.createElement('option')
      blank.value = ''
      blank.textContent = 'Class'
      klass.append(blank)
      for (const code of Object.keys(wikiClass)) {
        const option = document.createElement('option')
        option.value = code
        option.textContent = className(code)
        klass.append(option)
      }
      klass.value = picked ? String(picked.class || '') : String(saved.class || '')
      const saveSide = () => {
        const nextLevel = Math.round(Number(level.value))
        const nextClass = String(klass.value || '')
        const current = selected && selected !== 'other'
          ? characters.find((row) => row.id === selected)
          : null
        if (current && Number.isFinite(nextLevel) && clampLevel(nextLevel) === clampLevel(current.level) && nextClass === String(current.class || '')) {
          GM_setValue(key, current.id)
          GM_setValue(powerOtherKey(key), { name: current.name, level: current.level, class: current.class })
        } else {
          GM_setValue(key, 'other')
          GM_setValue(powerOtherKey(key), {
            name: '',
            level: Number.isFinite(nextLevel) ? nextLevel : '',
            class: nextClass,
          })
        }
        box.dataset.sig = ''
        fields.dataset.sig = ''
        paintPowerLevel()
      }
      level.addEventListener('change', saveSide)
      klass.addEventListener('change', saveSide)
      levelLabel.append(level)
      classLabel.append(klass)
      form.append(levelLabel, classLabel)
      fields.append(form)
    }
  }

  function paintLevelChars() {
    if (page.location.pathname !== '/leveling') {
      const stale = document.getElementById('mm-level-chars')
      if (stale) {
        stale.remove()
      }
      return
    }
    const controls = findLeveling()
    if (!controls || !controls.bar) {
      return
    }
    let box = document.getElementById('mm-level-chars')
    if (!box) {
      box = document.createElement('div')
      box.id = 'mm-level-chars'
      box.setAttribute('aria-label', 'Your characters')
    }
    const note = document.getElementById('mm-con-note')
    const anchor = note && note.parentElement === controls.bar.parentElement ? note : controls.bar
    if (anchor.nextElementSibling !== box) {
      anchor.insertAdjacentElement('afterend', box)
    }
    const { characters, character } = arcaneRoster()
    const active = character ? character.id : ''
    const farm = farmingLevel()
    const signature = `${active}|${farm}|${characters.map((row) => `${row.id}:${row.name}:${row.level}:${row.class}`).join(',')}`
    if (box.dataset.sig === signature) {
      return
    }
    box.dataset.sig = signature
    box.replaceChildren()
    if (!characters.length) {
      const empty = document.createElement('span')
      empty.className = 'mm-farm-note'
      empty.textContent = 'No saved characters yet.'
      box.append(empty)
    } else {
      for (const row of characters) {
        const button = characterButton(row, row.id === active)
        button.addEventListener('click', () => {
          chooseCharacter(row.id)
        })
        box.append(button)
      }
    }
    const levelPick = document.createElement('label')
    levelPick.className = 'mm-level-pick'
    levelPick.textContent = 'Level'
    const level = document.createElement('input')
    level.type = 'number'
    level.min = '1'
    level.max = '60'
    level.value = String(farm)
    level.setAttribute('aria-label', 'Leveling guide level')
    level.addEventListener('change', () => {
      const next = findLeveling()
      if (!next) {
        return
      }
      reactChange(next.level, clampLevel(level.value))
      box.dataset.sig = ''
      paintLevelChars()
      paintFarmGear()
      paintFarmMats()
    })
    levelPick.append(level)
    box.append(levelPick)
  }

  const powerMatKinds = ['Wool', 'Cloth', 'Leather', 'Hide', 'Silk', 'Pelts', 'Skins', 'Metal']

  function powerMatKind(name) {
    const text = String(name || '')
    if (/\bwool\b/i.test(text)) {
      return 'Wool'
    }
    if (/\b(?:cloth|cotton|linen)\b/i.test(text)) {
      return 'Cloth'
    }
    if (/\bleather\b/i.test(text)) {
      return 'Leather'
    }
    if (/\b(?:hide|rawhide)\b/i.test(text)) {
      return 'Hide'
    }
    if (/\bsilk\b/i.test(text)) {
      return 'Silk'
    }
    if (/\bpelt\b/i.test(text)) {
      return 'Pelts'
    }
    if (/\b(?:fur|skin|scute|gelskin)\b/i.test(text)) {
      return 'Skins'
    }
    if (/\bscraps\b/i.test(text)) {
      return 'Metal'
    }
    return ''
  }

  function powerConSquare(band, hex, title) {
    const square = document.createElement('span')
    square.title = title
    square.style.cssText = `display:inline-block;width:10px;height:10px;margin-right:4px;background:${hex};border:1px solid hsl(var(--border));vertical-align:middle`
    square.dataset.band = band
    return square
  }

  function paintPowerLevel() {
    if (page.location.pathname !== '/leveling') {
      const stale = document.getElementById('mm-power-level')
      if (stale) {
        stale.remove()
      }
      return
    }
    const heading = [...document.querySelectorAll('main h2')].find((node) => /^your route/i.test(node.textContent.trim()))
    if (!heading || !heading.parentElement) {
      return
    }
    let box = document.getElementById('mm-power-level')
    if (!box) {
      box = document.createElement('section')
      box.id = 'mm-power-level'
      box.setAttribute('aria-label', 'Where can I power level?')
      const title = document.createElement('h2')
      title.textContent = 'Where can I power level?'
      const note = document.createElement('p')
      note.className = 'mm-farm-note'
      const fields = document.createElement('div')
      fields.className = 'mm-power-fields'
      const results = document.createElement('div')
      results.className = 'mm-power-results'
      box.append(title, note, fields, results)
    }
    paintPowerPicks(box)
    const farm = document.getElementById('mm-farm-gear')
    const anchor = farm && farm.parentElement === heading.parentElement ? farm : heading
    if (box.nextElementSibling !== anchor) {
      heading.parentElement.insertBefore(box, anchor)
    }
    const lowChar = powerCharacter('mm-power-low-id')
    const helpChar = powerHelpCharacter()
    const low = lowChar ? clampLevel(lowChar.level) : 0
    const help = helpChar ? clampLevel(helpChar.level) : 0
    const lowClass = lowChar ? lowChar.class : ''
    const helpClass = helpChar ? helpChar.class : ''
    const gear = readGear()
    const matPick = String(GM_getValue('mm-power-mat', '') || '')
    const signature = `${lowChar ? `${lowChar.id}:${lowChar.name}` : ''}|${helpChar ? `${helpChar.id}:${helpChar.name}` : ''}|${low}|${lowClass}|${help}|${helpClass}|${gear.rev}|${matPick}`
    if (box.dataset.sig === signature) {
      return
    }
    box.dataset.sig = signature
    const note = box.querySelector('.mm-farm-note')
    const results = box.querySelector('.mm-power-results')
    if (!results) {
      return
    }
    results.replaceChildren()
    const staleMats = box.querySelector('.mm-power-mats')
    if (!lowChar || !helpChar) {
      if (staleMats) {
        staleMats.remove()
      }
      if (note) {
        note.textContent = 'Pick a character, or set the level, for who is leveling and who is helping.'
      }
      return
    }
    if (lowChar.id !== 'other' && helpChar.id !== 'other' && lowChar.id === helpChar.id) {
      if (staleMats) {
        staleMats.remove()
      }
      if (note) {
        note.textContent = 'Pick two different characters. You cannot power level yourself.'
      }
      return
    }
    const lowWho = lowChar.id === 'other'
      ? (lowClass ? `Level ${low} ${className(lowClass)}` : `Level ${low}`)
      : `${lowChar.name} · ${className(lowClass)} ${low}`
    const helpWho = helpChar.id === 'other'
      ? (helpClass ? `Level ${help} ${className(helpClass)}` : `Level ${help}`)
      : `${helpChar.name} · ${className(helpClass)} ${help}`
    if (note) {
      note.textContent = `Blue camps are easy for ${lowWho} to tank. Yellow and red pay more XP. Each camp is listed under the material it drops. ${helpWho} can sit and heal.`
    }
    const byId = gear.byId || {}
    const weights = weightsFor(lowChar, gear.classWeights)
    const drops = new Map()
    for (const item of Object.values(byId)) {
      if (!item || !canWear(item, lowChar)) {
        continue
      }
      if (item.l && Number(item.l) > low) {
        continue
      }
      const result = bestGain(item, lowChar, byId, weights)
      if (!result || result.worn || !(result.gain > 0)) {
        continue
      }
      for (const drop of Array.isArray(item.z) ? item.z : []) {
        const npc = drop && drop[0] ? String(drop[0]).trim().toLowerCase() : ''
        const zone = drop && drop[1] ? String(drop[1]).trim().toLowerCase() : ''
        if (!npc) {
          continue
        }
        const key = `${zone}|${npc}`
        if (!drops.has(key)) {
          drops.set(key, [])
        }
        drops.get(key).push({ name: item.n || '', gain: result.gain })
      }
    }
    const loot = powerLootList()
    const easyZones = new Map()
    const pushZones = new Map()
    for (const camp of powerCampList()) {
      const pair = levelPair(camp.level)
      if (!pair || pair.high > low + 4) {
        continue
      }
      const [lowBand, lowHex] = conBand(pair.low, pair.high, low)
      const [helpBand, helpHex] = conBand(pair.low, pair.high, help)
      const easy = lowBand === 'blue' || lowBand === 'white'
      const push = lowBand === 'yellow' || lowBand === 'red'
      if (!easy && !push) {
        continue
      }
      if (helpBand === 'red' || helpBand === 'yellow') {
        continue
      }
      const gearHere = (drops.get(`${camp.zone.toLowerCase()}|${camp.name.toLowerCase()}`) || [])
        .slice()
        .sort((left, right) => right.gain - left.gain || left.name.localeCompare(right.name))
      const mats = (loot.get(camp.name.toLowerCase()) || []).filter((mat) => powerMatKind(mat.name))
      if (!mats.length) {
        continue
      }
      const zones = easy ? easyZones : pushZones
      if (!zones.has(camp.slug)) {
        zones.set(camp.slug, { slug: camp.slug, name: camp.zone, camps: [], upgrades: 0, mats: 0, names: new Map() })
      }
      const section = zones.get(camp.slug)
      section.camps.push({
        name: camp.name,
        level: camp.level,
        mid: Math.round((pair.low + pair.high) / 2),
        lowBand,
        lowHex,
        helpBand,
        helpHex,
        gear: gearHere.slice(0, 4),
        mats,
      })
      section.upgrades += gearHere.length
      section.mats += mats.length
      for (const mat of mats) {
        section.names.set(mat.name, (section.names.get(mat.name) || 0) + 1)
      }
    }
    const availableKinds = powerMatKinds.filter((kind) => {
      for (const zones of [easyZones, pushZones]) {
        for (const section of zones.values()) {
          if (section.camps.some((camp) => camp.mats.some((mat) => powerMatKind(mat.name) === kind))) {
            return true
          }
        }
      }
      return false
    })
    let matsBox = box.querySelector('.mm-power-mats')
    if (!matsBox) {
      matsBox = document.createElement('div')
      matsBox.className = 'mm-power-mats'
      results.parentElement.insertBefore(matsBox, results)
    }
    matsBox.replaceChildren()
    const kindChoices = ['', ...availableKinds]
    for (const kind of kindChoices) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = kind || 'All materials'
      button.classList.toggle('mm-on', kind === matPick || (!kind && !availableKinds.includes(matPick)))
      button.addEventListener('click', () => {
        GM_setValue('mm-power-mat', kind)
        box.dataset.sig = ''
        paintPowerLevel()
      })
      matsBox.append(button)
    }
    const shownKind = availableKinds.includes(matPick) ? matPick : ''
    function campsForKind(section, kind) {
      return section.camps
        .filter((camp) => camp.mats.some((mat) => powerMatKind(mat.name) === kind))
        .sort((left, right) => left.mid - right.mid || left.name.localeCompare(right.name))
    }
    function paintPowerTier(title, blurb, zones) {
      const kinds = shownKind ? [shownKind] : availableKinds
      let painted = 0
      const tier = document.createElement('h3')
      tier.className = 'mm-power-tier'
      tier.textContent = title
      const intro = document.createElement('p')
      intro.className = 'mm-power-why'
      intro.textContent = blurb
      const block = document.createDocumentFragment()
      block.append(tier, intro)
      for (const kind of kinds) {
        const sections = [...zones.values()]
          .map((section) => ({ section, camps: campsForKind(section, kind) }))
          .filter((row) => row.camps.length)
          .sort((left, right) => right.camps.length - left.camps.length || left.section.name.localeCompare(right.section.name))
          .slice(0, 8)
        if (!sections.length) {
          continue
        }
        painted += sections.length
        const kindTitle = document.createElement('h3')
        kindTitle.className = 'mm-power-kind'
        kindTitle.textContent = kind
        block.append(kindTitle)
        for (const row of sections) {
          const zoneTitle = document.createElement('h3')
          const zoneLink = document.createElement('a')
          zoneLink.href = `/zones/${row.section.slug}`
          zoneLink.textContent = row.section.name
          zoneTitle.append(zoneLink)
          block.append(zoneTitle)
          for (const camp of row.camps.slice(0, 6)) {
            const line = document.createElement('div')
            line.className = 'mm-farm-npc'
            const npcLink = document.createElement('a')
            npcLink.href = `/npcs/${itemSlug(camp.name)}`
            npcLink.textContent = camp.name
            const level = document.createElement('span')
            level.className = 'mm-farm-level'
            level.textContent = camp.level
            const con = document.createElement('span')
            con.className = 'mm-power-con'
            con.textContent = `${camp.lowBand} for ${lowChar.name} · ${camp.helpBand} for ${helpChar.name}`
            line.append(
              powerConSquare(camp.lowBand, camp.lowHex, `About ${camp.lowBand} to ${lowChar.name}`),
              powerConSquare(camp.helpBand, camp.helpHex, `About ${camp.helpBand} to ${helpChar.name}`),
              npcLink,
              level,
              con,
            )
            block.append(line)
            const lootLine = document.createElement('p')
            lootLine.className = 'mm-power-loot'
            camp.mats
              .filter((mat) => powerMatKind(mat.name) === kind)
              .forEach((mat, index) => {
                if (index) {
                  lootLine.append(document.createTextNode(' · '))
                }
                const link = document.createElement('a')
                link.href = `/items/${itemSlug(mat.name)}`
                link.textContent = mat.rate ? `${mat.name} ${mat.rate}%` : mat.name
                lootLine.append(link)
              })
            block.append(lootLine)
          }
        }
      }
      if (!painted) {
        return 0
      }
      results.append(block)
      return painted
    }
    const easyCount = paintPowerTier(
      'Blue camps',
      `${lowChar.name} can tank these easily and keep the kills coming.`,
      easyZones,
    )
    const pushCount = paintPowerTier(
      'Yellow and red camps',
      `These pay more XP, and ${lowChar.name} can still tank them.`,
      pushZones,
    )
    if (!easyCount && !pushCount) {
      const empty = document.createElement('p')
      empty.className = 'mm-farm-note'
      empty.textContent = shownKind
        ? `No tankable camps dropping ${shownKind.toLowerCase()} for ${lowChar.name} yet.`
        : `No tankable camps with tradeskill drops for ${lowChar.name} yet.`
      results.append(empty)
    }
  }

  function farmMatChoices() {
    const names = new Set()
    for (const mats of powerLootList().values()) {
      for (const mat of mats) {
        if (powerMatKind(mat.name)) {
          names.add(mat.name)
        }
      }
    }
    return [...names].sort((left, right) => {
      const kind = powerMatKinds.indexOf(powerMatKind(left)) - powerMatKinds.indexOf(powerMatKind(right))
      return kind || left.localeCompare(right)
    })
  }

  function farmMatMatch(mat, pick) {
    if (!pick) {
      return false
    }
    if (pick.startsWith('kind:')) {
      return powerMatKind(mat.name) === pick.slice(5)
    }
    return mat.name === pick
  }

  function farmMatLabel(pick) {
    if (!pick) {
      return ''
    }
    if (pick.startsWith('kind:')) {
      return pick.slice(5).toLowerCase()
    }
    return pick
  }

  function farmCommon(name) {
    return /^(?:a|an) /i.test(String(name || ''))
  }

  const mobTypeFamilies = [
    { id: 'skeleton', label: 'Skeletons', one: 'skeleton', words: ['skeleton', 'skeletal'] },
    { id: 'drake', label: 'Drakes', one: 'drake', words: ['drake', 'drakeling'] },
    { id: 'wolf', label: 'Wolves', one: 'wolf', words: ['wolf'] },
    { id: 'spider', label: 'Spiders', one: 'spider', words: ['spider', 'spiderling', 'widow'] },
    { id: 'bat', label: 'Bats', one: 'bat', words: ['bat'] },
    { id: 'basilisk', label: 'Basilisks', one: 'basilisk', words: ['basilisk'] },
    { id: 'giant', label: 'Giants', one: 'giant', words: ['giant'] },
    { id: 'zombie', label: 'Zombies', one: 'zombie', words: ['zombie'] },
    { id: 'ghoul', label: 'Ghouls', one: 'ghoul', words: ['ghoul'] },
    { id: 'ghost', label: 'Ghosts', one: 'ghost', words: ['ghost'] },
    { id: 'spirit', label: 'Spirits', one: 'spirit', words: ['spirit'] },
    { id: 'rat', label: 'Rats', one: 'rat', words: ['rat', 'ratman'] },
    { id: 'wererat', label: 'Wererats', one: 'wererat', words: ['wererat'] },
    { id: 'werejackal', label: 'Werejackals', one: 'werejackal', words: ['werejackal'] },
    { id: 'bear', label: 'Bears', one: 'bear', words: ['bear'] },
    { id: 'snake', label: 'Snakes', one: 'snake', words: ['snake', 'asp', 'viper', 'serpent'] },
    { id: 'beetle', label: 'Beetles', one: 'beetle', words: ['beetle'] },
    { id: 'scarab', label: 'Scarabs', one: 'scarab', words: ['scarab'] },
    { id: 'goblin', label: 'Goblins', one: 'goblin', words: ['goblin'] },
    { id: 'cultist', label: 'Cultists', one: 'cultist', words: ['cultist'] },
    { id: 'elemental', label: 'Elementals', one: 'elemental', words: ['elemental'] },
    { id: 'crocodile', label: 'Crocodiles', one: 'crocodile', words: ['crocodile', 'caiman'] },
    { id: 'jackal', label: 'Jackals', one: 'jackal', words: ['jackal'] },
    { id: 'treant', label: 'Treants', one: 'treant', words: ['treant'] },
    { id: 'shadowbone', label: 'Shadowbones', one: 'shadowbone', words: ['shadowbone'] },
  ]

  function mobTypeMatch(name, family) {
    const text = String(name || '').toLowerCase()
    return family.words.some((word) => new RegExp(`(?:^|[^a-z])${word}(?:[^a-z]|$)`).test(text))
  }

  function mobTypeChoices() {
    return mobTypeFamilies.filter((family) => powerCampList().some((camp) => mobTypeMatch(camp.name, family)))
  }

  function paintMobTypes() {
    if (page.location.pathname !== '/leveling') {
      const stale = document.getElementById('mm-mob-types')
      if (stale) {
        stale.remove()
      }
      return
    }
    const heading = [...document.querySelectorAll('main h2')].find((node) => /^your route/i.test(node.textContent.trim()))
    if (!heading || !heading.parentElement) {
      return
    }
    let box = document.getElementById('mm-mob-types')
    if (!box) {
      box = document.createElement('section')
      box.id = 'mm-mob-types'
    }
    if (!box.querySelector('.mm-mob-picks') || !box.querySelector('.mm-mob-results')) {
      box.setAttribute('aria-label', 'Where do I fight this monster?')
      const title = document.createElement('h2')
      title.textContent = 'Where do I fight this monster?'
      const note = document.createElement('p')
      note.className = 'mm-farm-note'
      const picks = document.createElement('div')
      picks.className = 'mm-mob-picks'
      const label = document.createElement('label')
      label.textContent = 'Monster'
      const select = document.createElement('select')
      select.setAttribute('aria-label', 'Monster type')
      label.append(select)
      picks.append(label)
      const results = document.createElement('div')
      results.className = 'mm-mob-results'
      box.replaceChildren(title, note, picks, results)
      select.addEventListener('change', () => {
        GM_setValue('mm-mob-type', select.value)
        box.dataset.sig = ''
        paintMobTypes()
      })
    }
    const place = document.getElementById('mm-place-gear')
    const power = document.getElementById('mm-power-level')
    const farm = document.getElementById('mm-farm-gear')
    const anchor = place && place.parentElement === heading.parentElement
      ? place
      : power && power.parentElement === heading.parentElement
        ? power
        : farm && farm.parentElement === heading.parentElement
          ? farm
          : heading
    if (box.nextElementSibling !== anchor) {
      heading.parentElement.insertBefore(box, anchor)
    }
    const choices = mobTypeChoices()
    const saved = String(GM_getValue('mm-mob-type', '') || '')
    const pick = choices.some((family) => family.id === saved) ? saved : ''
    const select = box.querySelector('select[aria-label="Monster type"]')
    if (select && select.dataset.sig !== choices.map((family) => family.id).join(',')) {
      select.dataset.sig = choices.map((family) => family.id).join(',')
      select.replaceChildren()
      const blank = document.createElement('option')
      blank.value = ''
      blank.textContent = 'Pick a monster'
      select.append(blank)
      for (const family of choices) {
        const option = document.createElement('option')
        option.value = family.id
        option.textContent = family.label
        select.append(option)
      }
    }
    if (select && document.activeElement !== select && select.value !== pick) {
      select.value = pick
    }
    const you = storedYouLevel() || farmingLevel()
    const code = levelingClassCode()
    const character = characterForClass(code)
    const data = readGear()
    const signature = `${pick}|${you}|${code}|${character ? character.id : ''}|${data.rev}`
    if (box.dataset.sig === signature) {
      return
    }
    box.dataset.sig = signature
    const note = box.querySelector('.mm-farm-note')
    const results = box.querySelector('.mm-mob-results')
    if (!results) {
      return
    }
    results.replaceChildren()
    const family = choices.find((row) => row.id === pick)
    if (!family) {
      if (note) {
        note.textContent = 'Pick a monster. The list shows every zone they are in, the levels, and what they drop.'
      }
      return
    }
    const loot = powerLootList()
    const byId = data.byId || {}
    const weights = character ? weightsFor(character, data.classWeights) : {}
    const zones = new Map()
    let lowest = 99
    let highest = 0
    for (const camp of powerCampList()) {
      if (!mobTypeMatch(camp.name, family)) {
        continue
      }
      const pair = levelPair(camp.level)
      if (pair) {
        lowest = Math.min(lowest, pair.low)
        highest = Math.max(highest, pair.high)
      }
      if (!zones.has(camp.slug)) {
        zones.set(camp.slug, { slug: camp.slug, name: camp.zone, camps: [], low: 99, high: 0 })
      }
      const section = zones.get(camp.slug)
      section.camps.push(camp)
      if (pair) {
        section.low = Math.min(section.low, pair.low)
        section.high = Math.max(section.high, pair.high)
      }
    }
    const ordered = [...zones.values()].sort((left, right) => left.low - right.low || left.name.localeCompare(right.name))
    if (note) {
      note.textContent = lowest < 99
        ? `${family.label} are in ${ordered.length} zones, levels ${lowest}-${highest}.`
        : `${family.label} are in ${ordered.length} zones.`
    }
    const cards = document.createElement('div')
    cards.className = 'mm-place-cards'
    for (const section of ordered) {
      const card = document.createElement('article')
      card.className = 'mm-place-card'
      const title = document.createElement('h3')
      const zoneLink = document.createElement('a')
      zoneLink.href = `/zones/${section.slug}`
      zoneLink.textContent = section.name
      title.append(zoneLink)
      card.append(title)
      const meta = document.createElement('p')
      meta.className = 'mm-place-meta'
      const noun = section.camps.length === 1 ? family.one : family.label.toLowerCase()
      meta.textContent = section.low < 99
        ? `levels ${section.low}-${section.high} · ${section.camps.length} ${noun}`
        : `${section.camps.length} ${noun}`
      card.append(meta)
      const dropIndex = placeZoneDropIndex(section.name, byId)
      let bestShown = 0
      const rows = section.camps.slice().sort((left, right) => {
        const leftPair = levelPair(left.level)
        const rightPair = levelPair(right.level)
        const leftMid = leftPair ? Math.round((leftPair.low + leftPair.high) / 2) : 99
        const rightMid = rightPair ? Math.round((rightPair.low + rightPair.high) / 2) : 99
        return leftMid - rightMid || left.name.localeCompare(right.name)
      })
      for (const camp of rows) {
        for (const piece of placeNpcDrops(camp.name, dropIndex, character, byId, weights, you)) {
          if (piece.gain > bestShown) {
            bestShown = piece.gain
          }
        }
      }
      for (const camp of rows) {
        placeAppendMob(
          card,
          camp,
          placeNpcDrops(camp.name, dropIndex, character, byId, weights, you),
          loot.get(camp.name.toLowerCase()) || [],
          you,
          bestShown,
          true,
        )
      }
      cards.append(card)
    }
    results.append(cards)
  }

  function paintFarmMats() {
    if (page.location.pathname !== '/leveling') {
      const stale = document.getElementById('mm-farm-mats')
      if (stale) {
        stale.remove()
      }
      return
    }
    const heading = [...document.querySelectorAll('main h2')].find((node) => /^your route/i.test(node.textContent.trim()))
    if (!heading || !heading.parentElement) {
      return
    }
    let box = document.getElementById('mm-farm-mats')
    if (!box) {
      box = document.createElement('section')
      box.id = 'mm-farm-mats'
    }
    if (!box.querySelector('.mm-farm-picks') || !box.querySelector('.mm-farm-mat-results')) {
      box.setAttribute('aria-label', 'Where do I farm materials?')
      const title = document.createElement('h2')
      title.textContent = 'Where do I farm materials?'
      const note = document.createElement('p')
      note.className = 'mm-farm-note'
      const picks = document.createElement('div')
      picks.className = 'mm-farm-picks'
      const matLabel = document.createElement('label')
      matLabel.textContent = 'Material'
      const select = document.createElement('select')
      select.setAttribute('aria-label', 'Farm material')
      matLabel.append(select)
      const levelLabel = document.createElement('label')
      levelLabel.textContent = 'Level'
      const level = document.createElement('input')
      level.type = 'number'
      level.min = '1'
      level.max = '60'
      level.setAttribute('aria-label', 'Farm material level')
      levelLabel.append(level)
      picks.append(matLabel, levelLabel)
      const results = document.createElement('div')
      results.className = 'mm-farm-mat-results'
      box.replaceChildren(title, note, picks, results)
      select.addEventListener('change', () => {
        GM_setValue('mm-farm-mat', select.value)
        box.dataset.sig = ''
        paintFarmMats()
      })
      level.addEventListener('change', () => {
        const next = findLeveling()
        if (next) {
          reactChange(next.level, clampLevel(level.value))
        }
        box.dataset.sig = ''
        paintFarmMats()
      })
    }
    const power = document.getElementById('mm-power-level')
    const farm = document.getElementById('mm-farm-gear')
    const anchor = power && power.parentElement === heading.parentElement
      ? power
      : farm && farm.parentElement === heading.parentElement
        ? farm
        : heading
    if (box.nextElementSibling !== anchor) {
      heading.parentElement.insertBefore(box, anchor)
    }
    const choices = farmMatChoices()
    const saved = String(GM_getValue('mm-farm-mat', '') || '')
    const pick = saved.startsWith('kind:') && powerMatKinds.includes(saved.slice(5))
      ? saved
      : choices.includes(saved)
        ? saved
        : powerMatKinds.includes(saved)
          ? `kind:${saved}`
          : ''
    const farmLevel = farmingLevel()
    const signature = `${pick}|${farmLevel}|${choices.join(',')}`
    const select = box.querySelector('select[aria-label="Farm material"]')
    const levelInput = box.querySelector('input[aria-label="Farm material level"]')
    if (select && select.dataset.sig !== choices.join(',')) {
      select.dataset.sig = choices.join(',')
      select.replaceChildren()
      const blank = document.createElement('option')
      blank.value = ''
      blank.textContent = 'Pick a material'
      select.append(blank)
      for (const kind of powerMatKinds) {
        const group = document.createElement('optgroup')
        group.label = kind
        const all = document.createElement('option')
        all.value = `kind:${kind}`
        all.textContent = `All ${kind.toLowerCase()}`
        group.append(all)
        for (const name of choices.filter((item) => powerMatKind(item) === kind)) {
          const option = document.createElement('option')
          option.value = name
          option.textContent = name
          group.append(option)
        }
        select.append(group)
      }
    }
    if (select && document.activeElement !== select && select.value !== pick) {
      select.value = pick
    }
    if (levelInput && document.activeElement !== levelInput && levelInput.value !== String(farmLevel)) {
      levelInput.value = String(farmLevel)
    }
    if (box.dataset.sig === signature) {
      return
    }
    box.dataset.sig = signature
    const title = box.querySelector('h2')
    const note = box.querySelector('.mm-farm-note')
    const results = box.querySelector('.mm-farm-mat-results')
    if (title) {
      title.textContent = 'Where do I farm materials?'
    }
    if (!results) {
      return
    }
    results.replaceChildren()
    if (!pick) {
      if (note) {
        note.textContent = 'Pick a material. The list shows where it drops, the levels, and the best camps for consecutive drops.'
      }
      return
    }
    const label = farmMatLabel(pick)
    const loot = powerLootList()
    const zones = new Map()
    const byName = new Map()
    let lowest = 99
    let highest = 0
    let farmLowest = 99
    for (const camp of powerCampList()) {
      const mats = (loot.get(camp.name.toLowerCase()) || []).filter((mat) => farmMatMatch(mat, pick))
      if (!mats.length) {
        continue
      }
      const pair = levelPair(camp.level)
      const mid = pair ? Math.round((pair.low + pair.high) / 2) : 0
      if (pair) {
        lowest = Math.min(lowest, pair.low)
        highest = Math.max(highest, pair.high)
      }
      const farmable = Boolean(pair && pair.high <= farmLevel + 4)
      if (farmable && pair) {
        farmLowest = Math.min(farmLowest, pair.low)
      }
      if (!zones.has(camp.slug)) {
        zones.set(camp.slug, { slug: camp.slug, name: camp.zone, camps: [], low: 99, high: 0 })
      }
      const section = zones.get(camp.slug)
      const row = { slug: camp.slug, zone: camp.zone, name: camp.name, level: camp.level, mid, pair, mats, farmable }
      section.camps.push(row)
      if (pair) {
        section.low = Math.min(section.low, pair.low)
        section.high = Math.max(section.high, pair.high)
      }
      const key = camp.name.toLowerCase()
      if (!byName.has(key)) {
        byName.set(key, { ...row, zones: [camp.zone], zoneCount: 1 })
      } else {
        const known = byName.get(key)
        if (!known.zones.includes(camp.zone)) {
          known.zones.push(camp.zone)
          known.zoneCount += 1
        }
        const knownRate = Math.max(0, ...known.mats.map((mat) => mat.rate || 0))
        const nextRate = Math.max(0, ...mats.map((mat) => mat.rate || 0))
        if (nextRate > knownRate) {
          known.mats = mats
        }
      }
    }
    if (note) {
      if (lowest > 90) {
        note.textContent = `No camps dropping ${label} yet.`
      } else if (farmLowest < 99) {
        note.textContent = `${label} drops from level ${lowest} to ${highest}. At level ${farmLevel}, the lowest drop is level ${farmLowest}. Best consecutive drops are the common camps you can keep killing.`
      } else {
        note.textContent = `${label} drops from level ${lowest} to ${highest}. At level ${farmLevel}, nothing in that range is safe to farm yet.`
      }
    }
    if (lowest > 90) {
      return
    }
    const best = [...byName.values()]
      .filter((camp) => camp.farmable)
      .map((camp) => {
        const rate = Math.max(0, ...camp.mats.map((mat) => mat.rate || 0))
        const common = farmCommon(camp.name) ? 40 : 0
        const easy = camp.pair && camp.pair.high <= farmLevel ? 15 : 0
        const close = camp.pair ? Math.max(0, 20 - Math.abs(farmLevel - camp.mid)) : 0
        return { camp, score: common + (rate || 12) + camp.zoneCount * 3 + easy + close }
      })
      .sort((left, right) => right.score - left.score || left.camp.mid - right.camp.mid || left.camp.name.localeCompare(right.camp.name))
      .slice(0, 8)
    if (best.length) {
      const bestTitle = document.createElement('h3')
      bestTitle.textContent = `Best consecutive drops at level ${farmLevel}`
      results.append(bestTitle)
      for (const row of best) {
        const camp = row.camp
        const line = document.createElement('div')
        line.className = 'mm-farm-npc mm-farm-best'
        const npcLink = document.createElement('a')
        npcLink.href = `/npcs/${itemSlug(camp.name)}`
        npcLink.textContent = camp.name
        const level = document.createElement('span')
        level.className = 'mm-farm-level'
        level.textContent = camp.level
        line.append(npcLink, level)
        if (camp.pair) {
          const [band, hex] = conBand(camp.pair.low, camp.pair.high, farmLevel)
          const con = document.createElement('span')
          con.className = 'mm-power-con'
          con.textContent = `${band} · ${camp.zones.slice(0, 3).join(', ')}`
          line.append(powerConSquare(band, hex, `About ${band} to level ${farmLevel}`), con)
        }
        results.append(line)
        const lootLine = document.createElement('p')
        lootLine.className = 'mm-power-loot'
        camp.mats.forEach((mat, index) => {
          if (index) {
            lootLine.append(document.createTextNode(' · '))
          }
          const link = document.createElement('a')
          link.href = `/items/${itemSlug(mat.name)}`
          link.textContent = mat.rate ? `${mat.name} ${mat.rate}%` : mat.name
          lootLine.append(link)
        })
        results.append(lootLine)
      }
    }
    const whereTitle = document.createElement('h3')
    whereTitle.textContent = `Where ${label} drops`
    results.append(whereTitle)
    const ordered = [...zones.values()].sort((left, right) => left.low - right.low || left.name.localeCompare(right.name))
    for (const section of ordered) {
      const zoneTitle = document.createElement('h3')
      const zoneLink = document.createElement('a')
      zoneLink.href = `/zones/${section.slug}`
      zoneLink.textContent = section.low < 99 ? `${section.name} · ${section.low}-${section.high}` : section.name
      zoneTitle.append(zoneLink)
      results.append(zoneTitle)
      const camps = section.camps.slice().sort((left, right) => left.mid - right.mid || left.name.localeCompare(right.name))
      for (const camp of camps) {
        const line = document.createElement('div')
        line.className = 'mm-farm-npc'
        const npcLink = document.createElement('a')
        npcLink.href = `/npcs/${itemSlug(camp.name)}`
        npcLink.textContent = camp.name
        const level = document.createElement('span')
        level.className = 'mm-farm-level'
        level.textContent = camp.level
        line.append(npcLink, level)
        if (camp.pair) {
          const [band, hex] = conBand(camp.pair.low, camp.pair.high, farmLevel)
          const con = document.createElement('span')
          con.className = 'mm-power-con'
          con.textContent = band
          line.append(powerConSquare(band, hex, `About ${band} to level ${farmLevel}`), con)
        }
        results.append(line)
        const lootLine = document.createElement('p')
        lootLine.className = 'mm-power-loot'
        camp.mats.forEach((mat, index) => {
          if (index) {
            lootLine.append(document.createTextNode(' · '))
          }
          const link = document.createElement('a')
          link.href = `/items/${itemSlug(mat.name)}`
          link.textContent = mat.rate ? `${mat.name} ${mat.rate}%` : mat.name
          lootLine.append(link)
        })
        results.append(lootLine)
      }
    }
  }

  function watchLevelingPage() {
    if (page.location.pathname !== '/leveling') {
      paintLevelChars()
      paintPlaceGear()
      paintPowerLevel()
      paintFarmGear()
      paintFarmMats()
      paintMobTypes()
      return
    }
    const controls = findLeveling()
    if (controls) {
      ensureYouLevel(controls)
      paintCons()
      paintLevelChars()
      paintFarmGear()
      paintFarmMats()
      paintMobTypes()
      paintPowerLevel()
      paintPlaceGear()
    }
    if (conWatch) {
      return
    }
    conWatch = true
    let pending = 0
    const observer = new MutationObserver(() => {
      if (page.location.pathname !== '/leveling') {
        return
      }
      window.clearTimeout(pending)
      pending = window.setTimeout(watchLevelingPage, 40)
    })
    const root = document.body
    if (root) {
      observer.observe(root, { childList: true, subtree: true })
    }
  }

  function reactChange(el, value) {
    const key = Object.keys(el).find((name) => name.startsWith('__reactProps'))
    const onChange = key && el[key] && el[key].onChange
    if (typeof onChange === 'function') {
      onChange({ target: { value: String(value) } })
      return
    }
    el.value = String(value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }

  function findLeveling() {
    const level = document.querySelector('input[aria-label="Your level"]')
    if (!level) {
      return null
    }
    const bar = level.closest('div')
    if (!bar) {
      return null
    }
    const klass = bar.querySelector('select[aria-label="Class"]')
    const solo = [...bar.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Solo')
    const group = [...bar.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Group')
    if (!klass || !solo || !group) {
      return null
    }
    return {
      level,
      klass,
      solo,
      group,
      bar,
      mode: group.getAttribute('aria-pressed') === 'true' ? 'group' : 'solo',
    }
  }

  function currentPick(controls) {
    return {
      level: clampLevel(controls.level.value),
      class: controls.klass.value || '',
      mode: controls.mode,
    }
  }

  function samePick(left, right) {
    return left
      && right
      && left.level === clampLevel(right.level)
      && (left.class || '') === (right.class || '')
      && (left.mode || 'solo') === (right.mode || 'solo')
  }

  let levelingLock = false
  let appliedLeveling = ''

  function rememberPick(pick) {
    const { character } = arcaneRoster()
    if (!character) {
      return
    }
    rememberMode(character.id, pick.mode)
  }

  function chooseCharacter(id) {
    GM_setValue('arcane-view', id)
    gearCache.view = id
    const gear = document.getElementById('mm-gear')
    if (gear) {
      gear.dataset.sig = ''
    }
    const row = arcaneRoster().characters.find((item) => item.id === id)
    const controls = findLeveling()
    if (row && controls) {
      const pick = pickFor(row, controls.mode)
      appliedLeveling = `${row.id}:${pick.level}:${pick.class}:${pick.mode}`
      applyPick(pick)
    }
    paintCharBar()
    paintHunts()
    paintGrades()
    paintWearColors()
    if (lootOpen) {
      const open = document.getElementById('mm-loot')
      if (open) {
        open.dataset.sig = ''
      }
      ensureLoot()
    }
  }

  function saveCurrentPick() {
    if (levelingLock) {
      return
    }
    const controls = findLeveling()
    if (!controls) {
      return
    }
    rememberPick(currentPick(controls))
    paintCharBar()
  }

  function watchLeveling(controls) {
    if (controls.level.dataset.mmWatch === '1') {
      return
    }
    controls.level.dataset.mmWatch = '1'
    controls.klass.dataset.mmWatch = '1'
    let pending = 0
    const queueSave = () => {
      window.clearTimeout(pending)
      pending = window.setTimeout(saveCurrentPick, 350)
    }
    controls.level.addEventListener('input', queueSave)
    controls.level.addEventListener('change', queueSave)
    controls.level.addEventListener('input', paintFarmMats)
    controls.level.addEventListener('change', paintFarmMats)
    controls.klass.addEventListener('change', queueSave)
    controls.solo.addEventListener('click', queueSave)
    controls.group.addEventListener('click', queueSave)
  }

  async function applyPick(pick) {
    const controls = findLeveling()
    if (!controls || samePick(currentPick(controls), pick)) {
      return
    }
    levelingLock = true
    try {
      reactChange(controls.klass, pick.class || '')
      await new Promise((resolve) => window.setTimeout(resolve, 60))
      const next = findLeveling()
      if (!next) {
        return
      }
      const modeButton = pick.mode === 'group' ? next.group : next.solo
      if (modeButton.getAttribute('aria-pressed') !== 'true') {
        modeButton.click()
      }
      await new Promise((resolve) => window.setTimeout(resolve, 60))
      const latest = findLeveling()
      if (latest) {
        reactChange(latest.level, clampLevel(pick.level))
      }
      rememberPick({
        level: clampLevel(pick.level),
        class: pick.class || '',
        mode: pick.mode === 'group' ? 'group' : 'solo',
      })
      rememberYouLevel(pick.level)
      paintCons()
    } finally {
      window.setTimeout(() => {
        levelingLock = false
      }, 200)
    }
  }

  function paintCharBar() {
    const box = document.getElementById('mm-chars')
    if (!box) {
      return
    }
    const { characters, character } = arcaneRoster()
    const active = character ? character.id : ''
    const guildState = wikiGuild()
    const signature = `${guildState.guildId}|${guildState.ready ? 1 : 0}|${active}|${characters.map((row) => `${row.id}:${row.name}:${row.level}:${row.class}`).join(',')}|${guildState.guilds.map((guild) => guild.id).join(',')}|${guildState.sheets.map((row) => `${row.id}:${row.name}:${row.level}`).join(',')}`
    if (box.dataset.sig === signature) {
      return
    }
    box.dataset.sig = signature
    box.replaceChildren()
    paintGuildChoices(box)
    if (!characters.length) {
      const note = document.createElement('div')
      note.className = 'mm-note'
      note.textContent = guildState.ready ? 'Nobody is on this guild yet.' : 'Loading the guild…'
      box.append(note)
      return
    }
    const label = document.createElement('span')
    label.className = 'mm-who'
    label.textContent = 'Gear for'
    box.append(label)
    for (const row of characters) {
      const button = document.createElement('button')
      button.type = 'button'
      const named = classLabel[row.class] || row.class || ''
      button.textContent = named ? `${row.name} · ${named} ${row.level}` : `${row.name} · ${row.level}`
      if (row.id === active) {
        button.classList.add('mm-on')
        button.setAttribute('aria-current', 'true')
      }
      button.addEventListener('click', () => {
        chooseCharacter(row.id)
      })
      box.append(button)
    }
  }

  const classLabel = {
    ARC: 'Archer',
    BRD: 'Bard',
    BST: 'Beastmaster',
    CLR: 'Cleric',
    DRU: 'Druid',
    ELE: 'Elementalist',
    ENC: 'Enchanter',
    FTR: 'Fighter',
    INQ: 'Inquisitor',
    MNK: 'Monk',
    NEC: 'Necromancer',
    PAL: 'Paladin',
    RNG: 'Ranger',
    ROG: 'Rogue',
    SHD: 'Shadow Knight',
    SHM: 'Shaman',
    SPB: 'Spellblade',
    WIZ: 'Wizard',
  }
  let lootOpen = false
  let lootClass = ''
  let lootFollow = ''
  let lootQuery = ''
  let lootUpgrades = false
  let lootStops = []

  const statOrder = ['AC', 'STR', 'STA', 'AGI', 'DEX', 'INT', 'WIS', 'CHA', 'HP', 'Mana', 'MR', 'FR', 'CR', 'DR', 'PR', 'COR', 'ER', 'HR', 'HPRegen', 'ManaRegen', 'Haste', 'SpellHaste']
  const statLabel = { HPRegen: 'HP regen', ManaRegen: 'Mana regen', SpellHaste: 'Spell haste' }
  let gearCache = { rev: -1 }

  function gearName(name) {
    return String(name || '').normalize('NFKC').replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase()
  }

  function itemSlug(name) {
    return String(name || '')
      .normalize('NFKC')
      .replace(/[\u2018\u2019']/g, '')
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase()
  }

  function itemWears(item, code) {
    const classes = item.c
    if (classes === '*') {
      return true
    }
    return Array.isArray(classes) && classes.includes(code)
  }

  function slotText(item) {
    return (item.s || []).map((slot) => slot.charAt(0).toUpperCase() + slot.slice(1)).join(' · ')
  }

  function dropText(item) {
    const drops = Array.isArray(item.z) ? item.z : []
    const named = drops.find((row) => row && row[0] && !/^(a|an)\s/i.test(row[0]))
    const drop = named || drops[0]
    if (!drop || !drop[0]) {
      return ''
    }
    return drop[1] ? `${drop[0]} · ${drop[1]}` : String(drop[0])
  }

  function lootHost() {
    return document.getElementById('app') || document.body
  }

  function ensureLoot() {
    measureHeader()
    const button = document.querySelector('.hgn-row > button[data-mm-loot], .mm-wiki-nav > button[data-mm-loot]')
    if (button) {
      button.classList.toggle('mm-on', lootOpen)
      button.setAttribute('aria-pressed', lootOpen ? 'true' : 'false')
    }
    if (!lootOpen || !readerOn()) {
      const open = document.getElementById('mm-loot')
      if (open) {
        open.remove()
      }
      return
    }
    let panel = document.getElementById('mm-loot')
    if (!panel) {
      panel = document.createElement('div')
      panel.id = 'mm-loot'
      panel.setAttribute('role', 'dialog')
      panel.setAttribute('aria-label', 'Loot by class and level')
      const bar = document.createElement('div')
      bar.className = 'mm-loot-bar'
      const title = document.createElement('div')
      title.className = 'mm-loot-title'
      title.textContent = 'Loot'
      const classes = document.createElement('div')
      classes.className = 'mm-classes'
      for (const [code, label] of Object.entries(classLabel)) {
        const chip = document.createElement('button')
        chip.type = 'button'
        chip.dataset.code = code
        chip.textContent = label
        chip.addEventListener('click', () => {
          lootClass = code
          panel.dataset.sig = ''
          paintLoot()
        })
        classes.append(chip)
      }
      const close = document.createElement('button')
      close.type = 'button'
      close.className = 'mm-close'
      close.textContent = 'Close'
      close.addEventListener('click', () => {
        lootOpen = false
        ensureLoot()
      })
      bar.append(title, classes, close)
      const main = document.createElement('div')
      main.className = 'mm-loot-main'
      const side = document.createElement('aside')
      side.className = 'mm-loot-side'
      side.setAttribute('aria-label', 'Who the loot is scored against')
      const againstLabel = document.createElement('p')
      againstLabel.className = 'mm-side-label'
      againstLabel.textContent = 'Against'
      const cast = document.createElement('div')
      cast.className = 'mm-cast'
      const levelLabel = document.createElement('p')
      levelLabel.className = 'mm-side-label'
      levelLabel.textContent = 'Level'
      const level = document.createElement('div')
      level.className = 'mm-level'
      const read = document.createElement('div')
      read.className = 'mm-level-read'
      const num = document.createElement('div')
      num.className = 'mm-level-num'
      num.textContent = '—'
      const caption = document.createElement('div')
      caption.className = 'mm-level-caption'
      caption.textContent = 'Level'
      read.append(num, caption)
      const range = document.createElement('input')
      range.type = 'range'
      range.className = 'mm-level-range'
      range.min = '0'
      range.max = '0'
      range.value = '0'
      range.setAttribute('aria-label', 'Jump to a level')
      range.addEventListener('input', () => {
        const stop = lootStops[Number(range.value)]
        if (stop != null) {
          jumpLootLevel(stop)
        }
      })
      level.append(read, range)
      const find = document.createElement('label')
      find.className = 'mm-loot-find'
      const input = document.createElement('input')
      input.type = 'search'
      input.placeholder = 'Find a piece'
      input.setAttribute('aria-label', 'Find a piece')
      input.value = lootQuery
      input.addEventListener('input', () => {
        lootQuery = input.value
        applyLootView()
      })
      find.append(input)
      const upgrades = document.createElement('button')
      upgrades.type = 'button'
      upgrades.className = 'mm-upgrades'
      upgrades.textContent = 'Upgrades'
      upgrades.classList.toggle('mm-on', lootUpgrades)
      upgrades.setAttribute('aria-pressed', lootUpgrades ? 'true' : 'false')
      upgrades.addEventListener('click', () => {
        lootUpgrades = !lootUpgrades
        upgrades.classList.toggle('mm-on', lootUpgrades)
        upgrades.setAttribute('aria-pressed', lootUpgrades ? 'true' : 'false')
        applyLootView()
      })
      const count = document.createElement('p')
      count.className = 'mm-loot-count'
      side.append(againstLabel, cast, levelLabel, level, find, upgrades, count)
      const body = document.createElement('div')
      body.className = 'mm-loot-body'
      body.addEventListener('scroll', () => {
        markLootLevel()
      }, { passive: true })
      main.append(side, body)
      panel.append(bar, main)
      panel.addEventListener('click', (event) => {
        if (event.target.closest('a')) {
          lootOpen = false
          panel.remove()
          if (button) {
            button.classList.remove('mm-on')
          }
        }
      })
    }
    const host = lootHost()
    if (host && panel.parentElement !== host) {
      host.append(panel)
    }
    paintLoot()
  }

  function paintLoot() {
    const panel = document.getElementById('mm-loot')
    if (!panel) {
      return
    }
    const data = readGear()
    const { character } = arcaneRoster()
    if (character && character.id !== lootFollow) {
      lootClass = character.class || lootClass
      lootFollow = character.id
      panel.dataset.class = ''
    }
    if (!lootClass) {
      lootClass = 'DRU'
    }
    const grades = gradeMap()
    const count = Object.keys(data.byId || {}).length
    const who = character ? `${character.id}:${character.level}` : ''
    const sig = `${data.rev}:${lootClass}:${who}:${gradeCache.key || ''}:${count}`
    const title = panel.querySelector('.mm-loot-title')
    if (title) {
      title.textContent = 'Loot'
    }
    paintLootCast(character)
    for (const chip of panel.querySelectorAll('.mm-classes button')) {
      chip.classList.toggle('mm-on', chip.dataset.code === lootClass)
    }
    const jumped = panel.dataset.class !== lootClass
    if (panel.dataset.sig === sig) {
      return
    }
    panel.dataset.sig = sig
    panel.dataset.class = lootClass
    const body = panel.querySelector('.mm-loot-body')
    body.replaceChildren()
    if (!count) {
      const note = document.createElement('p')
      note.className = 'mm-empty'
      note.textContent = 'Open Arcane Ledger in this browser once. The gear list will show up here.'
      body.append(note)
      panel.dataset.here = ''
      paintLevelControl()
      const countLine = panel.querySelector('.mm-loot-count')
      if (countLine) {
        countLine.textContent = ''
      }
      return
    }
    const groups = new Map()
    for (const item of Object.values(data.byId)) {
      if (!itemWears(item, lootClass)) {
        continue
      }
      const key = Number.isFinite(item.l) ? item.l : 'none'
      const list = groups.get(key)
      if (list) {
        list.push(item)
      } else {
        groups.set(key, [item])
      }
    }
    const levels = [...groups.keys()].sort((a, b) => {
      if (a === 'none') {
        return 1
      }
      if (b === 'none') {
        return -1
      }
      return a - b
    })
    const yours = character && character.class === lootClass ? Number(character.level) : NaN
    const hereLevel = Number.isFinite(yours) ? yours : null
    const fragment = document.createDocumentFragment()
    for (const level of levels) {
      const list = groups.get(level)
      list.sort((a, b) => slotText(a).localeCompare(slotText(b)) || String(a.n).localeCompare(String(b.n)))
      const section = document.createElement('section')
      const heading = document.createElement('h2')
      heading.dataset.level = String(level)
      if (hereLevel != null && level === hereLevel) {
        heading.classList.add('mm-now')
      }
      const label = level === 'none' ? 'No level recorded' : `Level ${level}`
      heading.textContent = `${label} · ${list.length}`
      section.append(heading)
      for (const item of list) {
        const row = document.createElement('div')
        row.className = 'mm-loot-row'
        const name = document.createElement('div')
        const link = document.createElement('a')
        link.href = `/items/${itemSlug(item.n)}`
        link.textContent = item.n
        name.append(link)
        const grade = grades[String(item.i)]
        if (grade) {
          const tag = document.createElement('span')
          tag.className = `mm-grade ${grade.kind}`
          tag.textContent = grade.text
          tag.title = 'Arcane score versus what this character has equipped'
          name.append(tag)
        }
        const slot = document.createElement('div')
        slot.className = 'mm-slot'
        slot.textContent = slotText(item)
        const drop = document.createElement('div')
        drop.className = 'mm-drop'
        const drops = Array.isArray(item.z) ? item.z : []
        drop.textContent = dropText(item) || '—'
        if (drops.length) {
          drop.title = drops
            .filter((row) => row && row[0])
            .map((row) => (row[1] ? `${row[0]} · ${row[1]}` : row[0]))
            .join('\n')
        }
        row.append(name, slot, drop)
        section.append(row)
      }
      fragment.append(section)
    }
    body.append(fragment)
    panel.dataset.here = hereLevel == null ? '' : String(hereLevel)
    applyLootView()
    if (!jumped) {
      return
    }
    const here = lootLanding(body, hereLevel)
    if (here) {
      scrollLootTo(here)
      markLootLevel()
      return
    }
    body.scrollTop = 0
    markLootLevel()
  }

  function scrollLootTo(heading) {
    const body = heading.closest('.mm-loot-body')
    if (!body) {
      return
    }
    const delta = heading.getBoundingClientRect().top - body.getBoundingClientRect().top
    body.scrollTop += delta
  }

  function jumpLootLevel(level) {
    const body = document.querySelector('#mm-loot .mm-loot-body')
    if (!body || level == null || level === '') {
      return
    }
    const heading = [...body.querySelectorAll('section:not([hidden]) h2')].find((item) => item.dataset.level === String(level))
    if (!heading) {
      return
    }
    scrollLootTo(heading)
    markLootLevel()
  }

  function lootLanding(body, hereLevel) {
    const headings = [...body.querySelectorAll('section:not([hidden]) h2')]
    if (hereLevel != null) {
      const exact = headings.find((heading) => heading.dataset.level === String(hereLevel))
      if (exact) {
        return exact
      }
      let fallback = null
      for (const heading of headings) {
        const level = Number(heading.dataset.level)
        if (Number.isFinite(level) && level <= hereLevel) {
          fallback = heading
        }
      }
      if (fallback) {
        return fallback
      }
    }
    return headings[0] || null
  }

  function paintLootCast(character) {
    const cast = document.querySelector('#mm-loot .mm-cast')
    if (!cast) {
      return
    }
    const { characters } = arcaneRoster()
    const active = character ? character.id : ''
    const signature = `${active}|${characters.map((row) => `${row.id}:${row.name}:${row.level}:${row.class}`).join(',')}`
    if (cast.dataset.sig === signature) {
      return
    }
    cast.dataset.sig = signature
    cast.replaceChildren()
    if (!characters.length) {
      const note = document.createElement('p')
      note.className = 'mm-cast-empty'
      note.textContent = 'Open Arcane Ledger once. Characters show up here.'
      cast.append(note)
      return
    }
    for (const row of characters) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'mm-cast-row'
      if (row.id === active) {
        button.classList.add('mm-on')
      }
      const name = document.createElement('span')
      name.className = 'mm-cast-name'
      name.textContent = row.name
      const meta = document.createElement('span')
      meta.className = 'mm-cast-meta'
      const label = classLabel[row.class] || row.class || ''
      meta.textContent = label ? `${row.level} · ${label}` : String(row.level)
      button.append(name, meta)
      button.addEventListener('click', () => {
        chooseCharacter(row.id)
      })
      cast.append(button)
    }
  }

  function paintLevelControl() {
    const panel = document.getElementById('mm-loot')
    const body = panel && panel.querySelector('.mm-loot-body')
    const range = panel && panel.querySelector('.mm-level-range')
    if (!range || !body) {
      return
    }
    lootStops = [...body.querySelectorAll('section:not([hidden]) h2')].map((heading) => heading.dataset.level)
    range.disabled = lootStops.length === 0
    range.min = '0'
    range.max = String(Math.max(0, lootStops.length - 1))
  }

  function markLootLevel() {
    const panel = document.getElementById('mm-loot')
    const body = panel && panel.querySelector('.mm-loot-body')
    if (!body) {
      return
    }
    const edge = body.getBoundingClientRect().top + 16
    let current = ''
    for (const heading of body.querySelectorAll('section:not([hidden]) h2')) {
      if (heading.getBoundingClientRect().top <= edge) {
        current = heading.dataset.level
      }
    }
    if (!current) {
      const first = body.querySelector('section:not([hidden]) h2')
      current = first ? first.dataset.level : ''
    }
    const num = panel.querySelector('.mm-level-num')
    const caption = panel.querySelector('.mm-level-caption')
    if (num) {
      num.textContent = !current || current === 'none' ? '—' : current
    }
    if (caption) {
      caption.textContent = current === 'none' ? 'No level' : 'Level'
    }
    const range = panel.querySelector('.mm-level-range')
    if (range && document.activeElement !== range) {
      const index = lootStops.indexOf(current)
      if (index >= 0) {
        range.value = String(index)
      }
    }
  }

  function applyLootView() {
    const panel = document.getElementById('mm-loot')
    const body = panel && panel.querySelector('.mm-loot-body')
    if (!body) {
      return
    }
    const query = lootQuery.trim().toLowerCase()
    let shown = 0
    for (const section of body.querySelectorAll('section')) {
      let visible = 0
      for (const row of section.querySelectorAll('.mm-loot-row')) {
        const upgrade = row.querySelector('.mm-grade.mm-up, .mm-grade.mm-want')
        const text = (row.textContent || '').toLowerCase()
        const ok = (!query || text.includes(query)) && (!lootUpgrades || Boolean(upgrade))
        row.hidden = !ok
        if (ok) {
          visible += 1
        }
      }
      section.hidden = visible === 0
      shown += visible
    }
    let note = body.querySelector('.mm-loot-none')
    if (!note && body.querySelector('section')) {
      note = document.createElement('p')
      note.className = 'mm-empty mm-loot-none'
      note.hidden = true
      body.append(note)
    }
    if (note) {
      note.hidden = shown > 0
      note.textContent = lootUpgrades && !query ? 'No upgrades in this list.' : 'Nothing matches.'
    }
    const count = panel.querySelector('.mm-loot-count')
    if (count) {
      count.textContent = body.querySelector('section') ? `${shown} ${shown === 1 ? 'piece' : 'pieces'}` : ''
    }
    paintLevelControl()
    const visible = [...body.querySelectorAll('section:not([hidden]) h2')]
    if (visible.length) {
      const edge = body.getBoundingClientRect().top + 16
      const inView = visible.filter((heading) => heading.getBoundingClientRect().bottom > edge)
      const place = inView[0]
      if (!place || place.getBoundingClientRect().top > edge + body.clientHeight) {
        scrollLootTo(visible[0])
      }
    }
    markLootLevel()
  }

  function paintChat(lines) {
    const stuck = document.querySelector('.iw #mm-chat')
    if (stuck) {
      stuck.remove()
    }
    const host = document.getElementById('mm-gear')
    let chat = document.getElementById('mm-chat')
    if (!host || !lines.length) {
      if (chat) {
        chat.remove()
      }
      return
    }
    if (!chat) {
      chat = document.createElement('div')
      chat.id = 'mm-chat'
    }
    if (chat.parentElement !== host) {
      host.append(chat)
    }
    chat.replaceChildren()
    for (const line of lines) {
      if (line.kind === 'stats') {
        fillStats(chat, line.rows)
        continue
      }
      const row = document.createElement('div')
      if (line.kind === 'against') {
        row.append('Against ')
        const link = document.createElement('a')
        link.href = `/items/${itemSlug(line.name)}`
        link.textContent = `[${line.name}]`
        row.append(link)
      } else {
        row.textContent = line.text
      }
      chat.append(row)
    }
  }

  function readGear() {
    const rev = GM_getValue('arcane-rev', 0)
    if (gearCache.rev === rev && gearCache.byName) {
      return gearCache
    }
    const custom = GM_getValue('arcane-custom', {}) || {}
    const gear = GM_getValue('arcane-gear', {}) || {}
    const byId = { ...storedById(), ...gear, ...custom }
    const byName = { ...(GM_getValue('arcane-byName', {}) || {}) }
    for (const row of [...Object.values(gear), ...Object.values(custom)]) {
      const key = arcaneNpcKey(row && row.n)
      if (key) {
        byName[key] = row.i
      }
    }
    gearCache = {
      rev,
      characters: GM_getValue('arcane-characters', []),
      active: GM_getValue('arcane-active', ''),
      view: GM_getValue('arcane-view', ''),
      byId,
      byName,
      byNpc: GM_getValue('arcane-byNpc', {}),
      classWeights: GM_getValue('arcane-class-weights', {}),
    }
    return gearCache
  }

  function wornInSlot(character, item, byId) {
    const slots = new Set(item.s || [])
    const worn = []
    for (const [position, id] of Object.entries(character.wearing || {})) {
      if (!slots.has(String(position).replace(/\d+$/, ''))) {
        continue
      }
      if (id == null || id === '' || Number(id) === 0) {
        continue
      }
      const other = byId[String(id)]
      worn.push(other || { i: Number(id), n: '', t: null, missing: true })
    }
    return worn
  }

  function statDelta(next, worn) {
    const keys = new Set([...(next ? Object.keys(next) : []), ...(worn ? Object.keys(worn) : [])])
    const ordered = [...statOrder.filter((key) => keys.has(key)), ...[...keys].filter((key) => !statOrder.includes(key))]
    return ordered
      .map((key) => ({ key, delta: (Number(next?.[key]) || 0) - (Number(worn?.[key]) || 0) }))
      .filter((row) => row.delta !== 0)
  }

  function fillStats(parent, rows) {
    const line = document.createElement('div')
    line.className = 'mm-row'
    if (!rows.length) {
      const none = document.createElement('span')
      none.className = 'mm-muted'
      none.textContent = 'Same stats'
      line.append(none)
    }
    for (const row of rows) {
      const bit = document.createElement('span')
      bit.className = row.delta > 0 ? 'mm-up' : 'mm-down'
      const label = statLabel[row.key] || row.key
      bit.textContent = `${row.delta > 0 ? '+' : '−'}${Math.abs(row.delta)} ${label}`
      line.append(bit)
    }
    parent.append(line)
  }

  function ledgerFrame() {
    if (!document.body) {
      return null
    }
    let frame = document.getElementById('mm-ledger-frame')
    if (!frame) {
      frame = document.createElement('iframe')
      frame.id = 'mm-ledger-frame'
      frame.hidden = true
      frame.setAttribute('aria-hidden', 'true')
      frame.src = 'https://arcaneledger.tools/'
      document.body.append(frame)
    }
    return frame
  }

  function ensureLedger() {
    if (page.location.hostname !== 'monstersandmemories.wiki') {
      return
    }
    const data = readGear()
    const hasNpcs = data.byNpc && Object.keys(data.byNpc).length
    const hasWeights = data.classWeights && Object.keys(data.classWeights).length
    if (hasNpcs && hasWeights) {
      return
    }
    ledgerFrame()
  }

  function setArcaneMark(characterId, itemId, mark) {
    const data = readGear()
    const key = String(itemId)
    const characters = (data.characters || []).map((row) => {
      if (row.id !== characterId) {
        return row
      }
      const marks = { ...(row.marks || {}) }
      if (mark === 'want' || mark === 'have') {
        marks[key] = mark
      } else {
        delete marks[key]
      }
      return { ...row, marks }
    })
    GM_setValue('arcane-characters', characters)
    const queue = GM_getValue('arcane-mark-queue', [])
    queue.push({ id: characterId, item: Number(itemId), mark })
    GM_setValue('arcane-mark-queue', queue)
    GM_setValue('arcane-rev', Number(GM_getValue('arcane-rev', 0)) + 1)
    gearCache.rev = -1
    ledgerFrame()
    syncGear()
  }

  function syncGear() {
    const itemMatch = page.location.pathname.match(/^\/items\/([^/]+)$/)
    const existing = document.getElementById('mm-gear')
    const stuck = document.querySelector('.iw #mm-chat')
    if (stuck) {
      stuck.remove()
    }
    if (!itemMatch || itemMatch[1] === 'upgrades') {
      if (existing) {
        existing.remove()
      }
      return
    }
    const title = document.querySelector('main h1')
    const name = title && title.textContent.trim()
    if (!title || !name) {
      return
    }
    const data = readGear()
    const itemId = data.byName?.[gearName(name)]
    const item = itemId ? data.byId?.[String(itemId)] : null
    const { characters, character } = arcaneRoster()
    const localIds = new Set((Array.isArray(data.characters) ? data.characters : []).map((row) => row.id))
    const signature = JSON.stringify({
      name,
      rev: data.rev,
      view: character && character.id,
      item: Boolean(item),
      count: characters.length,
      names: characters.map((row) => row.id).join(','),
      mark: character && itemId ? (character.marks || {})[String(itemId)] || '' : '',
      staticId: staticPrefs().selected,
      guild: guildWantNames(itemId).join(','),
      box: 6,
    })
    const anchor = gearAnchor() || title
    let box = existing
    if (!box) {
      box = document.createElement('div')
      box.id = 'mm-gear'
      anchor.insertAdjacentElement('afterend', box)
    } else if (box.previousElementSibling !== anchor) {
      anchor.insertAdjacentElement('afterend', box)
    }
    if (box.dataset.sig === signature) {
      return
    }
    box.dataset.sig = signature
    box.replaceChildren()
    const head = document.createElement('div')
    head.className = 'mm-head'
    const brand = document.createElement('a')
    brand.className = 'mm-brand'
    brand.href = 'https://arcaneledger.tools/'
    brand.target = '_blank'
    brand.rel = 'noreferrer'
    brand.innerHTML = brandMarkup
    const edit = document.createElement('a')
    edit.href = 'https://arcaneledger.tools/'
    edit.target = '_blank'
    edit.rel = 'noreferrer'
    edit.textContent = 'Edit character'
    head.append(brand, edit)
    box.append(head)
    paintGuildChoices(box)
    if (!data.byName || !Object.keys(data.byName).length) {
      paintChat([])
      const note = document.createElement('div')
      note.className = 'mm-muted'
      note.textContent = 'Open Arcane Ledger in this browser once. After that, item pages compare against the gear you have saved there.'
      box.append(note)
      return
    }
    if (!item) {
      paintChat([])
      const note = document.createElement('div')
      note.className = 'mm-muted'
      note.textContent = 'Arcane Ledger has no stats for this item yet.'
      box.append(note)
      return
    }
    if (!character) {
      paintChat([])
      const note = document.createElement('div')
      note.className = 'mm-muted'
      note.textContent = 'Add a character in Arcane Ledger. This page will then compare the item with what that character has on.'
      box.append(note)
      return
    }
    const picks = document.createElement('div')
    picks.className = 'mm-row'
    for (const row of characters) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = `${row.name} · ${row.level}`
      button.classList.toggle('mm-on', row.id === character.id)
      button.addEventListener('click', () => {
        GM_setValue('arcane-view', row.id)
        gearCache.view = row.id
        box.dataset.sig = ''
        syncGear()
        paintHunts()
        paintGrades()
        paintWearColors()
      })
      picks.append(button)
    }
    box.append(picks)
    const who = document.createElement('div')
    const label = classLabel[character.class] || character.class
    who.className = 'mm-muted'
    who.textContent = `${label} · level ${character.level}`
    box.append(who)
    const slots = (item.s || []).map((slot) => slot.charAt(0).toUpperCase() + slot.slice(1))
    const where = document.createElement('div')
    where.className = 'mm-muted'
    where.textContent = slots.join(', ') || 'Gear'
    box.append(where)
    const allowed = item.c === '*' || (Array.isArray(item.c) && item.c.includes(character.class))
    if (!allowed) {
      const blocked = document.createElement('div')
      blocked.textContent = `${label} can't equip this.`
      box.append(blocked)
    }
    const worn = wornInSlot(character, item, data.byId || {})
    const already = worn.some((other) => other.i === item.i)
    const chat = []
    if (already) {
      chat.push({ kind: 'text', text: 'You already wear this.' })
    } else if (!worn.length) {
      chat.push({ kind: 'text', text: 'That slot is empty.' })
      chat.push({ kind: 'stats', rows: statDelta(item.t, null) })
    } else {
      const known = worn.filter((other) => !other.missing)
      for (const other of known) {
        chat.push({ kind: 'against', name: other.n })
        chat.push({ kind: 'stats', rows: statDelta(item.t, other.t) })
      }
      if (!known.length) {
        chat.push({ kind: 'text', text: 'That slot is filled.' })
        syncArcaneCatalog()
      }
    }
    paintChat(chat)
    const named = (people, mark) => people.filter((person) => (person.marks || {})[String(itemId)] === mark).map((person) => person.name)
    const wanters = named(characters, 'want')
    const havers = named(characters, 'have')
    if (wanters.length || havers.length) {
      const who = document.createElement('div')
      who.className = 'mm-muted'
      const bits = []
      if (wanters.length) {
        bits.push(`Wanted by ${wanters.join(', ')}`)
      }
      if (havers.length) {
        bits.push(`Have: ${havers.join(', ')}`)
      }
      who.textContent = bits.join(' · ')
      box.append(who)
    }
    const guildNeeds = guildWantNames(itemId)
    if (guildNeeds.length) {
      const need = document.createElement('div')
      need.className = 'mm-guild-need'
      need.textContent = guildNeeds.join(', ')
      need.title = 'Wanted by ' + guildNeeds.join(', ')
      box.append(need)
    }
    const marks = document.createElement('div')
    marks.className = 'mm-row'
    const current = (character.marks || {})[String(itemId)] || ''
    if (localIds.has(character.id)) {
      for (const choice of ['want', 'have']) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = choice === 'want' ? 'mm-want' : 'mm-have'
        button.classList.toggle('mm-on', current === choice)
        button.textContent = choice === 'want' ? 'Want' : 'Have'
        button.addEventListener('click', () => {
          setArcaneMark(character.id, itemId, current === choice ? '' : choice)
        })
        marks.append(button)
      }
      box.append(marks)
    }
    const drops = Array.isArray(item.z) ? item.z.filter((row) => row && row[0]) : []
    if (drops.length) {
      const from = document.createElement('div')
      from.className = 'mm-muted'
      from.textContent = drops.map((row) => (row[1] ? `${row[0]}, ${row[1]}` : row[0])).join(' · ')
      box.append(from)
    }
  }

  function syncLeveling() {
    if (page.location.pathname !== '/leveling') {
      appliedLeveling = ''
      return
    }
    const controls = findLeveling()
    if (!controls) {
      return
    }
    paintCharBar()
    watchLeveling(controls)
    watchLevelingPage()
    paintHunts()
    const { character } = arcaneRoster()
    if (!character || levelingLock) {
      return
    }
    const pick = pickFor(character, controls.mode)
    const sig = `${character.id}:${pick.level}:${pick.class}:${pick.mode}`
    if (sig === appliedLeveling) {
      return
    }
    if (appliedLeveling.startsWith(`${character.id}:`)) {
      const previous = appliedLeveling.split(':')
      const arcaneChanged = previous[1] !== String(pick.level) || previous[2] !== pick.class
      if (!arcaneChanged) {
        return
      }
    }
    appliedLeveling = sig
    if (!samePick(currentPick(controls), pick)) {
      applyPick(pick)
    }
  }

  const huntPositions = [
    ['primary', 'primary'],
    ['secondary', 'secondary'],
    ['range', 'range'],
    ['ammo', 'ammo'],
    ['head', 'head'],
    ['face', 'face'],
    ['ear1', 'ear'],
    ['ear2', 'ear'],
    ['neck', 'neck'],
    ['shoulders', 'shoulders'],
    ['back', 'back'],
    ['chest', 'chest'],
    ['shirt', 'shirt'],
    ['wrist1', 'wrist'],
    ['wrist2', 'wrist'],
    ['hands', 'hands'],
    ['finger1', 'finger'],
    ['finger2', 'finger'],
    ['waist', 'waist'],
    ['legs', 'legs'],
    ['feet', 'feet'],
    ['belt1', 'belt'],
    ['belt2', 'belt'],
    ['belt3', 'belt'],
  ]
  const dualWieldLevel = { MNK: 1, ARC: 10, BST: 10, FTR: 10, RNG: 10, ROG: 10, SPB: 10, BRD: 15 }
  const huntGain = 2
  let huntCache = { key: '', map: null }
  let gradeCache = { key: '', map: null }

  function round2(value) {
    return Math.round(value * 100) / 100
  }

  function itemRatio(item) {
    const slots = item.s || []
    if (slots.length === 1 && slots[0] === 'ammo') {
      return 0
    }
    return item.d && item.y ? (item.d / item.y) * 100 : 0
  }

  function statOf(item, key) {
    if (key === 'Ratio') {
      return itemRatio(item)
    }
    const fromStats = Number(item.t?.[key]) || 0
    if (fromStats) {
      return fromStats
    }
    return Number(item.m?.[String(key).toLowerCase()]) || 0
  }

  function scoreItem(item, weights) {
    if (!item) {
      return 0
    }
    let total = 0
    for (const [key, weight] of Object.entries(weights)) {
      total += statOf(item, key) * Number(weight || 0)
    }
    return round2(total)
  }

  function weightsFor(character, classWeights) {
    const own = character.weights
    if (own && typeof own === 'object' && Object.keys(own).length) {
      return own
    }
    const defaults = classWeights && classWeights[character.class]
    return defaults && typeof defaults === 'object' ? defaults : {}
  }

  function canWear(item, character) {
    if (item.c === '*') {
      return true
    }
    return Array.isArray(item.c) && item.c.includes(character.class)
  }

  function hasScore(item) {
    if (item.t && Object.keys(item.t).length) {
      return true
    }
    if (item.m && Object.keys(item.m).length) {
      return true
    }
    return itemRatio(item) > 0
  }

  function offhandAllowed(item, character) {
    if (!(item.w || item.d)) {
      return null
    }
    if (character.class === 'WIZ') {
      return Boolean(Number(character.level) >= 20 && character.dual && item.w === 'mace' && !item.h)
    }
    const learned = dualWieldLevel[character.class]
    return learned != null && Number(character.level) >= learned ? null : false
  }

  function positionsForItem(item, character) {
    const slots = new Set(item.s || [])
    const offhand = offhandAllowed(item, character)
    const found = []
    for (const [id, slot] of huntPositions) {
      if (id === 'secondary') {
        const ok = offhand ?? (slots.has('secondary') && !item.h)
        if (ok) {
          found.push(id)
        }
      } else if (slots.has(slot)) {
        found.push(id)
      }
    }
    return found
  }

  function majorGain(item, character, byId, weights) {
    if (!canWear(item, character) || !hasScore(item)) {
      return 0
    }
    const wearing = character.wearing || {}
    const primary = byId[String(wearing.primary || '')]
    let best = 0
    for (const position of positionsForItem(item, character)) {
      if (position === 'secondary' && primary && primary.h) {
        continue
      }
      const currentId = wearing[position]
      if (currentId != null && String(currentId) === String(item.i)) {
        continue
      }
      if (item.u && Object.entries(wearing).some(([pos, id]) => pos !== position && String(id) === String(item.i))) {
        continue
      }
      const current = byId[String(currentId || '')]
      const replaced = position === 'primary' && item.h
        ? [current, byId[String(wearing.secondary || '')]].filter(Boolean)
        : current ? [current] : []
      if (!replaced.length) {
        continue
      }
      const gain = round2(scoreItem(item, weights) - replaced.reduce((sum, row) => sum + scoreItem(row, weights), 0))
      if (gain > best) {
        best = gain
      }
    }
    return best
  }

  function bestGain(item, character, byId, weights) {
    if (!canWear(item, character) || !hasScore(item)) {
      return null
    }
    const wearing = character.wearing || {}
    const primary = byId[String(wearing.primary || '')]
    let best = null
    let worn = false
    for (const position of positionsForItem(item, character)) {
      if (position === 'secondary' && primary && primary.h) {
        continue
      }
      const currentId = wearing[position]
      if (currentId != null && String(currentId) === String(item.i)) {
        worn = true
        continue
      }
      if (item.u && Object.entries(wearing).some(([pos, id]) => pos !== position && String(id) === String(item.i))) {
        continue
      }
      const current = byId[String(currentId || '')]
      const replaced = position === 'primary' && item.h
        ? [current, byId[String(wearing.secondary || '')]].filter(Boolean)
        : current ? [current] : []
      const gain = round2(scoreItem(item, weights) - replaced.reduce((sum, row) => sum + scoreItem(row, weights), 0))
      if (best === null || gain > best) {
        best = gain
      }
    }
    if (best === null) {
      return worn ? { gain: 0, worn: true } : null
    }
    return { gain: best, worn: false }
  }

  function formatGain(gain) {
    const n = round2(gain)
    const abs = Math.abs(n)
    const text = abs.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
    if (n > 0) {
      return `+${text}`
    }
    if (n < 0) {
      return `−${text}`
    }
    return '0'
  }

  function huntMap() {
    const data = readGear()
    const { character } = arcaneRoster()
    if (!character) {
      return {}
    }
    const weights = weightsFor(character, data.classWeights)
    const key = `${data.rev}:${character.id}:${character.level}:${JSON.stringify(weights)}`
    if (huntCache.key === key && huntCache.map) {
      return huntCache.map
    }
    const map = {}
    const byId = data.byId || {}
    const marks = character.marks || {}
    const wantIds = new Set()
    const haveIds = new Set()
    for (const [id, mark] of Object.entries(marks)) {
      if (mark === 'want') {
        wantIds.add(String(id))
      } else if (mark === 'have') {
        haveIds.add(String(id))
      }
    }
    const upgrades = new Map()
    if (Object.keys(weights).length) {
      for (const item of Object.values(byId)) {
        const id = String(item.i)
        if (wantIds.has(id) || haveIds.has(id)) {
          continue
        }
        const gain = majorGain(item, character, byId, weights)
        if (gain >= huntGain) {
          upgrades.set(id, { name: item.n, gain })
        }
      }
    }
    const push = (npc, kind, name, gain) => {
      const row = map[npc] || (map[npc] = { want: [], up: [] })
      const list = row[kind]
      if (!list.some((entry) => entry.name === name)) {
        list.push({ name, gain })
      }
    }
    for (const [npc, ids] of Object.entries(data.byNpc || {})) {
      for (const id of ids) {
        const keyId = String(id)
        if (wantIds.has(keyId)) {
          const item = byId[keyId]
          if (item) {
            push(npc, 'want', item.n, 0)
          }
        } else if (upgrades.has(keyId)) {
          const row = upgrades.get(keyId)
          push(npc, 'up', row.name, row.gain)
        }
      }
    }
    huntCache = { key, map }
    return map
  }

  function huntLine(className, label, rows) {
    const line = document.createElement('div')
    line.className = className
    const shown = rows.slice(0, 2).map((row) => row.name)
    const extra = rows.length - shown.length
    line.textContent = `${label} · ${shown.join(', ')}${extra > 0 ? ` +${extra}` : ''}`
    return line
  }

  function paintHunts() {
    if (page.location.pathname !== '/leveling') {
      return
    }
    const map = huntMap()
    const seen = new Set()
    for (const link of document.querySelectorAll('main a[href^="/npcs/"]')) {
      const row = link.closest('li')
      if (!row || row.closest('.iw') || seen.has(row)) {
        continue
      }
      seen.add(row)
      const hit = map[gearName(link.textContent)]
      const want = hit ? hit.want.slice().sort((a, b) => a.name.localeCompare(b.name)) : []
      const up = hit ? hit.up.slice().sort((a, b) => b.gain - a.gain || a.name.localeCompare(b.name)) : []
      const guildWant = guildHuntNames(gearName(link.textContent))
      const sig = `${want.map((row) => row.name).join('|')}~${up.map((row) => row.name).join('|')}~${guildWant.join('|')}`
      if ((row.dataset.mmHunt || '') === sig) {
        continue
      }
      row.dataset.mmHunt = sig
      const marked = want.length > 0 || up.length > 0 || guildWant.length > 0
      row.classList.toggle('mm-hunt', marked)
      row.classList.toggle('mm-hunt-want', want.length > 0 || guildWant.length > 0)
      let note = row.querySelector(':scope > .mm-hunt-note')
      if (!marked) {
        if (note) {
          note.remove()
        }
        continue
      }
      if (!note) {
        note = document.createElement('div')
        note.className = 'mm-hunt-note'
        row.append(note)
      }
      note.replaceChildren()
      if (want.length) {
        note.append(huntLine('mm-want', 'Want', want))
      }
      if (guildWant.length) {
        const line = document.createElement('div')
        line.className = 'mm-want'
        line.textContent = guildWant.join(', ')
        note.append(line)
      }
      if (up.length) {
        note.append(huntLine('mm-up', 'Upgrade', up))
      }
    }
  }

  function gradeMap() {
    const data = readGear()
    const { character } = arcaneRoster()
    if (!character) {
      return {}
    }
    const weights = weightsFor(character, data.classWeights)
    const key = `${data.rev}:${character.id}:${character.level}:${JSON.stringify(weights)}`
    if (gradeCache.key === key && gradeCache.map) {
      return gradeCache.map
    }
    const map = {}
    if (Object.keys(weights).length) {
      const marks = character.marks || {}
      for (const item of Object.values(data.byId || {})) {
        const result = bestGain(item, character, data.byId, weights)
        if (!result) {
          continue
        }
        const id = String(item.i)
        const mark = marks[id] || ''
        let kind = 'mm-same'
        if (mark === 'want') {
          kind = 'mm-want'
        } else if (mark === 'have') {
          kind = 'mm-have'
        } else if (result.gain > 0) {
          kind = 'mm-up'
        } else if (result.gain < 0) {
          kind = 'mm-down'
        }
        const text = result.worn ? 'worn' : formatGain(result.gain)
        map[id] = { kind, text }
      }
    }
    gradeCache = { key, map }
    return map
  }

  function paintGrades() {
    const data = readGear()
    const grades = gradeMap()
    for (const link of document.querySelectorAll('main a[href^="/items/"]')) {
      if (link.closest('.iw, #mm-gear, #mm-chat, #mm-farm-gear, #mm-place-gear')) {
        const extra = link.nextElementSibling
        if (extra && extra.classList && extra.classList.contains('mm-grade')) {
          extra.remove()
        }
        continue
      }
      const id = data.byName[gearName(link.textContent)]
      const grade = id == null ? null : grades[String(id)]
      const sig = grade ? `${grade.kind}:${grade.text}` : ''
      let tag = link.nextElementSibling
      const has = Boolean(tag && tag.classList && tag.classList.contains('mm-grade'))
      if ((link.dataset.mmGrade || '') === sig && (sig ? has : !has)) {
        continue
      }
      link.dataset.mmGrade = sig
      if (!sig) {
        if (has) {
          tag.remove()
        }
        continue
      }
      if (!has) {
        tag = document.createElement('span')
        tag.className = 'mm-grade'
        link.insertAdjacentElement('afterend', tag)
      }
      tag.className = `mm-grade ${grade.kind}`
      tag.textContent = grade.text
      tag.title = 'Arcane score versus what this character has equipped'
    }
    paintGuildWants()
  }

  function guildWantNames(itemId) {
    const people = wikiGuild().sheets
    const names = []
    for (const person of people) {
      if ((person.marks || {})[String(itemId)] === 'want' && person.name && !names.includes(person.name)) {
        names.push(person.name)
      }
    }
    return names
  }

  function guildHuntNames(npcName) {
    const data = readGear()
    const ids = (data.byNpc || {})[npcName] || []
    const names = []
    for (const id of ids) {
      for (const name of guildWantNames(id)) {
        if (!names.includes(name)) {
          names.push(name)
        }
      }
    }
    return names.map((name) => ({ name })).slice(0, 6).map((row) => row.name)
  }

  function paintGuildWants() {
    const data = readGear()
    const byName = data.byName || {}
    for (const link of document.querySelectorAll('main a[href^="/items/"]')) {
      if (link.closest('.iw, #mm-gear, #mm-chat')) {
        continue
      }
      const id = byName[gearName(link.textContent)]
      const names = id == null ? [] : guildWantNames(id)
      const sig = names.join(', ')
      let node = link.nextElementSibling
      if (node && node.classList && node.classList.contains('mm-grade')) {
        node = node.nextElementSibling
      }
      const has = Boolean(node && node.classList && node.classList.contains('mm-guild-need'))
      if ((link.dataset.mmNeed || '') === sig && (sig ? has : !has)) {
        continue
      }
      link.dataset.mmNeed = sig
      if (!sig) {
        if (has) {
          node.remove()
        }
        continue
      }
      if (!has) {
        node = document.createElement('span')
        node.className = 'mm-guild-need'
        const grade = link.nextElementSibling
        if (grade && grade.classList && grade.classList.contains('mm-grade')) {
          grade.insertAdjacentElement('afterend', node)
        } else {
          link.insertAdjacentElement('afterend', node)
        }
      }
      node.textContent = sig
      node.title = 'Wanted by ' + sig
    }
  }

  const rarityInk = {
    common: '#9aa3ad',
    uncommon: '#4ade80',
    rare: '#7eb6ff',
    'very rare': '#d2a4ff',
    epic: '#d2a4ff',
    legendary: '#f0c14a',
    artifact: '#ff8f8f',
    always: '#86b6ff',
    few: '#98a1ad',
  }

  const nightTokens = {
    '--primary': '216 100% 76%',
    '--primary-foreground': '216 28% 8%',
    '--primary-light': '216 100% 84%',
    '--accent': '216 100% 76%',
    '--accent-foreground': '216 28% 8%',
    '--foreground': '40 30% 86%',
    '--card-foreground': '40 30% 86%',
    '--muted-foreground': '214 11% 64%',
    '--card': '214 23% 12%',
    '--border': '217 20% 22%',
    '--ingame-link': '120 100% 50%',
    '--category-blue': '210 90% 52%',
    '--category-cyan': '185 100% 40%',
    '--category-green': '145 70% 42%',
    '--category-purple': '258 90% 66%',
    '--category-amber': '38 92% 50%',
    '--category-teal': '174 72% 40%',
    '--category-red': '4 85% 55%',
    '--rarity-common': '220 9% 65%',
    '--rarity-uncommon': '142 69% 58%',
    '--rarity-rare': '213 93% 68%',
    '--rarity-epic': '270 95% 75%',
    '--rarity-legendary': '43 96% 56%',
  }

  function paintTheme() {
    const cards = document.querySelectorAll('main .bg-card, main .parchment, main [style*="var(--card)"]')
    for (const el of cards) {
      if (el.closest('.iw')) {
        continue
      }
      if (el.dataset.mmNight === '1') {
        continue
      }
      el.dataset.mmNight = '1'
      for (const [key, value] of Object.entries(nightTokens)) {
        el.style.setProperty(key, value, 'important')
      }
      el.style.setProperty('color', '#e7e0d2', 'important')
      el.style.setProperty('background-color', '#181e26', 'important')
      el.style.setProperty('background-image', 'none', 'important')
      el.style.setProperty('border-color', '#2d3644', 'important')
      el.style.setProperty('box-shadow', 'none', 'important')
    }
    paintWearColors()
  }

  function paintWearColors() {
    const { characters, character } = arcaneRoster()
    const data = readGear()
    const code = character ? character.class : ''
    const label = classLabel[code] || code
    const byName = data.byName || {}
    const byId = data.byId || {}
    const grouped = characters.some((person) => person.fromStatic)
    const castKey = characters.map((person) => `${person.id}:${person.class}`).join(',')
    for (const link of document.querySelectorAll('main a[href^="/items/"]')) {
      if (link.closest('.iw')) {
        continue
      }
      const id = byName[gearName(link.textContent)]
      const item = id == null ? null : byId[String(id)]
      const wearers = item ? characters.filter((person) => canWear(item, person)) : characters
      const wanters = item ? characters.filter((person) => (person.marks || {})[String(id)] === 'want') : []
      let blocked = false
      let note = ''
      if (grouped && item) {
        blocked = wearers.length === 0
        const bits = []
        if (wanters.length) {
          bits.push(`Wanted by ${wanters.map((person) => person.name).join(', ')}`)
        }
        if (blocked) {
          bits.push('Nobody in the static can equip this.')
        } else if (wearers.length < characters.length) {
          bits.push(`${wearers.map((person) => person.name).join(', ')} can equip this.`)
        }
        note = bits.join(' ')
      } else if (code && item && !canWear(item, character)) {
        blocked = true
        note = `${label} can't equip this.`
      }
      const mark = `${blocked ? 'no' : 'yes'}:${castKey}:${note}`
      if (link.dataset.mmLink === mark) {
        continue
      }
      link.dataset.mmLink = mark
      link.classList.toggle('mm-cant', blocked)
      link.style.setProperty('color', blocked ? '#e08a80' : '#00ff00', 'important')
      if (note) {
        if (link.dataset.mmTitle == null) {
          link.dataset.mmTitle = link.getAttribute('title') || ''
        }
        link.title = note
      } else if (link.dataset.mmTitle != null) {
        if (link.dataset.mmTitle) {
          link.title = link.dataset.mmTitle
        } else {
          link.removeAttribute('title')
        }
        delete link.dataset.mmTitle
      }
    }
  }

  function paintInk() {
    for (const el of document.querySelectorAll('main span')) {
      if (el.closest('.iw') || el.childElementCount) {
        continue
      }
      const ink = rarityInk[el.textContent.trim().toLowerCase()]
      if (!ink || el.dataset.mmInk === ink) {
        continue
      }
      el.dataset.mmInk = ink
      el.style.color = ink
      if ((el.getAttribute('style') || '').includes('border')) {
        el.style.borderColor = ink
      }
      if ((el.getAttribute('style') || '').includes('background')) {
        el.style.background = `color-mix(in srgb, ${ink} 16%, transparent)`
      }
    }
  }

  function starTile(svg) {
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  }

  const skyFarTile = starTile('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 480 480" fill="#fff"><circle cx="460.1" cy="198.4" r="0.99" fill-opacity="0.52"/><circle cx="156.0" cy="209.1" r="0.92" fill-opacity="0.73"/><circle cx="116.7" cy="460.6" r="1.40" fill-opacity="0.98"/><circle cx="171.3" cy="356.7" r="1.12" fill-opacity="0.84"/><circle cx="311.3" cy="12.5" r="0.58" fill-opacity="0.60"/><circle cx="374.7" cy="451.4" r="0.87" fill-opacity="0.42"/><circle cx="319.3" cy="314.4" r="0.76" fill-opacity="0.50"/><circle cx="63.8" cy="185.4" r="0.66" fill-opacity="0.48"/><circle cx="6.0" cy="69.4" r="0.44" fill-opacity="0.55"/><circle cx="354.0" cy="214.9" r="0.68" fill-opacity="0.60"/><circle cx="301.1" cy="62.6" r="1.12" fill-opacity="0.77"/><circle cx="226.2" cy="326.1" r="0.89" fill-opacity="0.59"/><circle cx="195.5" cy="68.7" r="0.43" fill-opacity="0.63"/><circle cx="358.8" cy="140.5" r="0.61" fill-opacity="0.66"/><circle cx="216.0" cy="366.9" r="0.84" fill-opacity="0.59"/><circle cx="12.0" cy="260.3" r="1.44" fill-opacity="0.76"/><circle cx="166.6" cy="50.1" r="1.65" fill-opacity="0.97"/><circle cx="29.2" cy="13.3" r="0.53" fill-opacity="0.58"/><circle cx="208.0" cy="111.3" r="0.71" fill-opacity="0.52"/><circle cx="439.8" cy="477.5" r="0.48" fill-opacity="0.40"/><circle cx="125.3" cy="122.8" r="0.85" fill-opacity="0.46"/><circle cx="441.3" cy="161.2" r="0.94" fill-opacity="0.62"/><circle cx="21.9" cy="382.2" r="0.41" fill-opacity="0.75"/><circle cx="51.0" cy="431.8" r="0.51" fill-opacity="0.50"/><circle cx="155.4" cy="271.6" r="0.57" fill-opacity="0.68"/><circle cx="436.5" cy="388.3" r="0.63" fill-opacity="0.73"/><circle cx="194.6" cy="464.5" r="0.77" fill-opacity="0.70"/><circle cx="393.6" cy="428.3" r="0.65" fill-opacity="0.71"/><circle cx="262.1" cy="11.1" r="0.79" fill-opacity="0.40"/><circle cx="392.2" cy="26.9" r="0.58" fill-opacity="0.60"/><circle cx="225.2" cy="59.1" r="0.52" fill-opacity="0.73"/><circle cx="137.2" cy="414.1" r="0.77" fill-opacity="0.70"/><circle cx="104.1" cy="388.9" r="0.51" fill-opacity="0.69"/><circle cx="280.6" cy="29.5" r="0.94" fill-opacity="0.51"/><circle cx="388.5" cy="45.9" r="0.70" fill-opacity="0.72"/><circle cx="367.6" cy="114.5" r="0.58" fill-opacity="0.48"/><circle cx="27.7" cy="444.6" r="0.97" fill-opacity="0.58"/><circle cx="210.0" cy="330.1" r="0.96" fill-opacity="0.53"/><circle cx="109.3" cy="7.4" r="0.87" fill-opacity="0.46"/><circle cx="47.5" cy="211.7" r="0.87" fill-opacity="0.64"/><circle cx="117.2" cy="159.1" r="0.41" fill-opacity="0.75"/><circle cx="357.1" cy="53.8" r="0.72" fill-opacity="0.45"/><circle cx="329.1" cy="117.1" r="1.45" fill-opacity="0.90"/><circle cx="430.0" cy="73.9" r="1.47" fill-opacity="0.94"/><circle cx="23.3" cy="144.3" r="0.92" fill-opacity="0.61"/><circle cx="252.7" cy="373.6" r="0.56" fill-opacity="0.61"/><circle cx="104.3" cy="262.0" r="0.64" fill-opacity="0.74"/><circle cx="49.7" cy="294.0" r="0.71" fill-opacity="0.41"/><circle cx="346.2" cy="40.6" r="0.88" fill-opacity="0.45"/><circle cx="90.2" cy="331.6" r="0.51" fill-opacity="0.67"/><circle cx="14.0" cy="386.9" r="0.51" fill-opacity="0.54"/><circle cx="277.2" cy="191.4" r="0.99" fill-opacity="0.49"/><circle cx="107.2" cy="301.3" r="0.65" fill-opacity="0.72"/><circle cx="308.3" cy="468.8" r="0.90" fill-opacity="0.52"/><circle cx="371.1" cy="34.2" r="0.69" fill-opacity="0.65"/><circle cx="32.2" cy="244.5" r="0.58" fill-opacity="0.73"/><path fill-opacity=".85" d="M173.9 248.7L174.5 253.0L178.7 253.6L174.5 254.2L173.9 258.4L173.3 254.2L169.0 253.6L173.3 253.0Z"/><path fill-opacity=".85" d="M51.2 179.9L51.8 183.3L55.2 183.9L51.8 184.5L51.2 187.9L50.6 184.5L47.2 183.9L50.6 183.3Z"/><path fill-opacity=".85" d="M375.3 235.4L375.9 240.6L381.1 241.2L375.9 241.8L375.3 247.0L374.7 241.8L369.5 241.2L374.7 240.6Z"/><path fill-opacity=".85" d="M284.6 75.7L285.2 78.7L288.2 79.3L285.2 79.9L284.6 83.0L284.0 79.9L281.0 79.3L284.0 78.7Z"/></svg>')
  const skyNearTile = starTile('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 480 480" fill="#fff"><circle cx="460.1" cy="198.4" r="0.99" fill-opacity="0.52"/><circle cx="171.3" cy="356.7" r="1.12" fill-opacity="0.84"/><circle cx="319.3" cy="314.4" r="0.76" fill-opacity="0.50"/><circle cx="354.0" cy="214.9" r="0.68" fill-opacity="0.60"/><circle cx="195.5" cy="68.7" r="0.43" fill-opacity="0.63"/><circle cx="12.0" cy="260.3" r="1.44" fill-opacity="0.76"/><circle cx="208.0" cy="111.3" r="0.71" fill-opacity="0.52"/><circle cx="441.3" cy="161.2" r="0.94" fill-opacity="0.62"/><circle cx="155.4" cy="271.6" r="0.57" fill-opacity="0.68"/><circle cx="393.6" cy="428.3" r="0.65" fill-opacity="0.71"/><circle cx="225.2" cy="59.1" r="0.52" fill-opacity="0.73"/><circle cx="280.6" cy="29.5" r="0.94" fill-opacity="0.51"/><circle cx="27.7" cy="444.6" r="0.97" fill-opacity="0.58"/><circle cx="47.5" cy="211.7" r="0.87" fill-opacity="0.64"/><circle cx="329.1" cy="117.1" r="1.45" fill-opacity="0.90"/><circle cx="252.7" cy="373.6" r="0.56" fill-opacity="0.61"/><circle cx="346.2" cy="40.6" r="0.88" fill-opacity="0.45"/><circle cx="277.2" cy="191.4" r="0.99" fill-opacity="0.49"/><circle cx="371.1" cy="34.2" r="0.69" fill-opacity="0.65"/><path fill-opacity=".85" d="M173.9 248.7L174.5 253.0L178.7 253.6L174.5 254.2L173.9 258.4L173.3 254.2L169.0 253.6L173.3 253.0Z"/></svg>')
  const skyTwinkleTile = starTile('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 480 480" fill="#fff"><circle cx="58.4" cy="96.2" r="1.7"/><circle cx="301.7" cy="372.5" r="1.5"/><path d="M402.6 128.0L403.3 133.1L408.4 133.8L403.3 134.5L402.6 139.6L401.9 134.5L396.8 133.8L401.9 133.1Z"/><path d="M147.2 318.4L147.8 322.6L152.0 323.2L147.8 323.8L147.2 328.0L146.6 323.8L142.4 323.2L146.6 322.6Z"/></svg>')

  let skyReady = false

  function paintSkyLayer(el, mask, position) {
    el.style.webkitMask = `${mask} ${position} repeat`
    el.style.mask = `${mask} ${position} repeat`
  }

  function startMeteors(el) {
    if (!el || !el.animate || page.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }
    const fly = () => {
      if (!el.isConnected) {
        return
      }
      if (!document.hidden && document.documentElement.classList.contains('mm-reader')) {
        const x = page.innerWidth * (0.35 + Math.random() * 0.65)
        const y = page.innerHeight * Math.random() * 0.35
        const at = `translate(${x}px, ${y}px) rotate(${-(20 + Math.random() * 20)}deg)`
        el.animate([
          { transform: `${at} translateX(0)`, opacity: 0 },
          { opacity: 1, offset: 0.2 },
          { transform: `${at} translateX(-360px)`, opacity: 0 },
        ], { duration: 1100, easing: 'ease-in' })
      }
      page.setTimeout(fly, 25000 + Math.random() * 35000)
    }
    page.setTimeout(fly, 4000 + Math.random() * 4000)
  }

  function ensureSky() {
    if (!document.body) {
      return
    }
    for (const el of document.querySelectorAll('#app > div')) {
      const style = el.getAttribute('style') || ''
      if (style.includes('z-index:-2') || style.includes('z-index: -2')) {
        el.classList.add('mm-hide')
      }
    }
    let sky = document.getElementById('mm-sky')
    if (!sky) {
      sky = document.createElement('div')
      sky.id = 'mm-sky'
      sky.setAttribute('aria-hidden', 'true')
      sky.innerHTML = '<div class="mm-far"></div><div class="mm-near"></div><div class="mm-twinkle"><i></i><i></i><i></i></div><i class="mm-meteor"></i>'
      const far = skyFarTile
      const near = skyNearTile
      const twinkle = skyTwinkleTile
      paintSkyLayer(sky.querySelector('.mm-far'), far, '0 0 / 480px 480px')
      paintSkyLayer(sky.querySelector('.mm-near'), near, '230px 140px / 720px 720px')
      const bits = sky.querySelectorAll('.mm-twinkle i')
      paintSkyLayer(bits[0], twinkle, '0 0 / 480px 480px')
      paintSkyLayer(bits[1], twinkle, '170px 230px / 480px 480px')
      paintSkyLayer(bits[2], twinkle, '330px 60px / 480px 480px')
      document.body.prepend(sky)
    }
    if (skyReady) {
      return
    }
    skyReady = true
    startMeteors(sky.querySelector('.mm-meteor'))
  }

  function resetFacts() {
    const drop = document.getElementById('mm-drop')
    if (drop) {
      drop.remove()
    }
    for (const el of document.querySelectorAll('[data-mm-facts]')) {
      el.style.marginTop = ''
      el.style.paddingRight = ''
      el.style.position = ''
      el.style.zIndex = ''
      delete el.dataset.mmFacts
    }
  }

  function dropRate(link) {
    const row = link.closest('tr, li, article, .item-part') || link.parentElement
    const text = row ? row.innerText : ''
    const match = text.match(/(\d+(?:\.\d+)?)%/)
    return match ? Number(match[1]) : 0
  }

  function zoneSlug(source) {
    return String(source.zoneHref || '').replace(/^\/zones\//, '').split('/')[0]
  }

  function dropSources(aside) {
    const found = []
    const seen = new Set()
    const add = (link) => {
      if (!link) {
        return
      }
      const href = link.getAttribute('href') || ''
      const slug = href.replace(/^\/npcs\//, '').split('/')[0]
      if (!slug || seen.has(slug)) {
        return
      }
      seen.add(slug)
      const row = link.closest('tr, li') || link.parentElement
      const zone = (row && row.querySelector('a[href^="/zones/"]')) || aside.querySelector('a[href^="/zones/"]')
      const name = link.textContent.trim()
      found.push({
        name,
        href,
        slug,
        zoneName: zone ? zone.textContent.trim() : '',
        zoneHref: zone ? zone.getAttribute('href') || '' : '',
        rate: dropRate(link),
        named: !/^(a|an)\s/i.test(name),
      })
    }
    for (const link of document.querySelectorAll('#where-it-drops a[href^="/npcs/"]')) {
      add(link)
    }
    add(aside.querySelector('a[href^="/npcs/"]'))
    found.sort((a, b) => Number(b.named) - Number(a.named) || b.rate - a.rate)
    return found
  }

  function mapAttempts(sources) {
    const attempts = []
    const seen = new Set()
    for (const source of sources) {
      const ids = [`npc-${source.slug}`]
      const zone = zoneSlug(source)
      if (zone) {
        ids.push(`npc-${source.slug}-${zone}`)
      }
      for (const id of ids) {
        if (seen.has(id)) {
          continue
        }
        seen.add(id)
        attempts.push({
          source,
          id,
          src: `https://www.mnmatlas.com/mini/${id}.webp`,
        })
      }
    }
    return attempts
  }

  function paintMap(drop, sources) {
    const attempts = mapAttempts(sources)
    if (!attempts.length) {
      return
    }
    const map = document.createElement('a')
    map.className = 'mm-map'
    map.target = '_blank'
    map.rel = 'noreferrer'
    const img = document.createElement('img')
    let index = 0
    const showNext = () => {
      const attempt = attempts[index]
      index += 1
      if (!attempt) {
        map.remove()
        return
      }
      map.href = `https://www.mnmatlas.com/?find=${attempt.id}`
      img.alt = `${attempt.source.name} on the map`
      img.src = attempt.src
    }
    img.addEventListener('error', showNext)
    img.addEventListener('load', () => {
      const attempt = attempts[index - 1]
      if (!attempt) {
        return
      }
      const who = drop.querySelector('.mm-who')
      if (who) {
        who.href = attempt.source.href
        who.textContent = attempt.source.name
      }
      let zone = drop.querySelector('.mm-zone')
      if (attempt.source.zoneName && attempt.source.zoneHref) {
        if (!zone) {
          zone = document.createElement('a')
          zone.className = 'mm-zone'
          who.insertAdjacentElement('afterend', zone)
        }
        zone.href = attempt.source.zoneHref
        zone.textContent = attempt.source.zoneName
      }
    })
    map.append(img)
    drop.append(map)
    showNext()
  }

  function paintDrop(aside) {
    const sources = dropSources(aside)
    const source = sources[0]
    const heading = aside.querySelector('h2')
    if (!source || !source.slug || !heading) {
      const stale = document.getElementById('mm-drop')
      if (stale) {
        stale.remove()
      }
      return
    }
    let drop = document.getElementById('mm-drop')
    if (!drop) {
      drop = document.createElement('div')
      drop.id = 'mm-drop'
      heading.insertAdjacentElement('afterend', drop)
    } else if (drop.previousElementSibling !== heading) {
      heading.insertAdjacentElement('afterend', drop)
    }
    const signature = sources.map((row) => `${row.slug}|${row.zoneHref}`).join(',')
    if (drop.dataset.sig === signature) {
      return
    }
    drop.dataset.sig = signature
    drop.replaceChildren()
    const kicker = document.createElement('div')
    kicker.className = 'mm-kicker'
    kicker.textContent = 'Drops from'
    const who = document.createElement('a')
    who.className = 'mm-who'
    who.href = source.href
    who.textContent = source.name
    drop.append(kicker, who)
    if (source.zoneName && source.zoneHref) {
      const zone = document.createElement('a')
      zone.className = 'mm-zone'
      zone.href = source.zoneHref
      zone.textContent = source.zoneName
      drop.append(zone)
    }
    paintMap(drop, sources)
    for (const title of aside.querySelectorAll('h3')) {
      if (/where it comes from/i.test(title.textContent || '')) {
        const block = title.parentElement
        if (block) {
          block.classList.add('mm-hide')
        }
      }
    }
  }

  let parked = []

  function remember(el) {
    if (!el || el.dataset.mmParked) {
      return
    }
    parked.push({ el, parent: el.parentElement, next: el.nextElementSibling })
    el.dataset.mmParked = '1'
  }

  function restoreParked() {
    for (const row of parked) {
      const parent = row.parent
      if (!row.el || !parent || !parent.isConnected) {
        continue
      }
      if (row.next && row.next.parentElement === parent) {
        parent.insertBefore(row.el, row.next)
      } else {
        parent.append(row.el)
      }
      delete row.el.dataset.mmParked
    }
    parked = []
    const rail = document.getElementById('mm-rail')
    if (rail) {
      rail.remove()
    }
  }

  function columnOf(el) {
    const grid = el.closest('main .grid')
    if (!grid) {
      return null
    }
    let node = el
    while (node.parentElement && node.parentElement !== grid) {
      node = node.parentElement
    }
    return node.parentElement === grid ? node : null
  }

  function place(el, parent) {
    if (!el || !parent || el.parentElement === parent) {
      return
    }
    remember(el)
    parent.append(el)
  }

  function gearAnchor() {
    const iw = document.querySelector('main .iw')
    const title = document.querySelector('main h1')
    const left = title && title.parentElement
    if (!iw || !left) {
      return title
    }
    let node = iw
    while (node.parentElement && node.parentElement !== left) {
      node = node.parentElement
    }
    return node.parentElement === left ? node : title
  }

  function layoutItem() {
    const path = page.location.pathname
    const itemPage = /^\/items\/[^/]+$/.test(path) && !path.endsWith('/upgrades')
    const title = document.querySelector('main h1')
    const left = title && title.parentElement
    if (left) {
      left.style.paddingRight = ''
    }
    const aside = document.querySelector('main aside')
    const facts = aside && columnOf(aside)
    if (facts && facts.style) {
      facts.style.marginTop = ''
    }
    if (!itemPage || !title || !left || !left.parentElement) {
      restoreParked()
      if (!itemPage) {
        resetFacts()
      }
      return
    }
    const row = left.parentElement
    let rail = document.getElementById('mm-rail')
    if (!rail) {
      rail = document.createElement('div')
      rail.id = 'mm-rail'
    }
    if (rail.parentElement !== row) {
      row.append(rail)
    }
    const iw = document.querySelector('main .iw')
    if (iw) {
      const win = columnOf(iw)
      if (win && win !== left) {
        place(win, left)
      }
    }
    const game = [...document.querySelectorAll('main button')].find((button) => button.textContent.trim() === 'Game Link')
    if (game && game.parentElement && !rail.contains(game)) {
      place(game.parentElement, rail)
      if (rail.firstElementChild !== game.parentElement) {
        rail.prepend(game.parentElement)
      }
    }
    if (aside && facts && facts !== rail) {
      place(facts, rail)
      facts.classList.add('mm-facts')
      paintDrop(aside)
    }
  }

  function syncFacts() {
    layoutItem()
  }

  function releasePage() {
    restoreParked()
    document.documentElement.classList.remove('mm-search', 'mm-read')
    document.documentElement.style.removeProperty('--mm-header')
    lootOpen = false
    const lootButton = document.querySelector('button[data-mm-loot]')
    if (lootButton) {
      lootButton.remove()
    }
    for (const id of ['mm-sky', 'mm-gear', 'mm-chat', 'mm-chars', 'mm-brand', 'mm-arcane-nav', 'mm-ledger-link', 'mm-ledger-frame', 'mm-reader-bar', 'mm-theme-toggle', 'mm-loot']) {
      const el = document.getElementById(id)
      if (el) {
        el.remove()
      }
    }
    skyReady = false
    resetFacts()
    unpinHeader()
    for (const el of document.querySelectorAll('.mm-hide, .mm-quiet, .mm-frame')) {
      el.classList.remove('mm-hide', 'mm-quiet', 'mm-frame')
    }
    for (const el of document.querySelectorAll('[data-mm-ink]')) {
      el.style.color = ''
      el.style.borderColor = ''
      el.style.background = ''
      delete el.dataset.mmInk
    }
    const nightKeys = [...Object.keys(nightTokens), 'color', 'background-color', 'background-image', 'border-color', 'box-shadow']
    for (const el of document.querySelectorAll('[data-mm-night]')) {
      for (const key of nightKeys) {
        el.style.removeProperty(key)
      }
      delete el.dataset.mmNight
    }
    for (const link of document.querySelectorAll('a[data-mm-link]')) {
      link.style.removeProperty('color')
      link.classList.remove('mm-cant')
      if (link.dataset.mmTitle != null) {
        if (link.dataset.mmTitle) {
          link.title = link.dataset.mmTitle
        } else {
          link.removeAttribute('title')
        }
        delete link.dataset.mmTitle
      }
      delete link.dataset.mmLink
    }
    for (const tag of document.querySelectorAll('span.mm-grade, .mm-hunt-note')) {
      tag.remove()
    }
    for (const row of document.querySelectorAll('[data-mm-hunt]')) {
      delete row.dataset.mmHunt
    }
  }

  function refresh() {
    applyMode()
    ensureSwitch()
    if (!readerOn()) {
      releasePage()
      addStyle()
      quietPage()
      return
    }
    addStyle()
    watchPage()
    pageKind()
    stripChrome()
    ensureBrand()
    ensureArcaneNav()
    ensureLootButton()
    pinHeader()
    hideEmptyChrome()
    paintFrames()
    ensureSky()
    layoutItem()
    paintTheme()
    paintInk()
    syncLeveling()
    syncGear()
    paintGrades()
    ensureLedger()
    ensureLoot()
  }

  let queued = 0
  let pageObserver = null
  function queue() {
    window.clearTimeout(queued)
    queued = window.setTimeout(refresh, 80)
  }

  document.addEventListener('keydown', (event) => {
    if (!readerOn()) {
      return
    }
    if (event.key === 'Escape' && lootOpen) {
      lootOpen = false
      ensureLoot()
      return
    }
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) {
      return
    }
    const target = event.target
    if (target instanceof HTMLElement) {
      const typing = target.closest('input, textarea, select, [contenteditable="true"]')
      if (typing) {
        return
      }
    }
    const input = visibleHeaderSearch()
    if (!input) {
      return
    }
    event.preventDefault()
    input.focus()
    input.select()
  })

  applyMode()
  addStyle()

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', refresh, { once: true })
  } else {
    refresh()
  }

  page.addEventListener('popstate', queue)
  const pushState = page.history.pushState
  page.history.pushState = function () {
    const result = pushState.apply(this, arguments)
    queue()
    return result
  }
  const replaceState = page.history.replaceState
  page.history.replaceState = function () {
    const result = replaceState.apply(this, arguments)
    queue()
    return result
  }

  startArcaneCatalogSync()
  refreshGuildNeeds(true)
  page.setInterval(() => {
    if (!readerOn()) {
      return
    }
    refreshStaticCast()
    refreshGuildNeeds()
    paintCharBar()
    if (GM_getValue('arcane-rev', 0) !== gearCache.rev) {
      syncLeveling()
      syncGear()
      paintGrades()
      if (lootOpen) {
        ensureLoot()
      }
    }
  }, 2000)

  page.addEventListener('mm-statics', () => {
    gradeCache = { key: '', map: null }
    huntCache = { key: '', map: null }
    const gear = document.getElementById('mm-gear')
    if (gear) {
      gear.dataset.sig = ''
    }
    const chars = document.getElementById('mm-chars')
    if (chars) {
      chars.dataset.sig = ''
    }
    const cast = document.querySelector('#mm-loot .mm-cast')
    if (cast) {
      cast.dataset.sig = ''
    }
    syncGear()
    paintGrades()
    paintWearColors()
    paintGuildWants()
    paintHunts()
    paintCharBar()
    if (lootOpen) {
      ensureLoot()
    }
  })

  function watchPage() {
    if (pageObserver || !document.body) {
      return
    }
    pageObserver = new MutationObserver(queue)
    pageObserver.observe(document.body, { childList: true, subtree: true })
  }
  function quietPage() {
    if (!pageObserver) {
      return
    }
    pageObserver.disconnect()
    pageObserver = null
  }
})()

const staticRoom = 'https://grgqazqlibuipeijidxv.supabase.co'
const staticRoomKey = 'sb_publishable__w5U8KBoOQxkNM9hc-2EUw_XvQY9J3m'

function staticRoster() {
  return {
    characters: GM_getValue('arcane-characters', []),
    byId: GM_getValue('arcane-byId', {}),
  }
}

function staticPrefs() {
  const saved = GM_getValue('static-prefs', {})
  if (!saved || typeof saved !== 'object') {
    return { selected: '', publish: {} }
  }
  return {
    selected: typeof saved.selected === 'string' ? saved.selected : '',
    publish: saved.publish && typeof saved.publish === 'object' ? saved.publish : {},
  }
}

function saveStaticPrefs(prefs) {
  GM_setValue('static-prefs', {
    selected: typeof prefs.selected === 'string' ? prefs.selected : '',
    publish: prefs.publish && typeof prefs.publish === 'object' ? prefs.publish : {},
  })
}

function writePageRoster(snap) {
  const root = document.documentElement
  if (!root) {
    return false
  }
  root.dataset.mmRoster = JSON.stringify(snap)
  document.dispatchEvent(new Event('mm-roster', { bubbles: true }))
  return true
}

let staticSnap = ''

function publishStaticSnapshot() {
  const secrets = GM_getValue('static-secrets', {})
  const snap = {
    characters: GM_getValue('arcane-characters', []),
    active: GM_getValue('arcane-active', '') || '',
    view: staticView(),
    prefs: staticPrefs(),
    guilds: guildPublish(),
    secrets: secrets && typeof secrets === 'object' ? secrets : {},
  }
  if (!Array.isArray(snap.characters)) {
    snap.characters = []
  }
  const json = JSON.stringify(snap)
  if (json === staticSnap) {
    return
  }
  if (!writePageRoster(snap)) {
    return
  }
  staticSnap = json
}

function onStaticCommand(event) {
  let command = null
  try {
    command = JSON.parse(String(event.detail || ''))
  } catch {
    return
  }
  if (!command || typeof command !== 'object') {
    return
  }
  if (command.type === 'prefs' && command.prefs && typeof command.prefs === 'object') {
    saveStaticPrefs(command.prefs)
  } else if (command.type === 'guilds' && command.guilds && typeof command.guilds === 'object') {
    saveGuildPublish(command.guilds)
  } else if (command.type === 'guild' && typeof command.id === 'string') {
    GM_setValue('guild-selected', command.id)
  } else if (command.type === 'secret' && typeof command.id === 'string') {
    if (typeof command.secret === 'string' && command.secret.length >= 16 && command.secret.length <= 120) {
      const saved = GM_getValue('static-secrets', {})
      const all = saved && typeof saved === 'object' ? saved : {}
      all[command.id] = command.secret
      GM_setValue('static-secrets', all)
    } else {
      staticSecret(command.id)
    }
  } else if (command.type === 'view' && typeof command.id === 'string') {
    saveStaticView(command.id)
  } else if (command.type === 'watch' && command.watch && typeof command.watch === 'object' && !Array.isArray(command.watch)) {
    const previous = JSON.stringify(GM_getValue('guild-watch', {}))
    const next = JSON.stringify(command.watch)
    if (previous === next) {
      return
    }
    GM_setValue('guild-watch', command.watch)
    pushGuildWatch()
  } else if (command.type === 'push') {
    ensureArcaneFrame(true)
    pushStaticSheets()
  }
  publishStaticSnapshot()
}

function ensureArcaneFrame(reload) {
  let frame = document.getElementById('mm-ledger-frame')
  const next = 'https://arcaneledger.tools/?mm-pull=' + Date.now()
  if (!frame) {
    frame = document.createElement('iframe')
    frame.id = 'mm-ledger-frame'
    frame.hidden = true
    frame.setAttribute('aria-hidden', 'true')
    frame.src = next
    ;(document.body || document.documentElement).append(frame)
    return
  }
  if (reload) {
    frame.src = next
  }
}

function armStaticPage() {
  document.addEventListener('mm-static-command', onStaticCommand)
  const kick = () => {
    staticSnap = ''
    publishStaticSnapshot()
    ensureArcaneFrame(false)
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', kick, { once: true })
  } else {
    kick()
  }
  setInterval(publishStaticSnapshot, 1000)
  document.addEventListener('visibilitychange', kick)
}

function staticView() {
  const id = GM_getValue('arcane-view', '')
  return typeof id === 'string' ? id : ''
}

function saveStaticView(id) {
  if (typeof id === 'string' && id) {
    GM_setValue('arcane-view', id)
  }
}

function guildPublish() {
  const saved = GM_getValue('guild-publish', {})
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
}

function saveGuildPublish(guilds) {
  GM_setValue('guild-publish', guilds && typeof guilds === 'object' && !Array.isArray(guilds) ? guilds : {})
}

function staticSecret(id) {
  const saved = GM_getValue('static-secrets', {})
  const all = saved && typeof saved === 'object' ? saved : {}
  if (typeof all[id] === 'string' && all[id].length >= 16) {
    return all[id]
  }
  all[id] = crypto.randomUUID()
  GM_setValue('static-secrets', all)
  return all[id]
}

function rememberSheets(sheets, groups) {
  const target = typeof unsafeWindow === 'undefined' ? window : unsafeWindow
  const people = (Array.isArray(sheets) ? sheets : []).map((row) => ({
    id: row.character_id,
    name: row.name,
    class: row.class,
    level: row.level,
    wearing: row.wearing || {},
    marks: row.marks || {},
    weights: {},
    dual: false,
    fromStatic: true,
  })).filter((row) => row.id && row.name && row.class)
  target.__mmSheets = people
  if (groups) {
    target.__mmGroups = groups
  }
  target.dispatchEvent(new CustomEvent('mm-statics'))
}

let staticFetchAt = 0
let staticFetchFor = ''
let staticFetchBusy = false

function refreshStaticCast(force) {
  if (staticFetchBusy) {
    return
  }
  const id = staticPrefs().selected || ''
  const now = Date.now()
  if (!force && staticFetchFor === `groups:${id}` && now - staticFetchAt < 20000) {
    return
  }
  staticFetchBusy = true
  const headers = {
    apikey: staticRoomKey,
    Authorization: 'Bearer ' + staticRoomKey,
  }
  const fail = () => {
    staticFetchBusy = false
  }
  GM_xmlhttpRequest({
    method: 'GET',
    url: staticRoom + '/rest/v1/statics?select=id,name&order=name.asc',
    headers,
    onload(list) {
      let groups = []
      try {
        groups = JSON.parse(list.responseText)
      } catch {
        groups = []
      }
      groups = Array.isArray(groups) ? groups.filter((group) => !/^G\|[A-Z0-9]{6}\|/.test(group && group.name ? group.name : '')) : []
      if (!id) {
        staticFetchBusy = false
        staticFetchAt = Date.now()
        staticFetchFor = 'groups:'
        rememberSheets([], groups)
        return
      }
      GM_xmlhttpRequest({
        method: 'GET',
        url: `${staticRoom}/rest/v1/sheets?static_id=eq.${encodeURIComponent(id)}&select=character_id,name,class,level,wearing,marks`,
        headers,
        onload(res) {
          let sheets = []
          try {
            sheets = JSON.parse(res.responseText)
          } catch {
            sheets = []
          }
          staticFetchBusy = false
          staticFetchAt = Date.now()
          staticFetchFor = `groups:${id}`
          rememberSheets(Array.isArray(sheets) ? sheets : [], groups)
        },
        onerror: fail,
      })
    },
    onerror: fail,
  })
}

let guildFetchAt = 0
let guildFetchBusy = false
let guildFetchFor = ''

function guildSheetRows(sheets) {
  return (Array.isArray(sheets) ? sheets : []).map((row) => ({
    id: row.character_id,
    name: row.name,
    class: row.class,
    level: row.level,
    marks: row.marks || {},
    wearing: row.wearing || {},
  })).filter((row) => row.id && row.name)
}

function paintGuildOnBar() {
  const box = document.getElementById('mm-chars')
  const saved = GM_getValue('guild-wiki-cache', null)
  if (!box || !saved || typeof saved !== 'object' || !Array.isArray(saved.guilds) || saved.guilds.length === 0) {
    return
  }
  const guildId = typeof saved.guildId === 'string' ? saved.guildId : ''
  const sheets = Array.isArray(saved.sheets) ? saved.sheets : []
  const signature = `${guildId}|${sheets.map((row) => row.id).join(',')}`
  const hasGuild = [...box.querySelectorAll('.mm-who')].some((node) => node.textContent === 'Guild')
  if (hasGuild && box.dataset.guild === signature) {
    return
  }
  box.dataset.guild = signature
  if (hasGuild) {
    return
  }
  box.querySelectorAll('[data-mm-guild]').forEach((node) => node.remove())
  const labels = { ARC: 'Archer', BRD: 'Bard', BST: 'Beastmaster', CLR: 'Cleric', DRU: 'Druid', ELE: 'Elementalist', ENC: 'Enchanter', MNK: 'Monk', NEC: 'Necromancer', PAL: 'Paladin', RAN: 'Ranger', ROG: 'Rogue', SHM: 'Shaman', WAR: 'Warrior', WIZ: 'Wizard' }
  const row = document.createElement('div')
  row.className = 'mm-static'
  row.dataset.mmGuild = '1'
  const label = document.createElement('span')
  label.className = 'mm-who'
  label.textContent = 'Guild'
  row.append(label)
  for (const guild of saved.guilds) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = guild.name
    if (guild.id === guildId) {
      button.classList.add('mm-on')
    }
    button.addEventListener('click', () => {
      GM_setValue('guild-selected', guild.id)
      box.dataset.guild = ''
      box.dataset.sig = ''
      refreshGuildNeeds(true)
    })
    row.append(button)
  }
  const members = document.createElement('div')
  members.className = 'mm-static'
  members.dataset.mmGuild = '1'
  const memberLabel = document.createElement('span')
  memberLabel.className = 'mm-who'
  memberLabel.textContent = 'Members'
  members.append(memberLabel)
  for (const person of sheets) {
    if (!person || !person.name) {
      continue
    }
    const button = document.createElement('button')
    button.type = 'button'
    const named = labels[person.class] || person.class || ''
    button.textContent = named ? `${person.name} · ${named} ${person.level}` : person.name
    button.addEventListener('click', () => {
      GM_setValue('arcane-view', person.id)
      const gear = document.getElementById('mm-gear')
      if (gear) {
        gear.dataset.sig = ''
      }
      box.dataset.sig = ''
      box.dataset.guild = ''
    })
    members.append(button)
  }
  box.prepend(members)
  box.prepend(row)
}

function rememberGuildSheets(guilds, guildId, sheets) {
  const people = guildSheetRows(sheets)
  GM_setValue('guild-wiki-cache', {
    ready: true,
    guilds,
    guildId,
    sheets: people,
  })
  const target = typeof unsafeWindow === 'undefined' ? window : unsafeWindow
  target.__mmGuilds = guilds
  target.__mmGuildId = guildId
  target.__mmGuildReady = true
  target.__mmGuildSheets = people
  target.dispatchEvent(new CustomEvent('mm-statics'))
  paintGuildOnBar()
}

function refreshGuildNeeds(force) {
  const now = Date.now()
  if (guildFetchBusy && now - guildFetchAt < 15000) {
    return
  }
  if (!force && now - guildFetchAt < 20000) {
    return
  }
  guildFetchBusy = true
  guildFetchAt = now
  const headers = {
    apikey: staticRoomKey,
    Authorization: 'Bearer ' + staticRoomKey,
    Accept: 'application/json',
  }
  const finish = (guilds, guildId, sheets) => {
    guildFetchBusy = false
    guildFetchAt = Date.now()
    rememberGuildSheets(guilds, guildId, sheets)
  }
  const fail = () => {
    guildFetchBusy = false
    guildFetchAt = Date.now()
  }
  const pageJson = (url) => new Promise((resolve, reject) => {
    const id = 'mmg' + Math.random().toString(36).slice(2)
    const node = document.createElement('div')
    node.id = id
    node.hidden = true
    document.documentElement.appendChild(node)
    let settled = false
    const finish = (ok, value) => {
      if (settled) {
        return
      }
      settled = true
      observer.disconnect()
      node.remove()
      if (ok) {
        resolve(value)
      } else {
        reject(value)
      }
    }
    const observer = new MutationObserver(() => {
      if (node.dataset.done !== '1') {
        return
      }
      let body = null
      try {
        body = JSON.parse(node.textContent || 'null')
      } catch {
        body = null
      }
      if (node.dataset.ok === '1' && Array.isArray(body)) {
        finish(true, body)
      } else {
        finish(false, new Error(node.dataset.error || 'guild request failed'))
      }
    })
    observer.observe(node, { attributes: true, attributeFilter: ['data-done'] })
    const script = document.createElement('script')
    script.textContent = `fetch(${JSON.stringify(url)},{headers:{apikey:${JSON.stringify(staticRoomKey)},Authorization:${JSON.stringify('Bearer ' + staticRoomKey)},Accept:'application/json'}}).then(function(res){return res.text().then(function(text){var n=document.getElementById(${JSON.stringify(id)});if(!n)return;n.textContent=text;n.dataset.ok=res.ok?'1':'0';n.dataset.error=res.ok?'':'HTTP '+res.status;n.dataset.done='1'})}).catch(function(err){var n=document.getElementById(${JSON.stringify(id)});if(!n)return;n.dataset.ok='0';n.dataset.error=String(err);n.dataset.done='1'})`
    document.documentElement.appendChild(script)
    script.remove()
    setTimeout(() => finish(false, new Error('timeout')), 12000)
  })
  const gmJson = (url) => new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET',
      url,
      headers,
      timeout: 12000,
      onload(res) {
        let body = null
        try {
          body = JSON.parse((res && (res.responseText || (typeof res.response === 'string' ? res.response : ''))) || '')
        } catch {
          body = null
        }
        if (!Array.isArray(body)) {
          reject(new Error('gm ' + (res && res.status)))
          return
        }
        resolve(body)
      },
      onerror() {
        reject(new Error('gm error'))
      },
      ontimeout() {
        reject(new Error('gm timeout'))
      },
    })
  })
  const load = (url) => pageJson(url).catch(() => gmJson(url))
  load(staticRoom + '/rest/v1/statics?select=id,name&order=name.asc').then((rows) => {
    const guilds = rows.map((row) => {
      const match = /^G\|([A-Z0-9]{6})\|(.+)$/.exec(row && row.name ? row.name : '')
      if (!match || !row.id) {
        return null
      }
      return { id: row.id, code: match[1], name: match[2] }
    }).filter(Boolean).sort((left, right) => left.name.localeCompare(right.name))
    const saved = GM_getValue('guild-selected', '')
    const guildId = guilds.some((guild) => guild.id === saved) ? saved : (guilds[0] ? guilds[0].id : '')
    if (guildId && guildId !== saved) {
      GM_setValue('guild-selected', guildId)
    }
    finish(guilds, guildId, [])
    if (!guildId) {
      return
    }
    return load(`${staticRoom}/rest/v1/sheets?static_id=eq.${encodeURIComponent(guildId)}&select=character_id,name,class,level,wearing,marks&order=name.asc`).then((sheets) => {
      finish(guilds, guildId, sheets)
    })
  }).catch((error) => {
    GM_setValue('guild-wiki-error', String(error && error.message ? error.message : error))
    fail()
  })
}

function pushGuildWatch() {
  const watch = GM_getValue('guild-watch', {})
  const characters = GM_getValue('arcane-characters', [])
  if (!watch || typeof watch !== 'object' || Array.isArray(watch) || !Array.isArray(characters) || characters.length === 0) {
    return
  }
  const saved = GM_getValue('guild-watch-sent', {})
  const sent = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
  for (const [groupId, sheets] of Object.entries(watch)) {
    if (!sheets || typeof sheets !== 'object' || Array.isArray(sheets)) {
      continue
    }
    for (const [characterId, info] of Object.entries(sheets)) {
      if (!info || typeof info.secret !== 'string' || info.secret.length < 16 || info.secret.length > 120) {
        continue
      }
      const name = String(info.name || '').trim().toLowerCase()
      const klass = String(info.class || '').trim().toUpperCase()
      const source = characters.find((row) => row && row.id === characterId)
        || characters.find((row) => row && String(row.name || '').trim().toLowerCase() === name && String(row.class || '').trim().toUpperCase() === klass)
        || characters.find((row) => row && String(row.name || '').trim().toLowerCase() === name)
      if (!source || !source.name || !source.class) {
        continue
      }
      const wearing = {}
      for (const [slot, id] of Object.entries(source.wearing || {})) {
        const num = Number(id)
        if (slot && Number.isFinite(num)) {
          wearing[slot] = num
        }
      }
      const marks = {}
      for (const [id, mark] of Object.entries(source.marks || {})) {
        if (mark === 'have' || mark === 'want') {
          marks[String(id)] = mark
        }
      }
      const packed = JSON.stringify({
        name: source.name,
        class: source.class,
        level: Number(source.level) || 1,
        wearing,
        marks,
      })
      const key = groupId + '|' + characterId
      if (sent[key] === packed) {
        continue
      }
      sent[key] = packed
      GM_xmlhttpRequest({
        method: 'POST',
        url: staticRoom + '/rest/v1/rpc/publish_sheet',
        headers: {
          apikey: staticRoomKey,
          Authorization: 'Bearer ' + staticRoomKey,
          'Content-Type': 'application/json',
        },
        data: JSON.stringify({
          p_static_id: groupId,
          p_character_id: characterId,
          p_name: source.name,
          p_class: source.class,
          p_level: Number(source.level) || 1,
          p_wearing: wearing,
          p_marks: marks,
          p_secret: info.secret,
          p_rank: '',
        }),
        onload(response) {
          if (!response || response.status >= 300) {
            const latest = GM_getValue('guild-watch-sent', {})
            if (latest && typeof latest === 'object') {
              delete latest[key]
              GM_setValue('guild-watch-sent', latest)
            }
          }
        },
        onerror() {
          const latest = GM_getValue('guild-watch-sent', {})
          if (latest && typeof latest === 'object') {
            delete latest[key]
            GM_setValue('guild-watch-sent', latest)
          }
        },
      })
    }
  }
  GM_setValue('guild-watch-sent', sent)
}

function pushStaticSheets() {
  const prefs = staticPrefs()
  const characters = GM_getValue('arcane-characters', [])
  if (!Array.isArray(characters) || characters.length === 0) {
    return
  }
  const jobs = []
  for (const [groupId, ids] of Object.entries(prefs.publish)) {
    if (!Array.isArray(ids)) {
      continue
    }
    for (const id of ids) {
      const character = characters.find((row) => row && row.id === id)
      if (character && character.name && character.class) {
        jobs.push([groupId, character, ''])
      }
    }
  }
  const guilds = guildPublish()
  for (const [groupId, ranks] of Object.entries(guilds)) {
    if (!ranks || typeof ranks !== 'object' || Array.isArray(ranks)) {
      continue
    }
    for (const [id, rank] of Object.entries(ranks)) {
      const character = characters.find((row) => row && row.id === id)
      if (character && character.name && character.class) {
        jobs.push([groupId, character, rank])
      }
    }
  }
  for (const [groupId, character, rank] of jobs) {
    const wearing = {}
    for (const [slot, id] of Object.entries(character.wearing || {})) {
      const num = Number(id)
      if (slot && Number.isFinite(num)) {
        wearing[slot] = num
      }
    }
    const marks = {}
    for (const [id, mark] of Object.entries(character.marks || {})) {
      if (mark === 'have' || mark === 'want') {
        marks[String(id)] = mark
      }
    }
    GM_xmlhttpRequest({
      method: 'POST',
      url: staticRoom + '/rest/v1/rpc/publish_sheet',
      headers: {
        apikey: staticRoomKey,
        Authorization: 'Bearer ' + staticRoomKey,
        'Content-Type': 'application/json',
      },
      data: JSON.stringify({
        p_static_id: groupId,
        p_character_id: character.id,
        p_name: character.name,
        p_class: character.class,
        p_level: Number(character.level) || 1,
        p_wearing: wearing,
        p_marks: marks,
        p_secret: staticSecret(character.id),
        p_rank: rank === 'Leader' || rank === 'Officer' || rank === 'Member' ? rank : '',
      }),
      onload() {},
      onerror() {},
    })
  }
}

function gmHeader(response, name) {
  const raw = response && response.responseHeaders
  if (!raw) {
    return ''
  }
  const match = String(raw).match(new RegExp('^' + name + ':\\s*(.+)$', 'im'))
  return match ? match[1].trim() : ''
}

function gmGet(url, headers, asBuffer) {
  return new Promise((resolve) => {
    const job = {
      method: 'GET',
      url,
      headers,
      timeout: 60000,
      onload(response) {
        try {
          if (asBuffer && response.response && response.response.byteLength != null) {
            response.responseText = new TextDecoder('utf-8').decode(response.response)
          }
        } catch {
          /* Keep responseText when the buffer cannot be decoded. */
        }
        resolve(response)
      },
      onerror() {
        resolve(null)
      },
      ontimeout() {
        resolve(null)
      },
    }
    if (asBuffer) {
      job.responseType = 'arraybuffer'
    }
    GM_xmlhttpRequest(job)
  })
}

function arcaneNpcKey(name) {
  return String(name || '').normalize('NFKC').replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase()
}

async function pullArcaneJson(url, stampKey, force) {
  const headers = { 'Cache-Control': 'no-cache' }
  const stored = force ? '' : GM_getValue(stampKey, '')
  if (stored) {
    headers['If-None-Match'] = stored
  }
  let response = await gmGet(url, headers, true)
  if (!response || response.status === 200 && !response.responseText) {
    response = await gmGet(url, headers, false)
  }
  if (!response || response.status === 304) {
    return null
  }
  if (response.status !== 200 || !response.responseText) {
    return null
  }
  const etag = gmHeader(response, 'etag')
  if (!force && etag && etag === stored) {
    return null
  }
  let json
  try {
    json = JSON.parse(response.responseText)
  } catch {
    return null
  }
  return { json, etag }
}

function storedById() {
  const parts = Number(GM_getValue('arcane-byId-parts', 0)) || 0
  if (parts > 0) {
    const merged = {}
    for (let index = 0; index < parts; index += 1) {
      Object.assign(merged, GM_getValue('arcane-byId-' + index, {}) || {})
    }
    return merged
  }
  return GM_getValue('arcane-byId', {}) || {}
}

function catalogHasGaps() {
  const byId = storedById()
  const custom = GM_getValue('arcane-custom', {}) || {}
  const gear = GM_getValue('arcane-gear', {}) || {}
  const characters = GM_getValue('arcane-characters', [])
  if (!Array.isArray(characters)) {
    return false
  }
  for (const character of characters) {
    for (const id of Object.values((character && character.wearing) || {})) {
      if (id == null || id === '' || Number(id) === 0) {
        continue
      }
      const key = String(id)
      if (!byId[key] && !custom[key] && !gear[key]) {
        return true
      }
    }
  }
  return false
}

function compactItem(item) {
  const drops = Array.isArray(item.drops) ? item.drops : []
  const row = {
    i: item.id,
    n: item.name,
    s: item.slots || [],
    t: item.stats || {},
    c: Array.isArray(item.classes) && item.classes.length >= 18 ? '*' : item.classes || [],
    z: drops.map((drop) => [drop && drop.npc, drop && drop.zone]),
  }
  if (Number.isFinite(item.level)) {
    row.l = item.level
  }
  if (item.dmg && item.delay) {
    row.d = item.dmg
    row.y = item.delay
  }
  if (item.twoHand) {
    row.h = true
  }
  if (item.weapon) {
    row.w = item.weapon
  }
  if (Array.isArray(item.flags) && (item.flags.includes('Lore') || item.flags.includes('Unique'))) {
    row.u = true
  }
  if (item.instruments) {
    row.m = item.instruments
  }
  return row
}

function saveItemCatalog(json, etag) {
  if (!json || !Array.isArray(json.items) || json.items.length < 1000) {
    return false
  }
  const stamp = String(json.generated || '')
  const storedAt = String(GM_getValue('arcane-items-at', '') || '')
  if (stamp && storedAt && stamp < storedAt) {
    return false
  }
  if (stamp && stamp === storedAt && !catalogHasGaps() && GM_getValue('arcane-drops-full', 0) === 1) {
    return false
  }
  const byId = {}
  const byName = {}
  const byNpc = {}
  for (const item of json.items) {
    try {
      if (!item || item.id == null || !item.name) {
        continue
      }
      byId[String(item.id)] = compactItem(item)
      const key = arcaneNpcKey(item.name)
      if (key && !byName[key]) {
        byName[key] = item.id
      }
      const drops = Array.isArray(item.drops) ? item.drops : []
      for (const drop of drops) {
        const npc = arcaneNpcKey(drop && drop.npc)
        if (!npc) {
          continue
        }
        const list = byNpc[npc] || (byNpc[npc] = [])
        if (!list.includes(item.id)) {
          list.push(item.id)
        }
      }
    } catch {
      /* One bad item does not throw away the rest of the catalog. */
    }
  }
  if (Object.keys(byId).length < 1000) {
    GM_setValue('arcane-catalog-error', 'short-list')
    return false
  }
  let stored = false
  try {
    GM_setValue('arcane-byId', byId)
    GM_setValue('arcane-byId-parts', 0)
    stored = !catalogHasGaps()
  } catch {
    stored = false
  }
  if (!stored) {
    const ids = Object.keys(byId)
    const size = 200
    const parts = Math.ceil(ids.length / size)
    for (let index = 0; index < parts; index += 1) {
      const slice = {}
      for (const id of ids.slice(index * size, (index + 1) * size)) {
        slice[id] = byId[id]
      }
      GM_setValue('arcane-byId-' + index, slice)
    }
    GM_setValue('arcane-byId-parts', parts)
    GM_setValue('arcane-byId', {})
  }
  try {
    GM_setValue('arcane-byName', byName)
  } catch {
    /* The item names already saved still resolve. */
  }
  try {
    GM_setValue('arcane-byNpc', byNpc)
  } catch {
    /* Camp links already saved still resolve. */
  }
  if (stamp) {
    GM_setValue('arcane-items-at', stamp)
  }
  if (etag) {
    GM_setValue('arcane-items-etag', etag)
  }
  GM_setValue('arcane-catalog-error', stored ? '' : 'split')
  GM_setValue('arcane-drops-full', 1)
  return true
}

async function loadItemCatalog() {
  const url = 'https://arcaneledger.tools/data/items.json?fresh=' + Date.now()
  if (page.location.hostname === 'arcaneledger.tools' && typeof page.fetch === 'function') {
    try {
      const response = await page.fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20000) })
      if (response.ok) {
        return { json: await response.json(), etag: response.headers.get('etag') || '' }
      }
      GM_setValue('arcane-catalog-error', 'ledger-' + response.status)
    } catch (error) {
      GM_setValue('arcane-catalog-error', 'ledger-' + (error && error.message ? error.message : 'fetch'))
    }
  }
  const loaded = await pullArcaneJson(url, 'arcane-items-etag', true)
  if (!loaded) {
    GM_setValue('arcane-catalog-error', 'download-failed')
  }
  return loaded
}

function openLedgerBridge() {
  if (page.location.hostname !== 'monstersandmemories.wiki' || !catalogHasGaps()) {
    return
  }
  if (document.getElementById('mm-ledger-frame')) {
    return
  }
  const frame = document.createElement('iframe')
  frame.id = 'mm-ledger-frame'
  frame.hidden = true
  frame.setAttribute('aria-hidden', 'true')
  frame.src = 'https://arcaneledger.tools/'
  ;(document.body || document.documentElement).append(frame)
}

async function syncArcaneCatalog() {
  if (syncArcaneCatalog.busy && Date.now() - (syncArcaneCatalog.started || 0) < 30000) {
    return
  }
  syncArcaneCatalog.busy = true
  syncArcaneCatalog.started = Date.now()
  try {
    let changed = false
    const weights = await pullArcaneJson('https://arcaneledger.tools/data/classes.json', 'arcane-weights-etag', false)
    if (weights) {
      const next = {}
      for (const [code, row] of Object.entries(weights.json)) {
        if (row && row.weights && typeof row.weights === 'object') {
          next[code] = row.weights
        }
      }
      GM_setValue('arcane-class-weights', next)
      if (weights.etag) {
        GM_setValue('arcane-weights-etag', weights.etag)
      }
      changed = true
    }
    const items = await loadItemCatalog()
    if (items && saveItemCatalog(items.json, items.etag)) {
      changed = true
    }
    if (changed) {
      GM_setValue('arcane-rev', Number(GM_getValue('arcane-rev', 0)) + 1)
    }
  } catch {
    /* A failed catalog check leaves the last good copy in place. */
  } finally {
    syncArcaneCatalog.busy = false
  }
}

let arcaneCatalogStarted = false

function startArcaneCatalogSync() {
  if (arcaneCatalogStarted) {
    return
  }
  arcaneCatalogStarted = true
  const tick = () => {
    if (catalogHasGaps()) {
      openLedgerBridge()
    }
    syncArcaneCatalog()
  }
  tick()
  setInterval(tick, 20000)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      tick()
    }
  })
}

function saveTime(list) {
  let max = ''
  for (const row of list || []) {
    const stamp = row && typeof row.updated === 'string' ? row.updated : ''
    if (stamp > max) {
      max = stamp
    }
  }
  return max
}

let liveItems = null
let liveStamp = ''

function rememberGear(characters) {
  if (!liveItems) {
    return false
  }
  const gear = GM_getValue('arcane-gear', {}) || {}
  let changed = false
  for (const character of characters || []) {
    for (const id of Object.values((character && character.wearing) || {})) {
      if (id == null || id === '' || Number(id) === 0) {
        continue
      }
      const row = liveItems.get(String(id))
      if (!row) {
        continue
      }
      const key = String(id)
      if (JSON.stringify(gear[key]) !== JSON.stringify(row)) {
        gear[key] = row
        changed = true
      }
    }
  }
  if (changed) {
    GM_setValue('arcane-gear', gear)
  }
  GM_setValue('arcane-sync', skinVersion + ' ' + (liveStamp || 'none') + ' ' + Object.keys(gear).length)
  return changed
}

function acceptItemFile(payload) {
  if (!payload || payload.error || !payload.byId) {
    GM_setValue('arcane-sync', skinVersion + ' bad-file')
    return
  }
  const gear = payload.gear && typeof payload.gear === 'object' ? payload.gear : {}
  liveItems = new Map(Object.entries(payload.byId))
  liveStamp = String(payload.generated || '')
  GM_setValue('arcane-gear', gear)
  GM_setValue('arcane-sync', skinVersion + ' ' + (liveStamp || 'none') + ' ' + Object.keys(gear).length)
  try {
    GM_setValue('arcane-byId', payload.byId)
    GM_setValue('arcane-byId-parts', 0)
    if (liveStamp) {
      GM_setValue('arcane-items-at', liveStamp)
    }
  } catch {
    GM_setValue('arcane-sync', skinVersion + ' gear-only ' + Object.keys(gear).length)
  }
  GM_setValue('arcane-rev', Number(GM_getValue('arcane-rev', 0)) + 1)
}

function requestItemFile(ids) {
  if (page.location.hostname !== 'arcaneledger.tools' || requestItemFile.pending) {
    return
  }
  requestItemFile.pending = true
  const host = page.document || document
  let node = host.getElementById('mm-item-file')
  if (!node) {
    node = host.createElement('div')
    node.id = 'mm-item-file'
    node.hidden = true
    host.documentElement.appendChild(node)
  }
  node.textContent = ''
  const finish = (text) => {
    if (!requestItemFile.pending) {
      return
    }
    requestItemFile.pending = false
    observer.disconnect()
    try {
      acceptItemFile(JSON.parse(text))
    } catch {
      GM_setValue('arcane-sync', skinVersion + ' bad-json')
    }
    node.textContent = ''
  }
  const observer = new MutationObserver(() => {
    if (node.textContent) {
      finish(node.textContent)
    }
  })
  observer.observe(node, { childList: true, characterData: true, subtree: true })
  const runner = host.createElement('script')
  const url = 'https://arcaneledger.tools/data/items.json?fresh=' + Date.now()
  runner.textContent = `(function(){var ids=${JSON.stringify((ids || []).map(String))};fetch(${JSON.stringify(url)},{cache:'no-store'}).then(function(r){return r.json()}).then(function(data){var want={};ids.forEach(function(id){want[id]=1});var byId={};var gear={};(data.items||[]).forEach(function(item){if(!item||item.id==null||!item.name)return;var row={i:item.id,n:item.name,s:item.slots||[],t:item.stats||{}};if(item.dmg&&item.delay){row.d=item.dmg;row.y=item.delay}if(item.twoHand)row.h=true;var id=String(item.id);byId[id]=row;if(want[id])gear[id]=row});var el=document.getElementById('mm-item-file');if(el)el.textContent=JSON.stringify({generated:data.generated||'',gear:gear,byId:byId})}).catch(function(e){var el=document.getElementById('mm-item-file');if(el)el.textContent=JSON.stringify({error:String(e)})})})()`
  host.documentElement.appendChild(runner)
  runner.remove()
  setTimeout(() => {
    if (!requestItemFile.pending) {
      return
    }
    requestItemFile.pending = false
    observer.disconnect()
    GM_setValue('arcane-sync', skinVersion + ' timed-out')
  }, 20000)
}

function wornIds(characters) {
  const ids = []
  for (const character of characters || []) {
    for (const id of Object.values((character && character.wearing) || {})) {
      if (id == null || id === '' || Number(id) === 0) {
        continue
      }
      ids.push(String(id))
    }
  }
  return ids
}

function gearMissing(characters) {
  if (!liveItems) {
    return true
  }
  for (const character of characters || []) {
    for (const id of Object.values((character && character.wearing) || {})) {
      if (id == null || id === '' || Number(id) === 0) {
        continue
      }
      if (!liveItems.has(String(id))) {
        return true
      }
    }
  }
  return false
}

function watchLedger() {
  const page = typeof unsafeWindow === 'undefined' ? window : unsafeWindow
  let lastRaw = ''
  function bump() {
    GM_setValue('arcane-rev', Number(GM_getValue('arcane-rev', 0)) + 1)
  }

  function applyQueue() {
    let queue = []
    try {
      queue = GM_getValue('arcane-mark-queue', [])
    } catch {
      return
    }
    if (!Array.isArray(queue) || !queue.length) {
      return
    }
    let raw = ''
    try {
      raw = page.localStorage.getItem('arcane-ledger-v2') || ''
    } catch {
      return
    }
    if (!raw) {
      return
    }
    let state
    try {
      state = JSON.parse(raw)
    } catch {
      return
    }
    const left = []
    let changed = false
    for (const job of queue) {
      const character = state.characters && state.characters[job.id]
      if (!character) {
        left.push(job)
        continue
      }
      if (!character.marks || typeof character.marks !== 'object') {
        character.marks = {}
      }
      const key = String(job.item)
      if (job.mark === 'want' || job.mark === 'have') {
        if (character.marks[key] !== job.mark) {
          character.marks[key] = job.mark
          changed = true
        }
      } else if (Object.prototype.hasOwnProperty.call(character.marks, key)) {
        delete character.marks[key]
        changed = true
      }
    }
    GM_setValue('arcane-mark-queue', left)
    if (!changed) {
      return
    }
    page.localStorage.setItem('arcane-ledger-v2', JSON.stringify(state))
    lastRaw = ''
    if (document.visibilityState === 'hidden' && page.parent === page) {
      page.location.reload()
    }
  }

  let publishingSave = false

  function publishCharacters() {
    let raw = ''
    try {
      raw = page.localStorage.getItem('arcane-ledger-v2') || ''
    } catch {
      return
    }
    if (!raw || raw === lastRaw) {
      return
    }
    lastRaw = raw
    let state
    try {
      state = JSON.parse(raw)
    } catch {
      return
    }
    const characters = Object.entries(state.characters || {})
      .map(([id, row]) => ({
        id,
        name: row.name,
        class: row.class,
        level: row.level,
        wearing: row.wearing || {},
        marks: row.marks || {},
        weights: row.weights && typeof row.weights === 'object' ? row.weights : {},
        dual: Boolean(row.dualWield),
        updated: typeof row.updated === 'string' ? row.updated : '',
      }))
      .filter((row) => row.name && row.class)
    const incomingTime = saveTime(characters)
    const storedTime = saveTime(GM_getValue('arcane-characters', []))
    if (storedTime && incomingTime && incomingTime < storedTime) {
      return
    }
    const custom = {}
    for (const item of Object.values(state.custom || {})) {
      if (!item || item.id == null || !item.name) {
        continue
      }
      custom[String(item.id)] = compactItem(item)
    }
    GM_setValue('arcane-custom', custom)
    GM_setValue('arcane-characters', characters)
    GM_setValue('arcane-active', state.active || '')
    bump()
    requestItemFile(wornIds(characters))
    pushStaticSheets()
    pushGuildWatch()
  }

  function flushSave() {
    if (publishingSave) {
      return
    }
    publishingSave = true
    try {
      lastRaw = ''
      publishCharacters()
    } finally {
      publishingSave = false
    }
  }

  const nativeSet = Storage.prototype.setItem
  Storage.prototype.setItem = function (key, value) {
    nativeSet.call(this, key, value)
    if (this === page.localStorage && key === 'arcane-ledger-v2') {
      flushSave()
    }
  }
  page.addEventListener('storage', (event) => {
    if (event.key === 'arcane-ledger-v2') {
      flushSave()
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushSave()
    }
  })

  GM_setValue('arcane-sync', skinVersion + ' start')
  applyQueue()
  publishCharacters()
  requestItemFile(wornIds(GM_getValue('arcane-characters', [])))
  page.setInterval(() => {
    applyQueue()
    publishCharacters()
  }, 2000)
}
