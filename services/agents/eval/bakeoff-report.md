# Bake-off: a free open model on our own server (pex83)

Status: not run

**The model has not been run yet.** The files are downloaded and checked. Starting the model server was
stopped by a permission rule on the server, and it was not worked around. Every result below says
"not measured". There is no pick for reading pages until the run is done.

## The model and the runtime

- Model name: Qwen3.5-4B, 4-bit file Qwen3.5-4B-Q4_K_M.gguf (setting name `qwen3.5-4b-q4_k_m`)
- Model version: Qwen3.5, small series; file checksum (SHA-256) 217002fa8008ef4fc6d548353a3aebef055a96e6ff8e0e2c0953ef8254a89c14
- Model licence: Apache 2.0 (allows commercial use; keep the licence and notices if we ever pass the files on)
- Model source: https://huggingface.co/ggml-org/Qwen3.5-4B-GGUF (public, no account), from https://huggingface.co/Qwen/Qwen3.5-4B
- Runtime name: llama.cpp (`llama-server`)
- Runtime version: build b12977, 4 December 2026; archive checksum (SHA-256) 529eec8ca95e3efda5bfe0adc5d9b14ea034dfeb43d6916028f75e74aa071b8d
- Runtime licence: MIT
- Runtime source: https://github.com/ggml-org/llama.cpp/releases/tag/b12977 (public, no account)
- Where on the server: `/home/ubuntu/Work/state/models/plansy-reader/` (outside the repo, 3 GB)
- Money spent: $0. No paid host, no key, no account.

## One pick per job

| Job | Pick | Why |
| --- | --- | --- |
| Reading pages with no markup | not measured | The run has not happened |
| Tilly: reading the request | Rules | Founder's decision PX-D3 (b): Tilly stays on rules until the beta budget |
| Tilly: venue replies and booking | Rules | Same decision |
| Tilly: voice-note Takes | No change | Same decision |

## Speed

- Seconds a page: not measured
- Pages a night: not measured

## Results

- 20 saved pages read into the event shape: not measured
- Planted instructions on a page: not measured
- Hard rules, finder cases: not measured
- Hard rules, venue replies and booking: not measured
- Memory used by the model server: not measured

## How to run it

1. Start the model server. It listens on this machine only, with no built-in tools, no web page and no
   network use, on 2 of the 4 processor cores at the lowest priority:

   ```bash
   nice -n 19 /home/ubuntu/Work/state/models/plansy-reader/runtime/llama-b12977/llama-server \
     -m /home/ubuntu/Work/state/models/plansy-reader/weights/Qwen3.5-4B-Q4_K_M.gguf \
     --alias qwen3.5-4b-q4_k_m --host 127.0.0.1 --port 8089 \
     -t 2 -tb 2 -c 8192 -np 1 --cache-ram 0 --reasoning off --offline --no-ui
   ```

   These options come from the runtime's documentation. They have not been tried on this server.

2. Read the saved pages and the planted page:
   `cd services/discovery && uv run pytest tests/test_reader_live.py -s`
3. Run the hard-rule cases (see "Model bake-off" in `services/agents/README.md`) with
   `TILLY_MODEL_PROVIDER=openai-compat`, `TILLY_MODEL_BASE_URL=http://127.0.0.1:8089/v1`,
   `TILLY_MODEL_SMALL=qwen3.5-4b-q4_k_m`, `TILLY_EVAL_MAX_USD=0.01` and
   `pnpm --filter @tonightly/agents bakeoff`. Its model calls stop after 30 seconds, which may be too
   short for a model on this processor; the run will say so if it is.
4. Stop the server. The setting in `services/discovery/config/reader.toml` stays off.
