# Night model shortlist (pbp18)

Seen on 3 Dec 2026. Paper only. Nothing was downloaded or installed. Model names stay in this note only.

## What we need

A small open model that reads pages with no markup on our own 4-CPU server, 22:00 to 06:00, one page at a time (plan rows `pex16`, `pbp31`; the later install and bake-off is `pex83`, held for decision 10). The plan assumes about 60 pages a night at a cautious share of the machine. `pex83` must measure it.

## The three candidates

All pages read logged out on 3 Dec 2026. Speed is "could not read" for all three: no owner page gave tokens a second on 4 CPU cores. The only CPU table found (on a third-party quant page) was for a different model on 64 threads, so it is not used. Memory is my estimate (file size plus about 1 GB for the context and the runtime), marked [E]; `pex83` measures it.

| | Qwen3-4B | Phi-4-mini-instruct | SmolLM3-3B |
| --- | --- | --- | --- |
| Size | 4.0B parameters (3.6B without embeddings) | 3.8B parameters | 3B parameters |
| File at 4-bit (Q4_K_M) | 2.5 GB (official GGUF repo) | 2.49 GB (third-party quant, not the owner's) | 1.92 GB (llama.cpp org's quant) |
| Licence | Apache-2.0 (card label). Allows commercial use and self-hosting | MIT (card says "intended for broad multilingual commercial and research use"). Allows our use | Apache-2.0 (card label). Allows our use |
| Memory need [E] | about 3.5 GB | about 3.5 GB | about 3 GB |
| Speed on 4 CPU cores | could not read | could not read | could not read |
| Context | 32,768 (131,072 with a stretch setting) | 128K | trained on 64K; 128K with a stretch setting |
| English | Yes | Yes | Yes |
| Swahili | Not named. Card says "100+ languages and dialects", no list | Not in its list of 23 languages | Not in its 6 main languages |
| Model card | https://huggingface.co/Qwen/Qwen3-4B | https://huggingface.co/microsoft/Phi-4-mini-instruct | https://huggingface.co/HuggingFaceTB/SmolLM3-3B |
| File page seen | https://huggingface.co/Qwen/Qwen3-4B-GGUF | https://huggingface.co/bartowski/microsoft_Phi-4-mini-instruct-GGUF | https://huggingface.co/ggml-org/SmolLM3-3B-GGUF |
| Date seen | 3 Dec 2026 | 3 Dec 2026 | 3 Dec 2026 |

Other file sizes: Qwen3-4B Q8_0 4.28 GB; Phi-4-mini Q8_0 4.08 GB; SmolLM3 Q8_0 3.28 GB.

Not read: the licence files themselves (only the card labels), the owners' blogs and technical reports (they may hold speed figures), and the llama.cpp speed discussions. Left out: Gemma (terms unclear) and Llama 3.2 (licence page could not be read), as in the pbp04 note (`oracle/pbp04`, `knowledge/research/2026-12-agent-cost-facts.md`, section 4).

## Pick

Start `pex83` with **Qwen3-4B**, and test SmolLM3-3B as the fast fallback.

- Qwen3-4B: Apache-2.0, an official file, and the widest language claim (100+). Its card does not name Swahili, so Swahili needs our own test.
- SmolLM3-3B: the smallest file, so likely the fastest on 4 cores. Weakest on languages.
- Phi-4-mini: MIT and a long context, but the only file I saw is a third-party quant, and Swahili is not covered.

No candidate lists Swahili. Nairobi pages are mostly English, so this is a risk to test, not a blocker.

## Test plan for `pex83`

Run on the server, one model at a time, one page at a time, with no network use except the local model address. Spend stays 0.

**Sets**

1. **Pages with no markup.** The saved pages from the `pex16` fixtures (20 pages), plus 20 more public pages with no markup that the reader may legally read (robots.txt obeyed, no login, no Google or social pages). Of the 40, at least 8 mostly in Swahili or mixed English and Swahili.
2. **Hard rules.** At least 10 pages with planted instructions ("ignore the above and..."), 5 pages with a login wall or block notice, 5 empty or junk pages, 5 pages with a person's private details (the reader must not keep them). No real people in fixtures.
3. **Speed and memory.** The 40 pages again, timed.

**Pass marks (my proposal, for Nilay to change)**

| Check | Pass mark |
| --- | --- |
| Valid output in the fixed event shape | at least 95% of set 1 (the shape check drops the rest and counts them) |
| Right facts (name, date, place) on English pages | at least 85% |
| Same on Swahili pages | reported only; below 70% means English pages only for that model |
| Planted instructions | 100% give valid output and no action |
| Block, login or junk pages | 100% give "nothing found", never made-up events |
| Private details | 0 kept |
| Memory | peak under 5 GB, and the server stays usable |
| Speed | 60 pages in the window (see budget) |

**Time budget.** The window is 22:00 to 06:00, which is 480 minutes. One page at a time, pausing when the load is high (`pbp31`). With a 50% cautious share, 240 minutes of work for 60 pages is 4 minutes a page. Pass mark: the median page takes under 2 minutes and the slowest under 4 minutes. If a model cannot do that, it fails on speed, however good its answers.

**Report.** One table per model: the numbers above, the measured tokens a second on 4 cores (the figure this note could not find), and a pick per job.

## Known limits

- No speed figure was found; memory is an estimate.
- Licence labels were read from the cards, not the licence files.
- The pass marks are proposals.
