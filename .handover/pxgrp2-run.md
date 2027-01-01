# pxgrp2-run: test run of a joined commit

Status: finished. One red file in the first run (2 tests); it passed when run again by itself.

Model: sonnet. Effort: low (as the brief set).
Commit run: `780db35d6b70820c984ed4bea5362dabf6fc1759`, in a detached checkout.

## What changed

This file only. No code was changed.

## Tests run

Local database stack, one machine, 4 cores. Every database had all 175 steps of `supabase/migrations`, last `20261224091000` (ranking uses its own set-up script, which applies the same steps).

```
SQL, supabase/tests, on 4 copies:  files: 87  files with problems: 0  checks: 6274  failed: 0

apps/api test/, 4 parts side by side, one fresh database each:
part 1:  Test Files  48 passed (48)              Tests  685 passed (685)
part 2:  Test Files  1 failed | 47 passed (48)   Tests  2 failed | 653 passed | 5 expected fail (660)
part 3:  Test Files  47 passed (47)              Tests  800 passed | 4 expected fail (804)
part 4:  Test Files  47 passed (47)              Tests  664 passed (664)
the red file alone, fresh database, same commit:  Test Files 1 passed (1)   Tests 23 passed (23)
the red file alone, fresh database, 7b08572ae:    Test Files 1 passed (1)   Tests 23 passed (23)

apps/api module runs, each with its own config:
ask        Test Files 21 passed (21)   Tests 212 passed (212)
takes      Test Files 11 passed (11)   Tests 155 passed (155)
seen       Test Files  2 passed (2)    Tests  20 passed (20)
whatsapp   Test Files 12 passed (12)   Tests 142 passed (142)
freshness  Test Files  2 passed (2)    Tests  20 passed (20)
editorial  Test Files  1 passed (1)    Tests   6 passed (6)
advisory   Test Files  3 passed (3)    Tests  39 passed (39)
consents   Test Files  1 passed (1)    Tests  31 passed (31)
offline    Test Files  6 passed (6)    Tests  53 passed (53)   (with a scratch database for its real-SQL tests)
apps/api typecheck: exit 0.  lint: exit 0.

services/whatsapp:   build exit 0, typecheck exit 0, Test Files 30 passed (30), Tests 917 passed (917)
packages/ranking:    database tests Test Files 11 passed (11), Tests 143 passed (143)
                     sql-tests: total 299 checks, 0 failed, 0 files with problems
apps/admin:          database tests Test Files 14 passed (14), Tests 348 passed (348); typecheck, lint, build exit 0
services/agents:     Test Files 63 passed (63), Tests 3003 passed (3003) (the cost-map files are among the 63)
apps/site:           tests 63, pass 63, fail 0; build exit 0 (0 errors, 0 warnings)
```

## Test files counted

1406 tracked test files before and 1406 after; the two lists are the same and every file is on disk.
Of these, run here: supabase/tests 87 of 87; apps/api 249 (190 in test/, 59 in module folders), all run.

## The red tests

File: `apps/api/test/guests/guest-pitch-ask.test.ts`. Red once in part 2 of the full run, green alone on both commits. So it is not red every time. It was not red on 7b08572ae in the one run there; the full set was not run on 7b08572ae.

1. `a guest asks Tilly > uses and says nothing of any member's diet, allergy, budget, start or name`
2. `a guest asks Tilly > past the guest's daily limit is 429, nothing runs, and the plan's allowance is not used`

Seen in the first message: the pattern includes `123`, and the received text holds those digits inside a random plan id. Whole messages, as printed (made-up test data):

```
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  test/guests/guest-pitch-ask.test.ts > a guest asks Tilly > uses and says nothing of any member's diet, allergy, budget, start or name
AssertionError: expected '[[{"city":"nairobi","window":"day","d…' not to match /zzplanted|vegan|123/i

- Expected:
/zzplanted|vegan|123/i

+ Received:
"[[{\"city\":\"nairobi\",\"window\":\"day\",\"date\":\"2027-01-02\",\"dayParts\":[\"sundowner\",\"evening\",\"late\"],\"where\":{\"areas\":[\"westlands\",\"milimani\",\"parklands\",\"gigiri\",\"lavington\",\"kileleshwa\",\"kilimani\",\"karura_and_muthaiga\",\"ngara\"]},\"kinds\":[\"place\"],\"categories\":[\"drinks\",\"rooftop\"],\"filters\":{},\"for\":{\"plan\":\"fb1233b8-b89a-49a7-9f6f-70a275172d70\"},\"limit\":8,\"source\":\"tilly\"},{\"limits\":{\"diet\":[],\"allergies\":[],\"noAlcohol\":false}}]]"

 ❯ test/guests/guest-pitch-ask.test.ts:333:55
    331|     expect(a.picks.map((x) => x.refId).some((id) => rooftops.includes(…
    332|     expect(JSON.stringify(a)).not.toMatch(/zzplanted|vegan|123|your ne…
    333|     expect(JSON.stringify(findThings.mock.calls)).not.toMatch(/zzplant…
       |                                                       ^
    334|     findThings.mockRestore();
    335|     expect(env.model.calls.length).toBe(calls);

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/2]⎯

 FAIL  test/guests/guest-pitch-ask.test.ts > a guest asks Tilly > past the guest's daily limit is 429, nothing runs, and the plan's allowance is not used
AssertionError: expected "findThings" to not be called at all, but actually been called 10 times

Received:

  1st findThings call:

    Array [
      Object {
        "categories": Array [
          "drinks",
          "rooftop",
        ],
        "city": "nairobi",
        "date": "2027-01-02",
        "dayParts": Array [
          "sundowner",
          "evening",
          "late",
        ],
        "filters": Object {},
        "for": Object {
          "plan": "8632b01e-ea43-44ca-a5ef-e52c864a08da",
        },
        "kinds": Array [
          "place",
        ],
        "limit": 8,
        "source": "tilly",
        "where": Object {
          "areas": Array [
            "westlands",
            "milimani",
            "parklands",
            "gigiri",
            "lavington",
            "kileleshwa",
            "kilimani",
            "karura_and_muthaiga",
            "ngara",
          ],
        },
        "window": "day",
      },
      Object {
        "avoid": undefined,
        "limits": Object {
          "ageYears": undefined,
          "allergies": Array [],
          "budgetMaxKes": undefined,
          "diet": Array [],
          "noAlcohol": false,
        },
      },
    ]

  2nd findThings call:

    Array [
      Object {
        "categories": Array [
          "drinks",
          "rooftop",
        ],
        "city": "nairobi",
        "date": "2027-01-02",
        "dayParts": Array [
          "sundowner",
          "evening",
          "late",
        ],
        "filters": Object {},
        "for": Object {
          "plan": "8632b01e-ea43-44ca-a5ef-e52c864a08da",
        },
        "kinds": Array [
          "place",
        ],
        "limit": 8,
        "source": "tilly",
        "where": Object {
          "areas": Array [
            "westlands",
            "milimani",
            "parklands",
            "gigiri",
            "lavington",
            "kileleshwa",
            "kilimani",
            "karura_and_muthaiga",
            "ngara",
          ],
        },
        "window": "day",
      },
      Object {
        "avoid": undefined,
        "limits": Object {
          "ageYears": undefined,
          "allergies": Array [],
          "budgetMaxKes": undefined,
          "diet": Array [],
          "noAlcohol": false,
        },
      },
    ]

  3rd findThings call:

    Array [
      Object {
        "categories": Array [
          "drinks",
          "rooftop",
        ],
        "city": "nairobi",
        "date": "2027-01-02",
        "dayParts": Array [
          "sundowner",
          "evening",
          "late",
        ],
        "filters": Object {},
        "for": Object {
          "plan": "8632b01e-ea43-44ca-a5ef-e52c864a08da",
        },
        "kinds": Array [
          "place",
        ],
        "limit": 8,
        "source": "tilly",
        "where": Object {
          "areas": Array [
            "westlands",
            "milimani",
            "parklands",
            "gigiri",
            "lavington",
            "kileleshwa",
            "kilimani",
            "karura_and_muthaiga",
            "ngara",
          ],
        },
        "window": "day",
      },
      Object {
        "avoid": undefined,
        "limits": Object {
          "ageYears": undefined,
          "allergies": Array [],
          "budgetMaxKes": undefined,
          "diet": Array [],
          "noAlcohol": false,
        },
      },
    ]

  4th findThings call:

    Array [
      Object {
        "categories": Array [
          "drinks",
          "rooftop",
        ],
        "city": "nairobi",
        "date": "2027-01-02",
        "dayParts": Array [
          "sundowner",
          "evening",
          "late",
        ],
        "filters": Object {},
        "for": Object {
          "plan": "8632b01e-ea43-44ca-a5ef-e52c864a08da",
        },
        "kinds": Array [
          "place",
        ],
        "limit": 8,
        "source": "tilly",
        "where": Object {
          "areas": Array [
            "westlands",
            "milimani",
            "parklands",
            "gigiri",
            "lavington",
            "kileleshwa",
            "kilimani",
            "karura_and_muthaiga",
            "ngara",
          ],
        },
        "window": "day",
      },
      Object {
        "avoid": undefined,
        "limits": Object {
          "ageYears": undefined,
          "allergies": Array [],
          "budgetMaxKes": undefined,
          "diet": Array [],
          "noAlcohol": false,
        },
      },
    ]

  5th findThings call:

    Array [
      Object {
        "categories": Array [
          "drinks",
          "rooftop",
        ],
        "city": "nairobi",
        "date": "2027-01-02",
        "dayParts": Array [
          "sundowner",
          "evening",
          "late",
        ],
        "filters": Object {},
        "for": Object {
          "plan": "8632b01e-ea43-44ca-a5ef-e52c864a08da",
        },
        "kinds": Array [
          "place",
        ],
        "limit": 8,
        "source": "tilly",
        "where": Object {
          "areas": Array [
            "westlands",
            "milimani",
            "parklands",
            "gigiri",
            "lavington",
            "kileleshwa",
            "kilimani",
            "karura_and_muthaiga",
            "ngara",
          ],
        },
        "window": "day",
      },
      Object {
        "avoid": undefined,
        "limits": Object {
          "ageYears": undefined,
          "allergies": Array [],
          "budgetMaxKes": undefined,
          "diet": Array [],
          "noAlcohol": false,
        },
      },
    ]

  6th findThings call:

    Array [
      Object {
        "categories": Array [
          "drinks",
          "rooftop",
        ],
        "city": "nairobi",
        "date": "2027-01-02",
        "dayParts": Array [
          "sundowner",
          "evening",
          "late",
        ],
        "filters": Object {},
        "for": Object {
          "plan": "8632b01e-ea43-44ca-a5ef-e52c864a08da",
        },
        "kinds": Array [
          "place",
        ],
        "limit": 8,
        "source": "tilly",
        "where": Object {
          "areas": Array [
            "westlands",
            "milimani",
            "parklands",
            "gigiri",
            "lavington",
            "kileleshwa",
            "kilimani",
            "karura_and_muthaiga",
            "ngara",
          ],
        },
        "window": "day",
      },
      Object {
        "avoid": undefined,
        "limits": Object {
          "ageYears": undefined,
          "allergies": Array [],
          "budgetMaxKes": undefined,
          "diet": Array [],
          "noAlcohol": false,
        },
      },
    ]

  7th findThings call:

    Array [
      Object {
        "categories": Array [
          "drinks",
          "rooftop",
        ],
        "city": "nairobi",
        "date": "2027-01-02",
        "dayParts": Array [
          "sundowner",
          "evening",
          "late",
        ],
        "filters": Object {},
        "for": Object {
          "plan": "8632b01e-ea43-44ca-a5ef-e52c864a08da",
        },
        "kinds": Array [
          "place",
        ],
        "limit": 8,
        "source": "tilly",
        "where": Object {
          "areas": Array [
            "westlands",
            "milimani",
            "parklands",
            "gigiri",
            "lavington",
            "kileleshwa",
            "kilimani",
            "karura_and_muthaiga",
            "ngara",
          ],
        },
        "window": "day",
      },
      Object {
        "avoid": undefined,
        "limits": Object {
          "ageYears": undefined,
          "allergies": Array [],
          "budgetMaxKes": undefined,
          "diet": Array [],
          "noAlcohol": false,
        },
      },
    ]

  8th findThings call:

    Array [
      Object {
        "categories": Array [
          "drinks",
          "rooftop",
        ],
        "city": "nairobi",
        "date": "2027-01-02",
        "dayParts": Array [
          "sundowner",
          "evening",
          "late",
        ],
        "filters": Object {},
        "for": Object {
          "plan": "8632b01e-ea43-44ca-a5ef-e52c864a08da",
        },
        "kinds": Array [
          "place",
        ],
        "limit": 8,
        "source": "tilly",
        "where": Object {
          "areas": Array [
            "westlands",
            "milimani",
            "parklands",
            "gigiri",
            "lavington",
            "kileleshwa",
            "kilimani",
            "karura_and_muthaiga",
            "ngara",
          ],
        },
        "window": "day",
      },
      Object {
        "avoid": undefined,
        "limits": Object {
          "ageYears": undefined,
          "allergies": Array [],
          "budgetMaxKes": undefined,
          "diet": Array [],
          "noAlcohol": false,
        },
      },
    ]

  9th findThings call:

    Array [
      Object {
        "categories": Array [
          "drinks",
          "rooftop",
        ],
        "city": "nairobi",
        "date": "2027-01-02",
        "dayParts": Array [
          "sundowner",
          "evening",
          "late",
        ],
        "filters": Object {},
        "for": Object {
          "plan": "8632b01e-ea43-44ca-a5ef-e52c864a08da",
        },
        "kinds": Array [
          "place",
        ],
        "limit": 8,
        "source": "tilly",
        "where": Object {
          "areas": Array [
            "westlands",
            "milimani",
            "parklands",
            "gigiri",
            "lavington",
            "kileleshwa",
            "kilimani",
            "karura_and_muthaiga",
            "ngara",
          ],
        },
        "window": "day",
      },
      Object {
        "avoid": undefined,
        "limits": Object {
          "ageYears": undefined,
          "allergies": Array [],
          "budgetMaxKes": undefined,
          "diet": Array [],
          "noAlcohol": false,
        },
      },
    ]

  10th findThings call:

    Array [
      Object {
        "categories": Array [
          "drinks",
          "rooftop",
        ],
        "city": "nairobi",
        "date": "2027-01-02",
        "dayParts": Array [
          "sundowner",
          "evening",
          "late",
        ],
        "filters": Object {},
        "for": Object {
          "plan": "8632b01e-ea43-44ca-a5ef-e52c864a08da",
        },
        "kinds": Array [
          "place",
        ],
        "limit": 8,
        "source": "tilly",
        "where": Object {
          "areas": Array [
            "westlands",
            "milimani",
            "parklands",
            "gigiri",
            "lavington",
            "kileleshwa",
            "kilimani",
            "karura_and_muthaiga",
            "ngara",
          ],
        },
        "window": "day",
      },
      Object {
        "avoid": undefined,
        "limits": Object {
          "ageYears": undefined,
          "allergies": Array [],
          "budgetMaxKes": undefined,
          "diet": Array [],
          "noAlcohol": false,
        },
      },
    ]


Number of calls: 10

 ❯ test/guests/guest-pitch-ask.test.ts:381:28
    379|       expect(err.message).toContain("tomorrow");
    380|     }
    381|     expect(findThings).not.toHaveBeenCalled();
       |                            ^
    382|     expect(search).not.toHaveBeenCalled();
    383|     findThings.mockRestore();

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/2]⎯
```

## Also seen on 7b08572ae

While setting up the older commit for the one file, `services/whatsapp` build failed there (TS6059, files under `evals/` outside `rootDir`), which also stopped the other service builds. On 780db35d6 the same build passes. The file above still ran and passed there.

## Done when

- Every count line is in this file: yes.
- Pushed: yes, with this commit.
- No test runs any more: yes.

## Known limits

- `pnpm turbo run build` could not start its child process on this machine; the packages and services were built with `pnpm -r ... run build`.
- `pnpm db:start` needed its local network made by hand first, with the same local-only setting.
- The first try at the SQL tests ran no checks: the copies could not be made while other local services held the source database. With those services stopped, all 87 files ran.
- The apps/api module runs went one after another, not side by side.
- services/agents: tests only (no separate type or lint run).
- Not run here, by the brief: apps/web, the phone app, admin and ranking tests without a database, tests/unit.
- The branch assigned to this session does not follow the branch-name rule in CLAUDE.md; it was used as assigned.

## What is left

Nothing for this run.
