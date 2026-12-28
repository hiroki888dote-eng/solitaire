/* =========================================================
   サービスワーカー（オフラインでもアプリを開けるようにする仕組み）
   ---------------------------------------------------------
   ・アプリのファイルを「ひとそろい」でスマホに保存し、いつもそこから開く
     → 電波が弱くても、サーバーが調子の悪いときでも、すぐに開ける
     → 新しいファイルと古いファイルが混ざらない
   ・新しい版は裏で全部そろえておき、次にアプリを開き直したときに切りかわる

   ★大事★ ファイルを1つでも変えて公開するときは、必ず下の CACHE の番号を上げる
   （上げないと、スマホには新しい版が届かない）
   ========================================================= */
const CACHE = "solitaire-v17";
// 保存場所の名前の頭。同じサイトにある別のアプリの保存ファイルを消さないように、
// この頭で始まるものだけを片付ける
const PREFIX = "solitaire-";

// 保存しておくファイルの一覧
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./js/game.js",
  "./js/solver.js",
  "./manifest.webmanifest",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
];

// 新しい版が見つかったとき：ファイルを全部そろえて保存する
// （1つでも取れなければ失敗になり、今までの版がそのまま使われる）
// cache: "reload" … ブラウザに残っている古いファイルを使わず、必ずサーバーから取る
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(ASSETS.map((url) => new Request(url, { cache: "reload" })))
    )
  );
});

// 新しい版に切りかわったとき：このアプリの古い保存ファイルだけを消す
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// ファイルを読み込むとき：保存してあるものを使う。なければネットから取る
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(req, { ignoreSearch: true })) // 「?v=2」などは無視して探す
      .catch(() => undefined) // 保存場所が使えないときも、止まらずにネットへ
      .then((hit) => hit || fetch(req))
  );
});
