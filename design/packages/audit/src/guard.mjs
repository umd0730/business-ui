// 手元の外の画面を開かない。要求を送る前に止めるので、外の相手には何も届かない

/**
 * page を開く前に呼ぶ。allowed(url) が false の http(s) の画面への移動を、転送の2段目より先も含めて止める。
 * 別のタブは撮らず調べないので、移動をすべて止める。返り値は、止めた最初のURLを返す関数。
 * 画面の中の iframe、フォント、API などの読み込みは、画面の移動ではないので止めない
 */
export async function guard(context, page, allowed) {
  const stopped = []
  const away = (url) => /^https?:/i.test(url) && !allowed(url)
  await context.route("**/*", (route) => {
    const request = route.request()
    if (!request.isNavigationRequest()) return route.continue()
    // 開いたばかりの別のタブの要求は、frame() が例外になる
    let other = true, inner = false
    try { const frame = request.frame(); other = frame.page() !== page; inner = !!frame.parentFrame() } catch { /* 別のタブ */ }
    if (!other && inner) return route.continue()
    if (away(request.url())) stopped.push(request.url())
    return away(request.url()) || other ? route.abort("blockedbyclient") : route.continue()
  })
  // route は転送の1段目しか見ないので、2段目より先はブラウザの通信で止める
  const cdp = await context.newCDPSession(page)
  const main = (await cdp.send("Page.getFrameTree")).frameTree.frame.id
  cdp.on("Fetch.requestPaused", ({ requestId, request, frameId }) => {
    const bad = frameId === main && away(request.url)
    if (bad) stopped.push(request.url)
    cdp.send(bad ? "Fetch.failRequest" : "Fetch.continueRequest", { requestId, ...(bad && { errorReason: "BlockedByClient" }) }).catch(() => {})
  })
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*", resourceType: "Document" }] })
  return () => stopped[0]
}
