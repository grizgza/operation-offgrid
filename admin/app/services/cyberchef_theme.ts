/** Add app-owned styling to the entry response without modifying the installed release. */
export function withOffgridCyberChefTheme(html: string): string {
  const assets = '<link rel="stylesheet" href="/branding/offgrid-tokens.css">' +
    '<link rel="stylesheet" href="/offgrid/cyberchef/theme.css">' +
    '<script defer src="/offgrid/cyberchef/theme.js"></script>'
  return html.replace(/<\/head>/i, `${assets}</head>`)
}
