// Nunca se comparte location.href. El QR y WhatsApp usan la misma raíz pública.
export function setupShare() {
  const dialog = document.getElementById('shareDialog')
  const open = document.getElementById('share')
  const exit = document.getElementById('shareClose')
  const copy = document.getElementById('copyLink')
  const link = document.getElementById('publicLink')
  const status = document.getElementById('copied')
  const whatsapp = document.getElementById('whatsapp')
  const url = link.textContent.trim()
  const tv = !!(window.tizen || window.webapis?.avplay || window.NexoraAndroid)
  if (tv) document.getElementById('sendOptions').hidden = true
  if (location.origin + '/' === url) {
    document.getElementById('shareNote').textContent =
      'Tus listas, tu PIN y tus favoritos permanecen en este dispositivo.'
  }
  whatsapp.href =
    'https://wa.me/?text=' +
    encodeURIComponent(
      'Te comparto Nexora TV. Abre el enlace y elige un canal. No necesitas registrarte. ' + url,
    )
  open.onclick = () => {
    status.textContent = ''
    dialog.showModal()
    ;(tv ? exit : whatsapp).focus()
  }
  const close = () => {
    if (!dialog.open) return false
    dialog.close()
    open.focus()
    return true
  }
  exit.onclick = close
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(url)
      status.textContent = 'Enlace copiado'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(link)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      status.textContent = 'Enlace seleccionado. Usa Copiar en tu navegador.'
    }
  }
  function handle(key, event) {
    if (!dialog.open) return false
    const items = tv ? [exit] : [exit, whatsapp, copy]
    if (['Escape', 'Back', 'Backspace', 'GoBack', 'Return'].includes(key)) close()
    else if (['Enter', 'Select', 'OK', ' '].includes(key)) {
      if (!event.repeat && items.includes(document.activeElement)) document.activeElement.click()
    } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) {
      const step = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1
      items[(items.indexOf(document.activeElement) + items.length + step) % items.length].focus()
    } else return true
    event.preventDefault()
    return true
  }
  return { close, handle }
}
