// Applies the stored theme before first paint, to avoid a flash of the wrong theme.
// The default is light for everyone; dark applies only if the user chose it from the theme toggle.
// It is a separate file, not an inline script, so the Content-Security-Policy can forbid inline scripts.
try {
  if (localStorage.getItem('theme') === 'dark') document.documentElement.classList.add('dark')
} catch (e) {
  /* storage can be blocked; the page then stays light */
}
