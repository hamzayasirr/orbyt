# ORBYT Identity (SocialRegistry)

## Model

| Layer | Source of truth | Contents |
| --- | --- | --- |
| Owner | Wallet (`msg.sender`) | The account that registered. Not transferable, no admin reassignment. |
| Username | `SocialRegistry` on Avalanche Fuji | Unique, canonical, **immutable** (for now). |
| Metadata URI | `SocialRegistry` | `""` or `ipfs://…`; points to a JSON document (Phase 4). |
| Registration time | `SocialRegistry` | `block.timestamp` of the registration transaction. |
| Display name, bio, avatar, cover, website | IPFS JSON (Phase 4, **implemented**) | **Untrusted** presentation data. Can never override owner or username. Schema and workflow in `docs/STORAGE.md`. |

Phase 4: owners edit their profile through `EditProfileDialog`. The new metadata is published to IPFS and its URI is set on-chain via `updateProfileMetadata`. The page then shows display name, @handle, bio, website and custom images. Each falls back independently to the on-chain username, the deterministic `WalletAvatar` and the generated `ProfileCover` when metadata is absent, unavailable, malformed or unsupported. There is no localStorage or database fallback.

## Contract: `contracts/contracts/SocialRegistry.sol`

Solidity `0.8.24`, EVM `shanghai`, optimizer 200 runs (same toolchain as ORBYTToken). No constructor arguments, no owner/admin, no token dependency, no fees beyond gas, no proxy.

| Function | Description |
| --- | --- |
| `registerProfile(string username, string metadataURI)` | Registers `msg.sender`. Reverts `AlreadyRegistered`, `InvalidUsername`, `InvalidMetadataURI`, `UsernameTaken`. Emits `ProfileRegistered`. |
| `updateProfileMetadata(string metadataURI)` | Owner-only (`msg.sender`). Reverts `NotRegistered`, `InvalidMetadataURI`. Username and timestamp unchanged. Emits `ProfileMetadataUpdated`. |
| `getProfile(address)` → `(username, metadataURI, registeredAt, exists)` | `exists == false` means no profile. Never reverts. |
| `getAddressByUsername(string)` → `address` | Zero address if unregistered. |
| `hasProfile(address)` → `bool` | |
| `isUsernameAvailable(string)` → `bool` | `false` if invalid **or** taken. |
| `isValidUsername(string)` → `bool` (pure) | On-chain username rules. |
| `isValidMetadataURI(string)` → `bool` (pure) | On-chain URI rules. |
| `MIN_USERNAME_LENGTH`, `MAX_USERNAME_LENGTH`, `MAX_METADATA_URI_LENGTH` | 3, 24, 256. |

Storage: `mapping(address => Profile)` keyed by owner, and `mapping(bytes32 => address)` keyed by `keccak256(username)`.

Events:
- `ProfileRegistered(address indexed account, bytes32 indexed usernameHash, string username, string metadataURI, uint256 registeredAt)`
- `ProfileMetadataUpdated(address indexed account, string metadataURI)`

### Username rules (enforced on-chain)

- 3–24 bytes, only `a–z`, `0–9`, `_`. No uppercase, spaces, `@`, symbols or Unicode.
- The frontend lowercases input and strips a typed `@` (`src/lib/identity/username.ts`), but the contract is the authority.
- One profile per wallet, one wallet per username, first-come first-served.
- **Immutable** once registered (no rename yet).
- **Limitations:** this does not prevent username squatting, front-running of a pending registration, or one person controlling many wallets. It is not Sybil resistance and not a real-world identity check.

### Metadata URI rules

Empty, or `ipfs://` followed by at least one character, at most 256 bytes total, printable non-space ASCII only. Passing this check does **not** mean the content exists, is pinned, or is safe.

## Tests (executed 2026-11-28)

`npm.cmd test` in `D:\Social\contracts` (uppercase drive path on Windows): **41 passing**: 12 ORBYTToken (unchanged) + 29 SocialRegistry, covering:
- registration, username, owner and timestamp
- the `ProfileRegistered` event
- lookups both ways and existence
- availability before and after registration
- duplicate username and duplicate wallet rejection
- min/max length, uppercase, whitespace, `@`, `!`, `-`, `.`, Unicode and empty rejections
- empty metadata, metadata updates, clearing, unregistered-update rejection and cross-wallet isolation
- invalid URIs (scheme, prefix-only, uppercase scheme, space, 257 bytes) and the 256-byte boundary

## Frontend

| Concern | Location |
| --- | --- |
| Config (address, deploy tx/block, ABI) | `src/config/registry.ts` (`SOCIAL_REGISTRY`) |
| ABI (generated from the artifact) | `src/lib/blockchain/abi/socialRegistry.ts` |
| Types | `src/types/profile.ts` (`OnChainProfile`, `ProfileMetadata`, `ResolvedSocialProfile`, `ProfileRegistrationState`) |
| Validation gate + lookups + availability + my-profile state | `src/hooks/useSocialRegistry.ts` |
| Registration transaction | `src/hooks/useRegisterProfile.ts` |
| @username vs address display | `src/hooks/useDisplayIdentity.ts` |
| UI | `components/profile/*` (`OnboardingDialog`, `UsernameField`, `ProfileView`, `ProfileCover`, `MyProfile`, `PublicProfile`) |
| Routes | `/profile` (own profile, every state) and `/u/[username]` (public, no wallet needed) |

- **Registry validation:** bytecode exists on Fuji, and `MIN/MAX_USERNAME_LENGTH` = 3/24, `isValidUsername("orbyt_user") == true`, `isValidUsername("Not Valid") == false`. Otherwise the app shows "Profiles aren't available yet".
- **States:** disconnected, loading, registry unavailable, unsupported network, lookup error (with retry; **never treated as "no profile"**), unregistered, registered.
- **Availability:** normalized locally, then debounced (400 ms) `isUsernameAvailable` read. Not a reservation: the review step re-checks `hasProfile` + availability, simulates, and the contract decides.
- **Registration:** wallet connected, Fuji, valid username, no existing profile, available, `simulateContract`, gas and fee estimate, AVAX check, explicit "Register" click, then submitted/confirming. Success is shown only after a successful receipt **and** a `getProfile` read at that block confirms the username. Then all queries are invalidated, so sidebar, header and summary update.
- **Data freshness:** every profile is read from the chain via wagmi/React Query, keyed by address, so it survives reloads and account switches without stale data.

## Authentication status

Registry writes don't need server auth: ownership comes from the transaction signer (`msg.sender`). Phase 4 adds **SIWE server sessions** for uploads (`docs/AUTHENTICATION.md`). Upload endpoints use the session wallet plus an on-chain `hasProfile` check, never a browser-supplied address.

## Privacy

Usernames, wallet addresses, registration times and metadata URIs are public and permanent on-chain. The onboarding screens and profile sidebar say so. Do not put personal information in usernames or metadata.

## Deployment

See `docs/DEPLOYMENT.md` → "SocialRegistry". Independent of ORBYTToken. **Status: deployed** on 2026-11-28 at `0x6C5F6b8DC74EeFA9537DCA9fAb5405E9d719Bfc7` (block 61769116).
