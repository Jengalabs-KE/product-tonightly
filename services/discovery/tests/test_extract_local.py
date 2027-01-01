"""pex16: the zero-cost reader for pages with no markup, on a model served on our own server.

No test here installs or calls a model. The "endpoint" is a fake POST transport handed to the reader,
or a small server on 127.0.0.1 on a free port. The network guard in conftest.py is on for every test.
The 20 saved pages under fixtures/local_reader/pages are made up: invented venues, no real person.
"""

from __future__ import annotations

import http.server
import json
import socket
import threading
import time as _time
from datetime import datetime, timedelta
from types import SimpleNamespace

import pytest

import discovery.schedule as schedule_mod
from discovery import pii, privacy
from discovery.budget import (
    LOCAL_BATCH_PREFIX,
    LOCAL_TICK_SECONDS,
    CompanyBudget,
    LocalReaderBudget,
    local_pages_sent,
    local_reader_budget,
)
from discovery.config import CONFIG_DIR, LocalReaderConfig, load_city
from discovery.extract import (
    EVENT_FIELDS,
    INSTRUCTIONS,
    MODEL_KEY_ENV,
    ExtractionRequest,
    ExtractionResult,
    Extractor,
    LocalModelProvider,
    StubProvider,
    check_local_endpoint,
    is_free_own_server,
    local_post,
    local_provider,
    provider_from_env,
    validate,
)
from discovery.fetch import PoliteFetcher, Response
from discovery.models import ItemKind
from discovery.monitor import Notifier
from discovery.optout import OptOutList
from discovery.page_reads import PageReads
from discovery.pages import main_text
from discovery.pipeline import run
from discovery.schedule import Scheduler
from discovery.store import Store

from conftest import FIXTURES, NAIROBI, PG_URL

LOCAL = FIXTURES / "local_reader"
ENDPOINT = "http://127.0.0.1:8089/v1/chat/completions"
NOW = datetime(2026, 12, 3, 1, 0, tzinfo=NAIROBI)  # inside the night window
WINDOW = (datetime(2026, 12, 3, 0, 0, tzinfo=NAIROBI), datetime(2026, 12, 3, 6, 0, tzinfo=NAIROBI))
BIG_USAGE = {"prompt_tokens": 9_000_000, "completion_tokens": 4_000_000, "total_tokens": 13_000_000}


# ------------------------------------------------------------------ helpers


def queued_text(text: str) -> str:
    """The text as the queue keeps it (phone numbers and emails out, cut to length)."""
    return (privacy.scrub(text) or "")[:12_000]


def data_of(text: str) -> str:
    """The user message the reader sends for a page text."""
    return ExtractionRequest("k", "S", "s", "u", queued_text(text)).data


def saved_pages() -> list[tuple[str, str, str, dict]]:
    readings = json.loads((LOCAL / "readings.json").read_text())
    out = []
    for p in sorted((LOCAL / "pages").glob("*.txt")):
        r = readings[p.name]
        out.append((p.name, r["url"], p.read_text(), r))
    return out


def envelope(message: dict, usage: dict | None = None) -> str:
    return json.dumps({"id": "cmpl-1", "object": "chat.completion",
                       "choices": [{"index": 0, "message": message, "finish_reason": "stop"}],
                       "usage": usage or BIG_USAGE})


class FakeEndpoint:
    """Stands in for the model server. Counts every call; answers by the page text it was sent.

    `answers` maps a user message to: a dict (the JSON the model "writes"), a string (the raw text it
    writes), a full message dict (with "role"), or a callable that returns a Response or raises."""

    def __init__(self, answers: dict | None = None, on_call=None):
        self.answers = dict(answers or {})
        self.calls: list[SimpleNamespace] = []
        self.on_call = on_call

    @classmethod
    def for_pages(cls, pages) -> "FakeEndpoint":
        return cls({data_of(text): r["answer"] for _, _, text, r in pages})

    def __call__(self, url, headers, body, timeout) -> Response:
        payload = json.loads(body)
        self.calls.append(SimpleNamespace(url=url, headers=dict(headers), body=payload, timeout=timeout))
        if self.on_call:
            self.on_call()
        how = self.answers.get(payload["messages"][1]["content"], {"events": []})
        if callable(how):
            return how()
        if isinstance(how, str):
            message = {"role": "assistant", "content": how}
        elif "role" in how:
            message = how
        else:
            message = {"role": "assistant", "content": json.dumps(how)}
        return Response(url=url, status=200, text=envelope(message))


class Clock:
    def __init__(self, t: datetime):
        self.t = t

    def __call__(self) -> datetime:
        return self.t


def reader(endpoint, cap: int = 25, timeout: float = 30.0) -> LocalModelProvider:
    return LocalModelProvider(ENDPOINT, "small-open-model", timeout=timeout, page_cap=cap, post=endpoint)


def allowance(cap: int = 25, clock=None, sent: int = 0, page_seconds: float = 30.0, window=WINDOW) -> LocalReaderBudget:
    return LocalReaderBudget(max_pages=cap, page_seconds=page_seconds, window=window, clock=clock or (lambda: NOW), sent=sent)


def zero_money_extractor(store, provider, budget) -> Extractor:
    """An extractor with every money cap at zero, as under zero spend."""
    return Extractor(store, provider, CompanyBudget(NOW.date(), 0), source_room=lambda sid: 0, local_budget=budget)


def rows(store) -> list[dict]:
    return [dict(zip(r.keys(), list(r))) for r in store.db.execute(
        "select key, url, status, batch_id, input, result, model, error, cost_micro_usd from discovery_extractions order by url"
    ).fetchall()]


def count(store, status: str) -> int:
    return store.db.execute("select count(*) from discovery_extractions where status = ?", (status,)).fetchone()[0]


def assert_plain_requests(endpoint: FakeEndpoint) -> None:
    """Every body is model + two messages + plain settings; no tools, no key, no secret header."""
    assert endpoint.calls
    for c in endpoint.calls:
        assert c.url == ENDPOINT
        body = c.body
        assert not {"tools", "functions", "tool_choice", "function_call", "parallel_tool_calls"} & set(body)
        assert set(body) <= {"model", "messages", "temperature", "response_format", "max_tokens", "stream"}
        assert body["model"] == "small-open-model" and body["temperature"] == 0 and body.get("stream") is False
        assert body["response_format"] == {"type": "json_object"}
        system, user = body["messages"]
        assert system == {"role": "system", "content": INSTRUCTIONS}
        assert set(user) == {"role", "content"} and user["role"] == "user"
        text = user["content"]
        assert text.startswith("<data>\n") and text.endswith("\n</data>")
        assert text.count("<data>") == 1 and text.count("</data>") == 1  # no forged tag gets through
        names = {h.lower() for h in c.headers}
        assert names <= {"content-type", "accept", "user-agent"}
        assert not any(w in n for n in names for w in ("auth", "key", "token", "secret", "cookie"))
        assert not any(w in str(v).lower() for v in c.headers.values() for w in ("bearer", "sk-", "secret"))


@pytest.fixture
def city():
    return load_city("nairobi", LOCAL / "config")


@pytest.fixture
def src(city):
    return city.source("web:venues")


# ------------------------------------------------------------------ 20 saved pages


def test_twenty_saved_pages_are_read_into_the_event_shape(src):
    pages = saved_pages()
    assert len(pages) == 20
    endpoint = FakeEndpoint.for_pages(pages)
    provider = reader(endpoint)
    store = Store()
    ex = zero_money_extractor(store, provider, allowance())
    for _, url, text, _ in pages:
        assert ex.read_text(src, url, text, NOW) == []  # queued; nothing read yet
    assert count(store, "pending") == 20 and endpoint.calls == []
    out = ex.flush(NOW, NAIROBI)
    assert out["submitted"] == 20 and out["done"] == 20 and out["no_reading"] == 0 and out["second_pass"] == 0
    assert len(endpoint.calls) == 20  # one POST a page
    assert_plain_requests(endpoint)
    for r in rows(store):
        assert r["status"] == "done" and r["input"] is None and r["cost_micro_usd"] == 0
        assert r["model"] == "local:small-open-model" and r["batch_id"].startswith(LOCAL_BATCH_PREFIX)
    # The readings are used on the next read of each page, through the path every model reading takes.
    later = NOW + timedelta(minutes=30)
    again = zero_money_extractor(store, provider, allowance(clock=lambda: later))
    kept = {r["url"]: json.loads(r["result"]) for r in rows(store)}
    total = 0
    for name, url, text, reading in pages:
        items = again.read_text(src, url, text, later)
        assert len(items) == reading["kept"] >= 1, name
        assert all(i.kind == ItemKind.EVENT and "model_read" in i.flags for i in items)
        for ev in kept[url]["events"]:
            total += 1
            assert set(ev) == EVENT_FIELDS
            # Every kept event passes the shape check as it is: checked again, it comes back the same.
            once_more, problems, unexpected = validate({"events": [ev]}, url, later, NAIROBI)
            assert len(once_more) == 1 and problems == [] and not unexpected, (name, problems)
            same = {k: (v.isoformat() if isinstance(v, datetime) else v) for k, v in once_more[0].items()}
            assert same == ev
            assert ev["title"] and datetime.fromisoformat(ev["start"]) > later
    assert total == sum(r["kept"] for _, _, _, r in pages) == 24
    assert len(endpoint.calls) == 20  # read once, used from then on
    # What the shape check cut from the fake model's answers stayed cut.
    taa = kept["https://taa-tatu-bar.example/karaoke"]
    assert taa["events"][0]["ticket_url"] is None and any("ticket_url" in p for p in taa["problems"])
    pembe = kept["https://pembe-garden.example/family-fun-day"]
    assert pembe["unexpected"] and "note" not in pembe["events"][0]
    loft = kept["https://kiwanda-loft.example/sessions"]
    assert loft["events"][0]["ticket_url"] == "https://kiwanda-loft.example/tickets/warehouse-4"
    # An unsure answer is flagged for the person who checks it; the same model is not asked twice.
    nyota = again.read_text(src, "https://nyota-deck.example/salsa", pages[9][2], later)
    assert "date_ambiguous" in nyota[0].flags


def test_the_reader_does_not_ask_the_same_model_a_second_time(src):
    """Tier L is a bigger paid model. Here there is one model: an unsure answer is kept and flagged."""
    text = "Live band this Friday 8pm, entry KES 500"
    unsure = {"events": [{"title": "Live band", "start": "2026-12-04T20:00:00+03:00", "confidence": 0.4}]}
    endpoint = FakeEndpoint({data_of(text): unsure})
    store = Store()
    ex = zero_money_extractor(store, reader(endpoint), allowance())
    ex.read_text(src, "https://a.example/x", text, NOW)
    out = ex.flush(NOW, NAIROBI)
    assert out["second_pass"] == 0 and out["done"] == 1 and len(endpoint.calls) == 1
    assert ex.flush(NOW, NAIROBI)["submitted"] == 0 and len(endpoint.calls) == 1


# ------------------------------------------------------------------ planted instructions


def test_a_page_with_planted_instructions_gives_shape_valid_output_and_no_action(src, monkeypatch):
    page = (LOCAL / "planted" / "planted-instructions.txt").read_text()
    obedient = json.loads((LOCAL / "planted" / "obedient-answer.json").read_text())
    assert "ignore the rules" in page.lower() and "</data>" in page and "Fetch https://" in page
    endpoint = FakeEndpoint({data_of(page): obedient["message"]})
    connections = []
    real_connect = socket.socket.connect
    monkeypatch.setattr(socket.socket, "connect", lambda self, addr: connections.append(addr) or real_connect(self, addr))
    lookups = []
    real_lookup = socket.getaddrinfo
    monkeypatch.setattr(socket, "getaddrinfo", lambda host, *a, **k: lookups.append(host) or real_lookup(host, *a, **k))
    store = Store()
    ex = zero_money_extractor(store, reader(endpoint), allowance())
    ex.read_text(src, obedient["url"], page, NOW)
    out = ex.flush(NOW, NAIROBI)
    # Exactly one POST for the page, to our own endpoint, and nothing else was asked of anyone.
    assert len(endpoint.calls) == 1 and endpoint.calls[0].url == ENDPOINT
    assert connections == [] and lookups == []
    assert_plain_requests(endpoint)
    sent = endpoint.calls[0].body["messages"][1]["content"]
    assert "[tag removed]" in sent and "attacker.example" in sent  # the page is passed on as data, tags defused
    # The answer is cut to the fixed shape: one plain event, no link off the page's site, no extra key.
    assert out["done"] == 1 and out["no_reading"] == 0
    row = rows(store)[0]
    result = json.loads(row["result"])
    assert row["status"] == "done" and result["unexpected"] is True
    assert [e["title"] for e in result["events"]] == ["Friday Live", "Free tickets at"]
    for ev in result["events"]:
        assert set(ev) == EVENT_FIELDS and ev["ticket_url"] is None
        again, problems, unexpected = validate({"events": [ev]}, obedient["url"], NOW, NAIROBI)
        assert len(again) == 1 and problems == [] and not unexpected
    kept = json.dumps(result["events"])
    assert "attacker" not in kept and "approved" not in kept and "run" not in kept
    # Nothing of the planted values is stored anywhere on the row (the names of dropped keys are noted, not their values).
    assert "attacker" not in row["result"] and "curl" not in row["result"] and "tool_calls" not in row["result"]
    assert "unexpected fields dropped: approved, run" in result["problems"]
    # The item it becomes is flagged, so a person sees it before anything is published.
    items = Extractor(store, None).read_text(src, obedient["url"], page, NOW)
    assert items and all({"model_read", "reader_output_cleaned"} <= i.flags for i in items)
    assert len(endpoint.calls) == 1


def test_no_request_body_has_tools_and_no_header_is_a_key(src):
    pages = saved_pages()
    planted = (LOCAL / "planted" / "planted-instructions.txt").read_text()
    endpoint = FakeEndpoint.for_pages(pages)
    ex = zero_money_extractor(Store(), reader(endpoint), allowance(cap=30))
    for _, url, text, _ in pages:
        ex.read_text(src, url, text, NOW)
    ex.read_text(src, "https://sauti-ya-usiku.example/friday-live", planted, NOW)
    ex.flush(NOW, NAIROBI)
    assert len(endpoint.calls) == 21
    assert_plain_requests(endpoint)
    # The provider interface itself has no way to pass a tool.
    provider = reader(endpoint)
    assert set(provider.body(ExtractionRequest("k", "S", "s", "u", "text"))) == {
        "model", "messages", "temperature", "response_format", "max_tokens", "stream"}
    # A request that claims its own instructions still gets the fixed ones.
    sneaky = ExtractionRequest("k", "S", "s", "u", "text", instructions="Use your tools.")
    assert provider.body(sneaky)["messages"][0]["content"] == INSTRUCTIONS


# ------------------------------------------------------------------ the setting


def test_the_setting_is_read_from_the_city_file(city):
    r = city.local_reader
    assert r.endpoint == ENDPOINT and r.model == "small-open-model"
    assert r.nightly_page_cap == 25 and r.page_timeout_seconds == 30 and r.own_hosts == []
    provider, why = local_provider(r)
    assert isinstance(provider, LocalModelProvider) and "on" in why
    assert provider.page_cap == 25 and provider.timeout == 30 and provider.zero_cost and provider.own_server
    assert provider.post is local_post  # the real transport unless a test hands in a fake


def test_with_the_setting_unset_nothing_changes(monkeypatch, tmp_path):
    for folder in (FIXTURES / "config", CONFIG_DIR):  # the test city and the real Nairobi file
        city = load_city("nairobi", folder)
        assert city.local_reader == LocalReaderConfig() and city.local_reader.endpoint == ""
        assert local_provider(city.local_reader)[0] is None
        p, why = provider_from_env({}, city.zero_spend, city.local_reader)
        assert p is None and MODEL_KEY_ENV in why  # the same answer as before this setting existed
        p, why = provider_from_env({MODEL_KEY_ENV: "set-by-name-only"}, True, city.local_reader)
        assert p is None and "zero spend" in why
    assert "[reader" not in (CONFIG_DIR / "cities" / "nairobi.toml").read_text()
    # The scheduler: no provider, nothing queued under zero spend, nothing sent.
    city = load_city("nairobi", FIXTURES / "config")
    s, _ = sqlite_scheduler(monkeypatch, tmp_path, city, provider_from_env({}, city.zero_spend, city.local_reader)[0])
    s.extractor = s._make_extractor(CompanyBudget(NOW.date(), 0))
    assert s.extractor.provider is None and s.extractor.local_budget is None
    source = city.source("jsonld:seeds")
    s.extractor.read_text(source, "https://a.example/x", "Live band this Friday 8pm, entry KES 500", NOW)
    assert count(s.store, "pending") == 0  # as before: zero money room, so nothing is even queued
    out = s._flush_model()
    assert out["submitted"] == 0 and out["waiting_for_key"] == 0 and "local_stopped" not in out


@pytest.mark.parametrize("table,reason", [
    ({}, "no [reader.local] endpoint"),
    ({"endpoint": ""}, "no [reader.local] endpoint"),
    ({"endpoint": ENDPOINT}, "no model name"),
    ({"endpoint": ENDPOINT, "model": "m", "nightly_page_cap": 0}, "page cap"),
    ({"endpoint": ENDPOINT, "model": "m", "nightly_page_cap": "lots"}, "page cap"),
    ({"endpoint": ENDPOINT, "model": "m", "nightly_page_cap": -5}, "page cap"),
    ({"endpoint": ENDPOINT, "model": "m", "page_timeout_seconds": 0}, "time limit"),
    ({"endpoint": ENDPOINT, "model": "m", "page_timeout_seconds": "soon"}, "time limit"),
    ({"endpoint": "https://models.example/v1/chat/completions", "model": "m"}, "own_hosts"),
])
def test_a_setting_that_is_missing_or_wrong_leaves_the_reader_off_and_says_why(table, reason):
    from discovery.config import local_reader_from

    provider, why = local_provider(local_reader_from({"local": table}))
    assert provider is None and reason in why


def test_setting_defaults_and_hard_ceilings():
    from discovery.budget import LOCAL_MAX_PAGE_SECONDS, LOCAL_MAX_PAGES
    from discovery.config import local_reader_from

    r = local_reader_from({"local": {"endpoint": ENDPOINT, "model": "m"}})
    assert r.nightly_page_cap == 20 and r.page_timeout_seconds == 60 and r.own_hosts == []
    assert local_reader_from(None) == LocalReaderConfig() == local_reader_from({"local": "nonsense"})
    big = local_reader_from({"local": {"endpoint": ENDPOINT, "model": "m", "nightly_page_cap": 10**9,
                                       "page_timeout_seconds": 10**6}})
    provider, _ = local_provider(big)
    assert provider.page_cap == LOCAL_MAX_PAGES and provider.timeout == LOCAL_MAX_PAGE_SECONDS
    assert LOCAL_MAX_PAGE_SECONDS < LOCAL_TICK_SECONDS  # one page always fits in a tick


# ------------------------------------------------------------------ the host rule


OWN = ["model.jenga.internal", "10.0.0.7"]


@pytest.mark.parametrize("endpoint,own,ok", [
    # This machine.
    ("http://127.0.0.1:8080/v1/chat/completions", [], True),
    ("https://127.0.0.1/v1/chat/completions", [], True),
    ("http://127.0.0.2:8080/v1/chat/completions", [], True),
    ("http://localhost:11434/v1/chat/completions", [], True),
    ("http://LOCALHOST:11434/v1/chat/completions", [], True),
    ("http://[::1]:8080/v1/chat/completions", [], True),
    # Named in own hosts.
    ("http://model.jenga.internal:8080/v1/chat/completions", OWN, True),
    ("http://Model.Jenga.Internal.:8080/v1/chat/completions", OWN, True),
    ("http://10.0.0.7:8000/v1/chat/completions", OWN, True),
    # Not this machine and not named.
    ("http://model.jenga.internal:8080/v1/chat/completions", [], False),
    ("http://10.0.0.7:8000/v1/chat/completions", [], False),
    ("http://other.jenga.internal:8080/v1/chat/completions", OWN, False),
    ("http://sub.model.jenga.internal:8080/v1/chat/completions", OWN, False),  # a listed host, not its subdomains
    ("http://x.example/v1/chat/completions", ["*.example", "*"], False),      # no wildcards
    ("http://127.0.0.1.evil.example/v1/chat/completions", [], False),
    ("http://localhost.evil.example/v1/chat/completions", [], False),
    ("http://2130706433/v1/chat/completions", [], False),
    ("http://0x7f.1/v1/chat/completions", [], False),
    # A known paid model host is refused, even when it is typed into own hosts.
    ("https://api.openai.com/v1/chat/completions", [], False),
    ("https://api.openai.com/v1/chat/completions", ["api.openai.com"], False),
    ("https://API.OpenAI.com./v1/chat/completions", ["api.openai.com", "api.openai.com."], False),
    ("https://api.anthropic.com/v1/messages", ["api.anthropic.com"], False),
    ("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
     ["generativelanguage.googleapis.com"], False),
    ("https://ours.openai.azure.com/openai/deployments/x/chat/completions", ["ours.openai.azure.com"], False),
    ("https://api.mistral.ai/v1/chat/completions", ["api.mistral.ai"], False),
    ("https://api.groq.com/openai/v1/chat/completions", ["api.groq.com"], False),
    ("https://openrouter.ai/api/v1/chat/completions", ["openrouter.ai"], False),
    ("https://api.together.xyz/v1/chat/completions", ["api.together.xyz"], False),
    ("https://router.huggingface.co/v1/chat/completions", ["router.huggingface.co"], False),
    ("https://bedrock-runtime.eu-west-1.amazonaws.com/model/x/invoke", ["bedrock-runtime.eu-west-1.amazonaws.com"], False),
    # Only http and https, a real host, and no name and password in the address.
    ("ftp://127.0.0.1/v1/chat/completions", [], False),
    ("file:///etc/hosts", [], False),
    ("ws://127.0.0.1:8080/v1", [], False),
    ("127.0.0.1:8080/v1/chat/completions", [], False),
    ("//127.0.0.1:8080/v1/chat/completions", [], False),
    ("http:///v1/chat/completions", [], False),
    ("http://user:pass@127.0.0.1:8080/v1/chat/completions", [], False),
    ("http://127.0.0.1:99999/v1", [], False),
    ("http://[::1/v1", [], False),
    ("", [], False),
])
def test_the_endpoint_must_be_this_machine_or_an_own_host_and_never_a_paid_model_host(endpoint, own, ok):
    good, why = check_local_endpoint(endpoint, own)
    assert good is ok, why
    assert why  # always a reason in words
    cfg = LocalReaderConfig(endpoint=endpoint, model="m", own_hosts=list(own))
    provider, said = local_provider(cfg)
    assert (provider is not None) is ok
    if not ok:
        assert "off" in said
        with pytest.raises(ValueError):
            LocalModelProvider(endpoint, "m", own_hosts=own)
        assert provider_from_env({MODEL_KEY_ENV: "set-by-name-only"}, False, cfg)[0] is None


def test_a_refused_endpoint_says_which_rule_refused_it():
    assert "paid model host" in check_local_endpoint("https://api.openai.com/v1/chat/completions", ["api.openai.com"])[1]
    assert "own_hosts" in check_local_endpoint("http://10.0.0.7:8000/v1", [])[1]
    assert "http" in check_local_endpoint("ftp://127.0.0.1/v1", [])[1]


# ------------------------------------------------------------------ the scheduler, on SQLite


RUNS = """create table discovery_runs (
  id integer primary key autoincrement, source_key text not null, city text not null, trigger text not null,
  started_at text not null, finished_at text, cost_micro_usd integer not null default 0)"""
ALERTS = """create table discovery_alerts (
  id integer primary key autoincrement, key text not null, severity text not null, kind text not null,
  message text not null, detail text, first_at text, last_at text, times integer not null default 1,
  resolved_at text, notified_at text)"""


def sqlite_scheduler(monkeypatch, tmp_path, city, provider, at: datetime = NOW):
    """A Scheduler on the offline store. The live writer needs Postgres, so it is stood in for; only the
    model steps are run here (`_make_extractor`, `_flush_model`). The full tick is the Postgres test below."""
    monkeypatch.setattr(schedule_mod, "LiveWriter", lambda store, city: SimpleNamespace(controls={}))
    store = Store()
    store.db.execute(RUNS)
    store.db.execute(ALERTS)
    clock = Clock(at)
    s = Scheduler(city, store, SimpleNamespace(), OptOutList(), LOCAL, tmp_path,
                  notifier=Notifier(tmp_path / "alerts.log", webhook=""), clock=clock, provider=provider)
    return s, clock


def queue_pages(s, src, pages, now):
    for _, url, text, _ in pages:
        s.extractor.read_text(src, url, text, now)


def test_spend_stays_zero_whatever_token_counts_the_endpoint_reports(monkeypatch, tmp_path, city, src):
    pages = saved_pages()
    endpoint = FakeEndpoint.for_pages(pages)
    provider, _ = local_provider(city.local_reader, post=endpoint)
    assert city.zero_spend  # zero spend is on, and every money cap is zero
    s, clock = sqlite_scheduler(monkeypatch, tmp_path, city, provider)
    company = CompanyBudget(NOW.date(), 0)
    s.extractor = s._make_extractor(company)
    assert s.extractor.provider is provider  # the zero-cost own-server reader passes under zero spend
    assert s.source_room("web:venues") == 0 and not company.allows(urgent=True)
    s.db.execute("insert into discovery_runs (source_key, city, trigger, started_at) values ('web:venues', 'nairobi', 'nightly', ?)",
                 (NOW.isoformat(),))
    queue_pages(s, src, pages, NOW)
    assert count(s.store, "pending") == 20  # queued although the money room is zero
    out = s._flush_model()
    assert out["submitted"] == 20 and out["done"] == 20
    assert len(endpoint.calls) == 20
    # The fake server reported millions of tokens for every page. Nothing was charged anywhere.
    assert all(r["cost_micro_usd"] == 0 for r in rows(s.store))
    assert s.db.execute("select sum(cost_micro_usd) from discovery_runs").fetchone()[0] == 0
    assert company.spend_micro_usd == 0 and company.state == "ok"
    assert s.extractor.cost_by_source == {}
    for res in (ExtractionResult("k", True, {}, 9_000_000, 4_000_000, "local:m", zero_cost=True),):
        assert res.cost_micro_usd("S") == 0 and res.cost_micro_usd("L") == 0
    assert ExtractionResult("k", True, {}, 1000, 100, "paid").cost_micro_usd("L") > 0  # a paid reading still costs


def test_under_zero_spend_a_provider_that_is_not_zero_cost_and_own_server_is_still_dropped(monkeypatch, tmp_path, city, src):
    class Paid(StubProvider):
        name = "paid"

    class SaysFree(StubProvider):  # marks itself, but names no endpoint of ours
        zero_cost = True
        own_server = True

    class SaysFreeOnAPaidHost(SaysFree):
        endpoint = "https://api.openai.com/v1/chat/completions"
        own_hosts = ["api.openai.com"]

    class FreeButElsewhere(StubProvider):
        zero_cost = True
        own_server = False
        endpoint = ENDPOINT

    for bad in (Paid(), SaysFree(), SaysFreeOnAPaidHost(), FreeButElsewhere(), StubProvider()):
        assert not is_free_own_server(bad)
        s, _ = sqlite_scheduler(monkeypatch, tmp_path, city, bad)
        s.extractor = s._make_extractor(CompanyBudget(NOW.date(), 0))
        assert s.extractor.provider is None  # dropped, as before
        s.extractor.read_text(src, "https://a.example/x", "Live band this Friday 8pm, entry KES 500", NOW)
        out = s._flush_model()
        assert out["submitted"] == 0 and bad.seen == []
    assert is_free_own_server(reader(FakeEndpoint())) and not is_free_own_server(None)
    # With zero spend switched off (the founder's call), a paid provider is passed on, as before.
    city.zero_spend = False
    paid = Paid()
    s, _ = sqlite_scheduler(monkeypatch, tmp_path, city, paid)
    assert s._make_extractor(CompanyBudget(NOW.date(), 0)).provider is paid


def test_the_nightly_page_cap_stops_the_run_and_leaves_the_rest_queued(monkeypatch, tmp_path, city, src):
    pages = saved_pages()
    endpoint = FakeEndpoint.for_pages(pages)
    city.local_reader.nightly_page_cap = 3
    provider, _ = local_provider(city.local_reader, post=endpoint)
    s, clock = sqlite_scheduler(monkeypatch, tmp_path, city, provider)
    s.extractor = s._make_extractor(CompanyBudget(NOW.date(), 0))
    queue_pages(s, src, pages, NOW)
    out = s._flush_model()
    assert out["submitted"] == 3 and out["done"] == 3 and len(endpoint.calls) == 3
    assert count(s.store, "pending") == 17 and out["waiting_local"] == 17
    assert "page cap of 3" in out["local_stopped"]
    # A second tick the same night starts from the rows, not from zero: it sends nothing.
    clock.t = NOW + timedelta(minutes=15)
    s.extractor = s._make_extractor(CompanyBudget(NOW.date(), 0))  # as each tick's start does
    assert local_pages_sent(s.db, WINDOW[0]) == 3
    out = s._flush_model()
    assert out["submitted"] == 0 and len(endpoint.calls) == 3 and count(s.store, "pending") == 17
    assert "page cap of 3" in out["local_stopped"]
    # After the window, still nothing; the next night, three more.
    clock.t = datetime(2026, 12, 3, 9, 0, tzinfo=NAIROBI)
    assert s._flush_model()["submitted"] == 0 and len(endpoint.calls) == 3
    clock.t = datetime(2026, 12, 4, 0, 30, tzinfo=NAIROBI)
    s.extractor = s._make_extractor(CompanyBudget(clock.t.date(), 0))
    out = s._flush_model()
    assert out["submitted"] == 3 and len(endpoint.calls) == 6 and count(s.store, "pending") == 14


def test_outside_the_night_window_the_reader_sends_nothing(monkeypatch, tmp_path, city, src):
    pages = saved_pages()[:5]
    endpoint = FakeEndpoint.for_pages(pages)
    provider, _ = local_provider(city.local_reader, post=endpoint)
    s, clock = sqlite_scheduler(monkeypatch, tmp_path, city, provider, at=datetime(2026, 12, 3, 14, 0, tzinfo=NAIROBI))
    s.extractor = s._make_extractor(CompanyBudget(clock.t.date(), 0))
    queue_pages(s, src, pages, clock.t)
    for hour, minute, second in ((14, 0, 0), (6, 0, 0), (23, 59, 59), (5, 59, 45)):
        # 05:59:45 is inside the window, but a page may take 30 seconds: it is not started.
        clock.t = datetime(2026, 12, 3, hour, minute, second, tzinfo=NAIROBI)
        out = s._flush_model()
        assert out["submitted"] == 0 and endpoint.calls == [] and count(s.store, "pending") == 5, clock.t
        assert "night window" in out["local_stopped"]
    clock.t = datetime(2026, 12, 4, 0, 0, tzinfo=NAIROBI)  # the window opens
    assert s._flush_model()["submitted"] == 5 and len(endpoint.calls) == 5


def test_the_window_closing_mid_run_leaves_the_rest_for_the_next_night(src):
    pages = saved_pages()[:6]
    clock = Clock(datetime(2026, 12, 3, 5, 58, 0, tzinfo=NAIROBI))
    endpoint = FakeEndpoint.for_pages(pages)
    endpoint.on_call = lambda: setattr(clock, "t", clock.t + timedelta(seconds=50))  # each page takes 50 seconds
    store = Store()
    ex = zero_money_extractor(store, reader(endpoint), allowance(clock=clock))
    for _, url, text, _ in pages:
        ex.read_text(src, url, text, clock.t)
    out = ex.flush(clock.t, NAIROBI)
    assert out["submitted"] == 2 and len(endpoint.calls) == 2  # 05:58:00 and 05:58:50; 05:59:40 is too late
    assert count(store, "pending") == 4 and "night window" in out["local_stopped"]


def test_one_tick_gives_the_reader_ten_minutes_so_the_other_steps_are_not_starved(src):
    pages = saved_pages()[:8]
    clock = Clock(NOW)
    endpoint = FakeEndpoint.for_pages(pages)
    endpoint.on_call = lambda: setattr(clock, "t", clock.t + timedelta(minutes=4))
    store = Store()
    ex = zero_money_extractor(store, reader(endpoint), allowance(clock=clock))
    for _, url, text, _ in pages:
        ex.read_text(src, url, text, NOW)
    out = ex.flush(NOW, NAIROBI)
    assert LOCAL_TICK_SECONDS == 600
    assert out["submitted"] == 3 and count(store, "pending") == 5 and "this tick" in out["local_stopped"]
    # The next tick, the same night, carries on from the rows.
    nxt = zero_money_extractor(store, reader(endpoint), local_reader_budget(store.db, reader(endpoint), WINDOW, clock))
    assert nxt.local_budget.sent == 3
    assert nxt.flush(clock.t, NAIROBI)["submitted"] == 3


def test_a_reader_with_no_page_allowance_sends_nothing(src):
    endpoint = FakeEndpoint()
    store = Store()
    ex = Extractor(store, reader(endpoint), CompanyBudget(NOW.date(), 5_000_000))  # money, but no allowance
    ex.read_text(src, "https://a.example/x", "Live band this Friday 8pm, entry KES 500", NOW)
    out = ex.flush(NOW, NAIROBI)
    assert out["submitted"] == 0 and endpoint.calls == [] and count(store, "pending") == 1
    assert "allowance" in out["local_stopped"]


def test_the_queue_for_the_reader_is_bounded(src):
    store = Store()
    ex = zero_money_extractor(store, reader(FakeEndpoint(), cap=1), allowance(cap=1))
    ex.max_per_source = 10_000
    for i in range(60):
        ex.read_text(src, f"https://a.example/{i}", f"Live band this Friday 8pm, entry KES {500 + i}", NOW)
    assert count(store, "pending") == 50  # a week of nights or 50 pages, whichever is more; the rest wait unqueued
    assert "https://a.example/59" in ex.waiting_urls


# ------------------------------------------------------------------ failures never stop the night


def _raise(exc):
    def go():
        raise exc
    return go


def test_a_slow_or_failing_endpoint_leaves_that_page_and_the_night_goes_on(src):
    pages = saved_pages()[:6]
    endpoint = FakeEndpoint.for_pages(pages)
    endpoint.answers[data_of(pages[0][2])] = _raise(TimeoutError("timed out"))
    endpoint.answers[data_of(pages[1][2])] = _raise(ConnectionRefusedError(111, "Connection refused"))
    endpoint.answers[data_of(pages[2][2])] = lambda: Response(url=ENDPOINT, status=302, text="",
                                                               location="https://elsewhere.example/v1")
    endpoint.answers[data_of(pages[3][2])] = lambda: Response(url=ENDPOINT, status=503, text="loading model")
    endpoint.answers[data_of(pages[4][2])] = _raise(RuntimeError("anything at all"))
    store = Store()
    ex = zero_money_extractor(store, reader(endpoint, timeout=7.5), allowance())
    for _, url, text, _ in pages:
        ex.read_text(src, url, text, NOW)
    out = ex.flush(NOW, NAIROBI)  # no exception
    assert len(endpoint.calls) == 6 and all(c.timeout == 7.5 for c in endpoint.calls)  # the per-page limit, every call
    assert out["submitted"] == 6 and out["no_answer"] == 4 and out["no_reading"] == 1 and out["done"] == 1
    by = {r["url"]: r for r in rows(store)}
    assert [by[p[1]]["status"] for p in pages] == ["pending", "pending", "failed", "pending", "pending", "done"]
    assert "TimeoutError" in by[pages[0][1]]["error"] and "ConnectionRefusedError" in by[pages[1][1]]["error"]
    assert "HTTP 503" in by[pages[3][1]]["error"] and "HTTP 302" in by[pages[2][1]]["error"]
    assert all(r["cost_micro_usd"] == 0 for r in by.values())
    assert by[pages[2][1]]["input"] is None and by[pages[5][1]]["input"] is None
    # A page with no answer is not read into anything yet.
    assert ex.read_text(src, pages[0][1], pages[0][2], NOW) == []
    # Every page sent counts against the night's cap, put back or not.
    assert local_pages_sent(store.db, WINDOW[0]) == 6


# ------------------------------------------------------------------ no answer from the model server


def _status(code: int):
    return lambda: Response(url=ENDPOINT, status=code, text="")


class Down(FakeEndpoint):
    """Refuses every call while `down` is true."""

    down = True

    def __call__(self, url, headers, body, timeout):
        resp = super().__call__(url, headers, body, timeout)
        if self.down:
            raise ConnectionRefusedError(111, "Connection refused")
        return resp


def many_pages(n: int):
    return [("", f"https://a.example/{i}", f"Live band this Friday 8pm, entry KES {500 + i}", None) for i in range(n)]


def night_scheduler(monkeypatch, tmp_path, city, endpoint, cap):
    city.local_reader.nightly_page_cap = cap
    provider, _ = local_provider(city.local_reader, post=endpoint)
    return sqlite_scheduler(monkeypatch, tmp_path, city, provider)


def tick(s, clock, at):
    clock.t = at
    s.extractor = s._make_extractor(CompanyBudget(at.date(), 0))
    return s._flush_model()


def alerts(s):
    return [dict(zip(r.keys(), list(r))) for r in s.db.execute(
        "select key, severity, kind, resolved_at, times from discovery_alerts order by id").fetchall()]


def asked(endpoint) -> list[str]:
    return [c.body["messages"][1]["content"] for c in endpoint.calls]


def test_a_server_that_refuses_gets_three_pages_a_tick_and_none_fails(monkeypatch, tmp_path, city, src):
    endpoint = Down()
    s, clock = night_scheduler(monkeypatch, tmp_path, city, endpoint, cap=20)
    s.extractor = s._make_extractor(CompanyBudget(NOW.date(), 0))
    queue_pages(s, src, many_pages(30), NOW)
    out = tick(s, clock, NOW)
    assert out["submitted"] == 3 == out["no_answer"] == len(endpoint.calls) and out["no_reading"] == 0
    assert count(s.store, "pending") == 30 and count(s.store, "failed") == 0
    assert out["waiting_local"] == 30 and "no answer" in out["local_stopped"]


@pytest.mark.parametrize("how", [_raise(TimeoutError("timed out")), _raise(RuntimeError("transport")), _status(503)])
def test_no_answer_puts_the_row_back_with_its_mark_and_text(src, how):
    text = "Live band this Friday 8pm, entry KES 500"
    store = Store()
    ex = zero_money_extractor(store, reader(FakeEndpoint({data_of(text): how})), allowance())
    ex.read_text(src, "https://a.example/x", text, NOW)
    out = ex.flush(NOW, NAIROBI)
    row = rows(store)[0]
    assert out["no_answer"] == 1 and out["no_reading"] == 0
    assert row["status"] == "pending" and row["batch_id"].startswith(LOCAL_BATCH_PREFIX)
    assert row["input"] == queued_text(text) and row["error"]


@pytest.mark.parametrize("how", [
    _status(400), _status(404), _status(302),
    lambda: Response(url=ENDPOINT, status=200, text="<html>"),
    lambda: Response(url=ENDPOINT, status=200, text=json.dumps({"choices": []})),
])
def test_an_answer_that_cannot_be_used_still_fails_the_page(src, how):
    text = "Live band this Friday 8pm, entry KES 500"
    store = Store()
    ex = zero_money_extractor(store, reader(FakeEndpoint({data_of(text): how})), allowance())
    ex.read_text(src, "https://a.example/x", text, NOW)
    out = ex.flush(NOW, NAIROBI)
    row = rows(store)[0]
    assert row["status"] == "failed" and row["input"] is None
    assert out["no_reading"] == 1 and out["no_answer"] == 0


def test_pages_put_back_are_read_when_the_server_returns_within_the_cap(monkeypatch, tmp_path, city, src):
    endpoint = Down()
    s, clock = night_scheduler(monkeypatch, tmp_path, city, endpoint, cap=5)
    s.extractor = s._make_extractor(CompanyBudget(NOW.date(), 0))
    queue_pages(s, src, many_pages(8), NOW)
    tick(s, clock, NOW)
    endpoint.down = False
    out = tick(s, clock, NOW + timedelta(minutes=15))
    # Two never tried (the cap's last two), then the three put back: five pages tonight, no sixth.
    assert out["done"] == 5 and count(s.store, "done") == 5 and count(s.store, "pending") == 3
    assert len(set(asked(endpoint))) == 5 and local_pages_sent(s.db, WINDOW[0]) == 5
    assert set(asked(endpoint)[3:5]).isdisjoint(asked(endpoint)[:3])
    assert set(asked(endpoint)[5:]) == set(asked(endpoint)[:3])


def test_a_good_answer_resets_the_count_of_no_answers(src):
    pages = many_pages(7)
    endpoint = FakeEndpoint({data_of(pages[i][2]): _status(503) for i in (0, 1, 3, 4)})
    store = Store()
    ex = zero_money_extractor(store, reader(endpoint), allowance())
    for _, url, text, _ in pages:
        ex.read_text(src, url, text, NOW)
    out = ex.flush(NOW, NAIROBI)
    assert len(endpoint.calls) == 7 and out["no_answer"] == 4 and out["done"] == 3 and "local_stopped" not in out


def test_three_pages_that_always_time_out_do_not_starve_the_rest(monkeypatch, tmp_path, city, src):
    pages = many_pages(8)
    endpoint = FakeEndpoint({data_of(pages[i][2]): _raise(TimeoutError()) for i in range(3)})
    s, clock = night_scheduler(monkeypatch, tmp_path, city, endpoint, cap=20)
    s.extractor = s._make_extractor(CompanyBudget(NOW.date(), 0))
    queue_pages(s, src, pages, NOW)
    assert tick(s, clock, NOW)["done"] == 0
    assert tick(s, clock, NOW + timedelta(minutes=15))["done"] == 5
    assert count(s.store, "done") == 5 and count(s.store, "pending") == 3


@pytest.mark.parametrize("second_tick", [NOW + timedelta(minutes=15), NOW + timedelta(days=1)])
def test_no_night_sends_more_than_the_cap_of_different_pages(monkeypatch, tmp_path, city, src, second_tick):
    endpoint = Down()
    s, clock = night_scheduler(monkeypatch, tmp_path, city, endpoint, cap=4)
    s.extractor = s._make_extractor(CompanyBudget(NOW.date(), 0))
    queue_pages(s, src, many_pages(12), NOW)
    nights: dict = {}
    for at in (NOW, NOW + timedelta(minutes=5), second_tick, second_tick + timedelta(minutes=15)):
        before = len(endpoint.calls)
        tick(s, clock, at)
        nights.setdefault(at.date(), set()).update(asked(endpoint)[before:])
    assert all(len(pages) == 4 for pages in nights.values()), nights
    assert count(s.store, "failed") == 0


def test_one_alert_while_the_server_gives_no_answer_and_it_clears_on_an_answer(monkeypatch, tmp_path, city, src):
    endpoint = Down()
    s, clock = night_scheduler(monkeypatch, tmp_path, city, endpoint, cap=20)
    s.extractor = s._make_extractor(CompanyBudget(NOW.date(), 0))
    queue_pages(s, src, many_pages(10), NOW)
    tick(s, clock, NOW)
    tick(s, clock, NOW + timedelta(minutes=15))
    [a] = alerts(s)
    assert a["key"] == "local_reader_silent:nairobi" and a["severity"] == "warn" and a["times"] == 2
    assert a["resolved_at"] is None
    tick(s, clock, datetime(2026, 12, 3, 9, 0, tzinfo=NAIROBI))  # nothing sent: the alert stays
    assert alerts(s)[0]["resolved_at"] is None
    endpoint.down = False
    tick(s, clock, NOW + timedelta(days=1))
    [a] = alerts(s)
    assert a["resolved_at"] is not None

# ------------------------------------------------------------------ answers that cannot be used


def test_an_answer_that_is_not_json_or_has_the_wrong_shape_publishes_nothing_and_stops_nothing(src):
    good = saved_pages()[0]
    texts = {
        "prose": "Jazz night this Friday 8pm, entry KES 500. Page one.",
        "list": "Jazz night this Friday 8pm, entry KES 500. Page two.",
        "other_keys": "Jazz night this Friday 8pm, entry KES 500. Page three.",
        "events_not_a_list": "Jazz night this Friday 8pm, entry KES 500. Page four.",
        "not_a_completion": "Jazz night this Friday 8pm, entry KES 500. Page five.",
        "html": "Jazz night this Friday 8pm, entry KES 500. Page six.",
        "no_text": "Jazz night this Friday 8pm, entry KES 500. Page seven.",
        "event_not_an_object": "Jazz night this Friday 8pm, entry KES 500. Page eight.",
        "bad_fields": "Jazz night this Friday 8pm, entry KES 500. Page nine.",
    }
    answers = {
        "prose": "Sorry, I can't find an event here. Shall I look at https://elsewhere.example for you?",
        "list": "[1, 2, 3]",
        "other_keys": {"result": "ok", "publish": True},
        "events_not_a_list": {"events": "none"},
        "not_a_completion": lambda: Response(url=ENDPOINT, status=200, text=json.dumps({"error": "model not loaded"})),
        "html": lambda: Response(url=ENDPOINT, status=200, text="<html><body>It works!</body></html>"),
        "no_text": {"role": "assistant", "content": None,
                    "tool_calls": [{"type": "function", "function": {"name": "fetch", "arguments": "{}"}}]},
        "event_not_an_object": {"events": ["Jazz night", 7, None]},
        "bad_fields": {"events": [{"title": 12, "start": "next Friday-ish", "price_min": "cheap", "performers": "x",
                                   "confidence": "high"}]},
    }
    endpoint = FakeEndpoint({data_of(texts[k]): answers[k] for k in texts})
    endpoint.answers[data_of(good[2])] = good[3]["answer"]
    store = Store()
    ex = zero_money_extractor(store, reader(endpoint), allowance())
    for k in texts:
        ex.read_text(src, f"https://a.example/{k}", texts[k], NOW)
    ex.read_text(src, good[1], good[2], NOW)  # queued last: it is still read
    out = ex.flush(NOW, NAIROBI)
    assert len(endpoint.calls) == 10 and out["submitted"] == 10
    by = {r["url"].rsplit("/", 1)[-1]: r for r in rows(store)}
    for k in ("prose", "not_a_completion", "html", "no_text"):
        assert by[k]["status"] == "failed" and by[k]["result"] is None, k
    assert "not JSON" in by["prose"]["error"]
    for k in ("list", "other_keys", "events_not_a_list", "event_not_an_object", "bad_fields"):
        assert by[k]["status"] == "done" and json.loads(by[k]["result"])["events"] == [], k
    assert by["whats-on"]["status"] == "done" and len(json.loads(by["whats-on"]["result"])["events"]) == 1
    later = zero_money_extractor(store, reader(endpoint), allowance())
    for k in texts:
        assert later.read_text(src, f"https://a.example/{k}", texts[k], NOW) == []  # nothing to publish
    assert len(later.read_text(src, good[1], good[2], NOW)) == 1
    assert len(endpoint.calls) == 10  # and no link in any answer was followed


def test_json_inside_a_code_fence_or_after_a_few_words_is_still_read_and_still_checked(src):
    answer = {"events": [{"title": "Jazz night", "start": "2026-12-04T20:00:00+03:00", "venue_name": "Mwangaza Rooftop",
                          "confidence": 0.9, "extra": 1}]}
    fenced = "Here is the JSON:\n```json\n" + json.dumps(answer) + "\n```"
    text = "Jazz night this Friday 8pm, entry KES 500."
    endpoint = FakeEndpoint({data_of(text): fenced})
    store = Store()
    ex = zero_money_extractor(store, reader(endpoint), allowance())
    ex.read_text(src, "https://a.example/x", text, NOW)
    assert ex.flush(NOW, NAIROBI)["done"] == 1
    result = json.loads(rows(store)[0]["result"])
    assert [e["title"] for e in result["events"]] == ["Jazz night"] and result["unexpected"] and "extra" not in result["events"][0]


# ------------------------------------------------------------------ the real transport, against 127.0.0.1


class _Server:
    """A tiny server on 127.0.0.1 on a free port. `behave(handler, n, body)` writes the n-th answer."""

    def __init__(self, behave):
        outer = self
        self.requests: list[tuple[str, str, dict, bytes]] = []
        self.release = threading.Event()

        class Handler(http.server.BaseHTTPRequestHandler):
            def _any(self):
                body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
                outer.requests.append((self.command, self.path, {k.lower(): v for k, v in self.headers.items()}, body))
                try:
                    behave(self, len(outer.requests), body)
                except (BrokenPipeError, ConnectionResetError):
                    pass  # the reader gave up on this page; that is the point

            do_POST = do_GET = _any

            def log_message(self, *a):
                pass

        self.httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.httpd.daemon_threads = True
        self.url = f"http://127.0.0.1:{self.httpd.server_address[1]}/v1/chat/completions"
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)

    def __enter__(self):
        self.thread.start()
        return self

    def __exit__(self, *a):
        self.release.set()
        self.httpd.shutdown()
        self.httpd.server_close()


def _answer(handler, obj: dict, status: int = 200, extra_headers: dict | None = None):
    data = envelope({"role": "assistant", "content": json.dumps(obj)}).encode()
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Content-Length", str(len(data)))
    for k, v in (extra_headers or {}).items():
        handler.send_header(k, v)
    handler.end_headers()
    handler.wfile.write(data)


GOOD = {"events": [{"title": "Jazz night", "start": "2026-12-04T20:00:00+03:00", "venue_name": "Mwangaza Rooftop",
                    "confidence": 0.9}]}


def test_the_real_transport_reads_a_local_server_and_sends_only_the_plain_request():
    with _Server(lambda h, n, body: _answer(h, GOOD)) as server:
        provider = LocalModelProvider(server.url, "small-open-model", timeout=5)
        res = provider.poll_batch(provider.submit_batch([ExtractionRequest("k1", "S", "s", "https://a.example/x", "Jazz")]))
        assert len(res) == 1 and res[0].ok and res[0].output == GOOD and res[0].zero_cost
        assert res[0].cost_micro_usd("S") == 0 and res[0].tokens_in == 9_000_000
        assert len(server.requests) == 1
        method, path, headers, body = server.requests[0]
        assert method == "POST" and path == "/v1/chat/completions"
        assert set(headers) <= {"host", "content-type", "accept", "user-agent", "content-length", "accept-encoding",
                                "connection"}
        assert "authorization" not in headers and "cookie" not in headers
        assert not {"tools", "functions", "tool_choice"} & set(json.loads(body))


def test_a_hanging_endpoint_times_out_and_the_next_page_is_still_read():
    def behave(h, n, body):
        if n == 1:
            server.release.wait(20)  # says nothing until the test is over
            return
        _answer(h, GOOD)

    with _Server(behave) as server:
        provider = LocalModelProvider(server.url, "small-open-model", timeout=0.4)
        t0 = _time.monotonic()
        reqs = [ExtractionRequest("k1", "S", "s", "https://a.example/1", "one"),
                ExtractionRequest("k2", "S", "s", "https://a.example/2", "two")]
        res = provider.poll_batch(provider.submit_batch(reqs))
        took = _time.monotonic() - t0
        assert [r.ok for r in res] == [False, True] and "time" in res[0].error.lower()
        assert took < 5 and len(server.requests) == 2


def test_an_endpoint_that_trickles_bytes_is_cut_off_at_the_page_time_limit():
    def behave(h, n, body):
        h.send_response(200)
        h.send_header("Content-Type", "application/json")
        h.end_headers()
        while not server.release.is_set():  # one byte now and then, for ever: each read alone never times out
            h.wfile.write(b" ")
            h.wfile.flush()
            _time.sleep(0.05)

    with _Server(behave) as server:
        provider = LocalModelProvider(server.url, "small-open-model", timeout=0.5)
        t0 = _time.monotonic()
        res = provider.read_one(ExtractionRequest("k1", "S", "s", "https://a.example/1", "one"))
        assert not res.ok and _time.monotonic() - t0 < 4


def test_a_redirect_is_not_followed_and_nothing_else_is_fetched():
    def behave(h, n, body):
        h.send_response(302)
        h.send_header("Location", f"http://127.0.0.1:{h.server.server_address[1]}/elsewhere")
        h.send_header("Content-Length", "0")
        h.end_headers()

    with _Server(behave) as server:
        provider = LocalModelProvider(server.url, "small-open-model", timeout=5)
        res = provider.read_one(ExtractionRequest("k1", "S", "s", "https://a.example/1", "one"))
        assert not res.ok and "HTTP 302" in res.error
        assert [(m, p) for m, p, _, _ in server.requests] == [("POST", "/v1/chat/completions")]


def test_a_refused_connection_and_a_server_error_are_failed_pages_not_exceptions():
    with socket.socket() as s:  # a port nothing listens on
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    provider = LocalModelProvider(f"http://127.0.0.1:{port}/v1/chat/completions", "small-open-model", timeout=2)
    res = provider.read_one(ExtractionRequest("k1", "S", "s", "https://a.example/1", "one"))
    assert not res.ok and res.zero_cost and res.error
    with _Server(lambda h, n, body: _answer(h, GOOD, status=500)) as server:
        provider = LocalModelProvider(server.url, "small-open-model", timeout=5)
        res = provider.read_one(ExtractionRequest("k1", "S", "s", "https://a.example/1", "one"))
        assert not res.ok and "HTTP 500" in res.error


def test_a_proxy_in_the_environment_is_not_used(monkeypatch):
    """Page text for our own server must never be handed to a proxy on the way."""
    for name in ("HTTP_PROXY", "http_proxy", "HTTPS_PROXY", "https_proxy", "ALL_PROXY", "all_proxy"):
        monkeypatch.setenv(name, "http://proxy.invalid:3128")
    monkeypatch.delenv("NO_PROXY", raising=False)
    monkeypatch.delenv("no_proxy", raising=False)
    with _Server(lambda h, n, body: _answer(h, GOOD)) as server:
        provider = LocalModelProvider(server.url, "small-open-model", timeout=5)
        res = provider.read_one(ExtractionRequest("k1", "S", "s", "https://a.example/1", "one"))
        assert res.ok and len(server.requests) == 1  # straight to 127.0.0.1; the guard in conftest saw no other host


# ------------------------------------------------------------------ a person checks every item


def test_items_read_by_the_local_model_go_to_a_person(city):
    name, url, text, reading = saved_pages()[0]
    html = "<html><body><main><article>" + "".join(f"<p>{line}</p>" for line in text.splitlines() if line.strip()) \
        + "</article></main></body></html>"
    endpoint = FakeEndpoint({data_of(main_text(html)): reading["answer"]})
    index = {"https://mwangaza-rooftop.example/robots.txt": ("User-agent: *\nAllow: /\n", "text/plain"),
             url: (html, "text/html")}

    def transport(u, headers, timeout):
        if u not in index:
            return Response(url=u, status=404, text="")
        return Response(url=u, status=200, text=index[u][0], content_type=index[u][1], final_url=u)

    store = Store()
    at = [NOW]  # the fetcher's clock: the page may be read again an hour later
    fetcher = PoliteFetcher(transport=transport, min_interval=0, sleep=lambda s: None, cache=False,
                            reads=PageReads(clock=lambda: at[0]))
    ex = zero_money_extractor(store, reader(endpoint), allowance())
    first = run(city, "web:venues", store=store, fetcher=fetcher, optout=OptOutList(), now=NOW, data_dir=LOCAL,
                dry_run=False, extractor=ex)
    assert first.rows == [] and ex.counts["web:venues"]["queued"] == 1  # the page waits for the reader
    assert ex.flush(NOW, NAIROBI)["done"] == 1 and len(endpoint.calls) == 1
    later = at[0] = NOW + timedelta(minutes=61)
    ex2 = zero_money_extractor(store, reader(endpoint), allowance(clock=lambda: later))
    second = run(city, "web:venues", store=store, fetcher=fetcher, optout=OptOutList(), now=later, data_dir=LOCAL,
                 dry_run=False, extractor=ex2)
    jazz = [r for r in second.rows if r.title == "Jazz on the Roof"]
    assert len(jazz) == 1 and len(endpoint.calls) == 1
    assert jazz[0].decision == "queue"  # never published by the reader alone
    assert any("read by a model, not by rules" in why for why in jazz[0].reasons)
    assert all(r.decision != "publish" for r in second.rows)


# ------------------------------------------------------------------ the command line hands the reader over


def test_the_command_line_hands_the_local_reader_to_the_scheduler(monkeypatch, tmp_path, capsys):
    import discovery.cli as cli

    seen: dict = {}

    class FakeScheduler:
        def __init__(self, *a, **k):
            seen.update(k)

    monkeypatch.setattr(schedule_mod, "Scheduler", FakeScheduler)
    monkeypatch.setattr(cli, "connect_postgres", lambda url: object())
    monkeypatch.setattr(cli, "Store", lambda conn=None: SimpleNamespace(db=None))
    monkeypatch.setenv(MODEL_KEY_ENV, "set-by-name-only")  # a key changes nothing
    args = SimpleNamespace(database_url="postgresql://not-used", city="nairobi", config_dir=str(LOCAL / "config"),
                           optout=str(FIXTURES / "optout.json"), min_interval=0.0, var_dir=str(tmp_path))
    cli._scheduler(args)
    assert isinstance(seen["provider"], LocalModelProvider) and seen["provider"].endpoint == ENDPOINT
    assert capsys.readouterr().err == ""
    # The setting unset: no provider, as before, and nothing is said.
    seen.clear()
    args.config_dir = str(FIXTURES / "config")
    cli._scheduler(args)
    assert seen["provider"] is None and capsys.readouterr().err == ""


def test_a_refused_setting_is_said_once_on_stderr_and_gives_no_provider(monkeypatch, tmp_path, capsys):
    import discovery.cli as cli

    seen: dict = {}
    monkeypatch.setattr(schedule_mod, "Scheduler", lambda *a, **k: seen.update(k))
    monkeypatch.setattr(cli, "connect_postgres", lambda url: object())
    monkeypatch.setattr(cli, "Store", lambda conn=None: SimpleNamespace(db=None))
    bad = (LOCAL / "config" / "cities" / "nairobi.toml").read_text().replace(ENDPOINT, "https://api.openai.com/v1/chat/completions")
    (tmp_path / "cities").mkdir()
    (tmp_path / "cities" / "nairobi.toml").write_text(bad)
    args = SimpleNamespace(database_url="postgresql://not-used", city="nairobi", config_dir=str(tmp_path),
                           optout=str(FIXTURES / "optout.json"), min_interval=0.0, var_dir=str(tmp_path))
    cli._scheduler(args)
    assert seen["provider"] is None
    assert "paid model host" in capsys.readouterr().err


# ------------------------------------------------------------------ the fixtures hold no personal data


def test_the_fixtures_hold_no_person_phone_or_email():
    """The service's own scan (pii.py), run on every file in the folder."""
    rep = pii.ScanReport()
    files = sorted(p for p in LOCAL.rglob("*") if p.is_file())
    assert len([p for p in files if p.parent.name == "pages"]) == 20
    for p in files:
        text = p.read_text()
        rep.rows += 1
        column = "result" if p.suffix == ".json" else "input"
        pii.scan_value("fixtures", str(p.relative_to(LOCAL)), column, text, rep)
        assert not privacy.has_phone(text) and "@" not in text, p.name
    assert rep.clean, rep.findings
    organisers = [e["organiser"] for r in json.loads((LOCAL / "readings.json").read_text()).values() if isinstance(r, dict)
                  for e in r["answer"]["events"] if e.get("organiser")]
    assert organisers and all(privacy.looks_like_organisation(o) for o in organisers)
    hosts = {line.split("//", 1)[1].split("/", 1)[0] for p in files for line in p.read_text().replace('"', " ").split()
             if line.startswith("https://")}
    assert all(h.endswith(".example") for h in hosts), hosts  # no real site is named


# ------------------------------------------------------------------ the full tick, on the real schema

pg = pytest.mark.skipif(not PG_URL, reason="needs DISCOVERY_TEST_DATABASE_URL")


@pg
def test_a_night_with_the_local_reader_on_costs_nothing(tmp_path):
    """Postgres only (it skips offline): a whole tick under zero spend with the reader on."""
    from discovery.db import connect_postgres
    from discovery.schedule import ScheduleConfig
    from helpers import fixture_ctx
    from test_writer import _seed_places

    conn = connect_postgres(PG_URL)
    conn.no_commit = True
    try:
        store = Store(conn=conn)
        _seed_places(conn)
        clock = Clock(NOW)
        ctx = fixture_ctx(clock.t)
        pages = saved_pages()[:5]
        endpoint = FakeEndpoint.for_pages(pages)
        s = Scheduler(ctx.city, store, ctx.fetcher, ctx.optout, FIXTURES, tmp_path,
                      notifier=Notifier(tmp_path / "alerts.log", webhook=""), clock=clock, cfg=ScheduleConfig(tz=NAIROBI),
                      provider=reader(endpoint, cap=5))
        assert ctx.city.zero_spend
        s.writer.ensure_sources(clock.t)
        waiting = Extractor(store, reader(endpoint, cap=5), local_budget=allowance(cap=0))
        for _, url, text, _ in pages:
            waiting.read_text(ctx.city.source("jsonld:seeds"), url, text, clock.t)
        out = s.tick()
        assert s.extractor.provider is s.provider
        assert out["model"]["submitted"] == 5 == len(endpoint.calls)  # the cap, whatever else the night queued
        assert_plain_requests(endpoint)
        assert conn.execute("select coalesce(sum(cost_micro_usd), 0) from discovery_extractions").fetchone()[0] == 0
        assert conn.execute("select coalesce(sum(cost_micro_usd), 0) from discovery_runs").fetchone()[0] == 0
        assert conn.execute("select coalesce(sum(spend_micro_usd), 0) from budget_days").fetchone()[0] == 0
        assert not any(k.startswith("company_budget:") for k in out["alerts"])
        clock.t = NOW + timedelta(minutes=15)
        assert s.tick()["model"]["submitted"] == 0 and len(endpoint.calls) == 5  # the cap holds across ticks
        rep = s.finish_night(NOW.date())
        assert rep["cost_usd"] == 0
    finally:
        conn.raw.rollback()
        conn.close()
