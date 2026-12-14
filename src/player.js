// La interfaz solo conoce estados y acciones. Cada motor libera por completo
// sus recursos antes de cambiar la señal o volver a intentar una conexión.
const retryDelays = [1000, 2000, 4000]
const stallTimeout = 25000
let nextSession = 0

function bounds(container) {
  const box = container.getBoundingClientRect()
  return [box.left, box.top, box.width, box.height, window.innerWidth, window.innerHeight]
}

function androidEngine(bridge, container, session) {
  function resize() {
    bridge.resize(...bounds(container).map(Math.round))
  }
  return {
    start(url, muted) {
      window.nexoraAndroidState = (id, state) => {
        if (id !== session.id || !session.current()) return
        if (state === 'loading') session.loading()
        if (state === 'playing') session.playing()
        if (state === 'error') session.fail()
      }
      resize()
      bridge.setMuted(muted)
      bridge.play(url, session.id)
    },
    resize,
    mute: (muted) => bridge.setMuted(muted),
    close() {
      delete window.nexoraAndroidState
      bridge.stop()
    },
  }
}

function tizenEngine(avplay, container, session) {
  const surface = document.createElement('object')
  surface.type = 'application/avplayer'
  surface.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none'
  let awake = false
  function keepAwake(enabled) {
    if (enabled === awake) return
    try {
      const app = window.webapis.appcommon
      const states = app.AppCommonScreenSaverState
      app.setScreenSaver(enabled ? states.SCREEN_SAVER_OFF : states.SCREEN_SAVER_ON)
      awake = enabled
    } catch {
      /* Algunos firmwares no exponen AppCommon. */
    }
  }
  function resize() {
    const [x, y, w, h, vw, vh] = bounds(container)
    // Las unidades de AVPlay son siempre 1920 × 1080, incluso en UHD.
    const dx = Math.max(0, Math.round((1920 * x) / vw))
    const dy = Math.max(0, Math.round((1080 * y) / vh))
    const dw = Math.min(1920 - dx, Math.round((1920 * w) / vw))
    const dh = Math.min(1080 - dy, Math.round((1080 * h) / vh))
    if (dw > 0 && dh > 0) avplay.setDisplayRect(dx, dy, dw, dh)
  }
  return {
    start(url) {
      container.insertBefore(surface, container.firstChild)
      avplay.open(url)
      resize()
      avplay.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX')
      avplay.setListener({
        onbufferingstart: session.loading,
        oncurrentplaytime: session.progress,
        onstreamcompleted: () => session.fail(),
        onerror: () => session.fail(),
      })
      avplay.prepareAsync(
        () => {
          if (!session.current()) return
          try {
            avplay.play()
          } catch {
            session.fail()
          }
        },
        () => session.fail(),
      )
    },
    resize,
    keepAwake,
    close() {
      keepAwake(false)
      try { avplay.stop() } catch (_) {}
      try { avplay.close() } finally { surface.remove() }
    },
  }
}

// No se descarga ni evalúa Hls.js en los televisores con adaptador propio.
let library
function loadHls() {
  if (window.Hls || !window.MediaSource) return Promise.resolve(window.Hls)
  if (!library) {
    library = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = './hls.min.js'
      // Una solicitud colgada no debe retener todas las sesiones futuras.
      const timer = setTimeout(finish, 12000)
      function finish() {
        clearTimeout(timer)
        library = null
        script.onload = script.onerror = null
        script.remove()
        if (window.Hls) resolve(window.Hls)
        else reject(new Error('Hls.js'))
      }
      script.onload = script.onerror = finish
      document.head.appendChild(script)
    })
  }
  return library
}

function webEngine(video, session, preferNative = true) {
  let hls
  const listeners = {
    playing: session.playing,
    waiting: session.loading,
    timeupdate: () => session.progress(video.currentTime),
    ended: () => session.fail(),
    error: () => session.fail(),
  }
  const nativeHls =
    video.canPlayType('application/vnd.apple.mpegurl') || video.canPlayType('application/x-mpegURL')

  function begin(url, Hls) {
    if (!session.current()) return
    if (nativeHls && preferNative && /SamsungBrowser|SMART-TV|Tizen/i.test(navigator.userAgent || '')) {
      video.src = url
    } else if (Hls && Hls.isSupported()) {
      const { deviceMemory, hardwareConcurrency } = window.navigator
      // Los motores antiguos suelen omitir ambas propiedades. En ese caso
      // arrancamos con el perfil de menor consumo y dejamos que ABR se adapte.
      const compact = (deviceMemory || hardwareConcurrency || 2) <= 2
      hls = new Hls({
        capLevelToPlayerSize: true,
        lowLatencyMode: false,
        maxBufferLength: compact ? 10 : 15,
        maxMaxBufferLength: compact ? 16 : 24,
        maxBufferSize: (compact ? 5 : 8) * 1024 * 1024,
        backBufferLength: compact ? 0 : 6,
      })
      hls.on(Hls.Events.ERROR, (_, error) => {
        const status = error.response && error.response.code
        if ([401, 403, 451].includes(status)) {
          session.fail('La emisora restringe el acceso a esta señal.')
        } else if (error.fatal) {
          session.fail()
        }
      })
      hls.loadSource(url)
      if (!session.current()) return
      hls.attachMedia(video)
    } else if (nativeHls) {
      video.src = url
    } else {
      session.fail('Este navegador no admite la reproducción de esta señal.')
      return
    }
    if (!session.current()) return
    const pending = video.play()
    if (pending)
      pending.catch((error) => {
        session.fail(error.name === 'NotAllowedError' ? 'Pulsa reproducir para iniciar la señal.' : null)
      })
  }
  return {
    start(url, muted) {
      video.muted = muted
      Object.keys(listeners).forEach((key) => video.addEventListener(key, listeners[key]))
      if (nativeHls && (!window.MediaSource || (preferNative && /SamsungBrowser|SMART-TV|Tizen/i.test(navigator.userAgent || '')))) {
        begin(url)
      } else {
        loadHls()
          .then(
            (Hls) => begin(url, Hls),
            () => {
              if (nativeHls) begin(url)
              else session.fail()
            },
          )
          .catch(() => session.fail())
      }
    },
    mute(muted) {
      video.muted = muted
    },
    close() {
      Object.keys(listeners).forEach((key) => video.removeEventListener(key, listeners[key]))
      try {
        if (hls) hls.destroy()
      } finally {
        hls = null
        video.pause()
        video.removeAttribute('src')
        video.load()
      }
    },
  }
}

export function createPlayer({ video, container, onState }) {
  const android = window.NexoraAndroid
  const avplay = window.webapis && window.webapis.avplay
  const platform = android ? 'android' : avplay ? 'tizen' : 'web'
  const canMute = platform !== 'tizen'
  let active, engine, url, retryTimer, watchdog, stableTimer
  let retries = 0
  let muted = false
  let disposed = false
  let offline = false

  function release() {
    // Invalidar primero. close(), load() y destroy() pueden generar eventos.
    active = null
    offline = false
    clearTimeout(retryTimer)
    clearTimeout(watchdog)
    clearTimeout(stableTimer)
    document.documentElement.removeAttribute('data-player')
    if (engine) {
      try {
        engine.close()
      } catch {
        /* El sistema ya liberó el decodificador. */
      }
      engine = null
    }
  }

  function fail(message) {
    release()
    if (!message && window.navigator.onLine === false) {
      offline = true
      onState('retrying', 'Sin conexión. Esperando internet…')
      return
    }
    if (message || retries >= retryDelays.length) {
      url = null
      onState('error', message || 'No se pudo conectar. Revisa internet o prueba otro canal.')
      return
    }
    const delay = retryDelays[retries++]
    retryTimer = setTimeout(connect, delay)
    onState('retrying', 'Reconectando… ' + retries + ' de ' + retryDelays.length)
  }

  function connect() {
    if (!url || active || document.hidden || disposed) return
    clearTimeout(retryTimer)
    offline = false
    let state, position
    let lastAdvance = Date.now()

    function checkProgress() {
      if (!session.current()) return
      const remaining = stallTimeout - (Date.now() - lastAdvance)
      if (remaining <= 0) session.fail()
      else watchdog = setTimeout(checkProgress, remaining)
    }
    function monitor() {
      lastAdvance = Date.now()
      clearTimeout(watchdog)
      watchdog = setTimeout(checkProgress, stallTimeout)
    }

    const session = {
      id: ++nextSession,
      current: () => active === session,
      fail(message) {
        if (session.current()) fail(message)
      },
      loading() {
        if (!session.current() || state === 'loading') return
        state = 'loading'
        if (engine && engine.keepAwake) engine.keepAwake(false)
        clearTimeout(stableTimer)
        // En web y Tizen, alternar entre carga y reproducción sin avanzar
        // no debe reiniciar el plazo de recuperación indefinidamente.
        if (android || position === undefined) monitor()
        onState('loading', 'Conectando…')
      },
      playing() {
        if (!session.current() || state === 'playing') return
        state = 'playing'
        if (engine && engine.keepAwake) engine.keepAwake(true)
        // Media3 informa cada transición a buffering. Los demás motores
        // reportan la posición y también permiten detectar un reloj congelado.
        if (android) clearTimeout(watchdog)
        else if (position === undefined) {
          position = 0
          monitor()
        }
        stableTimer = setTimeout(() => {
          retries = 0
        }, 30000)
        onState('playing', '')
      },
      progress(value) {
        if (!session.current() || value === position) return
        position = value
        lastAdvance = Date.now()
        if (value > 0) session.playing()
      },
    }
    active = session
    document.documentElement.setAttribute('data-player', platform)
    session.loading()
    if (!session.current()) return
    try {
      engine = android
        ? androidEngine(android, container, session)
        : avplay
          ? tizenEngine(avplay, container, session)
          : webEngine(video, session, retries % 2 === 0)
      engine.start(url, muted)
    } catch {
      session.fail()
    }
  }

  function visibility() {
    if (!url) return
    if (document.hidden) release()
    else if (!active) connect()
  }
  function online() {
    if (offline) connect()
  }
  window.addEventListener('online', online)
  document.addEventListener('visibilitychange', visibility)

  function stop() {
    url = null
    release()
    onState('stopped', '')
  }

  return {
    canMute,
    play(channel) {
      if (disposed) return
      let source
      try {
        source = new URL(channel.stream)
        if (source.protocol !== 'https:' || source.username || source.password) throw new Error()
      } catch {
        release()
        url = null
        onState('error', 'No hay una señal segura disponible.')
        return
      }
      if (active && source.href === url) return
      release()
      url = source.href
      retries = 0
      connect()
    },
    stop,
    resize() {
      if (!engine || !engine.resize) return
      try {
        engine.resize()
      } catch {
        fail()
      }
    },
    toggleMute() {
      if (canMute) {
        muted = !muted
        if (engine) engine.mute(muted)
      }
      return muted
    },
    destroy() {
      disposed = true
      window.removeEventListener('online', online)
      document.removeEventListener('visibilitychange', visibility)
      stop()
    },
  }
}
