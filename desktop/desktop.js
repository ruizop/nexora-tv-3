// Las pestañas abiertas renuevan la sesión. No se envía información de uso.
const exitButton = document.getElementById('exit')
const ping = () => fetch('/session', { cache: 'no-store' }).catch(() => {})
const timer = setInterval(ping, 30000)
window.addEventListener('pageshow', ping)
if (exitButton) {
  const items = [...document.querySelectorAll('nav a'), exitButton]
  document.addEventListener('keydown', (e) => {
    const i = items.indexOf(document.activeElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      items[i === -1 ? 0 : (i + items.length + (e.key === 'ArrowDown' ? 1 : -1)) % items.length].focus()
    } else if (i === -1 && e.key === 'Enter') {
      e.preventDefault()
      items[0].click()
    }
  })
  exitButton.onclick = async () => {
    if (!confirm('¿Cerrar Nexora TV en este equipo?')) return
    try {
      const res = await fetch('/quit', { method: 'POST', headers: { 'X-Nexora': 'close' } })
      if (!res.ok) throw Error()
      clearInterval(timer)
      window.dispatchEvent(new Event('nexora-exit'))
      document.body.innerHTML =
        '<main><h1>Nexora TV se cerró.</h1><p>Ya puedes cerrar esta pestaña. Para volver a ver televisión, abre Nexora TV otra vez.</p></main>'
    } catch {
      alert('Cierra las pestañas de Nexora TV. El programa se cerrará al dejar de recibir actividad.')
    }
  }
} else {
  const brand = document.querySelector('.brand')
  if (brand) {
    const home = document.createElement('button')
    home.textContent = 'Inicio'
    home.className = 'desktop-home'
    home.onclick = () => {
      location.href = 'inicio.html'
    }
    home.addEventListener('keydown', (e) => e.stopPropagation())
    brand.after(home)
  }
}
if (typeof BroadcastChannel !== 'undefined') {
  const channel = new BroadcastChannel('nexora-desktop')
  channel.onmessage = (event) => {
    if (event.data === 'shutdown') {
      clearInterval(timer)
      for (const video of document.querySelectorAll('video')) video.pause()
      location.replace('about:blank')
    }
  }
  window.addEventListener('nexora-exit', () => channel.postMessage('shutdown'))
}
