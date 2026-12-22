# cut.

**Take a photo of your food. Get a calorie range, not one fake-exact number.**

CUT is a food log with one main action: snap the plate. It estimates calories and macros, says how sure it is, and asks one tap question when the answer would change the estimate.

I built it for myself because typing in every meal took longer than eating it. Claude Code wrote most of the code. The product decisions and the testing on real meals are mine.

| Today | Log | Calories |
|---|---|---|
| <img src="screenshots/snap_ring.png" width="250" alt="Today's projected deficit ring"> | <img src="screenshots/log_list.png" width="250" alt="Meal log with a follow-up question"> | <img src="screenshots/food_kcal.png" width="250" alt="Calories eaten per day with ranges"> |

| Week | Macros | Dark mode |
|---|---|---|
| <img src="screenshots/food_week.png" width="250" alt="Weekly averages"> | <img src="screenshots/mac_split.png" width="250" alt="Calories by macro per day"> | <img src="screenshots/snap_ring_dark.png" width="250" alt="Dark mode"> |

Screenshots use a demo bundle: real meal analyses, invented body data.

## What it does

- **Range and confidence.** Every meal shows a low, a high and a confidence level.
- **One question at most.** "Is this the whole plate?" is asked only when the answer would move the estimate by more than about 150 kcal. If no option fits, you type your own answer.
- **Drinks.** A slider sets the volume, because a photo of a cup cannot show how full it was.
- **Labels.** Photograph the nutrition label and the estimate uses it.
- **Trends.** Calories, macros and a running deficit. Days that look incomplete are left out instead of counted as low.

## How it works

```mermaid
flowchart LR
  A[Phone web app] --> B[Vercel functions]
  B --> C[(Supabase Postgres)]
  D[Worker on a Mac] -->|checks every minute| C
  D --> E[Claude, headless]
  E -->|strict JSON| D
  D -->|clamped result| C
```

The phone app has no AI in it. It uploads the photo and shows results. A Python worker picks up new photos, runs `claude -p` with only the file-reading tool, checks the JSON that comes back, clamps impossible numbers and saves the result.

Text inside a photo is treated as data. If a reply attempts a tool call, the worker throws the reply away.

| Folder | What is in it |
|---|---|
| `site/` | The web app: plain JavaScript, no framework, plus the Vercel functions |
| `worker/` | The Python worker: prompt, validation, retries, daily and weekly summaries, Fitbit sync |

## What it gets wrong

- It estimates, it does not measure. A photo cannot show hidden oil, or rice under a curry.
- I have not benchmarked its accuracy against weighed meals yet.
- The analyser runs on one Mac. If the Mac is asleep or the model hits a usage limit, meals wait or fail.
- It is built for one user.

## Running it

This is published to be read, not as a one-command install. The Postgres schema and the `fat_rpc` function are not included yet, so it will not run as is. `.env.example` lists the settings the code reads.

It is not medical or dietary advice.
