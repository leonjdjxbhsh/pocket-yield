# Pocket Yield

## What it does

Pocket Yield is a lightweight yield front end that makes DeFi deposits feel like moving money into a savings pocket. Instead of showing a raw vault table, it starts from user comfort level, recommends a live vault, explains the route in plain language, and lets the user execute the transaction directly from the same screen.

## How it uses LI.FI Earn and Composer

- LI.FI Earn Data API powers vault discovery and recommendation scoring
- LI.FI Earn portfolio positions power the post-deposit verification view
- LI.FI Composer quote powers the wallet-ready transaction route, including swap / bridge / deposit paths when needed

## Why this is a UX-first product

- strategy cards replace raw protocol jargon
- the selected vault comes with plain-language reasoning and warnings
- the quote panel translates route steps into an understandable narrative
- one screen covers discovery, execution, and verification

## What I would build next

- add withdrawal flows with the same explanation layer
- add first-time-user onboarding and treasury modes
- personalize recommendations based on wallet balances and prior positions

## API feedback

- filtering vault discovery with `minTvlUsd` produced more reliable data than an unfiltered query
- the two-service architecture is powerful, and product builders benefit from a UI layer that explicitly maps discovery vs execution responsibilities
