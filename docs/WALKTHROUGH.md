# FixLoop walkthrough · One pothole, one work order

[Try FixLoop](https://fixloop-lac.vercel.app/) · [Run locally](../README.md#run-locally) · [Read the technical audit](AUDIT.md)

A crew marks a pothole repaired. The next morning, a parent still has to steer around it on the school run. **Who can challenge the closure, and what happens to the original evidence?**

FixLoop keeps the reports, repair attempts and decisions together under one case ID. A crew submits evidence, a reviewer can send the work back, and the reporting citizen can dispute a repair. Follow the same pothole through both parts below. The hosted and offline versions use separate data, so create a fresh case in each.

## 1. Try the citizen experience online

No account or API key is needed for this part. Use fictional details and a public landmark. The prototype simulates dispatch and deadlines. It does not contact a city or emergency service.

1. Open [FixLoop](https://fixloop-lac.vercel.app/) and choose **Continue as guest**. Select **Hide sample cases** to see just your own work. Examples are read-only.
2. Select **Change location**, type **Bengaluru**, then select **Find on map**. Drag the pin to a public road and select **Show this location**. The issue map moves there. You can also use GPS or enter coordinates.
3. Select **Report an issue**. Enter *Deep pothole beside the school crossing. Cyclists are swerving into traffic.* Check that the category is **Road damage**, enter **8** people affected and verify the pin. A photo is optional.
4. Select **Submit report**. The map centres on a labelled pothole pin. Open it and note the **FL** case number and **WO** work order number. Expand **Why this priority?** to check the calculation below.
5. Repeat the same report at the same pin. A nearby warning can appear before submission. Open the case again and look for two reports under the same work order. A second submission from the same identity does not add a second citizen.
6. Open **Analytics** and select the road damage count to inspect the underlying case. **Activity log** shows the sequence of decisions. **My reports** lets you return to the case later in the same browser.

**Why high priority?** For a fresh case using local rules, road damage contributes 20 points, the hazard contributes 35 and eight people contribute 2. The total is **57/100**, giving the case a six-hour initial target. A second hazard word does not add a second 35-point bonus.

| Score | Priority | Initial target |
| --- | --- | --- |
| 55–100 | High | 6 hours |
| 30–54 | Medium | 24 hours |
| 0–29 | Low | 72 hours |

The **100 m** warning helps the reporter notice active cases they can already see. The server separately checks the category, distance of **45 m or less**, asset identifiers and text similarity before merging. Citizens see their own reports and optional examples. Other residents' exact locations and photos are private.

## 2. Demonstrate the repair loop in three minutes

Use the standalone presentation to show every role without staff passwords. From the repository root, install dependencies and build once with Node.js 22 or newer.

```sh
npm ci
npm run presentation
```

Open `presentation/FixLoop.html` in Chromium with browser storage enabled. It works offline. Prepare two different fictional images showing a damaged road and a repaired road. The simulation uses local rules, sample coordinates and manual review. It does not run the Python agents or an online vision model.

To switch roles, close the case, use **Staff access**, select a role and choose **Enter operations center**. To change staff roles, first select **Exit staff mode** → **Return to citizen view**. Reopen the same case under **Work orders** each time.

| Time | What to show | What to point out |
| --- | --- | --- |
| 0:00–0:40 | As a citizen, hide samples. Submit the school-crossing example with the damaged-road photo, locality **Market** and **Use sample location**. Submit it again. | Two reports share one work order. Note its ID. |
| 0:40–1:05 | As **Operations admin**, open the case and choose **Request inspection**. | An inspection now stands between the crew and repair submission. |
| 1:05–1:40 | As **Repair crew**, enter inspection findings, select **Record findings** and **Start work**. Attach the original damaged-road photo, add remarks and select **Submit for verification**. | The identical file triggers **Reopened**. Show the original case ID and its history. |
| 1:40–2:05 | Start work again, attach the different repaired-road photo, add remarks and resubmit. | A different file alone cannot establish that a repair succeeded. The case enters **Human review**. |
| 2:05–2:30 | As **Independent reviewer**, compare the images, record observations and choose **Approve repair** if the evidence supports it. | The status is **Verified resolved**. Citizen confirmation is still pending. |
| 2:30–3:00 | Return to the citizen view, open the case, choose **Confirm repair** and show **Analytics**. | The status becomes **Closed**. Show the case history and the change in active workload. |

**A useful alternate ending:** Select **Dispute and reopen** instead of confirming. The same case returns to the crew. If the problem returns *after closure*, a matching nearby report within 30 days can start a new case flagged for possible recurrence.

## 3. What the server actually does

```mermaid
flowchart TD
    A[Citizen report] --> B[Check category and evidence]
    B --> C{Matching open case?}
    C -->|Yes| D[Attach report to existing case]
    C -->|No| E[Create case]
    D --> F[Score priority and route work]
    E --> F
    F --> G[Crew submits repair evidence]
    G --> H{Verification outcome}
    H -->|Failed| I[Reopen same case]
    I --> G
    H -->|Uncertain or high priority| J[Human review]
    J -->|Reject| I
    J -->|Approve| K[Verified resolved]
    H -->|Accepted| K
    K -->|Citizen disputes| I
    K -->|All reporters confirm| L[Closed]
```

- **Intake and routing.** [engine.py](../backend/engine.py) runs the LangGraph workflow. The selected category determines the department. Conflicting evidence triggers inspection. Routing uses two demonstration zones and the workload of available crews.
- **Deadlines.** The server checks open work every 30 seconds. It records a reminder in the final hour and an escalation when the deadline passes. A supervisor can also escalate an active repair with a reason in **Admin queue**. This caps the remaining time at two hours without extending an earlier deadline.
- **Verification.** Exact reuse of an original file reopens the case. With optional vision enabled, the model can compare before and after evidence. High-priority repairs require a human before approval. Missing or inconclusive evidence also goes to review. File comparison cannot prove where a photo was taken.
- **Permissions.** [main.py](../backend/main.py) and [accounts.py](../backend/accounts.py) enforce access on the server. Admins can inspect and escalate. Crews submit repairs for their department. Reviewers approve or reject. Only reporting citizens can confirm or dispute. To test these boundaries, use the [local staff setup](../README.md#staff-setup-and-permissions) with separate accounts.

## What to expect during a demo

| If you see… | What to do |
| --- | --- |
| **Local rules** | Open the guide to see the thresholds. The app can route reports without image AI. |
| A blank map background | Use the issue list and coordinates. Online street tiles and remote place searches require internet access. |
| A slow first load | Allow the free API to wake up. Use the offline presentation if the venue has unreliable connectivity. |
| A missing guest report | Check the original browser profile and sample filters. Guest reports stay separate from registered accounts. Free hosting can reset data on redeployment. |

For reproducible checks, see the [API tests](../tests/api/test_flow.py), [mobile portal walkthrough](../tests/browser/check_portal.py), [simulation tests](../tests/web/demo.test.mjs) and [offline browser check](../tests/browser/check_presentation.py).
