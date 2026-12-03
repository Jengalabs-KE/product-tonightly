# Agent cost facts (pbp04)

Seen on 3 Dec 2026, logged out, no sign-up. Pages were read by a helper that fetches pages. Each value has its link. "Could not read" means the page did not give the value. Vendor names stay in this note only.

How sure: **Read** = quoted from the page. **Summary** = the page was long and the value came from a summary of it, so check it before you rely on it.

## 1. Free allowances and data use

| Fact | Value | Link | How sure |
| --- | --- | --- | --- |
| Gemini API free tier: price | "Free of charge" for input and output on the Flash models listed. "Limited access to certain models" | https://aistudio.google.com/docs/pricing (moved from ai.google.dev) | Read |
| Gemini API free tier: daily limit | About 500 requests a day for 2.5 Flash models; 5,000 free Search requests a month for Gemini 3 and later | same page | Summary. Not on the limits page |
| Gemini API free tier: data use | Free tier: content "used to improve our products". Paid: not used | https://aistudio.google.com/docs/pricing and https://aistudio.google.com/docs/terms (effective 23 Mar 2026) | Read |
| Groq free plan numbers | Could not read. The page names a Free Plan tab but only the Developer plan table came through (example: one 120B model, 30 requests a minute, 1,000 a day) | https://console.groq.com/docs/rate-limits | Could not read |
| Groq data use | "By default, Groq does not retain customer data for inference requests." Logs may stay up to 30 days for reliability or abuse. The page does not say if data trains models | https://console.groq.com/docs/your-data | Read |
| Anthropic API free tier | None: "no free tier or self-serve trial", no free credits for new accounts | https://platform.claude.com/docs/en/about-claude/pricing | Read |

Meaning for the plan: a free Gemini allowance uses our content to improve their products. So it may carry **public page text only**, never personal data. This matches decision 42.

## 2. Batch discounts

| Host | Discount | Turnaround | Link | How sure |
| --- | --- | --- | --- | --- |
| OpenAI | 50% | Within 24 hours | https://developers.openai.com/api/docs/guides/batch | Read |
| Anthropic | 50% on input and output | Not stated on the pricing page | https://platform.claude.com/docs/en/about-claude/pricing | Read |
| Gemini | 50% | Target 24 hours; jobs expire after 48 hours | https://aistudio.google.com/docs/batch-api | Read |
| Groq | 50% lower | 24 hours to 7 days; does not stack with prompt caching | https://console.groq.com/docs/batch | Read |
| Fireworks | 50% off input and output | Not stated | https://fireworks.ai/pricing | Read |
| Together AI | Could not read a number | Could not read | https://www.together.ai/pricing | Could not read |

## 3. Hosted small and open models, price per 1M tokens (input / output)

| Model on the page | Price | Link | How sure |
| --- | --- | --- | --- |
| Qwen3.5 9B (Together) | $0.17 / $0.25 | https://www.together.ai/pricing | Read |
| gpt-oss-120B (Together) | $0.15 / $0.60 | same | Read |
| A 30B-A3B model (Fireworks) | $0.05 / $0.20 (cached input $0.01) | https://fireworks.ai/pricing | Read |
| Llama 3.1 8B, any host | Could not read. No serverless price on Together or Fireworks pages; Groq pages show no prices | pages above | Could not read |

## 4. Small open models for the night server

| Model | Size | Licence | Link | How sure |
| --- | --- | --- | --- | --- |
| Qwen3-4B | 4.0B parameters (3.6B without embeddings) | Card says apache-2.0. The licence file was not read | https://huggingface.co/Qwen/Qwen3-4B | Read (label only) |
| Phi-4-mini-instruct | 3.8B parameters | MIT. The card says "intended for broad multilingual commercial and research use". Licence file not read | https://huggingface.co/microsoft/Phi-4-mini-instruct | Read |
| Gemma (small) | Not read | Custom terms of use, last modified 1 Apr 2026. No clear grant or ban on commercial use; it asks for a notice; the page points to a separate licence for Gemma 4 that was not read | https://gemma.ai/resources/terms/ (moved from ai.google.dev) | Read; Gemma 4 licence not read |
| Llama 3.2 3B | Not read | Could not read. The licence page redirected twice to dev.meta.ai and the helper stopped there | https://www.llama.com/llama3_2/license/ | Could not read |
| File size on disk (4-bit) for any of them | Not on the cards. Could not read | | | Could not read |

Left for `pbp18`: the 4-bit file sizes (from each model's quantisation page) and the full licence files.

## 5. Server prices

| Fact | Value | Link | How sure |
| --- | --- | --- | --- |
| Hetzner Cloud, dedicated cores (General Purpose) | From EUR 36.99 a month, excluding VAT | https://www.hetzner.com/cloud | Read |
| Hetzner Cloud, shared cores | EUR 5.49 (Regular) and EUR 5.99 (Cost-Optimized) a month, excluding VAT | same | Read |
| Hetzner GPU servers | Could not read. Not on this page | https://www.hetzner.com/dedicated-rootserver/matrix-gpu/ (not fetched) | Could not read |
| Oracle Cloud free allowance (Ampere A1) | Could not read. The page returned HTTP 403 | https://www.oracle.com/cloud/free/ | Could not read |
| GPU rental, 24 GB card, Runpod, per hour | RTX 4090: $0.89 Secure, $0.34 Community. L4: $0.69 Secure, $0.44 Community. RTX 3090: $0.50 Secure, $0.22 Community. RTX A5000: $0.27 Secure, $0.16 Community. Billed per second | https://www.runpod.io/pricing (page says updated 3 Dec 2026) | Read |

## 6. Text recognition on the phone

| Fact | Value | Link | How sure |
| --- | --- | --- | --- |
| Google ML Kit text recognition v2 | Reads Latin and four other scripts; works in real time on many devices. The page does **not** say free, on-device or give terms | https://developers.google.com/ml-kit/vision/text-recognition/v2 | Read; cost and terms not stated |
| Apple Vision text recognition | Could not read. The page came back with a title only | https://developer.apple.com/documentation/vision/vnrecognizetextrequest | Could not read |
| Expo or React Native module | Not checked | | Not read |

For `pbp80`: before building, someone must read the ML Kit iOS and Android sub-pages (not read) for "on-device" and the terms, and Apple's page in a browser.

## 7. Check of every [U] in section 6 of the build plan

Section 6 of the plan has two [U] marks: the GPU break-even, and the cost figures in 6d. The brief also asks for the facts the plan relies on (allowances, batch, models, servers, text recognition), so they are listed too.

| Plan item | Verdict | What the facts say |
| --- | --- | --- |
| GPU only pays above about 200,000 monthly users [C][U] | **Partly confirmed. Keep [U], and say "if it runs all day"** | A 24 GB card running 24 hours a day costs about $245 (4090 Community) to $641 (4090 Secure) a month. Against the ladder's $0.0035 a user, that breaks even at about 70,000 to 183,000 users. So 200,000 is the top of the range, for a card that runs all month. Rented for 8 night hours, about $82 to $214 a month, the break-even is lower. The sums are ours; prices are from the Runpod page |
| Cost per user in 6d (all [C], [U] until measured) | **Not confirmed here. Stays [U]** | This note checks prices, not use. Use per user is still the beta measure (`pbp138`) |
| $0.005 per web search [V] | Not rechecked | Outside this row's scope |
| Rung c: free small model on our own server at night | **Licence part confirmed for two models** | Qwen3-4B (apache-2.0 label) and Phi-4-mini (MIT) allow our use as far as the cards say. Gemma terms are unclear. Llama 3.2 not read. Memory need not read |
| Rung d: cheapest hosted open model, fractions of a cent | **Confirmed in order of size** | $0.05 to $0.17 per 1M input tokens at the pages read. Llama 3.1 8B price not found |
| Free allowance at a second host for tests and fallback, public text only (`pbp139`, decision 42) | **Confirmed, with a correction** | The Gemini free tier trains on our content, so public text only is needed, not just wise. The Anthropic API has no free tier. Groq free limits could not be read |
| Batch discounts for the night run | **Confirmed** | 50% at five hosts, with a 24-hour window at the three that state one; Groq allows up to 7 days |
| Phone text recognition is free (decision 44, `pbp80`) | **Not confirmed. Keep [U]** | ML Kit's page does not state cost or terms; Apple's page could not be read |
| Our own server price | **Partly confirmed** | Hetzner shared cores EUR 5.49 to 5.99; dedicated cores from EUR 36.99. The plan's server already exists ("$0"), and the Oracle free allowance could not be read |

## What could not be read

Groq free plan numbers and prices; Together batch number; Llama 3.1 8B price; Llama 3.2 licence; Gemma small size and Gemma 4 licence; 4-bit file sizes; Oracle free allowance (HTTP 403); Hetzner GPU price; Apple text recognition page; ML Kit cost and terms; Expo module. Three pages moved to new addresses (ai.google.dev to aistudio.google.com, platform.openai.com to developers.openai.com, docs.anthropic.com to platform.claude.com); the new addresses are the ones cited.
