# Dorm Marketplace

Small React MVP for a campus used-goods marketplace. It is intentionally focused on the Day 1 flow:

- sellers create listings
- buyers claim available items
- holds expire automatically if pickup never happens
- sellers can mark items sold or remove them immediately
- a built-in collision lab demonstrates that only one concurrent claim succeeds

## Run locally

```bash
npm install
npm run dev
```

## Notes

- State is stored in `localStorage` so the prototype survives refreshes.
- Marketplace writes go through a single mutation path guarded by the browser Lock Manager API when available.
- No payments or backend services are included in this MVP.
