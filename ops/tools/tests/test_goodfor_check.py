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


def _rows():
    import csv
    return list(csv.DictReader((GOODFOR / "lexicon.csv").open(encoding="utf-8")))


def _has(tag, pol, lang, phrase):
    return any(r["tag"] == tag and r["polarity"] == pol and r["lang"] == lang and r["phrase"] == phrase
               for r in _rows())


def test_sheng_negation_has_only_true_negators():
    sh = {r["phrase"] for r in _rows() if r["polarity"] == "negation" and r["lang"] == "sh"}
    for bad in ["hakuna noma", "ni mbaya", "wacha", "wapi", "ata", "ya kupotea"]:
        assert bad not in sh
    assert {"si", "hakuna", "hapana", "haiko", "bila", "hata kidogo"} <= sh


def test_madem_phrase_removed():
    assert not any(r["phrase"] == "mahali ya madem na manzi" for r in _rows())


def test_dj_and_sound_phrases_not_live_music():
    live = {r["phrase"] for r in _rows() if r["tag"] == "live_music" and r["polarity"] == "for"}
    for bad in ["good sound system", "live dj", "music was fantastic", "dj anakaza"]:
        assert bad not in live
    assert len(live) >= 25
    for lang in ("en", "sw", "sh"):
        assert any(r["tag"] == "live_music" and r["polarity"] == "for" and r["lang"] == lang
                   for r in _rows())


def test_band_drowned_out_moved_to_quiet_talk():
    hits = [r for r in _rows() if r["phrase"] == "band drowned out the chat"]
    assert [(r["tag"], r["polarity"]) for r in hits] == [("quiet_talk", "against")]


def test_steep_price_phrase_replaced():
    assert not any(r["phrase"] == "bei ni mbaya kidogo tu" for r in _rows())
    assert _has("cheap_eats", "for", "sh", "bei iko chini")


def test_warns_on_for_phrase_with_negation(tmp_path):
    p = tmp_path / "l.csv"
    p.write_text((GOODFOR / "lexicon.csv").read_text(encoding="utf-8")
                 + "date_night,for,en,did not break the bank here\n", encoding="utf-8")
    assert gf.check(p) == []
    assert any("did not break the bank here" in w for w in gf.warnings(p))


def test_no_warning_for_negation_inside_longer_word(tmp_path):
    p = tmp_path / "l.csv"
    p.write_text((GOODFOR / "lexicon.csv").read_text(encoding="utf-8")
                 + "date_night,for,en,a notable cosy knot garden\n", encoding="utf-8")
    assert not any("notable" in w for w in gf.warnings(p))


def test_readme_says_phrase_read_whole():
    text = (GOODFOR / "README.md").read_text(encoding="utf-8")
    assert "read whole" in text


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
