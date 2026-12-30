'use strict';

// Keep live audio and interim results out of drafts, history and the conversation bridge.
function createVoice({ $, icon, toast, room, target, version }) {
  const local = document.body.dataset.dictation === 'local';
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const speech = window.speechSynthesis;
  const mic = $('mic'),
    input = $('input'),
    finish = $('voiceFinish'),
    send = $('voiceSend');
  const live = document.body.dataset.mode === 'live';
  const hint = /Win/i.test(navigator.platform)
    ? '也可在输入框按 Win + H 听写'
    : '也可用系统键盘听写';
  const title = local ? '语音输入 · 本机离线识别' : '语音输入 · 浏览器听写';
  let current = null,
    consent = false,
    reading = null;
  mic.title = title;
  if (!live) {
    send.title = '识别并保存追问';
    send.setAttribute('aria-label', send.title);
  }

  function stopReading() {
    if (!reading) return;
    const { button, idle } = reading;
    reading = null;
    speech.cancel();
    button.innerHTML = idle;
    button.classList.remove('playing');
    button.setAttribute('aria-pressed', 'false');
  }
  function bindRead(heading, text, answer) {
    if (!text || !speech || !window.SpeechSynthesisUtterance) return;
    const button = document.createElement('button');
    button.id = 'listen';
    button.title = answer ? '朗读本节点最新回答' : '朗读本节点说明';
    const idle = icon('speaker') + '朗读';
    button.innerHTML = idle;
    button.setAttribute('aria-pressed', 'false');
    heading.insertBefore(button, heading.lastElementChild);
    button.onclick = async () => {
      if (reading) return stopReading();
      if (current) return toast('请先结束语音输入');
      const session = (reading = { button, idle });
      button.innerHTML = icon('square') + '停止';
      button.classList.add('playing');
      button.setAttribute('aria-pressed', 'true');
      // Never select the default voice blindly. It can be an online service.
      const clean = text
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/https?:\/\/\S+|[*#_~\x60]/gi, '')
        .trim();
      const lang = /[\u3400-\u9fff]/.test(clean) ? 'zh' : 'en';
      const findVoice = () => {
        const voices = speech.getVoices().filter((v) => v.localService && v.lang.startsWith(lang));
        return voices.find((v) => /^(zh[-_]CN|en[-_]US)/i.test(v.lang)) || voices[0];
      };
      let voice = findVoice();
      for (let i = 0; !voice && i < 10 && reading === session; i++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        voice = findVoice();
      }
      if (reading !== session) return;
      if (!voice || !clean) {
        stopReading();
        return toast(!voice ? '未找到匹配的本机朗读语音' : '没有可朗读的文字');
      }
      const parts = clean.match(/[^。！？!?\n]{1,130}[。！？!?]?/gu) || [];
      let index = 0;
      function next() {
        if (reading !== session) return;
        if (index >= parts.length) return stopReading();
        const line = (session.line = new SpeechSynthesisUtterance(parts[index++]));
        line.voice = voice;
        line.lang = voice.lang;
        line.onend = next;
        line.onerror = () => {
          if (reading !== session) return;
          stopReading();
          toast('朗读中断，请检查系统语音设置');
        };
        speech.speak(line);
      }
      next();
    };
  }

  function show(state, label) {
    current.state = state;
    const listening = state === 'listening',
      confirm = state === 'confirm';
    $('composerTools').hidden = true;
    $('voiceBar').hidden = false;
    $('voiceState').textContent = label;
    if (listening) {
      input.placeholder = $('send').disabled
        ? '请说话，最长 90 秒…'
        : live
          ? '请说话，点 ↑ 直接发送…'
          : '请说话，点 ↑ 保存追问…';
    } else input.placeholder = current.placeholder;
    $('voiceNotice').hidden = !confirm;
    $('voiceTimer').hidden = !listening;
    finish.hidden = !listening && !confirm;
    finish.textContent = confirm ? '继续听写' : '转成文字';
    send.hidden = !listening;
    send.disabled = $('send').disabled;
    mic.disabled = !listening;
    mic.classList.toggle('recording', listening);
    mic.innerHTML = icon(listening ? 'square' : 'mic');
    mic.title = listening ? '结束并转成文字' : title;
    mic.setAttribute('aria-label', listening ? mic.title : '语音输入');
    room();
  }
  function release(s) {
    clearInterval(s.clock);
    clearTimeout(s.timeout);
    s.stream?.getTracks().forEach((t) => t.stop());
    if (s.node) {
      s.node.port.onmessage = null;
      s.node.disconnect();
    }
    if (s.context && s.context.state !== 'closed') s.context.close().catch(() => {});
  }
  function cancel() {
    const s = current;
    if (!s) return;
    current = null;
    release(s);
    s.controller?.abort();
    if (s.recognition) {
      s.recognition.onresult = s.recognition.onend = s.recognition.onerror = null;
      s.recognition.abort();
    }
    input.readOnly = false;
    input.value = s.original;
    input.placeholder = s.placeholder;
    input.setSelectionRange(s.start, s.end);
    $('voiceBar').hidden = true;
    $('composerTools').hidden = false;
    mic.disabled = input.disabled;
    mic.classList.remove('recording');
    mic.style.removeProperty('--level');
    mic.innerHTML = icon('mic');
    mic.title = title;
    mic.setAttribute('aria-label', '语音输入');
    room();
  }
  function reject(s, message) {
    if (s !== current) return;
    cancel();
    input.focus({ preventScroll: true });
    toast(message);
  }
  function complete(s, text) {
    if (s !== current) return;
    if (target() !== s.target || input.disabled || document.hidden) return cancel();
    text = text.trim();
    if (!text) return reject(s, '没有听清，请再说一次');
    const value = s.before + text + s.after;
    if (value.length > input.maxLength)
      return reject(s, '合并后超过 5000 字。已保留原文，请分段输入');
    cancel();
    input.value = value;
    input.setSelectionRange(s.start + text.length, s.start + text.length);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    if (s.send && !$('send').disabled) return $('send').click();
    input.focus({ preventScroll: true });
    if (s.send) toast('暂时无法发送，文字已留在输入框');
  }
  function listening(s) {
    clearTimeout(s.timeout);
    $('voiceTimer').textContent = '0:00';
    show('listening', local ? '本机听写' : '正在听写');
    const start = performance.now();
    s.clock = setInterval(() => {
      const sec = Math.floor((performance.now() - start) / 1000);
      $('voiceTimer').textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
      send.disabled = $('send').disabled;
      if (sec >= 90) end(false);
    }, 250);
  }

  async function offline(s) {
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode || !window.AudioContext)
      return reject(s, '当前窗口不支持录音，' + hint);
    try {
      s.context = new AudioContext({ sampleRate: 16000 });
      await s.context.resume();
      if (s !== current) return;
      if (s.context.sampleRate !== 16000) return reject(s, '录音格式不受支持，' + hint);
      await s.context.audioWorklet.addModule('./capture.js');
      if (s !== current) return;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      if (s !== current) return stream.getTracks().forEach((t) => t.stop());
      s.stream = stream;
      s.chunks = [];
      s.size = 0;
      const node = (s.node = new AudioWorkletNode(s.context, 'topic-map-input'));
      node.onprocessorerror = () => reject(s, '录音中断，请再试一次');
      stream.getAudioTracks()[0].onended = () => {
        if (s === current && s.state === 'listening') end(false);
      };
      node.port.onmessage = ({ data: { data, peak } }) => {
        if (s !== current || s.state !== 'listening') return;
        s.chunks.push(data);
        s.size += data.byteLength;
        if (s.chunks.length % 4 === 0)
          mic.style.setProperty('--level', Math.min(6, Math.sqrt(peak) * 9) + 'px');
        if (s.size >= 90 * 32000) end(false);
      };
      const source = s.context.createMediaStreamSource(stream);
      source.connect(node).connect(s.context.destination);
      listening(s);
    } catch (error) {
      const message =
        error.name === 'NotAllowedError'
          ? '未获得麦克风权限'
          : error.name === 'NotFoundError'
            ? '未找到麦克风'
            : '无法启动录音';
      reject(s, message + '，' + hint);
    }
  }
  async function decode(s) {
    if (s.size < 8000) return reject(s, '录音太短，请再说一次');
    s.controller = new AbortController();
    s.timeout = setTimeout(() => reject(s, '本机识别超时，请重试'), 45000);
    try {
      const result = await fetch('./transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream', 'X-Topic-Map': version },
        body: new Blob(s.chunks),
        signal: s.controller.signal,
      });
      const data = await result.json();
      if (!result.ok) return reject(s, data.error || '本机识别失败，请重试');
      complete(s, data.text);
    } catch {
      reject(s, '未能连接本机识别服务，' + hint);
    }
  }
  function browser(s) {
    try {
      const rec = (s.recognition = new Recognition());
      rec.lang = 'zh-CN';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onstart = () => {
        if (s === current) listening(s);
      };
      rec.onresult = (e) => {
        if (s !== current) return;
        const results = Array.from(e.results).filter((r) => r.length);
        s.finalText = results
          .filter((r) => r.isFinal)
          .map((r) => r[0].transcript)
          .join('');
        s.draft = results.map((r) => r[0].transcript).join('');
        input.value = s.before + s.draft + s.after;
      };
      rec.onerror = (e) => {
        const msg = {
          'not-allowed': '未获得麦克风权限',
          'service-not-allowed': '浏览器未开启语音服务',
          'audio-capture': '无法使用麦克风',
          'no-speech': '没有检测到声音',
          network: '浏览器语音服务不可用',
        }[e.error];
        reject(s, (msg || '听写中断') + '，' + hint);
      };
      rec.onend = () => {
        if (!s.finalText || s.finalText !== s.draft) s.send = false;
        complete(s, s.draft || '');
      };
      rec.start();
    } catch {
      reject(s, '浏览器无法启动听写，' + hint);
    }
  }
  function begin() {
    const s = current;
    show('starting', '正在开启麦克风…');
    s.timeout = setTimeout(() => reject(s, '麦克风启动超时，' + hint), 30000);
    if (local) offline(s);
    else browser(s);
  }
  function end(direct) {
    const s = current;
    if (!s) return;
    if (s.state === 'confirm') {
      consent = true;
      return begin();
    }
    if (s.state !== 'listening') return;
    s.send = direct;
    show('processing', '正在转成文字…');
    release(s);
    if (local) return decode(s);
    s.timeout = setTimeout(() => reject(s, '听写超时，请重试'), 10000);
    try {
      s.recognition.stop();
    } catch {
      reject(s, '听写已中断，' + hint);
    }
  }
  mic.onclick = () => {
    if (current) return end(false);
    if (input.disabled) return;
    stopReading();
    if (!local && !Recognition) {
      input.focus();
      return toast('浏览器不支持语音识别，' + hint);
    }
    const original = input.value,
      start = input.selectionStart,
      endAt = input.selectionEnd;
    current = {
      original,
      placeholder: input.placeholder,
      start,
      end: endAt,
      target: target(),
      before: original.slice(0, start),
      after: original.slice(endAt),
    };
    input.readOnly = true;
    if (!local && !consent) return show('confirm', '浏览器识别');
    begin();
  };
  $('voiceCancel').onclick = () => {
    cancel();
    input.focus({ preventScroll: true });
  };
  finish.onclick = () => end(false);
  send.onclick = () => end(true);
  function stop() {
    cancel();
    stopReading();
  }
  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  return { active: () => !!current, stop, bindRead };
}
