# Zomato Lite

Restaurant reviews that are easy to scan and harder to fake. Built with Next.js, Neon and Vercel.

| Page | What it does |
|---|---|
| `/restaurant/{id}` | Rating breakdown, topic and star filters, sorting, Order now |
| `/review/{id}` | Write a review |
| `/moderation` | Check reported reviews (needs `ADMIN_PASSWORD`) |

| API | |
|---|---|
| `GET /api/restaurant/{id}` | Restaurant with rating, breakdown, topic counts and latest review |
| `GET /api/review?restaurant_id=` | Reviews, 10 at a time. Optional: `sort`, `rating`, `tag`, `after`, `exclude` |
| `POST /api/review` | Add a review |
| `POST /api/reports` | Report a review |
| `POST /api/events` | Record an event, once per session |

## Run it

Node 22. To try it with sample data and no database (PowerShell):

    npm install
    $env:LOCAL_DB = "1"; npm run dev

To use Neon, copy `.env.example` to `.env`, fill it in, then:

    npm run db:inspect   # read-only look at the tables
    npm run db:migrate   # adds what is missing, and a first restaurant if there are none
    npm run dev

## Test it

    npm run typecheck
    npm test
    npm run build
    npm run test:e2e     # Edge by default; set PW_CHANNEL=chrome for Chrome

The browser tests use an in-memory database, never the one in `.env`.

## How it behaves

- The rating is the mean of published reviews, worked out on each read. Below 5 reviews it shows "New".
- Reports never hide a review by themselves. A moderator can hide (`flagged`) or remove it, which also takes it out of the rating.
- One review per browser per restaurant every 24 hours. This uses a cookie, so clearing cookies gets around it.
- `TRUSTED_REVIEWS=off` brings back the original page without losing any reviews. Checks on new reviews stay on. On Vercel, redeploy after changing it.
