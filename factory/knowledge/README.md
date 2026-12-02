# Plansy project brain

This folder is the project brain for Plansy. It is built from the Jenga brain template. Every agent that works in this repo reads [MAP.md](MAP.md) first.

The brain is a short summary with pointers. It never copies the repo. Each entry gives a fact and the path of its source. Where the brain and its source disagree, the source wins.

## What is in here

| File | What it holds |
| --- | --- |
| [MAP.md](MAP.md) | What Plansy is, what matters now, which source wins, where to look next. Read this first. |
| [decisions.md](decisions.md) | Index of the founder's decisions 1 to 43, one line each. |
| [rules.md](rules.md) | The rules that always hold, each with its source. |
| [people.md](people.md) | Roles only: who owns and approves what. |
| [skills/README.md](skills/README.md) | Runbooks and how-tos already in this repo. |
| [departments/](departments/) | One folder per department: owner, data class, interface. |

## How to correct the brain

Agents flag missing or wrong knowledge on their task. They never edit anything in this folder. A person approves every change.

| What you found | Where it goes |
| --- | --- |
| A fact (what the product is, how something works) | The map: [MAP.md](MAP.md) or the department's README |
| A choice the owner made | [decisions.md](decisions.md), after it is in the source register `DECISIONS.md` |
| A preference (how the owner likes things done) | [rules.md](rules.md), under Preferences |
| A method (how to do recurring work) | A skill: [skills/README.md](skills/README.md) |
| A danger (an action that must never happen unchecked) | A hard gate in code, then a line in [rules.md](rules.md) marked "gate" |

To flag a gap: write one line on your task with the file you read, what was missing or wrong, and the source that shows it. The curator proposes the fix. No rule in this brain gives an agent a new permission.

## Data class

The three classes used here (the template names them but does not define them):

| Class | Meaning |
| --- | --- |
| green | No personal data in the work. Public facts, product docs, design. |
| amber | Business facts and business contacts (venues, promoters, vendors). No private people's records. |
| red | The work touches personal data of real users: phone numbers, contacts, location, messages, reviews by a named person, consent records. |

## Limits of this brain

- Built on 2 Dec 2026 from the repo as it stood at commit `9f03198`. Later changes to `DECISIONS.md` and the rules are not here until the curator updates it.
- No client or user data is in this brain: no records, no names of real people beyond roles, no numbers, no secrets.
