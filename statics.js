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

  const dollSlots = [
    ['ear1', 'Ear 1'],
    ['neck', 'Neck'],
    ['head', 'Head'],
    ['face', 'Face'],
    ['ear2', 'Ear 2'],
    ['chest', 'Chest'],
    ['back', 'Back'],
    ['shirt', 'Shirt'],
    ['shoulders', 'Shoulders'],
    ['wrist1', 'Wrist 1'],
    ['wrist2', 'Wrist 2'],
    ['waist', 'Waist'],
    ['hands', 'Hands'],
    ['finger1', 'Finger 1'],
    ['finger2', 'Finger 2'],
    ['legs', 'Legs'],
    ['feet', 'Feet'],
  ]

  const beltSlots = [
    ['belt1', 'Belt 1'],
    ['belt2', 'Belt 2'],
    ['belt3', 'Belt 3'],
  ]

  const weaponSlots = [
    ['primary', 'Primary'],
    ['secondary', 'Secondary'],
    ['range', 'Range'],
    ['ammo', 'Ammo'],
  ]

  let groups = []
  let sheets = []
  let itemIndex = {}
  let prefs = { selected: '', publish: {} }
  let status = ''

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

  function briefStats(stats) {
    if (!stats || typeof stats !== 'object') {
      return ''
    }
    return Object.entries(stats)
      .map(([key, value]) => [key, Number(value)])
      .filter(([, value]) => Number.isFinite(value) && value !== 0)
      .slice(0, 3)
      .map(([key, value]) => key + ' ' + (value > 0 ? '+' : '') + value)
      .join(' ')
  }

  function itemOf(byId, id) {
    return byId[String(id)] || null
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
    const lab = document.createElement('span')
    lab.className = 'slot-label'
    lab.textContent = label
    tile.append(lab)
    if (!id) {
      const empty = document.createElement('span')
      empty.className = 'slot-empty'
      empty.textContent = 'Empty'
      tile.append(empty)
      return tile
    }
    const name = document.createElement('span')
    name.className = 'slot-item'
    name.textContent = itemLabel(byId, id)
    tile.append(name)
    const item = itemOf(byId, id)
    if (item && item.t) {
      const stats = document.createElement('span')
      stats.className = 'slot-stats'
      stats.textContent = item.t
      tile.append(stats)
    }
    return tile
  }

  function paintDoll(wearing, byId) {
    const worn = wearing || {}
    const doll = document.createElement('div')
    doll.className = 'doll'
    const figure = document.createElement('div')
    figure.className = 'doll-figure'
    figure.setAttribute('aria-hidden', 'true')
    doll.append(figure)
    for (const [slot, label] of dollSlots) {
      const tile = slotTile(slot, label, worn, byId)
      tile.style.gridArea = slot
      doll.append(tile)
    }
    const belts = document.createElement('div')
    belts.className = 'belts'
    for (const [slot, label] of beltSlots) {
      belts.append(slotTile(slot, label, worn, byId))
    }
    const weapons = document.createElement('div')
    weapons.className = 'weapons'
    for (const [slot, label] of weaponSlots) {
      weapons.append(slotTile(slot, label, worn, byId))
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

  async function loadGroups() {
    groups = await api('/rest/v1/statics?select=id,name,created_at&order=name.asc', {
      headers: roomHeaders(),
    })
    if (!Array.isArray(groups)) {
      groups = []
    }
    if (!groups.some((group) => group.id === prefs.selected)) {
      prefs.selected = groups[0] ? groups[0].id : ''
      writePrefs(prefs)
    }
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
      const response = await fetch('https://arcaneledger.tools/data/items.json')
      if (!response.ok) {
        return
      }
      const json = await response.json()
      const next = {}
      for (const item of json.items || []) {
        next[String(item.id)] = {
          n: item.name,
          t: briefStats(item.stats),
          z: (item.drops || []).slice(0, 3).map((drop) => [drop.npc, drop.zone]),
        }
      }
      itemIndex = next
    } catch {
      /* Item names stay as ids when the catalog cannot be read. */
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
      card.append(paintDoll(sheet.wearing, byId))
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
      panel.append(card)
    }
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

  function paint(root) {
    paintList(root)
    paintPeople(root)
    const panel = root.querySelector('.static-detail')
    panel.replaceChildren()
    const group = groups.find((row) => row.id === prefs.selected)
    const title = document.createElement('h1')
    title.textContent = group ? group.name : 'Statics'
    panel.append(title)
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
    paint(document.getElementById('statics'))
  }

  function mount() {
    const root = document.getElementById('statics')
    if (!root) {
      return
    }
    const form = root.querySelector('.static-create')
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
    refresh().catch((error) => setStatus(error.message))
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
