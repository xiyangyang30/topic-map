"""No microphone, model, network or audio files required."""

import array
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import voice


class VoiceTests(unittest.TestCase):
    @patch("voice.engine")
    def test_reject_bad_audio_before_loading_model(self, engine):
        for pcm in (b"", bytes(7998), bytes(8123), bytes(32000), bytes(voice.MAX_BYTES + 2)):
            with self.subTest(size=len(pcm)), self.assertRaises(ValueError):
                voice.transcribe(pcm)
        engine.assert_not_called()

    def test_quiet_split_is_lossless_at_limit(self):
        samples = array.array("h", [2345]) * (voice.MAX_SECONDS * voice.RATE)
        samples[18 * voice.RATE : 19 * voice.RATE] = array.array("h", [0]) * voice.RATE
        pieces = list(voice.segments(samples))
        self.assertTrue(all(0 < len(p) <= 24 * voice.RATE for p in pieces))
        self.assertEqual(pieces[0][-1], 0)
        self.assertEqual(sum(pieces, array.array("h")), samples)

    @patch("voice.engine")
    def test_decoding_format_and_busy_release(self, engine):
        stream = SimpleNamespace(accept_waveform=MagicMock(), result=SimpleNamespace(text=" 你好 "))
        recognizer = engine.return_value
        recognizer.create_stream.return_value = stream
        pcm = b"\x00\x40" * voice.RATE
        with voice._slot, self.assertRaisesRegex(ValueError, "正在识别"):
            voice.transcribe(pcm)
        recognizer.decode_stream.side_effect = [RuntimeError, None, None]
        with self.assertRaises(RuntimeError):
            voice.transcribe(pcm)
        self.assertEqual(voice.transcribe(pcm), "你好")
        stream.accept_waveform.assert_called_with(16000, [0.5] * 16000)
        stream.result.text = " "
        with self.assertRaisesRegex(ValueError, "没有识别"):
            voice.transcribe(pcm)

    def test_absent_model_does_not_trigger_download(self):
        with patch("voice.available", return_value=False), patch("voice.urlopen") as network:
            with self.assertRaisesRegex(ValueError, "尚未安装"):
                voice.engine()
            network.assert_not_called()
