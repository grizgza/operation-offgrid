/** Add app-owned styling to the entry response without modifying the installed release. */
export function withOffgridCyberChefTheme(html: string): string {
  const assets = '<link rel="stylesheet" href="/branding/offgrid-tokens.css">' +
    '<link rel="stylesheet" href="/offgrid/cyberchef/theme.css">' +
    '<script defer src="/offgrid/cyberchef/theme.js"></script>'
  const viewport = /<meta\b[^>]*\bname\s*=\s*["']?viewport\b/i.test(html)
    ? ''
    : '<meta name="viewport" content="width=device-width, initial-scale=1">'
  return html.replace(/<\/head>/i, `${viewport}${assets}</head>`)
}
