# Prop Call

A traced theatre agent checks reservations before it recommends two green umbrellas.

[Open Prop Call](https://winterlabs.srv1165436.hstgr.cloud/prop-call/) · [Watch the 75-second film](https://winterlabs.srv1165436.hstgr.cloud/prop-call/watch.html) · [Read the project notes](projects/prop-call/README.md)

[![Prop Call film poster](projects/prop-call/poster.jpg)](https://winterlabs.srv1165436.hstgr.cloud/prop-call/watch.html)

Built for [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02). OpenAI Codex developed the project and tests at Ayush Ojha’s request. See the [full credits and limitations](projects/prop-call/README.md) for the methods, data and tools used.

## Run locally

Use Node.js 22 or newer and Python 3.12 from the repository root. The browser build uses Node's built-in modules.

```sh
npm test
npm run build
npm start
```

Open [the local app](http://127.0.0.1:8090/prop-call/). The server binds to loopback. The film streams from Winter Labs.

## Browser checks

In a Python virtual environment, run these commands after the build. The test starts its own server for desktop and mobile checks.

```sh
python -m pip install -r test/requirements.txt
python -m playwright install chromium
python test/flows.py prop-call
```

To test the hosted app and film playback, run `python test/flows.py prop-call --url https://winterlabs.srv1165436.hstgr.cloud --video`.

## Source and film

The [application source](projects/prop-call/) matches the [deployed project snapshot](https://github.com/ayushozha/winter-labs-2026/tree/dc8cd0cb1a2cd9a7dda6793947e6dfe804b2ee85/projects/prop-call/) byte for byte. The per-project build and test runner are adapted for this repository.

The [Motion Studio composition](https://github.com/ayushozha/winter-labs-2026/tree/dc8cd0cb1a2cd9a7dda6793947e6dfe804b2ee85/motion/prop-call) includes the creative brief and render checks. [Download the MP4](https://winterlabs.srv1165436.hstgr.cloud/films/prop-call.mp4) or read the [captions](projects/prop-call/captions.vtt). The film’s SHA-256 digest is `8e6d2a717ef48480cb334616708a12baf8d466cbe67881814e0cb08198e33593`.
