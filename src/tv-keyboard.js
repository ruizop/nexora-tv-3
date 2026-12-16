// Teclado opcional para mandos sin letras. Solo se crea si se pulsa OK en el campo.
export function createTVKeyboard(input, showResults) {
  if (!input || !(window.tizen || window.webapis?.avplay || window.NexoraAndroid)) return
  input.inputMode = 'none'
  input.placeholder = 'Buscar con OK'
  const keys = [...'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ', ...'1234567890', 'Espacio', 'Borrar', 'Ver']
  let modal, text, count, original
  const buttons = []
  function change(value) {
    input.value = value.slice(0, input.maxLength)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    text.textContent = input.value || 'País, región, canal o número'
    count.textContent = document.getElementById('count').textContent + ' canales'
  }
  function close(accept = false) {
    if (!modal?.open) return false
    if (!accept) change(original)
    modal.close()
    if (accept) showResults()
    else input.focus()
    return true
  }
  function type(key) {
    if (key === 'Ver') close(true)
    else if (key === 'Borrar') change(input.value.slice(0, -1))
    else change(input.value + (key === 'Espacio' ? ' ' : key))
  }
  function build() {
    modal = document.createElement('dialog')
    modal.id = 'tvKeyboard'
    modal.setAttribute('aria-label', 'Buscar canales')
    modal.innerHTML =
      '<div><strong></strong><span role="status"></span></div><section></section><p>Flechas para moverte · OK para elegir · Atrás para cancelar</p>'
    text = modal.querySelector('strong')
    count = modal.querySelector('span')
    for (const key of keys) {
      const button = document.createElement('button')
      button.textContent = key
      button.onclick = () => type(key)
      buttons.push(button)
      modal.querySelector('section').appendChild(button)
    }
    document.body.appendChild(modal)
  }
  return {
    close,
    open() {
      if (!modal) build()
      original = input.value
      modal.showModal()
      change(original)
      buttons[0].focus()
    },
    handle(key, e) {
      if (!modal?.open) return false
      const move = { ArrowUp: -10, ArrowDown: 10, ArrowLeft: -1, ArrowRight: 1 }
      const i = buttons.indexOf(document.activeElement)
      if (move[key]) buttons[(i + move[key] + keys.length) % keys.length].focus()
      else if (['Enter', 'Select', 'OK'].includes(key)) {
        if (!e.repeat && i >= 0) type(keys[i])
      } else if (['Back', 'Escape', 'GoBack', 'Return'].includes(key)) close()
      else if (key === 'Backspace') type('Borrar')
      else if (/^[a-zñ0-9 ]$/i.test(key)) type(key.toUpperCase())
      e.preventDefault()
      return true
    },
  }
}
