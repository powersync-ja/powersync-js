# PowerSync + Next.js + TanStack DB Todo List Demo

## Overview

The server renders the page with data from [PowerSync In-Memory Collection](https://tanstack.com/db/latest/docs/collections/powersync-direct-collection), so tasks show before the browser connects to PowerSync. The browser then starts its own sync and switches to live data without the list going blank.

Docker Compose runs Postgres and the PowerSync Service locally. You can copy this directory and run it on its own.

## Run Demo

### Prerequisites

- Node.js 24 or newer and [pnpm](https://pnpm.io/installation)
- [Docker](https://www.docker.com/) with Docker Compose

From the repository root, switch to the demo directory and install the dependencies.

```bash
cd demos/nextjs-todolist-tanstackdb
pnpm install
```

Start the local services and run the development server.

```bash
docker compose up -d --wait
pnpm dev
```

Open [http://127.0.0.1:5192](http://127.0.0.1:5192). Browser sync starts automatically.

**Local use only.** The demo uses a public signing key. Anyone with access can read and write all tasks.

## Try Server-Side Rendering

1. Open [the demo with browser sync paused](http://127.0.0.1:5192/?hold=1). View the page source and search for “Record the walkthrough” to see the task in the HTML.
2. Use the back arrow to open **Todo Lists**, then select **Design reviews**. The browser fetches the list from `/snapshot`. The counter at the bottom increases.
3. Open [a second tab](http://127.0.0.1:5192/). Once sync is live, open **Design reviews** and check a task.
4. Click **Start sync** in the paused tab. The task updates and editing becomes available. Switching lists now leaves the counter unchanged.

The demo uses eager sync by default. To repeat the steps with on-demand sync, open [the paused on-demand demo](http://127.0.0.1:5192/?mode=on-demand&hold=1).

## How It Works

The [page](src/app/page.tsx) loads the first list on the server. [SystemProvider](src/components/providers/SystemProvider.tsx) hydrates TanStack DB before rendering the list.

Each [server request](src/library/data.server.ts) starts a new sync and waits up to five seconds for the [queries](src/library/powersync/Queries.ts). Both modes subscribe to the full demo stream because the list overview counts tasks across all lists.

The [browser](src/library/powersync/PowerSync.ts) receives the query results and starts its own sync. Editing stays disabled until the underlying rows are available. Writes go to Postgres through `/write` and sync back through PowerSync.

## Production Build

Stop the development server with Ctrl+C, then run the production build locally.

```bash
pnpm build
pnpm start
```

When you're done, stop the app with Ctrl+C and run `docker compose down` to stop the local services.

## Learn More

- [PowerSync and TanStack DB](https://docs.powersync.com/client-sdks/frameworks/tanstack#tanstack-db)
- [TanStack DB SSR and Hydration](https://tanstack.com/db/latest/docs/guides/ssr)
