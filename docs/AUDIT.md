# FixLoop competition review

**64/100 for the current submission, including repository evidence.** Independent estimate, not an organizer score. The public-facing risk is presenting a local simulation as a live municipal service. Use the API build to demonstrate the orchestration and authorization.

| Criterion | Score | Judgment |
|---|---:|---|
| Originality of Thought | 18/30 | Nearby duplicates and routing already exist in civic products. The strongest sequence is a failed repair, independent review, citizen dispute and recurrence. No evidence yet of a unique algorithm. |
| Future Readiness | 18/30 | Conditional model integration, fallback and regression tests are useful. No measured model accuracy, drift controls or live city integration. |
| Adaptability and Scalability | 11/20 | Configurable storage and role boundaries help. Full scans, serialized writes and city-specific assumptions constrain growth. |
| Impact and Clarity | 17/20 | Clear reporting and evidence journey with a portable demo. No measured reduction in repeat visits or repair time. |

Reference for existing duplicate suggestions and category-specific routing: [FixMyStreet Pro administrator manual](https://fixmystreet.org/pro-manual/admin-tasks/).

## Corrections and acceptance evidence

Severity refers to the consequence if demonstrated or used as a real service. Regression names below refer to [API tests](../tests/api/test_flow.py), [web tests](../tests/web/demo.test.mjs) and [offline browser tests](../tests/browser/check_presentation.py). These are functional tests on fictional records.

| Severity | Defect and consequence | Change and acceptance check |
|---|---|---|
| High | Example incidents affected dispatch workload and accepted uploads without a real reporter. This skewed assignment and confused evidence ownership. | Read-only samples, separate routing loads, visible labels and hide switch. samples_cannot_receive_evidence_or_bias_routing and demo validation. |
| High | A bare positive model answer could verify the wrong repair. Free text could claim an invented score or deadline. | Require consistent booleans and rationale, defer high priority and contradictions, suppress generated numeric prose. visual_contract, high_risk_even_with_positive_model, conflict_and_model_numbers. |
| High | Nearby numbered assets could be merged, sending one repair for two defects. | Separate disjoint explicit identifiers. asset_separation_and_repeat_counts and demo validation. Unnumbered assets remain ambiguous. |
| High | Conflicting classifications silently changed department. A negated hazard could inflate urgency. | Explicit category, conflict inspection and narrow English negation handling. conflict_and_model_numbers and no_priority_inflation_and_tighter_deadline. No automated reassignment. |
| High | Blank coordinates and implausible estimates passed local demo checks. | Validate ranges, finite coordinates, category, integer estimates and field lengths. validation and demo validation. |
| Medium | Deadline equality differed between worker and analytics. Duplicate confirmations could add misleading history. | Inclusive deadline boundary and single confirmation per reporting session. exact_sla_boundary, linked_privacy_and_consensus. |
| Medium | The demo relied on hosted assets and online map tiles. Map failures left a blank panel. | Bundled local file, location list, manual coordinates, sample pin. Offline Chromium workflow checks no remote calls and analytics widths. Online tile failure path not separately exercised. |
| Medium | Reporting sessions looked like unique people. Simulated routing could be mistaken for municipal dispatch. | Label sessions, simulation and demo deadlines. Browser regression exercises hide samples and role switching. No evidence of comprehension testing. |
| Medium | Dialog and coordinates lacked accessible names or keyboard dismissal. | Labelled controls, Escape handling and focus return. Browser script locates close by accessible name. Full assistive technology audit remains open. |

## Calculation checks

Base points by category are 20, 25, 30, 35 and 40 in the configured order. Add 35 for hazard, 15 for a nearby recent closure, 10 per additional browser identity and up to 25 from the largest population estimate divided by four and rounded down. Cap at 100. At 30 and 55 points the targets shorten to 24 and 6 hours, otherwise low priority gets 72 hours. No duplicate can extend the current deadline. Rework starts a six-hour cycle. These are prototype policy assumptions, not legal or municipal service promises.

One small pothole and one affected person score 20. Repeating from the same session keeps it at 20. A second session reporting a deep pothole and 100,000 affected produces 20 + 35 + 10 + 25 = 90, due six hours from creation. Reports are not added together as population. Browser count is not identity verification. Regression coverage includes priority_limits, matching_and_sla, no_offline_crew and no_priority_inflation_and_tighter_deadline.

## Outstanding acceptance gates

| Severity | Remaining exposure | Required validation before rollout |
|---|---|---|
| High | Standalone presentation and sandbox previews use local storage and simulated staff. The API deployment needs separate staff credentials and a vision key for live model checks. | Verify the API health and release, provision independent accounts and repeat role tests on the target deployment. Confirm judge access while signed out. |
| High | Precise coordinates and evidence may identify people. No tested consent, retention, deletion or media sanitization process. | Use fictional data. Establish retention and consent requirements, test deletion across storage and backups, and evaluate redaction. |
| High | Human confirmation may stall after cookie loss. Model verdicts and duplicate matches can be wrong. | Add account recovery, a disputed-match queue and reviewed timeout policy. Measure false merges and false approvals on labelled local examples. |
| High | Single-process polling and global write lock, including remote inference, can delay urgent cases. | Benchmark concurrent reports and provider timeouts, move inference and timers to durable workers, index spatial queries and test restart recovery. |
| Medium | Two zones, simulated crews, unverified impact and no external delivery receipts. | Pilot one ward with a named operator. Compare duplicate dispatches and confirmed repair time with baseline. Test failed delivery and reassignment. |
| Medium | Keyboard, language and screen-reader support incomplete. | Test focus containment and announcements with assistive technology and Hindi-speaking users. |

No production, compliance, security certification, municipal endorsement, real-world AI accuracy or financial savings claim is supported by this review.
