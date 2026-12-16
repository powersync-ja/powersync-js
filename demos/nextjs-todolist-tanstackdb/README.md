# Next.js todo list with TanStack DB and PowerSync Direct

The server syncs the first list through PowerSync Direct. The browser displays the server result while it starts its own sync.

## Run locally

Use Node.js 24 or newer, pnpm, Docker Compose and a browser that supports `Map.prototype.getOrInsertComputed`. The server loads a polyfill for this method on Node.js 24. You can copy this folder and run it on its own.

```sh
pnpm install
docker compose up -d --wait
pnpm dev
```

Open [the demo with sync paused](http://127.0.0.1:5192/?hold=1). For a production build, run `pnpm build` followed by `pnpm start`. Stop the app with Ctrl+C and the backend with `docker compose down`.

**Local use only.** The signing key is public and anyone with access can read and write all tasks. Authenticate requests and apply the same access rules to server queries, writes and Sync Streams before deploying.

## Try it

The server sends query results before the browser has the underlying rows. This demo keeps editing disabled until browser sync is live so you can see your changes as they sync back.

1. View the page source and search for “Record the walkthrough”. The task is already in the HTML.
2. Use the back arrow to open **Todo Lists**, then choose **Design reviews**. The browser fetches that list from `/snapshot`. The counter tracks these requests.
3. Open [a second tab](http://127.0.0.1:5192/) and edit a task in Design reviews once sync starts.
4. Click **Start sync** in the paused tab. The task updates. Switch lists again and the counter stays flat.

Once connected, use **+** to add a task or a list. Check off a task and return to **Todo Lists** to see the updated counts. Deleting a list also removes its tasks.

Try [on-demand mode](http://127.0.0.1:5192/?mode=on-demand&hold=1) or use the default eager mode. Both subscribe to the same full stream because the list overview counts tasks across all lists.

## How it works

The [page](src/app/page.tsx) loads a [snapshot](src/library/data.server.ts) using a new TanStack DB client per request. The server creates a PowerSync client for the request, subscribes to the everything stream and waits up to five seconds for the queries. It sends only the list summaries and the selected tasks. The page passes the results to [SystemProvider](src/components/providers/SystemProvider.tsx), which hydrates the browser client.

The [browser client](src/library/powersync/PowerSync.ts) starts a separate sync. The [widget](src/components/widgets/TodoListsWidget.tsx) uses the same [queries](src/library/powersync/Queries.ts) before and after sync. Edits go to Postgres through `/write` and return through PowerSync.

Each server snapshot downloads the stream again, including requests to `/snapshot` before browser sync is ready. This works for the small demo dataset. For larger datasets, scope the streams to the page or load the initial rows from your backend. The server releases its subscription after each read. The browser receives query results only and starts syncing from scratch.
