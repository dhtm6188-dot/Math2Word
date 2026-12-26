# Copyright (c) 2026 Math2Word contributors
# SPDX-License-Identifier: AGPL-3.0-only
# Separate commercial terms available. See LICENSE and COMMERCIAL.md.

"""Pix2Text-MFR 1.5. Only install() contacts the model host."""

import hashlib
import importlib.util
import json
import os
import re
import tempfile
import threading
import time
from functools import lru_cache
from pathlib import Path

import requests
from PIL import Image, ImageOps

from ocr import RecognitionError, prepare_image

REVISION = "1cef9f0bdcd6a4c63df7de1311fb0894593340cc"
SOURCE = f"https://huggingface.co/breezedeus/pix2text-mfr-1.5/resolve/{REVISION}/"
FILES = {
    "encoder_model.onnx": (
        87510770,
        "080a3f660f08bc9ebcacdd96e34be6b6400f8c7e62d7cd0dd8251badc37f610b",
    ),
    "decoder_model.onnx": (
        32026253,
        "917deb98e91a0453c5f234f58a0f32f9fb037de8527c7eb4ed394daf9e692f2a",
    ),
    "tokenizer.json": (
        113168,
        "4ffbeb2143e6a38324bb6111b7a8109530d38a076a8439aa5777535f0a32758a",
    ),
}
TOTAL = sum(size for size, _ in FILES.values())
MODEL_DIR = Path(
    os.getenv("M2W_MODEL_DIR")
    or Path.home() / ".cache" / "math2word" / "pix2text-mfr-1.5"
).expanduser()
_install_lock = threading.Lock()
_inference_lock = threading.Lock()
_downloaded = 0


@lru_cache(maxsize=12)
def _digest(path, mtime_ns, ctime_ns):
    # The timestamps invalidate the cache after a file is replaced.
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def valid(name):
    path = MODEL_DIR / name
    size, digest = FILES[name]
    try:
        st = path.stat()
        return (
            st.st_size == size
            and _digest(path, st.st_mtime_ns, st.st_ctime_ns) == digest
        )
    except OSError:
        return False


def status():
    runtime = all(
        importlib.util.find_spec(p) is not None for p in ("numpy", "onnxruntime")
    )
    installing = _install_lock.locked()
    ready = runtime and not installing and all(valid(name) for name in FILES)
    return {
        "ready": ready,
        "installing": installing,
        "runtime": runtime,
        "percent": 100
        if ready
        else min(99, 100 * _downloaded // TOTAL)
        if installing
        else 0,
    }


def install():
    """Explicit, pinned download with bounded size and atomic verified writes."""
    global _downloaded
    if not _install_lock.acquire(blocking=False):
        raise RecognitionError("模型正在下载，请稍候。")
    try:
        _downloaded = 0
        MODEL_DIR.mkdir(parents=True, exist_ok=True)
        for name, (size, expected) in FILES.items():
            if valid(name):
                _downloaded += size
                continue
            partial = None
            try:
                with tempfile.NamedTemporaryFile(dir=MODEL_DIR, delete=False) as stream:
                    partial = Path(stream.name)
                    digest = hashlib.sha256()
                    with requests.get(
                        SOURCE + name,
                        stream=True,
                        timeout=(12, 60),
                        auth=lambda req: req,
                    ) as response:
                        response.raise_for_status()
                        for chunk in response.iter_content(256 * 1024):
                            if stream.tell() + len(chunk) > size:
                                raise RecognitionError("模型文件校验失败，请重新下载。")
                            digest.update(chunk)
                            stream.write(chunk)
                            _downloaded += len(chunk)
                    if stream.tell() != size or digest.hexdigest() != expected:
                        raise RecognitionError("模型文件校验失败，请重新下载。")
                partial.replace(MODEL_DIR / name)
            finally:
                if partial is not None:
                    partial.unlink(missing_ok=True)
    except (requests.RequestException, OSError):
        raise RecognitionError(
            "下载失败，请检查网络和磁盘空间，或按 README 离线安装模型。"
        ) from None
    finally:
        _install_lock.release()


def _pixels(image):
    import numpy as np

    gray = image.convert("L")
    # Normalize dark screenshots and crop page margins before the fixed-size encoder.
    if gray.resize((1, 1)).getpixel((0, 0)) < 128:
        gray = ImageOps.invert(gray)
    lo, hi = gray.getextrema()
    if hi - lo < 24:
        raise RecognitionError("未找到清晰公式，请框选一条公式后重试。")
    gray = ImageOps.autocontrast(gray)
    bounds = gray.point(lambda v: 255 if v < 185 else 0).getbbox()
    if not bounds or bounds[2] - bounds[0] < 5 or bounds[3] - bounds[1] < 5:
        raise RecognitionError("未找到清晰公式，请框选一条公式后重试。")
    gray = ImageOps.expand(gray.crop(bounds), border=4, fill=255)
    resized = gray.resize((384, 384), Image.Resampling.BICUBIC).convert("RGB")
    pixels = np.asarray(resized, dtype=np.float32) / 127.5 - 1
    return pixels.transpose(2, 0, 1)[None]


def _decode(pieces):
    # Invert the ByteLevel alphabet used by tokenizer.json (BPE decoding only).
    alphabet = {
        i: i for i in range(256) if 33 <= i <= 126 or 161 <= i <= 172 or 174 <= i <= 255
    }
    hidden = [i for i in range(256) if i not in alphabet]
    alphabet.update(enumerate(hidden, 256))
    text = bytes(alphabet[ord(c)] for c in "".join(pieces)).decode("utf-8").strip()
    # Preserve command boundaries, matrix row breaks and literal text.
    text = re.sub(r"([_^])\s*\{\s*\}", "", text)
    text = re.sub(
        r"\\begin\{array\}\s*\{([lcr|\s]+)\}",
        lambda m: r"\begin{array}{" + re.sub(r"\s+", "", m[1]) + "}",
        text,
    )
    text = re.sub(
        r"\\operatorname(\*?)\s*\{([A-Za-z ]+)\}",
        lambda m: r"\operatorname" + m[1] + "{" + m[2].replace(" ", "") + "}",
        text,
    )
    text = re.sub(r" *([_^]) *", r"\1", text)
    text = re.sub(r"\{ +", "{", text)
    text = re.sub(r" +\}", "}", text)
    text = re.sub(r"(\\[A-Za-z]+) +(?=\{)", r"\1", text)
    return text.strip()


@lru_cache(maxsize=1)
def _load(directory):
    import onnxruntime as ort

    options = ort.SessionOptions()
    options.intra_op_num_threads = min(3, os.cpu_count() or 1)
    options.inter_op_num_threads = 1
    options.add_session_config_entry("session.intra_op.allow_spinning", "0")

    def session(name):
        return ort.InferenceSession(
            str(directory / name),
            sess_options=options,
            providers=["CPUExecutionProvider"],
        )

    vocab = json.loads((directory / "tokenizer.json").read_text(encoding="utf-8"))[
        "model"
    ]["vocab"]
    return (
        session("encoder_model.onnx"),
        session("decoder_model.onnx"),
        {v: k for k, v in vocab.items()},
    )


def _infer(image):
    import numpy as np

    pixels = _pixels(image)
    encoder, decoder, tokens = _load(MODEL_DIR)
    features = encoder.run(["last_hidden_state"], {"pixel_values": pixels})[0]
    ids = [1]
    deadline = time.monotonic() + 60
    for _ in range(512):
        if time.monotonic() > deadline:
            break
        scores = decoder.run(
            ["logits"],
            {
                "input_ids": np.asarray([ids], dtype=np.int64),
                "encoder_hidden_states": features,
            },
        )[0]
        token = int(scores[0, -1].argmax())
        if token == 2:
            latex = _decode(tokens[i] for i in ids[1:])
            if latex and len(latex) <= 12000:
                return "\\[\n" + latex + "\n\\]"
            break
        if token < 5:
            break
        ids.append(token)
    raise RecognitionError("未得到完整公式，请缩小选区或换一张更清晰的图片。")


def recognize(data, region=None):
    if not status()["ready"]:
        raise RecognitionError("请先下载本地模型或检查本地依赖。")
    if not _inference_lock.acquire(blocking=False):
        raise RecognitionError("本机正在识别另一张图片，请稍后重试。")
    try:
        image = prepare_image(data, region)
        return _infer(image)
    except RecognitionError:
        raise
    except Exception:  # noqa: BLE001 - keep runtime exception details off the wire
        raise RecognitionError("本地识别失败，请检查模型、运行环境或图片。") from None
    finally:
        _inference_lock.release()


if __name__ == "__main__":
    install()
    print("Verified Pix2Text-MFR 1.5 in", MODEL_DIR)
