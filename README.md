# Qisma — Split Bills, Settle Up

A shared-expense sheet for flatmates, trips and group dinners. Add the people, add what each thing cost and who paid, and the page keeps a running balance and tells you the shortest list of payments that clears everyone up.

## What it does

- Keeps a balance for each person: what they paid minus their share of everything they were part of.
- Splits an amount evenly, in piasters, so the shares always add back up to the total instead of leaving a rounding gap.
- Settles the group with a greedy match: the biggest debtor pays the biggest creditor, then the next, until nobody owes anything. That usually needs far fewer payments than paying everyone back individually.
- Refuses to remove a person who paid for an expense until that expense is deleted, so balances can never drift.
- Stores the sheet in `localStorage`, so it survives a reload. Nothing leaves the machine.

## Built with

Plain HTML, CSS and JavaScript. No frameworks, no build step, no dependencies.

```
index.html   people, expense form, balances, history
styles.css   layout and the balance colours
app.js       storage, the split, the settlement, rendering
```

## Running it

Open `index.html` in a browser, or serve the folder:

```
python3 -m http.server 8000
```
