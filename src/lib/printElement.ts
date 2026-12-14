// printElement: prints one element (a policy, the handbook) on its own, in a new window with the app's styles.
// window.print() on the page would print the page behind and cut a scrolling panel off at the screen's height.
'use client'

export function printElement(el: HTMLElement | null, title: string): boolean {
  if (!el) return false
  const w = window.open('', '_blank', 'width=900,height=1000')
  if (!w) return false // pop-up blocked
  const doc = w.document
  // the font and colour variables hang on <html>/<body> classes; paper is always light
  doc.documentElement.className = document.documentElement.className.replace(/\bdark\b/g, '')
  doc.title = title
  const styleNodes = Array.from(document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel="stylesheet"], style'))
  for (const node of styleNodes) {
    doc.head.appendChild(doc.importNode(node, true))
  }
  doc.body.className = document.body.className
  doc.body.style.padding = '32px'
  doc.body.style.background = '#fff'
  doc.body.appendChild(doc.importNode(el, true))
  // print once the copied stylesheets and fonts are in (readyState says "complete" before they are); give up waiting after 5 s
  const sheets = styleNodes.length
  let tries = 0
  const go = () => {
    if (tries++ < 50 && (doc.readyState !== 'complete' || doc.styleSheets.length < sheets)) return void setTimeout(go, 100)
    doc.fonts.ready.then(() => { w.focus(); w.print() })
  }
  go()
  return true
}
