from __future__ import annotations

import os
import secrets
from typing import Any

from flask import Flask, jsonify, render_template, request, send_from_directory

app = Flask(__name__)

SPINNER_SEGMENTS = (10, 20, 10, 50, 10, 20, 10, 0)
COIN_SIDES = ("heads", "tails")
BET_RANGES = {
    "low": range(2, 7),
    "seven": range(7, 8),
    "high": range(8, 13),
}
WAGERS = (10, 25, 50)
MAX_TRIALS = 10_000


def _request_data() -> dict[str, Any] | None:
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else None


def _trial_count(data: dict[str, Any]) -> int | None:
    trials = data.get("trials", 1)
    if isinstance(trials, bool) or not isinstance(trials, int):
        return None
    if not 1 <= trials <= MAX_TRIALS:
        return None
    return trials


def _roll_dice() -> tuple[int, int]:
    return secrets.randbelow(6) + 1, secrets.randbelow(6) + 1


@app.get("/")
def spin_page():
    return render_template(
        "spin.html",
        active_game="spin",
        title="Spin & Win",
        description="A play-money prize wheel with live probability and statistics.",
    )


@app.get("/coin")
def coin_page():
    return render_template(
        "coin.html",
        active_game="coin",
        title="Coin Flip Lab",
        description="Guess heads or tails and explore how coin-flip results converge.",
    )


@app.get("/dice")
def dice_page():
    return render_template(
        "dice.html",
        active_game="dice",
        title="Sum & Odds",
        description="Predict two-dice sums and compare observed results with probability.",
    )


@app.get("/logo.png")
@app.get("/favicon.png")
@app.get("/favicon.ico")
def brand_logo():
    return send_from_directory(
        os.path.join(app.root_path, "public"),
        "law-of-odds-mark.png",
        mimetype="image/png",
    )


@app.get("/robots.txt")
def robots_txt():
    return send_from_directory(os.path.join(app.root_path, "public"), "robots.txt")


@app.post("/api/spin")
def spin():
    data = _request_data()
    if data is None:
        return jsonify(error="Send a JSON object with the number of trials."), 400

    trials = _trial_count(data)
    if trials is None:
        return jsonify(error=f"Trials must be a whole number from 1 to {MAX_TRIALS:,}."), 400

    results = [secrets.choice(SPINNER_SEGMENTS) for _ in range(trials)]
    return jsonify(results=results)


@app.post("/api/coin")
def flip_coin():
    data = _request_data()
    if data is None:
        return jsonify(error="Send a JSON object with a guess and trial count."), 400

    guess = data.get("guess")
    trials = _trial_count(data)
    if not isinstance(guess, str) or guess not in COIN_SIDES:
        return jsonify(error="Guess must be either heads or tails."), 400
    if trials is None:
        return jsonify(error=f"Trials must be a whole number from 1 to {MAX_TRIALS:,}."), 400

    results = [secrets.choice(COIN_SIDES) for _ in range(trials)]
    wins = sum(result == guess for result in results)
    return jsonify(results=results, wins=wins)


@app.post("/api/dice")
def roll_dice():
    data = _request_data()
    if data is None:
        return jsonify(error="Send a JSON object with a prediction, wager, and trial count."), 400

    bet = data.get("bet")
    wager = data.get("wager")
    trials = _trial_count(data)
    if not isinstance(bet, str) or bet not in BET_RANGES:
        return jsonify(error="Prediction must be low, seven, or high."), 400
    if isinstance(wager, bool) or wager not in WAGERS:
        return jsonify(error="Wager must be 10, 25, or 50 points."), 400
    if trials is None:
        return jsonify(error=f"Trials must be a whole number from 1 to {MAX_TRIALS:,}."), 400

    results = []
    for _ in range(trials):
        dice = _roll_dice()
        total = sum(dice)
        won = total in BET_RANGES[bet]
        multiplier = 5 if bet == "seven" else 2
        delta = wager * (multiplier - 1) if won else -wager
        results.append(
            {
                "dice": dice,
                "sum": total,
                "won": won,
                "delta": delta,
            }
        )

    return jsonify(results=results)


if __name__ == "__main__":
    app.run()
