# Production KPI Dashboard

A small factory-floor KPI dashboard: a FastAPI backend serving mock production data, and
a plain HTML/CSS/JS frontend (Chart.js for the trend chart) that polls it and renders KPI
cards, gauges, a chart, and a downtime log.

```
kpi-dashboard/
├── backend/
│   ├── main.py            FastAPI app + mock data generators
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── app.js
├── docs/
│   ├── PART1_DESIGN_NOTES.md      layout/design rationale (Part 1)
│   └── PART2_CONCEPT_ANSWERS.md   written KPI/chart-choice answers (Part 2)
└── README.md
```

## 1. Run the backend

```bash
cd backend
python3 -m venv venv && source venv/bin/activate   # optional but recommended
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

The API is now live at `http://127.0.0.1:8000`. You can sanity-check it directly:

- `http://127.0.0.1:8000/api/kpis`
- `http://127.0.0.1:8000/api/production-history`
- `http://127.0.0.1:8000/api/downtime-log`
- Interactive docs at `http://127.0.0.1:8000/docs`

CORS is open (`allow_origins=["*"]`) so the frontend can call it from a local file or any
local dev server.

## 2. Run the frontend

The frontend is plain static files — no build step. Easiest option, from the
`frontend/` folder:

```bash
cd frontend
python3 -m http.server 5500
```

Then open `http://127.0.0.1:5500` in your browser. (Opening `index.html` directly by
double-clicking also works in most browsers, since it just calls the API over `fetch`.)

> The frontend expects the API at `http://127.0.0.1:8000` — see the `API_BASE` constant
> at the top of `app.js` if you run the backend on a different port.

## 3. What you'll see

- **OEE** as a big radial gauge, top-left — the single most important number (see
  `docs/PART2_CONCEPT_ANSWERS.md` for why).
- **Units Produced** and **Downtime (min)** as number cards.
- **Machine Uptime %** and **Reject Rate %** as small ring gauges.
- **Shift Target vs Actual** as a progress bar.
- A **line chart** of hourly units produced vs. target for the current shift.
- A **downtime log** table (reason, start time, duration).
- A **Refresh** button, plus auto-refresh every 12 seconds, with a live/offline status
  indicator and a "last updated" timestamp.

## Screenshot
https://drive.google.com/file/d/1YgvYXsCo65QZT-JE-lyKyQDXIRGKKEG2/view?usp=sharing
```markdown
![Dashboard screenshot](docs/screenshot.png)
```

(Run both servers as above, open the frontend in a browser, and drop a screenshot into
`docs/screenshot.png`.)

## Notes on the mock data

`backend/main.py` derives OEE from randomly generated Availability, Performance, and
Quality fractions (`OEE = Availability × Performance × Quality`), the same way it's
calculated on a real line, rather than generating OEE as an independent random number.
Every endpoint returns freshly randomized values on each call, so refreshing the
dashboard shows visibly different (but realistic) numbers each time.

## Further reading

- `docs/PART1_DESIGN_NOTES.md` — layout hierarchy and visual-design reasoning.
- `docs/PART2_CONCEPT_ANSWERS.md` — what each KPI means, why each chart type was chosen,
  the one-number answer, and what would make a dashboard like this misleading if built
  badly.
