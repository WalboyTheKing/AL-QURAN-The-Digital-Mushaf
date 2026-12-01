/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-f94426ed'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "228ce686374ac47ae1bef0d8e69d81ae"
  }, {
    "url": "pwa-512x512.png",
    "revision": "278e8633bdb88189b8fc7ba6b315522a"
  }, {
    "url": "pwa-192x192.png",
    "revision": "880f439894c5efa12d2432c14c33e653"
  }, {
    "url": "index.html",
    "revision": "39875e345e3f446b8c2dd11527fac5b8"
  }, {
    "url": "icon.svg",
    "revision": "dd53767d0a03e8baeaaf0c1f71c90df9"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "62f1662ab5d478d73c8918a6181bc18f"
  }, {
    "url": "fonts/UthmanicHafs1Ver18.woff2",
    "revision": "c06c3d61f5d71c80c5e0d6faa1fd6c3b"
  }, {
    "url": "data/search-index.json",
    "revision": "c831d9c3baa001abe098929511cbe313"
  }, {
    "url": "data/reciters-catalog.json",
    "revision": "85edb225d383f5e7625903cb481b90d3"
  }, {
    "url": "data/pages-601-604.json",
    "revision": "1875f994fc696ead78f0309d9194f119"
  }, {
    "url": "data/pages-571-600.json",
    "revision": "886b1de020ff6d278d0da025cc13a787"
  }, {
    "url": "data/pages-541-570.json",
    "revision": "f685e263622e876a8075fae05a0be6aa"
  }, {
    "url": "data/pages-511-540.json",
    "revision": "90ffeb5927a7d6e83df3f26253bb2a25"
  }, {
    "url": "data/pages-481-510.json",
    "revision": "cfeb2e43f98c123b7e7f168ea03d868b"
  }, {
    "url": "data/pages-451-480.json",
    "revision": "fac8c0bcb37844edea4fb7b6e44fe9cf"
  }, {
    "url": "data/pages-421-450.json",
    "revision": "2ba789d7b22964a01174075c75e75414"
  }, {
    "url": "data/pages-391-420.json",
    "revision": "c3a76bf2051cfffdf68072a052210122"
  }, {
    "url": "data/pages-361-390.json",
    "revision": "6f2a34bff137a90655333cf13109b714"
  }, {
    "url": "data/pages-331-360.json",
    "revision": "b01454c1d905e1032cd8662d229db7af"
  }, {
    "url": "data/pages-301-330.json",
    "revision": "1c6dcfc431e26c12dac00b8129b93206"
  }, {
    "url": "data/pages-271-300.json",
    "revision": "e3edab4a93ea064340f4f4e9cd53efe4"
  }, {
    "url": "data/pages-241-270.json",
    "revision": "590fe4e2b06740cdf6c9e1b48308991f"
  }, {
    "url": "data/pages-211-240.json",
    "revision": "c3fa06b54c2d8bbef323dc89528427b7"
  }, {
    "url": "data/pages-181-210.json",
    "revision": "3ec6054362dffe4c026405c12ad1515c"
  }, {
    "url": "data/pages-151-180.json",
    "revision": "ebdce461f39daf88c95b69beaf8d6427"
  }, {
    "url": "data/pages-121-150.json",
    "revision": "a1109990153ab8689cf67a959ea4c65d"
  }, {
    "url": "data/pages-091-120.json",
    "revision": "3ab0389588680aec155749e322c46344"
  }, {
    "url": "data/pages-061-090.json",
    "revision": "5890e0565645d746936dd6001e004225"
  }, {
    "url": "data/pages-031-060.json",
    "revision": "8f8dda64d2fcdc55e767c4234b62ff60"
  }, {
    "url": "data/pages-001-030.json",
    "revision": "0701b1c6cfde2eea3cda2bab1e8d6a75"
  }, {
    "url": "data/nav-index.json",
    "revision": "26bc5467d0db0af221d82a97039cd50b"
  }, {
    "url": "data/mishary-starter.json",
    "revision": "e6e2fa49bcdba4dd798bd2db7d097ec3"
  }, {
    "url": "data/juzs.json",
    "revision": "344a45247e1f3149920d0df5ac5e49c3"
  }, {
    "url": "data/chapters.json",
    "revision": "3dfea0a3add8dd401a6545c38aece9ff"
  }, {
    "url": "audio/mishary/114.mp3",
    "revision": "101a8346306210fd44a3d0e6e6ffb57c"
  }, {
    "url": "audio/mishary/113.mp3",
    "revision": "cccc6778f75db0c35f4a22f97644f84b"
  }, {
    "url": "audio/mishary/112.mp3",
    "revision": "c9b9e079587f022ec471c0eaec1f1a8d"
  }, {
    "url": "audio/mishary/1.mp3",
    "revision": "1287e1b18e51ba59664effe2c1fa5a74"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/index-iZ1vExkK.js",
    "revision": null
  }, {
    "url": "assets/index-C0EfXFZJ.css",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "62f1662ab5d478d73c8918a6181bc18f"
  }, {
    "url": "icon.svg",
    "revision": "dd53767d0a03e8baeaaf0c1f71c90df9"
  }, {
    "url": "pwa-192x192.png",
    "revision": "880f439894c5efa12d2432c14c33e653"
  }, {
    "url": "pwa-512x512.png",
    "revision": "278e8633bdb88189b8fc7ba6b315522a"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "228ce686374ac47ae1bef0d8e69d81ae"
  }, {
    "url": "fonts/UthmanicHafs1Ver18.woff2",
    "revision": "c06c3d61f5d71c80c5e0d6faa1fd6c3b"
  }, {
    "url": "manifest.webmanifest",
    "revision": "33fcba9430c14f007f86bfadf3b1935f"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 12,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/api\.quran\.com\/.*/i, new workbox.StaleWhileRevalidate({
    "cacheName": "quran-api-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 800,
      maxAgeSeconds: 15552000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/(verses\.quran\.foundation|audio\.qurancdn\.com|cdn\.islamic\.network)\/.*/i, new workbox.CacheFirst({
    "cacheName": "quran-audio-cache",
    plugins: [new workbox.RangeRequestsPlugin(), new workbox.ExpirationPlugin({
      maxEntries: 250,
      maxAgeSeconds: 7776000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
