// Mermaid strips the SVG references used by these two logo masks in a Webview.
function flattenMaskedBody(body) {
  return body
    .replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/g, '')
    .replace(/<mask\b[^>]*>[\s\S]*?<\/mask>/g, '')
    .replace(/\s*mask="url\([^"]+\)"/g, '')
    .replace(/<use\b[^>]*\/?>/g, '');
}

export function prepareLogosIcons(pack) {
  const icons = { ...pack.icons };
  for (const name of ['google-cloud-functions', 'nextjs-icon']) {
    const icon = icons[name];
    if (!icon?.body.includes('<mask')) continue;
    let body = flattenMaskedBody(icon.body);
    if (name === 'nextjs-icon') {
      body = body.replace(/fill="url\([^"]+\)"/g, 'fill="#FFF"');
    }
    icons[name] = { ...icon, body };
  }
  return { ...pack, icons };
}
