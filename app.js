const SPINNER_SEGMENTS = [10, 20, 10, 50, 10, 20, 10, 0];
const SPINNER_PRIZES = [
  { points: 10, color: "var(--wheel-10)" },
  { points: 20, color: "var(--wheel-20)" },
  { points: 50, color: "var(--wheel-50)" },
  { points: 0, color: "var(--wheel-0)" },
];
const SPINNER_EXPECTED_VALUE = SPINNER_SEGMENTS.reduce((sum, points) => sum + points, 0)
  / SPINNER_SEGMENTS.length;
const SPINNER_VARIANCE = SPINNER_SEGMENTS.reduce(
  (sum, points) => sum + (points - SPINNER_EXPECTED_VALUE) ** 2,
  0,
) / SPINNER_SEGMENTS.length;
const DICE_SUMS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const DICE_WAYS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
const DICE_WIN_PROBABILITIES = { low: 15 / 36, seven: 6 / 36, high: 15 / 36 };
const DIE_PIPS = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};
const themeToggle = document.querySelector("#theme-toggle");
const numberAnimations = new WeakMap();
const savedTheme = localStorage.getItem("spin-and-win-theme");
const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
const initialTheme = savedTheme === "light" || savedTheme === "dark"
  ? savedTheme
  : systemPrefersDark ? "dark" : "light";

applyTheme(initialTheme, false);
themeToggle.addEventListener("click", () => {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
});

const page = document.querySelector("[data-game]");

if (page) {
  const game = page.dataset.game;
  const resetButton = document.querySelector("[data-reset]");

  if (game === "spin") setupSpinner();
  if (game === "coin") setupCoin();
  if (game === "dice") setupDice();

  resetButton?.addEventListener("click", () => {
    window.location.reload();
  });
}

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "The game request failed.");
  }
  return data;
}

function setBusy(buttons, busy) {
  for (const button of buttons) button.disabled = busy;
}

function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("is-error", isError);
}

function animateNumber(element, target, {
  decimals = 0,
  suffix = "",
  signed = false,
  duration = 1000,
  startValue,
} = {}) {
  const previous = numberAnimations.get(element);
  if (previous?.frame) cancelAnimationFrame(previous.frame);

  const match = element.textContent.replace(/,/g, "").match(/[−-]?\d+(?:\.\d+)?/);
  const parsedText = match ? Number(match[0].replace("−", "-")) : 0;
  const storedValue = Number(element.dataset.currentNumber);
  const start = previous?.current
    ?? (Number.isFinite(storedValue)
      ? storedValue
      : Number.isFinite(startValue) ? startValue : parsedText);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const format = (value) => {
    const formatted = decimals ? value.toFixed(decimals) : String(Math.round(value));
    const sign = signed && value > 0 ? "+" : "";
    return `${sign}${formatted}${suffix}`;
  };

  if (reducedMotion) {
    element.textContent = format(target);
    element.dataset.currentNumber = String(target);
    numberAnimations.set(element, { current: target, frame: 0 });
    return;
  }

  const animation = { current: start, frame: 0 };
  let startedAt = null;
  const tick = (time) => {
    if (startedAt === null) startedAt = time;
    const progress = Math.min((time - startedAt) / duration, 1);
    const eased = 1 - (1 - progress) ** 3;
    animation.current = start + (target - start) * eased;
    element.textContent = format(animation.current);
    element.dataset.currentNumber = String(animation.current);

    if (progress < 1) {
      animation.frame = requestAnimationFrame(tick);
    } else {
      animation.current = target;
      animation.frame = 0;
      element.dataset.currentNumber = String(target);
    }
  };

  numberAnimations.set(element, animation);
  animation.frame = requestAnimationFrame(tick);
}

function svgElement(name, attributes = {}) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  return element;
}

function setupSpinner() {
  const wheel = document.querySelector("#spin-wheel");
  const wheelSegments = document.querySelector("#wheel-segments");
  const message = document.querySelector("#spin-message");
  const buttons = [
    document.querySelector("#spin-one"),
    document.querySelector("#spin-many"),
    document.querySelector("#spin-many-large"),
  ];
  const results = [];
  let rotation = 0;

  drawWheel(wheelSegments);
  updateSpinnerStats(results);

  buttons[0].addEventListener("click", () => spin(1));
  buttons[1].addEventListener("click", () => spin(50));
  buttons[2].addEventListener("click", () => spin(10000));

  async function spin(trials) {
    setBusy(buttons, true);
    showMessage(message, "Spinning…");

    try {
      const { results: newResults } = await postJson("/api/spin", { trials });
      results.push(...newResults);

      const lastPrize = newResults[newResults.length - 1];
      const matchingSegments = SPINNER_SEGMENTS
        .map((points, index) => (points === lastPrize ? index : -1))
        .filter((index) => index >= 0);
      const segmentIndex = matchingSegments[Math.floor(Math.random() * matchingSegments.length)];
      const target = (360 - (segmentIndex * 45 + 22.5)) % 360;
      rotation += 1440 + ((target - (rotation % 360) + 360) % 360);
      wheel.style.transform = `rotate(${rotation}deg)`;

      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      await delay(reducedMotion ? 0 : 2050);
      updateSpinnerStats(results);
      showMessage(
        message,
        trials === 1 ? spinnerWinMessage(lastPrize) : spinnerBatchMessage(newResults),
      );
    } catch (error) {
      showMessage(message, error.message, true);
    } finally {
      setBusy(buttons, false);
    }
  }
}

function drawWheel(container) {
  SPINNER_SEGMENTS.forEach((points, index) => {
    const startAngle = (index * 45 - 90) * (Math.PI / 180);
    const endAngle = startAngle + Math.PI / 4;
    const labelAngle = startAngle + Math.PI / 8;
    const start = pointOnCircle(148, startAngle);
    const end = pointOnCircle(148, endAngle);
    const label = pointOnCircle(105, labelAngle);
    const prize = SPINNER_PRIZES.find((item) => item.points === points);
    const group = svgElement("g");
    const wedge = svgElement("path", {
      d: `M 160 160 L ${160 + start.x} ${160 + start.y} A 148 148 0 0 1 ${160 + end.x} ${160 + end.y} Z`,
      fill: prize.color,
      stroke: "var(--background)",
      "stroke-width": "3",
    });
    const text = svgElement("text", {
      x: 160 + label.x,
      y: 160 + label.y,
      class: points >= 20 ? "wheel-label wheel-label-light" : "wheel-label",
    });

    text.textContent = `${points}`;
    group.append(wedge, text);
    container.append(group);
  });
}

function pointOnCircle(radius, angle) {
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
}

function updateSpinnerStats(results) {
  const total = results.reduce((sum, points) => sum + points, 0);
  animateNumber(document.querySelector("#spin-total"), total);
  animateNumber(document.querySelector("#spin-count"), results.length);
  animateNumber(
    document.querySelector("#lucky-count"),
    results.filter((points) => points === 50).length,
  );
  if (results.length) {
    animateNumber(
      document.querySelector("#spin-average"),
      total / results.length,
      { decimals: 2, suffix: " pts" },
    );
  } else {
    document.querySelector("#spin-average").textContent = "—";
  }
  document.querySelector("#spin-expected-average").textContent = `${SPINNER_EXPECTED_VALUE.toFixed(2)} pts`;
  document.querySelector("#spin-expected-deviation").textContent = `${Math.sqrt(SPINNER_VARIANCE).toFixed(2)} pts`;

  const breakdown = document.querySelector("#prize-breakdown");
  const previousCounts = new Map(
    [...breakdown.querySelectorAll(".outcome-row")].map((row) => [
      Number(row.dataset.points),
      Number(row.querySelector(".outcome-count").dataset.currentNumber) || 0,
    ]),
  );
  breakdown.replaceChildren(...SPINNER_PRIZES.map((prize) => {
    const count = results.filter((points) => points === prize.points).length;
    const observed = results.length ? (count / results.length) * 100 : 0;
    const chance = SPINNER_SEGMENTS.filter((points) => points === prize.points).length
      / SPINNER_SEGMENTS.length;
    const row = document.createElement("div");
    row.className = "outcome-row";
    row.dataset.points = String(prize.points);
    row.innerHTML = `
      <span class="outcome-name"><i class="outcome-dot" style="background:${prize.color}"></i>${prize.points} pts</span>
      <span>${chance * 100}%</span>
      <span class="outcome-observed"><span class="outcome-count">0</span> <small>(<span class="outcome-percent">0</span>)</small></span>
    `;
    animateNumber(row.querySelector(".outcome-count"), count, {
      startValue: previousCounts.get(prize.points) ?? 0,
    });
    animateNumber(row.querySelector(".outcome-percent"), observed, {
      decimals: 1,
      suffix: "%",
    });
    return row;
  }));

  const recent = document.querySelector("#recent-spins");
  const latest = results.slice(-12).reverse();
  recent.replaceChildren(
    ...(latest.length
      ? latest.map((points, index) => {
          const chip = document.createElement("span");
          chip.className = "recent-chip";
          chip.style.animationDelay = `${Math.min(index * 35, 350)}ms`;
          chip.textContent = `${points} pts`;
          return chip;
        })
      : [messageElement("No spins yet")]),
  );
}

function spinnerWinMessage(points) {
  if (points === 0) return "No points this time — spin again!";
  if (points === 50) return "Super lucky! You won 50 points!";
  return `Congrats! You won ${points} points!`;
}

function spinnerBatchMessage(results) {
  const total = results.reduce((sum, points) => sum + points, 0);
  const luckyWins = results.filter((points) => points === 50).length;
  const bonus = luckyWins ? ` · ${luckyWins} lucky 50-point win${luckyWins === 1 ? "" : "s"}` : "";
  return `${results.length} spins · you won ${total} points${bonus}!`;
}

function setupCoin() {
  const message = document.querySelector("#coin-message");
  const coin = document.querySelector("#coin-face");
  const buttons = [
    document.querySelector("#flip-one"),
    document.querySelector("#flip-many"),
    document.querySelector("#flip-many-large"),
  ];
  const flips = [];
  let guess = "heads";
  let lastGuess = guess;
  let wins = 0;

  document.querySelectorAll("[data-guess]").forEach((button) => {
    button.addEventListener("click", () => {
      guess = button.dataset.guess;
      document.querySelectorAll("[data-guess]").forEach((choice) => {
        const selected = choice === button;
        choice.classList.toggle("is-selected", selected);
        choice.setAttribute("aria-pressed", String(selected));
      });
      if (flips.length) showMessage(message, coinMessage(flips.at(-1), lastGuess));
    });
  });

  buttons[0].addEventListener("click", () => flip(1));
  buttons[1].addEventListener("click", () => flip(50));
  buttons[2].addEventListener("click", () => flip(10000));

  async function flip(trials) {
    const requestedGuess = guess;
    setBusy(buttons, true);

    try {
      const data = await postJson("/api/coin", { guess: requestedGuess, trials });
      flips.push(...data.results);
      lastGuess = requestedGuess;
      wins += data.wins;
      const last = flips.at(-1);
      renderCoin(last);
      updateCoinStats(flips, wins);
      showMessage(message, coinMessage(last, requestedGuess));
    } catch (error) {
      showMessage(message, error.message, true);
    } finally {
      setBusy(buttons, false);
    }
  }
}

function renderCoin(side) {
  const coin = document.querySelector("#coin-face");
  coin.classList.remove("is-flipping");
  void coin.offsetWidth;
  coin.classList.add("is-flipping");
  document.querySelector("#coin-letter").textContent = side === "heads" ? "H" : "T";
  document.querySelector("#coin-side").textContent = side;
  coin.setAttribute("aria-label", `Coin landed ${side}`);
}

function coinMessage(side, guess) {
  return side === guess ? `You called it — ${side}!` : `Missed — it was ${side}.`;
}

function updateCoinStats(flips, wins) {
  const heads = flips.filter((side) => side === "heads").length;
  const headsPercent = (heads / flips.length) * 100;
  const streaks = longestStreaks(flips);
  const winRate = (wins / flips.length) * 100;

  animateNumber(document.querySelector("#flip-count"), flips.length);
  animateNumber(document.querySelector("#heads-percent"), headsPercent, {
    decimals: 1,
    suffix: "%",
  });
  animateNumber(document.querySelector("#coin-win-rate"), winRate, {
    decimals: 1,
    suffix: "%",
  });
  animateNumber(document.querySelector("#coin-wins"), wins, { suffix: " calls right" });
  animateNumber(
    document.querySelector("#longest-streak"),
    Math.max(streaks.heads, streaks.tails),
  );
  animateNumber(document.querySelector("#streak-heads"), streaks.heads);
  animateNumber(document.querySelector("#streak-tails"), streaks.tails);

  const points = [];
  let runningHeads = 0;
  flips.forEach((side, index) => {
    if (side === "heads") runningHeads += 1;
    points.push({
      x: 2 + (index / Math.max(flips.length - 1, 1)) * 596,
      y: 2 + (1 - runningHeads / (index + 1)) * 196,
    });
  });

  const sampled = samplePoints(points, 140);
  const path = sampled.length === 1
    ? `M 2 ${sampled[0].y.toFixed(2)} L 598 ${sampled[0].y.toFixed(2)}`
    : sampled.map((point, index) =>
        `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`,
      ).join(" ");
  const chartPath = document.querySelector("#coin-chart-path");
  document.querySelector("#coin-chart-backdrop").setAttribute("d", path);
  chartPath.setAttribute("d", path);

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    chartPath.style.strokeDasharray = "none";
    chartPath.style.strokeDashoffset = "0";
    return;
  }

  const pathLength = chartPath.getTotalLength();
  chartPath.style.transition = "none";
  chartPath.style.strokeDasharray = `${pathLength}`;
  chartPath.style.strokeDashoffset = `${pathLength}`;
  void chartPath.getBoundingClientRect();
  chartPath.style.transition = "";
  requestAnimationFrame(() => {
    chartPath.style.strokeDashoffset = "0";
  });
}

function longestStreaks(results) {
  let previous = null;
  let run = 0;
  let heads = 0;
  let tails = 0;

  results.forEach((side) => {
    run = side === previous ? run + 1 : 1;
    previous = side;
    if (side === "heads") heads = Math.max(heads, run);
    else tails = Math.max(tails, run);
  });

  return { heads, tails };
}

function samplePoints(points, maximum) {
  if (points.length <= maximum) return points;
  const step = (points.length - 1) / (maximum - 1);
  return Array.from({ length: maximum }, (_, index) => points[Math.round(index * step)]);
}

function setupDice() {
  const message = document.querySelector("#dice-message");
  const buttons = [
    document.querySelector("#roll-one"),
    document.querySelector("#roll-many"),
    document.querySelector("#roll-many-large"),
  ];
  const sums = [];
  let bet = "low";
  let wager = 10;
  let netBalance = 0;
  const betResults = {
    low: { wins: 0, trials: 0 },
    seven: { wins: 0, trials: 0 },
    high: { wins: 0, trials: 0 },
  };

  renderDice([3, 4]);
  updateDiceStats(sums, betResults, bet, netBalance, wager);

  document.querySelectorAll("[data-bet]").forEach((button) => {
    button.addEventListener("click", () => {
      bet = button.dataset.bet;
      selectChoice("[data-bet]", button);
      updateDiceStats(sums, betResults, bet, netBalance, wager);
    });
  });
  document.querySelectorAll("[data-wager]").forEach((button) => {
    button.addEventListener("click", () => {
      wager = Number(button.dataset.wager);
      selectChoice("[data-wager]", button);
      updateDiceStats(sums, betResults, bet, netBalance, wager);
    });
  });

  buttons[0].addEventListener("click", () => roll(1));
  buttons[1].addEventListener("click", () => roll(50));
  buttons[2].addEventListener("click", () => roll(10000));

  async function roll(trials) {
    const requestedBet = bet;
    const requestedWager = wager;
    setBusy(buttons, true);

    try {
      const { results } = await postJson("/api/dice", {
        bet: requestedBet,
        wager: requestedWager,
        trials,
      });
      sums.push(...results.map((result) => result.sum));
      betResults[requestedBet].trials += results.length;
      betResults[requestedBet].wins += results.filter((result) => result.won).length;
      netBalance += results.reduce((total, result) => total + result.delta, 0);
      const last = results.at(-1);
      renderDice(last.dice);
      animateNumber(document.querySelector("#dice-sum"), last.sum);
      showMessage(
        message,
        last.won ? `You won +${last.delta} pts!` : `Missed (${last.delta} pts)`,
      );
      updateDiceStats(sums, betResults, bet, netBalance, wager);
    } catch (error) {
      showMessage(message, error.message, true);
    } finally {
      setBusy(buttons, false);
    }
  }
}

function selectChoice(selector, selectedButton) {
  document.querySelectorAll(selector).forEach((button) => {
    const selected = button === selectedButton;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

function renderDice(values) {
  values.forEach((value, index) => {
    const die = document.querySelector(index === 0 ? "#die-one" : "#die-two");
    die.replaceChildren();
    die.setAttribute("aria-label", `Die showing ${value}`);
    for (const position of DIE_PIPS[value]) {
      const pip = document.createElement("span");
      pip.className = "pip";
      pip.style.gridArea = `${Math.ceil(position / 3)} / ${((position - 1) % 3) + 1}`;
      pip.style.animationDelay = `${position * 35}ms`;
      die.append(pip);
    }
  });
}

function updateDiceStats(sums, betResults, bet, netBalance, wager) {
  const count = sums.length;
  const mean = count
    ? sums.reduce((total, sum) => total + sum, 0) / count
    : null;
  const frequencies = Object.fromEntries(DICE_SUMS.map((sum) => [sum, 0]));
  sums.forEach((sum) => {
    frequencies[sum] += 1;
  });
  const maximumFrequency = Math.max(...Object.values(frequencies));
  const modes = count
    ? DICE_SUMS.filter((sum) => frequencies[sum] === maximumFrequency)
    : [];
  const sampleDeviation = count > 1
    ? Math.sqrt(sums.reduce((total, sum) => total + (sum - mean) ** 2, 0) / (count - 1))
    : null;
  const selectedBet = betResults[bet];

  animateNumber(document.querySelector("#roll-count"), count);
  if (mean === null) document.querySelector("#sample-mean").textContent = "—";
  else animateNumber(document.querySelector("#sample-mean"), mean, { decimals: 2 });
  if (sampleDeviation === null) {
    document.querySelector("#sample-deviation").textContent = "—";
  } else {
    animateNumber(document.querySelector("#sample-deviation"), sampleDeviation, { decimals: 2 });
  }
  if (selectedBet.trials) {
    animateNumber(
      document.querySelector("#dice-win-rate"),
      (selectedBet.wins / selectedBet.trials) * 100,
      { decimals: 1, suffix: "%" },
    );
  } else {
    document.querySelector("#dice-win-rate").textContent = "—";
  }
  animateNumber(
    document.querySelector("#dice-theory-win-rate"),
    DICE_WIN_PROBABILITIES[bet] * 100,
    { decimals: 1, suffix: "%" },
  );
  animateNumber(document.querySelector("#dice-expected-net"), -wager / 6, {
    decimals: 2,
    suffix: " pts",
    signed: true,
  });
  animateNumber(document.querySelector("#dice-balance"), netBalance, {
    suffix: " pts",
    signed: true,
  });
  const diceMode = modes.length
    ? modes.join(", ")
    : "—";
  document.querySelector("#dice-mode").textContent = diceMode;

  const chart = document.querySelector("#dice-chart");
  if (!count) {
    chart.replaceChildren();
    return;
  }
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const columns = DICE_SUMS.map((sum) => {
    const observedPercent = (frequencies[sum] / count) * 100;
    const expectedPercent = (DICE_WAYS[sum] / 36) * 100;
    const targetHeight = Math.min(100, (observedPercent / 25) * 100);
    const column = document.createElement("div");
    column.className = "distribution-column";
    column.innerHTML = `
      <span class="distribution-value">0%</span>
      <span class="distribution-bar-wrap" title="Sum ${sum}: ${frequencies[sum]} observed rolls, ${expectedPercent.toFixed(1)}% theoretical">
        <i class="distribution-theory" style="bottom:${Math.min(100, (expectedPercent / 25) * 100)}%;transform:scaleX(0)"></i>
        <i class="distribution-bar ${sum === sums.at(-1) ? "is-last" : ""}" style="height:0%"></i>
      </span>
      <span class="distribution-label">${sum}</span>
    `;
    animateNumber(column.querySelector(".distribution-value"), observedPercent, {
      decimals: 0,
      suffix: "%",
    });
    column.querySelector(".distribution-bar").dataset.targetHeight = String(targetHeight);
    return column;
  });
  chart.replaceChildren(...columns);

  if (reducedMotion) {
    columns.forEach((column) => {
      const bar = column.querySelector(".distribution-bar");
      bar.style.height = `${bar.dataset.targetHeight}%`;
      column.querySelector(".distribution-theory").style.transform = "scaleX(1)";
    });
    return;
  }

  requestAnimationFrame(() => {
    columns.forEach((column, index) => {
      const bar = column.querySelector(".distribution-bar");
      bar.style.transitionDelay = `${Math.min(index * 45, 450)}ms`;
      bar.style.height = `${bar.dataset.targetHeight}%`;
      column.querySelector(".distribution-theory").style.transform = "scaleX(1)";
    });
  });
}

function messageElement(message) {
  const element = document.createElement("span");
  element.className = "muted-text";
  element.textContent = message;
  return element;
}

function delay(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function applyTheme(theme, persist = true) {
  const isDark = theme === "dark";
  const nextLabel = isDark ? "Switch to light mode" : "Switch to dark mode";
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute("aria-label", nextLabel);
  themeToggle.setAttribute("aria-pressed", String(isDark));
  themeToggle.setAttribute("title", nextLabel);
  document.querySelector("#theme-icon").textContent = isDark ? "☀" : "☾";
  document.querySelector('meta[name="theme-color"]').content = isDark ? "#1b1a21" : "#f8f6fc";

  if (persist) localStorage.setItem("spin-and-win-theme", theme);
}
