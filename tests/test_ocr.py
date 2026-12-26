# Copyright (c) 2026 Math2Word contributors
# SPDX-License-Identifier: AGPL-3.0-only
# Separate commercial terms available. See LICENSE and COMMERCIAL.md.

import io
import json
import os
import unittest
from unittest.mock import patch

from PIL import Image

import ocr
from app import app

HEADERS = {"X-Math2Word": "1"}
MATH = {"provider": "mathpix", "appId": "demo-id", "key": "demo-mathpix-key"}
VISION = {
    "provider": "vision",
    "model": "example",
    "url": "https://vision.example/v1/chat/completions",
    "key": "demo-vision-key",
}


class VisionTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()
        api = patch("ocr.requests.post")
        self.post = api.start()
        self.addCleanup(api.stop)
        self.post.return_value.status_code = 200

    def send(self, config, draft=None):
        form = {
            "image": (io.BytesIO(ocr.probe_image()), "test.png"),
            "config": json.dumps(config),
        }
        if draft is not None:
            form["draft"] = draft
        return self.client.post(
            "/api/ocr" if draft is None else "/api/review", data=form, headers=HEADERS
        )

    def test_mathpix_then_review(self):
        draft = r"设 \(x_1\) 为观测值。"
        verified = r"设 \(x_i\) 为观测值。"
        self.post.return_value.json.return_value = {"text": draft}
        response = self.send({**MATH, "url": VISION["url"]})
        self.assertEqual(response.json, {"text": draft})
        call = self.post.call_args
        self.assertEqual(call.args, ("https://api.mathpix.com/v3/text",))
        self.assertEqual(
            call.kwargs["headers"], {"app_id": MATH["appId"], "app_key": MATH["key"]}
        )
        self.assertFalse(call.kwargs["allow_redirects"])
        self.assertTrue(call.kwargs["json"]["src"].startswith("data:image/png;base64,"))
        self.assertNotIn(MATH["key"], str(call.kwargs["json"]))
        self.post.return_value.json.return_value = {
            "choices": [{"message": {"content": verified}, "finish_reason": "stop"}]
        }
        self.assertEqual(self.send(VISION, draft).json, {"text": verified})
        call = self.post.call_args
        self.assertEqual(call.args, (VISION["url"],))
        self.assertNotIn(MATH["key"], str(call))
        self.assertEqual(
            call.kwargs["headers"], {"Authorization": "Bearer " + VISION["key"]}
        )
        parts = call.kwargs["json"]["messages"][0]["content"]
        self.assertIn(json.dumps(draft, ensure_ascii=False), parts[0]["text"])
        self.assertEqual(parts[1]["type"], "image_url")
        self.assertEqual(self.post.call_count, 2)

    def test_missing_or_invalid_config(self):
        for options in [
            {},
            {**MATH, "appId": ""},
            {**MATH, "key": "a\nb"},
            {**VISION, "model": ""},
            {**VISION, "url": "http://vision.example/"},
            {**VISION, "url": "https://example.org/v1?secret=1"},
            {**VISION, "url": "https://me:pw@example.org"},
        ]:
            self.assertEqual(self.send(options).status_code, 422)
        self.assertEqual(self.send(MATH, "draft").status_code, 422)
        self.assertEqual(self.send(VISION, "").status_code, 422)
        self.post.assert_not_called()

    def test_test_image_and_no_shared_config(self):
        self.post.return_value.json.return_value = {"text": "x+1=2"}
        response = self.client.post("/api/test", json=MATH, headers=HEADERS)
        self.assertEqual(response.json, {"ok": True})
        self.assertIn("no-store", response.headers["Cache-Control"])
        self.assertEqual(self.post.call_count, 1)
        self.assertNotIn(MATH["key"], str(self.client.get("/api/status").json))
        self.assertEqual(self.client.post("/api/test", json=MATH).status_code, 403)
        self.assertEqual(self.post.call_count, 1)

    @patch.dict(
        os.environ,
        {
            "M2W_OCR_URL": "https://env.example/v1/chat/completions",
            "M2W_OCR_KEY": "env-private-token",
            "M2W_OCR_MODEL": "env-model",
        },
    )
    def test_environment_credentials_never_follow_custom_url(self):
        self.post.return_value.json.return_value = {
            "choices": [{"message": {"content": "x"}}]
        }
        self.assertEqual(self.send({**VISION, "key": ""}).status_code, 200)
        self.assertEqual(self.post.call_args.kwargs["headers"], {})
        self.assertEqual(self.send({**VISION, "provider": "env"}).status_code, 200)
        self.assertEqual(self.post.call_args.args[0], os.environ["M2W_OCR_URL"])
        self.assertNotIn("env-private-token", str(self.client.get("/api/status").json))

    def test_errors_are_sanitized_and_never_retried(self):
        for code in [200, 301, 401, 403, 429, 500]:
            self.post.return_value.status_code = code
            self.post.return_value.json.return_value = {
                "error": "secret " + MATH["key"]
            }
            response = self.send(MATH)
            self.assertEqual(response.status_code, 422)
            self.assertNotIn(MATH["key"], str(response.json))
        self.assertEqual(self.post.call_count, 6)
        self.post.return_value.status_code = 200
        self.post.return_value.json.return_value = {"text": MATH["key"]}
        self.assertEqual(self.send(MATH).status_code, 422)

    def test_large_photo_size_limit(self):
        img = Image.frombytes("RGB", (900, 900), os.urandom(900 * 900 * 3))
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        url = ocr.image_data(buf.getvalue(), mathpix=True)
        self.assertTrue(url.startswith("data:image/jpeg;base64,"))
        self.assertLess(len(url), 2_000_000)
