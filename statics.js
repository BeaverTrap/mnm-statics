(function () {
  const room = 'https://grgqazqlibuipeijidxv.supabase.co'
  const roomKey = 'sb_publishable__w5U8KBoOQxkNM9hc-2EUw_XvQY9J3m'
  const prefsKey = 'mm-static-prefs'
  const secretKey = 'mm-static-secrets'
  const groupKeyName = 'mm-group-keys'
  const groupRoleName = 'mm-group-roles'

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

  function savedSecret(snap, id) {
    const existing = snap && snap.secrets && snap.secrets[id]
    return typeof existing === 'string' && existing.length >= 16 ? existing : ''
  }

  function storedPageSecret(id) {
    try {
      const saved = JSON.parse(localStorage.getItem(secretKey) || '{}')
      if (saved && typeof saved[id] === 'string' && saved[id].length >= 16) {
        return saved[id]
      }
    } catch {
      /* This browser has no saved sheet key. */
    }
    return ''
  }

  function secretCandidates(id) {
    const list = []
    const add = (value) => {
      if (typeof value === 'string' && value.length >= 16 && !list.includes(value)) {
        list.push(value)
      }
    }
    add(storedPageSecret(id))
    add(savedSecret(localSnapshot(), id))
    const bridge = liveBridge()
    if (bridge && typeof bridge.secret === 'function') {
      try {
        add(bridge.secret(id))
      } catch {
        /* The installed skin cannot answer from this page. */
      }
    }
    return list
  }

  function keepSecret(id, secret) {
    let saved = {}
    try {
      saved = JSON.parse(localStorage.getItem(secretKey) || '{}')
    } catch {
      saved = {}
    }
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
      saved = {}
    }
    saved[id] = secret
    localStorage.setItem(secretKey, JSON.stringify(saved))
    askSkin({ type: 'secret', id, secret })
  }

  function readGroupKeys() {
    try {
      const saved = JSON.parse(localStorage.getItem(groupKeyName) || '{}')
      return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
    } catch {
      return {}
    }
  }

  function groupKey(id) {
    const value = readGroupKeys()[id]
    return typeof value === 'string' && value.length >= 16 ? value : ''
  }

  function keepGroupKey(id, secret) {
    const saved = readGroupKeys()
    saved[id] = secret
    localStorage.setItem(groupKeyName, JSON.stringify(saved))
  }

  function readGroupRoles() {
    try {
      const saved = JSON.parse(localStorage.getItem(groupRoleName) || '{}')
      return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
    } catch {
      return {}
    }
  }

  function keepGroupRole(id, role) {
    const saved = readGroupRoles()
    saved[id] = role
    localStorage.setItem(groupRoleName, JSON.stringify(saved))
  }

  function forgetGroupKey(id) {
    const saved = readGroupKeys()
    delete saved[id]
    localStorage.setItem(groupKeyName, JSON.stringify(saved))
    const roles = readGroupRoles()
    delete roles[id]
    localStorage.setItem(groupRoleName, JSON.stringify(roles))
  }

  function groupRole(id) {
    if (!groupKey(id)) {
      return ''
    }
    return readGroupRoles()[id] === 'editor' ? 'editor' : 'owner'
  }

  function canEditGuild(id) {
    const role = groupRole(id)
    return role === 'owner' || role === 'editor'
  }

  async function checkGroupRole(id) {
    const key = groupKey(id)
    if (!id || !key) {
      return
    }
    try {
      const role = await api('/rest/v1/rpc/group_role', {
        method: 'POST',
        headers: roomHeaders(),
        body: JSON.stringify({ p_static_id: id, p_secret: key }),
      })
      if (role === 'owner' || role === 'editor') {
        keepGroupRole(id, role)
      } else {
        forgetGroupKey(id)
      }
    } catch {
      /* Keep the stored key if the role check cannot run. */
    }
  }

  let guildEditors = []
  let shownGrant = ''

  async function loadGuildEditors() {
    guildEditors = []
    if (!guildSelected || groupRole(guildSelected) !== 'owner') {
      return
    }
    try {
      const rows = await api('/rest/v1/rpc/list_group_editors', {
        method: 'POST',
        headers: roomHeaders(),
        body: JSON.stringify({ p_static_id: guildSelected, p_secret: groupKey(guildSelected) }),
      })
      guildEditors = Array.isArray(rows) ? rows : []
    } catch {
      guildEditors = []
    }
  }

  async function acceptOwnership(token) {
    const secret = crypto.randomUUID()
    const id = await api('/rest/v1/rpc/accept_group_transfer', {
      method: 'POST',
      headers: roomHeaders(),
      body: JSON.stringify({ p_token: token, p_secret: secret }),
    })
    if (typeof id === 'string' && id) {
      keepGroupKey(id, secret)
      keepGroupRole(id, 'owner')
      writeGuildSelected(id)
    }
    return id
  }

  function knownSheetIds(groupId) {
    const ids = new Set(publishingIds(groupId))
    for (const id of ownedGuildChars(groupId)) {
      ids.add(id)
    }
    try {
      const saved = JSON.parse(localStorage.getItem(secretKey) || '{}')
      if (saved && typeof saved === 'object') {
        for (const id of Object.keys(saved)) {
          ids.add(id)
        }
      }
    } catch {
      /* No sheet keys in this browser. */
    }
    const snap = localSnapshot()
    if (snap && snap.secrets && typeof snap.secrets === 'object') {
      for (const id of Object.keys(snap.secrets)) {
        ids.add(id)
      }
    }
    return [...ids]
  }

  async function claimOwnedGroups() {
    const open = [...groups, ...guilds].filter((row) => row && !row.claimed && !groupKey(row.id))
    let claimed = false
    for (const row of open) {
      for (const characterId of knownSheetIds(row.id)) {
        for (const sheetSecret of secretCandidates(characterId)) {
          const ownerSecret = crypto.randomUUID()
          try {
            await api('/rest/v1/rpc/claim_group', {
              method: 'POST',
              headers: roomHeaders(),
              body: JSON.stringify({
                p_static_id: row.id,
                p_character_id: characterId,
                p_sheet_secret: sheetSecret,
                p_owner_secret: ownerSecret,
              }),
            })
            keepGroupKey(row.id, ownerSecret)
            keepGroupRole(row.id, 'owner')
            claimed = true
          } catch {
            /* This sheet is not on that group, or it is already claimed. */
          }
          if (groupKey(row.id)) {
            break
          }
        }
        if (groupKey(row.id)) {
          break
        }
      }
    }
    return claimed
  }

  function ownerTools(label, id, kind) {
    const box = document.createElement('div')
    box.className = 'guild-invite'
    const key = groupKey(id)
    const role = groupRole(id)
    if (role === 'owner') {
      box.append(deleteButton(label, id, kind))
      const copy = document.createElement('button')
      copy.type = 'button'
      copy.textContent = kind === 'guild' ? 'Copy guild key' : 'Copy static key'
      copy.addEventListener('click', () => {
        navigator.clipboard.writeText(key).then(() => {
          setStatus(kind === 'guild' ? 'Guild key copied.' : 'Static key copied.')
        }).catch(() => {
          setStatus(key)
        })
      })
      const give = document.createElement('button')
      give.type = 'button'
      give.textContent = 'Give ownership'
      give.addEventListener('click', () => {
        if (!window.confirm('Give ownership of "' + label + '"? The current owner key stops working after the new owner accepts.')) {
          return
        }
        const token = crypto.randomUUID()
        api('/rest/v1/rpc/start_group_transfer', {
          method: 'POST',
          headers: roomHeaders(),
          body: JSON.stringify({ p_static_id: id, p_secret: key, p_token: token }),
        }).then(() => {
          const link = location.origin + location.pathname + '?own=' + encodeURIComponent(token)
          shownGrant = link
          return navigator.clipboard.writeText(link).then(() => {
            setStatus('Ownership link copied.')
          }).catch(() => {
            setStatus(link)
          })
        }).then(() => refresh()).catch((error) => setStatus(error.message))
      })
      const editorName = document.createElement('input')
      editorName.placeholder = 'Editor name'
      editorName.maxLength = 32
      editorName.setAttribute('aria-label', 'Editor name')
      const addEditor = document.createElement('button')
      addEditor.type = 'button'
      addEditor.textContent = 'Add editor'
      addEditor.addEventListener('click', () => {
        const editorSecret = crypto.randomUUID()
        const name = editorName.value.trim() || 'Editor'
        api('/rest/v1/rpc/add_group_editor', {
          method: 'POST',
          headers: roomHeaders(),
          body: JSON.stringify({
            p_static_id: id,
            p_secret: key,
            p_editor_secret: editorSecret,
            p_label: name,
          }),
        }).then(() => {
          shownGrant = editorSecret
          return navigator.clipboard.writeText(editorSecret).then(() => {
            setStatus('Editor key copied. Send it to ' + name + '.')
          }).catch(() => {
            setStatus(editorSecret)
          })
        }).then(() => refresh()).catch((error) => setStatus(error.message))
      })
      box.append(copy, give, editorName, addEditor)
      return box
    }
    if (role === 'editor') {
      const note = document.createElement('span')
      note.className = 'guild-meta'
      note.textContent = 'Editor'
      box.append(note)
      return box
    }
    const field = document.createElement('input')
    field.placeholder = kind === 'guild' ? 'Guild key' : 'Static key'
    field.autocomplete = 'off'
    field.setAttribute('aria-label', kind === 'guild' ? 'Guild key' : 'Static key')
    const use = document.createElement('button')
    use.type = 'button'
    use.textContent = 'Use key'
    use.addEventListener('click', () => {
      const value = field.value.trim()
      if (value.length < 16 || value.length > 120) {
        setStatus('That key is not valid.')
        return
      }
      keepGroupKey(id, value)
      refresh()
    })
    const code = document.createElement('input')
    code.placeholder = 'Ownership code'
    code.autocomplete = 'off'
    code.setAttribute('aria-label', 'Ownership code')
    const accept = document.createElement('button')
    accept.type = 'button'
    accept.textContent = 'Accept ownership'
    accept.addEventListener('click', () => {
      const value = code.value.trim().replace(/^.*[?&]own=/, '')
      if (value.length < 16) {
        setStatus('That ownership code is not valid.')
        return
      }
      acceptOwnership(decodeURIComponent(value)).then(() => {
        setStatus('You own this now.')
        return refresh()
      }).catch((error) => setStatus(error.message))
    })
    box.append(field, use, code, accept)
    return box
  }

  async function applyOwnerRank(groupId, characterId, rank) {
    const key = groupKey(groupId)
    if (!key || !guildRanks.includes(rank)) {
      return
    }
    await api('/rest/v1/rpc/set_rank', {
      method: 'POST',
      headers: roomHeaders(),
      body: JSON.stringify({
        p_static_id: groupId,
        p_character_id: characterId,
        p_rank: rank,
        p_secret: key,
      }),
    })
  }

  function secretFor(id) {
    const found = secretCandidates(id)
    if (found.length > 0) {
      return found[0]
    }
    const snap = localSnapshot()
    if (snap) {
      askSkin({ type: 'secret', id })
      const created = savedSecret(localSnapshot(), id)
      if (created) {
        keepSecret(id, created)
        return created
      }
    }
    const next = crypto.randomUUID()
    keepSecret(id, next)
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

  function formatRating(score) {
    const text = (Math.round(score * 100) / 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
    return text === '-0' ? '0' : text
  }

  const slotBest = new Map()
  let slotBestStamp = ''

  function bestSlotScore(classCode, level, slot, byId) {
    const stamp = classCode + ':' + (guildCatalog ? 'catalog' : 'index')
    if (slotBestStamp !== stamp) {
      slotBest.clear()
      slotBestStamp = stamp
    }
    const key = classCode + ':' + level + ':' + slot
    if (slotBest.has(key)) {
      return slotBest.get(key)
    }
    const sheet = { class: classCode, level }
    const weights = classWeights[classCode] || {}
    const base = String(slot).replace(/\d+$/, '')
    let best = 0
    for (const item of Object.values(byId)) {
      if (!item || !guildCanWear(item, sheet) || !guildLevelOk(item, sheet)) {
        continue
      }
      const slots = item.s || []
      if (!slots.includes(slot) && !slots.includes(base)) {
        continue
      }
      const score = scoreItem(item, weights)
      if (score > best) {
        best = score
      }
    }
    slotBest.set(key, best)
    return best
  }

  function gearBand(score, best) {
    if (!(best > 0)) {
      return score > 0 ? 'mid' : 'low'
    }
    const ratio = score / best
    if (ratio >= 0.85) {
      return 'top'
    }
    if (ratio >= 0.55) {
      return 'good'
    }
    if (ratio >= 0.3) {
      return 'mid'
    }
    return 'low'
  }

  function gearRating(item, classCode, level, byId) {
    const weights = classWeights[classCode] || {}
    const score = item ? scoreItem(item, weights) : 0
    const positions = item ? guildPositions(item) : []
    let best = 0
    for (const slot of positions) {
      best = Math.max(best, bestSlotScore(classCode, level, slot, byId))
    }
    return {
      score,
      best,
      band: gearBand(score, best),
      text: formatRating(score),
    }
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

  function sheetGearScore(sheet, byId) {
    const level = Number(sheet.level) || 1
    const totals = wornTotals(sheet.wearing, byId, classWeights[sheet.class] || {})
    let best = 0
    for (const [slot] of sheetSlots) {
      best += bestSlotScore(sheet.class, level, slot, byId)
    }
    return {
      score: totals.score,
      best,
      band: gearBand(totals.score, best),
      text: formatRating(totals.score),
    }
  }

  function itemStatsText(item) {
    if (!item) {
      return ''
    }
    if (typeof item.t === 'string' && item.t) {
      return item.t
    }
    if (!item.k || typeof item.k !== 'object') {
      return ''
    }
    return Object.entries(item.k).map(([key, value]) => key + ' ' + (Number(value) > 0 ? '+' : '') + value).join(' ')
  }

  function itemLabel(byId, id) {
    const item = itemOf(byId, id)
    return item && item.n ? item.n : ('Item ' + id)
  }

  function slotTile(slot, label, wearing, byId, classCode, level) {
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
      const statsText = item ? itemStatsText(item) : ''
      if (statsText) {
        bits.push(statsText)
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
    const statsText = item ? itemStatsText(item) : ''
    if (statsText) {
      const stats = document.createElement('span')
      stats.className = 'slot-stats'
      stats.textContent = statsText
      tile.append(stats)
    }
    if (item && classCode) {
      const rating = gearRating(item, classCode, level, byId)
      tile.classList.add('gear-' + rating.band)
      const rate = document.createElement('span')
      rate.className = 'slot-rate'
      rate.textContent = rating.text
      const share = rating.best > 0 ? Math.round((rating.score / rating.best) * 100) : 0
      rate.title = share ? ('Gear rating ' + rating.text + ', ' + share + '% of the best ' + label.toLowerCase()) : ('Gear rating ' + rating.text)
      tile.append(rate)
    }
    return tile
  }

  function paintDoll(wearing, byId, classCode, level) {
    const worn = wearing || {}
    const primaryItem = itemOf(byId, worn.primary)
    const twoHand = Boolean(primaryItem && primaryItem.h)
    const doll = document.createElement('div')
    doll.className = 'doll'
    doll.append(statBox(worn, byId, classCode))
    const weapons = document.createElement('div')
    weapons.className = 'weapons'
    const belts = document.createElement('div')
    belts.className = 'belts'
    for (const [slot, label] of sheetSlots) {
      if (slot === 'secondary' && twoHand) {
        continue
      }
      const tile = slotTile(slot, twoHand && slot === 'primary' ? 'Two-hand' : label, worn, byId, classCode, Number(level) || 1)
      tile.classList.add('pos-' + slot)
      if (twoHand && slot === 'primary') {
        tile.classList.add('is-twohand')
      }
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

  const markOpen = new Set()
  const sheetOpen = new Set()

  function markList(owner, kind, label, entries, byId, sheet) {
    const details = document.createElement('details')
    details.className = 'mark-fold static-' + kind
    const key = owner + ':' + kind
    details.open = markOpen.has(key)
    details.addEventListener('toggle', () => {
      if (details.open) {
        markOpen.add(key)
      } else {
        markOpen.delete(key)
      }
    })
    const summary = document.createElement('summary')
    summary.textContent = label + ' ' + entries.length
    const list = document.createElement('div')
    list.className = 'mark-list'
    const rows = entries.map(([id]) => ({ id, name: itemLabel(byId, id) }))
    rows.sort((left, right) => left.name.localeCompare(right.name))
    for (const row of rows) {
      const link = itemLink(row.id, row.name)
      if (sheet) {
        const rating = gearRating(itemOf(byId, row.id), sheet.class, Number(sheet.level) || 1, byId)
        link.classList.add('gear-' + rating.band)
        const rate = document.createElement('span')
        rate.className = 'slot-rate'
        rate.textContent = ' ' + rating.text
        link.append(rate)
      }
      list.append(link)
    }
    details.append(summary, list)
    return details
  }

  function itemLink(id, label) {
    const link = document.createElement('a')
    link.href = 'https://arcaneledger.tools/item/' + encodeURIComponent(String(id))
    link.target = '_blank'
    link.rel = 'noreferrer'
    link.textContent = label
    return link
  }

  function wikiSlug(name) {
    return String(name || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  }

  function wikiHref(kind, name) {
    return 'https://monstersandmemories.wiki/' + kind + '/' + wikiSlug(name)
  }

  function outsideLink(href, text) {
    const link = document.createElement('a')
    link.href = href
    link.target = '_blank'
    link.rel = 'noreferrer'
    link.className = 'arc-act'
    link.textContent = text
    link.addEventListener('click', (event) => {
      event.stopPropagation()
    })
    return link
  }

  function atlasTries(npc, zone) {
    const npcSlug = wikiSlug(npc)
    const zoneSlug = wikiSlug(zone)
    const ids = []
    if (npcSlug) {
      ids.push('npc-' + npcSlug)
    }
    if (npcSlug && zoneSlug) {
      ids.push('npc-' + npcSlug + '-' + zoneSlug)
    }
    return ids.map((id) => ({
      href: 'https://www.mnmatlas.com/?find=' + encodeURIComponent(id),
      image: 'https://www.mnmatlas.com/mini/' + encodeURIComponent(id) + '.webp',
    }))
  }

  function itemDrops(item) {
    const drops = item && Array.isArray(item.z) ? item.z : []
    return drops.filter((row) => row && row[0]).map((row) => ({ npc: row[0], zone: row[1] || '' }))
  }

  function mapSpot(npc, zone) {
    const tries = atlasTries(npc, zone)
    if (tries.length === 0) {
      return null
    }
    const link = document.createElement('a')
    link.className = 'arc-map'
    link.target = '_blank'
    link.rel = 'noreferrer'
    link.title = 'Open in MnM Atlas'
    const img = document.createElement('img')
    img.alt = npc + ' on the map'
    img.loading = 'lazy'
    let index = 0
    const showNext = () => {
      const attempt = tries[index]
      index += 1
      if (!attempt) {
        link.remove()
        return
      }
      link.href = attempt.href
      img.src = attempt.image
    }
    img.addEventListener('error', showNext)
    link.append(img)
    showNext()
    return link
  }

  function dropCard(drop) {
    const card = document.createElement('article')
    card.className = 'arc-mob'
    const map = mapSpot(drop.npc, drop.zone)
    if (map) {
      card.append(map)
    }
    const info = document.createElement('div')
    const title = document.createElement('div')
    title.className = 'arc-mob-title'
    title.append(outsideLink(wikiHref('npcs', drop.npc), drop.npc))
    if (drop.zone) {
      title.append(document.createTextNode(' · '))
      title.append(outsideLink(wikiHref('zones', drop.zone), drop.zone))
    }
    const acts = document.createElement('div')
    acts.className = 'arc-acts'
    acts.append(outsideLink(wikiHref('npcs', drop.npc), 'Wiki'))
    const atlas = atlasTries(drop.npc, drop.zone)[0]
    if (atlas) {
      acts.append(outsideLink(atlas.href, 'Atlas'))
    }
    if (drop.zone) {
      acts.append(outsideLink(wikiHref('zones', drop.zone), 'Zone'))
    }
    info.append(title, acts)
    card.append(info)
    return card
  }

  function sourceCards(item) {
    const drops = itemDrops(item).slice(0, 2)
    if (drops.length === 0) {
      return null
    }
    const box = document.createElement('div')
    box.className = 'arc-drops'
    for (const drop of drops) {
      box.append(dropCard(drop))
    }
    return box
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

  function characterForSheet(sheet) {
    const people = localRoster().characters.filter((row) => row && row.name)
    const byId = people.find((row) => row.id === sheet.character_id)
    if (byId) {
      return byId
    }
    const name = String(sheet.name || '').trim().toLowerCase()
    const klass = String(sheet.class || '').trim().toUpperCase()
    return people.find((row) => String(row.name || '').trim().toLowerCase() === name && (!klass || String(row.class || '').trim().toUpperCase() === klass))
      || people.find((row) => String(row.name || '').trim().toLowerCase() === name)
      || null
  }

  function pullArcaneSave() {
    let frame = document.getElementById('mm-ledger-frame')
    const next = 'https://arcaneledger.tools/?mm-pull=' + Date.now()
    if (!frame) {
      frame = document.createElement('iframe')
      frame.id = 'mm-ledger-frame'
      frame.hidden = true
      frame.setAttribute('aria-hidden', 'true')
      frame.src = next
      document.body.append(frame)
      return
    }
    frame.src = next
  }

  function waitForCharacter(sheet) {
    return new Promise((resolve) => {
      const start = Date.now()
      let timer = 0
      const finish = () => {
        const source = characterForSheet(sheet)
        if (!source && Date.now() - start < 6000) {
          return
        }
        document.removeEventListener('mm-roster', finish)
        window.clearInterval(timer)
        resolve(source || null)
      }
      document.addEventListener('mm-roster', finish)
      timer = window.setInterval(finish, 300)
      finish()
    })
  }

  function packedGear(row) {
    const wearing = []
    const marks = []
    for (const [slot, id] of Object.entries((row && row.wearing) || {})) {
      const num = Number(id)
      if (slot && Number.isFinite(num)) {
        wearing.push(slot + ':' + num)
      }
    }
    for (const [id, mark] of Object.entries((row && row.marks) || {})) {
      if (mark === 'have' || mark === 'want') {
        marks.push(String(id) + ':' + mark)
      }
    }
    wearing.sort()
    marks.sort()
    return JSON.stringify({
      name: String((row && row.name) || '').trim(),
      class: String((row && row.class) || '').toUpperCase(),
      level: Number(row && row.level) || 1,
      wearing,
      marks,
    })
  }

  function publishSheetFromSource(sheet, groupId, rankOverride) {
    const source = characterForSheet(sheet)
    if (!source) {
      return Promise.resolve(false)
    }
    const rank = guildRanks.includes(rankOverride) ? rankOverride : (guildRanks.includes(sheet.rank) ? sheet.rank : '')
    const character = {
      id: sheet.character_id,
      name: source.name,
      class: source.class,
      level: source.level,
      wearing: source.wearing || {},
      marks: source.marks || {},
    }
    return publishCharacter(groupId, character, rank).then(() => {
      rememberGuildChar(groupId, sheet.character_id)
      rememberGuildWatch(groupId, character)
      if (rank && canEditGuild(groupId) && guildRanks.includes(rankOverride)) {
        return applyOwnerRank(groupId, sheet.character_id, rank).then(() => true)
      }
      return true
    })
  }

  let guildSyncing = false
  let guildSyncKey = ''

  function syncGuildFromRoster() {
    if (guildSyncing || !guildSelected || guildSheets.length === 0) {
      return Promise.resolve()
    }
    const jobs = guildSheets.filter((sheet) => {
      if (secretCandidates(sheet.character_id).length === 0) {
        return false
      }
      const source = characterForSheet(sheet)
      return source && packedGear(sheet) !== packedGear(source)
    })
    if (jobs.length === 0) {
      guildSyncKey = ''
      return Promise.resolve()
    }
    const key = jobs.map((sheet) => sheet.character_id + packedGear(characterForSheet(sheet))).join('|')
    if (key === guildSyncKey) {
      return Promise.resolve()
    }
    guildSyncKey = key
    guildSyncing = true
    setStatus('Updating ' + jobs.map((sheet) => sheet.name).join(', ') + '…')
    return Promise.all(jobs.map((sheet) => publishSheetFromSource(sheet, guildSelected))).then(() => {
      return refresh()
    }).then(() => {
      setStatus(jobs.map((sheet) => sheet.name).join(', ') + ' updated from Arcane.')
    }).catch((error) => {
      const owned = /owned by someone else/i.test(error.message)
      setStatus(owned ? 'That character was added from another browser.' : error.message)
    }).finally(() => {
      guildSyncing = false
    })
  }

  function updateSheetFromShare(sheet, groupId, text) {
    const parsed = characterFromShare(text)
    if (!parsed) {
      setStatus('Copy ' + sheet.name + "'s share link in Arcane Ledger, then press Update.")
      return Promise.resolve()
    }
    if (parsed.name.toLowerCase() !== String(sheet.name || '').trim().toLowerCase()) {
      setStatus('That share link is ' + parsed.name + ', not ' + sheet.name + '.')
      return Promise.resolve()
    }
    return publishCharacter(groupId, {
      id: sheet.character_id,
      name: parsed.name,
      class: parsed.class,
      level: parsed.level,
      wearing: parsed.wearing,
      marks: parsed.marks,
    }, guildRanks.includes(sheet.rank) ? sheet.rank : '').then(() => refresh()).then(() => {
      setStatus(sheet.name + ' updated.')
    })
  }

  function updateSheetFromCopiedShare(sheet, groupId) {
    const field = document.querySelector('.share-add input')
    if (field && characterFromShare(field.value)) {
      return updateSheetFromShare(sheet, groupId, field.value)
    }
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
      setStatus('Copy ' + sheet.name + "'s share link in Arcane Ledger, then press Update.")
      return Promise.resolve()
    }
    return navigator.clipboard.readText().then((text) => updateSheetFromShare(sheet, groupId, text)).catch(() => {
      setStatus('Copy ' + sheet.name + "'s share link in Arcane Ledger, then press Update.")
    })
  }

  function forceSheet(sheet, groupId, rankOverride) {
    setStatus('Updating ' + sheet.name + '…')
    guildSyncKey = ''
    if (!localSnapshot() && localRoster().characters.length === 0) {
      updateSheetFromCopiedShare(sheet, groupId).catch((error) => {
        const owned = /owned by someone else/i.test(error.message)
        setStatus(owned ? 'That character was added from another browser.' : error.message)
      })
      return
    }
    pullArcaneSave()
    askSkin({ type: 'push' })
    waitForCharacter(sheet).then((source) => {
      if (!source) {
        return updateSheetFromCopiedShare(sheet, groupId)
      }
      return publishSheetFromSource(sheet, groupId, rankOverride).then(() => refresh()).then(() => {
        setStatus(sheet.name + ' updated.')
      })
    }).catch((error) => {
      const owned = /owned by someone else/i.test(error.message)
      setStatus(owned ? 'That character was added from another browser.' : error.message)
    })
  }

  function sheetActions(character, groupId) {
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
    const mine = secretCandidates(character.character_id).length > 0
    if (mine) {
      const update = document.createElement('button')
      update.type = 'button'
      update.className = 'static-copy'
      update.textContent = 'Update'
      update.addEventListener('click', () => {
        forceSheet(character, groupId)
      })
      row.append(update)
    }
    if (mine || canEditGuild(groupId)) {
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.className = 'static-copy'
      remove.textContent = 'Remove'
      remove.addEventListener('click', () => {
        if (!window.confirm('Remove ' + character.name + '?')) {
          return
        }
        const secrets = []
        if (canEditGuild(groupId)) {
          secrets.push(groupKey(groupId))
        }
        if (mine) {
          secrets.push(...secretCandidates(character.character_id))
        }
        const attempt = (index) => {
          if (index >= secrets.length) {
            return Promise.reject(new Error('Only the owner or that character can remove this sheet.'))
          }
          return api('/rest/v1/rpc/remove_sheet', {
            method: 'POST',
            headers: roomHeaders(),
            body: JSON.stringify({
              p_static_id: groupId,
              p_character_id: character.character_id,
              p_secret: secrets[index],
            }),
          }).catch((error) => {
            if (index + 1 < secrets.length) {
              return attempt(index + 1)
            }
            throw error
          })
        }
        setStatus('Removing ' + character.name + '…')
        attempt(0).then(() => {
          setStatus(character.name + ' removed.')
          return refresh()
        }).catch((error) => setStatus(error.message))
      })
      row.append(remove)
    }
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
    return { id: row.id, code: match[1], name: match[2], created_at: row.created_at, claimed: Boolean(row.claimed) }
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

  function rememberGuildWatch(guildId, character) {
    const secret = secretCandidates(character.id)[0]
    if (!guildId || !character || !character.id || !secret) {
      return
    }
    let saved = {}
    try {
      saved = JSON.parse(localStorage.getItem('mm-guild-watch') || '{}')
    } catch {
      saved = {}
    }
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
      saved = {}
    }
    const group = saved[guildId] && typeof saved[guildId] === 'object' && !Array.isArray(saved[guildId]) ? saved[guildId] : {}
    group[character.id] = {
      secret,
      name: String(character.name || ''),
      class: String(character.class || ''),
    }
    saved[guildId] = group
    try {
      localStorage.setItem('mm-guild-watch', JSON.stringify(saved))
    } catch {
      /* The skin copy can still remember it. */
    }
    askSkin({ type: 'watch', watch: saved })
  }

  function syncGuildWatch() {
    if (!guildSelected) {
      return
    }
    for (const sheet of guildSheets) {
      if (secretCandidates(sheet.character_id).length === 0) {
        continue
      }
      rememberGuildWatch(guildSelected, {
        id: sheet.character_id,
        name: sheet.name,
        class: sheet.class,
      })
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
    const rows = await api('/rest/v1/statics?select=id,name,created_at,claimed&order=name.asc', {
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
      guildSheetsReady = false
      return
    }
    const rows = await api(
      '/rest/v1/sheets?static_id=eq.' + encodeURIComponent(guildSelected)
      + '&select=character_id,name,class,level,rank,wearing,marks,updated_at&order=name.asc',
      { headers: roomHeaders() },
    )
    guildSheets = Array.isArray(rows) ? rows : []
    guildSheetsReady = true
  }

  async function deleteGroup(id) {
    const secret = groupKey(id)
    if (!secret) {
      throw new Error('Only the owner can delete this.')
    }
    await api('/rest/v1/rpc/delete_group', {
      method: 'POST',
      headers: roomHeaders(),
      body: JSON.stringify({ p_static_id: id, p_secret: secret }),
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
        const secret = crypto.randomUUID()
        const created = await api('/rest/v1/rpc/create_group', {
          method: 'POST',
          headers: roomHeaders(),
          body: JSON.stringify({ p_name: 'G|' + code + '|' + name, p_secret: secret }),
        })
        const row = Array.isArray(created) ? created[0] : created
        if (row && row.id) {
          keepGroupKey(row.id, secret)
          keepGroupRole(row.id, 'owner')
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

  function readGuildPublish() {
    const snap = localSnapshot()
    if (snap && snap.guilds && typeof snap.guilds === 'object' && !Array.isArray(snap.guilds)) {
      return snap.guilds
    }
    try {
      const stored = JSON.parse(localStorage.getItem('mm-guild-publish') || '{}')
      if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
        return stored
      }
    } catch {
      /* keep an empty map */
    }
    return {}
  }

  function writeGuildPublish(next) {
    try {
      localStorage.setItem('mm-guild-publish', JSON.stringify(next))
    } catch {
      /* The skin copy can still remember it. */
    }
    askSkin({ type: 'guilds', guilds: next })
  }

  function characterFromShare(text) {
    let payload = String(text || '').trim()
    const hash = payload.indexOf('#')
    if (hash >= 0) {
      payload = payload.slice(hash + 1)
    }
    const marked = payload.indexOf('share=')
    if (marked >= 0 && !payload.startsWith('2~') && !payload.startsWith('eyJ')) {
      payload = payload.slice(marked + 6)
      try {
        payload = decodeURIComponent(payload)
      } catch {
        return null
      }
    }
    if (/^2%7e/i.test(payload)) {
      payload = payload.replace(/%7e/gi, '~')
    }
    if (payload.startsWith('eyJ')) {
      return characterFromShareV1(payload)
    }
    if (!payload.startsWith('2~')) {
      return null
    }
    const parts = payload.split('~')
    if (parts.length < 9) {
      return null
    }
    const klass = String(parts[1] || '').trim().toUpperCase()
    const level = /^\d+$/.test(parts[2]) ? Number(parts[2]) : 0
    const custom = parts[8] && parts[8].startsWith('@')
    const nameAt = custom ? 9 : 8
    if (parts.length <= nameAt) {
      return null
    }
    let name = ''
    try {
      name = decodeURIComponent(parts.slice(nameAt).join('~').replace(/-/g, ' ')).trim()
    } catch {
      return null
    }
    name = name.slice(0, 32)
    if (!name || klass.length < 2 || klass.length > 8 || level < 1 || level > 100) {
      return null
    }
    const wearing = {}
    const gear = parts[4] ? parts[4].split('.') : []
    if (gear.length > shareSlots.length) {
      return null
    }
    gear.forEach((entry, index) => {
      if (!entry) {
        return
      }
      const id = parseInt(entry.split('_')[0], 36)
      if (Number.isSafeInteger(id) && id > 0) {
        wearing[shareSlots[index]] = id
      }
    })
    const marks = {}
    const readMarks = (field, mark) => {
      if (!field) {
        return
      }
      for (const token of field.split('.')) {
        const id = parseInt(token, 36)
        if (Number.isSafeInteger(id) && id > 0) {
          marks[String(id)] = mark
        }
      }
    }
    readMarks(parts[5], 'have')
    readMarks(parts[6], 'want')
    return { name, class: klass, level, wearing, marks }
  }

  function characterFromShareV1(payload) {
    try {
      const padded = payload.replace(/-/g, '+').replace(/_/g, '/')
      const data = JSON.parse(atob(padded))
      const name = String(data && data.n || '').trim().slice(0, 32)
      const klass = String(data && data.c || '').trim().toUpperCase()
      const level = Number(data && data.l) || 0
      if (!name || klass.length < 2 || klass.length > 8 || level < 1 || level > 100) {
        return null
      }
      const wearing = {}
      for (const [slot, id] of Object.entries((data && data.e) || {})) {
        const num = Number(id)
        if (slot && Number.isSafeInteger(num) && num > 0) {
          wearing[slot] = num
        }
      }
      const marks = {}
      for (const id of Array.isArray(data.h) ? data.h : []) {
        const num = Number(id)
        if (Number.isSafeInteger(num) && num > 0) {
          marks[String(num)] = 'have'
        }
      }
      for (const id of Array.isArray(data.t) ? data.t : []) {
        const num = Number(id)
        if (Number.isSafeInteger(num) && num > 0) {
          marks[String(num)] = 'want'
        }
      }
      return { name, class: klass, level, wearing, marks }
    } catch {
      return null
    }
  }

  function shareCharacterId(guildId, name, klass) {
    const key = guildId + '|' + name.trim().toLowerCase() + '|' + klass
    let saved = {}
    try {
      saved = JSON.parse(localStorage.getItem('mm-share-ids') || '{}')
    } catch {
      saved = {}
    }
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
      saved = {}
    }
    if (typeof saved[key] === 'string' && saved[key].length >= 4) {
      return saved[key]
    }
    const id = 'share' + crypto.randomUUID().replace(/-/g, '')
    saved[key] = id
    localStorage.setItem('mm-share-ids', JSON.stringify(saved))
    return id
  }

  let shareApplying = false
  let lastShareText = ''
  let guildSheetsReady = false

  function sheetMatchesShare(sheet, parsed) {
    const sameName = String(sheet.name || '').trim().toLowerCase() === parsed.name.toLowerCase()
    const sameClass = String(sheet.class || '').toUpperCase() === parsed.class
    return sameName && sameClass
  }

  function shareAlreadyCurrent(sheet, parsed) {
    return packedGear(sheet) === packedGear(parsed)
  }

  function applyShareLink(text, quiet) {
    const parsed = characterFromShare(text)
    if (!parsed) {
      if (!quiet) {
        setStatus('That is not an Arcane share link.')
      }
      return Promise.resolve(false)
    }
    if (!guildSelected || !guildSheetsReady) {
      if (!quiet) {
        setStatus('Open a guild first.')
      }
      return Promise.resolve(false)
    }
    const stamp = guildSelected + '|' + parsed.name + '|' + packedGear(parsed)
    if (quiet && stamp === lastShareText) {
      return Promise.resolve(false)
    }
    if (shareApplying) {
      return Promise.resolve(false)
    }
    const existing = guildSheets.find((sheet) => sheetMatchesShare(sheet, parsed))
    if (existing && shareAlreadyCurrent(existing, parsed)) {
      lastShareText = stamp
      if (!quiet) {
        setStatus(parsed.name + ' is already up to date.')
      }
      return Promise.resolve(false)
    }
    if (existing && secretCandidates(existing.character_id).length === 0) {
      lastShareText = stamp
      if (!quiet) {
        setStatus(parsed.name + ' was added from another browser.')
      }
      return Promise.resolve(false)
    }
    const character = {
      id: existing ? existing.character_id : shareCharacterId(guildSelected, parsed.name, parsed.class),
      name: parsed.name,
      class: parsed.class,
      level: parsed.level,
      wearing: parsed.wearing,
      marks: parsed.marks,
    }
    shareApplying = true
    if (!quiet) {
      setStatus((existing ? 'Updating ' : 'Adding ') + character.name + '…')
    }
    return publishCharacter(guildSelected, character, 'Member').then(() => {
      rememberGuildChar(guildSelected, character.id)
      rememberGuildWatch(guildSelected, character)
      lastShareText = stamp
      const field = document.querySelector('.share-add input')
      if (field) {
        field.value = ''
      }
      setStatus(character.name + (existing ? ' updated.' : ' is on this guild.'))
      return refresh()
    }).then(() => true).catch((error) => {
      const owned = /owned by someone else/i.test(error.message)
      setStatus(owned ? character.name + ' was added from another browser.' : error.message)
      return false
    }).finally(() => {
      shareApplying = false
    })
  }

  function shareFromLocation() {
    const query = new URLSearchParams(location.search).get('share')
    if (query) {
      return query
    }
    const hash = location.hash || ''
    const marked = hash.indexOf('share=')
    if (marked >= 0) {
      try {
        return decodeURIComponent(hash.slice(marked + 6))
      } catch {
        return ''
      }
    }
    return ''
  }

  function applyShareFromPage() {
    const text = shareFromLocation()
    if (!text) {
      return Promise.resolve()
    }
    return applyShareLink(text, true)
  }

  function pullShareFromClipboard() {
    const panel = document.getElementById('panel-guild')
    if (!panel || panel.hidden || !navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
      return Promise.resolve()
    }
    return navigator.clipboard.readText().then((text) => {
      if (!characterFromShare(text)) {
        return null
      }
      return applyShareLink(text, true)
    }).catch(() => null)
  }

  function shareAddForm(guild) {
    const form = document.createElement('form')
    form.className = 'share-add'
    const field = document.createElement('input')
    field.type = 'text'
    field.placeholder = 'Paste your Arcane share link'
    field.setAttribute('aria-label', 'Arcane share link')
    field.autocomplete = 'off'
    const button = document.createElement('button')
    button.type = 'submit'
    button.textContent = 'Add or update'
    form.append(field, button)
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      applyShareLink(field.value, false)
    })
    return form
  }

  function arcaneSetupNote(tail) {
    const note = document.createElement('p')
    note.className = 'static-note'
    const skin = document.createElement('a')
    skin.href = 'install.html'
    skin.textContent = 'Install the wiki skin'
    const ledger = document.createElement('a')
    ledger.href = 'https://arcaneledger.tools/'
    ledger.target = '_blank'
    ledger.rel = 'noreferrer'
    ledger.textContent = 'open Arcane Ledger'
    note.append(skin, document.createTextNode(', then '), ledger, document.createTextNode(tail || ' once.'))
    return note
  }

  function paintGuildArcane(panel, guild) {
    const block = document.createElement('section')
    block.className = 'guild-arcane'
    block.append(shareAddForm(guild))
    const hint = document.createElement('p')
    hint.className = 'static-note'
    const ledger = document.createElement('a')
    ledger.href = 'https://arcaneledger.tools/'
    ledger.target = '_blank'
    ledger.rel = 'noreferrer'
    ledger.textContent = 'Arcane Ledger'
    const skin = document.createElement('a')
    skin.href = 'install.html'
    skin.textContent = 'Wiki skin'
    hint.append(document.createTextNode('Copy the share link in '), ledger, document.createTextNode(', then come back here. '), skin, document.createTextNode(' is optional.'))
    block.append(hint)
    const { characters } = localRoster()
    if (characters.length === 0) {
      panel.append(block)
      return
    }
    const rankLabel = document.createElement('label')
    rankLabel.textContent = 'Rank'
    const rankSelect = document.createElement('select')
    rankSelect.name = 'rank'
    for (const rank of guildRanks) {
      const option = document.createElement('option')
      option.value = rank
      option.textContent = rank
      rankSelect.append(option)
    }
    const saved = readGuildPublish()[guild.id] || {}
    const active = viewId(characters)
    const currentRank = saved[active]
    rankSelect.value = guildRanks.includes(currentRank) ? currentRank : (guildRanks.includes(guildDraft.rank) ? guildDraft.rank : 'Member')
    rankSelect.addEventListener('change', () => {
      guildDraft.rank = rankSelect.value
    })
    rankLabel.append(rankSelect)
    if (canEditGuild(guild.id)) {
      block.append(rankLabel)
    }
    const bar = document.createElement('div')
    bar.className = 'static-bar'
    const published = readGuildPublish()[guild.id] || {}
    for (const character of characters) {
      const on = Boolean(published[character.id]) || guildSheets.some((sheet) => sheet.character_id === character.id)
      const button = document.createElement('button')
      button.type = 'button'
      button.className = on ? 'static-char static-on' : 'static-char'
      const named = className[character.class] || character.class || ''
      button.textContent = (on ? 'Update ' : 'Publish ') + character.name + (named ? (' · ' + named + ' ' + character.level) : '')
      button.addEventListener('click', () => {
        const rank = rankSelect.value
        if (!guildRanks.includes(rank)) {
          setStatus('Pick a rank.')
          return
        }
        guildDraft.rank = rank
        const existing = guildSheets.find((sheet) => sheet.character_id === character.id)
          || guildSheets.find((sheet) => String(sheet.name || '').trim().toLowerCase() === String(character.name || '').trim().toLowerCase())
        if (existing) {
          forceSheet(existing, guild.id, rank)
          return
        }
        setStatus('Publishing ' + character.name + '…')
        publishCharacter(guild.id, character, rank).then(() => {
          const next = readGuildPublish()
          const ranks = next[guild.id] && typeof next[guild.id] === 'object' ? next[guild.id] : {}
          ranks[character.id] = rank
          next[guild.id] = ranks
          writeGuildPublish(next)
          rememberGuildChar(guild.id, character.id)
          rememberGuildWatch(guild.id, character)
          if (canEditGuild(guild.id)) {
            return applyOwnerRank(guild.id, character.id, rank)
          }
          return null
        }).then(() => {
          setStatus(character.name + ' is on this guild.')
          return refresh()
        }).catch((error) => {
          const owned = /owned by someone else/i.test(error.message)
          setStatus(owned ? 'That character was added from another browser.' : error.message)
        })
      })
      bar.append(button)
    }
    block.append(rankLabel, bar)
    panel.append(block)
  }

  let guildView = 'characters'
  let guildItemQuery = ''
  let guildCatalog = null
  let guildCatalogWait = null
  const guildViews = [
    ['characters', 'Characters'],
    ['compare', 'Compare'],
    ['scores', 'Scores'],
    ['upgrades', 'Upgrades'],
    ['bis', 'Best in Slot'],
    ['camps', 'Camps'],
    ['items', 'Items'],
  ]

  function loadGuildCatalog() {
    if (guildCatalog) {
      return Promise.resolve(guildCatalog)
    }
    if (!guildCatalogWait) {
      guildCatalogWait = fetch('guild-items.json').then((response) => {
        if (!response.ok) {
          return {}
        }
        return response.json()
      }).then((json) => {
        guildCatalog = json && typeof json === 'object' && !Array.isArray(json) ? json : {}
        return guildCatalog
      }).catch(() => {
        guildCatalog = {}
        return guildCatalog
      })
    }
    return guildCatalogWait
  }

  function guildById() {
    return guildCatalog && Object.keys(guildCatalog).length > 0 ? guildCatalog : itemIndex
  }

  function guildCanWear(item, sheet) {
    const classes = item && Array.isArray(item.c) ? item.c : null
    if (!classes || classes.length === 0 || classes.length >= 18) {
      return true
    }
    return classes.includes(sheet.class)
  }

  function guildLevelOk(item, sheet) {
    return !item || !item.l || Number(item.l) <= (Number(sheet.level) || 1)
  }

  function guildPositions(item) {
    const slots = new Set(item && Array.isArray(item.s) ? item.s : [])
    const found = []
    for (const [slot] of sheetSlots) {
      const base = slot.replace(/\d+$/, '')
      if (slots.has(slot) || slots.has(base)) {
        found.push(slot)
      }
    }
    return found
  }

  function guildUpgrade(id, item, sheet, byId) {
    if (!item || !guildCanWear(item, sheet) || !guildLevelOk(item, sheet)) {
      return null
    }
    const wearing = sheet.wearing || {}
    const weights = classWeights[sheet.class] || {}
    const score = scoreItem(item, weights)
    let best = null
    for (const position of guildPositions(item)) {
      const currentId = wearing[position]
      if (currentId != null && String(currentId) === String(id)) {
        continue
      }
      const current = currentId != null ? itemOf(byId, currentId) : null
      const gain = Math.round((score - (current ? scoreItem(current, weights) : 0)) * 100) / 100
      if (gain > 0 && (!best || gain > best.gain)) {
        best = { gain, position }
      }
    }
    return best
  }

  function guildBest(sheet, slot, byId) {
    const base = slot.replace(/\d+$/, '')
    const weights = classWeights[sheet.class] || {}
    let best = null
    for (const [id, item] of Object.entries(byId)) {
      if (!item || !guildCanWear(item, sheet) || !guildLevelOk(item, sheet)) {
        continue
      }
      const slots = item.s || []
      if (!slots.includes(slot) && !slots.includes(base)) {
        continue
      }
      const score = scoreItem(item, weights)
      if (!best || score > best.score) {
        best = { id, item, score }
      }
    }
    return best
  }

  function guildWearers(id) {
    const names = []
    for (const sheet of guildSheets) {
      if (Object.values(sheet.wearing || {}).some((worn) => String(worn) === String(id)) && !names.includes(sheet.name)) {
        names.push(sheet.name)
      }
    }
    return names
  }

  function guildMarked(id, mark) {
    return guildSheets.filter((sheet) => (sheet.marks || {})[String(id)] === mark).map((sheet) => sheet.name)
  }

  function paintGuildCharacters(panel, byId) {
    const cast = document.createElement('div')
    cast.className = 'static-cast guild-sheets'
    const head = document.createElement('div')
    head.className = 'sheet-line sheet-head'
    for (const label of ['Name', 'Class', 'Level', 'Rank', 'Score']) {
      const cell = document.createElement('span')
      cell.textContent = label
      head.append(cell)
    }
    cast.append(head)
    const ordered = [...guildSheets].sort((left, right) => String(left.name || '').localeCompare(String(right.name || '')))
    for (const sheet of ordered) {
      const details = document.createElement('details')
      details.className = 'sheet-fold'
      details.id = 'guild-char-' + sheet.character_id
      details.open = sheetOpen.has(sheet.character_id)
      details.addEventListener('toggle', () => {
        if (details.open) {
          sheetOpen.add(sheet.character_id)
        } else {
          sheetOpen.delete(sheet.character_id)
        }
      })
      const summary = document.createElement('summary')
      summary.className = 'sheet-line'
      const name = document.createElement('span')
      name.className = 'sheet-name'
      name.textContent = sheet.name
      const klass = document.createElement('span')
      klass.textContent = className[sheet.class] || sheet.class || ''
      const level = document.createElement('span')
      level.className = 'sheet-level'
      level.textContent = String(sheet.level)
      const rank = document.createElement('span')
      rank.className = 'sheet-rank'
      if (sheet.rank === 'Member') {
        rank.classList.add('is-member')
      } else if (sheet.rank === 'Leader' || sheet.rank === 'Officer') {
        rank.classList.add('is-lead')
      }
      rank.textContent = sheet.rank || '—'
      const rating = sheetGearScore(sheet, byId)
      const score = document.createElement('span')
      score.className = 'sheet-score gear-' + rating.band
      const scoreLabel = document.createElement('span')
      scoreLabel.className = 'sheet-score-label'
      scoreLabel.textContent = 'Score'
      const scoreValue = document.createElement('b')
      scoreValue.textContent = rating.text
      score.append(scoreLabel, scoreValue)
      const share = rating.best > 0 ? Math.round((rating.score / rating.best) * 100) : 0
      score.title = share ? ('Score ' + rating.text + ', ' + share + '% of best in slot') : ('Score ' + rating.text)
      summary.append(name, klass, level, rank, score)
      const body = document.createElement('div')
      body.className = 'sheet-body'
      body.append(sheetActions(sheet, guildSelected))
      const when = whenLabel(sheet.updated_at)
      if (when) {
        const time = document.createElement('p')
        time.className = 'static-when'
        time.textContent = 'Updated ' + when
        body.append(time)
      }
      const doll = paintDoll(sheet.wearing, byId, sheet.class, sheet.level)
      const scoreNode = doll.querySelector('.doll-score b')
      if (scoreNode) {
        scoreNode.classList.add('gear-' + rating.band)
      }
      body.append(doll)
      const wants = Object.entries(sheet.marks || {}).filter((entry) => entry[1] === 'want')
      const haves = Object.entries(sheet.marks || {}).filter((entry) => entry[1] === 'have')
      if (wants.length > 0 || haves.length > 0) {
        const marks = document.createElement('div')
        marks.className = 'static-marks'
        if (wants.length > 0) {
          marks.append(markList(sheet.character_id, 'want', 'Wants', wants, byId, sheet))
        }
        if (haves.length > 0) {
          marks.append(markList(sheet.character_id, 'have', 'Haves', haves, byId, sheet))
        }
        body.append(marks)
      }
      details.append(summary, body)
      cast.append(details)
    }
    panel.append(cast)
  }

  function gearCard(id, item, byId, sheet, bits) {
    const card = document.createElement('article')
    card.className = 'arc-card'
    const head = document.createElement('div')
    head.className = 'arc-card-head'
    const title = itemLink(id, itemLabel(byId, id))
    title.classList.add('arc-item')
    head.append(title)
    if (sheet) {
      const rating = gearRating(item, sheet.class, Number(sheet.level) || 1, byId)
      const score = document.createElement('b')
      score.className = 'sheet-score gear-' + rating.band
      score.textContent = rating.text
      const share = rating.best > 0 ? Math.round((rating.score / rating.best) * 100) : 0
      score.title = share ? (rating.text + ', ' + share + '% of the best in that slot') : rating.text
      head.append(score)
    }
    if (bits.gain) {
      const gain = document.createElement('b')
      gain.className = 'arc-gain'
      gain.textContent = '+' + bits.gain
      head.append(gain)
    }
    card.append(head)
    const statsText = itemStatsText(item)
    if (statsText) {
      const stats = document.createElement('p')
      stats.className = 'arc-stats'
      stats.textContent = statsText
      card.append(stats)
    }
    const meta = document.createElement('p')
    meta.className = 'arc-meta'
    const notes = []
    if (bits.slot) {
      notes.push(bits.slot)
    }
    if (item && item.l) {
      notes.push('Level ' + item.l)
    }
    if (bits.replaces) {
      notes.push('Replaces ' + bits.replaces)
    }
    if (bits.state) {
      notes.push(bits.state)
    }
    const wants = guildMarked(id, 'want')
    if (wants.length) {
      notes.push('Wanted by ' + wants.join(', '))
    }
    meta.textContent = notes.join(' · ')
    if (notes.length) {
      card.append(meta)
    }
    const acts = document.createElement('div')
    acts.className = 'arc-acts'
    const name = item && item.n ? item.n : itemLabel(byId, id)
    acts.append(outsideLink(wikiHref('items', name), 'Wiki'))
    acts.append(outsideLink('https://arcaneledger.tools/item/' + encodeURIComponent(String(id)), 'Arcane'))
    const first = itemDrops(item)[0]
    const atlas = first ? atlasTries(first.npc, first.zone)[0] : null
    if (atlas) {
      acts.append(outsideLink(atlas.href, 'Atlas'))
    }
    card.append(acts)
    const sources = sourceCards(item)
    if (sources) {
      card.append(sources)
    }
    return card
  }

  function paintGuildUpgrades(panel, byId) {
    for (const sheet of guildSheets) {
      const block = document.createElement('section')
      block.className = 'guild-board'
      const title = document.createElement('h2')
      title.textContent = sheet.name + ' · ' + (className[sheet.class] || sheet.class) + ' ' + sheet.level
      block.append(title)
      const rows = []
      for (const [id, item] of Object.entries(byId)) {
        const hit = guildUpgrade(id, item, sheet, byId)
        if (hit) {
          rows.push({ id, item, gain: hit.gain, position: hit.position })
        }
      }
      rows.sort((left, right) => right.gain - left.gain || String(left.item.n || '').localeCompare(String(right.item.n || '')))
      const grid = document.createElement('div')
      grid.className = 'arc-grid'
      for (const row of rows.slice(0, 8)) {
        const wornId = sheet.wearing && sheet.wearing[row.position]
        const worn = wornId != null ? itemLabel(byId, wornId) : ''
        grid.append(gearCard(row.id, row.item, byId, sheet, {
          gain: row.gain,
          slot: row.position,
          replaces: worn && worn !== itemLabel(byId, row.id) ? worn : '',
        }))
      }
      if (rows.length === 0) {
        const empty = document.createElement('p')
        empty.className = 'static-note'
        empty.textContent = 'No upgrades for the gear on this sheet.'
        block.append(empty)
      } else {
        block.append(grid)
      }
      panel.append(block)
    }
  }

  function paintGuildBis(panel, byId) {
    const slots = []
    for (const [slot, label] of sheetSlots) {
      const base = slot.replace(/\d+$/, '')
      if (!slots.some((row) => row.base === base)) {
        slots.push({ base, label })
      }
    }
    for (const sheet of guildSheets) {
      const block = document.createElement('section')
      block.className = 'guild-bis'
      const title = document.createElement('h2')
      title.textContent = sheet.name + ' · ' + (className[sheet.class] || sheet.class) + ' ' + sheet.level
      block.append(title)
      const grid = document.createElement('div')
      grid.className = 'arc-grid'
      for (const slot of slots) {
        const best = guildBest(sheet, slot.base, byId)
        if (!best) {
          continue
        }
        const worn = Object.values(sheet.wearing || {}).some((id) => String(id) === String(best.id))
        const mark = (sheet.marks || {})[String(best.id)]
        let state = ''
        if (worn) {
          state = 'Worn'
        } else if (mark === 'have') {
          state = 'Have'
        } else if (mark === 'want') {
          state = 'Want'
        } else {
          const holders = guildWearers(best.id)
          state = holders.length ? 'On ' + holders.join(', ') : ''
        }
        grid.append(gearCard(best.id, best.item, byId, sheet, { slot: slot.label, state }))
      }
      block.append(grid)
      panel.append(block)
    }
  }

  function paintGuildCamps(panel, byId) {
    const rows = new Map()
    for (const sheet of guildSheets) {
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
            row = { npc: drop[0], zone: drop[1] || '', who: new Map(), items: new Map() }
            rows.set(key, row)
          }
          row.who.set(sheet.name, true)
          const label = itemLabel(byId, id)
          const wanters = row.items.get(label) || []
          if (!wanters.includes(sheet.name)) {
            wanters.push(sheet.name)
          }
          row.items.set(label, wanters)
        }
      }
    }
    const camps = [...rows.values()].sort((left, right) => (right.who.size - left.who.size) || left.npc.localeCompare(right.npc))
    if (camps.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'static-note'
      empty.textContent = 'No wanted drops with a known camp yet.'
      panel.append(empty)
      return
    }
    const zones = new Map()
    for (const camp of camps) {
      const key = camp.zone || 'Unknown zone'
      const list = zones.get(key) || []
      list.push(camp)
      zones.set(key, list)
    }
    for (const [zone, list] of zones) {
      const block = document.createElement('details')
      block.className = 'arc-zone'
      block.open = true
      const summary = document.createElement('summary')
      const heading = document.createElement('span')
      heading.className = 'arc-zone-name'
      heading.textContent = zone
      const count = document.createElement('span')
      count.className = 'guild-meta'
      count.textContent = list.length + (list.length === 1 ? ' camp' : ' camps')
      summary.append(heading, count)
      if (zone !== 'Unknown zone') {
        summary.append(outsideLink(wikiHref('zones', zone), 'Zone wiki'))
      }
      const grid = document.createElement('div')
      grid.className = 'arc-grid'
      for (const camp of list) {
        const card = document.createElement('article')
        card.className = 'arc-card'
        const map = mapSpot(camp.npc, camp.zone)
        if (map) {
          card.append(map)
        }
        const title = document.createElement('div')
        title.className = 'arc-mob-title'
        title.append(outsideLink(wikiHref('npcs', camp.npc), camp.npc))
        const acts = document.createElement('div')
        acts.className = 'arc-acts'
        acts.append(outsideLink(wikiHref('npcs', camp.npc), 'Wiki'))
        const atlas = atlasTries(camp.npc, camp.zone)[0]
        if (atlas) {
          acts.append(outsideLink(atlas.href, 'Atlas'))
        }
        card.append(title, acts)
        for (const [label, who] of camp.items) {
          const line = document.createElement('p')
          line.className = 'arc-meta'
          const found = Object.entries(byId).find((entry) => entry[1] && entry[1].n === label)
          if (found) {
            line.append(itemLink(found[0], label))
            line.append(outsideLink(wikiHref('items', label), 'Wiki'))
          } else {
            line.append(document.createTextNode(label))
          }
          line.append(document.createTextNode(' · ' + who.join(', ')))
          card.append(line)
        }
        grid.append(card)
      }
      block.append(summary, grid)
      panel.append(block)
    }
  }

  function guildItemRows(byId) {
    const query = guildItemQuery.trim().toLowerCase()
    const ids = new Set()
    if (!query) {
      for (const sheet of guildSheets) {
        for (const id of Object.values(sheet.wearing || {})) {
          ids.add(String(id))
        }
        for (const id of Object.keys(sheet.marks || {})) {
          ids.add(String(id))
        }
      }
    } else {
      for (const [id, item] of Object.entries(byId)) {
        if (item && item.n && item.n.toLowerCase().includes(query)) {
          ids.add(String(id))
        }
        if (ids.size >= 40) {
          break
        }
      }
    }
    return [...ids].map((id) => ({ id, name: itemLabel(byId, id) })).sort((left, right) => left.name.localeCompare(right.name))
  }

  function paintGuildItems(panel, byId) {
    const find = document.createElement('input')
    find.className = 'guild-find'
    find.type = 'search'
    find.placeholder = 'Find an item'
    find.setAttribute('aria-label', 'Find an item')
    find.value = guildItemQuery
    const list = document.createElement('div')
    list.className = 'guild-item-list'
    const draw = () => {
      list.replaceChildren()
      for (const row of guildItemRows(byId)) {
        const line = document.createElement('p')
        line.className = 'guild-line'
        line.append(itemLink(row.id, row.name))
        const wants = guildMarked(row.id, 'want')
        const haves = guildMarked(row.id, 'have')
        const worn = guildWearers(row.id)
        if (wants.length) {
          const bit = document.createElement('span')
          bit.className = 'guild-want'
          bit.textContent = ' · Want ' + wants.join(', ')
          line.append(bit)
        }
        if (haves.length) {
          const bit = document.createElement('span')
          bit.className = 'static-have'
          bit.textContent = ' · Have ' + haves.join(', ')
          line.append(bit)
        }
        if (worn.length) {
          line.append(document.createTextNode(' · Worn ' + worn.join(', ')))
        }
        list.append(line)
      }
    }
    find.addEventListener('input', () => {
      guildItemQuery = find.value
      draw()
    })
    panel.append(find, list)
    draw()
  }

  function guildRoster(byId) {
    return [...guildSheets].map((sheet) => {
      const rating = sheetGearScore(sheet, byId)
      const totals = wornTotals(sheet.wearing, byId, classWeights[sheet.class] || {})
      const stats = {}
      for (const [key, value] of totals.stats) {
        stats[key] = value
      }
      return { sheet, rating, stats }
    }).sort((left, right) => (right.rating.score - left.rating.score) || String(left.sheet.name || '').localeCompare(String(right.sheet.name || '')))
  }

  function guildMemberHead(sheet) {
    const cell = document.createElement('th')
    const name = document.createElement('span')
    name.className = 'sheet-name'
    name.textContent = sheet.name
    const meta = document.createElement('span')
    meta.className = 'guild-meta'
    meta.textContent = (className[sheet.class] || sheet.class || '') + ' ' + sheet.level
    cell.append(name, meta)
    return cell
  }

  function paintGuildCompare(panel, byId) {
    const roster = guildRoster(byId)
    const wrap = document.createElement('div')
    wrap.className = 'guild-table-wrap'
    const table = document.createElement('table')
    table.className = 'guild-table guild-compare'
    const head = document.createElement('thead')
    const headRow = document.createElement('tr')
    const slotHead = document.createElement('th')
    slotHead.textContent = 'Slot'
    headRow.append(slotHead)
    for (const row of roster) {
      headRow.append(guildMemberHead(row.sheet))
    }
    head.append(headRow)
    const body = document.createElement('tbody')
    for (const [slot, label] of sheetSlots) {
      const line = document.createElement('tr')
      const slotCell = document.createElement('th')
      const same = sheetSlots.filter((row) => row[1] === label)
      const number = slot.match(/\d+$/)
      slotCell.textContent = same.length > 1 && number ? (label + ' ' + number[0]) : label
      line.append(slotCell)
      const rated = roster.map((row) => {
        const id = row.sheet.wearing && row.sheet.wearing[slot]
        const item = id ? itemOf(byId, id) : null
        const rating = item ? gearRating(item, row.sheet.class, Number(row.sheet.level) || 1, byId) : null
        return { id, item, rating }
      })
      const best = rated.reduce((top, row) => (row.rating && row.rating.score > top ? row.rating.score : top), 0)
      for (const row of rated) {
        const cell = document.createElement('td')
        if (!row.item) {
          cell.textContent = '—'
          cell.className = 'guild-empty'
        } else {
          if (best > 0 && row.rating.score === best) {
            cell.classList.add('is-best')
          }
          const link = itemLink(row.id, itemLabel(byId, row.id))
          link.classList.add('gear-' + row.rating.band)
          const rate = document.createElement('span')
          rate.className = 'slot-rate gear-' + row.rating.band
          rate.textContent = ' ' + row.rating.text
          cell.append(link, rate)
        }
        line.append(cell)
      }
      body.append(line)
    }
    table.append(head, body)
    wrap.append(table)
    panel.append(wrap)
  }

  function paintGuildScores(panel, byId) {
    const roster = guildRoster(byId)
    const board = document.createElement('section')
    board.className = 'guild-board'
    const title = document.createElement('h2')
    title.textContent = 'Gear score'
    const wrap = document.createElement('div')
    wrap.className = 'guild-table-wrap'
    const table = document.createElement('table')
    table.className = 'guild-table'
    const head = document.createElement('thead')
    const headRow = document.createElement('tr')
    for (const label of ['#', 'Name', 'Class', 'Level', 'Rank', 'Score']) {
      const cell = document.createElement('th')
      cell.textContent = label
      headRow.append(cell)
    }
    head.append(headRow)
    const body = document.createElement('tbody')
    roster.forEach((row, index) => {
      const line = document.createElement('tr')
      line.classList.toggle('is-member', row.sheet.rank === 'Member')
      const place = document.createElement('td')
      place.textContent = String(index + 1)
      const name = document.createElement('td')
      name.className = 'sheet-name'
      name.textContent = row.sheet.name
      const klass = document.createElement('td')
      klass.textContent = className[row.sheet.class] || row.sheet.class || ''
      const level = document.createElement('td')
      level.textContent = String(row.sheet.level)
      const rank = document.createElement('td')
      rank.className = 'guild-rank'
      rank.textContent = row.sheet.rank || ''
      const score = document.createElement('td')
      score.className = 'sheet-score gear-' + row.rating.band
      const share = row.rating.best > 0 ? Math.round((row.rating.score / row.rating.best) * 100) : 0
      score.textContent = row.rating.text
      score.title = share ? (row.rating.text + ', ' + share + '% of best in slot') : row.rating.text
      line.append(place, name, klass, level, rank, score)
      body.append(line)
    })
    table.append(head, body)
    wrap.append(table)
    board.append(title, wrap)
    panel.append(board)

    const stats = document.createElement('section')
    stats.className = 'guild-board'
    const statsTitle = document.createElement('h2')
    statsTitle.textContent = 'Stats'
    const statWrap = document.createElement('div')
    statWrap.className = 'guild-table-wrap'
    const statTable = document.createElement('table')
    statTable.className = 'guild-table guild-stats'
    const statHead = document.createElement('thead')
    const statHeadRow = document.createElement('tr')
    const statLabel = document.createElement('th')
    statLabel.textContent = 'Stat'
    statHeadRow.append(statLabel)
    for (const row of roster) {
      statHeadRow.append(guildMemberHead(row.sheet))
    }
    statHead.append(statHeadRow)
    const statBody = document.createElement('tbody')
    for (const key of gearStats) {
      const values = roster.map((row) => Number(row.stats[key]) || 0)
      if (!values.some((value) => value !== 0)) {
        continue
      }
      const best = Math.max(...values)
      const line = document.createElement('tr')
      const label = document.createElement('th')
      label.textContent = statLabel(key)
      line.append(label)
      for (const value of values) {
        const cell = document.createElement('td')
        if (!value) {
          cell.textContent = '—'
          cell.className = 'guild-empty'
        } else {
          cell.textContent = signed(value)
          if (value === best) {
            cell.classList.add('gear-top')
          } else if (best > 0) {
            cell.classList.add('gear-' + gearBand(value, best))
          }
        }
        line.append(cell)
      }
      statBody.append(line)
    }
    statTable.append(statHead, statBody)
    statWrap.append(statTable)
    stats.append(statsTitle, statWrap)
    panel.append(stats)
  }

  function paintGuildViews(panel) {
    if (!guildCatalog) {
      loadGuildCatalog().then(() => {
        if (!guildBusy()) {
          paintGuild()
        }
      })
    }
    const byId = guildById()
    const bar = document.createElement('div')
    bar.className = 'guild-views'
    bar.setAttribute('role', 'tablist')
    bar.setAttribute('aria-label', 'Guild')
    for (const [id, label] of guildViews) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = label
      button.setAttribute('aria-pressed', guildView === id ? 'true' : 'false')
      button.addEventListener('click', () => {
        guildView = id
        paintGuild()
      })
      bar.append(button)
    }
    panel.append(bar)
    switch (guildView) {
      case 'characters':
        paintGuildCharacters(panel, byId)
        break
      case 'compare':
        paintGuildCompare(panel, byId)
        break
      case 'scores':
        paintGuildScores(panel, byId)
        break
      case 'upgrades':
        paintGuildUpgrades(panel, byId)
        break
      case 'bis':
        paintGuildBis(panel, byId)
        break
      case 'camps':
        paintGuildCamps(panel, byId)
        break
      case 'items':
        paintGuildItems(panel, byId)
        break
      default: {
        const unknown = guildView
        throw new Error('Unknown guild view ' + unknown)
      }
    }
  }

  let painting = false
  let guildAsked = ''

  function paintGuild() {
    paintGuildList()
    const panel = document.getElementById('panel-guild')
    if (!panel) {
      return
    }
    panel.replaceChildren()
    const guild = guilds.find((row) => row.id === guildSelected)
    if (guild && guildAsked !== guild.id) {
      guildAsked = guild.id
      askSkin({ type: 'guild', id: guild.id })
    }
    const head = document.createElement('div')
    head.className = 'guild-head'
    const title = document.createElement('h1')
    title.textContent = guild ? guild.name : 'Guild'
    head.append(title)
    if (!guild) {
      panel.append(head)
      const note = document.createElement('p')
      note.className = 'static-note'
      note.textContent = 'Create a guild, or join one with an invite code.'
      panel.append(note)
      return
    }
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
    head.append(code, invite, ownerTools(guild.name, guild.id, 'guild'))
    panel.append(head)
    paintGuildArcane(panel, guild)

    if (guildSheets.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'static-empty'
      empty.textContent = 'No characters on this guild yet.'
      panel.append(empty)
      return
    }
    const wrap = document.createElement('div')
    wrap.className = 'guild-table-wrap'
    const table = document.createElement('table')
    table.className = 'guild-table'
    const tableHead = document.createElement('thead')
    const headRow = document.createElement('tr')
    for (const label of ['Name', 'Level', 'Class', 'Rank']) {
      const cell = document.createElement('th')
      cell.textContent = label
      headRow.append(cell)
    }
    tableHead.append(headRow)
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
      name.className = 'guild-open'
      name.textContent = sheet.name
      name.addEventListener('click', () => {
        guildView = 'characters'
        sheetOpen.add(sheet.character_id)
        paintGuild()
        const card = document.getElementById('guild-char-' + sheet.character_id)
        if (card) {
          card.scrollIntoView({ block: 'start' })
        }
      })
      const level = document.createElement('td')
      level.textContent = String(sheet.level)
      const named = document.createElement('td')
      named.textContent = className[sheet.class] || sheet.class || ''
      const rank = document.createElement('td')
      rank.className = 'guild-rank'
      if (canEditGuild(guild.id)) {
        const pick = document.createElement('select')
        pick.setAttribute('aria-label', sheet.name + ' rank')
        for (const value of guildRanks) {
          const option = document.createElement('option')
          option.value = value
          option.textContent = value
          pick.append(option)
        }
        pick.value = guildRanks.includes(sheet.rank) ? sheet.rank : 'Member'
        pick.addEventListener('change', () => {
          applyOwnerRank(guild.id, sheet.character_id, pick.value).then(() => {
            setStatus(sheet.name + ' is ' + pick.value + '.')
            return refresh()
          }).catch((error) => setStatus(error.message))
        })
        rank.append(pick)
      } else {
        rank.textContent = sheet.rank || ''
      }
      row.append(name, level, named, rank)
      body.append(row)
    }
    table.append(tableHead, body)
    wrap.append(table)
    panel.append(wrap)
    if (shownGrant) {
      const grant = document.createElement('p')
      grant.className = 'static-note'
      grant.textContent = shownGrant
      panel.append(grant)
    }
    paintGuildViews(panel)
  }

  function paintPermissions() {
    const panel = document.getElementById('panel-permissions')
    if (!panel) {
      return
    }
    panel.replaceChildren()
    const title = document.createElement('h1')
    title.textContent = 'Permissions'
    panel.append(title)
    const guild = guilds.find((row) => row.id === guildSelected)
    if (guild) {
      const current = document.createElement('p')
      current.className = 'static-note'
      const role = groupRole(guild.id)
      current.textContent = guild.name + (role === 'owner' ? ' · You are the owner' : role === 'editor' ? ' · You are an editor' : ' · You can view this guild')
      panel.append(current)
      panel.append(ownerTools(guild.name, guild.id, 'guild'))
      if (shownGrant) {
        const grant = document.createElement('p')
        grant.className = 'static-note'
        grant.textContent = shownGrant
        panel.append(grant)
      }
      if (role === 'owner') {
        const list = document.createElement('div')
        list.className = 'perm-editors'
        for (const editor of guildEditors) {
          const row = document.createElement('div')
          row.className = 'perm-editor'
          const name = document.createElement('span')
          name.textContent = editor.label || 'Editor'
          const remove = document.createElement('button')
          remove.type = 'button'
          remove.textContent = 'Remove'
          remove.addEventListener('click', () => {
            api('/rest/v1/rpc/remove_group_editor', {
              method: 'POST',
              headers: roomHeaders(),
              body: JSON.stringify({
                p_static_id: guild.id,
                p_secret: groupKey(guild.id),
                p_editor_id: editor.id,
              }),
            }).then(() => {
              setStatus((editor.label || 'Editor') + ' removed.')
              return refresh()
            }).catch((error) => setStatus(error.message))
          })
          row.append(name, remove)
          list.append(row)
        }
        if (guildEditors.length === 0) {
          const empty = document.createElement('p')
          empty.className = 'static-note'
          empty.textContent = 'No editors yet.'
          list.append(empty)
        }
        panel.append(list)
      }
    }
    const cards = [
      ['View', 'Anyone can open the guild, see the roster, and use the invite code to join.'],
      ['Your character', 'The browser that published a character is the only one that can update it. That person can also remove their own character.'],
      ['Owner', 'The owner can delete the guild, change ranks, remove any character, give ownership, and add editors. Copy guild key to manage it from another browser.'],
      ['Editor', 'An editor can change ranks and remove characters. An editor cannot delete the guild, give ownership, or add editors.'],
      ['Give ownership', 'Give ownership makes a one-time link. The new owner opens it, or pastes the code and presses Accept ownership. The old owner key then stops working.'],
      ['Add editor', 'Add editor makes an editor key. Send that key to the person who should help. They paste it into Guild key and press Use key. Remove takes that permission back.'],
    ]
    const grid = document.createElement('div')
    grid.className = 'perm-grid'
    for (const [heading, text] of cards) {
      const card = document.createElement('article')
      card.className = 'perm-card'
      const name = document.createElement('h2')
      name.textContent = heading
      const body = document.createElement('p')
      body.textContent = text
      card.append(name, body)
      grid.append(card)
    }
    panel.append(grid)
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
    const secret = crypto.randomUUID()
    const created = await api('/rest/v1/rpc/create_group', {
      method: 'POST',
      headers: roomHeaders(),
      body: JSON.stringify({ p_name: name, p_secret: secret }),
    })
    const row = Array.isArray(created) ? created[0] : created
    if (row && row.id) {
      keepGroupKey(row.id, secret)
      keepGroupRole(row.id, 'owner')
      prefs.selected = row.id
      writePrefs(prefs)
    }
  }

  async function publishCharacter(groupId, character, rank) {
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
    const body = {
      p_static_id: groupId,
      p_character_id: character.id,
      p_name: character.name,
      p_class: character.class,
      p_level: Number(character.level) || 1,
      p_wearing: wearing,
      p_marks: marks,
      p_rank: guildRanks.includes(rank) ? rank : '',
    }
    const secrets = secretCandidates(character.id)
    if (secrets.length === 0) {
      secrets.push(secretFor(character.id))
    }
    let lastError = null
    for (const secret of secrets) {
      try {
        await api('/rest/v1/rpc/publish_sheet', {
          method: 'POST',
          headers: roomHeaders(),
          body: JSON.stringify({ ...body, p_secret: secret }),
        })
        keepSecret(character.id, secret)
        return
      } catch (error) {
        lastError = error
        if (!/owned by someone else/i.test(error.message)) {
          throw error
        }
      }
    }
    throw lastError || new Error('Could not update ' + character.name + '.')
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
      const note = localSnapshot()
        ? document.createElement('p')
        : arcaneSetupNote(' once. This page reads the save on this computer.')
      if (localSnapshot()) {
        note.className = 'static-note'
        const ledger = document.createElement('a')
        ledger.href = 'https://arcaneledger.tools/'
        ledger.target = '_blank'
        ledger.rel = 'noreferrer'
        ledger.textContent = 'Open Arcane Ledger'
        note.append(ledger, document.createTextNode(' in this browser. This page reads that save, including the characters already stored there.'))
      }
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
      card.append(title, sheetActions(sheet, prefs.selected))
      const when = whenLabel(sheet.updated_at)
      if (when) {
        const time = document.createElement('p')
        time.className = 'static-when'
        time.textContent = 'Updated ' + when
        card.append(time)
      }
      card.append(paintDoll(sheet.wearing, byId, sheet.class, sheet.level))
      const wants = Object.entries(sheet.marks || {}).filter((entry) => entry[1] === 'want')
      const haves = Object.entries(sheet.marks || {}).filter((entry) => entry[1] === 'have')
      if (wants.length > 0 || haves.length > 0) {
        const marks = document.createElement('div')
        marks.className = 'static-marks'
        if (wants.length > 0) {
          marks.append(markList(sheet.character_id, 'want', 'Wants', wants, byId, sheet))
        }
        if (haves.length > 0) {
          marks.append(markList(sheet.character_id, 'have', 'Haves', haves, byId, sheet))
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
    if (painting) {
      return
    }
    painting = true
    try {
      paintNow(root)
    } finally {
      painting = false
    }
  }

  function paintNow(root) {
    paintList(root)
    paintPeople(root)
    paintLevels(root)
    paintPermissions()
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
      panel.append(ownerTools(group.name, group.id, 'static'))
    }
    if (!group) {
      const note = document.createElement('p')
      note.className = 'static-note'
      note.textContent = 'Create a static for a group. The list is every static in the community, and you can publish into more than one.'
      panel.append(note)
      return
    }
    if (!guildCatalog) {
      loadGuildCatalog().then(() => {
        const current = document.getElementById('statics')
        if (current && !guildBusy()) {
          paint(current)
        }
      })
    }
    const byId = guildById()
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
    if (await claimOwnedGroups()) {
      await loadGroups()
    }
    await checkGroupRole(guildSelected)
    await checkGroupRole(prefs.selected)
    await loadGuildEditors()
    await loadSheets()
    await loadGuildSheets()
    syncGuildWatch()
    paint(document.getElementById('statics'))
    await applyShareFromPage()
    await syncGuildFromRoster()
  }

  function savedTab() {
    if (location.hash === '#statics') {
      return 'statics'
    }
    if (location.hash === '#levels') {
      return 'levels'
    }
    if (location.hash === '#permissions') {
      return 'permissions'
    }
    return 'guild'
  }

  function showTab(tab) {
    const root = document.getElementById('statics')
    const levels = tab === 'levels'
    const guild = tab === 'guild'
    const permissions = tab === 'permissions'
    const statics = !levels && !guild && !permissions
    root.classList.toggle('is-levels', levels)
    root.classList.toggle('is-guild', guild || permissions)
    document.getElementById('tab-statics').setAttribute('aria-selected', statics ? 'true' : 'false')
    document.getElementById('tab-levels').setAttribute('aria-selected', levels ? 'true' : 'false')
    document.getElementById('tab-guild').setAttribute('aria-selected', guild ? 'true' : 'false')
    document.getElementById('tab-permissions').setAttribute('aria-selected', permissions ? 'true' : 'false')
    document.querySelector('.static-people').hidden = !statics
    document.getElementById('panel-statics').hidden = !statics
    document.getElementById('panel-levels').hidden = !levels
    document.getElementById('panel-guild').hidden = !guild
    document.getElementById('panel-permissions').hidden = !permissions
    const staticSide = document.querySelector('.static-side-statics')
    const guildSide = document.querySelector('.static-side-guilds')
    if (staticSide) {
      staticSide.hidden = guild || permissions
    }
    if (guildSide) {
      guildSide.hidden = !(guild || permissions)
    }
    try {
      localStorage.setItem('mm-statics-tab', permissions ? 'permissions' : guild ? 'guild' : levels ? 'levels' : 'statics')
    } catch {
      /* The tab still changes for this visit. */
    }
    const next = permissions ? '#permissions' : guild ? '#guild' : levels ? '#levels' : '#statics'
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
        showTab(tab === 'levels' || tab === 'guild' || tab === 'permissions' ? tab : 'statics')
        paint(root)
      })
    }
    const pendingOwn = (new URLSearchParams(location.search).get('own') || '').trim()
    pullArcaneSave()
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
      syncGuildFromRoster()
    })
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') {
        return
      }
      askSkin({ type: 'refresh' })
      refresh().then(() => pullShareFromClipboard()).catch((error) => setStatus(error.message))
    })
    window.addEventListener('focus', () => {
      pullShareFromClipboard()
    })
    document.addEventListener('paste', (event) => {
      const text = event.clipboardData ? event.clipboardData.getData('text') : ''
      if (!characterFromShare(text)) {
        return
      }
      const panel = document.getElementById('panel-guild')
      if (!panel || panel.hidden) {
        return
      }
      event.preventDefault()
      applyShareLink(text, false)
    })
    const pendingJoin = (() => {
      const query = (new URLSearchParams(location.search).get('join') || '').trim().toUpperCase()
      const hash = location.hash.match(/^#guild\/([A-Za-z0-9]+)/)
      return query || (hash ? hash[1].toUpperCase() : '')
    })()
    const start = pendingOwn
      ? acceptOwnership(pendingOwn).then(() => {
        setStatus('You own this now.')
        showTab('guild')
      }).catch((error) => {
        setStatus(error.message)
      })
      : Promise.resolve()
    start.then(() => refresh()).then(() => {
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
