import asyncio
from fastapi import FastAPI, Response, WebSocket

app = FastAPI(docs_url=None, redoc_url=None)
fixtures = {
    "products": ('{"product":"Orbit","stock":24}', 200, "application/json"),
    "xml": ("<item>Orbit</item>", 200, "application/xml"),
    "html": ("<h1>Atlas lab</h1>", 200, "text/html"),
    "redirect": ("", 302, "text/plain"),
    "error": ("Unavailable", 503, "text/plain"),
    "cookies": ("Example", 200, "text/plain"),
    "auth": ("Unauthorized", 401, "text/plain"),
    "delay": ("Delayed", 200, "text/plain"),
    "large": ("a" * 65536, 200, "text/plain"),
}


@app.get("/{name}")
async def sample(name: str):
    if name == "delay":
        await asyncio.sleep(0.25)
    b, s, m = fixtures.get(name, ("Missing", 404, "text/plain"))
    res = Response(b, s, media_type=m)
    if name == "cookies":
        res.set_cookie("example", "fictional", httponly=True)
    if name == "redirect":
        res.headers["location"] = "/products"
    return res


@app.websocket("/echo")
async def echo(ws: WebSocket):
    await ws.accept()
    await ws.send_text(await ws.receive_text())
    await ws.close()


from fastapi import Request
from fastapi.responses import JSONResponse
import json


@app.api_route("/{name}", methods=["POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"])
async def submit(name: str, request: Request):
    if name in fixtures:
        return await sample(name)
    raw = await request.body()
    if len(raw) > 16384:
        return Response(status_code=413)
    if name == "soap":
        if b"GetProduct" not in raw:
            return Response("<Fault/>", 400, media_type="application/xml")
        return Response(
            "<Envelope><Body><Product>Orbit</Product></Body></Envelope>",
            media_type="application/xml",
        )
    try:
        data = json.loads(raw)
    except (ValueError, RecursionError):
        data = {}
    if not isinstance(data, dict):
        data = {}
    if name == "graphql":
        if "product" not in str(data.get("query", "")):
            return JSONResponse({"errors": [{"message": "Expected product"}]}, 400)
        return {"data": {"product": {"name": "Orbit", "stock": 24}}}
    if name == "validate":
        value = data.get("value")
        if type(value) is int and 1 <= value <= 100:
            return {"accepted": True}
        return JSONResponse(
            {"accepted": False, "expected": "Integer from 1 through 100"}, 422
        )
    return Response(status_code=404)
