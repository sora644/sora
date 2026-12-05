(async () => {
  const script = document.currentScript;
  const backend = 'https://sora-qingkong-archive.dapperfox64.chatgpt.site';
  const root = new URL('./', script.src);
  const fallback = decodeURIComponent(script.dataset.route || '/');
  const detail = /^\/(?:books|movies|moments|posts)\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\/$/i;
  const requested = new URLSearchParams(location.search).get('path') || '';
  const route = fallback === '/read/' && detail.test(requested) ? requested : fallback;
  const snapshot = /* snapshot */ {"records":["/books/a-room/","/moments/into-the-snow/","/movies/love-letter/","/posts/blue-hour/"],"images":{"/images/gallery/forest-crows.webp":"/sora/images/gallery/forest-crows.webp","/images/gallery/ice-branches.webp":"/sora/images/gallery/ice-branches.webp","/images/gallery/snow-crystal.webp":"/sora/images/gallery/snow-crystal.webp","/images/gallery/snow-umbrella.webp":"/sora/images/gallery/snow-umbrella.webp","/images/gallery/snowfield-portrait.webp":"/sora/images/gallery/snowfield-portrait.webp","/images/gallery/snowfield-wide.webp":"/sora/images/gallery/snowfield-wide.webp"}}; // end snapshot
  const publicUrl = (path) => new URL(
    detail.test(path) && !snapshot.records.includes(path) ? 'read/?path=' + encodeURIComponent(path) : path.replace(/^\//, ''),
    root,
  ).href;

  if (fallback === '/read/' && snapshot.records.includes(route)) {
    location.replace(publicUrl(route));
    return;
  }

  window.soraArchiveMirror = { origin: backend, route: publicUrl };
  function attachHandlers() {
    const editor = document.createElement('script');
    editor.src = new URL('editor.js?v=github-mirror', root).href;
    document.head.append(editor);
  }

  function localLinks(fragment) {
    for (const element of fragment.querySelectorAll('[src], [srcset], a[href]')) {
      for (const attribute of ['src', 'srcset', 'href']) {
        const value = element.getAttribute(attribute);
        if (!value || value.startsWith('#')) continue;
        const url = new URL(value, backend);
        if (url.origin === backend && Object.hasOwn(snapshot.images, url.pathname)) {
          element.setAttribute(attribute, snapshot.images[url.pathname]);
        }
        if (attribute === 'href' && url.pathname === root.pathname + 'read/') {
          const target = url.searchParams.get('path');
          if (snapshot.records.includes(target)) element.href = publicUrl(target);
        }
      }
    }
  }

  try {
    const response = await fetch(backend + route, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(8000) });
    if (response.status === 404 && detail.test(route)) {
      document.querySelector('main').textContent = '这条记录不存在或已被移除。';
      return;
    }
    if (!response.ok) throw new Error();
    const fresh = new DOMParser().parseFromString(await response.text(), 'text/html');
    for (const selector of ['.site-header', 'main', '.site-footer']) {
      const from = fresh.querySelector(selector);
      const into = document.querySelector(selector);
      if (!from || !into) throw new Error();
      from.querySelectorAll('script, iframe, object, embed').forEach((element) => element.remove());
      localLinks(from);
      into.replaceWith(document.importNode(from, true));
    }
    document.title = fresh.title;
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  } catch {
    if (fallback === '/read/') {
      const content = document.querySelector('main');
      content.replaceChildren();
      const link = document.createElement('a');
      link.href = backend + (route === '/read/' ? '/' : route);
      link.textContent = '在原站查看这条记录';
      content.append(link);
    }
  }
  attachHandlers();
})();
