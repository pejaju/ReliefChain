;; ClaimVerifier Contract
;; Clarity v2
;; Verifies disaster events via oracles and validates user claims for ReliefChain

(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-EVENT-ID u101)
(define-constant ERR-INVALID-ORACLE u102)
(define-constant ERR-CLAIM-NOT-VERIFIED u103)
(define-constant ERR-INVALID-USER u104)
(define-constant ERR-ORACLE-DATA-EXPIRED u105)
(define-constant ERR-INVALID-SEVERITY u106)
(define-constant ERR-ALREADY-VERIFIED u107)
(define-constant ERR-NO-DATA u108)

;; Contract state
(define-data-var admin principal tx-sender)
(define-data-var oracle principal 'SP000000000000000000002Q6VF78) ;; Default to invalid
(define-data-var min-severity-threshold uint u50) ;; Minimum severity for valid claims (0-100 scale)
(define-data-var oracle-data-expiry uint u144) ;; 144 blocks (~24 hours assuming 10-min blocks)

;; Data maps
(define-map disaster-events
  { event-id: (string-ascii 32) }
  { severity: uint, timestamp: uint, verified: bool, location: (string-ascii 64) }
)
(define-map user-claims
  { user: principal, event-id: (string-ascii 32) }
  { claim-amount: uint, verified: bool, submitted-at: uint }
)
(define-map oracle-data
  { request-id: (string-ascii 32) }
  { event-id: (string-ascii 32), severity: uint, timestamp: uint, location: (string-ascii 64) }
)

;; Private helper: is-admin
(define-private (is-admin)
  (is-eq tx-sender (var-get admin))
)

;; Private helper: is-oracle
(define-private (is-oracle)
  (is-eq tx-sender (var-get oracle))
)

;; Private helper: is-valid-principal (user)
(define-private (is-valid-principal (user principal))
  (not (is-eq user 'SP000000000000000000002Q6VF78))
)

;; Private helper: is-data-expired (timestamp)
(define-private (is-data-expired (timestamp uint))
  (> (- block-height timestamp) (var-get oracle-data-expiry))
)

;; Set oracle principal
(define-public (set-oracle (new-oracle principal))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (is-valid-principal new-oracle) (err ERR-INVALID-ORACLE))
    (var-set oracle new-oracle)
    (ok true)
  )
)

;; Set minimum severity threshold
(define-public (set-min-severity (threshold uint))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (<= threshold u100) (err ERR-INVALID-SEVERITY))
    (var-set min-severity-threshold threshold)
    (ok true)
  )
)

;; Set oracle data expiry
(define-public (set-oracle-expiry (blocks uint))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (> blocks u0) (err ERR-INVALID-SEVERITY))
    (var-set oracle-data-expiry blocks)
    (ok true)
  )
)

;; Submit oracle data
(define-public (submit-oracle-data (request-id (string-ascii 32)) (event-id (string-ascii 32)) (severity uint) (location (string-ascii 64)))
  (begin
    (asserts! (is-oracle) (err ERR-NOT-AUTHORIZED))
    (asserts! (<= severity u100) (err ERR-INVALID-SEVERITY))
    (asserts! (> (len event-id) u0) (err ERR-INVALID-EVENT-ID))
    (asserts! (> (len location) u0) (err ERR-INVALID-EVENT-ID))
    (map-set oracle-data
      { request-id: request-id }
      { event-id: event-id, severity: severity, timestamp: block-height, location: location }
    )
    (ok true)
  )
)

;; Verify disaster event
(define-public (verify-disaster (event-id (string-ascii 32)) (request-id (string-ascii 32)))
  (begin
    (asserts! (is-oracle) (err ERR-NOT-AUTHORIZED))
    (let ((data (unwrap! (map-get? oracle-data { request-id: request-id }) (err ERR-NO-DATA))))
      (asserts! (not (is-data-expired (get timestamp data))) (err ERR-ORACLE-DATA-EXPIRED))
      (asserts! (>= (get severity data) (var-get min-severity-threshold)) (err ERR-INVALID-SEVERITY))
      (map-set disaster-events
        { event-id: event-id }
        { severity: (get severity data), timestamp: block-height, verified: true, location: (get location data) }
      )
      (ok true)
    )
  )
)

;; Submit user claim
(define-public (submit-claim (event-id (string-ascii 32)) (claim-amount uint))
  (begin
    (asserts! (is-valid-principal tx-sender) (err ERR-INVALID-USER))
    (asserts! (> (len event-id) u0) (err ERR-INVALID-EVENT-ID))
    (asserts! (> claim-amount u0) (err ERR-INVALID-SEVERITY))
    (asserts! (is-none? (map-get? user-claims { user: tx-sender, event-id: event-id })) (err ERR-ALREADY-VERIFIED))
    (map-set user-claims
      { user: tx-sender, event-id: event-id }
      { claim-amount: claim-amount, verified: false, submitted-at: block-height }
    )
    (ok true)
  )
)

;; Verify user claim
(define-public (verify-claim (user principal) (event-id (string-ascii 32)))
  (begin
    (asserts! (is-oracle) (err ERR-NOT-AUTHORIZED))
    (asserts! (is-valid-principal user) (err ERR-INVALID-USER))
    (let ((claim (unwrap! (map-get? user-claims { user: user, event-id: event-id }) (err ERR-NO-DATA))))
      (asserts! (get verified (unwrap! (map-get? disaster-events { event-id: event-id }) (err ERR-NO-DATA))) (err ERR-CLAIM-NOT-VERIFIED))
      (map-set user-claims
        { user: user, event-id: event-id }
        { claim-amount: (get claim-amount claim), verified: true, submitted-at: (get submitted-at claim) }
      )
      (ok true)
    )
  )
)

;; Read-only: get disaster event
(define-read-only (get-disaster-event (event-id (string-ascii 32)))
  (ok (default-to { severity: u0, timestamp: u0, verified: false, location: "" } (map-get? disaster-events { event-id: event-id })))
)

;; Read-only: get user claim
(define-read-only (get-user-claim (user principal) (event-id (string-ascii 32)))
  (ok (default-to { claim-amount: u0, verified: false, submitted-at: u0 } (map-get? user-claims { user: user, event-id: event-id })))
)

;; Read-only: get oracle
(define-read-only (get-oracle)
  (ok (var-get oracle))
)

;; Read-only: get min severity
(define-read-only (get-min-severity)
  (ok (var-get min-severity-threshold))
)

;; Read-only: get oracle expiry
(define-read-only (get-oracle-expiry)
  (ok (var-get oracle-data-expiry))
)