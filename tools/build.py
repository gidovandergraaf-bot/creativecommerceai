#!/usr/bin/env python3
"""Convert the captured Framer SSR pages in source/ into static, self-hosted pages in public/.

- strips Framer runtime scripts / telemetry
- mirrors every referenced image + font into public/assets (incl. resized variants)
- rewrites internal links to root-absolute clean URLs
- injects /site.css + /site.js (our replacement for the Framer runtime)
"""
import hashlib, html, os, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'source')
OUT = os.path.join(ROOT, 'public')
ASSETS = os.path.join(OUT, 'assets')
SITE = 'https://www.creativecommerceai.com'
os.makedirs(ASSETS, exist_ok=True)

PAGES = {
    'index.html': 'index.html',
    'about.html': 'about/index.html',
    'contact.html': 'contact/index.html',
    'privacy-policy.html': 'privacy-policy/index.html',
    'terms-of-services.html': 'terms-of-services/index.html',
    '404.html': '404.html',
    'projects.html': 'projects/index.html',
    'projects/luma-wood.html': 'projects/luma-wood/index.html',
    'projects/lumen-void.html': 'projects/lumen-void/index.html',
    'projects/primary-form.html': 'projects/primary-form/index.html',
    'projects/silence-studio.html': 'projects/silence-studio/index.html',
}

# framerusercontent images/assets and google font files
ASSET_RE = re.compile(
    r'https://(?:framerusercontent\.com/(?:images|assets)|fonts\.gstatic\.com/s/[a-z0-9]+/v\d+)/[A-Za-z0-9_\-]+\.[A-Za-z0-9]+(?:\?[^"\'\s)<>]*)?'
)

# Stat counters: SSR only contains the starting "0x"; final values were read from the live pages.
COUNTERS = {
    'index.html': ['80+', '25+'],
    'about.html': ['72%', '80+', '25+'],
    'contact.html': ['80+', '25+', '14D'],
}
COUNTER_RE = re.compile(
    r'(<p style="margin:0;opacity:0;pointer-events:none;[^>]*>)([^<]*(?:<!-- -->[^<]*)*)(</p><p style="position:absolute;inset:0;user-select:auto)'
)

_downloads = {}  # remote url -> local filename


def local_name(url):
    clean = html.unescape(url)
    base, _, query = clean.partition('?')
    fname = base.rsplit('/', 1)[1]
    if query:
        stem, dot, ext = fname.rpartition('.')
        h = hashlib.md5(query.encode()).hexdigest()[:6]
        fname = f'{stem}.{h}.{ext}'
    return clean, fname


def register(url):
    clean, fname = local_name(url)
    _downloads[clean] = fname
    return fname


def fetch_all():
    def go(item):
        url, fname = item
        dest = os.path.join(ASSETS, fname)
        if os.path.exists(dest) and os.path.getsize(dest) > 0:
            return None
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        try:
            with urllib.request.urlopen(req, timeout=60) as r, open(dest, 'wb') as f:
                f.write(r.read())
        except Exception as e:  # noqa
            return f'FAILED {url}: {e}'
    with ThreadPoolExecutor(12) as ex:
        for res in ex.map(go, list(_downloads.items())):
            if res:
                print(res)


def convert(text, page_out, src_name=''):
    targets = iter(COUNTERS.get(src_name, []))
    text = COUNTER_RE.sub(lambda m: m.group(1) + next(targets, m.group(2)) + m.group(3), text)

    # --- strip runtime / telemetry -------------------------------------------------
    text = re.sub(r'<!-- (?:Made in Framer|Published)[^>]*-->\n?', '', text)
    # keep only the two JSON data blocks we use for appear animations
    def script_repl(m):
        tag = m.group(0)
        if 'type="framer/appear"' in tag:
            return tag
        return ''
    text = re.sub(r'<script\b[^>]*>.*?</script>', script_repl, text, flags=re.S)
    text = re.sub(r'<link\b[^>]*rel="(?:modulepreload|preload|prefetch)"[^>]*>', '', text)
    text = re.sub(r'<link\b[^>]*href="https://(?:framerusercontent\.com/sites|framer\.com)[^"]*"[^>]*>', '', text)
    text = re.sub(r'<link\b[^>]*href="https://fonts\.gstatic\.com"[^>]*>', '', text)
    text = re.sub(r'<link\b[^>]*href="https://unpkg\.com[^"]*"[^>]*>', '', text)
    text = re.sub(r'<meta name="(?:generator|framer-search-index[^"]*)"[^>]*>', '', text)
    text = re.sub(r' data-framer-hydrate-v2="[^"]*"', '', text)
    text = re.sub(r' data-framer-ssr-released-at="[^"]*"| data-framer-page-optimized-at="[^"]*"', '', text)

    # --- Netlify Forms: declare the contact form so Netlify detects it at deploy time ----------
    if '<form class="framer-zb8lor">' in text:
        text = re.sub(r'<input type="text" name="[a-z]+" tabindex="-1"[^>]*>', '', text)  # Framer's decoy inputs → replaced by bot-field
        text = text.replace(
            '<form class="framer-zb8lor">',
            '<form class="framer-zb8lor" name="contact" method="POST" action="/contact/" data-netlify="true" '
            'data-netlify-honeypot="bot-field"><input type="hidden" name="form-name" value="contact">'
            '<input type="text" name="bot-field" tabindex="-1" autocomplete="off" aria-hidden="true" '
            'style="position:absolute;transform:scale(0)" data-1p-ignore="true" data-lpignore="true">', 1)

    # --- assets ----------------------------------------------------------------------
    def asset_repl(m):
        return '/assets/' + register(m.group(0))
    text = ASSET_RE.sub(asset_repl, text)

    # og:image / twitter:image must be absolute
    text = re.sub(r'(<meta (?:property="og:image"|name="twitter:image") content=")(/assets/[^"]+)',
                  lambda m: m.group(1) + SITE + m.group(2), text)

    # --- links -----------------------------------------------------------------------
    # resolve relative links against the page's own directory
    page_dir = os.path.dirname(page_out)  # '' | 'projects' | 'projects/luma-wood'

    def rel_resolve(m):
        h = m.group(1)
        if not (h.startswith('./') or h.startswith('../') or h == '.' or h == '..'):
            return m.group(0)
        # Framer emits links relative to the *URL* of the page (no trailing slash)
        base = page_dir.split('/') if page_dir else []
        parts = base[:-1] if base else []  # URL 'projects/luma-wood' -> dir 'projects'
        for seg in h.split('#')[0].split('/'):
            if seg == '..':
                if parts:
                    parts.pop()
            elif seg not in ('.', ''):
                parts.append(seg)
        frag = '#' + h.split('#', 1)[1] if '#' in h else ''
        path = '/' + '/'.join(parts)
        return f'href="{path}{frag}"'
    text = re.sub(r'href="([^"]*)"', rel_resolve, text)

    # --- icon used only by the open mobile-menu state (not part of the SSR output) -----------
    close_icon = (
        '<svg id="2710857035" display="block" role="presentation" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">'
        '<path d="M 0 0 L 14 14" fill="transparent" stroke-linecap="round" stroke-linejoin="round" '
        'stroke-width="var(--js9iwy, 2)" stroke="var(--1m973uw, rgb(0,0,0))" transform="translate(5 5)"/>'
        '<path d="M 14 0 L 0 14" fill="transparent" stroke-linecap="round" stroke-linejoin="round" '
        'stroke-width="var(--js9iwy, 2)" stroke="var(--1m973uw, rgb(0,0,0))" transform="translate(5 5)"/></svg>'
    )
    text = re.sub(r'(<div id="svg-templates"[^>]*>)', lambda m: m.group(1) + close_icon, text, count=1)

    # --- inject our runtime ------------------------------------------------------------
    text = text.replace('</head>', '<link rel="stylesheet" href="/site.css">\n</head>', 1)
    text = text.replace('</body>', '<script src="/config.js"></script>\n<script src="/site.js" defer></script>\n<script src="/wave-gradient.js" defer></script>\n</body>', 1)
    return text


def main():
    for src, dst in PAGES.items():
        text = open(os.path.join(SRC, src), encoding='utf8').read()
        out = convert(text, dst, src)
        path = os.path.join(OUT, dst)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, 'w', encoding='utf8').write(out)
        print('built', dst, len(out))
    print(len(_downloads), 'asset URLs referenced')
    fetch_all()


if __name__ == '__main__':
    main()
