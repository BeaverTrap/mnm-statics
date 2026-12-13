(function () {
  const room = 'https://grgqazqlibuipeijidxv.supabase.co'
  const roomKey = 'sb_publishable__w5U8KBoOQxkNM9hc-2EUw_XvQY9J3m'
  const prefsKey = 'mm-static-prefs'
  const secretKey = 'mm-static-secrets'

  const className = {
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

  const sheetSlots = [
    ['ear1', 'Ear'],
    ['head', 'Head'],
    ['face', 'Face'],
    ['ear2', 'Ear'],
    ['neck', 'Neck'],
    ['chest', 'Chest'],
    ['back', 'Back'],
    ['shoulders', 'Shoulders'],
    ['wrist1', 'Wrist'],
    ['shirt', 'Shirt'],
    ['wrist2', 'Wrist'],
    ['hands', 'Hands'],
    ['finger1', 'Finger'],
    ['waist', 'Waist'],
    ['finger2', 'Finger'],
    ['legs', 'Legs'],
    ['feet', 'Feet'],
    ['primary', 'Primary'],
    ['secondary', 'Secondary'],
    ['range', 'Range'],
    ['ammo', 'Ammo'],
    ['belt1', 'Belt'],
    ['belt2', 'Belt'],
    ['belt3', 'Belt'],
  ]

  const gearStats = [
    'AC', 'STR', 'STA', 'AGI', 'DEX', 'INT', 'WIS', 'CHA', 'HP', 'Mana',
    'MR', 'FR', 'CR', 'DR', 'PR', 'COR', 'ER', 'HR',
    'HPRegen', 'ManaRegen', 'Haste', 'SpellHaste',
  ]
  const gearStatLabel = {
    HPRegen: 'HP regen',
    ManaRegen: 'Mana regen',
    SpellHaste: 'Spell haste',
  }
  const instrumentKey = {
    Stringed: 'stringed',
    Percussion: 'percussion',
    Brass: 'brass',
    Wind: 'wind',
    Singing: 'singing',
  }
  const weaponSlots = new Set(['primary', 'secondary', 'range', 'ammo'])
  const beltSlots = new Set(['belt1', 'belt2', 'belt3'])

  let groups = []
  let guilds = []
  let sheets = []
  let guildSheets = []
  let guildSelected = ''
  let guildDraft = { name: '', class: '', level: '', rank: 'Member', needs: '', editing: '' }
  const guildRanks = ['Leader', 'Officer', 'Member']
  const guildMark = /^G\|([A-Z0-9]{6})\|(.+)$/
  let itemIndex = {}
  let classWeights = {}
  let prefs = { selected: '', publish: {} }
  let status = ''
  let levelLowTouched = false
  let levelHighTouched = false
  const levelKey = 'mm-party-levels'

  function savedPartyLevels() {
    try {
      const saved = JSON.parse(localStorage.getItem(levelKey) || '')
      const low = Math.trunc(Number(saved && saved.low))
      const high = Math.trunc(Number(saved && saved.high))
      if (low >= 1 && low <= 60 && high >= 1 && high <= 60) {
        return { low: String(low), high: String(high) }
      }
    } catch {
      return null
    }
    return null
  }

  function rememberPartyLevels(low, high) {
    const lowN = Math.trunc(Number(low))
    const highN = Math.trunc(Number(high))
    if (!(lowN >= 1 && lowN <= 60) || !(highN >= 1 && highN <= 60)) {
      return
    }
    try {
      localStorage.setItem(levelKey, JSON.stringify({ low: String(lowN), high: String(highN) }))
    } catch {
      return
    }
  }

  function localSnapshot() {
    const raw = document.documentElement.dataset.mmRoster
    if (raw) {
      try {
        const saved = JSON.parse(raw)
        if (saved && typeof saved === 'object' && Array.isArray(saved.characters)) {
          return saved
        }
      } catch {
        /* The skin wrote a roster the page could not read. */
      }
    }
    const data = window.__mmLocalRoster
    if (data && typeof data === 'object' && Array.isArray(data.characters)) {
      return data
    }
    return null
  }

  function askSkin(command) {
    document.dispatchEvent(new CustomEvent('mm-static-command', { detail: JSON.stringify(command) }))
  }

  function liveBridge() {
    return window.__mmStaticBridge || null
  }

  function readPrefs() {
    const snap = localSnapshot()
    const saved = snap && snap.prefs && typeof snap.prefs === 'object'
      ? snap.prefs
      : null
    if (saved) {
      return {
        selected: typeof saved.selected === 'string' ? saved.selected : '',
        publish: saved.publish && typeof saved.publish === 'object' ? saved.publish : {},
      }
    }
    const bridge = liveBridge()
    if (bridge && typeof bridge.prefs === 'function') {
      try {
        const fromBridge = bridge.prefs()
        if (fromBridge && typeof fromBridge === 'object') {
          return {
            selected: typeof fromBridge.selected === 'string' ? fromBridge.selected : '',
            publish: fromBridge.publish && typeof fromBridge.publish === 'object' ? fromBridge.publish : {},
          }
        }
      } catch {
        /* The installed skin cannot answer from this page. */
      }
    }
    try {
      const stored = JSON.parse(localStorage.getItem(prefsKey) || '')
      if (stored && typeof stored === 'object') {
        return {
          selected: typeof stored.selected === 'string' ? stored.selected : '',
          publish: stored.publish && typeof stored.publish === 'object' ? stored.publish : {},
        }
      }
    } catch {
      /* keep the empty list */
    }
    return { selected: '', publish: {} }
  }

  function writePrefs(next) {
    prefs = next
    if (localSnapshot()) {
      askSkin({ type: 'prefs', prefs: next })
      return
    }
    const bridge = liveBridge()
    if (bridge && typeof bridge.savePrefs === 'function') {
      try {
        bridge.savePrefs(next)
        return
      } catch {
        /* fall through to this page's own list */
      }
    }
    localStorage.setItem(prefsKey, JSON.stringify(next))
  }

  function secretFor(id) {
    const snap = localSnapshot()
    if (snap) {
      const existing = snap.secrets && snap.secrets[id]
      if (typeof existing === 'string' && existing.length >= 16) {
        return existing
      }
      askSkin({ type: 'secret', id })
      const created = window.__mmLocalRoster && window.__mmLocalRoster.secrets && window.__mmLocalRoster.secrets[id]
      if (typeof created === 'string' && created.length >= 16) {
        return created
      }
    }
    const bridge = liveBridge()
    if (bridge && typeof bridge.secret === 'function') {
      try {
        return bridge.secret(id)
      } catch {
        /* fall through */
      }
    }
    let saved = {}
    try {
      saved = JSON.parse(localStorage.getItem(secretKey) || '{}')
    } catch {
      saved = {}
    }
    if (typeof saved[id] === 'string' && saved[id].length >= 16) {
      return saved[id]
    }
    const next = crypto.randomUUID()
    saved[id] = next
    localStorage.setItem(secretKey, JSON.stringify(saved))
    return next
  }

  function localRoster() {
    const snap = localSnapshot()
    if (snap) {
      return { characters: snap.characters, byId: itemIndex }
    }
    const bridge = liveBridge()
    if (!bridge || typeof bridge.roster !== 'function') {
      return { characters: [], byId: itemIndex }
    }
    try {
      const data = bridge.roster() || {}
      const characters = Array.isArray(data.characters) ? data.characters : []
      const byId = data.byId && typeof data.byId === 'object' && Object.keys(data.byId).length > 0
        ? data.byId
        : itemIndex
      return { characters, byId }
    } catch {
      return { characters: [], byId: itemIndex }
    }
  }

  async function api(path, options) {
    const response = await fetch(room + path, options)
    const text = await response.text()
    if (!response.ok) {
      let message = text || ('Request failed (' + response.status + ')')
      try {
        const body = JSON.parse(text)
        message = body.message || body.error || message
      } catch {
        /* The response was not JSON. */
      }
      throw new Error(message)
    }
    return text ? JSON.parse(text) : null
  }

  function roomHeaders(prefer) {
    const headers = {
      apikey: roomKey,
      Authorization: 'Bearer ' + roomKey,
      'Content-Type': 'application/json',
    }
    if (prefer) {
      headers.Prefer = prefer
    }
    return headers
  }

  function itemOf(byId, id) {
    return byId[String(id)] || null
  }

  function statLabel(key) {
    return gearStatLabel[key] || key
  }

  function signed(value) {
    return value > 0 ? '+' + value : '−' + (-value)
  }

  function weaponRatio(item) {
    const slots = item.s || []
    if (slots.length === 1 && slots[0] === 'ammo') {
      return 0
    }
    return item.d && item.y ? (item.d / item.y) * 100 : 0
  }

  function statValue(item, key) {
    if (key === 'Ratio') {
      return weaponRatio(item)
    }
    const instrument = instrumentKey[key]
    if (instrument) {
      return Number(item.m?.[instrument]) || 0
    }
    return Number(item.k?.[key]) || 0
  }

  function scoreItem(item, weights) {
    if (!item) {
      return 0
    }
    let total = 0
    for (const [key, weight] of Object.entries(weights)) {
      total += statValue(item, key) * Number(weight || 0)
    }
    return Math.round(total * 100) / 100
  }

  function wornTotals(wearing, byId, weights) {
    const sums = {}
    let total = 0
    for (const [, id] of Object.entries(wearing || {})) {
      const item = itemOf(byId, id)
      if (!item) {
        continue
      }
      total += scoreItem(item, weights)
      for (const [key, value] of Object.entries(item.k || {})) {
        const number = Number(value)
        if (!number) {
          continue
        }
        sums[key] = (sums[key] || 0) + number
      }
    }
    const primary = itemOf(byId, wearing && wearing.primary)
    return {
      stats: gearStats.filter((key) => sums[key]).map((key) => [key, sums[key]]),
      weapon: primary && primary.d ? { dmg: primary.d, delay: primary.y, twoHand: Boolean(primary.h) } : null,
      score: Math.round(total * 100) / 100,
    }
  }

  function statBox(wearing, byId, classCode) {
    const box = document.createElement('div')
    box.className = 'doll-core'
    const heading = document.createElement('h3')
    heading.textContent = 'Stats from gear'
    const totals = wornTotals(wearing, byId, classWeights[classCode] || {})
    box.append(heading)
    if (totals.stats.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'doll-core-empty'
      empty.textContent = 'Nothing worn yet.'
      box.append(empty)
    } else {
      const list = document.createElement('dl')
      for (const [key, value] of totals.stats) {
        const term = document.createElement('dt')
        term.textContent = statLabel(key)
        const amount = document.createElement('dd')
        amount.textContent = signed(value)
        list.append(term, amount)
      }
      box.append(list)
    }
    if (totals.weapon) {
      const weapon = document.createElement('p')
      weapon.className = 'doll-weapon'
      weapon.append(document.createTextNode('Weapon '))
      const numbers = document.createElement('b')
      numbers.textContent = totals.weapon.dmg + '/' + (totals.weapon.delay ?? '?')
      weapon.append(numbers)
      if (totals.weapon.twoHand) {
        weapon.append(document.createTextNode(' (2H)'))
      }
      box.append(weapon)
    }
    const score = document.createElement('p')
    score.className = 'doll-score'
    score.append(document.createTextNode('Score '))
    const value = document.createElement('b')
    value.textContent = String(totals.score)
    score.append(value)
    box.append(score)
    return box
  }

  function itemLabel(byId, id) {
    const item = itemOf(byId, id)
    return item && item.n ? item.n : ('Item ' + id)
  }

  function slotTile(slot, label, wearing, byId) {
    const id = wearing[slot]
    const tile = document.createElement(id ? 'a' : 'div')
    tile.className = id ? 'slot-tile filled' : 'slot-tile'
    if (id) {
      tile.href = 'https://arcaneledger.tools/item/' + encodeURIComponent(String(id))
      tile.target = '_blank'
      tile.rel = 'noreferrer'
    }
    const item = id ? itemOf(byId, id) : null
    if (id) {
      const bits = [itemLabel(byId, id)]
      if (item && item.t) {
        bits.push(item.t)
      }
      tile.title = bits.join(' · ')
    }
    const lab = document.createElement('span')
    lab.className = 'slot-label'
    lab.textContent = label
    tile.append(lab)
    if (!id) {
      const empty = document.createElement('span')
      empty.className = 'slot-empty'
      empty.textContent = '—'
      tile.append(empty)
      return tile
    }
    const name = document.createElement('span')
    name.className = 'slot-item'
    name.textContent = itemLabel(byId, id)
    tile.append(name)
    if (item && item.t) {
      const stats = document.createElement('span')
      stats.className = 'slot-stats'
      stats.textContent = item.t
      tile.append(stats)
    }
    return tile
  }

  function paintDoll(wearing, byId, classCode) {
    const worn = wearing || {}
    const doll = document.createElement('div')
    doll.className = 'doll'
    doll.append(statBox(worn, byId, classCode))
    const weapons = document.createElement('div')
    weapons.className = 'weapons'
    const belts = document.createElement('div')
    belts.className = 'belts'
    for (const [slot, label] of sheetSlots) {
      const tile = slotTile(slot, label, worn, byId)
      tile.classList.add('pos-' + slot)
      if (weaponSlots.has(slot)) {
        weapons.append(tile)
      } else if (beltSlots.has(slot)) {
        belts.append(tile)
      } else {
        doll.append(tile)
      }
    }
    doll.append(belts, weapons)
    const wrap = document.createElement('div')
    wrap.className = 'doll-wrap'
    wrap.append(doll)
    return wrap
  }

  const shareSlots = [
    'primary', 'secondary', 'range', 'head', 'face', 'ear1', 'ear2', 'neck', 'shoulders', 'back',
    'chest', 'shirt', 'wrist1', 'wrist2', 'hands', 'finger1', 'finger2', 'waist', 'legs', 'feet',
    'belt1', 'belt2', 'belt3', 'ammo',
  ]

  function itemLink(id, label) {
    const link = document.createElement('a')
    link.href = 'https://arcaneledger.tools/item/' + encodeURIComponent(String(id))
    link.target = '_blank'
    link.rel = 'noreferrer'
    link.textContent = label
    return link
  }

  function shareUrl(character) {
    const marks = character.marks || {}
    const ids = (mark) => Object.keys(marks)
      .filter((id) => marks[id] === mark)
      .map(Number)
      .filter((id) => Number.isSafeInteger(id) && id > 0)
      .sort((left, right) => left - right)
    const wearing = character.wearing || {}
    const gear = shareSlots.map((slot) => {
      const id = Number(wearing[slot])
      return Number.isSafeInteger(id) && id > 0 ? id.toString(36) : ''
    })
    while (gear.length > 0 && !gear[gear.length - 1]) {
      gear.pop()
    }
    const name = encodeURIComponent(String(character.name || 'Character')).replace(/-/g, '%2D').replace(/%20/g, '-')
    const payload = [
      '2',
      character.class || '',
      Number(character.level) || 1,
      '',
      gear.join('.'),
      ids('have').map((id) => id.toString(36)).join('.'),
      ids('want').map((id) => id.toString(36)).join('.'),
      '',
      name,
    ].join('~')
    return 'https://arcaneledger.tools/share#' + payload
  }

  function sheetActions(character) {
    const row = document.createElement('div')
    row.className = 'static-actions'
    const open = document.createElement('a')
    open.href = shareUrl(character)
    open.target = '_blank'
    open.rel = 'noreferrer'
    open.textContent = 'Open in Arcane'
    const copy = document.createElement('button')
    copy.type = 'button'
    copy.className = 'static-copy'
    copy.textContent = 'Copy sheet link'
    copy.addEventListener('click', () => {
      const href = open.href
      navigator.clipboard.writeText(href).then(() => {
        setStatus('Sheet link copied.')
      }).catch(() => {
        setStatus(href)
      })
    })
    row.append(open, copy)
    return row
  }

  function whenLabel(value) {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) {
      return ''
    }
    return date.toLocaleString()
  }

  function publishingIds(groupId) {
    const ids = prefs.publish[groupId]
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []
  }

  function setStatus(message) {
    status = message
    const node = document.querySelector('.static-status')
    if (node) {
      node.textContent = message
    }
  }

  function parseGuild(row) {
    const match = guildMark.exec(row && row.name ? row.name : '')
    if (!match) {
      return null
    }
    return { id: row.id, code: match[1], name: match[2], created_at: row.created_at }
  }

  function newGuildCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    const bytes = new Uint8Array(6)
    crypto.getRandomValues(bytes)
    let code = ''
    for (const byte of bytes) {
      code += alphabet[byte % alphabet.length]
    }
    return code
  }

  function readGuildSelected() {
    try {
      return localStorage.getItem('mm-guild-selected') || ''
    } catch {
      return ''
    }
  }

  function writeGuildSelected(id) {
    guildSelected = id
    try {
      localStorage.setItem('mm-guild-selected', id)
    } catch {
      /* The pick still lasts for this visit. */
    }
  }

  function ownedGuildChars(guildId) {
    try {
      const saved = JSON.parse(localStorage.getItem('mm-guild-chars') || '{}')
      const list = saved && saved[guildId]
      return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : []
    } catch {
      return []
    }
  }

  function rememberGuildChar(guildId, id) {
    let saved = {}
    try {
      saved = JSON.parse(localStorage.getItem('mm-guild-chars') || '{}')
    } catch {
      saved = {}
    }
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
      saved = {}
    }
    const list = Array.isArray(saved[guildId]) ? saved[guildId].filter((row) => typeof row === 'string') : []
    if (!list.includes(id)) {
      list.push(id)
    }
    saved[guildId] = list
    localStorage.setItem('mm-guild-chars', JSON.stringify(saved))
  }

  async function loadGroups() {
    const rows = await api('/rest/v1/statics?select=id,name,created_at&order=name.asc', {
      headers: roomHeaders(),
    })
    const list = Array.isArray(rows) ? rows : []
    groups = list.filter((row) => !parseGuild(row))
    guilds = list.map(parseGuild).filter(Boolean).sort((left, right) => left.name.localeCompare(right.name))
    if (!groups.some((group) => group.id === prefs.selected)) {
      prefs.selected = groups[0] ? groups[0].id : ''
      writePrefs(prefs)
    }
    if (!guildSelected) {
      guildSelected = readGuildSelected()
    }
    if (!guilds.some((guild) => guild.id === guildSelected)) {
      writeGuildSelected(guilds[0] ? guilds[0].id : '')
    }
  }

  async function loadGuildSheets() {
    if (!guildSelected) {
      guildSheets = []
      return
    }
    const rows = await api(
      '/rest/v1/sheets?static_id=eq.' + encodeURIComponent(guildSelected)
      + '&select=character_id,name,class,level,rank,wearing,marks,updated_at&order=name.asc',
      { headers: roomHeaders() },
    )
    guildSheets = Array.isArray(rows) ? rows : []
  }

  async function deleteGroup(id) {
    await api('/rest/v1/rpc/delete_group', {
      method: 'POST',
      headers: roomHeaders(),
      body: JSON.stringify({ p_static_id: id }),
    })
  }

  function deleteButton(label, id, kind) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'static-delete'
    button.textContent = 'Delete'
    button.addEventListener('click', () => {
      if (!window.confirm('Delete ' + kind + ' "' + label + '"?')) {
        return
      }
      setStatus('Deleting ' + label + '…')
      deleteGroup(id).then(() => {
        if (kind === 'guild' && guildSelected === id) {
          writeGuildSelected('')
          guildDraft = { name: '', class: '', level: '', rank: 'Member', needs: '', editing: '' }
        }
        if (kind === 'static' && prefs.selected === id) {
          prefs.selected = ''
          writePrefs(prefs)
        }
        setStatus(label + ' deleted.')
        return refresh()
      }).catch((error) => setStatus(error.message))
    })
    return button
  }

  async function createGuild(name) {
    let lastError = null
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = newGuildCode()
      try {
        const created = await api('/rest/v1/statics', {
          method: 'POST',
          headers: roomHeaders('return=representation'),
          body: JSON.stringify({ name: 'G|' + code + '|' + name }),
        })
        const row = Array.isArray(created) ? created[0] : created
        if (row && row.id) {
          writeGuildSelected(row.id)
        }
        return
      } catch (error) {
        lastError = error
        if (!/duplicate key/i.test(error.message)) {
          throw error
        }
      }
    }
    throw lastError || new Error('Could not make an invite code.')
  }

  function joinGuild(code) {
    const want = String(code || '').trim().toUpperCase()
    const found = guilds.find((guild) => guild.code === want)
    if (!found) {
      return false
    }
    writeGuildSelected(found.id)
    return true
  }

  function needLabel(id) {
    const item = itemIndex[String(id)]
    return item && item.n ? item.n : String(id)
  }

  function needKey(text) {
    const want = String(text || '').trim()
    if (!want) {
      return ''
    }
    const lower = want.toLowerCase()
    for (const [id, item] of Object.entries(itemIndex)) {
      if (item && item.n && item.n.toLowerCase() === lower) {
        return String(id)
      }
    }
    return want.slice(0, 80)
  }

  function needLines(text) {
    return String(text || '').split(/[\n,]/).map((line) => line.trim()).filter(Boolean)
  }

  function sheetNeeds(sheet) {
    return Object.entries(sheet.marks || {})
      .filter((entry) => entry[1] === 'want')
      .map((entry) => needLabel(entry[0]))
  }

  function guildInviteLink(code) {
    const url = new URL(location.href)
    url.searchParams.set('join', code)
    url.hash = 'guild'
    return url.toString()
  }

  function guildBusy() {
    const active = document.activeElement
    if (!active || typeof active.closest !== 'function') {
      return false
    }
    if (!active.closest('#panel-guild')) {
      return false
    }
    const tag = active.tagName
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
  }

  function paintGuildList() {
    const list = document.querySelector('.guild-list')
    if (!list) {
      return
    }
    list.replaceChildren()
    if (guilds.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'static-empty'
      empty.textContent = 'No guilds yet. Create one and share the invite code.'
      list.append(empty)
      return
    }
    for (const guild of guilds) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'static-pick'
      button.setAttribute('aria-pressed', guild.id === guildSelected ? 'true' : 'false')
      button.textContent = guild.name
      button.addEventListener('click', () => {
        writeGuildSelected(guild.id)
        guildDraft = { name: '', class: '', level: '', rank: 'Member', needs: '', editing: '' }
        setStatus('')
        refresh().catch((error) => setStatus(error.message))
      })
      list.append(button)
    }
  }

  function paintGuild() {
    paintGuildList()
    const panel = document.getElementById('panel-guild')
    if (!panel) {
      return
    }
    panel.replaceChildren()
    const guild = guilds.find((row) => row.id === guildSelected)
    const title = document.createElement('h1')
    title.textContent = guild ? guild.name : 'Guild'
    panel.append(title)
    if (guild) {
      panel.append(deleteButton(guild.name, guild.id, 'guild'))
    }
    if (!guild) {
      const note = document.createElement('p')
      note.className = 'static-note'
      note.textContent = 'Create a guild, or join one with an invite code. Anyone with the code can add a character.'
      panel.append(note)
      return
    }

    const kicker = document.createElement('p')
    kicker.className = 'static-kicker'
    kicker.textContent = 'Invite code'
    const code = document.createElement('p')
    code.className = 'guild-code'
    code.textContent = guild.code
    const invite = document.createElement('div')
    invite.className = 'guild-invite'
    const copyCode = document.createElement('button')
    copyCode.type = 'button'
    copyCode.textContent = 'Copy code'
    copyCode.addEventListener('click', () => {
      navigator.clipboard.writeText(guild.code).then(() => {
        setStatus('Invite code copied.')
      }).catch(() => {
        setStatus(guild.code)
      })
    })
    const copyLink = document.createElement('button')
    copyLink.type = 'button'
    copyLink.textContent = 'Copy invite link'
    copyLink.addEventListener('click', () => {
      const href = guildInviteLink(guild.code)
      navigator.clipboard.writeText(href).then(() => {
        setStatus('Invite link copied.')
      }).catch(() => {
        setStatus(href)
      })
    })
    invite.append(copyCode, copyLink)
    const hint = document.createElement('p')
    hint.className = 'static-note'
    hint.textContent = 'Send the code. Anyone who joins can add a character.'
    panel.append(kicker, code, invite, hint)

    const form = document.createElement('form')
    form.className = 'guild-form'
    const nameLabel = document.createElement('label')
    nameLabel.textContent = 'Character'
    const nameInput = document.createElement('input')
    nameInput.name = 'name'
    nameInput.maxLength = 32
    nameInput.required = true
    nameInput.value = guildDraft.name
    nameLabel.append(nameInput)

    const classLabel = document.createElement('label')
    classLabel.textContent = 'Class'
    const classSelect = document.createElement('select')
    classSelect.name = 'class'
    classSelect.required = true
    const blank = document.createElement('option')
    blank.value = ''
    blank.textContent = 'Class'
    classSelect.append(blank)
    for (const [codeKey, label] of Object.entries(className).sort((left, right) => left[1].localeCompare(right[1]))) {
      const option = document.createElement('option')
      option.value = codeKey
      option.textContent = label
      classSelect.append(option)
    }
    classSelect.value = guildDraft.class
    classLabel.append(classSelect)

    const levelLabel = document.createElement('label')
    levelLabel.textContent = 'Level'
    const levelInput = document.createElement('input')
    levelInput.name = 'level'
    levelInput.type = 'number'
    levelInput.min = '1'
    levelInput.max = '60'
    levelInput.step = '1'
    levelInput.required = true
    levelInput.value = guildDraft.level
    levelLabel.append(levelInput)

    const rankLabel = document.createElement('label')
    rankLabel.textContent = 'Rank'
    const rankSelect = document.createElement('select')
    rankSelect.name = 'rank'
    rankSelect.required = true
    for (const rank of guildRanks) {
      const option = document.createElement('option')
      option.value = rank
      option.textContent = rank
      rankSelect.append(option)
    }
    rankSelect.value = guildRanks.includes(guildDraft.rank) ? guildDraft.rank : 'Member'
    rankLabel.append(rankSelect)

    const needsLabel = document.createElement('label')
    needsLabel.textContent = 'Needs, one item per line'
    const needsInput = document.createElement('textarea')
    needsInput.name = 'needs'
    needsInput.value = guildDraft.needs
    needsLabel.append(needsInput)

    const rememberDraft = () => {
      guildDraft = {
        name: nameInput.value,
        class: classSelect.value,
        level: levelInput.value,
        rank: rankSelect.value,
        needs: needsInput.value,
        editing: guildDraft.editing,
      }
    }
    nameInput.addEventListener('input', rememberDraft)
    classSelect.addEventListener('change', rememberDraft)
    levelInput.addEventListener('input', rememberDraft)
    rankSelect.addEventListener('change', rememberDraft)
    needsInput.addEventListener('input', rememberDraft)

    const actions = document.createElement('div')
    actions.className = 'guild-form-actions'
    const save = document.createElement('button')
    save.type = 'submit'
    save.textContent = guildDraft.editing ? 'Save character' : 'Add character'
    actions.append(save)
    if (guildDraft.editing) {
      const cancel = document.createElement('button')
      cancel.type = 'button'
      cancel.textContent = 'Cancel'
      cancel.addEventListener('click', () => {
        guildDraft = { name: '', class: '', level: '', rank: 'Member', needs: '', editing: '' }
        paintGuild()
      })
      actions.append(cancel)
    }
    form.append(nameLabel, classLabel, levelLabel, rankLabel, needsLabel, actions)
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      rememberDraft()
      const name = guildDraft.name.trim()
      const level = Math.trunc(Number(guildDraft.level))
      if (name.length < 2) {
        setStatus('Use at least 2 characters for the name.')
        return
      }
      if (!guildDraft.class) {
        setStatus('Pick a class.')
        return
      }
      if (!(level >= 1 && level <= 60)) {
        setStatus('Level needs to be from 1 to 60.')
        return
      }
      if (!guildRanks.includes(guildDraft.rank)) {
        setStatus('Pick a rank.')
        return
      }
      const guildId = guild.id
      const editing = guildDraft.editing
      setStatus(editing ? 'Saving ' + name + '…' : 'Adding ' + name + '…')
      loadItems().then(() => {
        const marks = {}
        for (const line of needLines(guildDraft.needs)) {
          const key = needKey(line)
          if (key) {
            marks[key] = 'want'
          }
        }
        const characterId = editing || crypto.randomUUID()
        return api('/rest/v1/rpc/publish_sheet', {
          method: 'POST',
          headers: roomHeaders(),
          body: JSON.stringify({
            p_static_id: guildId,
            p_character_id: characterId,
            p_name: name,
            p_class: guildDraft.class,
            p_level: level,
            p_wearing: {},
            p_marks: marks,
            p_secret: secretFor(characterId),
            p_rank: guildDraft.rank,
          }),
        }).then(() => {
          rememberGuildChar(guildId, characterId)
          guildDraft = { name: '', class: '', level: '', rank: 'Member', needs: '', editing: '' }
          if (document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur()
          }
          setStatus(name + ' is on this guild.')
          return refresh()
        })
      }).catch((error) => {
        const owned = /owned by someone else/i.test(error.message)
        setStatus(owned ? 'That character was added from another browser.' : error.message)
      })
    })
    panel.append(form)

    const needsBlock = document.createElement('section')
    needsBlock.className = 'guild-needs'
    const needsTitle = document.createElement('h2')
    needsTitle.textContent = 'Who needs what'
    needsBlock.append(needsTitle)
    const byNeed = new Map()
    for (const sheet of guildSheets) {
      for (const label of sheetNeeds(sheet)) {
        const key = label.toLowerCase()
        let row = byNeed.get(key)
        if (!row) {
          row = { label, who: [] }
          byNeed.set(key, row)
        }
        if (!row.who.includes(sheet.name)) {
          row.who.push(sheet.name)
        }
      }
    }
    const needRows = [...byNeed.values()].sort((left, right) => right.who.length - left.who.length || left.label.localeCompare(right.label))
    if (needRows.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'static-note'
      empty.textContent = 'Needs show up here after someone adds a character.'
      needsBlock.append(empty)
    } else {
      for (const row of needRows) {
        const line = document.createElement('p')
        line.textContent = row.label + ' — ' + row.who.join(', ')
        needsBlock.append(line)
      }
    }
    panel.append(needsBlock)

    const rosterTitle = document.createElement('h2')
    rosterTitle.textContent = 'Roster'
    panel.append(rosterTitle)
    if (guildSheets.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'static-empty'
      empty.textContent = 'No characters on this guild yet.'
      panel.append(empty)
      return
    }
    const owned = new Set(ownedGuildChars(guild.id))
    const wrap = document.createElement('div')
    wrap.className = 'guild-table-wrap'
    const table = document.createElement('table')
    table.className = 'guild-table'
    const head = document.createElement('thead')
    const headRow = document.createElement('tr')
    for (const label of ['Name', 'Level', 'Class', 'Rank', 'Needs']) {
      const cell = document.createElement('th')
      cell.textContent = label
      headRow.append(cell)
    }
    head.append(headRow)
    const body = document.createElement('tbody')
    const ordered = [...guildSheets].sort((left, right) => {
      const leftRank = guildRanks.includes(left.rank) ? guildRanks.indexOf(left.rank) : guildRanks.length
      const rightRank = guildRanks.includes(right.rank) ? guildRanks.indexOf(right.rank) : guildRanks.length
      return (leftRank - rightRank)
        || (Math.trunc(Number(right.level) || 0) - Math.trunc(Number(left.level) || 0))
        || String(left.name || '').localeCompare(String(right.name || ''))
    })
    for (const sheet of ordered) {
      const row = document.createElement('tr')
      row.classList.toggle('is-member', sheet.rank === 'Member')
      const name = document.createElement('td')
      name.textContent = sheet.name
      const level = document.createElement('td')
      level.textContent = String(sheet.level)
      const named = document.createElement('td')
      named.textContent = className[sheet.class] || sheet.class || ''
      const rank = document.createElement('td')
      rank.className = 'guild-rank'
      rank.textContent = sheet.rank || ''
      const needs = document.createElement('td')
      const need = document.createElement('p')
      need.className = 'guild-need'
      const wanted = sheetNeeds(sheet)
      need.textContent = wanted.length ? wanted.join(', ') : ''
      needs.append(need)
      if (owned.has(sheet.character_id)) {
        const edit = document.createElement('button')
        edit.type = 'button'
        edit.className = 'static-copy'
        edit.textContent = 'Edit'
        edit.addEventListener('click', () => {
          guildDraft = {
            name: sheet.name || '',
            class: sheet.class || '',
            level: String(sheet.level || ''),
            rank: guildRanks.includes(sheet.rank) ? sheet.rank : 'Member',
            needs: wanted.join('\n'),
            editing: sheet.character_id,
          }
          paintGuild()
          const field = document.querySelector('#panel-guild input[name="name"]')
          if (field) {
            field.focus()
          }
        })
        needs.append(edit)
      }
      row.append(name, level, named, rank, needs)
      body.append(row)
    }
    table.append(head, body)
    wrap.append(table)
    panel.append(wrap)
  }

  async function loadSheets() {
    if (!prefs.selected) {
      sheets = []
      return
    }
    const rows = await api(
      '/rest/v1/sheets?static_id=eq.' + encodeURIComponent(prefs.selected)
      + '&select=character_id,name,class,level,wearing,marks,updated_at&order=name.asc',
      { headers: roomHeaders() },
    )
    sheets = Array.isArray(rows) ? rows : []
  }

  async function loadItems() {
    if (Object.keys(itemIndex).length > 0) {
      return
    }
    try {
      const response = await fetch('item-names.json')
      if (!response.ok) {
        return
      }
      const json = await response.json()
      if (json && typeof json === 'object' && !Array.isArray(json)) {
        itemIndex = json
      }
    } catch {
      /* Item names stay as ids when the catalog cannot be read. */
    }
    if (Object.keys(classWeights).length > 0) {
      return
    }
    try {
      const weights = await fetch('class-weights.json')
      if (!weights.ok) {
        return
      }
      const parsed = await weights.json()
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        classWeights = parsed
      }
    } catch {
      /* Scores stay at zero when the class weights cannot be read. */
    }
  }

  async function createGroup(name) {
    const created = await api('/rest/v1/statics', {
      method: 'POST',
      headers: roomHeaders('return=representation'),
      body: JSON.stringify({ name }),
    })
    const row = Array.isArray(created) ? created[0] : created
    if (row && row.id) {
      prefs.selected = row.id
      writePrefs(prefs)
    }
  }

  async function publishCharacter(groupId, character) {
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
    await api('/rest/v1/rpc/publish_sheet', {
      method: 'POST',
      headers: roomHeaders(),
      body: JSON.stringify({
        p_static_id: groupId,
        p_character_id: character.id,
        p_name: character.name,
        p_class: character.class,
        p_level: Number(character.level) || 1,
        p_wearing: wearing,
        p_marks: marks,
        p_secret: secretFor(character.id),
      }),
    })
  }

  function campsFor(byId) {
    const rows = new Map()
    for (const sheet of sheets) {
      for (const [id, mark] of Object.entries(sheet.marks || {})) {
        if (mark !== 'want') {
          continue
        }
        const item = itemOf(byId, id)
        const drops = item && Array.isArray(item.z) ? item.z : []
        for (const drop of drops) {
          if (!drop || !drop[0]) {
            continue
          }
          const key = drop[0] + '|' + (drop[1] || '')
          let row = rows.get(key)
          if (!row) {
            row = { npc: drop[0], zone: drop[1] || '', who: new Map() }
            rows.set(key, row)
          }
          const items = row.who.get(sheet.name) || []
          const label = itemLabel(byId, id)
          if (!items.includes(label)) {
            items.push(label)
          }
          row.who.set(sheet.name, items)
        }
      }
    }
    return [...rows.values()].sort((left, right) => (right.who.size - left.who.size) || left.npc.localeCompare(right.npc))
  }

  function paintList(root) {
    const list = root.querySelector('.static-list')
    list.replaceChildren()
    if (groups.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'static-empty'
      empty.textContent = 'No statics yet. Create one and anyone in the community can open it from this list.'
      list.append(empty)
      return
    }
    for (const group of groups) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'static-pick'
      button.setAttribute('aria-pressed', group.id === prefs.selected ? 'true' : 'false')
      button.textContent = group.name
      button.addEventListener('click', () => {
        prefs.selected = group.id
        writePrefs(prefs)
        setStatus('')
        refresh().catch((error) => setStatus(error.message))
      })
      list.append(button)
    }
  }

  function viewId(characters) {
    const snap = localSnapshot()
    const fromSnap = snap && typeof snap.view === 'string' ? snap.view : ''
    const bridge = liveBridge()
    let fromBridge = ''
    if (!fromSnap && bridge && typeof bridge.view === 'function') {
      try {
        fromBridge = bridge.view()
      } catch {
        fromBridge = ''
      }
    }
    let saved = ''
    try {
      saved = localStorage.getItem('mm-static-view') || ''
    } catch {
      saved = ''
    }
    const id = fromSnap || (typeof fromBridge === 'string' ? fromBridge : '') || saved
    if (characters.some((row) => row.id === id)) {
      return id
    }
    return characters[0] ? characters[0].id : ''
  }

  function chooseCharacter(id) {
    try {
      localStorage.setItem('mm-static-view', id)
    } catch {
      /* private mode */
    }
    if (localSnapshot()) {
      askSkin({ type: 'view', id })
      return
    }
    const bridge = liveBridge()
    if (bridge && typeof bridge.choose === 'function') {
      try {
        bridge.choose(id)
      } catch {
        /* the page still remembers the pick locally */
      }
    }
  }

  function paintPeople(root) {
    const box = root.querySelector('.static-people')
    if (!box) {
      return
    }
    box.replaceChildren()
    const { characters } = localRoster()
    const label = document.createElement('p')
    label.className = 'static-kicker'
    label.textContent = 'Your characters'
    box.append(label)
    if (characters.length === 0) {
      const note = document.createElement('p')
      note.className = 'static-note'
      note.textContent = localSnapshot()
        ? 'Open Arcane Ledger in this browser. This page reads that save, including the characters already stored there.'
        : 'Install the wiki skin, then open Arcane Ledger once. This page reads the save on this computer.'
      box.append(note)
      return
    }
    const bar = document.createElement('div')
    bar.className = 'static-bar'
    bar.setAttribute('role', 'group')
    bar.setAttribute('aria-label', 'Your characters')
    const active = viewId(characters)
    for (const character of characters) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'static-char'
      button.setAttribute('aria-pressed', character.id === active ? 'true' : 'false')
      const named = className[character.class] || character.class || ''
      button.textContent = named
        ? (character.name + ' · ' + named + ' ' + character.level)
        : (character.name + ' · ' + character.level)
      button.addEventListener('click', () => {
        chooseCharacter(character.id)
        paint(root)
      })
      bar.append(button)
    }
    box.append(bar)
    const opens = document.createElement('p')
    opens.className = 'static-side-links'
    for (const character of characters) {
      const link = document.createElement('a')
      link.href = shareUrl(character)
      link.target = '_blank'
      link.rel = 'noreferrer'
      link.textContent = 'Open ' + character.name
      opens.append(link)
    }
    box.append(opens)
    const group = groups.find((row) => row.id === prefs.selected)
    if (!group) {
      const note = document.createElement('p')
      note.className = 'static-note'
      note.textContent = 'Open a static to choose which of these characters publish into it.'
      box.append(note)
      return
    }
    const mine = new Set(publishingIds(group.id))
    const publish = document.createElement('div')
    publish.className = 'static-bar'
    publish.setAttribute('aria-label', 'Publish into ' + group.name)
    for (const character of characters) {
      const on = mine.has(character.id)
      const button = document.createElement('button')
      button.type = 'button'
      button.className = on ? 'static-char static-on' : 'static-char'
      button.textContent = on ? ('Publishing ' + character.name) : ('Publish ' + character.name)
      button.addEventListener('click', () => {
        togglePublish(group.id, character).catch((error) => setStatus(error.message))
      })
      publish.append(button)
    }
    const note = document.createElement('p')
    note.className = 'static-note'
    note.textContent = 'Publishing keeps the worn gear and the have/want marks. An Arcane save pushes every character you are publishing.'
    box.append(publish, note)
  }

  function paintSheets(panel, byId) {
    if (sheets.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'static-empty'
      empty.textContent = 'No sheets in this static yet.'
      panel.append(empty)
      return
    }
    const cast = document.createElement('div')
    cast.className = 'static-cast'
    for (const sheet of sheets) {
      const card = document.createElement('article')
      card.className = 'static-card'
      const title = document.createElement('h2')
      const named = className[sheet.class] || sheet.class
      const nameLink = document.createElement('a')
      nameLink.href = shareUrl(sheet)
      nameLink.target = '_blank'
      nameLink.rel = 'noreferrer'
      nameLink.textContent = sheet.name
      title.append(nameLink, document.createTextNode(' · ' + named + ' ' + sheet.level))
      card.append(title, sheetActions(sheet))
      const when = whenLabel(sheet.updated_at)
      if (when) {
        const time = document.createElement('p')
        time.className = 'static-when'
        time.textContent = 'Updated ' + when
        card.append(time)
      }
      card.append(paintDoll(sheet.wearing, byId, sheet.class))
      const wants = Object.entries(sheet.marks || {}).filter((entry) => entry[1] === 'want')
      const haves = Object.entries(sheet.marks || {}).filter((entry) => entry[1] === 'have')
      if (wants.length > 0 || haves.length > 0) {
        const marks = document.createElement('div')
        marks.className = 'static-marks'
        if (wants.length > 0) {
          const wantLabel = document.createElement('p')
          wantLabel.className = 'static-kicker static-want'
          wantLabel.textContent = 'Wants'
          marks.append(wantLabel)
          const row = document.createElement('div')
          row.className = 'static-links'
          for (const [id] of wants) {
            row.append(itemLink(id, itemLabel(byId, id)))
          }
          marks.append(row)
        }
        if (haves.length > 0) {
          const haveLabel = document.createElement('p')
          haveLabel.className = 'static-kicker static-have'
          haveLabel.textContent = 'Haves'
          marks.append(haveLabel)
          const row = document.createElement('div')
          row.className = 'static-links'
          for (const [id] of haves) {
            row.append(itemLink(id, itemLabel(byId, id)))
          }
          marks.append(row)
        }
        card.append(marks)
      }
      cast.append(card)
    }
    panel.append(cast)
  }

  function paintCamps(panel, byId) {
    const camps = campsFor(byId).slice(0, 12)
    const block = document.createElement('section')
    block.className = 'static-camps'
    const title = document.createElement('h2')
    title.textContent = 'Camps'
    block.append(title)
    if (camps.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'static-note'
      empty.textContent = 'Want marks with a known drop show up here, ranked by how many people in the static want something from that camp.'
      block.append(empty)
      panel.append(block)
      return
    }
    for (const camp of camps) {
      const row = document.createElement('p')
      const where = camp.zone ? (camp.npc + ' · ' + camp.zone) : camp.npc
      const who = [...camp.who.keys()].join(', ')
      row.textContent = where + ' — ' + camp.who.size + (camp.who.size === 1 ? ' person: ' : ' people: ') + who
      block.append(row)
    }
    panel.append(block)
  }

  function yourLevel() {
    const { characters } = localRoster()
    const id = viewId(characters)
    const row = characters.find((person) => person.id === id)
    return row ? Math.trunc(Number(row.level) || 0) : 0
  }

  function minPartyXpLevel(highest) {
    const top = Math.trunc(Number(highest) || 0)
    if (top < 1) {
      return 0
    }
    if (top <= 15) {
      return Math.max(1, top - 5)
    }
    return Math.ceil((top * 2) / 3)
  }

  function maxPartyXpLevel(lowest) {
    const bottom = Math.trunc(Number(lowest) || 0)
    if (bottom < 1) {
      return 0
    }
    if (bottom <= 10) {
      return bottom + 5
    }
    return Math.floor((bottom * 3) / 2)
  }

  function partyXpEligible(level, highest) {
    const mine = Math.trunc(Number(level) || 0)
    const top = Math.trunc(Number(highest) || 0)
    if (mine < 1 || top < 1) {
      return false
    }
    return mine >= minPartyXpLevel(top)
  }

  const pvpBrackets = [
    { min: 4, max: 9, spread: 2 },
    { min: 10, max: 19, spread: 4 },
    { min: 20, max: 29, spread: 6 },
    { min: 30, max: 39, spread: 8 },
    { min: 40, max: 60, spread: 10 },
  ]

  function pvpSpread(level) {
    const value = Math.trunc(Number(level) || 0)
    const bracket = pvpBrackets.find((row) => value >= row.min && value <= row.max)
    return bracket ? bracket.spread : 0
  }

  function pvpRange(level) {
    const value = Math.trunc(Number(level) || 0)
    const spread = pvpSpread(value)
    if (!spread) {
      return null
    }
    let low = value
    for (let candidate = 4; candidate < value; candidate += 1) {
      if (value - candidate <= pvpSpread(candidate)) {
        low = candidate
        break
      }
    }
    return { low, high: Math.min(60, value + spread), spread }
  }

  function suggestedLevels() {
    const yours = yourLevel()
    const levels = sheets.map((sheet) => Math.trunc(Number(sheet.level) || 0)).filter((level) => level > 0)
    if (levels.length) {
      return { low: String(Math.min(...levels)), high: String(Math.max(...levels)), yours }
    }
    if (yours > 0) {
      return { low: String(yours), high: String(yours), yours }
    }
    return { low: '', high: '', yours }
  }

  function mathText(value) {
    return Number.isInteger(value) ? String(value) : value.toFixed(2)
  }

  function partyChatLine(lowest, highest, floor, ceiling, lead) {
    const floorRaw = highest <= 15 ? floor : (highest * 2) / 3
    const floorShown = mathText(floorRaw)
    const floorMath = highest <= 15
      ? (highest + ' - 5 = ' + floor)
      : (highest + ' x 2/3 = ' + floorShown + (floorShown === String(floor) ? '' : ', so ' + floor))
    const ceilingRaw = lowest <= 10 ? ceiling : (lowest * 3) / 2
    const ceilingShown = mathText(ceilingRaw)
    const ceilingMath = lowest <= 10
      ? (lowest + ' + 5 = ' + ceiling)
      : (lowest + ' x 1.5 = ' + ceilingShown + (ceilingShown === String(ceiling) ? '' : ', so ' + ceiling))
    return [
      lead,
      'With a ' + highest + ': need ' + floor + '+ (' + floorMath + ')',
      'With a ' + lowest + ': up to ' + ceiling + ' (' + ceilingMath + ')',
    ].join('\n')
  }

  function paintLevels(root) {
    const box = root.querySelector('.static-levels')
    if (!box) {
      return
    }
    const suggested = suggestedLevels()
    const lowInput = box.querySelector('.level-low')
    const highInput = box.querySelector('.level-high')
    if (lowInput && document.activeElement !== lowInput && !levelLowTouched) {
      lowInput.value = suggested.low
    }
    if (highInput && document.activeElement !== highInput && !levelHighTouched) {
      highInput.value = suggested.high
    }
    const yours = suggested.yours
    const youLine = box.querySelector('.level-you')
    youLine.textContent = yours > 0
      ? ('Your level ' + yours)
      : 'Uses the levels in this static. Type a party if you want a different band.'
    const lowest = Math.trunc(Number(lowInput && lowInput.value) || 0)
    const highest = Math.trunc(Number(highInput && highInput.value) || 0)
    const out = box.querySelector('.level-out')
    out.replaceChildren()
    for (const row of box.querySelectorAll('.level-brackets tbody tr')) {
      const min = Number(row.dataset.min)
      const max = Number(row.dataset.max)
      row.classList.toggle('is-you', yours >= min && yours <= max)
    }
    const pvp = box.querySelector('.level-pvp')
    const fight = yours > 0 ? pvpRange(yours) : null
    if (fight) {
      pvp.textContent = 'At ' + yours + ' you can fight ' + fight.low + '–' + fight.high + '. Your own bracket is ±' + fight.spread + '; a lower player’s tighter bracket is what cuts the bottom off.'
    } else if (yours > 0) {
      pvp.textContent = 'Below 4 you are out of PvP range.'
    } else {
      pvp.textContent = ''
    }
    if (lowest < 1 || highest < 1) {
      return
    }
    const floor = minPartyXpLevel(highest)
    const ceiling = maxPartyXpLevel(lowest)
    const floorMath = highest <= 15
      ? (highest + ' − 5 = ' + floor)
      : (highest + ' × ⅔ = ' + ((highest * 2) / 3).toFixed(2) + ' → ' + floor)
    const ceilingMath = lowest <= 10
      ? (lowest + ' + 5 = ' + ceiling)
      : (lowest + ' × 1½ = ' + ((lowest * 3) / 2).toFixed(2) + ' → ' + ceiling)
    const range = document.createElement('div')
    range.className = 'level-range'
    range.setAttribute('role', 'group')
    range.setAttribute('aria-label', 'Party band')
    for (const stat of [
      ['Need at least', String(floor), floorMath, 'from top ' + highest],
      ['Top can be', String(ceiling), ceilingMath, 'from low ' + lowest],
    ]) {
      const block = document.createElement('div')
      const label = document.createElement('p')
      label.className = 'static-kicker'
      label.textContent = stat[0]
      const value = document.createElement('p')
      value.className = 'level-value'
      value.textContent = stat[1]
      const formula = document.createElement('p')
      formula.className = 'static-note'
      formula.textContent = stat[2]
      const note = document.createElement('p')
      note.className = 'static-note'
      note.textContent = stat[3]
      block.append(label, value, formula, note)
      range.append(block)
    }
    const youIn = yours > 0 && partyXpEligible(yours, highest)
    const lowIn = partyXpEligible(lowest, highest)
    const bandOk = highest <= ceiling && lowest >= floor
    const knownYou = yours > 0
    const good = bandOk && lowIn && (!knownYou || youIn)
    const result = document.createElement('div')
    result.className = good ? 'level-result is-in' : 'level-result is-out'
    const verdict = document.createElement('p')
    verdict.className = 'level-verdict'
    const detail = document.createElement('p')
    detail.className = 'static-note'
    if (good) {
      verdict.textContent = 'Band works'
      detail.textContent = 'Everyone from ' + floor + ' to ' + highest + ' is in' + (knownYou ? ' · you get a cut' : '')
    } else if (!bandOk) {
      verdict.textContent = 'Band broken'
      detail.textContent = lowest < floor
        ? ('Low ' + lowest + ' is under the floor for top ' + highest + ' (' + floor + '+)')
        : ('Top ' + highest + ' is above what low ' + lowest + ' can pull (' + ceiling + ')')
    } else if (knownYou && !youIn) {
      verdict.textContent = 'You’re out'
      detail.textContent = 'Need ' + floor + '+ for top ' + highest
    } else {
      verdict.textContent = 'Lowest is out'
      detail.textContent = lowest + ' is under ' + floor + '+ for top ' + highest
    }
    result.append(verdict, detail)
    let lead = 'No. ' + lowest + ' is too low for ' + highest
    if (good) {
      lead = lowest === highest
        ? ('Yes. Level ' + lowest + ' can share XP')
        : ('Yes. ' + lowest + ' and ' + highest + ' can share XP')
    } else if (!bandOk && lowest >= floor) {
      lead = 'No. ' + highest + ' is too high for ' + lowest
    } else if (bandOk && knownYou && !youIn) {
      lead = 'Yes for ' + lowest + '-' + highest + '. You need ' + floor + '+'
    }
    const line = partyChatLine(lowest, highest, floor, ceiling, lead)
    const copyRow = document.createElement('div')
    copyRow.className = 'level-copy'
    const copy = document.createElement('button')
    copy.type = 'button'
    copy.textContent = 'Copy for chat'
    const copied = document.createElement('p')
    copied.className = 'static-note'
    copied.setAttribute('role', 'status')
    const preview = document.createElement('div')
    preview.className = 'static-note level-chat'
    for (const row of line.split('\n')) {
      const item = document.createElement('p')
      item.textContent = row
      preview.append(item)
    }
    copy.addEventListener('click', () => {
      navigator.clipboard.writeText(line).then(() => {
        copied.textContent = 'Copied'
      }).catch(() => {
        copied.textContent = 'Copy failed'
      })
    })
    copyRow.append(copy, copied, preview)
    out.append(range, result, copyRow)
  }

  function paint(root) {
    paintList(root)
    paintPeople(root)
    paintLevels(root)
    if (!guildBusy()) {
      paintGuild()
    }
    const panel = root.querySelector('.static-detail')
    panel.replaceChildren()
    const group = groups.find((row) => row.id === prefs.selected)
    const title = document.createElement('h1')
    title.textContent = group ? group.name : 'Statics'
    panel.append(title)
    if (group) {
      panel.append(deleteButton(group.name, group.id, 'static'))
    }
    if (!group) {
      const note = document.createElement('p')
      note.className = 'static-note'
      note.textContent = 'Create a static for a group. The list is every static in the community, and you can publish into more than one.'
      panel.append(note)
      return
    }
    const { byId } = localRoster()
    paintSheets(panel, byId)
    paintCamps(panel, byId)
    const node = document.querySelector('.static-status')
    if (node) {
      node.textContent = status
    }
  }

  async function togglePublish(groupId, character) {
    const current = publishingIds(groupId)
    const on = current.includes(character.id)
    const nextIds = on ? current.filter((id) => id !== character.id) : [...current, character.id]
    const next = {
      selected: prefs.selected,
      publish: { ...prefs.publish, [groupId]: nextIds },
    }
    writePrefs(next)
    if (!on) {
      setStatus('Publishing ' + character.name + '…')
      await publishCharacter(groupId, character)
      setStatus(character.name + ' is on this static.')
      await loadSheets()
    } else {
      setStatus(character.name + ' will no longer push to this static. The last sheet stays until you publish again.')
    }
    paint(document.getElementById('statics'))
  }

  async function refresh() {
    prefs = readPrefs()
    await loadGroups()
    await loadSheets()
    await loadGuildSheets()
    paint(document.getElementById('statics'))
  }

  function savedTab() {
    if (location.hash === '#levels') {
      return 'levels'
    }
    if (location.hash === '#guild' || location.hash.startsWith('#guild/') || new URLSearchParams(location.search).get('join')) {
      return 'guild'
    }
    try {
      const saved = localStorage.getItem('mm-statics-tab')
      if (saved === 'levels' || saved === 'guild') {
        return saved
      }
      return 'statics'
    } catch {
      return 'statics'
    }
  }

  function showTab(tab) {
    const root = document.getElementById('statics')
    const levels = tab === 'levels'
    const guild = tab === 'guild'
    root.classList.toggle('is-levels', levels)
    root.classList.toggle('is-guild', guild)
    document.getElementById('tab-statics').setAttribute('aria-selected', !levels && !guild ? 'true' : 'false')
    document.getElementById('tab-levels').setAttribute('aria-selected', levels ? 'true' : 'false')
    document.getElementById('tab-guild').setAttribute('aria-selected', guild ? 'true' : 'false')
    document.querySelector('.static-people').hidden = levels || guild
    document.getElementById('panel-statics').hidden = levels || guild
    document.getElementById('panel-levels').hidden = !levels
    document.getElementById('panel-guild').hidden = !guild
    const staticSide = document.querySelector('.static-side-statics')
    const guildSide = document.querySelector('.static-side-guilds')
    if (staticSide) {
      staticSide.hidden = guild
    }
    if (guildSide) {
      guildSide.hidden = !guild
    }
    try {
      localStorage.setItem('mm-statics-tab', guild ? 'guild' : levels ? 'levels' : 'statics')
    } catch {
      /* The tab still changes for this visit. */
    }
    const next = guild ? '#guild' : levels ? '#levels' : '#statics'
    const keepJoin = guild && new URLSearchParams(location.search).get('join')
    const hashOk = location.hash === next || (guild && location.hash.startsWith('#guild/'))
    if (!hashOk || (location.search && !keepJoin)) {
      history.replaceState(null, '', (keepJoin ? location.search : '') + next)
    }
  }

  function mount() {
    const root = document.getElementById('statics')
    if (!root) {
      return
    }
    const form = root.querySelector('.static-create')
    for (const button of root.querySelectorAll('.page-tabs button')) {
      button.addEventListener('click', () => {
        const tab = button.dataset.tab
        showTab(tab === 'levels' || tab === 'guild' ? tab : 'statics')
        paint(root)
      })
    }
    showTab(savedTab())
    const lowInput = root.querySelector('.level-low')
    const highInput = root.querySelector('.level-high')
    const remembered = savedPartyLevels()
    if (remembered) {
      lowInput.value = remembered.low
      highInput.value = remembered.high
      levelLowTouched = true
      levelHighTouched = true
    }
    lowInput.addEventListener('input', () => {
      levelLowTouched = true
      rememberPartyLevels(lowInput.value, highInput.value)
      paintLevels(root)
    })
    highInput.addEventListener('input', () => {
      levelHighTouched = true
      rememberPartyLevels(lowInput.value, highInput.value)
      paintLevels(root)
    })
    const guildCreate = root.querySelector('.guild-create')
    const guildJoin = root.querySelector('.guild-join')
    guildCreate.addEventListener('submit', (event) => {
      event.preventDefault()
      const input = guildCreate.querySelector('input')
      const name = input.value.trim()
      if (name.length < 2) {
        setStatus('Use at least 2 characters.')
        return
      }
      if (name.includes('|')) {
        setStatus('Leave the | out of the guild name.')
        return
      }
      createGuild(name).then(() => {
        input.value = ''
        guildDraft = { name: '', class: '', level: '', rank: 'Member', needs: '', editing: '' }
        setStatus('Guild created. Share the invite code.')
        return refresh()
      }).catch((error) => {
        setStatus(error.message)
      })
    })
    guildJoin.addEventListener('submit', (event) => {
      event.preventDefault()
      const input = guildJoin.querySelector('input')
      const code = input.value.trim().toUpperCase()
      loadGroups().then(() => {
        if (!joinGuild(code)) {
          setStatus('No guild uses that invite code.')
          return
        }
        input.value = ''
        guildDraft = { name: '', class: '', level: '', rank: 'Member', needs: '', editing: '' }
        setStatus('')
        showTab('guild')
        return refresh()
      }).catch((error) => setStatus(error.message))
    })
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      const input = form.querySelector('input')
      const name = input.value.trim()
      if (name.length < 2) {
        setStatus('Use at least 2 characters.')
        paint(root)
        return
      }
      createGroup(name).then(() => {
        input.value = ''
        setStatus('')
        return refresh()
      }).catch((error) => {
        const taken = /duplicate key/i.test(error.message)
        setStatus(taken ? 'That name is already a static.' : error.message)
        paint(root)
      })
    })
    document.addEventListener('mm-roster', () => {
      const current = document.getElementById('statics')
      if (!current) {
        return
      }
      prefs = readPrefs()
      paint(current)
    })
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') {
        return
      }
      askSkin({ type: 'refresh' })
      refresh().catch((error) => setStatus(error.message))
    })
    const pendingJoin = (() => {
      const query = (new URLSearchParams(location.search).get('join') || '').trim().toUpperCase()
      const hash = location.hash.match(/^#guild\/([A-Za-z0-9]+)/)
      return query || (hash ? hash[1].toUpperCase() : '')
    })()
    refresh().then(() => {
      if (!pendingJoin) {
        return
      }
      if (!joinGuild(pendingJoin)) {
        setStatus('No guild uses that invite code.')
        return
      }
      showTab('guild')
      return refresh()
    }).catch((error) => setStatus(error.message))
    loadItems().then(() => {
      if (document.getElementById('statics')) {
        paint(document.getElementById('statics'))
      }
    })
    window.setInterval(() => {
      refresh().catch((error) => setStatus(error.message))
    }, 15000)
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true })
  } else {
    mount()
  }
})()
