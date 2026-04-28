const STORAGE_KEY = 'dorm-marketplace-state'
const LOCK_KEY = 'dorm-marketplace-lock'
const CHANNEL_NAME = 'dorm-marketplace-events'
const MAX_ACTIVITY = 12

export const CLAIM_HOLD_MS = 45_000
export const DEMO_ITEM_ID = 'algorithms-copy'

export const PERSONAS = [
  { id: 'seller-maya', name: 'Maya', role: 'seller' },
  { id: 'seller-noah', name: 'Noah', role: 'seller' },
  { id: 'buyer-aria', name: 'Aria', role: 'buyer' },
  { id: 'buyer-leo', name: 'Leo', role: 'buyer' },
  { id: 'buyer-zara', name: 'Zara', role: 'buyer' },
]

const channel =
  typeof window !== 'undefined' && 'BroadcastChannel' in window
    ? new BroadcastChannel(CHANNEL_NAME)
    : null

function now() {
  return Date.now()
}

function findPersona(personaId) {
  return PERSONAS.find((persona) => persona.id === personaId)
}

function seedState() {
  return {
    revision: 1,
    items: [
      {
        id: DEMO_ITEM_ID,
        title: 'Algorithms textbook, 3rd edition',
        category: 'Textbook',
        price: '$25',
        location: 'Maple Hall front desk',
        condition: 'Good',
        description: 'Single used copy with notes in chapter 5.',
        sellerId: 'seller-maya',
        sellerName: 'Maya',
        status: 'available',
        createdAt: now(),
        claim: null,
      },
      {
        id: 'chair-01',
        title: 'Mesh desk chair',
        category: 'Furniture',
        price: '$18',
        location: 'Oak Hall lounge',
        condition: 'Fair',
        description: 'Rolls fine, one armrest has a scuff.',
        sellerId: 'seller-noah',
        sellerName: 'Noah',
        status: 'available',
        createdAt: now() - 8_000,
        claim: null,
      },
      {
        id: 'fridge-01',
        title: 'Mini fridge',
        category: 'Appliance',
        price: '$40',
        location: 'Pine Hall loading zone',
        condition: 'Like new',
        description: 'Clean interior, freezer tray included.',
        sellerId: 'seller-maya',
        sellerName: 'Maya',
        status: 'available',
        createdAt: now() - 14_000,
        claim: null,
      },
    ],
    activity: [
      createActivity('listing', 'Listed', 'Dorm Marketplace seeded with launch inventory.'),
    ],
  }
}

function createActivity(type, label, message) {
  return {
    id: crypto.randomUUID(),
    type,
    label,
    message,
    timestamp: now(),
  }
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function readRawState() {
  const saved = window.localStorage.getItem(STORAGE_KEY)
  if (!saved) {
    const initial = seedState()
    writeRawState(initial)
    return initial
  }

  try {
    return JSON.parse(saved)
  } catch {
    const reset = seedState()
    writeRawState(reset)
    return reset
  }
}

function writeRawState(state) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  channel?.postMessage({ revision: state.revision })
}

function trimActivity(activity) {
  return activity.slice(0, MAX_ACTIVITY)
}

function expireClaims(state) {
  let changed = false
  const timestamp = now()

  state.items = state.items.map((item) => {
    if (item.status !== 'claimed' || !item.claim) {
      return item
    }

    if (item.claim.expiresAt > timestamp) {
      return item
    }

    changed = true
    state.activity.unshift(
      createActivity(
        'expired',
        'Expired',
        `${item.title} hold expired and returned to available inventory.`,
      ),
    )

    return {
      ...item,
      status: 'available',
      claim: null,
    }
  })

  if (changed) {
    state.revision += 1
    state.activity = trimActivity(state.activity)
  }

  return changed
}

async function withMarketplaceLock(work) {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(LOCK_KEY, work)
  }

  return work()
}

async function mutateState(mutator) {
  return withMarketplaceLock(async () => {
    const state = clone(readRawState())
    expireClaims(state)
    const result = mutator(state)

    if (!result.ok) {
      if (result.refresh) {
        writeRawState(state)
      }
      return result
    }

    state.revision += 1
    state.activity = trimActivity(state.activity)
    writeRawState(state)
    return { ...result, state }
  })
}

function getItem(state, itemId) {
  return state.items.find((item) => item.id === itemId)
}

function canManage(item, actorId) {
  return item.sellerId === actorId
}

export function getMarketplaceState() {
  const state = clone(readRawState())
  const changed = expireClaims(state)

  if (changed) {
    writeRawState(state)
  }

  const statusOrder = {
    available: 0,
    claimed: 1,
    sold: 2,
    removed: 3,
  }

  state.items.sort((left, right) => {
    const byStatus = statusOrder[left.status] - statusOrder[right.status]
    if (byStatus !== 0) {
      return byStatus
    }

    return right.createdAt - left.createdAt
  })

  return state
}

export function subscribeToMarketplace(listener) {
  const handleStorage = (event) => {
    if (event.key === STORAGE_KEY) {
      listener()
    }
  }

  const handleChannel = () => {
    listener()
  }

  window.addEventListener('storage', handleStorage)
  channel?.addEventListener('message', handleChannel)

  return () => {
    window.removeEventListener('storage', handleStorage)
    channel?.removeEventListener('message', handleChannel)
  }
}

export async function syncExpiredClaims() {
  return withMarketplaceLock(async () => {
    const state = clone(readRawState())
    const changed = expireClaims(state)

    if (changed) {
      writeRawState(state)
    }

    return changed
  })
}

export async function addListing(input) {
  return mutateState((state) => {
    const seller = findPersona(input.sellerId)
    if (!seller || seller.role !== 'seller') {
      return { ok: false, message: 'Choose a valid seller profile.' }
    }

    if (!input.title.trim() || input.title.trim().length < 3) {
      return { ok: false, message: 'Item title must be at least 3 characters.' }
    }

    if (!input.location.trim()) {
      return { ok: false, message: 'Pickup zone is required so buyers know where to meet.' }
    }

    const item = {
      id: crypto.randomUUID(),
      title: input.title.trim(),
      category: input.category,
      price: input.price.trim(),
      location: input.location.trim(),
      condition: input.condition,
      description: input.description.trim() || 'No extra notes provided.',
      sellerId: seller.id,
      sellerName: seller.name,
      status: 'available',
      createdAt: now(),
      claim: null,
    }

    state.items.unshift(item)
    state.activity.unshift(
      createActivity('listing', 'Listed', `${seller.name} listed ${item.title}.`),
    )

    return {
      ok: true,
      message: `${item.title} is live in the marketplace.`,
      item,
    }
  })
}

export async function claimItem(itemId, actorId) {
  return mutateState((state) => {
    const actor = findPersona(actorId)
    const item = getItem(state, itemId)

    if (!actor || actor.role !== 'buyer') {
      return { ok: false, message: 'Only buyer profiles can claim an item.' }
    }

    if (!item || item.status === 'removed') {
      return { ok: false, message: 'This listing is no longer available.' }
    }

    if (item.sellerId === actor.id) {
      return { ok: false, message: 'Sellers cannot claim their own listing.' }
    }

    if (item.status !== 'available') {
      return {
        ok: false,
        message: `${item.title} is no longer available. Refreshing the latest state.`,
      }
    }

    item.status = 'claimed'
    item.claim = {
      claimerId: actor.id,
      claimerName: actor.name,
      claimedAt: now(),
      expiresAt: now() + CLAIM_HOLD_MS,
    }

    state.activity.unshift(
      createActivity('claim', 'Claimed', `${actor.name} placed a pickup hold on ${item.title}.`),
    )

    return {
      ok: true,
      message: `${actor.name} successfully claimed ${item.title}.`,
      item,
      itemId,
    }
  })
}

export async function confirmHandoff(itemId, actorId) {
  return mutateState((state) => {
    const item = getItem(state, itemId)

    if (!item || item.status === 'removed') {
      return { ok: false, message: 'This listing is no longer active.' }
    }

    if (
      item.status !== 'claimed' ||
      !item.claim ||
      (item.sellerId !== actorId && item.claim.claimerId !== actorId)
    ) {
      return { ok: false, message: 'Only the seller or active claimer can confirm handoff.' }
    }

    item.status = 'sold'
    item.soldAt = now()
    item.claim = null

    state.activity.unshift(
      createActivity('sold', 'Sold', `${item.title} was marked sold after in-person handoff.`),
    )

    return {
      ok: true,
      message: `${item.title} is now marked sold.`,
      item,
      itemId,
    }
  })
}

export async function releaseClaim(itemId, actorId) {
  return mutateState((state) => {
    const item = getItem(state, itemId)

    if (!item || item.status !== 'claimed' || item.claim?.claimerId !== actorId) {
      return { ok: false, message: 'Only the active claimer can release this hold.' }
    }

    item.status = 'available'
    item.claim = null

    state.activity.unshift(
      createActivity('expired', 'Released', `${item.title} was released back to the marketplace.`),
    )

    return {
      ok: true,
      message: `${item.title} is available again.`,
      item,
      itemId,
    }
  })
}

export async function markItemSold(itemId, actorId) {
  return mutateState((state) => {
    const item = getItem(state, itemId)

    if (!item || item.status === 'removed') {
      return { ok: false, message: 'This listing is already gone.' }
    }

    if (!canManage(item, actorId)) {
      return { ok: false, message: 'Only the seller can mark this listing sold.' }
    }

    item.status = 'sold'
    item.claim = null
    item.soldAt = now()

    state.activity.unshift(
      createActivity('sold', 'Sold', `${item.title} was closed by the seller.`),
    )

    return {
      ok: true,
      message: `${item.title} has been marked sold.`,
      item,
      itemId,
    }
  })
}

export async function removeListing(itemId, actorId) {
  return mutateState((state) => {
    const item = getItem(state, itemId)

    if (!item) {
      return { ok: false, message: 'Listing not found.' }
    }

    if (!canManage(item, actorId)) {
      return { ok: false, message: 'Only the seller can force remove this listing.' }
    }

    item.status = 'removed'
    item.claim = null
    item.removedAt = now()

    state.activity.unshift(
      createActivity('remove', 'Removed', `${item.title} was removed by the seller.`),
    )

    return {
      ok: true,
      message: `${item.title} has been removed immediately.`,
      item,
      itemId,
    }
  })
}

export async function relistDemoItem() {
  return mutateState((state) => {
    const item = getItem(state, DEMO_ITEM_ID)

    if (!item) {
      return { ok: false, message: 'Demo listing is missing.' }
    }

    item.status = 'available'
    item.claim = null
    delete item.soldAt
    delete item.removedAt

    state.activity.unshift(
      createActivity('listing', 'Reset', `${item.title} was reset for another collision test.`),
    )

    return {
      ok: true,
      message: `${item.title} is reset and available again.`,
      item,
      itemId: item.id,
    }
  })
}

export async function runCollisionSimulation() {
  await relistDemoItem()

  const [first, second] = await Promise.all([
    claimItem(DEMO_ITEM_ID, 'buyer-aria'),
    claimItem(DEMO_ITEM_ID, 'buyer-leo'),
  ])

  const winner = [first, second].find((result) => result.ok)
  const loser = [first, second].find((result) => !result.ok)

  return {
    ok: true,
    message: 'Collision simulation completed.',
    summary: `${winner?.item?.claim?.claimerName ?? 'No buyer'} won the hold. ${loser?.message ?? ''}`.trim(),
  }
}
