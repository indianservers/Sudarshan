import tempfile, subprocess, os, secrets, sys, time, ssl
from urllib.request import urlopen
from pathlib import Path
from websockets.sync.client import connect

with tempfile.TemporaryDirectory() as d:
    key = secrets.token_hex()
    env = dict(os.environ, LOCALAPPDATA=d, SUD_HTTPS="1", SUD_KEY=key,
               SUD_DB=d+"/test.db", SUDARSHANA_MODE="test")
    server = subprocess.Popen([sys.executable, "-m", "backend.main"], env=env)
    try:
        pem = Path(d)/"Sudarshana/tls/dashboard.pem"
        for _ in range(100):
            assert server.poll() is None
            if pem.exists():
                break
            time.sleep(.1)
        ctx = ssl.create_default_context(cafile=str(pem))
        origin = "https://127.0.0.1:8766"
        for attempt in range(30):
            try:
                with urlopen(origin, context=ctx, timeout=3) as r:
                    assert r.status == 200 and "wss:" in r.headers["Content-Security-Policy"]
                break
            except OSError:
                if attempt == 29:
                    raise
                time.sleep(.1)
        with connect("wss://127.0.0.1:8766/events/check", origin=origin, ssl=ctx, proxy=None) as ws:
            ws.send(key)
            assert "refresh" in ws.recv(timeout=3)
        print("HTTPS and authenticated WSS passed")
    finally:
        server.terminate()
        server.wait()
