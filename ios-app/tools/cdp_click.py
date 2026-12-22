"""Clicks an element inside the app's WebView through Chrome DevTools (debug build only).
Usage: python3 cdp_click.py '<css selector>' [text]
With text, clicks the first visible element matching the selector whose text contains it."""
import json, subprocess, sys, time, urllib.request
import websocket  # pip install websocket-client

sel = sys.argv[1]
text = sys.argv[2] if len(sys.argv) > 2 else ''


def socket_name():
    out = subprocess.run(['adb', 'shell', 'cat', '/proc/net/unix'], capture_output=True, text=True).stdout
    names = [l.split()[-1].lstrip('@') for l in out.splitlines() if 'webview_devtools_remote' in l]
    return names[-1] if names else None


for _ in range(10):
    name = socket_name()
    if name:
        break
    time.sleep(2)
subprocess.run(['adb', 'forward', 'tcp:9222', 'localabstract:' + name], check=True)
pages = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json'))
page = next(p for p in pages if p.get('type') == 'page')
ws = websocket.create_connection(page['webSocketDebuggerUrl'], suppress_origin=True)
js = '''(() => {
  const want = %s.toLowerCase();
  const els = [...document.querySelectorAll(%s)].filter(e => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && (!want || (e.innerText || '').toLowerCase().includes(want));
  });
  if (!els.length) return 'not found';
  els[0].scrollIntoView({block: 'center'});
  els[0].click();
  return 'clicked ' + (els[0].innerText || '').trim().slice(0, 40);
})()''' % (json.dumps(text), json.dumps(sel))
ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {'expression': js, 'returnByValue': True}}))
print(sel, text, '->', json.loads(ws.recv()).get('result', {}).get('result', {}).get('value'))
ws.close()
