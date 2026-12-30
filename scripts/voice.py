"""Optional CPU dictation. Installation is explicit. Inference only reads memory and local files."""

from __future__ import annotations

import array
import hashlib
import os
import subprocess
import sys
import tempfile
import threading
from functools import lru_cache
from pathlib import Path
from urllib.request import urlopen

ROOT = Path.home() / ".topic-map" / "voice"
LIB = ROOT / ("sherpa-2.0.4-" + sys.implementation.cache_tag)
MODEL = ROOT / "sensevoice-20240717"
BASE_URL = (
    "https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17"
    "/resolve/2365baeacb507f821a0c8120fcee3d484dba7a07/"
)
FILES = {
    "tokens.txt": (315894, "f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc"),
    "model.int8.onnx": (
        239233841,
        "c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51",
    ),
}
RATE = 16000
MAX_SECONDS = 90
MAX_BYTES = 2 * RATE * MAX_SECONDS
_slot = threading.BoundedSemaphore(1)


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def install():
    MODEL.mkdir(exist_ok=True, parents=True)
    for name, (size, expected) in FILES.items():
        target = MODEL / name
        if target.is_file() and digest(target) == expected:
            continue
        print(f"Downloading {name} ({size / 1e6:.1f} MB)", flush=True)
        with tempfile.TemporaryDirectory(dir=MODEL) as tmp:
            part = Path(tmp) / name
            with urlopen(BASE_URL + name, timeout=90) as response, part.open("xb") as f:
                while data := response.read(1024 * 1024):
                    if f.tell() + len(data) > size:
                        raise ValueError("Unexpected download size")
                    f.write(data)
            if part.stat().st_size != size or digest(part) != expected:
                raise ValueError("Model download incomplete or invalid: " + name)
            os.replace(part, target)
    if not (LIB / "sherpa_onnx" / "__init__.py").is_file():
        with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
            staging = Path(tmp) / "lib"
            subprocess.run(
                [
                    sys.executable,
                    "-m",
                    "pip",
                    "install",
                    "--disable-pip-version-check",
                    "--only-binary=:all:",
                    "--no-cache-dir",
                    "--target",
                    str(staging),
                    "sherpa-onnx==2.0.4",
                ],
                check=True,
            )
            staging.rename(LIB)
    engine()
    print("Local speech is ready. Restart the local Topic Map page.")


def available():
    try:
        return (LIB / "sherpa_onnx" / "__init__.py").is_file() and all(
            (MODEL / name).stat().st_size == size for name, (size, _) in FILES.items()
        )
    except OSError:
        return False


@lru_cache(maxsize=1)
def engine():
    if not available():
        raise ValueError("尚未安装本地语音识别")
    for name, (_, expected) in FILES.items():
        if digest(MODEL / name) != expected:
            raise ValueError("本地语音模型校验失败，请重新安装")
    sys.path.insert(0, str(LIB))
    try:
        import sherpa_onnx
    finally:
        sys.path.remove(str(LIB))
    return sherpa_onnx.OfflineRecognizer.from_sense_voice(
        model=str(MODEL / "model.int8.onnx"),
        tokens=str(MODEL / "tokens.txt"),
        num_threads=3,
        use_itn=True,
        language="auto",
        provider="cpu",
    )


def segments(samples):
    """Keep utterances short and cut at a quiet 100 ms window where possible."""
    step = RATE // 10
    start = 0
    while len(samples) - start > 24 * RATE:
        cut = min(
            range(start + 14 * RATE, start + 23 * RATE, step),
            key=lambda i: max(map(abs, samples[i : i + step])),
        )
        cut += step // 2
        yield samples[start:cut]
        start = cut
    yield samples[start:]


def transcribe(pcm):
    if not (RATE // 2 <= len(pcm) <= MAX_BYTES and len(pcm) % 2 == 0):
        raise ValueError("请录制 0.25 到 90 秒的语音")
    samples = array.array("h", pcm)
    if sys.byteorder != "little":
        samples.byteswap()
    if max(map(abs, samples)) < 120:
        raise ValueError("没有听清，请靠近麦克风再说一次")
    if not _slot.acquire(False):
        raise ValueError("正在识别另一段语音，请稍后再试")
    try:
        recognizer = engine()
        result = []
        for part in segments(samples):
            if max(map(abs, part)) < 120:
                continue
            stream = recognizer.create_stream()
            stream.accept_waveform(RATE, [s / 32768.0 for s in part])
            recognizer.decode_stream(stream)
            text = stream.result.text.strip()
            if text:
                result.append(text)
        if not result:
            raise ValueError("没有识别到文字，请再试一次")
        return " ".join(result)
    finally:
        _slot.release()


if __name__ == "__main__":
    if sys.argv[1:] == ["install"]:
        install()
    elif sys.argv[1:] == ["check"]:
        engine()
        print("Local dictation ready.")
    else:
        sys.exit("Usage: python scripts/voice.py install | check")
