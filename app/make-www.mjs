// Construit www/ à partir du site (../index.html, tenu à jour par le robot) + couche appli.
import fs from "fs";
import path from "path";
const mode = process.argv[2] || "test";
// Boutique visée : (rien) = App Store / Google Play selon l'appareil, "amazon" = Amazon Appstore, "microsoft" = PC Windows (Microsoft Store)
const shop = process.argv[3] || "";
let t = fs.readFileSync("../index.html", "utf8");
const cfg = JSON.parse(fs.readFileSync("config.json", "utf8"));
const pub = { brand: cfg.brand, revenuecat: cfg.revenuecat, microsoft: cfg.microsoft || {}, admob: { enabled: !!cfg.admob.enabled, testing: cfg.admob.testing, bannerAndroid: cfg.admob.bannerAndroid, bannerIos: cfg.admob.bannerIos } };
const tag = '<meta charset="utf-8">';
if (!t.includes(tag)) throw new Error("balise charset introuvable");
t = t.replace(tag, tag + "\n<script>window.LL_APP_MODE=" + JSON.stringify(mode) + (shop ? ";window.LL_STORE=" + JSON.stringify(shop) : "") + ";window.LL_CONFIG=" + JSON.stringify(pub) + "</script>\n<script src=\"i18n-dict.js\"></script>\n<script src=\"i18n.js\"></script>\n<script src=\"premium.js\"></script>");
if (!t.includes("</head>")) throw new Error("balise </head> introuvable");
t = t.replace("</head>", "<link rel=\"stylesheet\" href=\"app.css\">\n</head>");
if (shop !== "microsoft") t = t.replace(/<meta name="robots"[^>]*>\n?/, "");
// Textes propres au site web
t = t.split(" <b>Aperçu LotoLabo+</b> : dans l'appli, ce jeu fera partie de l'abonnement. Ici tout est ouvert pour tester.").join("");
t = t.split("Dans ce navigateur").join("Sur cet appareil");
t = t.split("Universal DJ Normandie présente").join(cfg.brand + " présente");
t = t.split("Pas de mise à jour automatique dans cette version web : les données s'arrêtent aux dates indiquées.").join("Les nouveaux tirages sont ajoutés automatiquement chaque jour.");
t = t.split('"de l\'histoire du "+g.name').join('"de l\'histoire "+(/^[AEIOU]/.test(g.name)?"de l\'":"du ")+g.name');
// Polices intégrées à l'appli (hors connexion, aucun appel à Google Fonts)
fs.mkdirSync("www/fonts", { recursive: true });
let css = "";
const root = "node_modules";
const WEIGHTS = { figtree: [400, 600, 700], "jetbrains-mono": [500, 700], fraunces: [400, 500], "dm-sans": [400, 500, 700], "archivo-black": [400],
  "ibm-plex-sans": [400, 600], "ibm-plex-mono": [500, 700], unbounded: [500, 800], outfit: [400, 600, 700] };
for (const scope of ["@fontsource", "@fontsource-variable"]) {
  const dir = path.join(root, scope);
  if (!fs.existsSync(dir)) continue;
  for (const pkg of fs.readdirSync(dir)) {
    const pdir = path.join(dir, pkg);
    const variable = scope === "@fontsource-variable";
    for (const f of fs.readdirSync(pdir)) {
      if (variable ? f !== "opsz.css" : !/^\d{3}(-italic)?\.css$/.test(f)) continue;
      if (!variable && !(WEIGHTS[pkg] || []).includes(parseInt(f, 10))) continue;
      if (f.includes("italic") && pkg !== "fraunces") continue;
      const blocks = fs.readFileSync(path.join(pdir, f), "utf8").split("@font-face").slice(1);
      for (const b of blocks) {
        const m = b.match(/url\(\.\/files\/([^)]+\.woff2)\)/);
        if (!m || !/-latin(-ext)?-/.test(m[1])) continue;
        fs.copyFileSync(path.join(pdir, "files", m[1]), path.join("www/fonts", m[1]));
        css += "@font-face" + b.replace(/url\(\.\/files\//g, "url(./").replace(/,\s*url\([^)]+\.woff\)\s*format\('woff'\)/g, "").replace(" Variable'", "'");
      }
    }
  }
}
fs.writeFileSync("www/fonts/fonts.css", css);
t = t.replace(/<link rel="preconnect"[^>]*>\n?/g, "").replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/, '<link rel="stylesheet" href="fonts/fonts.css">');
fs.mkdirSync("www", { recursive: true });
fs.writeFileSync("www/index.html", t);
fs.copyFileSync("premium.js", "www/premium.js");
fs.copyFileSync("app.css", "www/app.css");
fs.copyFileSync("i18n.js", "www/i18n.js");
fs.copyFileSync("i18n-dict.js", "www/i18n-dict.js");
// PC Windows : appli web installable (manifeste + service worker), empaquetée ensuite pour le Microsoft Store avec PWABuilder.
if (shop === "microsoft") {
  const { default: sharp } = await import("sharp");
  const svg = fs.readFileSync("icon.svg");
  fs.mkdirSync("www/icons", { recursive: true });
  for (const n of [192, 512]) await sharp(svg).resize(n, n).png().toFile("www/icons/icon-" + n + ".png");
  fs.writeFileSync("www/manifest.json", JSON.stringify({
    name: "LotoLabo", short_name: "LotoLabo",
    description: "Statistiques de tous les tirages FDJ : Loto, EuroMillions, EuroDreams, Keno, Crescendo, Amigo.",
    lang: "fr", id: "./", start_url: "./", scope: "./", display: "standalone", orientation: "any",
    background_color: "#0d1022", theme_color: "#0d1022", categories: ["entertainment", "utilities"],
    icons: [{ src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }]
  }, null, 1));
  fs.writeFileSync("www/sw.js", "const C='lotolabo-win-v" + Date.now() + "';\nself.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','premium.js','app.css','i18n.js','i18n-dict.js','fonts/fonts.css','manifest.json'])))});\nself.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));\nself.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(C).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)))});\n");
  let h = fs.readFileSync("www/index.html", "utf8");
  h = h.replace("</head>", '<link rel="manifest" href="manifest.json">\n<meta name="theme-color" content="#0d1022">\n<link rel="icon" href="icons/icon-192.png">\n<script>if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js")</script>\n</head>');
  fs.writeFileSync("www/index.html", h);
}
console.log("www prêt (mode " + mode + (shop ? ", boutique " + shop : "") + ", " + t.length + " octets, " + fs.readdirSync("www/fonts").length + " fichiers de polices)");
