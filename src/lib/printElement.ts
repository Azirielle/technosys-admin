// printElement: prints one element (a policy, the handbook) on its own, in a new window with the app's styles.
// window.print() on the page would print the page behind and cut a scrolling panel off at the screen's height.
'use client'

export function printElement(el: HTMLElement | null, title: string): boolean {
  if (!el) return false
  const w = window.open('', '_blank', 'width=900,height=1000')
  if (!w) return false // pop-up blocked
  const styles = Array.from(document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel="stylesheet"], style'))
    .map((n) => (n instanceof HTMLLinkElement ? `<link rel="stylesheet" href="${n.href}">` : n.outerHTML))
    .join('')
  const safeTitle = title.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  // the font and colour variables hang on <html>/<body> classes; paper is always light
  const htmlClass = document.documentElement.className.replace(/\bdark\b/g, '')
  w.document.write(`<!doctype html><html class="${htmlClass}"><head><meta charset="utf-8"><title>${safeTitle}</title>${styles}</head><body class="${document.body.className}" style="padding:32px;background:#fff">${el.outerHTML}</body></html>`)
  w.document.close()
  // print once the copied stylesheets and fonts are in (readyState says "complete" before they are); give up waiting after 5 s
  const sheets = (styles.match(/<(link|style)\b/g) || []).length
  let tries = 0
  const go = () => {
    if (tries++ < 50 && (w.document.readyState !== 'complete' || w.document.styleSheets.length < sheets)) return void setTimeout(go, 100)
    w.document.fonts.ready.then(() => { w.focus(); w.print() })
  }
  go()
  return true
}
