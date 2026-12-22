import json
import sys

sys.path.insert(0, "src")
from workout_photo import validate
from workout_photo.analyse import analyse
from tests.fakes import FakeBackend

def test_validator_refuses_forced_unknown_plan_match_and_copies_plan_name():
    plan = [{"name": "Leg press", "sets": 3, "reps": 12}]
    raw = {"not_equipment": False, "equipment": {"name": "machine", "confidence": "high"}, "matches": [
        {"exercise": "Bench press", "in_plan": True, "confidence": "high"},
        {"exercise": "Leg press", "in_plan": True, "confidence": "medium"}]}
    result = validate(raw, plan, [])
    assert result["matches"] == [
        {"exercise": "Leg press", "in_plan": True, "confidence": "medium"},
        {"exercise": "Bench press", "in_plan": False, "confidence": "high"}]

def test_validator_caps_four_and_downgrades_bad_confidence():
    raw = {"not_equipment": False, "equipment": {"name": "rack", "confidence": "certain"}, "matches": [
        {"exercise": str(index), "in_plan": False, "confidence": "certain"} for index in range(5)]}
    result = validate(raw, [], [])
    assert len(result["matches"]) == 4
    assert result["equipment"]["confidence"] == "low"
    assert all(item["confidence"] == "low" for item in result["matches"])

def test_not_equipment_has_no_matches():
    raw = {"not_equipment": True, "equipment": {"name": "", "confidence": "low"},
           "matches": [{"exercise": "Squat", "in_plan": True, "confidence": "high"}]}
    result = validate(raw, [], [])
    assert result["not_equipment"] is True
    assert result["matches"] == []


def test_low_equipment_confidence_caps_matches_and_clears_plan_flag():
    result = validate(
        {
            "not_equipment": False,
            "equipment": {"name": "unclear object", "confidence": "low"},
            "matches": [
                {"exercise": "Leg press", "in_plan": True, "confidence": "high"},
            ],
        },
        [{"name": "Leg press"}],
        [],
    )
    assert result["matches"] == [
        {"exercise": "Leg press", "in_plan": False, "confidence": "low"}
    ]

def test_workout_engine_uses_one_backend_call():
    photo = open("tests/fixtures/plate.png", "rb").read()
    reply = {"not_equipment": False, "equipment": {"name": "leg press machine", "confidence": "high"}, "matches": []}
    backend = FakeBackend(reply)
    result, _ = analyse(photo, [], [], backend=backend)
    assert result["equipment"]["name"] == "leg press machine"
    assert len(backend.requests) == 1
