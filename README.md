# Agentic AI Journey

One interactive course on agentic AI, told as a single story. You join **Acme Shoe Co.** (a made-up company), a small online shoe shop, as its first AI engineer, and the same agent loop grows with you:

1. **Act 1 · Build your first agent**: chatbot vs agent, how an LLM picks its next word, the loop line by line, tool descriptions, MCP, RAG, memory, an agent lab you can break on purpose, autonomy levels, and an eval set that catches regressions before they ship.
2. **Act 2 · Agents on the dev team**: the same loop with coding tools, the folders and files a coding agent reads (and how to lay out an agent project), managing the context window over a long run, a permissions builder, a wishlist feature from requirements to operations where you make the human call at each gate, and how to measure whether agents help.
3. **Act 3 · Black Friday fraud**: models score and agents investigate, threshold tuning, an ontology that links orders into fraud rings, working real-looking cases as the analyst, a prompt injection lab, and a safe rollout plan.

Every chapter has something to do, and a **How it's built** panel with the code behind it. Progress is saved in your browser.

## Run it

It's a single static page with no build step. Open `index.html` in a browser, or view it on GitHub Pages.

## Editing

`index.html` is assembled from the files in `src/`:

```sh
cat src/1-head.html src/2-body.html src/3-core.js src/4-act1.js src/5-act2.js src/6-act3.js > index.html
```

Simulations are deterministic JavaScript that mimic what a real agent would do. Scenario orders, scores and limits are teaching examples. Sourced figures link to their sources in the final chapter.
