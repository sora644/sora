"""Refresh the GitHub Pages reading copy from the publicly editable archive."""

import hashlib
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
DESTINATION = PUBLIC / "public"
BACKEND = "https://sora-qingkong-archive.dapperfox64.chatgpt.site"
ORIGIN = "https://sora644.github.io"
PAGES = ("/", "/timeline/", "/moments/", "/books/", "/movies/", "/posts/", "/gallery/", "/about/")
DETAIL = re.compile(r"/(?:moments|books|movies|posts)/[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*/")
MEDIA = re.compile(r"/(?:images|media)/[a-zA-Z0-9_/-]+\.(?:webp|png|jpe?g)")
ATTRIBUTE = re.compile(r'\b(src|srcset|href)="([^"]+)"')


def get(path, *, image=False):
    headers = {} if image else {"Origin": ORIGIN}
    with urlopen(Request(BACKEND + path, headers=headers), timeout=15) as response:
        if image and not response.headers.get_content_type().startswith("image/"):
            raise ValueError(f"Unexpected content at {path}")
        return response.read()


def page(route):
    return get(route).decode("utf-8")


def detail_link(value):
    parsed = urlsplit(value)
    if parsed.path == "/sora/public/read/":
        candidate = parse_qs(parsed.query).get("path", [""])[0]
        if DETAIL.fullmatch(candidate):
            return candidate
    return None


def asset_path(value):
    url = urlsplit(value)
    if (not url.netloc or url.netloc == urlsplit(BACKEND).netloc) and MEDIA.fullmatch(url.path):
        return url.path
    return None


def snapshot_asset(path):
    if path.startswith("/images/") and (PUBLIC / path.lstrip("/")).is_file():
        return path, "/sora" + path
    relative = "snapshot-images/" + path.lstrip("/")
    target = DESTINATION / relative
    content = get(path, image=True)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    return path, "/sora/public/" + relative


def main():
    with ThreadPoolExecutor(max_workers=6) as pool:
        pages = dict(zip(PAGES, pool.map(page, PAGES)))
        records = sorted({
            target
            for html in pages.values()
            for attr, value in ATTRIBUTE.findall(html)
            if attr == "href" and (target := detail_link(value))
        })
        pages.update(zip(records, pool.map(page, records)))
        media = sorted({
            path
            for html in pages.values()
            for _, value in ATTRIBUTE.findall(html)
            if (path := asset_path(value))
        })
        images = dict(pool.map(snapshot_asset, media))

    script = DESTINATION / "archive.js"
    source = script.read_text()
    previous = json.loads(re.search(r"/\* snapshot \*/ (.*?); // end snapshot", source).group(1))
    for route in set(previous["records"]) - set(records):
        if DETAIL.fullmatch(route):
            (DESTINATION / route.strip("/") / "index.html").unlink(missing_ok=True)
    for local in set(previous["images"].values()) - set(images.values()):
        if local.startswith("/sora/public/snapshot-images/"):
            suffix = local.removeprefix("/sora/public/snapshot-images")
            if MEDIA.fullmatch(suffix):
                (DESTINATION / "snapshot-images" / suffix.lstrip("/")).unlink(missing_ok=True)
    manifest = json.dumps({"records": records, "images": images}, ensure_ascii=False, separators=(",", ":"))
    source = re.sub(r"/\* snapshot \*/ .*?; // end snapshot", lambda _: f"/* snapshot */ {manifest}; // end snapshot", source, count=1)
    script.write_text(source)
    version = hashlib.sha256(source.encode()).hexdigest()[:12]

    def rewrite(match):
        attr, value = match.groups()
        if (path := asset_path(value)) in images:
            value = images[path]
        elif attr == "href" and (target := detail_link(value)) in records:
            value = "/sora/public" + target
        return f'{attr}="{value}"'

    for route, markup in pages.items():
        # Snapshots have no write forms. The live response supplies the current versions for editing.
        markup = re.sub(r'<details class="editor"[^>]*>\s*<summary>.*?</summary>\s*<form\b.*?</form>\s*</details>', "", markup, flags=re.DOTALL)
        markup = ATTRIBUTE.sub(rewrite, markup)
        markup = markup.replace('src="/sora/public/archive.js"', f'src="/sora/public/archive.js?v={version}"')
        markup = "\n".join(line.rstrip() for line in markup.splitlines()) + "\n"
        output = DESTINATION / route.strip("/") / "index.html"
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(markup)

    read = DESTINATION / "read/index.html"
    read.write_text(re.sub(r'src="/sora/public/archive.js(?:\?[^"]*)?"', f'src="/sora/public/archive.js?v={version}"', read.read_text()))
    print(f"Saved {len(pages)} pages and localized {len(images)} image paths.")


if __name__ == "__main__":
    main()
