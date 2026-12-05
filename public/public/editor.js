const archiveMirror = window.soraArchiveMirror;
const archiveOrigin = archiveMirror?.origin ?? '';

async function convert(file) {
  if (file.size > 15 * 1024 * 1024) throw new Error('图片不能超过 15 MB。');
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('浏览器无法转换图片。');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.88));
    if (blob?.type !== 'image/webp') throw new Error('浏览器无法生成 WebP 图片。');
    const response = await fetch(archiveOrigin + '/api/image', {method:'POST',body:blob});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data.url;
  } finally {
    bitmap.close();
  }
}

for (const form of document.querySelectorAll('[data-editor]')) {
  const original = JSON.parse(form.dataset.editor);
  const status = form.querySelector('[data-status]');
  const button = form.querySelector('button');
  const section = form.elements.namedItem('section');
  section?.addEventListener('change', () => {
    for (const field of form.querySelectorAll('[data-section-field]')) field.hidden = field.dataset.sectionField !== section.value;
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const fields = new FormData(form);
    const files = fields.getAll('images').filter((file) => file instanceof File && file.size);
    if (files.length > 10) { status.textContent = '每次最多上传 10 张图片。'; return; }
    const content = Object.fromEntries([...fields].filter(([, value]) => typeof value === 'string'));
    button.disabled = true;
    status.textContent = '正在保存…';
    try {
      const images = [];
      for (const file of files) images.push(await convert(file));
      const response = await fetch(archiveOrigin + '/api/change', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...original,...content,images}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      location.assign(archiveMirror ? archiveMirror.route(result.url) : result.url);
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : '暂时无法保存。';
      button.disabled = false;
    }
  });
}

for (const form of document.querySelectorAll('[data-filter]')) {
  const items = [...document.querySelectorAll('[data-item]')];
  form.addEventListener('input', () => {
    const fields = new FormData(form);
    const query = String(fields.get('query') ?? '').trim().toLowerCase();
    for (const item of items) {
      item.hidden = !(item.dataset.search.toLowerCase().includes(query)
        && (!fields.get('category') || fields.get('category') === item.dataset.category)
        && (!fields.get('tag') || JSON.parse(item.dataset.tags).includes(fields.get('tag'))));
    }
  });
  form.addEventListener('submit', (event) => event.preventDefault());
}
