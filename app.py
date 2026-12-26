# Copyright (c) 2026 Math2Word contributors
# SPDX-License-Identifier: AGPL-3.0-only
# Separate commercial terms available. See LICENSE and COMMERCIAL.md.

"""Local-only Math2Word workspace."""

import io
import json

from flask import Flask, abort, request, send_file
from werkzeug.exceptions import HTTPException

import local_ocr
import ocr
from word_export import FormulaWordExportError, export_records_docx

app = Flask(__name__)
app.config.update(
    MAX_CONTENT_LENGTH=11 * 1024 * 1024, TRUSTED_HOSTS=["localhost", "127.0.0.1"]
)


@app.before_request
def local_only():
    if request.method != "POST":
        return
    origin = request.host_url.rstrip("/")
    if (
        request.headers.get("X-Math2Word") != "1"
        or request.headers.get("Origin", origin) != origin
    ):
        abort(403)


@app.after_request
def private(response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' blob: data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'"
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.errorhandler(Exception)
def failed(error):
    if isinstance(error, (FormulaWordExportError, ocr.RecognitionError)):
        return {"error": str(error)}, 422
    if isinstance(error, HTTPException):
        return {
            "error": "请求过大，请拆分内容。"
            if error.code == 413
            else "请检查请求格式。"
        }, error.code
    return {"error": "处理失败，请检查输入格式和本地安装。"}, 500


@app.get("/")
def home():
    return app.send_static_file("index.html")


@app.get("/api/status")
def status():
    return {"ocr": bool(ocr.settings())}


@app.get("/api/local")
def local_status():
    return local_ocr.status()


@app.post("/api/local/install")
def install_model():
    local_ocr.install()
    return local_ocr.status()


@app.post("/api/word")
def word():
    data = request.get_json()
    if not isinstance(data, dict):
        abort(400)
    docx = export_records_docx(data.get("records"))
    return send_file(
        io.BytesIO(docx),
        as_attachment=True,
        download_name="Math2Word.docx",
        mimetype="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )


@app.post("/api/test")
def test_service():
    config = request.get_json()
    if not isinstance(config, dict):
        abort(400)
    ocr.recognize(ocr.probe_image(), config)
    return {"ok": True}


@app.post("/api/ocr")
@app.post("/api/review")
def recognize():
    image = request.files.get("image")
    if not image:
        abort(400)
    try:
        config = json.loads(request.form.get("config", '{"provider":"env"}'))
    except ValueError:
        abort(400)
    if not isinstance(config, dict):
        abort(400)
    data = image.read(10 * 1024 * 1024 + 1)
    if len(data) > 10 * 1024 * 1024:
        abort(413)
    draft = request.form.get("draft", "") if request.path == "/api/review" else None
    if config.get("provider") == "local":
        if draft is not None:
            abort(400)
        return {"text": local_ocr.recognize(data, config.get("region"))}
    return {"text": ocr.recognize(data, config, draft=draft)}


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8765, debug=False)
