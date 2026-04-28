import { startTransition, useEffect, useState } from 'react'
import './App.css'
import {
  CLAIM_HOLD_MS,
  DEMO_ITEM_ID,
  PERSONAS,
  addListing,
  claimItem,
  confirmHandoff,
  getMarketplaceState,
  markItemSold,
  releaseClaim,
  relistDemoItem,
  removeListing,
  runCollisionSimulation,
  subscribeToMarketplace,
  syncExpiredClaims,
} from './marketplace'

const SELLERS = PERSONAS.filter((persona) => persona.role === 'seller')

const emptyListingForm = {
  sellerId: SELLERS[0].id,
  title: '',
  category: 'Textbook',
  price: '',
  location: '',
  condition: 'Good',
  description: '',
}

const categoryOptions = ['Textbook', 'Appliance', 'Furniture', 'Bike', 'Electronics', 'Supplies']
const conditionOptions = ['Like new', 'Good', 'Fair']

function App() {
  const [marketplace, setMarketplace] = useState(() => getMarketplaceState())
  const [currentUserId, setCurrentUserId] = useState(PERSONAS[0].id)
  const [listingForm, setListingForm] = useState(emptyListingForm)
  const [feedback, setFeedback] = useState('')
  const [collisionSummary, setCollisionSummary] = useState('')
  const [now, setNow] = useState(() => Date.now())

  const currentUser = PERSONAS.find((persona) => persona.id === currentUserId) ?? PERSONAS[0]
  const activeListings = marketplace.items.filter((item) => item.status !== 'removed')
  const availableCount = activeListings.filter((item) => item.status === 'available').length
  const claimedCount = activeListings.filter((item) => item.status === 'claimed').length
  const soldCount = activeListings.filter((item) => item.status === 'sold').length

  function refreshMarketplace() {
    startTransition(() => {
      setMarketplace(getMarketplaceState())
    })
  }

  useEffect(() => {
    const unsubscribe = subscribeToMarketplace(() => {
      refreshMarketplace()
    })

    const intervalId = window.setInterval(() => {
      setNow(Date.now())
      syncExpiredClaims().then((changed) => {
        if (changed) {
          refreshMarketplace()
        }
      })
    }, 1000)

    return () => {
      unsubscribe()
      window.clearInterval(intervalId)
    }
  }, [])

  function updateListingForm(field, value) {
    setListingForm((current) => ({
      ...current,
      [field]: value,
    }))
  }

  async function handleMarketplaceAction(action) {
    const result = await action()
    refreshMarketplace()
    setFeedback(result.message)
    if (result.itemId === DEMO_ITEM_ID || result.item?.id === DEMO_ITEM_ID) {
      setCollisionSummary('')
    }
  }

  async function handleCreateListing(event) {
    event.preventDefault()
    const result = await addListing(listingForm)
    refreshMarketplace()
    setFeedback(result.message)

    if (result.ok) {
      setListingForm((current) => ({
        ...emptyListingForm,
        sellerId: current.sellerId,
      }))
    }
  }

  async function handleCollisionRun() {
    const result = await runCollisionSimulation()
    refreshMarketplace()
    setFeedback(result.message)
    setCollisionSummary(result.summary)
  }

  return (
    <div className="app-shell">
      <header className="hero-band">
        <div className="hero-copy">
          <p className="eyebrow">Dorm Marketplace MVP</p>
          <h1>Claim campus listings before they disappear in the hallway.</h1>
          <p className="hero-note">
            Students list used gear, buyers place a short pickup hold, and the
            system resolves collisions, ghost buyers, and offline sales without
            a backend.
          </p>
        </div>

        <div className="hero-panel">
          <div className="persona-picker">
            <label htmlFor="actor">Acting as</label>
            <select
              id="actor"
              value={currentUserId}
              onChange={(event) => setCurrentUserId(event.target.value)}
            >
              {PERSONAS.map((persona) => (
                <option key={persona.id} value={persona.id}>
                  {persona.name} ({persona.role})
                </option>
              ))}
            </select>
          </div>
          <p className="persona-detail">
            {currentUser.role === 'seller'
              ? 'Seller controls are enabled on your own listings, including instant sold and remove actions.'
              : 'Buyer actions are enabled on available listings, with a timed hold before pickup.'}
          </p>
          <div className="stat-row">
            <Stat label="Available" value={availableCount} />
            <Stat label="On hold" value={claimedCount} />
            <Stat label="Completed" value={soldCount} />
          </div>
        </div>
      </header>

      {feedback ? <div className="feedback-banner">{feedback}</div> : null}

      <main className="workspace">
        <section className="builder-band">
          <div className="section-heading">
            <p className="eyebrow">Seller Tools</p>
            <h2>Create a listing</h2>
          </div>

          <form className="listing-form" onSubmit={handleCreateListing}>
            <label>
              Seller
              <select
                value={listingForm.sellerId}
                onChange={(event) => updateListingForm('sellerId', event.target.value)}
              >
                {SELLERS.map((seller) => (
                  <option key={seller.id} value={seller.id}>
                    {seller.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Item title
              <input
                value={listingForm.title}
                onChange={(event) => updateListingForm('title', event.target.value)}
                placeholder="Mini fridge, statics textbook, desk chair"
              />
            </label>

            <label>
              Category
              <select
                value={listingForm.category}
                onChange={(event) => updateListingForm('category', event.target.value)}
              >
                {categoryOptions.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Asking price
              <input
                value={listingForm.price}
                onChange={(event) => updateListingForm('price', event.target.value)}
                placeholder="Free, $15, best offer"
              />
            </label>

            <label>
              Pickup zone
              <input
                value={listingForm.location}
                onChange={(event) => updateListingForm('location', event.target.value)}
                placeholder="Maple Hall lobby"
              />
            </label>

            <label>
              Condition
              <select
                value={listingForm.condition}
                onChange={(event) => updateListingForm('condition', event.target.value)}
              >
                {conditionOptions.map((condition) => (
                  <option key={condition} value={condition}>
                    {condition}
                  </option>
                ))}
              </select>
            </label>

            <label className="full-width">
              Notes
              <textarea
                rows="4"
                value={listingForm.description}
                onChange={(event) => updateListingForm('description', event.target.value)}
                placeholder="Include sizing, edition, or pickup timing."
              />
            </label>

            <button type="submit" className="primary-action">
              Publish listing
            </button>
          </form>
        </section>

        <section className="scenario-band">
          <div className="section-heading">
            <p className="eyebrow">Scenario Lab</p>
            <h2>Stress the required edge cases</h2>
          </div>

          <div className="scenario-grid">
            <div className="scenario-card">
              <h3>Concurrency collision</h3>
              <p>
                Runs two claim attempts against the single algorithms book at the
                same time. The store serializes writes so only one hold wins.
              </p>
              <div className="button-row">
                <button type="button" className="primary-action" onClick={handleCollisionRun}>
                  Run dual claim
                </button>
                <button
                  type="button"
                  className="ghost-action"
                  onClick={() =>
                    handleMarketplaceAction(() => relistDemoItem())
                  }
                >
                  Reset demo copy
                </button>
              </div>
              {collisionSummary ? <p className="scenario-result">{collisionSummary}</p> : null}
            </div>

            <div className="scenario-card">
              <h3>Ghost buyer</h3>
              <p>
                Every claim creates a {Math.floor(CLAIM_HOLD_MS / 1000)} second hold.
                If pickup is not confirmed before the timer ends, the listing
                automatically returns to available.
              </p>
            </div>

            <div className="scenario-card">
              <h3>Hallway sale</h3>
              <p>
                When the seller completes a real-world handoff outside the app,
                they can instantly mark the item sold or force remove the listing.
              </p>
            </div>
          </div>
        </section>

        <section className="market-band">
          <div className="section-heading">
            <p className="eyebrow">Marketplace</p>
            <h2>Available and claimed listings</h2>
          </div>

          <div className="listing-grid">
            {activeListings.map((item) => (
              <ListingCard
                key={item.id}
                item={item}
                now={now}
                currentUser={currentUser}
                onClaim={() =>
                  handleMarketplaceAction(() => claimItem(item.id, currentUser.id))
                }
                onConfirm={() =>
                  handleMarketplaceAction(() => confirmHandoff(item.id, currentUser.id))
                }
                onRelease={() =>
                  handleMarketplaceAction(() => releaseClaim(item.id, currentUser.id))
                }
                onSold={() =>
                  handleMarketplaceAction(() => markItemSold(item.id, currentUser.id))
                }
                onRemove={() =>
                  handleMarketplaceAction(() => removeListing(item.id, currentUser.id))
                }
              />
            ))}
          </div>
        </section>

        <section className="activity-band">
          <div className="section-heading">
            <p className="eyebrow">Activity</p>
            <h2>State changes stay visible</h2>
          </div>

          <div className="activity-feed">
            {marketplace.activity.map((entry) => (
              <article key={entry.id} className="activity-row">
                <div>
                  <p className="activity-message">{entry.message}</p>
                  <p className="activity-time">{formatTimestamp(entry.timestamp)}</p>
                </div>
                <span className={`activity-tag activity-${entry.type}`}>{entry.label}</span>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div className="stat-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function ListingCard({
  item,
  now,
  currentUser,
  onClaim,
  onConfirm,
  onRelease,
  onSold,
  onRemove,
}) {
  const claimExpiresIn = item.claim ? Math.max(0, item.claim.expiresAt - now) : 0
  const isSeller = item.sellerId === currentUser.id
  const isClaimer = item.claim?.claimerId === currentUser.id
  const canConfirm = item.status === 'claimed' && (isSeller || isClaimer)

  return (
    <article className="listing-card">
      <div className="listing-topline">
        <span className={`status-pill status-${item.status}`}>{item.status}</span>
        <span className="category-pill">{item.category}</span>
      </div>

      <div className="listing-copy">
        <h3>{item.title}</h3>
        <p className="listing-price">{item.price || 'Offer at pickup'}</p>
        <p>{item.description}</p>
      </div>

      <dl className="listing-meta">
        <div>
          <dt>Seller</dt>
          <dd>{item.sellerName}</dd>
        </div>
        <div>
          <dt>Pickup</dt>
          <dd>{item.location}</dd>
        </div>
        <div>
          <dt>Condition</dt>
          <dd>{item.condition}</dd>
        </div>
      </dl>

      {item.status === 'claimed' ? (
        <div className="claim-banner">
          <p>
            Held by {item.claim.claimerName} until {formatCountdown(claimExpiresIn)}
          </p>
        </div>
      ) : null}

      {item.status === 'sold' ? (
        <div className="claim-banner sold-banner">
          <p>Pickup confirmed and listing closed.</p>
        </div>
      ) : null}

      <div className="button-row">
        {item.status === 'available' && currentUser.role === 'buyer' ? (
          <button type="button" className="primary-action" onClick={onClaim}>
            Claim item
          </button>
        ) : null}

        {canConfirm ? (
          <button type="button" className="primary-action" onClick={onConfirm}>
            Confirm handoff
          </button>
        ) : null}

        {item.status === 'claimed' && isClaimer ? (
          <button type="button" className="ghost-action" onClick={onRelease}>
            Release hold
          </button>
        ) : null}

        {isSeller && item.status !== 'sold' ? (
          <button type="button" className="ghost-action" onClick={onSold}>
            Mark as sold
          </button>
        ) : null}

        {isSeller && item.status !== 'removed' ? (
          <button type="button" className="danger-action" onClick={onRemove}>
            Force remove
          </button>
        ) : null}
      </div>
    </article>
  )
}

function formatCountdown(ms) {
  const totalSeconds = Math.ceil(ms / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function formatTimestamp(timestamp) {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(timestamp)
}

export default App
