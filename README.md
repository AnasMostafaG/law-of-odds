# Law of Odds

A three-page probability playground built with Python, HTML, CSS, and vanilla JavaScript.
Its brand identity uses the Law of Odds logo.
Each game is its own page, and play history stays in the browser until you reset or reload.
Prizes and wagers are play points only; no real money is involved.

## Pages

- `/` — Spin & Win prize wheel
- `/coin` — Coin Flip Lab
- `/dice` — Sum & Odds dice game

The Python API generates game outcomes. JavaScript handles the animations, page state,
charts, live statistics, and a light/dark theme toggle that remembers your preference.
Each game supports batches of up to 10,000 trials.

## Probability model and references

- **Wordmark font:** Lilita One by Juan Montoreano, licensed under the SIL Open Font License 1.1. The license is included in `static/fonts/OFL-Lilita-One.txt`.
- **Spinner:** Eight equally likely segments have values 10, 20, 10, 50, 10, 20, 10, and 0 play points. The expected value is 16.25 points per spin; the theoretical standard deviation is about 14.09 points.
- **Dice:** Two fair six-sided dice have 36 equally likely ordered outcomes. Low (2–6) and High (8–12) win on 15 outcomes and pay net 1:1; Seven wins on 6 outcomes and pays net 4:1. For a wager of `w` points, each bet has expected net `−w/6` (a 16.7% expected loss per wager). Fair net payouts would be 1.4:1 for Low/High and 5:1 for Seven. These payouts are intentionally not fair odds; the game displays that edge rather than implying the bets are even.
- **Coin:** The simulation assumes ideal fair, independent flips. The Law of Large Numbers applies to the heads proportion; it does not mean every run gets closer to 50% or that a side becomes due after a streak. Physical tosses can differ from this model: the study by Diaconis, Holmes, and Montgomery reports a slight same-side bias under a natural caught-flip protocol.
- **Sample standard deviation:** The dice page uses the sample formula with denominator `n−1`; it is undefined for a single observation.

Sources:

- Diaconis, P., Holmes, S., & Montgomery, R. (2007). [Dynamical Bias in the Coin Toss](https://doi.org/10.1137/S0036144504446436). *SIAM Review, 49*(2), 211–235.
- Tversky, A., & Kahneman, D. (1971). [Belief in the Law of Small Numbers](https://doi.org/10.1037/h0031322). *Psychological Bulletin, 76*(2), 105–110.
- NIST/SEMATECH. [Measures of Scale](https://www.itl.nist.gov/div898/handbook/eda/section3/eda356.htm), including the sample variance and standard deviation formulas.

## Run locally

Requires Python 3.12 or newer.

```sh
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Open `http://127.0.0.1:5000`. Run the API and page tests with:

```sh
python -m unittest discover -s tests
```

## Deploy to Vercel

### GitHub import (recommended)

1. Push this project to a GitHub repository. Include `app.py`, `requirements.txt`,
   `.python-version`, `vercel.json`, `templates/`, `static/`, and `public/`.
   Do not upload `.venv/`; it is excluded by `.gitignore`.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Set **Root Directory** to the folder containing `app.py`:
   - Choose `.` if the repository itself contains `app.py`.
   - Choose `spin-and-win` if the repository contains this project inside a
     `spin-and-win/` subfolder.
4. Leave the build and output directory settings at their defaults, then select
   **Deploy**. Vercel detects Flask, installs `requirements.txt`, and uses Python
   3.12 from `.python-version`; no environment variables are required.
5. After deployment, check `/`, `/coin`, and `/dice`. The `vercel.json` configuration
   bundles the templates and static assets with the Flask function.

Pushes to the connected production branch will trigger new deployments. The same
Flask app serves locally and on Vercel; no client-side router or frontend build step
is required.

### Deploy with the Vercel CLI (optional)

From this project folder in PowerShell, run:

```powershell
npx vercel@latest login
npx vercel@latest deploy
```

Follow the prompts to link or create a Vercel project. To deploy a tested version to
production later, run:

```powershell
npx vercel@latest deploy --prod
```
