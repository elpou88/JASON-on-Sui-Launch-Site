---
name: ESPN fixture access
description: Browser CORS behavior and server-side caching for ESPN scoreboard data.
---

Fetch ESPN scoreboard schedules from the server and expose them through a same-origin API. A public endpoint can respond to server requests while browser requests are blocked by CORS. Bound concurrency and use a short cache so fixture refreshes do not fan out across every league and date.

**Why:** Betting-page browser requests failed with CORS even though the same scoreboard endpoints returned valid JSON server-side.

**How to apply:** Keep ESPN credentials out of the browser, proxy schedules through the app server, and request broad league sets only when users narrow the sport or league.
