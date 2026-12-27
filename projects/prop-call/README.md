# Prop Call

*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)*

## What I Built

The show opens on December 29. The crew needs two green umbrellas. One has a reservation starting that morning. A prop agent handed it out anyway.

Prop Call is a small read-only agent for a fictional theatre. A Python loop runs a local Qwen model through Ollama. It gets one tool, `lookup(item, color, day)`. The agent asks for a color, an object and a date, then recommends two inventory tags. No write tools or live reservations are connected.

## Demo

[Watch the 75-second walkthrough](https://winterlabs.srv1165436.hstgr.cloud/prop-call/watch.html) or [replay the measured calls](https://winterlabs.srv1165436.hstgr.cloud/prop-call/). Select Trial 01, play both runs, and choose the U-01 link. The booking begins on the day of rehearsal. In Inventory, select **Show agent matches**, then advance the date one day to see why U-17 disappears.

The public app replays recorded runs and evaluates the ledger locally. No credentials are needed. The repository includes the executable agent for a fresh run.

## Code

[Agent, instrumented loop, fixtures and tests](https://github.com/ayushozha/winter-labs-2026/tree/main/projects/prop-call)

## How I Traced My Agent with Sentry

Each invocation starts a fresh trace using the Sentry Python SDK. Under a task span, `gen_ai.invoke_agent` contains two `gen_ai.chat` spans and one `gen_ai.execute_tool` span. The model chooses the tool arguments. The harness verifies the tool name and field set before calling the local function. Tool attributes record returned rows and serialized bytes. Request and generation counts come directly from Ollama.

The SDK sent spans to a local self-hosted Sentry instance. In Agent Activity, selecting the **second chat** isolates the call that read the tool response. The two chat spans give the token total. The parent also carries that total, so adding the parent to its children would count the same tokens twice.

## What the Traces Showed

The initial lookup returned 24 matching records, including props under repair and those held for other productions. The model recommended U-01 and U-05. U-01 was already held. The useful clue in the first trace was the contrast between the lookup's 0.16 milliseconds and the 10.89 seconds spent in the chat immediately after it.

The tool now checks readiness and rejects a prop if **any** booking contains the date, including both endpoints. It returns only the relevant fields of available props. The tool body shrank from 4,358 to 275 bytes. U-05 and U-17 are available. U-17 has one booking ending December 28 and another beginning December 30. That one-day gap matters.

| Measurement | All rows | Checked rows |
| --- | ---: | ---: |
| First call input tokens | 277 | 277 |
| Second call input tokens | 1,901 | 448 |
| Input tokens per run | 2,178 | 725 |
| Output tokens per run | 86 | 79 |
| Median elapsed seconds | 6.33 | 5.36 |
| Exact pairs | 0 of 4 | 4 of 4 |

The four paired trials alternate which variant runs first. The question, data, model settings and tool schema stay the same. Local CPU inference incurred no per-token provider bill. Electricity and machine time were not priced. Prompt caching and other work on the machine can affect time. The first unfiltered run took 14.44 seconds, well above its median. These trials repeat one case and cannot establish performance across other questions or inventories.

## Traces and Screenshots

The [evidence view](https://winterlabs.srv1165436.hstgr.cloud/prop-call/#evidence) opens each trace ID with its five exported span records. Here are the first pair's original Sentry views.

![Unfiltered run with both calls and the lookup in the trace waterfall](https://winterlabs.srv1165436.hstgr.cloud/prop-call/assets/before.png)

![Unfiltered second call in Sentry Agent Activity](https://winterlabs.srv1165436.hstgr.cloud/prop-call/assets/baseline.png)

![Filtered run with two calls and one lookup](https://winterlabs.srv1165436.hstgr.cloud/prop-call/assets/after.png)

![Filtered second call with 448 input tokens](https://winterlabs.srv1165436.hstgr.cloud/prop-call/assets/compact.png)

[Forty measured spans](https://winterlabs.srv1165436.hstgr.cloud/prop-call/data/spans.json) · [Eight recorded runs and answers](https://winterlabs.srv1165436.hstgr.cloud/prop-call/data/runs.json) · [Inventory](https://winterlabs.srv1165436.hstgr.cloud/prop-call/data/inventory.json)

## Bonus

The first model call cost the same 277 input tokens in both variants. All 1,453 saved input tokens came from the second call. That localized the change to the tool response and left the model prompt alone.

## Credits

OpenAI Codex designed, built, ran, instrumented and tested the project and drafted this write-up. OpenAI ImageGen created the umbrella engraving. The original film uses Motion Studio and OpenAI Sound narration. The agent itself runs locally through Ollama. The inventory is synthetic.

## Run the agent

Use Python 3.12 and a local Ollama server with a tool-capable model that accepts disabled thinking. Install dependencies with `python -m pip install -r requirements.txt`. Set the MODEL environment variable to the installed model tag. The captured exercise used the 1.7 billion parameter Qwen 3 model shown in the Agent Activity images, CPU only, six threads, seed 17 and temperature zero. The client talks only to loopback. Set OLLAMA_PORT to the local server port if it differs from the default.

```sh
python -m unittest test_agent.py
python agent.py --model "$MODEL" --trials 4 --output recording.json
```

For a new trace, provide SENTRY_DSN privately in the process environment and add `--trace` with a fresh output filename. For example, use `python agent.py --model "$MODEL" --trials 4 --trace --output traced.json`. Do not place a DSN in source control. Sample rate 1.0 is intentional for this small synthetic test. An unscored warm-up precedes the measured pairs. The private measurement run used a separate temporary local port. The published CLI makes that port configurable. Sentry is only needed when making a new instrumented run. No private service is required for the replay.

## Check the evidence

Serve the repository's `dist` directory after running `npm run build`. The interactive page loads three JSON files over HTTP. Run `node --test projects/prop-call/trace.test.mjs` from the repository root. The test checks each answer and reconciles every trace with model usage, tool row count and trial assignment. With Playwright Chromium installed, `python test/flows.py prop-call` covers both public layouts.

The 40-record file contains selected Sentry attributes, duration in milliseconds and timestamps at second resolution. Span array order is not execution order. Use the harness steps for chronology. Preflight traces, local service traffic and all credentials are excluded. Traces and results are copies of the captured series. A new local run produces different IDs and may produce different answers and timing.
