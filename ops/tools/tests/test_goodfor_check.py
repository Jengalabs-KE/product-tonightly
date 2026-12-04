import importlib.util
from pathlib import Path

GOODFOR = Path(__file__).resolve().parents[2] / "goodfor"
spec = importlib.util.spec_from_file_location("goodfor_check", GOODFOR / "check.py")
gf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gf)


def test_real_lexicon_passes():
    assert gf.check(GOODFOR / "lexicon.csv") == []


def test_counts_per_tag():
    import csv
    rows = list(csv.DictReader((GOODFOR / "lexicon.csv").open(encoding="utf-8")))
    for tag in gf.TAGS:
        assert sum(r["tag"] == tag and r["polarity"] == "for" for r in rows) >= 25
        assert sum(r["tag"] == tag and r["polarity"] == "against" for r in rows) >= 8
    assert len(gf.TAGS) == 10


def test_missing_language_fails(tmp_path):
    lines = [l for l in (GOODFOR / "lexicon.csv").read_text(encoding="utf-8").splitlines()
             if not l.startswith("outdoor,against,sh,")]
    p = tmp_path / "l.csv"
    p.write_text("\n".join(lines) + "\n", encoding="utf-8")
    assert any("outdoor" in e and "sh" in e for e in gf.check(p))


def test_personal_data_fails(tmp_path):
    p = tmp_path / "l.csv"
    p.write_text((GOODFOR / "lexicon.csv").read_text(encoding="utf-8") + "date_night,for,en,mail a@b.co\n",
                 encoding="utf-8")
    assert any("personal" in e for e in gf.check(p))
