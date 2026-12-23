// Makes the copy that goes on Cloudflare Pages: node deploy/build.mjs <new folder> https://hyderabad-room-map.pages.dev
// Then upload that folder: npx wrangler pages deploy <new folder> --project-name hyderabad-room-map --branch main
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; const [, , out, base] = process.argv, here = path.dirname(fileURLToPath(import.meta.url)), W = path.resolve(here, '..'), pub = path.join(here, 'public');
if (!/^https:\/\/[a-z0-9.-]+$/.test(base || '')) throw Error('address?'); if (fs.existsSync(out) && fs.readdirSync(out).length) throw Error('that folder is not empty: ' + out); fs.mkdirSync(out + '/lib', { recursive: true });
for (const f of ['app.js', 'city.js', 'show.js', 'router.js', 'tiles.js']) fs.copyFileSync(`${W}/${f}`, `${out}/${f}`); fs.cpSync(`${W}/data`, `${out}/data`, { recursive: true });
for (const [a, b] of [['preview.jpg'], ['icon-180.png'], ['icon-192.png'], ['icon-512.png'], ['lib/maplibre-gl.js', 'lib/maplibre-gl-5.24.1.js'], ['lib/maplibre-gl.css', 'lib/maplibre-gl-5.24.1.css'], ['lib/maplibre-LICENSE.txt']]) fs.copyFileSync(`${pub}/${a}`, `${out}/${b || a}`);
let h = fs.readFileSync(`${W}/index.html`, 'utf8'); const swap = (a, b) => { if (h.split(a).length !== 2) throw Error(`${h.split(a).length - 1} times: ${a.slice(0, 70)}`); h = h.replace(a, () => b); };
const cdn = 'https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/5.24.1/maplibre-gl'; swap(cdn + '.css', 'lib/maplibre-gl-5.24.1.css'); swap(cdn + '.js', 'lib/maplibre-gl-5.24.1.js'); const search = h.match(/<meta name="claude:search"[^>]*>\n/)[0]; swap(search, '');
const words = h.match(/<meta name="description" content="([^"]+)">/)[1], title = 'Hyderabad room map', say = 'Set your office and the PGs, hostels and areas within your commute light up on a 3D map.';
swap('<meta name="theme-color" content="#0a3b42">', `<meta name="theme-color" content="#0a3b42">
<link rel="canonical" href="${base}/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${title}">
<meta property="og:title" content="${title}: PGs, hostels and flats near your office">
<meta property="og:description" content="${say}">
<meta property="og:url" content="${base}/">
<meta property="og:image" content="${base}/preview.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Night map of Hyderabad with the streets around Cyber Towers lit in pink by travel time">
<meta name="twitter:card" content="summary_large_image">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Room map">
<meta name="apple-mobile-web-app-status-bar-style" content="black">`); fs.writeFileSync(`${out}/index.html`, h);
fs.writeFileSync(`${out}/manifest.webmanifest`, JSON.stringify({ name: title, short_name: 'Room map', description: words, lang: 'en-IN', start_url: '/', scope: '/', display: 'standalone', background_color: '#020607', theme_color: '#0a3b42', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }, null, 1));
fs.writeFileSync(`${out}/_headers`, `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n/data/*\n  Cache-Control: public, max-age=86400\n/lib/*\n  Cache-Control: public, max-age=31536000, immutable\n`);
fs.writeFileSync(`${out}/404.html`, `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Page not found, Hyderabad room map</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<style>:root{color-scheme:dark}body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:start;gap:14px;padding:24px;box-sizing:border-box;background:#0c181d;color:#eaf1f0;font:18px/1.45 system-ui,"Segoe UI",sans-serif}h1{margin:0;font-size:32px;line-height:1.1}p{margin:0;max-width:34ch}a{color:#221b26;background:#ffb000;font-weight:700;text-decoration:none;padding:12px 18px;border-radius:12px}a:focus-visible{outline:3px solid #eaf1f0;outline-offset:3px}</style></head>
<body><h1>This page is not here</h1><p>The link may be old or typed wrongly. The map itself is one tap away.</p><a href="/">Open the map</a></body></html>\n`);
const all = []; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(d + '/' + e.name) : all.push([d + '/' + e.name, fs.statSync(d + '/' + e.name).size]); }; walk(out); all.sort((a, b) => b[1] - a[1]); console.log(`${all.length} files, ${(all.reduce((s, f) => s + f[1], 0) / 1e6).toFixed(1)} MB, largest ${all[0][0].slice(out.length)} ${(all[0][1] / 1e6).toFixed(1)} MB`);
