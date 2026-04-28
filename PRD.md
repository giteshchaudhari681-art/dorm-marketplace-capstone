# Dorm Marketplace PRD

## 1. Scope Cut

1. Payments are out of scope because the MVP only needs to coordinate an in-person handoff, not process money.
2. Live chat is out of scope because pickup intent can be expressed through a claim hold without building a messaging system.
3. Advanced search and filtering are out of scope because a small Day 1 inventory can be browsed directly without search infrastructure.

## 2. MVP Features

1. Sellers can create listings with item details, pickup location, and condition so other students can evaluate the item.
2. Buyers can browse current listings and place a temporary claim hold on an available item.
3. The system tracks listing state changes from available to claimed to sold or removed, including automatic claim expiration.

## 3. Acceptance Criteria

1. Given an item is available, when a buyer clicks `Claim Item`, then the item moves to `claimed`, the claimer is recorded, and a pickup expiration timer starts.
2. Given an item is already claimed by another buyer, when a second buyer tries to claim it, then the second claim is rejected and the UI shows that the item is no longer available.
3. Given an item is claimed and the pickup timer expires before handoff confirmation, when the expiration is reached, then the claim is cleared and the item returns to `available`.
