(async () => {
  const script = document.currentScript;
  const backend = 'https://sora-qingkong-archive.dapperfox64.chatgpt.site';
  const root = new URL('./', script.src);
  const fallback = decodeURIComponent(script.dataset.route || '/');
  const detail = /^\/(?:books|movies|moments|posts)\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\/$/i;
  const requested = new URLSearchParams(location.search).get('path') || '';
  const route = fallback === '/read/' && detail.test(requested) ? requested : fallback;
  const publicUrl = (path) => new URL(detail.test(path) ? 'read/?path=' + encodeURIComponent(path) : path.replace(/^\//, ''), root).href;

  window.soraArchiveMirror = { origin: backend, route: publicUrl };
  const status = document.createElement('p');
  status.className = 'wrap';
  status.setAttribute('role', 'status');

  try {
    const response = await fetch(backend + route, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(10000) });
    if (response.status === 404 && fallback === '/read/') {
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
      into.replaceWith(document.importNode(from, true));
    }
    document.title = fresh.title;
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    const editor = document.createElement('script');
    editor.src = new URL('editor.js?v=github-mirror', root).href;
    document.head.append(editor);
  } catch {
    for (const form of document.querySelectorAll('[data-editor]')) form.remove();
    status.textContent = '暂时无法连接实时档案。你可以浏览已加载的页面，或打开原站后继续编辑。';
    status.append(' ');
    const link = document.createElement('a');
    link.href = backend + (route === '/read/' ? '/' : route);
    link.textContent = '打开原站';
    status.append(link);
    document.querySelector('main').prepend(status);
  }
})();
