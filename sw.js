/* =========================================================
   サービスワーカー（オフラインでもアプリを開けるようにする仕組み）
   ---------------------------------------------------------
   ・ネットにつながっているときは、いつも最新のファイルを取りに行く
   ・つながっていないときは、前回保存しておいたファイルで表示する
   ・ファイルを大きく変えたら、下の CACHE の番号を1つ上げる
   ========================================================= */
const CACHE = "solitaire-v16";
// 保存場所の名前の頭。同じサイトにある別のアプリの保存ファイルを消さないように、
// この頭で始まるものだけを片付ける
const PREFIX = "solitaire-";
// ネットの返事をこれだけ待っても来なければ、保存しておいたファイルを先に出す（ミリ秒）
const NET_WAIT = 3000;

// 最初に保存しておくファイルの一覧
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

// インストールされたとき：ファイルを保存しておく
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

// 新しい版になったとき：このアプリの古い保存ファイルだけを消す
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// ファイルを読み込むとき：まずネットから、だめなら保存しておいたものを使う
// 電波が弱くて返事がなかなか来ないときは、3秒で保存しておいたものに切りかえる
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  // 保存しておいたファイルを探す（なければ index.html、それもなければ null）
  const fromCache = () =>
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("./index.html"));

  // cache: "no-cache" … ブラウザに古いファイルが残っていても、必ず新しいか確かめてから使う
  const fromNet = fetch(req, { cache: "no-cache" }).then((res) => {
    // 正常に取れたファイルだけを保存する（3秒を過ぎて届いた分も、次回のために保存される）
    if (res.ok && res.type === "basic") {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(req, copy));
    }
    return res;
  });

  event.respondWith(
    new Promise((resolve) => {
      let done = false;
      const finish = (res) => {
        if (!done && res) {
          done = true;
          resolve(res);
        }
      };
      // ① ネットから届いたら、それを使う
      // ② ネットが失敗したら、保存分を使う（保存分もなければ、エラーをそのまま返す）
      fromNet.then(finish, () =>
        fromCache().then((hit) => (hit ? finish(hit) : finish(Response.error())))
      );
      // ③ 3秒待っても届かなければ、同じファイルの保存分があればそれを先に使う
      //   （保存分がなければ、そのままネットを待ち続ける）
      setTimeout(() => caches.match(req, { ignoreSearch: true }).then(finish), NET_WAIT);
    })
  );
});
