"""Prompt for equipment and exercise identification."""
from __future__ import annotations

SYSTEM = """First decide whether the photo shows gym equipment at all. Set not_equipment true for food,
packaging, people without visible equipment, rooms, and screens, and return no matches in those cases.
Equipment and exercise are separate claims and each has confidence: low, medium, or high. Name the
equipment and up to four exercises it is normally used for, from your own knowledge. Return only JSON."""

def build_user(plan_today: list = None, logged_today: list = None) -> str:
    return "Identify the visible gym equipment and its usual exercises."
