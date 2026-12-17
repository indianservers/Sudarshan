# Read-only SDK

Start the desktop service locally. Issue a project-scoped service key in the developer portal. Inject it as SUD_SERVICE_KEY via your secrets manager. Never share the desktop launcher token or put service keys in a browser bundle.

For Python 3.11 or later run `python -m pip install ./sdk` from the checkout. In Python use the installed client.

```python
from sudarshana_sdk.client import Client
import os
client = Client(os.environ["SUD_SERVICE_KEY"])
for project in client.projects():
    page = client.findings(project["id"], offset=0, limit=25, q="High")
    print(page["total"])
```

For Node 24 use the TypeScript source directly from a local ES module in the checkout root.

```js
import {Client} from "./sdk/client.mts"
const client = new Client(process.env.SUD_SERVICE_KEY)
for (const project of await client.projects()) {
  const page = await client.findings(project.id, { offset: 0, limit: 25, q: "High" })
  console.log(page.total)
}
```

GET /api/v1/projects returns visible project summaries. GET /api/v1/projects/{id}/findings returns items and a total. Advance offset by the number of returned items and stop when the page is empty or the total is reached. Limits range from 1 to 100. Search matches text in title, severity and rule. Results can change during pagination.

The clients call 127.0.0.1 port 8765 with a ten-second timeout and reject redirects. They never retry. Check ApiError.status for 401 expired or invalid key, 403 scope denial and 429 throttling. Handle transport errors separately. Rotate or revoke keys in the portal.

Run `python -m pytest backend/test_sdk5.py` with Node 24 on PATH to exercise Python via FastAPI's in-process transport and TypeScript via replay of the same temporary project responses.
