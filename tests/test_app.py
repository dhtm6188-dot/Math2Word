# Copyright (c) 2026 Math2Word contributors
# SPDX-License-Identifier: AGPL-3.0-only
# Separate commercial terms available. See LICENSE and COMMERCIAL.md.

import io
import os
import unittest
from unittest.mock import patch
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import requests
from PIL import Image

from app import app
from word_export import NS, inspect_docx_records

HEADERS = {"X-Math2Word": "1"}
CONFIG = {
    "M2W_OCR_URL": "http://127.0.0.1:9999/v1/chat/completions",
    "M2W_OCR_MODEL": "test-model",
    "M2W_OCR_KEY": "dummy-for-test",
}


class Workspace(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def export(self, *blocks):
        return self.client.post(
            "/api/word", json={"records": [{"blocks": blocks}]}, headers=HEADERS
        )

    def test_native_equations(self):
        response = self.export(
            {
                "type": "rich_prose",
                "runs": [
                    {"type": "text", "text": "设样本 "},
                    {"type": "inline_formula", "latex": "x_i"},
                    {"type": "text", "text": " is positive."},
                ],
            },
            {"type": "formula", "latex": r"\frac{1}{n}\sum_{i=1}^n x_i\tag{2.1}"},
            {"type": "formula", "latex": r"\begin{pmatrix}1&2\\3&4\end{pmatrix}"},
            {"type": "formula", "latex": r"\begin{align} y&=1\\[6pt]&=x \end{align}"},
            {
                "type": "formula",
                "latex": r"f(x)=\begin{cases}x&x>0\\0&x\leq0\end{cases}",
            },
        )
        self.assertEqual(response.status_code, 200, response.get_json(silent=True))
        info = inspect_docx_records(response.data)
        self.assertEqual(info["equations"], 5)
        self.assertEqual(info["pictures"], 0)
        self.assertIn("设样本  is positive.(2.1)", info["visible_text"])
        with ZipFile(io.BytesIO(response.data)) as z:
            root = ET.fromstring(z.read("word/document.xml"))
            self.assertIsNotNone(root.find(".//m:f", NS))
            self.assertEqual(len(root.findall(".//m:m", NS)[0].findall("m:mr", NS)), 2)
            self.assertEqual(len(root.findall(".//m:eqArr/m:e", NS)), 2)

    def test_invalid_input(self):
        for latex in [r"\frac{a}{b", r"\input{file}", r"\notARealMacro{a}"]:
            with self.subTest(latex=latex):
                self.assertEqual(
                    self.export({"type": "formula", "latex": latex}).status_code, 422
                )
        self.assertEqual(self.export({"type": "formula_image"}).status_code, 422)

    def test_local_boundary(self):
        self.assertEqual(self.client.post("/api/word", json={}).status_code, 403)
        headers = {**HEADERS, "Origin": "https://example.invalid"}
        self.assertEqual(self.client.post("/api/ocr", headers=headers).status_code, 403)
        self.assertEqual(
            self.client.get("/", headers={"Host": "example.invalid"}).status_code, 400
        )

    def upload(self):
        image = io.BytesIO()
        Image.new("RGB", (16, 16), "white").save(image, format="PNG")
        image.seek(0)
        return self.client.post(
            "/api/ocr", data={"image": (image, "image.png")}, headers=HEADERS
        )

    @patch.dict(os.environ, {"M2W_OCR_URL": ""})
    @patch("ocr.requests.post")
    def test_offline(self, post):
        self.assertEqual(self.client.get("/api/status").json, {"ocr": False})
        self.assertEqual(self.upload().status_code, 422)
        self.assertEqual(
            self.export({"type": "prose", "text": "Text only."}).status_code, 200
        )
        post.assert_not_called()

    @patch.dict(os.environ, CONFIG)
    @patch("ocr.requests.post")
    def test_transcription(self, post):
        post.return_value.status_code = 200
        post.return_value.json.return_value = {
            "choices": [{"message": {"content": "设 $x$。"}, "finish_reason": "stop"}]
        }
        self.assertEqual(self.upload().json, {"text": "设 $x$。"})
        self.assertEqual(self.client.get("/api/status").json, {"ocr": True})
        body = post.call_args.kwargs["json"]
        self.assertTrue(
            body["messages"][0]["content"][1]["image_url"]["url"].startswith(
                "data:image/png;base64,"
            )
        )
        post.return_value.json.return_value = {
            "choices": [{"message": {"content": "partial"}, "finish_reason": "length"}]
        }
        self.assertEqual(self.upload().status_code, 422)
        post.side_effect = requests.Timeout("dummy-for-test")
        response = self.upload()
        self.assertEqual(response.status_code, 422)
        self.assertNotIn(b"dummy-for-test", response.data)
