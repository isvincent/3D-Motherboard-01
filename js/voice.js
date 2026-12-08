/* ============================================================
   語音教學模組（Web Speech API：speechSynthesis）
   - 優先選用臺灣華語（zh-TW）聲音
   - 長句自動切段，避免 Chrome 朗讀超過 15 秒被截斷
   - 提供字幕回呼，讓畫面同步顯示目前朗讀的句子
   ============================================================ */
const synth = window.speechSynthesis;
const LS = 'mb3d.voice';

function load() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } }
function save(o) { try { localStorage.setItem(LS, JSON.stringify(o)); } catch { /* 無痕模式等情況忽略 */ } }

// 把畫面文字轉成適合朗讀的句子
export function speakable(html) {
  return String(html)
    .replace(/<[^>]+>/g, '')
    .replace(/°C/g, ' 度')
    .replace(/～/g, '到')
    .replace(/(\d)\s*GB\/s/g, '$1 GB每秒')
    .replace(/(\d)\s*MB\/s/g, '$1 MB每秒')
    .replace(/(\d)\s*GHz/g, '$1 GHz')
    .replace(/(\d)\s*W\b/g, '$1 瓦')
    .replace(/(\d(?:\.\d+)?)\s*V\b/g, '$1 伏特')
    .replace(/x16/g, 'x十六').replace(/x4/g, 'x四').replace(/x1\b/g, 'x一')
    .replace(/[「」『』（）()]/g, ' ')
    .replace(/[→＋]/g, '，')
    .replace(/\s+/g, ' ')
    .trim();
}
function chunks(text) {
  const parts = text.split(/(?<=[。！？!?；;])/).map(s => s.trim()).filter(Boolean);
  const out = [];
  parts.forEach(p => {
    while (p.length > 60) { const i = p.lastIndexOf('，', 60); const k = i > 20 ? i + 1 : 60; out.push(p.slice(0, k)); p = p.slice(k); }
    if (p) out.push(p);
  });
  return out;
}

export const Voice = {
  supported: !!synth && typeof SpeechSynthesisUtterance !== 'undefined',
  on: false,
  rate: 1,
  voice: null,
  voiceURI: '',
  token: 0,
  pending: 0,
  onCaption: null,   // (text) => void，顯示字幕
  onState: null,     // (speaking:boolean) => void

  init() {
    const s = load(); this.rate = s.rate || 1; this.voiceURI = s.voiceURI || '';
    if (!this.supported) return;
    const pick = () => {
      const vs = this.list();
      this.voice = vs.find(v => v.voiceURI === this.voiceURI) || vs[0] || null;
      this.onVoices && this.onVoices();
    };
    pick();
    synth.addEventListener?.('voiceschanged', pick);
    // 頁面切到背景時停止朗讀
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.stop(); });
  },
  // 依「臺灣 > 其他中文」排序的中文聲音清單
  list() {
    if (!this.supported) return [];
    const score = v => {
      const l = (v.lang || '').toLowerCase().replace('_', '-'), n = v.name || '';
      let s = 0;
      if (l === 'zh-tw' || /taiwan|臺灣|台灣|國語/i.test(n)) s += 10;
      else if (l.startsWith('cmn') || l === 'zh-hant') s += 7;
      else if (l.startsWith('zh-cn') || l === 'zh') s += 4;
      else if (l.startsWith('zh')) s += 2;
      else return -1;
      if (/hanhan|yating|zhiwei|hsiaochen|hsiaoyu|meijia|natural|online/i.test(n)) s += 2;
      return s;
    };
    return synth.getVoices().map(v => [v, score(v)]).filter(([, s]) => s >= 0).sort((a, b) => b[1] - a[1]).map(([v]) => v);
  },
  setVoice(uri) { this.voiceURI = uri; this.voice = this.list().find(v => v.voiceURI === uri) || this.voice; save({ rate: this.rate, voiceURI: uri }); },
  setRate(r) { this.rate = r; save({ rate: r, voiceURI: this.voiceURI }); },
  toggle(force) {
    this.on = force ?? !this.on;
    if (!this.on) this.stop();
    return this.on;
  },
  busy() { return this.supported && this.on && (this.pending > 0 || synth.speaking); },
  stop() {
    this.token++; this.pending = 0;
    if (this.supported) synth.cancel();
    this.onState && this.onState(false);
    this.onCaption && this.onCaption('');
  },
  /**
   * 朗讀文字
   * @param {string} html 文字（可含簡單 HTML）
   * @param {{interrupt?:boolean, onend?:Function, force?:boolean}} opt
   * 語音關閉時不朗讀；若有 onend，會依文字長度估算時間後呼叫，讓導覽節奏一致
   */
  say(html, opt = {}) {
    const { interrupt = true, onend, force = false } = opt;
    const text = speakable(html);
    if (!text) { onend && onend(); return; }
    if (!this.supported || (!this.on && !force)) {
      if (onend) { const tk = ++this.token; setTimeout(() => { if (tk === this.token) onend(); }, Math.max(5000, text.length * 230)); }
      return;
    }
    if (interrupt) { this.token++; synth.cancel(); this.pending = 0; }
    const tk = this.token, list = chunks(text);
    this.pending += list.length;
    list.forEach((c, i) => {
      const u = new SpeechSynthesisUtterance(c);
      u.lang = this.voice?.lang || 'zh-TW';
      if (this.voice) u.voice = this.voice;
      u.rate = this.rate; u.pitch = 1.08;
      u.onstart = () => { if (tk !== this.token) return; this.onState && this.onState(true); this.onCaption && this.onCaption(c); };
      const done = () => {
        if (tk !== this.token) return;
        this.pending = Math.max(0, this.pending - 1);
        if (i === list.length - 1) { this.onState && this.onState(false); this.onCaption && this.onCaption(''); onend && onend(); }
      };
      u.onend = done;
      u.onerror = e => {
        if (tk !== this.token) return;
        // 被瀏覽器擋下（例如尚未有使用者操作）或沒有可用聲音：關閉語音並依文字長度估算時間，讓導覽繼續
        if (e.error && !/interrupted|canceled/.test(e.error)) {
          this.token++; this.pending = 0; this.on = false;
          this.onState && this.onState(false); this.onCaption && this.onCaption('');
          this.onBlocked && this.onBlocked(e.error);
          if (onend) setTimeout(onend, Math.max(5000, text.length * 230));
          return;
        }
        done();
      };
      synth.speak(u);
    });
    // Safari／部分 Chrome 版本在 cancel 後需要 resume 才會開始講
    if (synth.paused) synth.resume();
  },
};
