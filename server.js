const http = require('http'), os = require('os');
const zlib = require('zlib');
const { WebSocketServer } = require('ws');
let rb = null;
try { rb = require('@jitsi/robotjs'); } catch (e) { /* optional */ }

const PORT = process.env.PORT || 3000;
const KEYS = new Set([...'abcdefghijklmnopqrstuvwxyz0123456789'.split(''),
  'space','shift','control','alt','escape','tab','enter','backspace','arrowup','arrowdown','arrowleft','arrowright']);
const KEYMAP = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right' };
const BTN = new Set(['left','right','middle']);
const SCROLL_DIR = 1; // flip to -1 if two-finger scroll feels reversed
if (rb) { try { rb.setMouseDelay(0); rb.setKeyboardDelay(0); } catch (e) { /* ignore */ } }

function lanUrls() {
  const bad = /virtual|vmware|vbox|hyper-v|vethernet|wsl|docker|loopback|bluetooth|tailscale|zerotier|vpn/i;
  const good = [], rest = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const i of list || []) {
      if ((i.family !== 'IPv4' && i.family !== 4) || i.internal) continue;
      const item = {
        url: 'http://' + i.address + ':' + PORT,
        wifi: /wi-?fi|wireless|wlan/i.test(name),
        privateLan: /^192\.168\./.test(i.address),
      };
      (bad.test(name) || /^192\.168\.56\./.test(i.address) ? rest : good).push(item);
    }
  }
  const candidates = good.length ? good : rest;
  candidates.sort((a, b) => Number(b.wifi) - Number(a.wifi) || Number(b.privateLan) - Number(a.privateLan));
  return candidates.map(item => item.url);
}

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#0b0d12"><title>Phone Gamepad</title>
<style>
:root{--bg:#0b0d12;--card:#141821;--line:#232837;--tx:#e9ebf3;--mu:#8a90a3;--ac:#6c8cff;--ok:#3ddc97;--warn:#ffb86b}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}
html,body{margin:0;height:100%;background:var(--bg);color:var(--tx);font:15px/1.45 system-ui,-apple-system,Segoe UI,sans-serif}
body.phone{touch-action:none;overflow:hidden;overscroll-behavior:none}
.wrap{max-width:660px;margin:0 auto;padding:28px 20px 60px}
header{display:flex;align-items:center;gap:14px;margin-bottom:18px}
.logo{width:46px;height:46px;border-radius:14px;background:linear-gradient(135deg,#6c8cff,#a46cff);display:grid;place-items:center;font-size:24px}
h1{font-size:22px;margin:0}.muted{color:var(--mu);font-size:13px}
.badge{margin-left:auto;font-size:12px;padding:5px 10px;border-radius:99px;border:1px solid var(--line);white-space:nowrap}
.badge.on{color:var(--ok);border-color:#1f5c45;background:#10241c}.badge.off{color:var(--warn);border-color:#6b4a22;background:#261b0d}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin:14px 0}
.card.ok{border-color:#1f5c45;background:linear-gradient(180deg,#112219,#141821)}
.row{display:flex;align-items:center;justify-content:space-between;gap:12px}
.url{font:600 17px ui-monospace,Consolas,monospace;color:var(--ac);word-break:break-all;user-select:text;-webkit-user-select:text}
button{font:inherit;cursor:pointer;border:0;border-radius:10px;padding:9px 16px;background:var(--ac);color:#fff;font-weight:600}
button.ghost{background:#222838;color:var(--tx)}button.danger{background:#3a1d24;color:#ff8d9b}
.dot{width:10px;height:10px;border-radius:50%;background:var(--mu);display:inline-block;margin-right:8px}
.dot.ok{background:var(--ok);box-shadow:0 0 8px var(--ok)}.pulse{animation:p 1.4s infinite}@keyframes p{50%{opacity:.3}}
.kbd{display:flex;flex-direction:column;gap:6px;margin-top:12px}.kr{display:flex;gap:6px}
.cap{min-width:46px;height:46px;padding:0 10px;border-radius:9px;background:#1b2030;border:1px solid #2b3246;display:grid;place-items:center;font-size:12px;font-weight:700;text-transform:uppercase;color:var(--mu);transition:background .06s,transform .06s}
.cap.on{background:var(--ac);color:#fff;border-color:#9bb2ff;transform:translateY(2px)}.cap.sp{min-width:200px}
.chk{display:flex;gap:8px;align-items:center;color:var(--mu);font-size:14px;margin-top:6px}
.empty{text-align:center;padding:26px 10px}.empty .big{font-size:34px}
/* phone */
#wait{position:fixed;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:30px;gap:10px}
#wait .big{font-size:56px}
#pad{position:fixed;inset:0;display:none;background:radial-gradient(circle at 50% 0,#171d30,#0b0d12 70%)}
.top{position:absolute;top:max(10px,env(safe-area-inset-top));left:0;right:0;display:flex;gap:8px;justify-content:center;align-items:center;padding:0 14px;z-index:5}
.st{position:absolute;left:max(14px,env(safe-area-inset-left));display:flex;align-items:center;font-size:12px;color:var(--mu)}
.pill{height:36px;min-width:50px;padding:0 12px;border-radius:18px;background:#1b2030;border:1px solid #2b3246;display:grid;place-items:center;font-size:12px;font-weight:700;text-transform:uppercase}
.pill.gear{position:absolute;right:max(14px,env(safe-area-inset-right));font-size:17px}
.pill.on,.btn.on{background:var(--ac);border-color:#9bb2ff;color:#fff}
#zone{position:absolute;left:0;top:16vmin;bottom:0;width:52vw;touch-action:none}
.base{position:absolute;border-radius:50%;border:2px solid #3a4260;background:rgba(108,140,255,.08);opacity:.4;transition:opacity .15s;pointer-events:none;transform:translate(-50%,-50%)}
.base.act{opacity:1}
.knob{position:absolute;left:50%;top:50%;width:42%;height:42%;margin:-21% 0 0 -21%;border-radius:50%;background:#5b78e6;box-shadow:0 4px 14px #0008}
#dpad{position:absolute;left:max(4vw,env(safe-area-inset-left));bottom:7vh;display:none;grid-template-columns:repeat(3,21vmin);grid-template-rows:repeat(3,21vmin);gap:6px}
.dp{border-radius:18px;background:#1b2030;border:2px solid #2f3750;display:grid;place-items:center;font-weight:800;font-size:clamp(16px,5.5vmin,28px);touch-action:none}
.dp.on{background:var(--ac);border-color:#9bb2ff}
.acts{position:absolute;right:max(4vw,env(safe-area-inset-right));bottom:7vh;display:grid;grid-template-columns:repeat(3,19vmin);grid-template-rows:repeat(2,19vmin);gap:10px}
.btn{border-radius:50%;background:#1b2030;border:2px solid #2f3750;display:grid;place-items:center;font-weight:800;font-size:clamp(12px,4.2vmin,22px);text-transform:uppercase;touch-action:none}
.btn.big{border-color:#5b78e6;background:#1d2545}.btn.big.on{background:var(--ac)}
#menu{position:fixed;inset:0;background:#000b;display:none;align-items:center;justify-content:center;z-index:20}
.sheet{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;width:min(420px,88vw);display:flex;flex-direction:column;gap:10px}
#rot{position:absolute;inset:0;background:var(--bg);display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:10;text-align:center;padding:30px}
@media (orientation:portrait){#pad.show #rot{display:flex}}
.pill.mode{position:absolute;right:calc(max(14px,env(safe-area-inset-right)) + 54px);font-size:17px}
#tp{position:absolute;left:max(14px,env(safe-area-inset-left));right:max(14px,env(safe-area-inset-right));top:16vmin;bottom:25vmin;border-radius:18px;border:1px solid #2b3246;background:repeating-linear-gradient(0deg,transparent 0 31px,#ffffff08 31px 32px),#10141d;touch-action:none;display:none;align-items:center;justify-content:center;text-align:center;color:#4b5268;font-size:13px;padding:20px;line-height:1.8}
.tpb{position:absolute;bottom:max(10px,env(safe-area-inset-bottom));height:18vmin;width:44vw;border-radius:16px;background:#1b2030;border:2px solid #2f3750;display:none;place-items:center;font-weight:800;font-size:clamp(13px,4vmin,20px);touch-action:none}
.tpb.l{left:max(14px,env(safe-area-inset-left))}.tpb.r{right:max(14px,env(safe-area-inset-right))}
.tpb.on{background:var(--ac);border-color:#9bb2ff}
#aim{position:absolute;right:0;top:16vmin;bottom:0;width:48vw;display:none;touch-action:none}
.mbtns{position:absolute;right:max(4vw,env(safe-area-inset-right));bottom:calc(7vh + 40vmin + 8px);display:none;gap:10px}
.mbtns .btn{width:17vmin;height:17vmin}
.sheet{display:grid;grid-template-columns:1fr 1fr;width:min(540px,92vw);max-height:88vh;overflow:auto}
.sheet b{grid-column:1/-1}
#ps{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(100vw,210vh);aspect-ratio:2.1/1;--W:min(100vw,210vh);display:none}
#ps .body{position:absolute;inset:0}
#ps .body::before{content:"";position:absolute;left:1%;right:1%;top:12%;bottom:0;border-radius:14% 14% 30% 30%/30% 30% 40% 40%;background:linear-gradient(155deg,#f5f6fa 0%,#d9dde6 52%,#b8bfcc 100%);border:1px solid #8e97a7;box-shadow:inset 0 2px 16px #fff9,0 16px 36px #0008}
#ps .body>*{position:absolute;z-index:1;touch-action:none}
.trg,.shd,.mini,.psb{display:grid;place-items:center;font-weight:800;color:#dce4f7;background:linear-gradient(#252b39,#11151f);border:1.5px solid #49536a;box-shadow:inset 0 1px 3px #ffffff18,0 3px 6px #0005}
.trg{top:14%;height:14%;width:17%;border-radius:14px 14px 6px 6px;font-size:calc(var(--W)*.022)}
.shd{top:30%;height:11%;width:19%;border-radius:12px;font-size:calc(var(--W)*.02)}
.trg.l{left:5%}.trg.r{right:5%}.shd.l{left:3%}.shd.r{right:3%}
.trg small,.shd small{font-size:calc(var(--W)*.009);color:#aab5ca;letter-spacing:.04em}
#pst{left:31%;top:14%;width:38%;height:34%;border-radius:16px;background:linear-gradient(145deg,#222835,#11151e);border:2px solid #59647a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;color:#e4e9f4;font-size:calc(var(--W)*.014);letter-spacing:.2em;box-shadow:inset 0 0 18px #0008,0 5px 12px #0005}
#pst small{font-size:calc(var(--W)*.011);letter-spacing:.12em;color:#9eadd0}
.mini{top:24%;width:7%;height:11%;border-radius:10px;font-size:calc(var(--W)*.0135);color:#bfc8db;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px}
.mini small{font-size:calc(var(--W)*.0075);color:#aab5ca;letter-spacing:.03em}
.mini.l{left:23%}.mini.r{right:23%}
.dpad3,.fb{top:44.5%;width:21.3%;aspect-ratio:1;display:grid;grid-template:repeat(3,1fr)/repeat(3,1fr);gap:2%}
.dpad3{left:3.35%}.fb{right:3.35%}
.pdp{background:linear-gradient(#242a38,#131720);border:1.5px solid #424c61;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#d5dbea;font-size:calc(var(--W)*.022);line-height:1;box-shadow:0 3px 7px #0005}
.pdp small{font-size:calc(var(--W)*.009);color:#9eadd0}
.pfb{border-radius:50%;background:linear-gradient(#222836,#11151e);border:1.5px solid #49536a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;font-size:calc(var(--W)*.034);font-weight:700;line-height:1;box-shadow:0 3px 8px #0006}
.pfb small{font-size:calc(var(--W)*.009);color:#e1e6f0}
.pfb.triangle{color:#4fc9a4}.pfb.circle{color:#f0566a}.pfb.cross{color:#6b9cff}.pfb.square{color:#e48fc8}
.stk{width:14.2%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle,#30384a 0 46%,#171c27 48% 100%);border:3px solid #48536c;box-shadow:0 4px 10px #0007}
.stk i{position:absolute;left:24%;top:24%;width:52%;height:52%;border-radius:50%;pointer-events:none;background:radial-gradient(circle at 50% 40%,#4a5167,#2a2f3e);border:2px solid #5a6280;box-shadow:0 3px 10px #0008}
.stk::after{position:absolute;top:calc(100% + 5px);left:50%;transform:translateX(-50%);font-size:calc(var(--W)*.009);font-weight:800;letter-spacing:.12em;color:#717d99;white-space:nowrap}
.stk.ls::after{content:"MOVE"}.stk.rs::after{content:"ARROWS"}
.stk.ls{left:29%;top:59%}.stk.rs{left:56.8%;top:59%}
.psb{left:47.25%;top:56.5%;width:5.5%;aspect-ratio:1;border-radius:50%;font-size:calc(var(--W)*.014);background:#1b1f2b;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px}
.psb small{font-size:calc(var(--W)*.0075);color:#aab5ca}
.pdp.on,.pfb.on,.trg.on,.shd.on,.mini.on,.psb.on{background:var(--ac);color:#fff;border-color:#9bb2ff}
#pad[data-mode=ps4] .top .pill[data-k]{display:none}
/* Modern desktop and phone presentation */
:root{
  --bg:#090b10;--card:#121620;--line:#252b3a;--tx:#f4f6fb;--mu:#969daf;
  --ac:#7c91ff;--ac-strong:#657af1;--ok:#42dca1;--warn:#ffc477
}
html,body{background:
  radial-gradient(circle at 12% -10%,rgba(124,145,255,.12),transparent 28rem),
  var(--bg)}
.wrap{max-width:720px;padding:32px 20px 72px}
header{gap:12px;margin-bottom:22px}
.logo{width:50px;height:50px;border-radius:16px;background:linear-gradient(145deg,#8ca1ff,#745fe8);box-shadow:0 10px 30px #657af12c;font-size:25px}
h1{font-size:23px;letter-spacing:-.02em}
.muted{color:var(--mu)}
.badge{height:30px;padding:0 11px;display:inline-flex;align-items:center;border-radius:999px;font-weight:700;letter-spacing:.01em}
.badge.on{background:#10261e;border-color:#235e49}
.badge.off{background:#241a10;border-color:#65451f}
.card{border-radius:18px;padding:18px;margin:12px 0;box-shadow:0 12px 40px rgba(0,0,0,.12)}
#how{background:linear-gradient(145deg,#171c29,#121620)}
.row{gap:16px}
.url{padding:7px 10px;border-radius:8px;background:#0d1017;color:#aebaff;font-size:14px}
button{min-height:42px;border-radius:11px;background:var(--ac);box-shadow:0 8px 22px rgba(101,122,241,.16);transition:transform .12s,filter .12s,background .12s}
button:active{transform:translateY(1px) scale(.98)}
button.ghost{background:#202635;border:1px solid #30384b;box-shadow:none}
button.danger{background:#391e25;border:1px solid #5b3038;box-shadow:none}
.dot{box-shadow:none}
.dot.ok{box-shadow:0 0 10px rgba(66,220,161,.55)}
.kbd{margin-top:14px}
.kr{flex-wrap:wrap}
.cap{height:44px;min-width:44px;border-radius:11px;border-color:#30374a;background:#1a1f2d}
.cap.sp{flex:1}
.chk{min-height:44px;padding:12px 2px}
.empty{padding:34px 16px;border-style:dashed}
.empty .big{filter:grayscale(.15)}
#wait{background:radial-gradient(circle at 50% 25%,#1c2340,#0b0d12 58%)}
#wait h1{margin:4px 0 2px;font-size:28px}
#wait .muted{max-width:420px;font-size:15px}
#wait .big{width:84px;height:84px;border-radius:26px;background:linear-gradient(145deg,#8ca1ff,#745fe8);display:grid;place-items:center;box-shadow:0 20px 60px rgba(124,145,255,.25)}
#pad{background:
  radial-gradient(circle at 12% 100%,rgba(101,122,241,.12),transparent 34vw),
  radial-gradient(circle at 88% 0,rgba(116,95,232,.10),transparent 32vw),
  #090b10}
.top{top:max(12px,env(safe-area-inset-top));gap:7px}
.pill{height:38px;border-radius:13px;border-color:#343c51;background:#181d29;box-shadow:0 8px 24px rgba(0,0,0,.18)}
.pill.gear{border-radius:50%;min-width:38px;width:38px;padding:0}
.pill.mode{border-radius:13px}
.base{border-width:1.5px;border-color:#6879ba;background:rgba(124,145,255,.07);box-shadow:inset 0 0 30px rgba(124,145,255,.06)}
.base.act{box-shadow:0 0 28px rgba(124,145,255,.16),inset 0 0 30px rgba(124,145,255,.10)}
.knob{background:linear-gradient(145deg,#8ca1ff,#5f75dc);box-shadow:0 8px 20px rgba(0,0,0,.42)}
.dp,.btn{border-radius:18px;border-color:#343c51;background:linear-gradient(145deg,#202636,#171b27);box-shadow:0 8px 18px rgba(0,0,0,.24)}
.btn.big{background:linear-gradient(145deg,#879aff,#586dc9);border-color:#9dacff}
.dp.on,.btn.on,.pill.on,.pfb.on,.pdp.on,.trg.on,.shd.on,.mini.on,.psb.on{background:var(--ac);border-color:#b2bfff;color:#fff;box-shadow:0 8px 22px rgba(101,122,241,.28)}
#tp{border-radius:22px;border-color:#343c51;background:
  repeating-linear-gradient(0deg,transparent 0 31px,#ffffff08 31px 32px),
  linear-gradient(145deg,#151a27,#10141d)}
.tpb{border-radius:16px;border-color:#343c51;background:linear-gradient(145deg,#202636,#171b27)}
.sheet{border-radius:22px;border-color:#30374a;background:#151923;box-shadow:0 24px 80px rgba(0,0,0,.5)}
.sheet button{text-align:left}
#rot{background:rgba(9,11,16,.96)}
@media (max-width:700px){
  .wrap{padding:18px 14px 48px}
  header{align-items:flex-start}
  .logo{width:44px;height:44px;border-radius:14px}
  h1{font-size:20px}
  .badge{position:absolute;top:18px;right:14px}
  #how .row{align-items:flex-end}
  .url{min-width:0}
}
@media (orientation:landscape) and (pointer:coarse){
  .top{top:max(7px,env(safe-area-inset-top))}
  .pill{height:34px;min-width:46px}
  .pill.gear{width:34px;height:34px;min-width:34px}
  .acts{bottom:max(5vh,env(safe-area-inset-bottom))}
  #dpad{bottom:max(5vh,env(safe-area-inset-bottom))}
  .mbtns{bottom:calc(5vh + 40vmin + 8px)}
}
@media (prefers-reduced-motion:reduce){
  *{animation:none!important;transition:none!important}
}
/* Controller-specific polish */
#pad{isolation:isolate}
/* PS4 controller mode: keep the whole pad visible and give controls breathing room */
#pad[data-mode=ps4]{overflow:hidden}
#pad[data-mode=ps4] .top{z-index:12}
#pad[data-mode=ps4] .top .st{height:34px}
#pad[data-mode=ps4] #ps{
  width:min(86vw,168vh);
  max-width:calc(100vw - 24px);
  max-height:calc(100vh - 58px);
  top:52%;
  filter:drop-shadow(0 16px 34px rgba(0,0,0,.34));
  overflow:visible
}
#pad[data-mode=ps4] #ps .body::before{
  left:3%;
  right:3%;
  top:14%;
  bottom:1%;
  border-radius:18% 18% 34% 34%/20% 20% 44% 44%;
  background:linear-gradient(145deg,#353a48,#1b1e27);
  border-color:#444b5e
}
#pad[data-mode=ps4] #pst{
  left:34%;
  top:16%;
  width:32%;
  height:29%;
  border-radius:10px
}
#pad[data-mode=ps4] .mini{
  top:27%;
  width:7%;
  height:8%
}
#pad[data-mode=ps4] .mini.l{left:24%}
#pad[data-mode=ps4] .mini.r{right:24%}
#pad[data-mode=ps4] .trg{
  top:12%;
  height:13%;
  width:15%
}
#pad[data-mode=ps4] .trg.l{left:8%}
#pad[data-mode=ps4] .trg.r{right:8%}
#pad[data-mode=ps4] .shd{
  top:29%;
  height:9%;
  width:17%
}
#pad[data-mode=ps4] .shd.l{left:6%}
#pad[data-mode=ps4] .shd.r{right:6%}
#pad[data-mode=ps4] .dpad3,
#pad[data-mode=ps4] .fb{
  top:47%;
  width:17%;
  max-width:17%;
  gap:4%
}
#pad[data-mode=ps4] .dpad3{left:8%}
#pad[data-mode=ps4] .fb{right:8%}
#pad[data-mode=ps4] .pdp,
#pad[data-mode=ps4] .pfb{
  border:0;
  border-radius:50%;
  background:#272c3a;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 5px 12px rgba(0,0,0,.28)
}
#pad[data-mode=ps4] .pdp{
  border-radius:9px;
  font-size:calc(var(--W)*.018)
}
#pad[data-mode=ps4] .pfb{
  font-size:calc(var(--W)*.028)
}
#pad[data-mode=ps4] .stk{
  width:11%;
  bottom:4%;
  top:auto
}
#pad[data-mode=ps4] .stk.ls{left:32%}
#pad[data-mode=ps4] .stk.rs{right:32%;left:auto}
#pad[data-mode=ps4] .psb{
  left:47.5%;
  top:69%;
  width:5%;
  border-radius:50%;
  font-size:calc(var(--W)*.012)
}
#pad::before{
  content:"";position:absolute;inset:0;pointer-events:none;opacity:.22;
  background:
    radial-gradient(circle at 50% 58%,rgba(124,145,255,.12),transparent 38vmin),
    linear-gradient(rgba(255,255,255,.018) 1px,transparent 1px),
    linear-gradient(90deg,rgba(255,255,255,.018) 1px,transparent 1px);
  background-size:auto,10vmin 10vmin,10vmin 10vmin
}
.top{filter:drop-shadow(0 8px 20px rgba(0,0,0,.28))}
.top .st{
  height:38px;padding:0 12px;border:1px solid #2d3447;border-radius:13px;
  background:rgba(20,24,35,.86);backdrop-filter:blur(10px);color:#afb5c5
}
.top .st .dot{flex:none}
.pill,.dp,.btn,.trg,.shd,.mini,.psb,.pdp,.pfb,.tpb{
  position:relative;-webkit-user-select:none;user-select:none
}
.pill{cursor:pointer}
.pill.gear{position:absolute;right:max(14px,env(safe-area-inset-right));font-size:18px}
.pill.mode{min-width:78px}
.dp,.btn,.trg,.shd,.mini,.psb,.pdp,.pfb,.tpb{
  box-shadow:inset 0 1px 0 rgba(255,255,255,.05),0 8px 18px rgba(0,0,0,.22)
}
.dp:active,.btn:active,.trg:active,.shd:active,.mini:active,.psb:active,.pdp:active,.pfb:active,.tpb:active{
  transform:scale(.94)
}
.dp,.btn,.tpb{transition:transform .08s,background .08s,border-color .08s,box-shadow .08s}
.btn{border-width:1.5px}
.btn::after,.dp::after{
  content:"";position:absolute;inset:7%;border-radius:inherit;border:1px solid rgba(255,255,255,.035);pointer-events:none
}
.btn.big{box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 10px 24px rgba(101,122,241,.18)}
.base{box-shadow:inset 0 0 28px rgba(124,145,255,.07),0 12px 30px rgba(0,0,0,.18)}
.base.act{border-color:#99aaff;box-shadow:0 0 26px rgba(124,145,255,.18),inset 0 0 28px rgba(124,145,255,.12)}
.knob{box-shadow:inset 0 1px 2px rgba(255,255,255,.28),0 8px 18px rgba(0,0,0,.38)}
#ps{filter:drop-shadow(0 24px 50px rgba(0,0,0,.38))}
#ps .body::before{
  background:linear-gradient(155deg,#f5f6fa 0%,#d9dde6 52%,#b8bfcc 100%);
  border-color:#8e97a7;
  box-shadow:inset 0 2px 16px #fff9,0 16px 36px #0008
}
.trg,.shd{box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 7px 16px rgba(0,0,0,.28)}
.trg:active,.shd:active{transform:translateY(3px) scale(.97)}
.trg{border-radius:16px 16px 7px 7px}
.shd{border-radius:12px}
#pst{
  color:#69718a;border-color:#454d62;
  background:linear-gradient(145deg,#303746,#252a38);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 8px 18px rgba(0,0,0,.24)
}
.dpad3,.fb{gap:5%}
.pdp,.pfb{
  transition:transform .07s,background .07s,border-color .07s,box-shadow .07s
}
.pdp{border-radius:10px}
.pfb{border-width:1.5px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05),0 6px 14px rgba(0,0,0,.24)}
.stk{
  background:radial-gradient(circle at 50% 50%,#343b4f 0 48%,#1d222f 49%);
  border-color:#535d78;box-shadow:inset 0 2px 8px rgba(0,0,0,.35),0 8px 16px rgba(0,0,0,.22)
}
.stk i{box-shadow:inset 0 2px 3px rgba(255,255,255,.11),0 4px 12px rgba(0,0,0,.45)}
.psb{box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 5px 12px rgba(0,0,0,.28)}
#menu{backdrop-filter:blur(10px);background:rgba(5,7,11,.78)}
.sheet{
  gap:8px;padding:14px;border-color:#3b4257;
  box-shadow:0 30px 100px rgba(0,0,0,.58)
}
.sheet b{padding:4px 6px 8px;font-size:16px}
.sheet button{min-height:48px;justify-content:flex-start}
.sheet #close{grid-column:1/-1}
#rot{background:radial-gradient(circle at 50% 35%,#1c2340,#090b10 65%)}
#aim,#tp{z-index:2}
@media (orientation:landscape){
  #ps{width:min(88vw,168vh);max-width:calc(100vw - 24px);max-height:calc(100vh - 58px)}
  .top .st{left:max(10px,env(safe-area-inset-left))}
  .top{padding-inline:10px}
  .pill.mode{right:calc(max(10px,env(safe-area-inset-right)) + 46px)}
  .acts{gap:clamp(5px,1.2vmin,10px)}
  .sheet{max-height:82vh}
  #pad[data-mode=ps4] #ps{top:54%;bottom:auto}
  #pad[data-mode=ps4] .top{top:max(6px,env(safe-area-inset-top))}
}
@media (orientation:portrait){
  #ps{width:96vw}
  #ps .body::before{border-radius:10% 10% 24% 24%}
  .top .pill:not(.mode):not(.gear){display:none}
  .pill.mode{min-width:68px}
}
@media (pointer:coarse){
  #pad::before{opacity:.08;background:radial-gradient(circle at 50% 58%,rgba(124,145,255,.1),transparent 38vmin)}
  .top{filter:none}
  .top .st{backdrop-filter:none}
  #ps{filter:none}
  #ps .body::before{box-shadow:none}
  .dp,.btn,.trg,.shd,.mini,.psb,.pdp,.pfb,.tpb{box-shadow:0 2px 6px rgba(0,0,0,.2)}
  .base{box-shadow:none}
  .knob{box-shadow:0 3px 8px rgba(0,0,0,.3)}
  .stk{background:#242a39;box-shadow:none}
  .stk i{box-shadow:0 2px 6px rgba(0,0,0,.3)}
  #menu{backdrop-filter:none}
}
</style></head><body>
<div id="lobby"></div>
<div id="wait"></div>
<div id="pad"></div>
<script>
var q=new URLSearchParams(location.search).get('role');
var isPhone=q==='phone'||(q!=='laptop'&&matchMedia('(pointer:coarse)').matches&&innerWidth<1000);
document.body.classList.toggle('phone',isPhone);
var ua=navigator.userAgent;
var myName=isPhone?(/iPhone/.test(ua)?'iPhone':/Android/.test(ua)?'Android phone':'Phone'):'Laptop';
var $=function(s){return document.querySelector(s)};
var store={get:function(k,d){try{var v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch(e){return d}},set:function(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
var ws,me,devices=[],inject=false,urls=[],paired=false,down=new Set(),skip=new Set();
var send=function(o){if(ws&&ws.readyState===1)ws.send(JSON.stringify(o))};

function connect(){
  ws=new WebSocket('ws://'+location.host);
  ws.onopen=function(){send({t:'hello',kind:isPhone?'phone':'laptop',name:myName})};
  ws.onclose=function(){releaseAll();paired=false;down.clear();isPhone?showWait('Reconnecting…'):renderLaptop();setTimeout(connect,1000)};
  ws.onmessage=function(e){var m=JSON.parse(e.data);
    if(m.t==='you')me=m.id;
    else if(m.t==='list'){devices=m.devices;inject=m.inject;urls=m.urls;isPhone?(paired||showWait()):renderLaptop()}
    else if(m.t==='paired'){paired=true;showPad()}
    else if(m.t==='unpaired'){paired=false;releaseAll();showWait()}
    else if(m.t==='key'){m.d?down.add(m.k):down.delete(m.k);lightKeys()}
    else if(m.t==='lat'){var l=$('#lat');if(l)l.textContent='Phone latency: '+m.ms+' ms'}
    else if(m.t==='pong'){var ms=Date.now()-m.ts;var el=$('#ms');if(el)el.textContent=ms+' ms';if(paired)send({t:'lat',ms:ms})}
  };
}
setInterval(function(){if(isPhone)send({t:'ping',ts:Date.now()})},2000);

/* ===== LAPTOP ===== */
var built=false;
function caps(rows){return rows.map(function(r){return '<div class="kr">'+r.map(function(k){var l=({control:'Ctrl',left:'LMB',right:'RMB',arrowup:'↑',arrowdown:'↓',arrowleft:'←',arrowright:'→'})[k]||k;return '<div class="cap'+(k==='space'?' sp':'')+'" data-k="'+k+'">'+l+'</div>'}).join('')+'</div>'}).join('')}
function buildLaptop(){
  built=true;
  $('#lobby').innerHTML='<main class="wrap"><header><div class="logo" aria-hidden="true">🎮</div><div><h1>Phone Gamepad</h1><div class="muted">Turn your phone into a game controller</div></div><div class="badge" id="inj"></div></header>'
  +'<section class="card" id="how" aria-label="Connection address"></section><section id="devs" aria-live="polite"></section>'
  +'<section class="card"><div class="row"><b>Live input</b><span class="muted" id="lat"></span></div><div class="kbd">'
  +caps([['escape','tab','enter'],['q','w','e','r'],['shift','a','s','d','f'],['control','space','left','right'],['arrowleft','arrowdown','arrowup','arrowright']])+'</div><div class="kr" id="extra" style="margin-top:8px;flex-wrap:wrap"></div></section>'
  +'<label class="chk"><input type="checkbox" id="auto"> Auto-connect when a phone joins</label></main>';
  $('#auto').checked=store.get('auto',true);
  $('#auto').onchange=function(){store.set('auto',this.checked);renderLaptop()};
}
function copyUrl(u){try{navigator.clipboard.writeText(u);var b=$('#cp');b.textContent='Copied ✓';setTimeout(function(){b.textContent='Copy'},1200)}catch(e){}}
function renderLaptop(){
  $('#lobby').style.display='block';$('#wait').style.display='none';$('#pad').style.display='none';
  if(!built)buildLaptop();
  var b=$('#inj');b.className='badge '+(inject?'on':'off');b.textContent=inject?'● Controls games':'● Page only (no injection)';
  var u=urls[0]||location.origin;
  $('#how').innerHTML='<div class="muted">1 · Open this address on your phone (same Wi-Fi)</div><div class="row" style="margin-top:6px"><span class="url">'+u+'</span><button class="ghost" id="cp">Copy</button></div><div class="muted" style="margin-top:8px">If the phone cannot open this page, allow Node.js through Windows Firewall on your trusted network.</div>';
  $('#cp').onclick=function(){copyUrl(u)};
  var ph=devices.filter(function(d){return d.kind==='phone'});
  var html='';
  if(!ph.length)html='<div class="card empty"><div class="big pulse">📱</div><div style="margin-top:6px"><b>Waiting for a phone…</b></div><div class="muted">It will appear here as soon as it opens the address.</div></div>';
  ph.forEach(function(d){
    html+='<div class="card '+(d.paired?'ok':'')+'"><div class="row"><div><span class="dot '+(d.paired?'ok':'')+'"></span><b>'+d.name+'</b><div class="muted" style="margin-left:18px">'+(d.paired?'Connected – your phone is now the gamepad':'Found on your network')+'</div></div>'
      +(d.paired?'<button class="danger" onclick="dis('+d.id+')">Disconnect</button>':'<button onclick="con('+d.id+')">Connect</button>')+'</div></div>';
  });
  $('#devs').innerHTML=html;
  var any=ph.some(function(d){return d.paired});
  if(!any){down.clear();lightKeys();var l=$('#lat');if(l)l.textContent=''}
  if($('#auto').checked&&!any){var f=ph.filter(function(d){return !skip.has(d.id)})[0];if(f)con(f.id)}
}
function con(id){send({t:'connect',to:id})}
function dis(id){skip.add(id);send({t:'disconnect',to:id})}
function lightKeys(){var shown={};
  document.querySelectorAll('.cap').forEach(function(c){shown[c.dataset.k]=1;c.classList.toggle('on',down.has(c.dataset.k))});
  var x=$('#extra');if(x)x.innerHTML=Array.from(down).filter(function(k){return !shown[k]}).map(function(k){return '<div class="cap on">'+k+'</div>'}).join('')}

/* ===== PHONE ===== */
var mode=store.get('mode','classic'),rsMode=store.get('rsMode','mouse'),rs={x:0,y:0},aim=store.get('aim',false),sens=store.get('sens',1.5),MB={left:1,right:1,middle:1},layout=store.get('layout','stick'),vib=store.get('vib',true),R=60,home={x:0,y:0},sid=null,cx=0,cy=0,fsDone=false;
if(mode!=='classic'&&mode!=='wildmere'){mode='classic';store.set('mode',mode)}
function showWait(msg){
  $('#lobby').style.display='none';$('#pad').style.display='none';var w=$('#wait');w.style.display='flex';
  w.innerHTML='<div class="big pulse" aria-hidden="true">🎮</div><h1>'+(msg||'Ready to connect')+'</h1><div class="muted"><b>'+myName+'</b><br>Open this address on your laptop, then connect from the laptop screen. Keep both devices on the same Wi-Fi.</div>';
}
function press(k,d){
  if(down.has(k)===!!d)return;
  d?down.add(k):down.delete(k);
  send(MB[k]?{t:'mb',b:k,d:d?1:0}:{t:'key',k:k,d:d?1:0});
  document.querySelectorAll('#pad [data-k="'+k+'"]').forEach(function(e){
    e.classList.toggle('on',!!d);
    if(e.hasAttribute('aria-pressed'))e.setAttribute('aria-pressed',d?'true':'false');
  });
  if(d&&vib&&navigator.vibrate)navigator.vibrate(10);
}
function releaseAll(){Array.from(down).forEach(function(k){if(isPhone)press(k,0)});if(isPhone){down.clear();document.querySelectorAll('#pad .on').forEach(function(e){e.classList.remove('on')})}}
function bind(el){var k=el.dataset.k;
  el.setAttribute('role','button');
  el.setAttribute('tabindex','0');
  el.setAttribute('aria-pressed','false');
  el.addEventListener('pointerdown',function(e){e.preventDefault();el.setPointerCapture(e.pointerId);press(k,1)});
  ['pointerup','pointercancel','lostpointercapture'].forEach(function(ev){el.addEventListener(ev,function(e){e.preventDefault();press(k,0)})});
}
function placeBase(x,y){var b=$('#base');b.style.left=x+'px';b.style.top=y+'px'}
function moveStick(e){
  var dx=e.clientX-cx,dy=e.clientY-cy,d=Math.hypot(dx,dy);
  if(d>R){dx*=R/d;dy*=R/d}
  $('#knob').style.transform='translate('+dx+'px,'+dy+'px)';
  var t=R*0.38;press('a',dx<-t);press('d',dx>t);press('w',dy<-t);press('s',dy>t);
}
function endStick(e){
  if(e.pointerId!==sid)return;sid=null;
  ['w','a','s','d'].forEach(function(k){press(k,0)});
  $('#knob').style.transform='';$('#base').classList.remove('act');placeBase(home.x,home.y);
}
var MAP={cross:'space',circle:'e',square:'f',triangle:'c',l1:'q',r1:'shift',l2:'z',r2:'x',share:'v',options:'h',ps:'j',touch:'g',up:'1',dn:'2',lt:'3',rt:'r'};
function psHtml(){
  var dp=function(k,l,a,n){return '<div class="pdp" data-k="'+MAP[k]+'" style="grid-area:'+a+'" aria-label="'+n+'">'+l+'<small>'+n+'</small></div>'};
  var fb=function(k,l,a,n){return '<div class="pfb '+k+'" data-k="'+MAP[k]+'" style="grid-area:'+a+'" aria-label="'+n+'">'+l+'<small>'+n+'</small></div>'};
  return '<div id="ps"><div class="body">'
   +'<div class="trg l" data-k="'+MAP.l2+'">L2<small>Z · TURN LEFT</small></div><div class="trg r" data-k="'+MAP.r2+'">R2<small>X · TURN RIGHT</small></div>'
   +'<div class="shd l" data-k="'+MAP.l1+'">L1<small>Q · BOW</small></div><div class="shd r" data-k="'+MAP.r1+'">R1<small>SHIFT · RUN</small></div>'
   +'<div id="pst" data-k="'+MAP.touch+'" aria-label="Touchpad: G, drink"><span>TOUCHPAD</span><small>G · DRINK</small></div>'
   +'<div class="mini l" data-k="'+MAP.share+'" aria-label="V: auto camera">V<small>AUTO CAM</small></div><div class="mini r" data-k="'+MAP.options+'" aria-label="H: hero">H<small>HERO</small></div>'
   +'<div class="dpad3">'+dp('up','▲','1/2','1')+dp('lt','◀','2/1','3')+dp('dn','▼','3/2','2')+dp('rt','▶','2/3','R')+'</div>'
   +'<div class="fb">'+fb('triangle','△','1/2','CRAFT')+fb('square','□','2/1','EAT')+fb('cross','✕','3/2','ATTACK')+fb('circle','○','2/3','USE')+'</div>'
   +'<div class="stk ls" id="ls"><i></i></div><div class="stk rs" id="rs"><i></i></div>'
   +'<div class="psb" data-k="'+MAP.ps+'" aria-label="J: jump">J<small>JUMP</small></div></div></div>';
}
function stick(el,cb){
  var knob=el.firstElementChild,id=null,r=1,cx=0,cy=0;
  function mv(e){var dx=e.clientX-cx,dy=e.clientY-cy,d=Math.hypot(dx,dy);if(d>r){dx*=r/d;dy*=r/d}
    knob.style.transform='translate('+dx+'px,'+dy+'px)';cb(dx/r,dy/r)}
  el.onpointerdown=function(e){if(id!==null)return;e.preventDefault();id=e.pointerId;el.setPointerCapture(id);
    var b=el.getBoundingClientRect();cx=b.left+b.width/2;cy=b.top+b.height/2;r=b.width*0.28;mv(e)};
  el.onpointermove=function(e){if(e.pointerId===id)mv(e)};
  var end=function(e){if(e.pointerId!==id)return;id=null;knob.style.transform='';cb(0,0)};
  el.onpointerup=end;el.onpointercancel=end;
}
function lsCb(x,y){var t=.4;press('a',x<-t);press('d',x>t);press('w',y<-t);press('s',y>t)}
function arrowCb(x,y){var t=.4;press('arrowleft',x<-t);press('arrowright',x>t);press('arrowup',y<-t);press('arrowdown',y>t)}
function rsCb(x,y){rs.x=x;rs.y=y;if(mode==='wildmere'||rsMode==='arrows')arrowCb(x,y)}
function applyLayout(){
  var s=layout==='stick',g=mode==='classic',w=mode==='wildmere';
  releaseAll();
  $('#pad').dataset.mode=mode;
  $('#zone').style.display=g&&s?'block':'none';$('#base').style.display=g&&s?'block':'none';$('#dpad').style.display=g&&!s?'grid':'none';
  document.querySelector('.acts').style.display=g?'grid':'none';
  $('#aim').style.display=g&&aim?'block':'none';$('#mb').style.display=g&&aim?'flex':'none';
  $('#tp').style.display='none';
  document.querySelectorAll('.tpb').forEach(function(e){e.style.display='none'});
  $('#ps').style.display=w?'block':'none';
  $('#mode').textContent=g?'🕹 Classic':'🌲 Wild';
  $('#mode').setAttribute('title','Switch controller layout');
  $('#mode').setAttribute('aria-label','Current layout: '+(g?'Classic':'Wildmere game console')+'. Tap to switch');
  $('#lay').textContent='Classic controls: '+(s?'Joystick':'D-pad');$('#aimb').textContent='Classic aim area: '+(aim?'On':'Off');
  $('#rsb').textContent='Right stick: '+(rsMode==='mouse'?'Mouse look':'Arrow keys');
  document.querySelectorAll('#lay,#aimb,#sens,#rsb').forEach(function(e){e.style.display=w?'none':''});
  $('#sens').textContent='Mouse speed: '+sens.toFixed(1)+'x';$('#vb').textContent='Vibration: '+(vib?'On':'Off');
}
var mvx=0,mvy=0,scy=0;
setInterval(function(){
  if(!isPhone||!paired)return;
  if(mode==='ps4'&&rsMode==='mouse'){var m=Math.hypot(rs.x,rs.y);if(m>.15){var f=Math.pow((m-.15)/.85,1.4)*16*sens/m;mvx+=rs.x*f;mvy+=rs.y*f}}
  var x=Math.trunc(mvx),y=Math.trunc(mvy);
  if(x||y){send({t:'mv',dx:x,dy:y});mvx-=x;mvy-=y}
  var n=Math.trunc(scy/14);if(n){send({t:'sc',n:n});scy-=n*14}
},16);
function click(b){press(b,1);setTimeout(function(){press(b,0)},30)}
function mouseZone(el,full){
  var P={},ids=[],t0=0,moved=0,lastTap=0,drag=false,maxN=0;
  el.onpointerdown=function(e){
    e.preventDefault();el.setPointerCapture(e.pointerId);
    P[e.pointerId]={x:e.clientX,y:e.clientY};ids.push(e.pointerId);
    if(ids.length===1){t0=Date.now();moved=0;maxN=1;if(full&&Date.now()-lastTap<300){drag=true;press('left',1)}}
    else maxN=Math.max(maxN,ids.length);
  };
  el.onpointermove=function(e){
    var p=P[e.pointerId];if(!p)return;
    var dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
    moved+=Math.abs(dx)+Math.abs(dy);
    if(ids.length>=2){if(full&&ids[0]===e.pointerId)scy+=dy}
    else{var g=sens*(1+Math.min(Math.hypot(dx,dy)/10,1.5));mvx+=dx*g;mvy+=dy*g}
  };
  var up=function(e){
    if(!P[e.pointerId])return;
    delete P[e.pointerId];ids=ids.filter(function(i){return i!==e.pointerId});
    if(ids.length)return;
    if(drag){press('left',0);drag=false;lastTap=0;return}
    if(full&&Date.now()-t0<250&&moved<14){if(maxN>=2)click('right');else{click('left');lastTap=Date.now()}}
  };
  el.onpointerup=up;el.onpointercancel=up;
}
function showPad(){
  $('#lobby').style.display='none';$('#wait').style.display='none';
  var p=$('#pad');p.style.display='block';p.className='show';
  var B=function(k,l,c){return '<div class="btn '+(c||'')+'" data-k="'+k+'">'+l+'</div>'};
  var P=function(k,l){return '<div class="pill" data-k="'+k+'">'+l+'</div>'};
  var D=function(k,l,a){return '<div class="dp" data-k="'+k+'" style="grid-area:'+a+'">'+l+'</div>'};
  var PS=psHtml();p.innerHTML='<div class="top" aria-label="Controller status"><div class="st"><i class="dot ok"></i><span id="ms" aria-label="Connection latency">--</span></div>'+P('escape','Esc')+P('tab','Tab')+P('enter','Enter')+P('control','Ctrl')+'<div class="pill mode" id="mode" role="button" tabindex="0">🖱</div><div class="pill gear" id="gear" role="button" tabindex="0" title="Open settings" aria-label="Open settings">⚙</div></div>'
   +'<div id="tp">Touchpad<br>drag = move cursor · tap = click · tap + drag = hold<br>two-finger tap = right click · two-finger drag = scroll</div><div class="tpb l" data-k="left">Left click</div><div class="tpb r" data-k="right">Right click</div><div id="aim"></div><div id="zone"></div><div class="base" id="base"><div class="knob" id="knob"></div></div>'
   +'<div id="dpad">'+D('w','W','1/2')+D('a','A','2/1')+D('s','S','3/2')+D('d','D','2/3')+'</div>'
   +'<div class="acts">'+B('q','Q')+B('r','R')+B('f','F')+B('shift','Shift')+B('e','E')+B('space','Space','big')+'</div><div class="mbtns" id="mb">'+B('left','LMB')+B('right','RMB')+'</div>'
   +PS+'<div id="menu" role="dialog" aria-modal="true" aria-label="Controller settings"><div class="sheet"><b>Controller layout</b><button class="ghost" id="classicmode">Classic gamepad</button><button class="ghost" id="wildmode">Wildmere game console</button><button class="ghost" id="lay"></button><button class="ghost" id="aimb"></button><button class="ghost" id="sens"></button><button class="ghost" id="rsb"></button><button class="ghost" id="vb"></button><button id="fs">Fullscreen</button><button class="danger" id="exit">Disconnect</button><button id="close">Close</button></div></div>'
   +'<div id="rot"><div style="font-size:54px">📱↻</div><h2 style="margin:0">Rotate your phone</h2><div class="muted">Landscape gives you room for the controls.</div></div>';
  p.querySelectorAll('[data-k]').forEach(bind);
  var rr=Math.min(innerWidth,innerHeight);R=rr*0.17;
  var b=$('#base');b.style.width=b.style.height=(R*2)+'px';
  home.x=Math.max(R*1.5,innerWidth*0.17);home.y=innerHeight-R*1.6;placeBase(home.x,home.y);
  var z=$('#zone');
  z.onpointerdown=function(e){if(sid!==null)return;e.preventDefault();sid=e.pointerId;z.setPointerCapture(sid);cx=e.clientX;cy=e.clientY;placeBase(cx,cy);$('#base').classList.add('act');moveStick(e)};
  z.onpointermove=function(e){if(e.pointerId===sid)moveStick(e)};
  z.onpointerup=endStick;z.onpointercancel=endStick;
  $('#gear').onclick=function(){$('#menu').style.display='flex';$('#close').focus()};
  $('#gear').onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();$('#menu').style.display='flex';$('#close').focus()}};
  var cycleMode=function(){mode=mode==='classic'?'wildmere':'classic';store.set('mode',mode);applyLayout()};
  $('#mode').onclick=cycleMode;
  $('#mode').onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();cycleMode()}};
  $('#wildmode').onclick=function(){mode='wildmere';store.set('mode',mode);applyLayout();$('#menu').style.display='none'};
  $('#classicmode').onclick=function(){mode='classic';store.set('mode',mode);applyLayout();$('#menu').style.display='none'};
  $('#rsb').onclick=function(){rsMode=rsMode==='mouse'?'arrows':'mouse';store.set('rsMode',rsMode);applyLayout()};
  $('#aimb').onclick=function(){aim=!aim;store.set('aim',aim);applyLayout()};
  $('#sens').onclick=function(){sens=sens>=3?0.8:Math.round((sens+0.4)*10)/10;store.set('sens',sens);applyLayout()};
  mouseZone($('#tp'),true);mouseZone($('#aim'),false);
  stick($('#ls'),lsCb);stick($('#rs'),rsCb);
  $('#close').onclick=function(){$('#menu').style.display='none'};
  $('#lay').onclick=function(){layout=layout==='stick'?'dpad':'stick';store.set('layout',layout);applyLayout()};
  $('#vb').onclick=function(){vib=!vib;store.set('vib',vib);applyLayout()};
  $('#fs').onclick=function(){
    try{
      var full=document.documentElement.requestFullscreen();
      if(full&&full.catch)full.catch(function(){});
    }catch(e){}
    $('#menu').style.display='none';
  };
  $('#exit').onclick=function(){$('#menu').style.display='none';send({t:'leave'})};
  applyLayout();
  fsDone=false;
}
document.addEventListener('pointerdown',function(){
  if(isPhone&&paired&&!fsDone){
    fsDone=true;
    try{
      var full=document.documentElement.requestFullscreen();
      if(full&&full.catch)full.catch(function(){});
      if(screen.orientation&&screen.orientation.lock){
        var lock=screen.orientation.lock('landscape');
        if(lock&&lock.catch)lock.catch(function(){});
      }
    }catch(e){}
  }
},{passive:true});
document.addEventListener('contextmenu',function(e){e.preventDefault()});
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'&&$('#menu')&&$('#menu').style.display==='flex'){
    e.preventDefault();$('#menu').style.display='none';$('#gear').focus();
  }
});
document.addEventListener('visibilitychange',function(){if(document.hidden)releaseAll()});
connect();
if(isPhone)showWait();else renderLaptop();
</script></body></html>`;

const PAGE_GZIP = zlib.gzipSync(PAGE);
const server = http.createServer((req, res) => {
  const acceptsGzip = (req.headers['accept-encoding'] || '')
    .split(',')
    .some(part => {
      const [encoding, ...params] = part.trim().split(';');
      if (encoding.toLowerCase() !== 'gzip') return false;
      const quality = params.find(param => /^\s*q=/i.test(param));
      return !quality || Number(quality.split('=')[1]) > 0;
    });
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Vary': 'Accept-Encoding',
    ...(acceptsGzip
      ? { 'Content-Encoding': 'gzip', 'Content-Length': PAGE_GZIP.length }
      : { 'Content-Length': Buffer.byteLength(PAGE) })
  });
  res.end(acceptsGzip ? PAGE_GZIP : PAGE);
});

const wss = new WebSocketServer({ server });
const clients = new Map();
let nextId = 1;

const send = (ws, o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
const push = () => {
  const devices = [...clients].map(([id, c]) => ({ id, kind: c.kind, name: c.name, paired: !!c.host }));
  const urls = lanUrls();
  clients.forEach(c => send(c.ws, { t: 'list', devices, inject: !!rb, urls }));
};
function inj(k, d) {
  if (!rb) return;
  try {
    if (BTN.has(k)) rb.mouseToggle(d ? 'down' : 'up', k);
    else if (KEYS.has(k)) rb.keyToggle(KEYMAP[k] || k, d ? 'down' : 'up');
  } catch (e) { /* ignore */ }
}
function releaseKeys(p) {
  const h = clients.get(p.host);
  p.down.forEach(k => { inj(k, 0); if (h) send(h.ws, { t: 'key', k, d: 0 }); });
  p.down.clear();
}
function unpair(p) { releaseKeys(p); p.host = null; send(p.ws, { t: 'unpaired' }); }

wss.on('connection', ws => {
  const id = nextId++;
  const c = { ws, kind: '?', name: 'Device ' + id, host: null, down: new Set() };
  clients.set(id, c);
  send(ws, { t: 'you', id });

  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.t === 'hello') {
      c.kind = m.kind === 'phone' ? 'phone' : 'laptop';
      c.name = String(m.name || c.name).slice(0, 30);
      push();
    } else if (m.t === 'ping') {
      send(ws, { t: 'pong', ts: m.ts });
    } else if (m.t === 'lat' && c.host) {
      const h = clients.get(c.host); if (h) send(h.ws, { t: 'lat', ms: m.ms | 0 });
    } else if (m.t === 'connect') {
      const p = clients.get(m.to);
      if (c.kind === 'laptop' && p && p.kind === 'phone' && !p.host) {
        p.host = id; send(p.ws, { t: 'paired' }); push();
      }
    } else if (m.t === 'disconnect') {
      const p = clients.get(m.to);
      if (c.kind === 'laptop' && p && p.host === id) { unpair(p); push(); }
    } else if (m.t === 'leave') {
      if (c.host) { unpair(c); push(); }
    } else if (m.t === 'mb' && c.host && BTN.has(m.b)) {
      const d = m.d ? 1 : 0;
      d ? c.down.add(m.b) : c.down.delete(m.b);
      inj(m.b, d);
      const h = clients.get(c.host);
      if (h) send(h.ws, { t: 'key', k: m.b, d });
    } else if (m.t === 'mv' && c.host && rb) {
      const dx = Math.max(-300, Math.min(300, Math.round(+m.dx || 0)));
      const dy = Math.max(-300, Math.min(300, Math.round(+m.dy || 0)));
      try { const p = rb.getMousePos(); rb.moveMouse(p.x + dx, p.y + dy); } catch (e) { /* ignore */ }
    } else if (m.t === 'sc' && c.host && rb) {
      const n = Math.max(-20, Math.min(20, m.n | 0));
      try { rb.scrollMouse(0, SCROLL_DIR * n); } catch (e) { /* ignore */ }
    } else if (m.t === 'key' && c.host && KEYS.has(m.k)) {
      const d = m.d ? 1 : 0;
      d ? c.down.add(m.k) : c.down.delete(m.k);
      inj(m.k, d);
      const h = clients.get(c.host);
      if (h) send(h.ws, { t: 'key', k: m.k, d });
    }
  });

  ws.on('close', () => {
    if (c.host) releaseKeys(c);
    clients.delete(id);
    clients.forEach(o => { if (o.host === id) { o.host = null; send(o.ws, { t: 'unpaired' }); } });
    push();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const urls = lanUrls();
  console.log('\nPhone Gamepad is running.\n');
  console.log('Open this on your PHONE (and on your laptop too):\n');
  urls.forEach((u, i) => console.log('   ' + u + (i === 0 ? '   <-- try this first' : '')));
  console.log('\nKey injection into games: ' + (rb ? 'ON' : 'OFF (install @jitsi/robotjs)') + '\n');
});