param(
  [string]$Source = (Join-Path (Split-Path $PSScriptRoot -Parent) "fanuc-roboguide.html"),
  [string]$OutDir = (Join-Path (Split-Path $PSScriptRoot -Parent) "dist"),
  [string]$OutName = "FANUC-ROBOGUIDE-LOCKED.html",
  [string]$Pin = "",
  [int]$Days = -1,
  [int]$MaxDays = -1,
  [string]$Watermark = "",
  [int]$Iterations = 20000
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$interactive = [string]::IsNullOrWhiteSpace($Pin)

if (-not (Test-Path -LiteralPath $Source)) {
  Write-Error "원본 파일을 찾을 수 없습니다: $Source"
  exit 1
}

Write-Host ""
Write-Host "======================================================" -ForegroundColor Yellow
Write-Host "   FANUC ROBOGUIDE 시뮬레이터 AES-256 암호화 빌더" -ForegroundColor Yellow
Write-Host "======================================================" -ForegroundColor Yellow
Write-Host "  원본 파일: $Source" -ForegroundColor Gray
Write-Host ""

# 1. Interactive prompts if not passed by CLI
while ([string]::IsNullOrWhiteSpace($Pin) -or $Pin.Length -ne 6) {
  $Pin = Read-Host "  [1] 6자리 비밀번호 입력 (숫자/영문 6자리, 예: 261201)"
  $Pin = $Pin.Trim()
  if ($Pin.Length -ne 6) {
    Write-Host "      -> 정확히 6자리로 입력해 주세요." -ForegroundColor Red
  }
}

if ($Days -lt 0) {
  $dIn = Read-Host "  [2] 첫 실행 후 사용 기간(일) [기본값: 14 (2주), 0=무제한]"
  if ([string]::IsNullOrWhiteSpace($dIn)) { $Days = 14 }
  else { $Days = [int]$dIn }
}

if ($MaxDays -lt 0) {
  $defMax = if ($Days -gt 0) { [Math]::Max($Days + 16, 30) } else { 0 }
  $mIn = Read-Host "  [3] 배포일 기준 최대 만료일(일) [기본값: $defMax, 0=제한없음]"
  if ([string]::IsNullOrWhiteSpace($mIn)) { $MaxDays = $defMax }
  else { $MaxDays = [int]$mIn }
}

if ($interactive -and [string]::IsNullOrWhiteSpace($Watermark)) {
  $wmIn = Read-Host "  [4] 화면 워터마크 / 수신자 표시 (선택, 생략은 Enter)"
  $Watermark = $wmIn.Trim()
}

# 2. C# helper for RFC2898 PBKDF2-HMAC-SHA256 + AES-256-CTR + HMAC-SHA256
Add-Type -TypeDefinition @"
using System;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;

public static class FanucCrypto {
  public static byte[] Pbkdf2Sha256(byte[] password, byte[] salt, int iterations, int dkLen) {
    using (var hmac = new HMACSHA256(password)) {
      int hLen = 32;
      int blocks = (dkLen + hLen - 1) / hLen;
      byte[] dk = new byte[blocks * hLen];
      byte[] saltBlock = new byte[salt.Length + 4];
      Buffer.BlockCopy(salt, 0, saltBlock, 0, salt.Length);
      for (int b = 1; b <= blocks; b++) {
        saltBlock[salt.Length]     = (byte)(b >> 24);
        saltBlock[salt.Length + 1] = (byte)(b >> 16);
        saltBlock[salt.Length + 2] = (byte)(b >> 8);
        saltBlock[salt.Length + 3] = (byte)(b);
        byte[] u = hmac.ComputeHash(saltBlock);
        byte[] t = new byte[hLen];
        Buffer.BlockCopy(u, 0, t, 0, hLen);
        for (int i = 1; i < iterations; i++) {
          u = hmac.ComputeHash(u);
          for (int j = 0; j < hLen; j++) t[j] ^= u[j];
        }
        Buffer.BlockCopy(t, 0, dk, (b - 1) * hLen, hLen);
      }
      byte[] res = new byte[dkLen];
      Buffer.BlockCopy(dk, 0, res, 0, dkLen);
      return res;
    }
  }

  public static byte[] Aes256Ctr(byte[] key, byte[] iv, byte[] input) {
    byte[] output = new byte[input.Length];
    byte[] ctr = new byte[16];
    Buffer.BlockCopy(iv, 0, ctr, 0, 16);
    byte[] ks = new byte[16];
    using (var aes = Aes.Create()) {
      aes.KeySize = 256;
      aes.BlockSize = 128;
      aes.Mode = CipherMode.ECB;
      aes.Padding = PaddingMode.None;
      aes.Key = key;
      using (var enc = aes.CreateEncryptor()) {
        int off = 0;
        while (off < input.Length) {
          enc.TransformBlock(ctr, 0, 16, ks, 0);
          int n = Math.Min(16, input.Length - off);
          for (int j = 0; j < n; j++) output[off + j] = (byte)(input[off + j] ^ ks[j]);
          off += n;
          for (int k = 15; k >= 0; k--) {
            ctr[k]++;
            if (ctr[k] != 0) break;
          }
        }
      }
    }
    return output;
  }

  public static byte[] HmacSha256(byte[] key, byte[] data) {
    using (var h = new HMACSHA256(key)) return h.ComputeHash(data);
  }

  public static byte[] Gzip(byte[] raw) {
    using (var ms = new MemoryStream()) {
      using (var gz = new GZipStream(ms, CompressionLevel.Optimal, true)) {
        gz.Write(raw, 0, raw.Length);
      }
      return ms.ToArray();
    }
  }

  public static byte[] RandomBytes(int len) {
    byte[] b = new byte[len];
    using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(b);
    return b;
  }
}
"@

# 3. Prepare payload HTML (never modifies original source!)
$origHtml = [System.IO.File]::ReadAllText($Source, [System.Text.Encoding]::UTF8)

$bootHook = @"
(function __rgBoot(){
  if (typeof THREE === 'undefined') { setTimeout(__rgBoot, 30); return; }
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', () => App.init());
  else App.init();
})();
"@

if ($origHtml.Contains("window.addEventListener('DOMContentLoaded', () => App.init());")) {
  $workHtml = $origHtml.Replace("window.addEventListener('DOMContentLoaded', () => App.init());", $bootHook)
} else {
  $workHtml = $origHtml
}

# Build license metadata
$rngId = [FanucCrypto]::RandomBytes(8)
$buildId = -join ($rngId | ForEach-Object { $_.ToString("x2") })
$nowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$maxExpMs = if ($MaxDays -gt 0) { $nowMs + ([int64]$MaxDays * 86400000L) } else { 0L }
$maxExpStr = if ($MaxDays -gt 0) { (Get-Date).AddDays($MaxDays).ToString("yyyy-MM-dd") } else { "제한 없음" }

# Runtime guard & license badge injected inside decrypted payload
$wmEsc = $Watermark.Replace('\','\\').Replace("'","\'").Replace('<','&lt;').Replace('>','&gt;')
$runtimeGuard = @"
<script>
(function(){
  const LIC = window.__FG_LIC__ || null;
  window.addEventListener('contextmenu', function(e){ e.preventDefault(); }, true);
  window.addEventListener('keydown', function(e){
    const k = (e.key || '').toUpperCase();
    if (e.key === 'F12' || (e.ctrlKey && e.shiftKey && (k==='I'||k==='J'||k==='C')) || (e.ctrlKey && !e.shiftKey && (k==='U'||k==='S'))) {
      e.preventDefault(); e.stopPropagation(); return false;
    }
  }, true);
  function showBadge(){
    if (!LIC) return;
    const tb = document.querySelector('.title-right');
    if (tb && !document.getElementById('fg-lic-pill')) {
      const sp = document.createElement('span');
      sp.id = 'fg-lic-pill';
      sp.style.cssText = 'margin-right:8px;padding:1px 7px;border-radius:3px;background:#3b2f04;border:1px solid #eab308;color:#fde047;font-size:11px;font-weight:700;';
      sp.textContent = LIC.label || '🔒 LICENSED';
      tb.prepend(sp);
    }
    if (LIC.wm && !document.getElementById('fg-wm-tag')) {
      const w = document.createElement('div');
      w.id = 'fg-wm-tag';
      w.style.cssText = 'position:fixed;right:14px;bottom:28px;z-index:9999;pointer-events:none;font:700 12px "Segoe UI",sans-serif;color:rgba(245,196,0,0.28);letter-spacing:0.5px;';
      w.textContent = LIC.wm;
      document.body.appendChild(w);
    }
  }
  setTimeout(showBadge, 250);
  if (LIC && LIC.expTs > 0) {
    setInterval(function(){
      if (Date.now() > LIC.expTs) {
        document.body.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100vh;background:#11161d;color:#f87171;font:700 18px sans-serif;text-align:center;"><div>⛔ 사용 기간이 만료되었습니다.<br><span style="font-size:13px;color:#94a3b8;font-weight:400;">제작자에게 새 배포 파일을 요청해 주세요.</span></div></div>';
      }
    }, 60000);
  }
})();
</script>
"@

$workHtml = $workHtml.Replace("</body>", "$runtimeGuard`n</body>")

# Pack JSON payload -> UTF8 -> GZip
$payloadObj = [ordered]@{
  bid     = $buildId
  days    = $Days
  created = $nowMs
  maxExp  = $maxExpMs
  wm      = $Watermark
  html    = $workHtml
}
$payloadJson = $payloadObj | ConvertTo-Json -Compress -Depth 4
$payloadBytes = [System.Text.Encoding]::UTF8.GetBytes($payloadJson)
$gzBytes = [FanucCrypto]::Gzip($payloadBytes)

# Derive 64B keys (32B AES-256 + 32B HMAC-SHA256)
$salt = [FanucCrypto]::RandomBytes(16)
$iv   = [FanucCrypto]::RandomBytes(16)
$passBytes = [System.Text.Encoding]::UTF8.GetBytes($Pin)
$dk = [FanucCrypto]::Pbkdf2Sha256($passBytes, $salt, $Iterations, 64)
$encKey = New-Object byte[] 32
$macKey = New-Object byte[] 32
[Array]::Copy($dk, 0, $encKey, 0, 32)
[Array]::Copy($dk, 32, $macKey, 0, 32)

# Encrypt-then-MAC
$cipher = [FanucCrypto]::Aes256Ctr($encKey, $iv, $gzBytes)
$macInput = New-Object byte[] (32 + $cipher.Length)
[Array]::Copy($salt, 0, $macInput, 0, 16)
[Array]::Copy($iv, 0, $macInput, 16, 16)
[Array]::Copy($cipher, 0, $macInput, 32, $cipher.Length)
$tag = [FanucCrypto]::HmacSha256($macKey, $macInput)

# Assemble packet: "FGL1"(4) + iters(4 BE) + salt(16) + iv(16) + tag(32) + cipher
$pkt = New-Object byte[] (72 + $cipher.Length)
$pkt[0]=0x46; $pkt[1]=0x47; $pkt[2]=0x4C; $pkt[3]=0x31
$pkt[4]=[byte](($Iterations -shr 24) -band 0xFF)
$pkt[5]=[byte](($Iterations -shr 16) -band 0xFF)
$pkt[6]=[byte](($Iterations -shr 8) -band 0xFF)
$pkt[7]=[byte]($Iterations -band 0xFF)
[Array]::Copy($salt, 0, $pkt, 8, 16)
[Array]::Copy($iv, 0, $pkt, 24, 16)
[Array]::Copy($tag, 0, $pkt, 40, 32)
[Array]::Copy($cipher, 0, $pkt, 72, $cipher.Length)

$b64 = [Convert]::ToBase64String($pkt)

# 4. Build standalone locked HTML wrapper (pure-JS PBKDF2-SHA256 + AES-256-CTR + HMAC-SHA256)
$lockedHtml = @'
<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>FANUC ROBOGUIDE HandlingPRO — 보안 잠금</title>
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='10' fill='%23f5c400'/%3E%3Crect x='4' y='4' width='56' height='56' rx='7' fill='none' stroke='%23111' stroke-width='4'/%3E%3Ctext x='32' y='44' text-anchor='middle' font-family='Arial Black,Arial,sans-serif' font-weight='900' font-size='34' fill='%23111'%3EF%3C/text%3E%3C/svg%3E">
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<style>
  *{box-sizing:border-box;user-select:none;-webkit-user-select:none;}
  html,body{margin:0;padding:0;width:100%;height:100%;background:#13171e;color:#e2e8f0;font-family:'Segoe UI','Malgun Gothic',sans-serif;display:flex;align-items:center;justify-content:center;overflow:hidden;}
  .card{width:380px;max-width:92vw;background:#1c222b;border:1px solid #3c4654;border-top:4px solid #f5c400;border-radius:10px;padding:28px 26px 24px;box-shadow:0 24px 60px rgba(0,0,0,0.65);text-align:center;}
  .logo{width:54px;height:54px;margin:0 auto 12px;border-radius:10px;background:#f5c400;color:#111;font:900 32px/54px 'Arial Black',Arial,sans-serif;border:3px solid #111;box-shadow:0 4px 14px rgba(245,196,0,0.3);}
  h1{margin:0;font-size:17px;color:#f8fafc;letter-spacing:0.3px;}
  .sub{margin:6px 0 20px;font-size:12px;color:#94a3b8;line-height:1.5;}
  .pin-wrap{position:relative;margin-bottom:12px;}
  .pin-inp{width:100%;height:48px;background:#0e1218;border:2px solid #3c4654;border-radius:7px;color:#f5c400;font:700 24px Consolas,monospace;letter-spacing:10px;text-align:center;outline:none;padding:0 36px 0 46px;transition:0.15s;}
  .pin-inp:focus{border-color:#f5c400;box-shadow:0 0 0 3px rgba(245,196,0,0.18);}
  .eye-btn{position:absolute;right:10px;top:50%;transform:translateY(-50%);background:none;border:none;color:#94a3b8;cursor:pointer;font-size:16px;padding:4px;}
  .eye-btn:hover{color:#f8fafc;}
  .unlock-btn{width:100%;height:44px;background:#f5c400;color:#111;border:none;border-radius:7px;font:800 14px 'Segoe UI','Malgun Gothic',sans-serif;cursor:pointer;transition:0.12s;}
  .unlock-btn:hover{background:#fde047;}
  .unlock-btn:disabled{background:#475569;color:#94a3b8;cursor:not-allowed;}
  .msg{min-height:36px;margin-top:12px;font-size:12px;line-height:1.45;color:#94a3b8;}
  .msg.err{color:#f87171;font-weight:600;}
  .msg.ok{color:#4ade80;font-weight:600;}
  .foot{margin-top:10px;padding-top:10px;border-top:1px solid #2b3442;font-size:10.5px;color:#64748b;}
</style>
</head>
<body>
<div class="card">
  <div class="logo">F</div>
  <h1>FANUC ROBOGUIDE HandlingPRO</h1>
  <div class="sub">AES-256 암호화 보호 적용 파일입니다.<br>실행하려면 <b>6자리 암호번호</b>를 입력하세요.</div>
  <div class="pin-wrap">
    <input id="pin" class="pin-inp" type="password" maxlength="6" autocomplete="off" spellcheck="false" placeholder="••••••" autofocus>
    <button type="button" class="eye-btn" id="eye" title="비밀번호 보기/숨기기">👁</button>
  </div>
  <button type="button" class="unlock-btn" id="go">🔓 잠금 해제 및 실행</button>
  <div class="msg" id="msg">암호번호를 입력한 뒤 Enter를 누르세요.</div>
  <div class="foot">Protected by AES-256-CTR + HMAC-SHA256</div>
</div>
<script>
(function(){
  'use strict';
  const PKT_B64 = "__PAYLOAD_B64__";

  window.addEventListener('contextmenu', e => e.preventDefault(), true);
  window.addEventListener('keydown', e => {
    const k = (e.key || '').toUpperCase();
    if (e.key === 'F12' || (e.ctrlKey && e.shiftKey && (k==='I'||k==='J'||k==='C')) || (e.ctrlKey && !e.shiftKey && (k==='U'||k==='S'))) {
      e.preventDefault(); e.stopPropagation();
    }
  }, true);

  // ---- Pure-JS SHA-256 (FIPS 180-4) ----
  const SHA_K = new Uint32Array([
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ]);
  const WBUF = new Uint32Array(64);
  function sha256(data) {
    const len = data.length;
    const bitHi = Math.floor(len / 0x20000000);
    const bitLo = (len << 3) >>> 0;
    const padLen = ((len + 9 + 63) & ~63);
    const buf = new Uint8Array(padLen);
    buf.set(data);
    buf[len] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, bitHi, false);
    dv.setUint32(padLen - 4, bitLo, false);
    let h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a,h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19;
    for (let o = 0; o < padLen; o += 64) {
      for (let i = 0; i < 16; i++) WBUF[i] = dv.getUint32(o + (i << 2), false);
      for (let i = 16; i < 64; i++) {
        const w15 = WBUF[i - 15], w2 = WBUF[i - 2];
        const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
        const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
        WBUF[i] = (WBUF[i - 16] + s0 + WBUF[i - 7] + s1) >>> 0;
      }
      let a=h0,b=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + SHA_K[i] + WBUF[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h=g; g=f; f=e; e=(d+t1)>>>0; d=c; c=b; b=a; a=(t1+t2)>>>0;
      }
      h0=(h0+a)>>>0; h1=(h1+b)>>>0; h2=(h2+c)>>>0; h3=(h3+d)>>>0;
      h4=(h4+e)>>>0; h5=(h5+f)>>>0; h6=(h6+g)>>>0; h7=(h7+h)>>>0;
    }
    const out = new Uint8Array(32), ov = new DataView(out.buffer);
    ov.setUint32(0,h0,false); ov.setUint32(4,h1,false); ov.setUint32(8,h2,false); ov.setUint32(12,h3,false);
    ov.setUint32(16,h4,false); ov.setUint32(20,h5,false); ov.setUint32(24,h6,false); ov.setUint32(28,h7,false);
    return out;
  }

  function hmacSha256(key, msg) {
    const k = key.length > 64 ? sha256(key) : key;
    const ipad = new Uint8Array(64 + msg.length);
    const opad = new Uint8Array(96);
    for (let i = 0; i < 64; i++) {
      const kb = i < k.length ? k[i] : 0;
      ipad[i] = kb ^ 0x36;
      opad[i] = kb ^ 0x5c;
    }
    ipad.set(msg, 64);
    opad.set(sha256(ipad), 64);
    return sha256(opad);
  }

  function pbkdf2Sha256(passBytes, salt, iters, dkLen) {
    const blocks = Math.ceil(dkLen / 32);
    const out = new Uint8Array(blocks * 32);
    const sb = new Uint8Array(salt.length + 4);
    sb.set(salt);
    const k = passBytes.length > 64 ? sha256(passBytes) : passBytes;
    const ipadBase = new Uint8Array(64), opadBase = new Uint8Array(64);
    for (let i = 0; i < 64; i++) {
      const kb = i < k.length ? k[i] : 0;
      ipadBase[i] = kb ^ 0x36; opadBase[i] = kb ^ 0x5c;
    }
    const in32 = new Uint8Array(96), out32 = new Uint8Array(96);
    in32.set(ipadBase); out32.set(opadBase);
    function fastHmac32(m32) {
      in32.set(m32, 64);
      out32.set(sha256(in32), 64);
      return sha256(out32);
    }
    for (let b = 1; b <= blocks; b++) {
      sb[salt.length] = (b >>> 24) & 0xff; sb[salt.length + 1] = (b >>> 16) & 0xff;
      sb[salt.length + 2] = (b >>> 8) & 0xff; sb[salt.length + 3] = b & 0xff;
      let u = hmacSha256(passBytes, sb);
      const t = u.slice();
      for (let i = 1; i < iters; i++) {
        u = fastHmac32(u);
        for (let j = 0; j < 32; j++) t[j] ^= u[j];
      }
      out.set(t, (b - 1) * 32);
    }
    return out.subarray(0, dkLen);
  }

  // ---- Pure-JS AES-256-CTR (FIPS 197 + NIST SP 800-38A) ----
  const SBOX = new Uint8Array(256);
  (function(){
    let p = 1, q = 1;
    const rl = (x, s) => ((x << s) | (x >>> (8 - s))) & 0xff;
    SBOX[0] = 0x63;
    do {
      p = (p ^ (p << 1) ^ (p & 0x80 ? 0x1b : 0)) & 0xff;
      q ^= q << 1; q ^= q << 2; q ^= q << 4;
      q ^= (q & 0x80 ? 0x09 : 0); q &= 0xff;
      SBOX[p] = (q ^ rl(q,1) ^ rl(q,2) ^ rl(q,3) ^ rl(q,4) ^ 0x63) & 0xff;
    } while (p !== 1);
  })();
  const RCON = [0x01,0x02,0x04,0x08,0x10,0x20,0x40];
  function aesExpand256(key) {
    const rk = new Uint8Array(240);
    rk.set(key);
    let r = 0, i = 32;
    const t = new Uint8Array(4);
    while (i < 240) {
      t[0]=rk[i-4]; t[1]=rk[i-3]; t[2]=rk[i-2]; t[3]=rk[i-1];
      if ((i & 31) === 0) {
        const tmp = t[0]; t[0]=SBOX[t[1]]^RCON[r++]; t[1]=SBOX[t[2]]; t[2]=SBOX[t[3]]; t[3]=SBOX[tmp];
      } else if ((i & 31) === 16) {
        t[0]=SBOX[t[0]]; t[1]=SBOX[t[1]]; t[2]=SBOX[t[2]]; t[3]=SBOX[t[3]];
      }
      for (let j = 0; j < 4; j++, i++) rk[i] = rk[i - 32] ^ t[j];
    }
    return rk;
  }
  function xtime(a) { return ((a << 1) ^ ((a & 0x80) ? 0x1b : 0)) & 0xff; }
  function aesBlock(rk, inp, out) {
    const s = new Uint8Array(16);
    for (let i = 0; i < 16; i++) s[i] = inp[i] ^ rk[i];
    for (let rnd = 1; rnd <= 14; rnd++) {
      for (let i = 0; i < 16; i++) s[i] = SBOX[s[i]];
      let t;
      t=s[1]; s[1]=s[5]; s[5]=s[9]; s[9]=s[13]; s[13]=t;
      t=s[2]; s[2]=s[10]; s[10]=t; t=s[6]; s[6]=s[14]; s[14]=t;
      t=s[15]; s[15]=s[11]; s[11]=s[7]; s[7]=s[3]; s[3]=t;
      if (rnd < 14) {
        for (let c = 0; c < 16; c += 4) {
          const a0=s[c],a1=s[c+1],a2=s[c+2],a3=s[c+3], x=a0^a1^a2^a3;
          s[c]   = a0 ^ x ^ xtime(a0 ^ a1);
          s[c+1] = a1 ^ x ^ xtime(a1 ^ a2);
          s[c+2] = a2 ^ x ^ xtime(a2 ^ a3);
          s[c+3] = a3 ^ x ^ xtime(a3 ^ a0);
        }
      }
      const ro = rnd << 4;
      for (let i = 0; i < 16; i++) s[i] ^= rk[ro + i];
    }
    out.set(s);
  }
  function aes256Ctr(key, iv, data) {
    const rk = aesExpand256(key);
    const ctr = iv.slice(), ks = new Uint8Array(16), out = new Uint8Array(data.length);
    for (let off = 0; off < data.length; off += 16) {
      aesBlock(rk, ctr, ks);
      const n = Math.min(16, data.length - off);
      for (let j = 0; j < n; j++) out[off + j] = data[off + j] ^ ks[j];
      for (let k = 15; k >= 0; k--) {
        ctr[k] = (ctr[k] + 1) & 0xff;
        if (ctr[k] !== 0) break;
      }
    }
    return out;
  }

  function b64ToBytes(b64) {
    const bin = atob(b64), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function hexOf(u8) { return Array.from(u8, b => b.toString(16).padStart(2,'0')).join(''); }
  function eqConst(a, b) {
    if (a.length !== b.length) return false;
    let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
    return d === 0;
  }
  async function gunzip(bytes) {
    if (typeof DecompressionStream !== 'function') throw new Error('최신 Chrome 또는 삼성 인터넷 / Safari에서 실행해 주세요.');
    try {
      if (typeof Blob === 'function' && Blob.prototype && typeof Blob.prototype.stream === 'function') {
        const res = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        return new Uint8Array(res);
      }
    } catch (_) {}
    const ds = new DecompressionStream('gzip');
    const readP = new Response(ds.readable).arrayBuffer();
    const w = ds.writable.getWriter();
    w.write(bytes).catch(() => {});
    w.close().catch(() => {});
    return new Uint8Array(await readP);
  }

  const pinEl = document.getElementById('pin');
  const goBtn = document.getElementById('go');
  const msgEl = document.getElementById('msg');
  const eyeBtn = document.getElementById('eye');
  let failCnt = 0, lockUntil = 0;

  eyeBtn.onclick = () => { pinEl.type = pinEl.type === 'password' ? 'text' : 'password'; pinEl.focus(); };
  function setMsg(t, cls) { msgEl.textContent = t; msgEl.className = 'msg' + (cls ? ' ' + cls : ''); }

  function checkAndSaveLicense(meta, macKey) {
    const now = Date.now();
    const enc = new TextEncoder();
    const DAY = 86400000;
    if (meta.created && now < meta.created - DAY) {
      return { ok: false, reason: '시스템 날짜가 파일 생성일보다 과거로 설정되어 실행이 차단되었습니다.' };
    }
    if (meta.maxExp > 0 && now > meta.maxExp) {
      const d = new Date(meta.maxExp).toISOString().slice(0, 10);
      return { ok: false, reason: `최대 사용 기한(${d})이 만료되었습니다. 제작자에게 새 배포 파일을 요청하세요.` };
    }
    const sk = '_fg_lic_' + meta.bid;
    let first = now, last = now;
    try {
      const raw = localStorage.getItem(sk);
      if (raw) {
        const obj = JSON.parse(raw);
        const expect = hexOf(hmacSha256(macKey, enc.encode(`${meta.bid}|${obj.f}|${obj.l}`)));
        if (obj.s !== expect) return { ok: false, reason: '라이선스 정보 변조가 감지되어 실행이 차단되었습니다.' };
        first = +obj.f; last = +obj.l;
        if (now < last - 3600000) return { ok: false, reason: 'PC 시계가 과거로 변경되어 실행이 차단되었습니다.' };
      }
      const nextLast = Math.max(now, last);
      const sig = hexOf(hmacSha256(macKey, enc.encode(`${meta.bid}|${first}|${nextLast}`)));
      localStorage.setItem(sk, JSON.stringify({ f: first, l: nextLast, s: sig }));
    } catch (e) { }

    let expTs = meta.maxExp > 0 ? meta.maxExp : 0;
    if (meta.days > 0) {
      const trialExp = first + meta.days * DAY;
      expTs = expTs > 0 ? Math.min(expTs, trialExp) : trialExp;
    }
    if (expTs > 0 && now > expTs) {
      const d = new Date(expTs).toISOString().slice(0, 10);
      return { ok: false, reason: `사용 기간(${meta.days}일 / 만료 ${d})이 종료되었습니다. 제작자에게 문의하세요.` };
    }
    let label = '🔒 LICENSED';
    if (expTs > 0) {
      const rem = Math.max(0, Math.ceil((expTs - now) / DAY));
      const dStr = new Date(expTs).toISOString().slice(0, 10);
      label = `🔒 D-${rem} (${dStr} 만료)`;
    }
    return { ok: true, expTs, label, wm: meta.wm || '' };
  }

  async function tryUnlock() {
    const now = Date.now();
    if (now < lockUntil) {
      setMsg(`오류 횟수 초과: ${Math.ceil((lockUntil - now) / 1000)}초 후 다시 시도하세요.`, 'err');
      return;
    }
    const pin = (pinEl.value || '').trim();
    if (pin.length !== 6) {
      setMsg('6자리 암호번호를 모두 입력해 주세요.', 'err');
      pinEl.focus();
      return;
    }
    goBtn.disabled = true;
    setMsg('AES-256 복호화 및 무결성 검증 중...', '');
    await new Promise(r => setTimeout(r, 25));
    try {
      const pkt = b64ToBytes(PKT_B64);
      if (pkt.length < 73 || pkt[0]!==0x46 || pkt[1]!==0x47 || pkt[2]!==0x4C || pkt[3]!==0x31) {
        throw new Error('암호화 파일 형식이 손상되었습니다.');
      }
      const dv = new DataView(pkt.buffer);
      const iters = dv.getUint32(4, false);
      const salt = pkt.subarray(8, 24);
      const iv = pkt.subarray(24, 40);
      const tag = pkt.subarray(40, 72);
      const cipher = pkt.subarray(72);

      const passBytes = new TextEncoder().encode(pin);
      const dk = pbkdf2Sha256(passBytes, salt, iters, 64);
      const encKey = dk.subarray(0, 32);
      const macKey = dk.subarray(32, 64);

      const macInput = new Uint8Array(32 + cipher.length);
      macInput.set(salt, 0); macInput.set(iv, 16); macInput.set(cipher, 32);
      const calcTag = hmacSha256(macKey, macInput);
      if (!eqConst(tag, calcTag)) {
        failCnt++;
        if (failCnt >= 5) { lockUntil = Date.now() + 15000; failCnt = 0; }
        pinEl.value = ''; pinEl.focus();
        setMsg('비밀번호가 올바르지 않거나 파일이 변조되었습니다.', 'err');
        goBtn.disabled = false;
        return;
      }

      const gz = aes256Ctr(encKey, iv, cipher);
      const rawBytes = await gunzip(gz);
      const meta = JSON.parse(new TextDecoder('utf-8').decode(rawBytes));
      const lic = checkAndSaveLicense(meta, macKey);
      if (!lic.ok) {
        setMsg('⛔ ' + lic.reason, 'err');
        goBtn.disabled = false;
        return;
      }
      setMsg('✔ 인증 성공! 시뮬레이터를 실행합니다...', 'ok');
      window.__FG_LIC__ = lic;
      const html = meta.html;
      setTimeout(() => {
        document.open();
        document.write(html);
        document.close();
      }, 60);
    } catch (e) {
      setMsg('실행 오류: ' + (e && e.message ? e.message : e), 'err');
      goBtn.disabled = false;
    }
  }

  goBtn.onclick = tryUnlock;
  pinEl.addEventListener('keydown', e => { if (e.key === 'Enter') tryUnlock(); });
  pinEl.focus();
})();
</script>
</body>
</html>
'@

$lockedHtml = $lockedHtml.Replace("__PAYLOAD_B64__", $b64)

if (-not (Test-Path -LiteralPath $OutDir)) { New-Item -ItemType Directory -Path $OutDir -Force | Out-Null }
$outPath = Join-Path $OutDir $OutName
[System.IO.File]::WriteAllText($outPath, $lockedHtml, [System.Text.Encoding]::UTF8)

$srcKB = [Math]::Round((Get-Item -LiteralPath $Source).Length / 1024, 1)
$outKB = [Math]::Round((Get-Item -LiteralPath $outPath).Length / 1024, 1)

Write-Host ""
Write-Host "======================================================" -ForegroundColor Green
Write-Host "  ✔ 암호화 배포 파일 생성 완료!" -ForegroundColor Green
Write-Host "======================================================" -ForegroundColor Green
Write-Host "  출력 파일 : $outPath" -ForegroundColor Cyan
Write-Host "  파일 크기 : $srcKB KB  -->  $outKB KB (GZip 압축 + AES-256)" -ForegroundColor White
Write-Host "  비밀번호  : $Pin (6자리)" -ForegroundColor Yellow
Write-Host "  사용 기간 : $(if ($Days -gt 0) { "첫 실행 후 ${Days}일" } else { "무제한" })" -ForegroundColor White
Write-Host "  최대 만료 : $maxExpStr" -ForegroundColor White
if (-not [string]::IsNullOrWhiteSpace($Watermark)) {
  Write-Host "  워터마크  : $Watermark" -ForegroundColor White
}
Write-Host "  빌드 ID   : $buildId" -ForegroundColor Gray
Write-Host "======================================================" -ForegroundColor Green
Write-Host ""
