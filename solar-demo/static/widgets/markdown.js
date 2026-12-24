export default {
  id: 'markdown', title: 'Text', description: 'Markdown-Notiz (bereinigt)', w: 3, h: 2, defaults: { text: '**Hallo!**\n\nHier kann beliebiger Text stehen.' },
  settings: [{ key: 'text', label: 'Markdown', type: 'textarea' }],
  render(el, ctx){
    const div = document.createElement('div'); div.className = 'md';
    div.innerHTML = DOMPurify.sanitize(marked.parse(String(ctx.opts.text || ''), { breaks: true }));
    div.querySelectorAll('a').forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
    el.appendChild(div);
    return {};
  },
};
