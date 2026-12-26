# Copyright (c) 2026 Math2Word contributors
# SPDX-License-Identifier: AGPL-3.0-only
# Separate commercial terms available. See LICENSE and COMMERCIAL.md.

"""Build the static GitHub Pages artifact, without publishing Python or user data."""

import argparse
import hashlib
import io
import json
import shutil
import tarfile
from pathlib import Path

import requests

import local_ocr

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "pages"
OUT = ROOT / "site-build"
ORT = "https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.22.0.tgz"
PIN = "e293551f9d36d003e293d0f2937fee7b3dfdcef76d71d1449b55e2d4157c7aea"


def split_asset(data, expected):
    """Keep each request small and allow retrying a single failed part."""
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError("Unexpected model content")
    size = 4 * 1024 * 1024
    parts = []
    for offset in range(0, len(data), size):
        chunk = data[offset : offset + size]
        key = hashlib.sha256(chunk).hexdigest()
        (OUT / "model" / (key + ".bin")).write_bytes(chunk)
        parts.append(key)
    return {"size": len(data), "sha256": expected, "parts": parts}


def build(archive):
    if archive:
        raw = archive.read_bytes()
    else:
        r = requests.get(ORT, timeout=90)
        r.raise_for_status()
        raw = r.content
    if hashlib.sha256(raw).hexdigest() != PIN:
        raise ValueError("Unexpected ONNX Runtime Web package")
    local_ocr.install()
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "model").mkdir(parents=True)
    (OUT / "static").mkdir()
    for name in [
        "app.js",
        "i18n.js",
        "local.js",
        "parser.js",
        "examples.js",
        "style.css",
        "katex.min.js",
        "mark.svg",
        "formula-example.png",
    ]:
        shutil.copyfile(ROOT / "static" / name, OUT / "static" / name)
    for name in ["word.js", "browser.js"]:
        shutil.copyfile(WEB / name, OUT / name)
    shutil.copytree(WEB / "licenses", OUT / "licenses")
    shutil.copyfile(ROOT / "static/LICENSE-KaTeX", OUT / "licenses/KaTeX.txt")
    shutil.copyfile(ROOT / "LICENSE", OUT / "licenses/AGPL.txt")
    manifest = {}
    for name, (_, digest) in local_ocr.FILES.items():
        manifest[name] = split_asset((local_ocr.MODEL_DIR / name).read_bytes(), digest)
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as pkg:
        js = "ort.wasm.bundle.min.mjs"
        wasm = "ort-wasm-simd-threaded.wasm"
        (OUT / js).write_bytes(pkg.extractfile("package/dist/" + js).read())
        glue = "ort-wasm-simd-threaded.mjs"
        (OUT / glue).write_bytes(pkg.extractfile("package/dist/" + glue).read())
        binary = pkg.extractfile("package/dist/" + wasm).read()
        manifest[wasm] = split_asset(binary, hashlib.sha256(binary).hexdigest())
    worker = (
        "self.modelManifest = "
        + json.dumps(manifest)
        + ";\n"
        + (WEB / "worker.js").read_text(encoding="utf-8")
    )
    (OUT / "ocr-worker.js").write_text(worker, encoding="utf-8")
    html = (
        (ROOT / "static/index.html")
        .read_text(encoding="utf-8")
        .replace('"/static/', '"./static/')
    )

    def replace(before, after):
        nonlocal html
        if html.count(before) != 1:
            raise ValueError(f"Expected exactly one {before}")
        html = html.replace(before, after)

    replace(
        '<meta charset="utf-8">',
        """<meta charset="utf-8">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'">""",
    )
    replace(
        '<script defer src="./static/local.js">',
        """<script defer src="./word.js"></script>
<script defer src="./browser.js?v=2"></script>
<script defer src="./static/local.js">""",
    )
    replace(
        'data-zh="本地工作台">Local workspace', 'data-zh="浏览器版">Browser edition'
    )
    replace(
        '<button id="apiSettings"',
        '''<a class="sourceLink" href="https://github.com/dhtm6188-dot/Math2Word" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
  <button hidden disabled id="apiSettings"''',
    )
    replace('<button id="apiMode"', '<button hidden disabled id="apiMode"')
    replace(
        'id="settings" aria-labelledby', 'id="settings" hidden inert aria-labelledby'
    )
    replace(
        'data-zh="下载本地模型 · 120 MB">Download model · 120 MB',
        'data-zh="下载浏览器模型 · 131 MB">Download model · 131 MB',
    )
    replace(
        'data-zh="本地识别可能漏掉标注、错读下标，甚至把 ≥ 读成 &gt;。复杂公式若允许外发，建议用 Mathpix 识别，再由视觉模型二次核验。两次结果都要对照原图检查。">Local OCR can miss labels, misread subscripts or turn ≥ into &gt;. For complex equations you can share, consider Mathpix with a second pass by a vision model. Check both against the original.',
        'data-zh="本地识别可能漏掉标注、错读下标，甚至把 ≥ 读成 &gt;。导出前请对照原图核对。">OCR can miss labels, misread subscripts or turn ≥ into &gt;. Compare the result with the image before exporting.',
    )
    download_note = """<aside class="localEdition" role="note">
  <strong data-zh="想提高公式识别精度？">Need more accurate formula recognition?</strong>
  <p data-zh="下载本地版（需 Python 3.11），在「API 设置」中填入自己的 API Key，即可使用 Mathpix 识别并配置视觉模型二次核验。服务商可能收费。">Download the local edition (Python 3.11 required). Add your own API keys in API settings to use Mathpix and a vision model for a second pass. Provider fees may apply.</p>
  <div class="localLinks">
    <a class="localDownload" href="https://github.com/dhtm6188-dot/Math2Word/archive/refs/heads/main.zip" target="_blank" rel="noopener noreferrer">
      <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>
      <span data-zh="下载本地版（ZIP）">Download local edition (ZIP)</span>
    </a>
    <a class="guideEn" href="https://github.com/dhtm6188-dot/Math2Word/blob/main/README.md#local-python-edition" target="_blank" rel="noopener noreferrer">Setup guide ↗</a>
    <a class="guideZh" href="https://github.com/dhtm6188-dot/Math2Word/blob/main/README.zh-CN.md#本地-python-版安装" target="_blank" rel="noopener noreferrer">安装指南 ↗</a>
  </div>
</aside>"""
    replace(
        '<p id="progress" role="status"></p>',
        '<p id="progress" role="status"></p>' + download_note,
    )
    start = html.index('<p data-zh="清晰的单条公式')
    end = html.index('<form method="dialog">', start)
    html = (
        html[:start]
        + """<p data-zh="文字、图片和 Word 文件只在浏览器里处理。刷新前请导出或复制。图片识别需额外下载约 131 MB 模型和运行组件，浏览器可能清理缓存。">Text, images and documents stay in this browser. Export or copy your work before reloading. Image OCR downloads about 131 MB of model and runtime files. Your browser may clear the cache.</p>
<p data-zh="截图请框选单条公式。复杂命令、长公式和手写内容请人工核对。">Crop screenshots to one equation. Check complex notation, long expressions and handwriting carefully.</p>
"""
        + download_note
        + """<p><a href="https://github.com/dhtm6188-dot/Math2Word" data-zh="项目源码">Source code</a> · <a href="./licenses/AGPL.txt">AGPL-3.0</a> · <a href="https://github.com/dhtm6188-dot/Math2Word/blob/main/THIRD_PARTY.md" data-zh="第三方许可">Third-party notices</a></p>
"""
        + html[end:]
    )
    (OUT / "index.html").write_text(html, encoding="utf-8")
    print(
        "Built",
        OUT.name,
        "with",
        sum(x["size"] for x in manifest.values()),
        "bytes of optional OCR data.",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--ort-archive", type=Path)
    build(parser.parse_args().ort_archive)
