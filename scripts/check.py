import tempfile, subprocess, os, secrets, sys, time

with tempfile.TemporaryDirectory() as d:
    os.environ.update(
        SUDARSHANA_MODE=(
            "production" if sys.argv[1:] == ["frontend/production.cjs"] else "test"
        ),
        SUD_KEY=secrets.token_hex(),
        SUD_DB=d + "/test.db",
    )
    with open("test.log", "w") as log:
        server = subprocess.Popen([sys.executable, "-m", "backend.main"], stderr=log)
        try:
            time.sleep(3)
            assert server.poll() is None
            subprocess.run(
                ["node", sys.argv[1] if len(sys.argv) > 1 else "frontend/check.cjs"],
                check=True,
            )
        finally:
            server.terminate()
            server.wait()
            time.sleep(1)
