# Pocket Yield Submission Kit

## Track

**Track 3: DeFi UX Challenge**

Pocket Yield is positioned as a savings-account-style front end for LI.FI Earn:

- users choose a comfort level instead of decoding raw DeFi jargon
- the app recommends a vault using live Earn metadata
- Composer builds the route and the interface explains it in plain language
- wallet execution supports approval plus deposit in the same surface

## Demo flow

Use this exact order for the demo recording:

1. Open `http://localhost:3000`
2. Show the three strategy cards and explain the product thesis: "hide the mullet, keep the yield"
3. Start on `Edge Play` to guarantee a live quote on load
4. Click `Connect wallet`
5. Show the quote panel updating with route, fee estimate, and expected received value
6. Switch to `Safe Parking` and show how the app realigns chain and token for a calmer deposit path
7. Click `Approve & deposit`
8. Confirm the approval transaction if the source asset is ERC-20
9. Confirm the Composer transaction
10. Return to the portfolio panel and refresh after confirmation

## Chinese tweet draft

```text
Pocket Yield：把 DeFi 收益做成“像存钱一样简单”的体验。

用户不用先理解 vault / route / bridge，只需要选择自己的风险偏好，Pocket Yield 会基于 @lifiprotocol Earn 数据自动推荐金库，并用 Composer 完成一键执行。

这次我参加的是 Track 3: DeFi UX Challenge

Demo:
[填入视频或链接]

Live app / Repo:
[填入链接]

@lifiprotocol @brucexu_eth
```

## English tweet draft

```text
Pocket Yield turns DeFi yield into a savings-account-style flow.

Instead of asking users to decode vaults, bridges, and routes, it lets them pick a comfort level, recommends a vault using live LI.FI Earn data, and explains the Composer route in plain language before execution.

Track: DeFi UX Challenge

Demo:
[insert video or link]

Live app / Repo:
[insert link]

@lifiprotocol @kenny_io
```

## Brief write-up draft

### What it does

Pocket Yield is a lightweight yield front end that makes DeFi deposits feel like moving money into a savings pocket. The interface recommends a route based on user comfort level, shows why the vault was selected, and translates route steps into human language.

### How it uses the Earn API

- Earn Data API powers vault discovery and strategy selection
- Earn portfolio endpoint reads live user positions after deposit
- Composer quote builds the transaction path and returns the wallet-ready transaction request

### What comes next

- add more profile types such as salary parking, treasury mode, and first-time onboarding
- support withdrawals with the same simplified explanation layer
- persist route history and personalized vault preferences

### API feedback

- unfiltered vault discovery currently seems inconsistent, so filtering with `minTvlUsd` produced more reliable results
- the two-service model is powerful, but product builders benefit from a clearer "human explanation" layer around route outputs

## Support needed from the human teammate

1. Registration confirmed in the official Google Form
2. Wallet with a small amount of ETH or stablecoins for the demo
3. Optional LI.FI Partner Portal API key in case anonymous Composer quotes are restricted later
4. Final screen recording and submission tweet posting inside the required window
