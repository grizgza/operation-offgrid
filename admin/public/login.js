;(function () {
  var theme = 'dark'
  try {
    var saved = (localStorage.getItem('nomad:theme') || '').trim().toLowerCase()
    if (saved === 'light' || saved === 'day ops' || saved === 'day-ops') theme = 'light'
  } catch (_) {}
  document.documentElement.setAttribute('data-theme', theme)
  var themeColor = document.querySelector('meta[name="theme-color"]')
  if (themeColor) themeColor.setAttribute('content', theme === 'dark' ? '#1c2019' : '#f0ede4')

  document.addEventListener('DOMContentLoaded', function () {
    var input = document.getElementById('password')
    var toggle = document.querySelector('[data-password-toggle]')
    var label = document.querySelector('[data-password-toggle-label]')
    if (!input || !toggle || !label) return

    toggle.addEventListener('click', function () {
      var visible = input.type === 'password'
      input.type = visible ? 'text' : 'password'
      toggle.setAttribute('aria-pressed', String(visible))
      label.textContent = visible ? 'Hide' : 'Show'
    })
  })
})()
