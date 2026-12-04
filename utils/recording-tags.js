export default function appendTagLinks(container, tags, { chips = false } = {}) {
  tags.forEach((tag, index) => {
    if (index && !chips) container.append(document.createTextNode(', '));
    const link = document.createElement('a');
    link.className = chips ? 'recordings-tag recordings-tag-link' : 'recordings-tag-link';
    link.href = `/recordings?${new URLSearchParams({ tag })}`;
    link.textContent = tag;
    container.append(link);
  });
}
