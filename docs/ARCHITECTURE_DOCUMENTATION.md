# ViaFarm Mobile Application — Architecture and Engineering Specification

**Document status:** Code-derived as-is architecture, risk assessment, and target-state design<br>
**Version:** 1.0<br>
**Audit date:** 22 August 2026<br>
**Platforms:** Android, iOS, Expo/React Native; web is technically configured but not evidenced as a supported product<br>
**Primary audience:** Mobile/backend architects, engineers, QA, DevOps/release, security/privacy, product, and technical leadership

---

## 1. Executive summary

ViaFarm is a dual-role marketplace mobile app built with Expo SDK 54, React Native 0.81.5, React 19.1, TypeScript, and Expo Router. One binary contains a Buyer marketplace and an approved-Vendor operations workspace. A Render-hosted REST API supplies authentication, catalogue, cart, checkout, orders, content, notifications, payments, and vendor data. Google Maps/Places and device services supply maps, geolocation, images, linking, sharing, clipboard, and secure storage capabilities.

The implemented architecture is a **screen-centric frontend monolith**:

- Expo Router route files and UI components call REST endpoints directly.
- API base URL, bearer-token retrieval, DTO normalization, error handling, and optimistic behavior are repeated across features.
- `AuthContext` is the only substantive application-wide state; most server/UI state is local component state.
- Tokens and selected data are held mainly in AsyncStorage; a second SecureStore token is written but not used as the session authority.
- There is no central HTTP client, typed service/repository layer, schema-generated contract, query cache, offline database/queue, navigation policy layer, or observability layer.
- Payment and coupon code probes alternative endpoint names, making client behavior both non-deterministic and unsafe for mutations.
- The repository has no tests or CI, and strict TypeScript validation currently reports **3,170 errors across 92 source files**.

This design can support prototyping, but it cannot provide safe financial/order behavior or low-risk evolution at the current scale. The target architecture in this document preserves Expo/React Native while introducing feature boundaries, secure session management, one typed API client, server-state caching, canonical domain contracts, guarded navigation, and automated release gates.

The companion [Functional Specification](./FUNCTIONAL_DOCUMENTATION.md) defines actors, journeys, business rules, release gaps, acceptance criteria, and UAT coverage.

## 2. Audit scope and repository completeness

### 2.1 Coverage method

The audit inventoried all 210 tracked files and inspected every authored application/configuration family. Large generated/static files were analyzed structurally and statistically rather than pretending that generated rows are independent business logic.

| Tracked area                 | File count | Coverage treatment                                                               |
| ---------------------------- | ---------: | -------------------------------------------------------------------------------- |
| `app/`                       |         74 | Every route, context, utility, and data file classified; functional paths traced |
| `components/`                |         54 | Every component classified; imports/usage and feature responsibilities traced    |
| `assets/`                    |         58 | Every tracked image inventoried; reference, duplication, size, and role analyzed |
| `hooks/`                     |          3 | Every hook reviewed                                                              |
| `constants/`                 |          1 | Theme constants reviewed                                                         |
| `scripts/`                   |          1 | Reset script reviewed and risk classified                                        |
| Root/config/editor/contracts |         19 | Every tracked file classified below                                              |
| **Total**                    |    **210** | Complete tracked-file inventory                                                  |

Additionally inspected:

- Ignored local `android/` and `ios/` native outputs, including manifests, Gradle/Xcode identifiers, entitlements, privacy manifest, CocoaPods state, build metadata, and signing behavior.
- Ignored `.expo/` local metadata/logs and generated build footprints.
- Dependency graph through `package.json` and lockfiles. Third-party `node_modules/` source was treated as installed dependency output, not ViaFarm-authored code.
- `pincodes.csv` and the generated `indiaLocationOptions.ts` dataset by schema/count/duplicates/usage.
- All 182 Postman requests by folder, verb, variables, auth pattern, and test/documentation coverage.
- Import graph, route targets, hard-coded URLs/credentials, storage keys, console usage, tests/CI, and type-check output.

### 2.2 Source-of-truth hierarchy

1. **Authored application source:** `app/`, `components/`, `hooks/`, `constants/`.
2. **Dependency/runtime source:** `package.json`, `package-lock.json`, `tsconfig.json`, `eslint.config.js`.
3. **Expo build source:** `app.json`, `eas.json`.
4. **Backend reference only:** `ViaFarm.postman_collection.json`, `api.md`.
5. **Generated/derived:** ignored `android/`, `ios/`, `.expo/`, build outputs, CocoaPods, Gradle caches, and `node_modules/`.
6. **Historical/stale:** `package.json.bak`, `package-lock.json.bak`, `index.js`, starter README/assets, and the Redux/Saga sketch in `global.tldr`.

The backend source, admin UI, database schema, provider webhook implementation, and server deployment configuration are absent; no document should infer their internals as fact.

## 3. Technology baseline

| Concern       | Current technology/design                                                                                |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| Runtime       | Expo SDK ~54.0.30; React Native 0.81.5; React 19.1                                                       |
| Language      | TypeScript with strict mode, plus a small amount of JavaScript/JSX                                       |
| Navigation    | Expo Router file-based routes; root stack, auth group, Buyer tabs, Vendor tabs                           |
| Rendering     | React Native; New Architecture enabled; React Compiler enabled; Hermes in generated native configuration |
| State         | React local state/effects and one Context provider                                                       |
| Persistence   | AsyncStorage, plus an inconsistently used SecureStore helper                                             |
| Networking    | Axios and `fetch` called directly from screens/components                                                |
| Maps/location | `react-native-maps`, Expo Location, direct Google Places/Details/Geocoding HTTP calls                    |
| Media/device  | Expo Image Picker, file system imports, sharing, clipboard, linking                                      |
| Build         | Expo Continuous Native Generation/prebuild and EAS profiles                                              |
| API           | REST/JSON plus multipart uploads; production Render URL hard-coded                                       |
| Testing/CI    | None present                                                                                             |
| Monitoring    | Console logging only; no crash, analytics, tracing, or performance SDK                                   |

`package.json` sets `main` to `expo-router/entry`; root `index.js` is therefore not the active entry point.

## 4. System context (C4 level 1)

```mermaid
flowchart LR
    Buyer[Buyer]
    Vendor[Approved Vendor]
    Ops[Administrator / Operations]
    App[ViaFarm Mobile App]
    API[ViaFarm REST Backend\nRender-hosted]
    Admin[External Admin System]
    Google[Google Maps Platform\nMaps, Places, Geocoding]
    Device[Mobile OS Services\nlocation, camera, photos, storage, links]
    UPI[UPI Application / QR Scanner]
    Push[Push Notification Services\nintended; mobile path incomplete]

    Buyer --> App
    Vendor --> App
    App -->|HTTPS REST + bearer token| API
    Ops --> Admin
    Admin --> API
    App -->|native SDK + direct web APIs| Google
    App --> Device
    App -->|deep link or displayed QR| UPI
    App -. device-token registration .-> Push
    API -. message dispatch .-> Push
```

### 4.1 Trust boundaries

- Device input and local persistence are untrusted from the backend’s perspective.
- Navigation/role checks in the app are usability controls, not authorization.
- Backend responses, including any URL, must be validated before the app follows them or attaches credentials.
- UPI display/deep-linking does not establish payment success; only a verified provider-to-backend result does.
- Google/client API keys are extractable and must be restricted by platform, bundle/package signature, API, quota, and monitoring.

## 5. Container/runtime architecture (C4 level 2)

```mermaid
flowchart TB
    subgraph Mobile["ViaFarm Expo / React Native process"]
        Entry[expo-router/entry]
        Root[Root Stack + AuthProvider]
        RoutePolicy[Root/auth redirect helper]
        BuyerUI[Buyer routes and UI components]
        VendorUI[Vendor routes and UI components]
        Context[AuthContext\nuser + selected location/address]
        LocalState[Per-screen React state/effects]
        HTTP[Scattered axios/fetch adapters]
        Normalize[Per-file DTO fallbacks/normalizers]
        Async[AsyncStorage]
        Secure[SecureStore helper\nsecondary token key]
        Native[Expo/native modules]
    end

    Entry --> Root
    Root --> Context
    Root --> RoutePolicy
    RoutePolicy --> BuyerUI
    RoutePolicy --> VendorUI
    BuyerUI --> LocalState
    VendorUI --> LocalState
    BuyerUI --> Context
    VendorUI --> Context
    BuyerUI --> HTTP
    VendorUI --> HTTP
    HTTP --> Normalize
    Context --> Async
    BuyerUI --> Async
    VendorUI --> Async
    BuyerUI --> Native
    VendorUI --> Native
    Secure -. written on one login path .-> BuyerUI

    HTTP --> REST[ViaFarm Backend]
    Native --> Google[Google APIs]
    Native --> OS[Device/UPI services]
```

### 5.1 Runtime ownership today

| Layer              | Actual responsibility                                                        | Architectural issue                                                 |
| ------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Route/screens      | UI, validation, network, DTO parsing, totals, persistence, navigation        | Too many concerns; very large files and duplicated behavior         |
| Components         | Visual composition plus direct API mutations/fetching                        | “Reusable” components own business/network logic                    |
| AuthContext        | Session bootstrap/login/logout plus buyer/vendor location/profile operations | Oversized partial service; errors and storage are inconsistent      |
| Utilities          | Routing, token helper, location normalization/static data                    | Located under `app/`, so Expo Router can treat non-routes as routes |
| Backend            | Authoritative remote state                                                   | Contract version/schema not bound to app                            |
| Device persistence | Token/user/location/vendor selection                                         | Split across unencrypted and secure stores; no migrations/expiry    |

## 6. Component and feature topology

```mermaid
flowchart TB
    Root[app/_layout]
    Guard[app/index + authRouting]
    Auth[Auth routes]
    BuyerTabs[Buyer tabs]
    VendorTabs[Vendor tabs]
    BuyerScreens[Buyer standalone routes]
    VendorScreens[Vendor standalone routes]
    Dashboard[Buyer dashboard components]
    Catalog[Category/product/vendor components]
    Cart[Cart and recommendation components]
    VendorComponents[Vendor dashboard/order/catalog components]
    Common[Common location, header, card components]
    Infra[Auth/storage/location utilities]

    Root --> Guard
    Root --> Auth
    Guard --> BuyerTabs
    Guard --> VendorTabs
    BuyerTabs --> Dashboard
    BuyerTabs --> BuyerScreens
    VendorTabs --> VendorScreens
    Dashboard --> Catalog
    BuyerScreens --> Catalog
    BuyerScreens --> Cart
    VendorScreens --> VendorComponents
    Dashboard --> Common
    Catalog --> Common
    VendorComponents --> Common
    Auth --> Infra
    BuyerScreens --> Infra
    VendorScreens --> Infra
```

The component graph is visually modular but not behaviorally modular: product-card, cart, wishlist, filtering, normalization, and HTTP logic recur across route and dashboard implementations.

## 7. Bootstrap, navigation, and authorization

### 7.1 Bootstrap sequence

```mermaid
sequenceDiagram
    participant OS as Mobile OS
    participant Entry as Expo Router entry
    participant Root as Root layout
    participant Auth as AuthContext
    participant Store as AsyncStorage
    participant Index as Root route
    participant Router as Expo Router

    OS->>Entry: Start app/deep link
    Entry->>Root: Mount route tree
    Root->>Auth: Mount provider
    Auth->>Store: Read userToken and userData
    Store-->>Auth: Cached session or null
    Auth->>Auth: Set user/loading
    Root->>Index: Render entry route
    Index->>Index: getAuthenticatedRoute(user)
    Index->>Router: Replace with auth/buyer/vendor/status route
```

Startup trusts cached user data without validating token expiry or refreshing user/vendor status. A vendor approval change is therefore not automatically observed until session/profile refresh.

### 7.2 Navigation graph

```mermaid
flowchart TD
    Launch[Launch] --> Session{Cached user?}
    Session -->|No| AuthGroup[Authentication group]
    Session -->|Yes| Role{Role}
    Role -->|Buyer/default| BT[Buyer tabs]
    Role -->|Vendor| Approval{Status}
    Approval -->|pending| VP[Pending screen]
    Approval -->|rejected| VR[Rejected screen]
    Approval -->|approved| VT[Vendor tabs]

    BT --> Home
    BT --> Category
    BT --> Map
    BT --> Cart
    Home --> Product
    Home --> VendorDetail
    Product --> Wishlist
    Product --> Cart
    Cart --> Review
    Review --> Payment
    BT --> Orders
    Orders --> OrderDetail

    VT --> Dashboard
    VT --> VendorOrders
    VT --> Products
    VT --> VendorProfile
    Products --> Coupons
```

### 7.3 Navigation defects

- Buyer and Vendor tab layouts do not independently enforce authentication, role, or approval. Direct/deep-linked routes rely on backend rejection.
- Password login performs exact-case role checks and direct resets, whereas the shared helper normalizes role/status.
- OTP verification writes storage without synchronously updating `AuthContext`.
- Auth onboarding writes a user before profile completion, allowing the auth-layout redirect to race the intended profile route.
- Auth layout declares `login-otp`, but no corresponding file exists.
- Several category buttons target nonexistent `AllHandicrafts`, `AllPlants`, `AllSeeds`, and `AllVegetables` routes.
- Notification fallbacks target nonexistent `/OrderDetails`, `/order/:id`, and `/product/:id` routes.
- `RatingCardAlso` navigates to an empty route name.
- Route parameters mix Expo Router search parameters with React Navigation-style `route.params`.
- Multiple modules import Expo Router internal build paths, which are not stable public API.
- Non-screen context/utility/data files are inside `app/`; Expo Router scans this folder as routes. Two route files are entirely commented and several infrastructure modules have no valid route component.

### 7.4 Target route policy

```mermaid
flowchart LR
    DeepLink[Initial/deep-link route] --> SessionGate[Session validity gate]
    SessionGate --> RoleGate[Role and vendor-status gate]
    RoleGate --> ParamGate[Typed route-parameter validation]
    ParamGate --> Screen[Feature screen]
    SessionGate -->|invalid| Login[Login reset]
    RoleGate -->|forbidden| CorrectHome[Authorized home/status screen]
    ParamGate -->|invalid/missing| SafeError[Not found / recovery]
```

Move infrastructure outside `app/`, define typed canonical route builders, and guard route groups at their layouts as well as at initial entry.

## 8. Authentication, session, and local persistence

### 8.1 Current authentication sequence

```mermaid
sequenceDiagram
    actor User
    participant Screen as Login screen
    participant Ctx as AuthContext
    participant API as Auth API
    participant Async as AsyncStorage
    participant Secure as SecureStore
    participant Router

    User->>Screen: Mobile + password
    Screen->>Ctx: login(credentials)
    Ctx->>API: POST /api/auth/login
    API-->>Ctx: token + user
    Ctx->>Async: Save userToken + userData
    Ctx->>Ctx: setUser(user)
    Ctx-->>Screen: Result
    Screen->>Secure: Save same token as user_token
    Screen->>Router: Direct role-based reset
```

OTP login does not use the same path; it writes AsyncStorage from the screen and can leave provider state stale.

### 8.2 Storage keys found

| Key                        | Store        | Purpose/status                                                 |
| -------------------------- | ------------ | -------------------------------------------------------------- |
| `userToken`                | AsyncStorage | Actual bearer-token source used across most calls              |
| `userData`                 | AsyncStorage | Cached user/role/status bootstrap source                       |
| `user_token`               | SecureStore  | Written on password login; not read by active API/session code |
| `buyerAddress`             | AsyncStorage | Cached normalized/default buyer address                        |
| `buyerLocation`            | AsyncStorage | Cached selected buyer location                                 |
| `vendorAddress`            | AsyncStorage | Cached vendor location/address                                 |
| `expoPushToken`            | AsyncStorage | Intended push token cache; notification path incomplete        |
| `selectedVendorId_viafarm` | AsyncStorage | Cart vendor group selected for checkout                        |

### 8.3 Risks

- Bearer tokens and full user data are unencrypted in AsyncStorage and may be exposed through device backup/extraction depending on platform posture.
- Two token keys can diverge; logout clears AsyncStorage but not the SecureStore copy.
- Logout waits for backend success before clearing locally, so offline logout fails.
- No refresh token/expiry parsing, single-flight refresh, global 401 coordination, or device-session management exists.
- Hundreds of console statements include sensitive payloads; one auth method logs mobile, password, and confirmation.
- Startup accepts cached user role/status as authoritative.

### 8.4 Target session design

```mermaid
stateDiagram-v2
    [*] --> Hydrating
    Hydrating --> Anonymous: No usable credential
    Hydrating --> Validating: Access/refresh credential found
    Validating --> Authenticated: Refresh/session check succeeds
    Validating --> Anonymous: Invalid/revoked
    Authenticated --> Refreshing: Access token nearing expiry or 401
    Refreshing --> Authenticated: Single-flight refresh succeeds
    Refreshing --> Anonymous: Refresh fails
    Authenticated --> Anonymous: Local-first logout
```

- Store only the appropriate credential in SecureStore/Keychain/Keystore.
- Keep user/profile in memory or a non-secret cache with schema/version/expiry.
- Central client injects token and performs one coordinated refresh/logout.
- Clear local credential first on logout; server revocation is best-effort.
- Revalidate vendor approval/status at bootstrap and foreground intervals.
- Redact secrets/PII from logs and crash metadata.

## 9. State-management architecture

### 9.1 Current state ownership

| State category                 | Current mechanism                                   | Effect                                                     |
| ------------------------------ | --------------------------------------------------- | ---------------------------------------------------------- |
| Session/user/location/address  | AuthContext + AsyncStorage                          | Globally reachable but mixes concerns and remote mutations |
| Products/vendors/categories    | Screen/component state                              | Repeated fetches; no shared freshness or invalidation      |
| Wishlist/cart                  | Screen/component state, backend, some device events | Cross-screen drift and ad-hoc refresh                      |
| Checkout/payment               | Route state + screen effects                        | Remount may repeat side effects; recovery is weak          |
| Vendor orders/products/coupons | Local state + optimistic changes                    | Inconsistent rollback and stale dashboard/list views       |
| Language/theme                 | Local state/template hooks                          | Language nonfunctional; theme partially template-derived   |

No Redux or Redux-Saga exists. `global.tldr` is an unrelated conceptual sketch and must not be used as the architecture diagram.

### 9.2 Target state categories

- **Ephemeral UI state:** modal visibility, focused field, local filters—component state.
- **Server state:** products, cart, wishlist, orders, coupons, profiles—query/cache library with stable keys, freshness, retries, cancellation, invalidation, and mutation rollback.
- **Session state:** small explicit provider/store backed by secure credentials.
- **Checkout workflow:** explicit reducer/state machine keyed by backend checkout token and idempotency key.
- **Persisted preferences:** versioned local preference store (language, non-sensitive display choices).
- **Navigation state:** router-owned; no duplicated domain truth in route params beyond identifiers.

## 10. Network and API architecture

### 10.1 Current request path

The production URL `https://api.viafarm.in` appears 77 times across 73 application/component files. Axios and `fetch` are mixed; nearly every file independently:

1. Reads `userToken` from AsyncStorage.
2. Builds an authorization header.
3. Calls a hard-coded URL.
4. Guesses one of several response envelopes.
5. Maps IDs/fields through local fallbacks.
6. Logs/alerts an error or silently returns empty data.

Only product create/edit define local axios instances; there is no global base URL, timeout, correlation ID, refresh interceptor, response/error schema, or retry policy.

### 10.2 Observed API domains

| Domain                | Representative mobile capabilities                                             |
| --------------------- | ------------------------------------------------------------------------------ |
| Auth                  | Signup/OTP/profile/password/login/logout/forgot/reset                          |
| Buyer identity        | Profile, profile media, address CRUD/default, selected location                |
| Discovery/catalogue   | Banners, categories/varieties, search, collections, product/vendor details     |
| Wishlist/cart         | Wishlist changes, cart CRUD/quantity/vendor selection, coupon, delivery charge |
| Checkout/orders       | Quote/checkout, delivery order, pickup order, order list/detail, review        |
| Payment/donation      | UPI data, status polling, donation creation/status                             |
| Vendor                | Dashboard/revenue/analytics, profile/location, catalogue, orders, coupons      |
| Notifications/content | Notification list/token intent; About/Terms/Privacy/support/banner content     |
| Admin dependencies    | Categories, varieties, banners, approvals and CMS managed outside mobile       |

The Postman collection has 182 requests: Auth 17, Buyer 70, Vendor 29, Admin 56, Notifications 7, Reset 2, Test 1. It is broader than the mobile surface and is a reference collection, not a verified executable API specification: it has no test assertions, descriptions, saved examples, collection scripts, or declared values for 15 referenced ID variables. It repeats bearer headers in 151 requests and defaults to localhost, while mobile compiles the Render production URL.

### 10.3 Contract drift and unsafe fallback behavior

- Coupon code tries multiple apply/remove/update routes; checkout validation can fall back to `/orders/place` with `validateOnly`.
- Payment screens poll up to eleven candidate endpoints every three seconds, including backend-provided absolute URLs.
- Attaching a bearer token to an untrusted backend-provided absolute URL is a credential-exfiltration risk; URLs must be same-origin allow-listed or represented as relative identifiers.
- Pickup/today-order status code probes several mutation routes in sequence.
- Push-token path differs between mobile intent and Postman.
- Responses are normalized with many alternative ID/value shapes, masking server incompatibility.
- A delivery-charge header contains `Baerer`.

Never probe state-changing endpoints. One operation must map to one versioned route/method/idempotency contract.

### 10.4 Target HTTP and repository design

```mermaid
flowchart LR
    Screen[Route/screen]
    Hook[Typed feature query/mutation hook]
    Repo[Domain repository]
    Client[Central HTTP client]
    Schema[Generated/validated DTO schema]
    Session[Secure session provider]
    Env[Validated environment config]
    API[ViaFarm API]
    Telemetry[Redacted metrics/traces]

    Screen --> Hook --> Repo --> Client --> API
    Schema --> Repo
    Session --> Client
    Env --> Client
    Client --> Telemetry
```

The client should provide:

- Validated public `API_BASE_URL` selected per development/staging/production build.
- HTTPS and same-origin enforcement; connection/request timeout and cancellation.
- Bearer injection, single-flight refresh, and global unauthorized handling.
- Typed normalized success/error envelopes with request/correlation IDs.
- Safe retry only for idempotent reads or mutations with idempotency keys.
- Redacted structured telemetry.
- Multipart helper with media constraints/progress.
- Runtime schema validation at external boundaries.

Feature repositories should be the only code aware of endpoint/DTO details. UI consumes domain models and typed errors.

## 11. Logical data architecture

The following is inferred; backend owners must confirm names, cardinalities, deletion rules, and indexes.

```mermaid
erDiagram
    USER {
      string id
      string mobileNumber
      string name
      enum role
      enum vendorStatus
    }
    VENDOR {
      string id
      string userId
      string upiId
      string status
      number rating
    }
    ADDRESS {
      string id
      string buyerId
      string fullAddress
      string pinCode
      boolean isDefault
    }
    LOCATION {
      string ownerId
      enum ownerType
      string geoType
      number longitude
      number latitude
      number deliveryRadius
    }
    CATEGORY {
      string id
      string name
    }
    VARIETY {
      string id
      string categoryId
      string name
    }
    PRODUCT {
      string id
      string vendorId
      string categoryId
      string varietyId
      string name
      decimal price
      decimal stock
      string unit
      enum status
    }
    CART {
      string id
      string buyerId
      string selectedVendorId
      string couponId
    }
    CART_ITEM {
      string id
      string cartId
      string productId
      string vendorId
      decimal quantity
    }
    COUPON {
      string id
      string vendorId
      string code
      enum discountType
      decimal discountValue
      datetime startsAt
      datetime expiresAt
    }
    ORDER {
      string id
      string buyerId
      string vendorId
      enum fulfilmentType
      enum orderStatus
      enum paymentStatus
      decimal payableTotal
    }
    ORDER_ITEM {
      string id
      string orderId
      string productId
      decimal quantity
      decimal unitPrice
      string productSnapshot
    }
    PAYMENT {
      string id
      string orderId
      enum status
      decimal amount
      datetime expiresAt
    }
    REVIEW {
      string id
      string buyerId
      string orderItemId
      string productId
      number rating
    }
    NOTIFICATION {
      string id
      string recipientId
      string type
      string targetId
      boolean read
    }
    DONATION {
      string id
      string buyerId
      decimal amount
      enum paymentStatus
    }

    USER ||--o| VENDOR : may_be
    USER ||--o{ ADDRESS : buyer_owns
    USER ||--o| LOCATION : buyer_selects
    VENDOR ||--o| LOCATION : serves_from
    VENDOR ||--o{ PRODUCT : lists
    CATEGORY ||--o{ VARIETY : contains
    CATEGORY ||--o{ PRODUCT : classifies
    VARIETY ||--o{ PRODUCT : specializes
    USER ||--o| CART : owns
    CART ||--o{ CART_ITEM : contains
    PRODUCT ||--o{ CART_ITEM : references
    VENDOR ||--o{ COUPON : issues
    USER ||--o{ ORDER : places
    VENDOR ||--o{ ORDER : fulfils
    ORDER ||--|{ ORDER_ITEM : contains
    PRODUCT ||--o{ ORDER_ITEM : snapshot_of
    ORDER ||--o| PAYMENT : paid_by
    ORDER_ITEM ||--o| REVIEW : reviewed_by
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ DONATION : makes
```

### 11.1 Data invariants

- GeoJSON uses `[longitude, latitude]`; coordinate ranges and India/service-area rules are validated.
- Money uses integer minor units or exact decimal with explicit INR currency and rounding.
- Order lines store immutable commercial snapshots even when a product is later edited/deleted.
- Order lifecycle and payment status are separate enums/state machines.
- One default buyer address is enforced transactionally.
- Coupon usage and stock reservation are atomic under concurrent order placement.
- Product/vendor ownership is enforced server-side.
- Deletes preserve referenced order/payment/audit history.

## 12. Location, maps, and reference data

### 12.1 Current flow

The app uses Expo foreground location, reverse geocoding, manual India address fields, native map pins, and direct Google Places web APIs. Buyer location, saved delivery addresses, and vendor location/service radius are separate backend concepts with overlapping UI.

`locationAddress.ts` constructs normalized address/GeoJSON payloads correctly in `[lng, lat]` order. However:

- Local Best and vendor detail include hard-coded Delhi coordinates.
- Missing coordinates can fall back to `0,0` or `28,77` in some paths.
- Map-tab selection is not persisted or returned to a caller.
- Address edit handles fewer fields than address create.
- Direct Google HTTP URLs with key/search data are logged.
- Radius requirements conflict: common selector/API notes indicate 25–300 km while profile accepts 0–10,000.

### 12.2 Reference dataset

- `pincodes.csv`: 39,736 data rows, 2 blank rows, and 410 duplicate-row groups; about 2.29 MB; not imported at runtime.
- `app/utils/indiaLocationOptions.ts`: generated 44,247-line, about 957 KB in-bundle mapping with 35 states, 594 districts, 3,161 cities, and 25,228 pincode entries.
- No generator, upstream attribution/license, data timestamp, checksum, validation, or update procedure is included.

Target: keep one canonical, versioned dataset generation pipeline; validate/deduplicate source; publish metadata; lazy-load/split or query indexed data rather than parsing a near-megabyte module at app startup/bundle time; add coordinate/address contract tests.

## 13. Cart, checkout, order, and payment architecture

### 13.1 Current transaction path

```mermaid
sequenceDiagram
    actor Buyer
    participant CartUI
    participant ReviewUI
    participant PaymentUI
    participant API
    participant UPI

    Buyer->>CartUI: Select vendor/items, quantity, coupon
    CartUI->>API: Several cart/coupon/delivery calls
    Buyer->>ReviewUI: Delivery or pickup
    ReviewUI->>API: Fetch generic checkout
    Note over ReviewUI,API: May delete coupon on mount; may probe routes
    Buyer->>PaymentUI: Confirm
    PaymentUI->>API: Place order on screen mount
    API-->>PaymentUI: Order/payment/UPI fields
    PaymentUI-->>Buyer: QR/deep link
    loop Every 3 seconds, up to 40 cycles
      PaymentUI->>API: Probe many possible status endpoints
      API-->>PaymentUI: Various shapes/statuses
    end
    Buyer->>PaymentUI: Manual paid assertion
    PaymentUI->>PaymentUI: Local success possible
    Buyer->>UPI: External payment interaction
```

Current risks include order creation as a mount side effect, no visible idempotency key, incomplete pickup payload reconstruction, hard-coded fallback address ID, coupon double-subtraction, donation UI value not propagated from review, and local payment success without verification.

### 13.2 Target transaction design

```mermaid
sequenceDiagram
    actor Buyer
    participant App
    participant Checkout as Checkout API
    participant Orders as Order API
    participant Payment as Payment API
    participant Provider as UPI Provider

    Buyer->>App: Review one vendor cart
    App->>Checkout: Create/refresh quote
    Checkout-->>App: checkoutToken + version + authoritative totals + expiry
    Buyer->>App: Confirm fulfilment/address/slot
    App->>Orders: Place(checkoutToken, idempotencyKey)
    Orders-->>App: order + paymentIntent
    App->>Provider: Open UPI link/show signed QR
    Provider->>Payment: Verified webhook/callback
    loop One canonical resource until terminal
      App->>Payment: GET /payment-intents/{id}
      Payment-->>App: pending/paid/failed/expired
    end
    App->>Orders: GET /orders/{id}
    Orders-->>App: Authoritative receipt/status
```

Architectural requirements:

- Quote token binds buyer, selected vendor, item versions, stock, address/slot, coupon, charges, total, and expiry.
- Placement is idempotent and returns the same order for a repeated key.
- The app never follows arbitrary status URLs with bearer credentials.
- Payment provider verification happens backend-side; manual “paid” may only request a recheck.
- Pending payment is recoverable after process death through an order/payment repository.
- State-changing calls are never endpoint-probed or automatically repeated without idempotency.
- Receipt/status screens consume canonical order state and immutable item snapshots.

## 14. Notification architecture

Current in-app notification list calls `GET /api/notifications`, but cards ignore their CTA callback. Candidate routes are inconsistent. The push utility is fully commented, `AuthContext` imports its missing export, the active package lacks `expo-notifications`, app config has no notification plugin, and the intended save-token endpoint disagrees with Postman. Therefore push notifications are not operational in the authoritative project configuration.

Target flow:

```mermaid
sequenceDiagram
    participant App
    participant OS as APNs/FCM permission and token
    participant Push as Expo/native push service
    participant API
    participant Router

    App->>OS: Explain and request permission
    OS-->>App: Platform token/denial
    App->>Push: Obtain project push token
    Push-->>App: Rotatable device token
    App->>API: Upsert token with device/user metadata
    API-->>App: Accepted
    API->>Push: Send typed payload
    Push-->>App: Notification
    App->>Router: Validate type + canonical target ID + role
    Router-->>App: Open existing route or safe fallback
```

Define one payload schema (`type`, `targetType`, `targetId`, optional secondary IDs, version), token upsert/removal/rotation, permission state, foreground/background handling, read state, badge policy, and deep-link tests. Do not place private order/product data in lock-screen text without policy.

## 15. Platform and deployment architecture

### 15.1 Source-of-truth and generation

`android/` and `ios/` are ignored by `.gitignore`, so the intended model is Expo managed/CNG:

```mermaid
flowchart LR
    Source[TypeScript/JS/assets]
    Config[package.json + app.json + eas.json]
    Prebuild[Expo config plugins / prebuild]
    Android[Generated Gradle project]
    IOS[Generated Xcode/CocoaPods project]
    EAS[EAS remote build/signing]
    Internal[Internal APK/simulator]
    Stores[Play Store / App Store]

    Source --> Prebuild
    Config --> Prebuild
    Prebuild --> Android
    Prebuild --> IOS
    Android --> EAS
    IOS --> EAS
    EAS --> Internal
    EAS --> Stores
```

Native folders are disposable outputs. Any required native change must be expressed in Expo config/plugin code or it will disappear on clean prebuild/EAS.

### 15.2 App identity and native drift

| Surface                               | Identity/config observed                             |
| ------------------------------------- | ---------------------------------------------------- |
| Active `app.json` Android package     | `com.viafarm.android`                                |
| Active `app.json` iOS bundle ID       | `com.viafarm.android` (unusual Android-named iOS ID) |
| Local generated Gradle                | `com.viafarm.android`                                |
| Local generated Xcode                 | `com.devsanjaychauhan.viafarm`                       |
| Existing generated debug APK metadata | `com.devsanjaychauhan.viafarm`                       |
| Deep-link scheme                      | `viafarm`                                            |
| Orientation source config             | Portrait                                             |
| Architecture                          | New Architecture enabled                             |

Local native outputs are stale/drifted. Old URL schemes, pods, package IDs, orientation entries, test-target references, and notification artifacts must not be trusted. Perform a clean prebuild in CI after identity decisions and validate resulting manifests.

### 15.3 EAS profile matrix

| Profile              | Intended use               | Current artifact/distribution                        | Concerns                                                 |
| -------------------- | -------------------------- | ---------------------------------------------------- | -------------------------------------------------------- |
| `development`        | Developer build            | Internal Android APK, iOS simulator; dev client flag | `expo-dev-client` absent                                 |
| `preview`            | Internal QA                | Internal/default                                     | Environment/channel not declared                         |
| `production`         | Store                      | Android AAB; iOS store                               | Builder image set to mutable `latest`; no submit profile |
| `production-testing` | Release-mode internal test | Android release APK; mixed iOS store override        | Distribution intent inconsistent                         |
| `production-apk`     | Sideloadable release       | Android APK                                          | No auto-increment                                        |

There is no explicit environment matrix, EAS update/release channel, Node/npm pin, build-image pin across profiles, submit profile, artifact policy, or automated promotion model. Generated Expo Updates is disabled.

### 15.4 Signing

Local generated Android `release` points to debug signing. Because native output is derived, EAS production credentials should be the source for store signing; nevertheless a local release artifact must never be represented as production-signed. Document credential owners, rotation/recovery, Play App Signing, App Store Connect roles, and separate non-production identifiers.

### 15.5 Permissions and privacy manifests

Generated Android declares fine/coarse location, legacy read/write external storage, record audio, overlay, vibration, Internet, and `allowBackup=true`; merged dependencies add further capabilities. Generated iOS descriptions include camera, photos, Face ID, always/foreground location, and microphone. Observed ViaFarm journeys need foreground location and contextual photo/camera/media sharing, but not clearly microphone, overlay, background/always location, or broad legacy storage.

Use `android.blockedPermissions`/plugin configuration and iOS purpose strings to produce least-privilege manifests. Request just in time. Reassess `allowBackup` once token storage is corrected. The iOS privacy manifest currently declares no collected data, although ViaFarm processes identifiers, precise location/address, images/user content, orders, reviews, donations/payment metadata, and notification tokens. App Store Privacy and Play Data Safety must be based on a formal data-flow inventory, including backend retention/sharing.

### 15.6 Maps, Firebase, and keys

- Google Maps key is committed in app config and repeated in source/generated native files. Client keys are public by nature, but require application/API/quota restrictions and rotation if unrestricted.
- Direct Places/Details/Geocoding REST from mobile exposes key and search/location metadata; prefer a restricted SDK or backend proxy depending Google licensing/security design.
- Key-bearing URLs and user search text are logged.
- `google-services.json` is tracked, but active `app.json` does not register `android.googleServicesFile`, there is no iOS counterpart, and notification configuration is incomplete.
- Do not confuse client API keys with server secrets; no private key/service-account secret should enter the app.

## 16. Dependencies and repository hygiene

### 16.1 Notable dependency observations

- Expo-compatible versions pass the locally available alignment map, subject to offline validation.
- `expo-file-system` is directly imported but only transitively installed; declare and use the SDK 54-supported API.
- `expo-notifications` and `expo-dev-client` are referenced/configured by old/current paths but absent from current dependencies.
- Several sizeable libraries appear unused in static imports (including Skia, Victory Native, Markdown Display, QR SVG, native clipboard, picker, linear gradient, and Pretty Format); confirm dynamic/config use before removal.
- Backup package/lock files are stale and create ambiguity.
- `index.js` imports nonexistent `./App` but is bypassed by Expo Router entry.

#### Complete declared dependency inventory

| Category                        | Packages declared in the current manifest                                                                                                                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core runtime/web                | `expo`, `react`, `react-dom`, `react-native`, `react-native-web`                                                                                                                                                                                                          |
| Routing/navigation              | `expo-router`, `expo-linking`, `@react-navigation/native`, `@react-navigation/bottom-tabs`, `@react-navigation/elements`, `react-native-screens`, `react-native-safe-area-context`, `react-native-gesture-handler`                                                        |
| State/persistence               | `@react-native-async-storage/async-storage`, `expo-secure-store`                                                                                                                                                                                                          |
| Networking                      | `axios`                                                                                                                                                                                                                                                                   |
| Maps/location/date/input        | `react-native-maps`, `expo-location`, `@react-native-community/datetimepicker`, `@react-native-picker/picker`, `expo-checkbox`                                                                                                                                            |
| Device/media/system             | `expo-clipboard`, `@react-native-clipboard/clipboard`, `expo-device`, `expo-font`, `expo-haptics`, `expo-image`, `expo-image-picker`, `expo-sharing`, `expo-splash-screen`, `expo-status-bar`, `expo-symbols`, `expo-system-ui`, `expo-web-browser`, `@expo/vector-icons` |
| Animation/graphics/presentation | `react-native-reanimated`, `react-native-worklets`, `react-native-svg`, `react-native-qrcode-svg`, `expo-linear-gradient`, `@shopify/react-native-skia`, `react-native-gifted-charts`, `victory-native`, `react-native-markdown-display`, `pretty-format`                 |
| Development                     | `typescript`, `@types/react`, `eslint`, `eslint-config-expo`, `@expo/ngrok`, `react-native-svg-transformer`                                                                                                                                                               |

| Manifest script | Command                           | Architectural use/gap                                                                |
| --------------- | --------------------------------- | ------------------------------------------------------------------------------------ |
| `start`         | `expo start`                      | Local Metro/Expo development                                                         |
| `android`       | `expo run:android`                | Local prebuild/native Android run                                                    |
| `ios`           | `expo run:ios`                    | Local prebuild/native iOS run                                                        |
| `web`           | `expo start --web`                | Web development entry; product support is not documented                             |
| `lint`          | `expo lint`                       | Intended lint gate; audit run was blocked by offline missing native resolver binding |
| `reset-project` | `node ./scripts/reset-project.js` | Dangerous starter reset; should not be part of normal ViaFarm workflow               |

There is no manifest script for type checking, tests, coverage, E2E, production build, submission, or a consolidated release check.

### 16.2 Generated/local footprint

- `.expo` is about 13 MB.
- Local `android` is about 1.7 GB.
- Local `ios` is about 939 MB.
- These are ignored machine-specific/generated outputs and are not to be committed as authored architecture.
- Local Expo/Xcode logs can contain another developer’s absolute paths; keep them ignored and out of support bundles unless sanitized.

### 16.3 Repository safety

`scripts/reset-project.js` is the create-expo starter reset utility and can move/delete the real app directory. The starter README still encourages its use. Remove it after confirmation or put an explicit safety guard/documentation around it; do not run it on this repository.

## 17. Assets and static data architecture

There are 58 tracked raster images totaling roughly 2.2 MB. Static analysis found approximately 30 referenced and 28 apparently unused (about 1.71 MB), including Expo starter images and replaced/duplicate icons. `directionLocation.png` and `mapDirection.png` are byte-identical. `emptyShoppingCard.jpg` is an unused 4500×4500 image around 830 KB. Several large rasters are displayed at very small sizes.

The same opaque square logo is configured as Android adaptive foreground/background/monochrome, splash, favicon, and iOS icon. A monochrome adaptive icon must be a valid mask; separate platform-specific assets should be produced and visually validated.

Runtime code also references external placeholder/stock/avatar image hosts. Production should define CDN ownership, allow-list/privacy behavior, cache policy, failure placeholders, content moderation, provenance/license, and removal of untrusted demo URLs.

Target asset pipeline: source-of-truth design exports → naming/license manifest → dimensions/compression checks → generated platform variants → visual snapshots → bundle-size budget.

## 18. Security and privacy threat summary

| Priority | Threat/finding                                          | Boundary/impact                       | Required control                                                  |
| -------- | ------------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------- |
| Critical | Prefilled mobile/password and OTP alerts                | Account secrets exposed in release UI | Remove; rotate; backend OTP never returned                        |
| Critical | Manual/local payment success                            | Financial/order integrity             | Backend-verified terminal state only                              |
| Critical | Bearer sent to candidate/backend-returned absolute URLs | Token exfiltration                    | Same-origin URL construction and endpoint allow-list              |
| Critical | Current source fails type/build gate                    | Undefined runtime/release safety      | Restore compiler/linter gates                                     |
| High     | Token in AsyncStorage plus stale SecureStore copy       | Session theft/inconsistency           | One secure credential store and migrations                        |
| High     | Password/PII/key-bearing URL logs                       | Secret/privacy leakage                | Redacted structured logger and production stripping               |
| High     | No route-group role guards                              | Opposite-role UI can mount            | Guard every protected layout; backend ownership remains mandatory |
| High     | Guessed mutation endpoints/retries                      | Duplicate/corrupt side effects        | Canonical API and idempotency                                     |
| High     | Hard-coded production URL/no environment boundary       | Test data can hit production          | Validated dev/stage/prod config                                   |
| High     | Broad permissions and backup enabled                    | Excess device/data access             | Least privilege and secure-store posture                          |
| High     | Google keys potentially unrestricted                    | Quota/billing misuse                  | App/API restrictions, quotas, monitoring, rotation                |
| High     | Cached role/status trusted                              | Revoked/suspended access UX           | Bootstrap/foreground server validation                            |
| Medium   | No integrity/attestation/pinning strategy               | Tampered clients/traffic              | Risk-based platform integrity; TLS controls; backend trust model  |
| Medium   | No privacy data inventory                               | Store/legal mismatch                  | Data map, retention/deletion, declarations and policy alignment   |

Security controls must not rely on obscuring values inside a mobile bundle. Backend authorization, ownership, validation, rate limits, replay protection, idempotency, payment verification, and audit records are essential.

## 19. Quality, testing, and observability

### 19.1 Measured baseline

- Authored `app/` and `components/` source contains about 115,722 lines, including the 44,247-line generated India location module; excluding that generated module leaves roughly 71,000 lines of route/component code.
- Particularly large behavioral files include `ViewOrderProduct` (~2,919 lines), `VendorsDetails` (~2,806), `AddToCard` (~2,737), `navbar` (~2,160), `ReviewOrder` (~2,045), `MyCoupons` (~2,016), `ViewProduct` (~1,978), and `SearchPage` (~1,865). Their size reflects mixed UI, request, normalization, validation, and domain responsibilities.
- `npx tsc --noEmit --pretty false`: 3,170 errors across 92 files. Dominant classes include missing properties on inferred types, implicit `any`, incompatible arguments/overloads, unknown errors, missing exports, route typing, style and multipart/SDK mismatches.
- Immediate blockers include missing `registerForPushNotificationsAsync` and nonexistent `isIOS` export.
- Lint could not complete in the audit environment because an absent optional native resolver binding attempted a network install while the environment was offline. This is a tooling/reproducibility result, not a clean lint result.
- No `*.test.*`, `*.spec.*`, native unit tests, integration tests, E2E suite, assertions in Postman, or CI workflows were found.
- No analytics, crash reporting, performance monitoring, API tracing, global error boundary, or structured remote logging was found.
- Approximately 586 console calls were detected (roughly 324 errors, 166 logs, 96 warnings), including sensitive values.
- Static accessibility scan found roughly 717 touchable controls, 105 inputs, and 262 images, but zero accessibility labels and one explicit role. There are no test IDs or accessibility tests.

### 19.2 Testing pyramid

```mermaid
flowchart TB
    E2E[Small E2E layer\nauth, browse, cart, checkout/payment recovery, vendor fulfilment]
    Integration[Feature integration\nrouting, repositories, cache, forms, state machines]
    Contract[Consumer/API contract\nOpenAPI schemas and mock-server cases]
    Unit[Large unit layer\nnormalizers, totals display, validation, routing policy, location]
    Static[Compiler, lint, format, secrets, dependencies, accessibility rules]

    Static --> Unit --> Contract --> Integration --> E2E
```

Recommended tools can be selected by the team, but capability matters more than brand: unit/component runner compatible with Expo/React Native, request mocking, schema/contract verification, and device-level E2E on Android and iOS. Payment tests need a deterministic sandbox and webhook simulator; never make production payment/order endpoints part of automated tests.

### 19.3 CI/CD gate

```mermaid
flowchart LR
    PR[Pull request] --> Install[Reproducible install]
    Install --> Lint[Lint/format]
    Lint --> Types[Strict typecheck]
    Types --> Unit[Unit/component]
    Unit --> Contract[API contract]
    Contract --> Build[Clean Android/iOS build]
    Build --> E2E[Critical E2E]
    E2E --> Security[Secrets/dependency/config scan]
    Security --> Internal[Signed internal distribution]
    Internal --> QA[Product/QA approval]
    QA --> Store[Controlled store submission]
```

Add dependency caching without hiding lock drift; pin Node/npm and build image; separate environments/identifiers/credentials; publish artifacts and source maps; require manual production approval; document rollback for binary/backend contract and any OTA approach.

### 19.4 Observability

Introduce:

- Crash/error reporting with source maps and PII/secret scrubbing.
- Structured logs at feature/API boundaries; request ID, operation, duration, status class—not body/token/password/OTP.
- API success/latency/error metrics by operation and app version.
- Payment/order reconciliation metrics and alerts for stuck/duplicate/mismatched states.
- Push registration/delivery/open outcomes.
- App start, screen performance, network/offline, and crash-free session measures.
- Release health dashboards and incident ownership/runbooks.

## 20. Accessibility, localization, and resilience architecture

- Establish reusable accessible Button/IconButton/Input/Modal/Image/Card primitives; provide role, label, value/state, focus, error announcement, touch target, and dynamic type behavior.
- Run screen-reader/manual tests on login, location, product, cart, checkout/payment, order, vendor product/order flows.
- Introduce an i18n framework with stable message keys, locale files, interpolation/plural/number/currency/date formatting, fallback locale, persisted preference, and CMS locale policy. The current Language screen changes only local highlight state.
- Add a global error boundary, offline/network awareness, cancellable requests, partial home-module recovery, mutation rollback, and persisted recovery for pending checkout/payment.
- Define supported OS/device/accessibility versions and performance/bundle budgets.

## 21. Target application architecture

### 21.1 Proposed module layout

```text
app/                         # routes/layouts only
  (auth)/
  (buyer)/
  (vendor)/
  _layout.tsx
src/
  core/
    api/                     # client, errors, auth/refresh, schemas
    config/                  # validated environment values
    navigation/              # guards and typed route builders
    observability/           # redacted logging, tracing, crash integration
    persistence/             # secure session and versioned preferences
  domain/
    auth/ catalog/ cart/ checkout/ orders/ payments/ location/ notifications/
  features/
    auth/ buyer-home/ search/ product/ cart/ checkout/ orders/
    vendor-dashboard/ vendor-products/ vendor-orders/ vendor-coupons/
  shared/
    components/ hooks/ media/ validation/ formatting/
assets/
tests/
  unit/ integration/ contract/ e2e/
scripts/
  generate-location-data/ validate-config/ release-check/
```

### 21.2 Dependency rule

```mermaid
flowchart TD
    Routes[Routes] --> Features[Feature presentation/controllers]
    Features --> Domain[Domain use cases/models]
    Features --> Shared[Shared UI/utilities]
    Domain --> Ports[Repository interfaces]
    Infra[API/cache/persistence implementations] --> Ports
    Infra --> Platform[Expo/native platform adapters]
    Infra --> External[REST/Google/push/UPI]

    classDef forbidden fill:#ffe6e6,stroke:#c00;
```

- Routes contain parameter parsing and feature composition only.
- Domain code does not import React Native, Expo Router, Axios, or response DTOs.
- Features do not construct endpoint URLs/read tokens.
- Infrastructure maps validated DTOs to domain models.
- Shared code has no feature-to-feature coupling.
- Server-state cache keys/invalidation are centralized per repository.

### 21.3 Migration without a rewrite

1. Add `src/core/config`, central HTTP client, normalized error model, and secure session adapter while retaining existing screens.
2. Route old requests through thin feature repositories one domain at a time; begin with auth and payment/order.
3. Add schemas/domain models and contract tests at the new boundaries.
4. Move infrastructure out of `app/`; introduce group guards and typed route helpers.
5. Migrate cart/wishlist/product query/mutation logic into shared repositories/hooks and delete duplicate adapters incrementally.
6. Make checkout an explicit state machine with backend quote/idempotency/payment intent.
7. Add CI gates before broader UI refactoring.
8. Consolidate shared accessible UI/i18n/observability while migrating feature screens.

## 22. Architecture decisions recommended

| ADR     | Decision                                                       | Rationale                                                                    |
| ------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| ADR-001 | Continue Expo managed/CNG; native outputs are disposable       | Matches `.gitignore` and EAS; prevents undocumented drift                    |
| ADR-002 | One role-aware binary, guarded at route groups                 | Current product model; safeguards direct/deep-link navigation                |
| ADR-003 | One secure session authority                                   | Removes AsyncStorage/SecureStore split and enables coordinated expiry/logout |
| ADR-004 | One environment-aware typed HTTP client                        | Eliminates 73 URL copies and inconsistent auth/error/retry behavior          |
| ADR-005 | Contract-first REST with runtime schemas                       | Prevents fallback-shape/endpoint guessing and enables consumer tests         |
| ADR-006 | Query cache for server state; local state for UI               | Gives freshness/invalidation without unnecessary global client state         |
| ADR-007 | Backend-authoritative quote/order/payment with idempotency     | Required for financial and transaction integrity                             |
| ADR-008 | Separate payment and fulfilment state machines                 | Prevents labels such as Paid=Delivered                                       |
| ADR-009 | Canonical typed notification payload/deep-link registry        | Makes push and in-app navigation testable                                    |
| ADR-010 | Versioned generated location dataset or indexed service        | Establishes provenance, validation, size/update control                      |
| ADR-011 | Environment-specific identifiers, credentials, and backend     | Prevents QA/dev from affecting production and simplifies promotion           |
| ADR-012 | Static, contract, integration, device E2E gates before release | Current code has no automated safety net                                     |

## 23. Risk-ranked remediation roadmap

### Phase 0 — contain release risk

- Remove/rotate prefilled credentials; stop OTP/password/token/PII logging and OTP alerts.
- Disable local/manual “paid” success; allow only server-verified status.
- Refuse arbitrary absolute status URLs; use an allow-listed canonical endpoint.
- Restore strict TypeScript compilation, working lint install, and clean Android/iOS build.
- Fix missing notification/`isIOS` exports or remove incomplete paths.
- Correct delivery authorization header and block hard-coded address/coordinate fallbacks.

### Phase 1 — secure the platform boundary

- Single SecureStore session, local-first logout, bootstrap validation, global 401/refresh.
- Central environment/client/error/logging layer.
- Buyer/vendor/status layout guards and canonical routes.
- Define versioned checkout/payment/coupon/order/notification contracts with backend.
- Least-privilege permissions, restricted Maps keys, privacy/data-safety inventory.

### Phase 2 — stabilize commerce domains

- Repository/cache layer for catalog, wishlist, cart, checkout, orders, vendor operations.
- Server-authoritative quote/totals, stock/serviceability, idempotent placement, one payment intent/status path.
- Immutable order line snapshot, separate payment/fulfilment states, transition rules.
- Location/address/radius contract and dynamic coordinates.
- Unit/contract/integration tests plus critical Android/iOS E2E.

### Phase 3 — scale product quality

- Consolidate duplicate screens/components and standardize accessible UI states.
- Implement localization or remove unfinished language control.
- Real support/store/legal content, push deep links, analytics/crash/performance monitoring.
- Asset and pincode data pipelines; bundle/performance budgets.
- Reproducible EAS environments, automated internal builds, governed store release/rollback.

## 24. Repository inventory and ownership appendix

This appendix explicitly accounts for every tracked file family. The functional document gives route-level product traceability; the following gives architectural responsibility and disposition.

### 24.1 Root, configuration, contracts, and editor files (19)

| File                              | Role                                        | Classification/action                                                                      |
| --------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `.cursor/mcp.json`                | Local RadonAI/MCP editor endpoint and nonce | Developer-local configuration; do not treat as app runtime; review before sharing          |
| `.gitignore`                      | Ignore policy                               | Establishes native/CNG and generated-output treatment; broaden environment-file protection |
| `.vscode/extensions.json`         | Expo editor recommendation                  | Developer tooling                                                                          |
| `.vscode/settings.json`           | Save/code-action settings                   | Developer tooling                                                                          |
| `README.md`                       | Repository guide                            | Untouched Expo starter; replace with ViaFarm setup/operations guide                        |
| `ViaFarm.postman_collection.json` | 182-request backend reference               | Broad but untested/under-documented; convert to versioned OpenAPI/contract tests           |
| `api.md`                          | Buyer/vendor location notes                 | Useful GeoJSON/radius reference; incomplete and partly inconsistent                        |
| `app.json`                        | Expo application source config              | Identity, scheme, plugins, permissions, Maps key; authoritative for CNG                    |
| `eas.json`                        | Build profiles                              | Development/preview/production variants; needs pinned environments/promotion               |
| `eslint.config.js`                | Expo ESLint flat config                     | Static-analysis source; current run blocked by missing offline binding                     |
| `global.tldr`                     | Redux/Saga conceptual drawing               | User-added scratch; not current ViaFarm architecture                                       |
| `google-services.json`            | Android Firebase client config              | Tracked but not wired by active Expo config; validate/restrict or remove intentionally     |
| `index.js`                        | Legacy Expo entry importing missing `./App` | Inactive because package main is Expo Router; remove after confirmation                    |
| `package-lock.json`               | Current dependency lock                     | Authoritative reproducible dependency graph                                                |
| `package-lock.json.bak`           | Old dependency lock                         | Historical ambiguity; archive outside source or remove after confirmation                  |
| `package.json`                    | Scripts/dependencies/Router entry           | Runtime source of truth                                                                    |
| `package.json.bak`                | Old dependency manifest                     | Historical; includes obsolete notification dependencies                                    |
| `pincodes.csv`                    | Raw-ish India pincode data                  | Unused runtime input; needs provenance/generator/dedup/versioning                          |
| `tsconfig.json`                   | Strict TypeScript/Expo config               | Intended compiler gate; current source does not satisfy it                                 |

### 24.2 `app/` route and infrastructure inventory (74)

| Group                          | Files                                                                                                                                                                                                                                                                          | Architectural role/status                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Root/runtime                   | `_layout.tsx`, `index.tsx`                                                                                                                                                                                                                                                     | Root provider/stack and role/status redirect                                                          |
| Authentication                 | `(auth)/_layout.tsx`, `login.tsx`, `loginWithOtp.tsx`, `VerifyOtpWithLogin.js`, `register.tsx`, `register-otp.tsx`, `setPassword.tsx`, `profile.tsx`, `forget-password.tsx`, `forgetOtpVerify.tsx`, `setPasswordAfterForget.tsx`, `userProfile.tsx`                            | Auth/onboarding; OTP screen bypasses Context; `userProfile` dormant/commented                         |
| Buyer tabs                     | `(tabs)/_layout.tsx`, `(tabs)/index.tsx`, `(tabs)/category.tsx`, `(tabs)/map.tsx`, `(tabs)/myCard.tsx`                                                                                                                                                                         | Buyer navigation/home/category/map/cart                                                               |
| Vendor tabs                    | `(vendors)/_layout.tsx`, `(vendors)/index.tsx`, `(vendors)/orders.tsx`, `(vendors)/products.tsx`, `(vendors)/vendorprofile.tsx`                                                                                                                                                | Vendor navigation/dashboard/orders/catalog/profile                                                    |
| Discovery/listings             | `AllCategory.tsx`, `CategoryVIewAllProduct.tsx`, `LocalBestView.tsx`, `ProductVeriety.tsx`, `SearchPage.tsx`, `ViewAllAroundIndia.tsx`, `ViewAllFressPop.tsx`, `ViewAllFruits.tsx`, `ViewAllVegetables.tsx`, `ViewAllSeeds.tsx`, `ViewAllPlants.tsx`, `ViewAllHandicrafts.tsx` | Buyer collection/search variants; extensive duplicated network/card logic and filename spelling drift |
| Product/vendor/review          | `ViewProduct.tsx`, `ViewOrderProduct.tsx`, `VendorViewProduct.tsx`, `VendorsDetails.tsx`, `VendorsSeeAll.tsx`, `VendorProfileView.tsx`, `SeeAllReview.tsx`, `wishlist.tsx`                                                                                                     | Detail/discovery/wishlist; order product is live-product duplicate rather than snapshot               |
| Cart/checkout/payment          | `OnlyRoutingCart.tsx`, `ReviewOrder.tsx`, `Payment.tsx`, `PickupOnlinePayment.tsx`, `Donate.tsx`                                                                                                                                                                               | Cart wrapper, order quote, UPI/pickup/donation; transaction-integrity hotspots                        |
| Orders/notifications           | `MyOrder.tsx`, `ViewOrderDetails.tsx`, `Notification.tsx`                                                                                                                                                                                                                      | Buyer orders/reviews and notification list/dead CTA                                                   |
| Address/profile                | `AddNewAddress.tsx`, `aditAddress.tsx`, root `profile.tsx`                                                                                                                                                                                                                     | Buyer address CRUD/profile; edit model and spelling inconsistent                                      |
| Vendor secondary               | `MyCoupons.tsx`, `MyRecentlyAllProduct.tsx`                                                                                                                                                                                                                                    | Coupon CRUD and complete recent catalogue                                                             |
| Vendor gates                   | `vendor-pending.tsx`, `vendor-rejected.tsx`                                                                                                                                                                                                                                    | Approval-state routes                                                                                 |
| Content/settings               | `AboutUs.tsx`, `CustomerSupport.tsx`, `Language.tsx`, `Privacy&Policy.tsx`, `RateUs.tsx`, `Terms&Condition.tsx`                                                                                                                                                                | CMS/legal and unfinished/placeholder settings/support                                                 |
| Route-polluting infrastructure | `Responsive.tsx`, `context/AuthContext.tsx`, `utility/Storage.tsx`, `utility/authRouting.ts`, `utility/notifications.tsx`, `utils/indiaLocationOptions.ts`, `utils/locationAddress.ts`                                                                                         | Move outside `app/`; notification file fully commented; generated location data oversized             |
| Dormant/starter root routes    | `register.tsx`, `modal.tsx`                                                                                                                                                                                                                                                    | Root register fully commented; modal is Expo starter                                                  |

### 24.3 `components/` inventory (54)

| Group                   | Files                                                                                                                                                                                                                                                                                                                                        | Architectural role/status                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Category modules        | `allCategory/AllCategory.tsx`, `Fruits.tsx`, `Vegetables.tsx`, `Seeds.tsx`, `Plants.tsx`, `Handicrafts.tsx`                                                                                                                                                                                                                                  | Category sections; several actions target nonexistent route names                                                |
| Common location         | `common/LocationPickerFields.tsx`, `common/DeliveryRadiusSelector.tsx`                                                                                                                                                                                                                                                                       | Shared India address and radius UI; dataset/range contract issues                                                |
| Common commerce         | `common/BannerCard.tsx`, `FreshVendor.tsx`, `LocalVendor.tsx`, `ProductCard.tsx`, `PromCard.tsx`, `VendorsCard.tsx`, `card.tsx`, `navbar.tsx`, `topRatingCard.tsx`                                                                                                                                                                           | Buyer banners/cards/vendors/search/location; navbar oversized; top rating appears dormant                        |
| Common profile          | `common/ProfileHeader.tsx`                                                                                                                                                                                                                                                                                                                   | Appears dormant/unreferenced                                                                                     |
| Buyer dashboard         | `dashboard/AllAroundIndia/AllAroundIndia.tsx`, `HeartIcon.jsx`, `category/CategoryHeading.tsx`, `category/categoryCard.tsx`, `connactNow/CannactNow.tsx`, `exploreNow/ExploreNow.tsx`, `fressPopular/fressPopular.tsx`, `getNow/bannerGet.tsx`, `local-best/LocalBest.tsx`, `smartPicks/SmartPicks.tsx`, `vendorsNearYou/VendorsNearYou.tsx` | Home modules; each owns fetch/normalization and often cart/wishlist behavior; several misspellings/dormant items |
| Cart/product detail     | `myCard/AddToCard.tsx`, `RatingCardAlso.tsx`, `RelatedProduct.tsx`, `SuggestionCard.tsx`                                                                                                                                                                                                                                                     | Main cart/checkout entry and recommendations; RatingCardAlso appears dormant                                     |
| Vendor dashboard/orders | `vendors/Header.tsx`, `Revenue.tsx`, `chart.tsx`, `TodayOrder.tsx`, `OrderAllVendors.tsx`, `OrderCard.tsx`, `filter/OrderFilter.tsx`                                                                                                                                                                                                         | Vendor header/location, summaries, charts, order lists/transitions                                               |
| Vendor catalogue        | `vendors/AddProduct.tsx`, `MyRecentListing.tsx`, `ProductCard.tsx`, `ProductEditModel.tsx`, `filter/ProductFilter.tsx`                                                                                                                                                                                                                       | Product CRUD/filter; standalone filter appears superseded by an inline version                                   |
| Expo/theme primitives   | `external-link.tsx`, `haptic-tab.tsx`, `hello-wave.tsx`, `parallax-scroll-view.tsx`, `themed-text.tsx`, `themed-view.tsx`, `ui/collapsible.tsx`, `ui/icon-symbol.tsx`, `ui/icon-symbol.ios.tsx`                                                                                                                                              | Mostly template/platform primitives; some remain in starter modal/layout, not domain architecture                |

### 24.4 Hooks, constants, and script (5)

| File                            | Role/status                                                          |
| ------------------------------- | -------------------------------------------------------------------- |
| `hooks/use-color-scheme.ts`     | Native theme scheme helper                                           |
| `hooks/use-color-scheme.web.ts` | Platform-resolved web variant                                        |
| `hooks/use-theme-color.ts`      | Theme color selection helper                                         |
| `constants/theme.ts`            | Template theme colors/fonts/constants                                |
| `scripts/reset-project.js`      | Destructive starter reset/move script; never run casually on ViaFarm |

### 24.5 Asset inventory (58)

| Family                  | Files accounted for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Expo/platform           | `assets/images/android-icon-background.png`, `android-icon-foreground.png`, `android-icon-monochrome.png`, `favicon.png`, `icon.png`, `partial-react-logo.png`, `react-logo.png`, `react-logo@2x.png`, `react-logo@3x.png`, `splash-icon.png`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ViaFarm banner/category | `assets/via-farm-img/banner.png`; `category/category.png`, `category2.png`, `category3.png`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ViaFarm icons           | `AddToCard.png`, `Mycard.png`, `See_All.png`, `UpArrow.png`, `bx_cart.png`, `call.png`, `cardMap.png`, `cartIcon.png`, `category.png`, `complete.png`, `confirm.png`, `deleteBtn.png`, `directionLocation.png`, `downArrow.png`, `editicon.png`, `empty.png`, `emptyProductList.png`, `emptyReview.png`, `emptyShoppingCard.jpg`, `expandArrow.png`, `filter.png`, `filterIcon.png`, `fltr.png`, `groupArrow.png`, `heart.png`, `loca.png`, `logo.png`, `mainHeartIcon.png`, `mainLocationIcon.png`, `mainWishlist.png`, `mapDirection.png`, `notification.png`, `notificationIcon.png`, `promo-code.png`, `ratingIcon.png`, `satar.png`, `search.png`, `see.png`, `shoppinCard.png`, `threeDot.png`, `updateDetails.png`, `upi.png`, `wishlist.png`, `wishlistIcon.png` under `assets/via-farm-img/icons/` |

The inventory accounts for all tracked images; reference status should be enforced automatically in an asset pipeline rather than manually maintained.

### 24.6 Ignored/generated folders

| Folder              | Treatment                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------- |
| `android/`          | Generated native output; inspected for manifest/signing/identity drift; regenerate from Expo config     |
| `ios/`              | Generated native output; inspected for identity/permissions/privacy/pods/entitlements drift; regenerate |
| `.expo/`            | Local Expo state/logs; ignored, machine-specific                                                        |
| `node_modules/`     | Installed third-party dependency output; governed by current manifest/lock/scans                        |
| build/cache folders | Derived artifacts; reproduce in CI, never architecture source s                                         |

## 25. Documentation maintenance and ownership

- Product owner maintains roles, journeys, business rules, order/payment states, acceptance criteria, and support/legal ownership in the functional specification.
- Mobile architect owns this runtime/target architecture, ADRs, route/module boundaries, persistence, platform config, and dependency policy.
- Backend architect owns an OpenAPI/schema contract, auth/idempotency/error semantics, data model, payment verification, and service SLOs.
- Release owner maintains environment/identifier/signing/EAS/store promotion and rollback runbooks.
- Security/privacy owners maintain threat model, key restrictions, permissions, retention/data map, and store declarations.
- QA owns traceability from requirements/contracts to automated/manual tests.

Update both documents whenever a role, route, endpoint contract, payment/order state, permission, environment, build identity, or material dependency changes. Architecture diagrams describe the current implementation only when labeled “current”; target diagrams are design decisions to implement, not claims about existing code.

---

## 26. Definition of architectural readiness

ViaFarm is architecturally ready for production when it has a clean reproducible build and static gates; one secure and expiry-aware session path; guarded role/status routing; one environment-aware typed API boundary; canonical server-verified checkout/order/payment/notification contracts; least-privilege native configuration; tested Android/iOS critical flows; observable releases; reconciled Expo/native identity; and documented operational ownership for credentials, incidents, support, privacy, and rollback.
