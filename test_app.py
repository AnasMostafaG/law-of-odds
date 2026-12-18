from collections import Counter
import unittest
from unittest.mock import patch

from app import SPINNER_SEGMENTS, app


class GamePageTests(unittest.TestCase):
    def setUp(self):
        app.config.update(TESTING=True)
        self.client = app.test_client()

    def test_each_game_has_a_separate_page(self):
        for path, heading in (
            ("/", "Spin &amp; Win"),
            ("/coin", "Coin Flip Lab"),
            ("/dice", "Sum &amp; Odds"),
        ):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertIn(heading.encode(), response.data)
                self.assertIn(b'id="theme-toggle"', response.data)

    def test_favicon_and_robots_file_are_served(self):
        for path in ("/favicon.ico", "/robots.txt"):
            with self.subTest(path=path):
                response = self.client.get(path)
                try:
                    self.assertEqual(response.status_code, 200)
                finally:
                    response.close()


class GameApiTests(unittest.TestCase):
    def setUp(self):
        app.config.update(TESTING=True)
        self.client = app.test_client()

    def test_spin_returns_only_available_prizes(self):
        response = self.client.post("/api/spin", json={"trials": 50})

        self.assertEqual(response.status_code, 200)
        results = response.get_json()["results"]
        self.assertEqual(len(results), 50)
        self.assertTrue(set(results).issubset({0, 10, 20, 50}))

    def test_large_batch_limit_is_supported_by_each_game(self):
        with patch("app.secrets.choice", return_value=10):
            spin_response = self.client.post("/api/spin", json={"trials": 10_000})
        with patch("app.secrets.choice", return_value="heads"):
            coin_response = self.client.post(
                "/api/coin",
                json={"guess": "heads", "trials": 10_000},
            )
        with patch("app._roll_dice", return_value=(1, 1)):
            dice_response = self.client.post(
                "/api/dice",
                json={"bet": "low", "wager": 10, "trials": 10_000},
            )

        self.assertEqual(len(spin_response.get_json()["results"]), 10_000)
        self.assertEqual(len(coin_response.get_json()["results"]), 10_000)
        self.assertEqual(coin_response.get_json()["wins"], 10_000)
        self.assertEqual(len(dice_response.get_json()["results"]), 10_000)

    def test_spinner_model_has_expected_mean(self):
        with patch("app.secrets.choice", side_effect=SPINNER_SEGMENTS):
            response = self.client.post("/api/spin", json={"trials": 8})

        self.assertEqual(response.status_code, 200)
        results = response.get_json()["results"]
        self.assertEqual(sum(results) / len(results), 16.25)
        self.assertEqual(Counter(results), {0: 1, 10: 4, 20: 2, 50: 1})
        self.assertEqual(
            sum((points - 16.25) ** 2 for points in results) / len(results),
            198.4375,
        )

    def test_coin_results_match_the_requested_guess(self):
        response = self.client.post(
            "/api/coin",
            json={"guess": "heads", "trials": 50},
        )

        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(len(data["results"]), 50)
        self.assertEqual(data["wins"], data["results"].count("heads"))

    def test_dice_returns_valid_rolls_and_payouts(self):
        response = self.client.post(
            "/api/dice",
            json={"bet": "seven", "wager": 10, "trials": 50},
        )

        self.assertEqual(response.status_code, 200)
        results = response.get_json()["results"]
        self.assertEqual(len(results), 50)
        for result in results:
            self.assertTrue(all(1 <= die <= 6 for die in result["dice"]))
            self.assertEqual(result["sum"], sum(result["dice"]))
            self.assertEqual(result["won"], result["sum"] == 7)
            self.assertEqual(result["delta"], 40 if result["won"] else -10)

    def test_each_dice_bet_has_expected_net_loss_over_all_outcomes(self):
        all_rolls = [(first, second) for first in range(1, 7) for second in range(1, 7)]
        expected_wins = {"low": 15, "seven": 6, "high": 15}
        expected_sum_counts = {
            2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6,
            8: 5, 9: 4, 10: 3, 11: 2, 12: 1,
        }

        for bet, wins in expected_wins.items():
            with self.subTest(bet=bet), patch("app._roll_dice", side_effect=all_rolls):
                response = self.client.post(
                    "/api/dice",
                    json={"bet": bet, "wager": 10, "trials": 36},
                )

            self.assertEqual(response.status_code, 200)
            results = response.get_json()["results"]
            self.assertEqual(sum(result["won"] for result in results), wins)
            self.assertEqual(Counter(result["sum"] for result in results), expected_sum_counts)
            self.assertEqual(sum(result["sum"] for result in results) / 36, 7)
            self.assertEqual(sum(result["delta"] for result in results) / 36, -10 / 6)

    def test_rejects_invalid_trial_counts_and_predictions(self):
        invalid_spin = self.client.post("/api/spin", json={"trials": 10_001})
        invalid_coin = self.client.post(
            "/api/coin",
            json={"guess": "edge", "trials": 10_001},
        )
        invalid_dice = self.client.post(
            "/api/dice",
            json={"bet": [], "wager": 10, "trials": 10_001},
        )

        self.assertEqual(invalid_spin.status_code, 400)
        self.assertEqual(invalid_coin.status_code, 400)
        self.assertEqual(invalid_dice.status_code, 400)


if __name__ == "__main__":
    unittest.main()
