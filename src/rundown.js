// One write keeps the working rundown and its rollback copy together.
// Only content crosses this boundary. Never restore rehearsal or output state.
function openRundown(sample, scenes, slidesFor, showStatus) {
  const key = '180.present.rundown.v2'
  const legacy = '180.present.rundown.v1'
  const maxBytes = 2 * 1024 * 1024
  const encode = cues => JSON.stringify({format:'180-present', version:1, cues})
  const size = text => new TextEncoder().encode(text).length
  const validText = s => typeof s === 'string' && s.trim() && !/[\x00-\x08\x0b-\x1f\x7f]/.test(s)

  function validate(input) {
    if (!Array.isArray(input) || !input.length || input.length > 500)
      throw Error('A rundown needs 1 to 500 cues.')
    const cues = input.map((cue, i) => {
      const {name, s, slides} = cue || {}
      if (!validText(name) || name.length > 38 || name.includes('\n') ||
          typeof s !== 'string' || !Object.hasOwn(scenes, s) || !Array.isArray(slides))
        throw Error('Check the name, scene and slides for cue '+(i+1)+'.')
      if ((slidesFor(s) && !slides.length) || slides.some(t =>
          !validText(t) || t.split('\n').some(line => !line.trim()) || t.split('\n').length > 2) ||
          slides.join('\n\n').length > 9000)
        throw Error('Check cue '+(i+1)+'. Use one or two lines per slide and up to 9,000 characters per cue.')
      return {name, s, slides:[...slides]}
    })
    if (size(encode(cues)) > maxBytes) throw Error('This rundown exceeds 2 MB. Split it into smaller files.')
    return cues
  }

  function decode(text) {
    if (size(text) > maxBytes) throw Error('Choose a backup up to 2 MB.')
    let data
    try { data = JSON.parse(text) }
    catch { throw Error('Cannot read this backup. Choose a valid 180 Present JSON file.') }
    if (Array.isArray(data)) return validate(data)
    if (data?.format !== '180-present' || data.version !== 1)
      throw Error('Unrecognized backup or version. Choose a version 1 backup from 180 Present.')
    return validate(data.cues)
  }

  let current = sample, previous = null, original, dirty = false, problem = ''
  function status(message, issue = '') {
    problem = issue
    showStatus(message, issue)
  }
  function read() {
    const value = localStorage.getItem(key)
    return value === null ? {v:1, raw:localStorage.getItem(legacy)} : {v:2, raw:value}
  }
  function unchanged(snapshot) {
    return original && original.v === snapshot.v && original.raw === snapshot.raw
  }
  function conflict() {
    status('Another tab changed the saved rundown. Download your copy before reloading.', 'conflict')
  }
  function unavailable() {
    status('Session only. Download a backup before closing this tab.', 'retry')
  }
  function load() {
    try { original = read() } catch { unavailable(); return }
    if (original.raw === null) {
      status('Sample rundown · edits autosave here')
      return
    }
    try {
      if (original.v === 1) current = validate(JSON.parse(original.raw))
      else {
        const snapshot = JSON.parse(original.raw)
        if (snapshot?.version !== 2) throw Error()
        if (snapshot.previous !== null) {
          try { previous = validate(snapshot.previous) } catch { /* current can still be valid */ }
        }
        current = validate(snapshot.current)
      }
      status('Restored from this browser')
    } catch {
      const recovered = previous
      current = recovered || sample
      previous = null
      status((recovered ? 'Opened the previous version.' : 'Showing sample cues.')+
        ' Saved data is unreadable. Autosave paused.', 'repair')
    }
  }

  function persist(repair = false) {
    if (problem === 'repair' && !repair) return
    try {
      const snapshot = read()
      // Storage can become available after an initial read failure.
      if (!original && snapshot.raw === null) original = snapshot
      if (!unchanged(snapshot)) { conflict(); return }
      const raw = JSON.stringify({version:2, current, previous})
      localStorage.setItem(key, raw)
      original = {v:2, raw}
      dirty = false
      status('Saved in this browser')
    } catch { unavailable() }
  }

  load()
  window.addEventListener('storage', event => {
    if (event.key !== null && event.key !== key && event.key !== legacy) return
    try { if (!unchanged(read())) conflict() } catch { unavailable() }
  })
  window.addEventListener('beforeunload', event => {
    if (dirty) { event.preventDefault(); event.returnValue = true }
  })
  return {
    get current() { return current },
    get previous() { return previous },
    get problem() { return problem },
    save(input) {
      const next = validate(input)
      if (encode(next) === encode(current)) return
      previous = current
      current = next
      dirty = true
      persist()
    },
    retry: () => persist(true),
    encode, decode, maxBytes
  }
}
