# Copyright (c) 2026 Math2Word contributors
# SPDX-License-Identifier: AGPL-3.0-only
# Separate commercial terms available. See LICENSE and COMMERCIAL.md.

"""No network or external credentials required. Run with cached weights for the model test."""

import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from PIL import Image

import local_ocr
from app import app
from ocr import RecognitionError, prepare_image

HEADERS = {"X-Math2Word": "1"}
EXAMPLE = Path(__file__).resolve().parents[1] / "static/formula-example.png"


def send(client, region=None, path="/api/ocr"):
    return client.post(
        path,
        headers=HEADERS,
        data={
            "image": (io.BytesIO(EXAMPLE.read_bytes()), "input.png"),
            "config": json.dumps({"provider": "local", "region": region}),
        },
    )


class LocalFormulaTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.directory = Path(tmp.name)
        model_dir = patch.object(local_ocr, "MODEL_DIR", self.directory)
        model_dir.start()
        self.addCleanup(model_dir.stop)

    @patch("requests.sessions.Session.send")
    def test_missing_model_does_not_download_or_fall_back(self, network):
        self.assertFalse(self.client.get("/api/local").json["ready"])
        self.assertEqual(send(self.client).status_code, 422)
        self.assertEqual(send(self.client, path="/api/review").status_code, 400)
        self.assertEqual(self.client.post("/api/local/install").status_code, 403)
        network.assert_not_called()

    def test_verified_cache(self):
        blob = b"synthetic fixture"
        manifest = {"fixture": (len(blob), hashlib.sha256(blob).hexdigest())}
        response = MagicMock()
        response.iter_content.return_value = [blob]
        with (
            patch.object(local_ocr, "FILES", manifest),
            patch("local_ocr.requests.get") as fetch,
        ):
            fetch.return_value.__enter__.return_value = response
            local_ocr.install()
            local_ocr.install()
            fetch.assert_called_once()
            self.assertTrue(local_ocr.valid("fixture"))
            (self.directory / "fixture").write_bytes(b"x" * len(blob))
            self.assertFalse(local_ocr.valid("fixture"))
            response.iter_content.return_value = [b"z" * len(blob)]
            with self.assertRaises(RecognitionError):
                local_ocr.install()
            self.assertFalse(local_ocr.valid("fixture"))
            self.assertEqual(len(list(self.directory.iterdir())), 1)

    def test_region(self):
        data = EXAMPLE.read_bytes()
        with Image.open(EXAMPLE) as image:
            self.assertEqual(
                prepare_image(data, [0, 0, 0.5, 1]).size,
                (round(image.width / 2), image.height),
            )
        for region in (
            [],
            [0, 0, 1, 2],
            [0, 0, 0.001, 1],
            [1, 1, 0, 0],
            ["0", 0, 1, 1],
        ):
            with self.assertRaises(RecognitionError):
                prepare_image(data, region)
        with self.assertRaises(RecognitionError):
            local_ocr._pixels(Image.new("L", (100, 50), 255))

    def test_byte_level_decoder(self):
        self.assertEqual(local_ocr._decode(["x", "Ġ^", "Ġ{", "Ġ2", "Ġ}"]), "x^{2}")
        self.assertEqual(
            local_ocr._decode([r"\begin{array}Ġ{ĠcĠcĠ}"]), r"\begin{array}{cc}"
        )

    @patch("local_ocr._infer", return_value=r"\[x^2\]")
    @patch("local_ocr.status", return_value={"ready": True})
    @patch("requests.sessions.Session.send")
    def test_local_request_never_calls_provider(self, network, status, infer):
        response = send(self.client, [0.2, 0, 0.8, 1])
        self.assertEqual(response.json, {"text": r"\[x^2\]"})
        network.assert_not_called()
        infer.assert_called_once()


class InstalledModelTests(unittest.TestCase):
    @unittest.skipUnless(
        local_ocr.status()["ready"], "run python local_ocr.py to enable real inference"
    )
    @patch("socket.socket.connect", side_effect=AssertionError("offline"))
    @patch("requests.sessions.Session.send", side_effect=AssertionError("offline"))
    def test_quadratic_without_network(self, network, sockets):
        result = send(app.test_client())
        self.assertEqual(result.status_code, 200, result.json)
        for token in [r"\frac", r"\pm", r"\sqrt", "4", "2"]:
            self.assertIn(token, result.json["text"])
        network.assert_not_called()
        sockets.assert_not_called()
