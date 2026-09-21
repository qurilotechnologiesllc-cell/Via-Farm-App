# ViaFarm Mobile Application — Functional Specification

**Document status:** Code-derived baseline and product specification<br>
**Version:** 1.0<br>
**Audit date:** 22 August 2026<br>
**Application:** ViaFarm buyer and vendor mobile application<br>
**Primary audience:** Product, design, mobile engineering, backend engineering, QA, operations, support, and business stakeholders

---

## 1. Purpose

This document explains what the ViaFarm mobile application does, who uses it, the end-to-end user journeys, business rules, states, validations, integrations, exceptions, and acceptance criteria. It was derived from the complete repository rather than from an assumed product brief.

Two views are deliberately kept separate:

- **Implemented (as-is):** behavior visible in the current mobile source.
- **Required/target:** the product behavior needed for a safe, coherent production release when the implementation is incomplete, inconsistent, or defective.

The corresponding technical design, repository inventory, security analysis, and target architecture are in the [Architecture and Engineering Specification](./ARCHITECTURE_DOCUMENTATION.md).

## 2. Scope and evidence

### 2.1 Included

- Buyer authentication, discovery, search, product, vendor, wishlist, cart, coupon, address, checkout, pickup, payment, donation, order, review, notification, profile, location, map, and content journeys.
- Vendor approval, dashboard, order, catalogue, coupon, profile, location, delivery-radius, notification, and account journeys.
- Role-based navigation and locally persisted session/location state.
- Mobile-to-backend contracts evidenced by the application, `api.md`, and the 182-request Postman collection.
- Android, iOS, Expo, EAS, asset, and permission behavior relevant to users.
- Known functional gaps and a release/UAT baseline.

### 2.2 Outside this repository

The backend service, database, admin portal, payment-provider backend, notification dispatcher, and CMS implementation are not present. Their behavior is documented only where the app or API collection supplies evidence. Internal algorithms, persistence guarantees, authorization controls, and service-level objectives must be confirmed with their owners.

### 2.3 Interpretation rules

- A screen or endpoint in code is evidence of implementation, not proof that the deployed backend currently accepts it.
- Multiple fallback response shapes and guessed endpoints are recorded as integration uncertainty, not as supported contracts.
- Commented-out routes and starter files are marked dormant; they are not presented as live product capability.
- “Must” means required for correctness, safety, or the stated journey. “Should” means a material quality improvement. “Could” means optional enhancement.

## 3. Product summary

ViaFarm is a two-sided farm-commerce marketplace delivered as one role-aware mobile application:

1. **Buyers** discover farm products and vendors, manage a wishlist and vendor-grouped cart, choose delivery or pickup, apply coupons, pay through UPI or cash where supported, track orders, review products, donate, and manage their profile and addresses.
2. **Vendors** complete and maintain a seller profile, wait for approval, manage catalogue and coupons, process delivery/pickup orders, and monitor basic revenue/customer/order summaries.
3. **Administrators/operations** exist outside the mobile UI. The mobile app depends on admin-managed catalogues, banners, CMS content, vendor approval, and other backend configuration.

```mermaid
flowchart LR
    Guest[Guest] --> Auth[Authentication]
    Auth -->|Buyer| Buyer[Buyer marketplace]
    Auth -->|Vendor pending| Pending[Approval pending]
    Auth -->|Vendor rejected| Rejected[Approval rejected]
    Auth -->|Vendor approved| Vendor[Vendor operations]

    Buyer --> Discover[Discover and search]
    Discover --> Product[Product or vendor detail]
    Product --> Cart[Vendor-grouped cart]
    Cart --> Fulfilment{Delivery or pickup}
    Fulfilment --> Delivery[Address and delivery]
    Fulfilment --> Pickup[Pickup slot]
    Delivery --> Payment[Order and UPI payment]
    Pickup --> Cash[Cash at pickup]
    Pickup --> Payment
    Payment --> Orders[Orders and reviews]

    Vendor --> Catalogue[Catalogue and coupons]
    Vendor --> Fulfil[Order fulfilment]
    Vendor --> Analytics[Dashboard summaries]
    Vendor --> Profile[Profile and service area]

    Admin[External admin/backend] --> Buyer
    Admin --> Vendor
    Admin --> Pending
```

## 4. Actors and access

| Actor | Authentication | Primary capabilities | Explicit limits |
|---|---|---|---|
| Guest | None | Log in with password/OTP, register, recover password | Cannot use buyer/vendor protected routes |
| Buyer | Mobile number plus password or OTP | Browse, buy, pick up, pay, review, donate, manage account | Must be authenticated for cart/wishlist/order operations |
| Vendor — pending | Authenticated vendor | View pending state and log out | Cannot enter vendor workspace |
| Vendor — rejected | Authenticated vendor | View rejection state and log out | Cannot enter vendor workspace until status changes |
| Vendor — approved | Authenticated vendor | Dashboard, products, coupons, orders, profile/service area | Must retain approved status |
| Administrator/operations | External to app | Approvals, catalogue masters, CMS/banner configuration, support/payment operations | No mobile-admin screens in this repository |
| Backend services | Bearer-token APIs | Identity, commerce, content, payments, notifications, analytics | Availability and contract owned externally |

## 5. Navigation model

### 5.1 Entry decision

On startup, the root route waits for persisted authentication state. The intended decision is:

```mermaid
flowchart TD
    Launch[App launch] --> Hydrate[Read userToken and userData]
    Hydrate --> Token{Valid local session?}
    Token -->|No| Login[Authentication stack / login]
    Token -->|Yes| Role{Normalized role}
    Role -->|Buyer or non-vendor| BuyerTabs[Buyer tabs]
    Role -->|Vendor| Status{Approval status}
    Status -->|Pending| Pending[vendor-pending]
    Status -->|Rejected| Rejected[vendor-rejected]
    Status -->|Approved| VendorTabs[Vendor tabs]
    Status -->|Unknown| VendorTabs
```

**Required correction:** every authentication method must use the same normalized role/status decision. The password-login screen currently performs a direct role redirect and can bypass pending/rejected routing; OTP login uses the shared decision helper.

### 5.2 Primary buyer tabs

| Tab | Route | Purpose |
|---|---|---|
| Home | `/(tabs)` | Merchandising, search, category/vendor/product discovery |
| Category | `/(tabs)/category` | Category banner and categories with products |
| Map | `/(tabs)/map` | Locate/select a position and search places |
| My Cart | `/(tabs)/myCard` | Vendor-grouped cart and checkout entry |

### 5.3 Primary vendor tabs

| Tab | Route | Purpose |
|---|---|---|
| Home | `/(vendors)` | Operational summaries, analytics, recent activity |
| Orders | `/(vendors)/orders` | Find, filter, inspect, and update orders |
| Products | `/(vendors)/products` | Create and manage catalogue |
| My Profile | `/(vendors)/vendorprofile` | Business identity, location, radius, content and settings |

### 5.4 Secondary destinations

- Buyer: search, category/variety listings, product/vendor detail, wishlist, addresses, review order, payment, pickup payment, donation, orders/order detail, reviews, notifications, profile, legal/content/support/rating/language.
- Vendor: recent products, coupon management, notifications, location/profile editing, legal/content/support/rating/language.

## 6. Authentication and account creation

### 6.1 Password login

**Trigger:** Guest enters mobile number and password.

**Validations:**

- Mobile number must be 10 digits.
- Password must contain at least 6 characters.
- Submit is blocked while required data is invalid or request is processing.

**Happy path:**

1. App posts credentials to the login API.
2. Backend returns a token and user record.
3. App persists `userToken` and `userData`.
4. App derives destination from normalized role and vendor approval status.
5. Buyer reaches buyer tabs; approved vendor reaches vendor tabs; pending/rejected vendor reaches the corresponding status screen.

**Failure behavior:** display a backend-derived or generic error and retain entered mobile number. Password must never be logged or persisted in plain text.

**Critical as-is variance:** the login form is pre-populated with a real-looking mobile number and password. These defaults must be removed before any distributable build.

### 6.2 OTP login

```mermaid
sequenceDiagram
    actor User
    participant App
    participant AuthAPI as Authentication API
    User->>App: Enter mobile number
    App->>AuthAPI: Request login OTP
    AuthAPI-->>App: Challenge created
    App-->>User: Show OTP entry
    User->>App: Enter 4-digit OTP
    App->>AuthAPI: Verify OTP
    AuthAPI-->>App: Token and user
    App->>App: Persist session and apply role/status routing
```

**Rules:** mobile is 10 digits; OTP is 4 digits; resend must be rate-limited by backend and represented by a visible countdown/state.

**Critical as-is variance:** development alerts expose OTP values returned by several endpoints. Production must never return or display an OTP; it must be delivered through an approved out-of-band channel.

### 6.3 Registration

**Implemented journey:**

1. Choose Buyer or Vendor role.
2. Enter mobile number and request registration OTP.
3. Verify 4-digit OTP.
4. Create a password of at least 6 characters.
5. Complete the role-specific profile.
6. Buyer is routed to the buyer application. Vendor enters approval-dependent routing.

**Profile expectations:**

- Buyer: name, mobile, profile/location data where requested.
- Vendor: name/business identity, mobile, profile/farm images, UPI identity, address/geolocation and service radius, subject to backend approval.

**Required rules:**

- A mobile number must be unique per identity according to an explicitly agreed multi-role policy.
- Role cannot silently change after registration.
- OTP and password endpoints must be rate-limited and resistant to enumeration.
- Acceptance of terms/privacy must be captured if legally required.
- Vendor submission must make its approval state and any rejection reason unambiguous.

### 6.4 Forgotten password

1. User supplies registered mobile number.
2. App requests a reset OTP.
3. User verifies the 4-digit OTP.
4. User sets a new password meeting the minimum rule.
5. Existing sessions should be revoked according to security policy.
6. User returns to login or receives a new authenticated session—one behavior must be contractually fixed.

### 6.5 Logout

**Target behavior:** revoke session server-side on a best-effort basis, always erase local token/user/role-sensitive data, clear push association as needed, reset navigation to login, and make back navigation impossible.

**As-is defect:** local credentials are cleared only after a successful backend logout. A network/server error can trap the user in a locally authenticated state. A secondary SecureStore token can also remain stale.

### 6.6 Authentication/onboarding implementation deviations

The following are observed behavior, not target requirements:

- Registration stores an authenticated user after password creation; the auth-group guard can redirect out before the intended profile-completion screen opens.
- Profile completion then stores a user but explicitly navigates back to login, creating a second conflicting post-registration decision.
- Vendor onboarding initially captures only name and role; farm/business details, service location, UPI, and other readiness fields are deferred to Vendor Profile rather than a coherent approval submission.
- Registration “resend OTP” currently resets local UI and shows an alert without making a resend request.
- OTP login writes token/user storage directly and does not synchronously update the global auth provider.
- There is no registration-time Terms/Privacy acceptance record in the mobile source.
- Protected Buyer/Vendor route groups do not independently enforce role/status, so backend authorization is the final boundary for a direct deep link.

Required resolution: make registration an explicit server-backed state machine (`otp_pending → password_pending → profile_pending → approval_pending/active`) and route only from the committed onboarding/session state.

## 7. Buyer experience

### 7.1 Home and merchandising

The buyer home screen composes independently fetched modules:

- Navigation/header with current address, search, wishlist, notifications, and profile access.
- Dynamic promotional banners.
- Category entry points.
- Fresh & Popular products.
- Fresh/vendor promotion content.
- Local Best products.
- All Around India products.
- Search-page promotion.
- Smart Picks.
- Vendors Near You.

Each module must support loading, content, empty, error, and retry states without blocking unrelated modules. Product and vendor cards should use one shared behavior for pricing, image fallback, wishlist, cart quantity, unit display, availability, and navigation.

**As-is concern:** several modules duplicate card logic and API calls. “Local Best” and vendor detail distance requests include fixed Delhi coordinates rather than reliably using the buyer’s selected/current location.

### 7.2 Category and variety discovery

Buyers can browse Fruits, Vegetables, Seeds, Plants, Handicrafts, backend-provided categories, and varieties. A listing may be opened from the home category component, category tab, all-category screen, or a category/variety link.

**Listing capabilities:**

- Display image, product name, price/MRP, unit/quantity, rating, vendor context, stock/availability.
- Filter/sort where supplied by the screen.
- Add/remove wishlist.
- Add to cart and change quantity.
- Open product detail.
- Represent empty category, failed request, and pagination/end-of-list state.

**Required consistency:** all category variants must share the same quantity rules, cart result, wishlist state, unavailable-product policy, and pricing semantics.

### 7.3 Search

1. User focuses search in the home header.
2. App provides suggestions/autocomplete.
3. User submits/selects a term.
4. Search results show matching products and applicable filters.
5. User can open a result, wishlist it, or add/change cart quantity.

**Requirements:** debounce network calls; cancel stale requests; show recent/search suggestions only under an agreed privacy policy; preserve query while returning from product detail; distinguish no result from transport failure; prevent an older response from replacing a newer query.

### 7.4 Product detail

The product detail experience is expected to show:

- Images and fallback media.
- Product name, category/variety and description.
- Current price and optional MRP/discount.
- Quantity, stock status, sale unit, and weight-per-piece where relevant.
- Vendor identity and link to vendor profile.
- Delivery charge/context where available.
- Wishlist state and cart quantity controls.
- Ratings/reviews and “see all reviews”.
- Related/recommended products.
- Address/location selection entry where delivery context requires it.
- Map/vendor location action where available.

**Quantity behavior implemented in several screens:** plus/minus controls and a custom decimal quantity modal, rounded to one decimal place. The product contract must explicitly define minimum, step, precision, maximum, and whether fractional quantity is legal for each unit. Pieces should normally be integral unless a separate weight-based rule applies.

**As-is duplication:** `ViewProduct` and `ViewOrderProduct` carry overlapping product-detail logic, increasing behavioral drift.

### 7.5 Vendor discovery and detail

Buyers can see nearby/all vendors, open a vendor, inspect profile/farm images/about/rating/categories, browse vendor products, and read reviews. Distance and eligibility should be computed from the selected delivery position and the vendor’s service radius.

**Requirements:**

- Do not advertise “near you” using hard-coded coordinates.
- Explain when a vendor is outside the service area.
- Preserve vendor grouping in the cart.
- Make vendor availability/status authoritative from the backend.
- Show stable empty/error states for missing gallery, categories, products, or reviews.

### 7.6 Wishlist

Authenticated buyers can add/remove products from all supported product surfaces, open the wishlist, optionally filter by category, remove items, add items to cart, adjust quantity, and open product details.

**Rules:** wishlist identity is product-based; repeated add/remove should be idempotent; unavailable/deleted products remain explainable or are removed with feedback; state must reconcile after failures and across screens.

### 7.7 Location, map, and addresses

ViaFarm uses two related concepts:

- **Selected buyer location:** address plus geographic point used for nearby vendors/products and delivery context.
- **Saved address:** a reusable delivery destination with house/locality/city/district/state/country/pincode and coordinates.

The common location contract uses GeoJSON order `[longitude, latitude]`. UI state may use `latitude`/`longitude`; conversions must never swap them.

```mermaid
flowchart TD
    NeedLocation[Location needed] --> Choice{User choice}
    Choice -->|Device GPS| Permission[Request foreground permission]
    Choice -->|Search| Places[Place autocomplete/details]
    Choice -->|Map tap| Pin[Choose map point]
    Choice -->|Manual| Fields[State, district, city, pincode, address]
    Permission -->|Granted| Reverse[Reverse geocode]
    Permission -->|Denied| Fields
    Places --> Normalize[Normalize address and coordinates]
    Pin --> Reverse
    Reverse --> Normalize
    Fields --> Normalize
    Normalize --> Validate[Validate India address and coordinate ranges]
    Validate --> Persist[Persist selected location or saved address]
    Persist --> Refresh[Refresh location-dependent content]
```

**Address creation validations observed:** pincode, house number, locality, city, district, and state. GPS autofill is supported.

**Required corrections:**

- Never default a real order to arbitrary `28,77` coordinates when location is missing.
- Address edit must preserve/update state, country, and coordinates rather than a reduced field subset.
- The map-tab selection must either become a documented preview-only tool or persist/return the chosen location to commerce screens.
- Google Places/location calls must avoid logging API-key-bearing URLs.
- Permission denial must retain a complete manual path.

### 7.8 Cart

The cart groups line items by vendor. The buyer selects one vendor group for checkout; orders are therefore placed one vendor at a time.

```mermaid
flowchart TD
    Add[Add product] --> Cart[Cart grouped by vendor]
    Cart --> Select[Select one vendor]
    Select --> Qty[Validate quantities and availability]
    Qty --> Coupon[Apply or remove vendor coupon]
    Coupon --> Mode{Fulfilment type}
    Mode -->|Delivery| Review[Review order and address]
    Mode -->|Pickup| Slot[Choose pickup date/time]
    Review --> Pay[Place order / pay]
    Slot --> Method{Payment method}
    Method -->|Cash| PickupOrder[Create cash pickup order]
    Method -->|Online| Pay
```

**Cart capabilities:**

- Load line items and group them by vendor.
- Select vendor locally and notify backend.
- Increment/decrement or set quantity with optimistic UI and rollback.
- Remove a line.
- Display item subtotal, discount/coupon, delivery charge, and payable total.
- Show highlighted/available coupons, apply one, and remove it.
- Choose Delivery or Pickup.

**Core rules:**

- Quantity must remain above the product minimum and within live stock.
- Price, stock, delivery eligibility, coupon, and total must be revalidated server-side at checkout.
- Coupons are scoped to the applicable vendor/categories/products and cannot reduce payable total below the backend’s allowed floor.
- Only backend totals are authoritative; the app must not independently subtract a discount already included in a returned total.
- Selection of one vendor must not delete or corrupt other vendor groups.
- Empty cart and partially unavailable cart must have recovery paths.

**Known defect:** one delivery-charge request sends `Baerer` instead of `Bearer`, making authorization fail. Total calculation can also double-subtract coupon value depending on response shape.

### 7.9 Coupons

Buyer coupon behavior spans highlighted coupons, cart coupons, and review-order coupons.

**Required application flow:**

1. Load coupons eligible for the selected vendor/cart.
2. Show code, benefit, minimum order, applicability, expiry, and any usage limit.
3. User applies one code.
4. Backend atomically validates identity, date, usage, vendor, product/category, minimum order, and cart state.
5. Backend returns normalized totals and applied coupon.
6. Removing the coupon returns normalized totals.

**As-is concern:** review order probes several differently named coupon endpoints and clears a server coupon during load. One canonical contract is required.

### 7.10 Delivery checkout

**Preconditions:** authenticated buyer, one selected vendor group, non-empty valid cart, serviceable delivery address.

**Journey:**

1. Review selected vendor and items.
2. Adjust/remove lines if allowed.
3. Select, add, edit, delete, or set a default address.
4. Apply/remove coupon.
5. Add delivery comments.
6. Review item subtotal, discount, delivery charge, donation if supported, and final payable amount.
7. Continue to payment/order placement.

**Address rules:** deletion of the selected/default address must trigger a deterministic replacement or block checkout; serviceability and delivery charge must be recalculated after address change.

### 7.11 Pickup checkout

**Journey:** choose Pickup, select pickup date, start/end time, and Cash or Online payment.

**Rules:**

- Pickup date/time must be in the future and within the vendor’s offered hours.
- End time must be later than start time.
- Slot availability must be confirmed server-side during creation.
- Cash is allowed only for pickup if that is business policy.
- The created order must be idempotent under retry/double tap.
- Time zone must be explicit (store UTC plus venue/local timezone or a canonical zoned representation).

**As-is gap:** custom time strings are submitted without robust future/range/availability validation.

### 7.12 UPI payment

The current UI creates/places an order, displays a UPI ID/QR/link, and polls for status.

```mermaid
sequenceDiagram
    actor Buyer
    participant App
    participant OrderAPI as Order API
    participant PayAPI as Payment service/backend
    Buyer->>App: Confirm order
    App->>OrderAPI: Create order with idempotency key
    OrderAPI-->>App: Order + payment session
    App-->>Buyer: Render UPI QR/deep link and expiry
    Buyer->>PayAPI: Pay through UPI app
    loop Until terminal state or timeout
        App->>PayAPI: Get payment session status
        PayAPI-->>App: pending / paid / failed / expired
    end
    PayAPI-->>OrderAPI: Verified provider callback
    OrderAPI-->>App: Authoritative paid order
    App-->>Buyer: Receipt/order confirmation
```

**Mandatory rules:**

- Backend creates the payment session and verifies provider callbacks/signatures.
- Mobile never marks an order paid from a user assertion.
- Order creation and payment retry use idempotency keys.
- A finite poll contract exposes one canonical endpoint and terminal states.
- Payment session has expiry and retry/recovery behavior.
- App can reopen an existing pending order rather than create duplicates.
- Amount, payee, order reference, and status are backend-authoritative.

**Critical as-is variance:** delivery and pickup payment screens poll a long list of guessed endpoint variants. A “Yes, I paid” action can set a local success state without verified server confirmation. This must not be treated as payment success in production.

### 7.13 Donation

Authenticated buyers can select a preset/custom amount, create a donation, view/copy/share/download a UPI QR, poll status, and see a thank-you state.

**Rules:** amount must be positive and within configured limits; recipient and purpose must be clear; status must be provider/backend verified; duplicate submission must be idempotent; receipt/refund/tax treatment must be defined by the business; media permissions should be requested only when saving/sharing requires them.

### 7.14 Orders and tracking

The buyer order list supports load, search, refresh, detail navigation, product navigation, and review submission.

**Canonical model required:**

| Domain | Suggested values | Meaning |
|---|---|---|
| Fulfilment | `delivery`, `pickup` | How goods reach buyer |
| Order lifecycle | `created`, `confirmed`, `preparing`, `ready_for_pickup`, `out_for_delivery`, `completed`, `cancelled` | Operational progress |
| Payment | `not_required`, `pending`, `paid`, `failed`, `expired`, `refunded` | Financial state |

The UI must not translate `Paid` to “Delivered” or `In-process` to “Picked Up”; payment and fulfilment are separate state machines.

**Order-detail requirements:** vendor/buyer-facing reference, item snapshots, quantities/units/prices, address or pickup slot, comments, totals, coupon, payment method/status, lifecycle timeline, support action, review eligibility, and cancellation/refund information where supported.

The current buyer experience does not implement cancellation, return/refund request, shipment tracking, reorder, or order-specific support escalation. These must be explicitly accepted as out of scope or specified before they appear in release/store descriptions.

### 7.15 Ratings and reviews

Buyer can submit rating, comment, and up to five photos in current flows.

**Required eligibility:** only the authenticated purchaser, only for an item in a successfully completed order, normally once per order line unless edits are explicitly supported. Backend—not the screen label—must enforce eligibility.

**As-is variance:** review controls may appear for `Paid` and `In-process` orders. Reviews before completion should be blocked.

### 7.16 Notifications

The app fetches backend notifications containing title/message/timestamp and optional order/product/action identifiers.

**Required behavior:**

- List notifications with read/unread and empty/error states.
- Mark read according to the backend contract.
- Route order notifications to an existing order-detail route with both required identifiers.
- Route product notifications to the canonical product-detail route.
- Handle deleted/inaccessible targets gracefully.
- On invalid session, clear local auth and reset to login.
- Push notification registration must be permission-aware and must register/unregister device tokens safely.

**As-is defects:** the notification card receives a CTA callback but does not render an actionable control. Several fallback route names do not exist, and one order CTA supplies only `orderId` to a product-oriented route requiring `productId`. The push helper is commented out while still imported elsewhere.

### 7.17 Buyer profile and settings

Buyer profile supports name/mobile/profile image editing, location editing, and navigation to wishlist, orders, support, terms, privacy, about, rate-us, language, and logout.

**As-is gaps:**

- Buyer Privacy currently navigates to Terms & Conditions.
- Language selection is local screen state only; it does not persist or localize the app.
- Support uses placeholder email/phone rather than backend-managed content.
- Rate Us uses placeholder store identifier.
- CMS pages rely on backend content, with only partial static fallback.

## 8. Vendor experience

### 8.1 Approval lifecycle

```mermaid
stateDiagram-v2
    [*] --> Registered
    Registered --> Pending: Submit vendor profile
    Pending --> Approved: Admin approves
    Pending --> Rejected: Admin rejects
    Rejected --> Pending: Correct and resubmit, if supported
    Approved --> Suspended: Admin/business action
    Suspended --> Approved: Reinstate
    Approved --> [*]: Account closure
```

Current mobile UI explicitly represents pending and rejected and otherwise admits vendors into tabs. The backend and app should share a closed enumeration and deny unknown, suspended, or incomplete states by default. Pending/rejected screens intentionally prevent Android back-navigation into protected content and allow logout.

### 8.2 Vendor dashboard

The dashboard composes:

- Header, current vendor location and notification entry.
- Promotional banner.
- All-orders summary.
- Revenue summary.
- Today’s order summary.
- Month-by-month customer analytics for a selected year.
- Today’s orders.
- Recent product listings.

**Requirements:** define currency, time zone, date boundaries, cancelled/refunded treatment, and gross versus net revenue. Each card/chart needs loading, empty, error, retry, and last-updated states. Dashboard totals must link to a filtered underlying list where possible.

### 8.3 Vendor order management

Vendors can fetch, search, filter, sort, inspect, and update orders.

**Delivery lifecycle exposed by UI:** `In-process → Confirmed → Out For Delivery → Completed`, with `Cancelled` as a terminal alternative.

**Pickup lifecycle exposed by UI:** `In-process → Confirmed → Ready For Pickup → Completed`, with `Cancelled` as a terminal alternative.

```mermaid
stateDiagram-v2
    state "Delivery" as Delivery {
      [*] --> InProcessD
      InProcessD --> ConfirmedD
      ConfirmedD --> OutForDelivery
      OutForDelivery --> CompletedD
      InProcessD --> CancelledD
      ConfirmedD --> CancelledD
    }
    state "Pickup" as Pickup {
      [*] --> InProcessP
      InProcessP --> ConfirmedP
      ConfirmedP --> ReadyForPickup
      ReadyForPickup --> CompletedP
      InProcessP --> CancelledP
      ConfirmedP --> CancelledP
    }
```

**Rules:** backend validates allowed transitions; completed/cancelled states are terminal; status updates are idempotent and audited with actor/time; UI rolls back on rejection; buyer is notified only after committed transition; search/filter use canonical status names; cancellation/refund policy is explicit.

### 8.4 Catalogue management

Vendors can add, list, edit, activate/deactivate, filter, and delete products.

**Create validations observed:**

- Name required.
- Category required.
- Variety required.
- Price must be valid and positive.
- Quantity must be valid.
- Unit is one of kg, pc, ltr, or dozen.
- Per-piece products require weight per piece.
- At least one image is required on create.
- Edit accepts at most five newly selected images.

Categories and varieties come from admin APIs. Product images and fields are sent as multipart form data.

**Required rules:**

- Define maximum total images, dimensions, mime types, and upload size.
- Validate price/MRP relationship, numeric precision, stock, and unit server-side.
- Use one product status endpoint and return the committed entity.
- Delete should be soft-delete/archive when referenced by orders.
- Optimistic changes must roll back and announce failure.
- Product list should paginate and remain refreshable.

**As-is risks:** stock/status logic probes multiple endpoint shapes. Product-card delete is optimistic/fire-and-forget without reliable rollback.

Additional as-is deviations: create validation checks numeric syntax but can admit zero/negative price or quantity; delete lacks a confirmation; one date filter is presented without being applied; editing from a reduced “recent product” model can omit description/images/delivery fields and risk overwriting complete data.

### 8.5 Vendor coupon management

Vendor can create, list, edit, and delete coupons, with applicable categories/products.

**Observed validation intent:**

- Coupon code required.
- Percentage discount between 1 and 100.
- Minimum order value is numeric/non-negative.
- Total and per-user usage limits are numeric and coherent.
- Expiry occurs after start.
- Start is not in the past.
- Applicability may be all, selected categories, or selected products.

**Required rules:** codes normalized for case/whitespace; date/time zone explicit; usage is atomically counted; edits do not retroactively corrupt placed orders; deletion disables future use but preserves audit/history; vendor cannot target another vendor’s product; fixed/percentage discount type must be explicit if both are planned.

**As-is deviations:** the create heading includes development text; “today” can be rejected because validation compares separate current instants; an existing coupon with a past start may become impossible to edit; edit can force status back to Active; common `discountValue` response fields may normalize to zero; per-user usage is not constrained against total usage; placeholder-token fallback logic remains.

### 8.6 Vendor profile, location, and service area

Vendor profile includes profile picture, farm gallery, name/mobile, UPI ID, status/about, structured address/geographic point, and delivery radius.

**Required fields observed:** name, mobile, UPI ID, valid location/address. Location uses the shared India state/district/city/pincode picker and can use device coordinates.

**Radius contract issue:** `api.md` describes an allowed 25–300 km range/steps, while vendor-profile screen validation permits 0–10,000. Product, backend, and mobile must agree on one min/max/step and unit.

**Requirements:** changes to identity, payout/UPI, location, or radius may require re-verification; UPI ID format should be validated without exposing it unnecessarily; images should be compressed and upload progress/errors represented; service-area changes should not silently affect already placed orders.

**As-is deviations:** edit components receive a reduced user object, so about text/farm images/status can appear stale or be lost during update; mobile and UPI validation is mainly non-empty; location editing is implemented through overlapping paths; `deliveryRegion` and `deliveryRadius` naming is inconsistent.

## 9. Cross-cutting business rules

### 9.1 Identity and authorization

- Every protected operation requires a valid bearer token.
- Backend authorizes role and ownership; mobile routing is not a security boundary.
- Buyer cannot mutate vendor resources; vendor cannot inspect/mutate another vendor’s records.
- A 401 triggers one coordinated sign-out, not screen-specific divergent behavior.
- Unknown roles/statuses fail closed.

### 9.2 Money

- Store money in integer minor units or an explicitly precise decimal; never binary floating-point calculations in UI.
- Backend returns item subtotal, discount, fees, donation, tax if applicable, and payable total as one reconciled summary.
- Currency is explicit (`INR`).
- An order retains price/coupon/address/product snapshots.
- Payment and order statuses remain separate.

### 9.3 Inventory and quantity

- Backend is authoritative at add, update, review, and placement.
- Unit defines legal quantity precision and minimum step.
- Concurrent stock failure returns an actionable response and updated cart.
- Cart cannot show negative/zero quantities.
- Completed order inventory change is atomic with order placement or reservation policy.

### 9.4 Dates and time

- Store timestamps in UTC and display in the intended local time zone.
- Coupon boundaries and pickup slots specify inclusivity.
- Client clock is not trusted for authorization/business enforcement.

### 9.5 Images and user content

- Validate type, size, count, and ownership server-side.
- Compress/resample for mobile networks.
- Strip unnecessary metadata where privacy requires it.
- Moderate review/profile/product content according to business policy.
- Provide accessible fallback text/state when media is absent.

## 10. Domain data dictionary

The following conceptual model is inferred from adapters and screens; exact backend field names must be normalized in an API schema.

| Entity | Core fields | Important relationships/rules |
|---|---|---|
| User | id, name, mobileNumber, role, vendorStatus/isApproved, profilePicture | One authenticated identity; role/status drive workspace |
| Vendor | id, user, business/name, mobile, images, about, UPI, status, rating, address, location, radius | Owns products/coupons/orders; approval-gated |
| Product | id, vendor, name, category, variety, images, price/MRP, stock, unit, weightPerPiece, status, description, rating | Historical orders need snapshots |
| Category/Variety | id, name, image, parent/reference | Admin-managed catalogue masters |
| WishlistItem | buyer, product, timestamps | Unique per buyer/product |
| Cart | buyer, vendor groups, selectedVendor, coupon, totals | Checkout one vendor group at a time |
| CartItem | product snapshot/reference, vendor, quantity, unit price | Server validates current price/stock |
| Address | buyer, structured address, fullAddress, GeoJSON point, isDefault | Coordinates stored `[lng, lat]` |
| Coupon | vendor, code, type/value, minimum, dates, usage limits, category/product scope, status | Applied atomically, auditable |
| Order | id/reference, buyer, vendor, items, fulfilment, address/slot, comments, totals, lifecycle, payment | Immutable commercial snapshots |
| Payment | session/reference, order, amount, UPI data, status, expiry | Provider/backend verified |
| Donation | donor, amount, payment reference/status, timestamps | Idempotent and receiptable |
| Review | buyer, product/orderLine, rating, comment, images, timestamps | Completed purchase eligibility |
| Notification | recipient, title, message, data/action, read, createdAt | Target route must be canonical |

## 11. External integrations

| Integration | Used for | Product requirements |
|---|---|---|
| ViaFarm backend | Authentication, buyer/vendor commerce, CMS, notifications, payment state | Versioned canonical API, documented errors, idempotency, authorization |
| Google Maps/Places/Geocoding | Map, place search, coordinates/address normalization | Restricted keys, quota/error behavior, privacy disclosure, manual fallback |
| Device location | Current position | Just-in-time foreground permission and denial fallback |
| Camera/photo library | Profile/product/review/farm images and QR save/share flows | Purpose-specific permission and upload limits |
| UPI apps/payment backend | Payment/donation | Verified callback, status contract, expiry/recovery |
| Push notification service | Device registration and message delivery | Permission UX, token refresh, unregister, canonical deep links |
| Store listing | Rate Us | Real Android/iOS identifiers and unavailable-store fallback |

## 12. Functional error and recovery standard

Every data-driven screen should represent:

1. Initial loading/skeleton.
2. Success with content.
3. Legitimate empty state and next action.
4. Offline/timeout/server error with retry.
5. Unauthorized state handled by central session control.
6. Partial failure for independently loadable modules.
7. Mutation in progress with duplicate-submit prevention.
8. Mutation failure with rollback/reconciliation.

Destructive actions (address/product/coupon deletion, cancellation) need confirmation and a clear success/failure result. A user action must not be reported successful merely because local UI state changed.

## 13. Permissions, privacy, and accessibility behavior

### 13.1 Permissions

- Ask location only when current location or map discovery is invoked.
- Ask camera/photo permission only at image-selection time.
- Ask notification permission only after explaining its benefit.
- Microphone, broad storage, overlay, and other permissions must be removed unless a user journey demonstrates need.
- Always offer a functional manual alternative where feasible.

### 13.2 Privacy

- Privacy Policy must open the correct document from both roles.
- Explain collection/use/retention of mobile number, address, precise location, profile/farm/review images, purchase/payment metadata, and device notification token.
- Do not put passwords, OTPs, bearer tokens, UPI details, API-key URLs, or personal data in logs.
- Provide account deletion/data-request flow if required by applicable policy/law.

### 13.3 Accessibility

- All icons/image buttons require accessible labels and roles.
- Text scales without clipping; contrast meets WCAG AA intent.
- Do not communicate status by color alone.
- Dialogs trap focus and screen readers announce validation/errors.
- Touch targets should be at least 44×44 logical points (or platform equivalent).
- Product/media content needs meaningful labels or decorative exclusion.

## 14. Functional release gaps

### 14.1 P0 — block distribution or financial trust

| Gap | Impact | Required disposition |
|---|---|---|
| Hard-coded login mobile/password | Credential/privacy exposure | Remove defaults and rotate any exposed credential |
| OTP displayed in app alerts/possibly returned by API | Account takeover path | Remove; deliver out-of-band; rate-limit |
| Manual “I paid” can produce local success | False payment/order state | Require verified backend terminal status |
| Many guessed payment-status endpoints | Unreliable/duplicate payment handling | Define one versioned contract |
| Password logging and sensitive debug output | Secret/PII leakage | Remove and enforce redaction |
| Current project does not type-check | Build/release reliability unknown | Resolve type errors and gate CI |

### 14.2 P1 — core journey correctness

| Gap | Impact | Required disposition |
|---|---|---|
| Password login bypasses vendor approval router | Pending/rejected vendor may enter wrong workspace | Centralize redirect |
| Notification CTAs/routes broken | Users cannot act on notifications | Canonical deep-link map and tests |
| `Baerer` authorization typo | Delivery charge failure | Use central API client |
| Hard-coded Delhi coordinates | Incorrect local/serviceability results | Use persisted selected location |
| Arbitrary address/payment fallback identifiers | Order against wrong/missing data | Block and request valid selection |
| Coupon endpoint/total ambiguity | Wrong amount charged | Canonical server totals/contract |
| Review before fulfilment complete | Untrustworthy reviews | Server-enforced eligibility |
| Logout depends on backend success | Cannot reliably end session | Always clear local session |
| Dual token stores and stale secure token | Session inconsistency | One secure token source |

### 14.3 P2 — product completeness and quality

- Persist and actually apply language selection or remove the unfinished setting.
- Replace support and store-rating placeholders.
- Correct buyer Privacy navigation.
- Define delivery radius consistently.
- Connect map selection to selected buyer location.
- Normalize order/payment/status naming.
- Consolidate duplicated product/cart behavior.
- Supply consistent offline, empty, retry, and pagination behavior.
- Complete push notification registration and deep-link handling.

## 15. Acceptance criteria by epic

### 15.1 Authentication

- Given no valid session, launch always shows authentication and protected routes redirect there.
- Given a buyer token, all login methods land in buyer tabs.
- Given pending/rejected/approved vendor status, all login methods land in the matching destination.
- Invalid/expired token causes one local sign-out and navigation reset.
- No password/OTP/token appears in UI debug alerts, logs, analytics, or crash metadata.
- Logout clears local session even when the server is offline.

### 15.2 Discovery and product

- Selected location drives all location-qualified product/vendor calls.
- Search rejects stale responses and preserves query on return.
- Product price/stock/unit and wishlist/cart state remain consistent on every listing/detail surface after refresh.
- Missing content has accessible fallbacks; empty and error are distinct.

### 15.3 Cart and coupon

- Cart groups by vendor and checkout includes exactly one selected vendor.
- Server rejects illegal quantity/stock and app reconciles visibly.
- Applying/removing a coupon returns one authoritative, arithmetically reconciled total.
- Double tap/retry cannot create duplicate lines or orders.

### 15.4 Checkout and payment

- Delivery cannot proceed without a serviceable, valid address.
- Pickup cannot proceed with an invalid/past slot.
- Order is created once under retries.
- UI shows paid only after verified backend state.
- Failed/expired payment retains an order/payment recovery path without duplication.

### 15.5 Vendor operations

- Only approved vendors enter vendor tabs.
- Product create/edit/status/delete returns committed backend state or rolls back.
- Order status permits only defined transitions and buyer sees committed change.
- Coupon limits/dates/applicability are server-enforced.
- Dashboard values reconcile with order data under documented time/currency rules.

## 16. UAT scenarios

| ID | Scenario | Expected result |
|---|---|---|
| AUTH-01 | Buyer password login | Session stored securely; buyer home opens |
| AUTH-02 | Pending vendor logs in by password and OTP | Both methods open pending screen |
| AUTH-03 | Logout while backend unavailable | Local session removed; login opens |
| AUTH-04 | Expired token during multiple requests | One sign-out; no redirect loop |
| LOC-01 | Deny GPS then enter address manually | Valid address/location can be saved |
| LOC-02 | Select map/place location | Location persists and nearby content refreshes |
| CART-01 | Add products from two vendors | Two groups; only selected group checks out |
| CART-02 | Stock changes during checkout | Server rejects/reprices; cart reconciles |
| CPN-01 | Apply valid/expired/ineligible coupon | Correct normalized totals or clear reason |
| PAY-01 | UPI success callback | Paid only after backend verification |
| PAY-02 | Close app during pending payment | Reopen shows recoverable pending order |
| PAY-03 | Tap confirm/place repeatedly | One order/payment session |
| PICK-01 | Past or reversed pickup slot | Submission blocked with precise error |
| ORD-01 | Vendor moves delivery through lifecycle | Only valid transitions; buyer timeline updates |
| ORD-02 | Review paid but incomplete order | Review action unavailable/rejected |
| NOTIF-01 | Tap order/product notification | Existing canonical target opens correctly |
| VPROD-01 | Product mutation fails | Optimistic state rolls back and explains failure |
| VCPN-01 | Coupon crosses timezone/usage boundary | Backend enforces deterministically |
| A11Y-01 | Screen reader explores core checkout | Controls, values, errors, and status are announced |
| OFF-01 | Lose network during each mutation | No false success/duplicate; retry/recovery available |

## 17. Product analytics and operational measures

Analytics are not implemented in the repository; the following event vocabulary is recommended, with consent and data minimization:

- `auth_started`, `auth_succeeded`, `auth_failed` by method and normalized reason—never credentials.
- `location_selected` by source (manual/GPS/map/search), permission outcome, and coarse region only where lawful.
- `search_submitted`, `search_result_opened`, `category_opened`, `vendor_opened`, `product_opened`.
- `wishlist_changed`, `cart_item_changed`, `vendor_group_selected`, `coupon_result`.
- `checkout_started`, `fulfilment_selected`, `address_selected`, `order_create_result`.
- `payment_session_started`, `payment_terminal_state`—no UPI/secret values.
- `order_status_changed`, `review_submitted`, `notification_opened`.
- `vendor_product_result`, `vendor_coupon_result`, `vendor_order_transition_result`.

Key product measures: authentication completion, search-to-product conversion, add-to-cart rate, cart-to-order conversion, payment success/recovery rate, cancellation/refund rate, on-time completion, repeat purchase, active vendors, in-stock catalogue, coupon lift, location-permission-to-manual completion, API/error rate, and crash-free sessions.

## 18. Product decisions requiring owner confirmation

1. Can one mobile number hold both buyer and vendor roles, and can role be switched?
2. What exact vendor statuses exist, and can a rejected vendor edit/resubmit?
3. Is checkout intentionally one vendor per order, and should the app offer sequential checkout for remaining groups?
4. What units permit fractional quantity and what are their increments/limits?
5. What is the authoritative coupon type, stacking, rounding, and minimum-payable policy?
6. What is the canonical delivery-radius range and serviceability algorithm?
7. Which payment provider/API verifies UPI, and what are the canonical terminal statuses/expiry/retry rules?
8. Does donation create a legal/tax receipt, and what refund/privacy rules apply?
9. What are the exact delivery/pickup transitions, cancellation windows, and refund rules?
10. When may a buyer review, edit, or delete a review?
11. What languages are committed, and who owns translation/CMS localization?
12. Which support contacts, hours, and escalation paths are production values?
13. Which notification types and deep-link payload schema are supported?
14. What location precision/retention policy applies to buyers and vendors?

## 19. Screen-to-capability traceability

This table covers every app route file; dormant/starter routes are explicitly identified rather than omitted.

| Route/file group | Functional responsibility |
|---|---|
| `app/_layout.tsx`, `app/index.tsx` | Providers, root stack, session/role/status entry routing |
| `app/(auth)/_layout.tsx` | Guest/auth route guard and auth stack |
| `login.tsx`, `loginWithOtp.tsx`, `VerifyOtpWithLogin.js` | Password and OTP login |
| `register.tsx`, `register-otp.tsx`, `setPassword.tsx`, `profile.tsx` under `(auth)` | Registration, OTP, password, profile completion |
| `forget-password.tsx`, `forgetOtpVerify.tsx`, `setPasswordAfterForget.tsx` | Password recovery |
| `(auth)/userProfile.tsx` | Fully commented/dormant route; no live capability |
| `app/(tabs)/_layout.tsx` | Buyer tab navigation |
| `app/(tabs)/index.tsx` | Buyer home composition |
| `app/(tabs)/category.tsx`, `AllCategory.tsx` | Category discovery |
| `app/(tabs)/map.tsx` | Map, GPS, places and selected pin UI |
| `app/(tabs)/myCard.tsx`, `OnlyRoutingCart.tsx` | Cart route/wrapper |
| `SearchPage.tsx` | Search result experience |
| `CategoryVIewAllProduct.tsx`, `ProductVeriety.tsx` | Generic category/variety listing |
| `ViewAllFruits.tsx`, `ViewAllVegetables.tsx`, `ViewAllSeeds.tsx`, `ViewAllPlants.tsx`, `ViewAllHandicrafts.tsx` | Category-specific product listings |
| `ViewAllFressPop.tsx`, `ViewAllAroundIndia.tsx`, `LocalBestView.tsx` | Merchandising collection listings |
| `VendorsSeeAll.tsx`, `VendorsDetails.tsx` | Vendor discovery/detail |
| `ViewProduct.tsx`, `ViewOrderProduct.tsx`, `VendorViewProduct.tsx` | Product detail variants, including order/vendor contexts |
| `SeeAllReview.tsx`, `wishlist.tsx` | Review list and buyer wishlist |
| `AddNewAddress.tsx`, `aditAddress.tsx` | Address create/edit (`aditAddress` is a filename typo) |
| `ReviewOrder.tsx`, `Payment.tsx` | Delivery order review and online payment |
| `PickupOnlinePayment.tsx` | Online pickup payment |
| `Donate.tsx` | Donation and UPI status flow |
| `MyOrder.tsx`, `ViewOrderDetails.tsx` | Buyer order list/detail/review entry |
| `Notification.tsx` | Backend notification list/action intent |
| `profile.tsx` at app root | Buyer profile/settings |
| `AboutUs.tsx`, `Terms&Condition.tsx`, `Privacy&Policy.tsx` | CMS/legal content |
| `CustomerSupport.tsx`, `RateUs.tsx`, `Language.tsx` | Support, store rating, language placeholder/settings |
| `app/(vendors)/_layout.tsx` | Vendor tab navigation |
| `app/(vendors)/index.tsx` | Vendor dashboard |
| `app/(vendors)/orders.tsx` | Vendor order workspace |
| `app/(vendors)/products.tsx`, `MyRecentlyAllProduct.tsx` | Vendor catalogue workspace/full recent list |
| `app/(vendors)/vendorprofile.tsx`, `VendorProfileView.tsx` | Vendor profile edit/read views |
| `MyCoupons.tsx` | Vendor coupon CRUD |
| `vendor-pending.tsx`, `vendor-rejected.tsx` | Vendor approval gates |
| `app/modal.tsx` | Expo starter modal; not a ViaFarm capability |
| `app/register.tsx` | Fully commented legacy route; no live capability |
| `Responsive.tsx` | Shared display scaling utility exposed as a route by location; not intended as a screen |
| `context/AuthContext.tsx`, `utility/*`, `utils/*` | Session, routing, storage, notification stub, location normalization/data; support code, not destinations |

---

## 20. Definition of functional readiness

ViaFarm is functionally ready when P0/P1 gaps are closed; buyer and vendor acceptance scenarios pass on supported Android and iOS versions; backend contracts are versioned and authoritative; financial/order/location state cannot be falsely represented by local UI; permissions/privacy/legal content match actual data use; and production monitoring, support, rollback, and incident ownership are agreed.
