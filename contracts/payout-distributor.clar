;; PayoutDistributor Contract
;; Clarity v2
;; Distributes payouts to verified claimants in ReliefChain

(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INSUFFICIENT-FUNDS u101)
(define-constant ERR-INVALID-USER u102)
(define-constant ERR-CLAIM-NOT-VERIFIED u103)
(define-constant ERR-INVALID-AMOUNT u104)
(define-constant ERR-NO-POOL u105)
(define-constant ERR-POOL-CLOSED u106)
(define-constant ERR-INVALID-EVENT u107)
(define-constant ERR-ZERO-TRANSFER u108)

;; Contract state
(define-data-var admin principal tx-sender)
(define-data-var pool-manager principal 'SP000000000000000000002Q6VF78) ;; Default to invalid
(define-data-var claim-verifier principal 'SP000000000000000000002Q6VF78) ;; Default to invalid
(define-data-var total-payouts uint u0)

;; Data maps
(define-map pools
  { pool-id: (string-ascii 32) }
  { balance: uint, is-active: bool, total-contributions: uint }
)
(define-map contributions
  { user: principal, pool-id: (string-ascii 32) }
  { amount: uint }
)
(define-map payouts
  { user: principal, event-id: (string-ascii 32) }
  { amount: uint, timestamp: uint }
)

;; Private helper: is-admin
(define-private (is-admin)
  (is-eq tx-sender (var-get admin))
)

;; Private helper: is-pool-manager
(define-private (is-pool-manager)
  (is-eq tx-sender (var-get pool-manager))
)

;; Private helper: is-valid-principal (user)
(define-private (is-valid-principal (user principal))
  (not (is-eq user 'SP000000000000000000002Q6VF78))
)

;; Set pool manager
(define-public (set-pool-manager (new-manager principal))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (is-valid-principal new-manager) (err ERR-INVALID-USER))
    (var-set pool-manager new-manager)
    (ok true)
  )
)

;; Set claim verifier
(define-public (set-claim-verifier (new-verifier principal))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (is-valid-principal new-verifier) (err ERR-INVALID-USER))
    (var-set claim-verifier new-verifier)
    (ok true)
  )
)

;; Register pool (called by PoolManager)
(define-public (register-pool (pool-id (string-ascii 32)) (initial-balance uint))
  (begin
    (asserts! (is-pool-manager) (err ERR-NOT-AUTHORIZED))
    (asserts! (> (len pool-id) u0) (err ERR-NO-POOL))
    (asserts! (> initial-balance u0) (err ERR-INVALID-AMOUNT))
    (map-set pools
      { pool-id: pool-id }
      { balance: initial-balance, is-active: true, total-contributions: initial-balance }
    )
    (ok true)
  )
)

;; Update pool balance (called by PoolManager)
(define-public (update-pool-balance (pool-id (string-ascii 32)) (amount uint) (add bool))
  (begin
    (asserts! (is-pool-manager) (err ERR-NOT-AUTHORIZED))
    (let ((pool (unwrap! (map-get? pools { pool-id: pool-id }) (err ERR-NO-POOL))))
      (asserts! (get is-active pool) (err ERR-POOL-CLOSED))
      (map-set pools
        { pool-id: pool-id }
        (merge pool {
          balance: (if add
                     (+ (get balance pool) amount)
                     (if (>= (get balance pool) amount)
                         (- (get balance pool) amount)
                         u0))
        })
      )
      (ok true)
    )
  )
)

;; Record contribution (called by PoolManager)
(define-public (record-contribution (user principal) (pool-id (string-ascii 32)) (amount uint))
  (begin
    (asserts! (is-pool-manager) (err ERR-NOT-AUTHORIZED))
    (asserts! (is-valid-principal user) (err ERR-INVALID-USER))
    (asserts! (> amount u0) (err ERR-INVALID-AMOUNT))
    (let ((current (default-to u0 (map-get? contributions { user: user, pool-id: pool-id }))))
      (map-set contributions
        { user: user, pool-id: pool-id }
        { amount: (+ current amount) }
      )
      (ok true)
    )
  )
)

;; Distribute payout
(define-public (distribute-payout (pool-id (string-ascii 32)) (event-id (string-ascii 32)) (claimants (list 100 principal)) (amounts (list 100 uint)))
  (begin
    (asserts! (is-eq tx-sender (var-get claim-verifier)) (err ERR-NOT-AUTHORIZED))
    (let ((pool (unwrap! (map-get? pools { pool-id: pool-id }) (err ERR-NO-POOL))))
      (asserts! (get is-active pool) (err ERR-POOL-CLOSED))
      (asserts! (> (len claimants) u0) (err ERR-INVALID-AMOUNT))
      (fold check-and-distribute claimants amounts)
      (ok true)
    )
  )
)

;; Private helper: check and distribute payouts
(define-private (check-and-distribute (claimant principal) (amounts (list 100 uint)))
  (let ((amount (unwrap-panic (element-at amounts u0))))
    (asserts! (> amount u0) (err ERR-ZERO-TRANSFER))
    (asserts! (is-valid-principal claimant) (err ERR-INVALID-USER))
    (let ((pool-id (unwrap-panic (some "default-pool"))))
      (let ((pool (unwrap-panic (map-get? pools { pool-id: pool-id }))))
        (asserts! (>= (get balance pool) amount) (err ERR-INSUFFICIENT-FUNDS))
        (map-set pools
          { pool-id: pool-id }
          (merge pool { balance: (- (get balance pool) amount) })
        )
        (map-set payouts
          { user: claimant, event-id: "default-event" }
          { amount: amount, timestamp: block-height }
        )
        (var-set total-payouts (+ (var-get total-payouts) amount))
      )
    )
    (unwrap-panic (as-max-len? (slice? amounts u1 (len amounts)) u100))
  )
)

;; Refund excess funds
(define-public (refund-excess (pool-id (string-ascii 32)) (user principal) (amount uint))
  (begin
    (asserts! (is-pool-manager) (err ERR-NOT-AUTHORIZED))
    (asserts! (is-valid-principal user) (err ERR-INVALID-USER))
    (asserts! (> amount u0) (err ERR-INVALID-AMOUNT))
    (let ((pool (unwrap! (map-get? pools { pool-id: pool-id }) (err ERR-NO-POOL))))
      (asserts! (get is-active pool) (err ERR-POOL-CLOSED))
      (asserts! (>= (get balance pool) amount) (err ERR-INSUFFICIENT-FUNDS))
      (map-set pools
        { pool-id: pool-id }
        (merge pool { balance: (- (get balance pool) amount) })
      )
      (ok true)
    )
  )
)

;; Close pool
(define-public (close-pool (pool-id (string-ascii 32)))
  (begin
    (asserts! (is-pool-manager) (err ERR-NOT-AUTHORIZED))
    (let ((pool (unwrap! (map-get? pools { pool-id: pool-id }) (err ERR-NO-POOL))))
      (map-set pools
        { pool-id: pool-id }
        (merge pool { is-active: false })
      )
      (ok true)
    )
  )
)

;; Read-only: get pool
(define-read-only (get-pool (pool-id (string-ascii 32)))
  (ok (default-to { balance: u0, is-active: false, total-contributions: u0 } (map-get? pools { pool-id: pool-id })))
)

;; Read-only: get contribution
(define-read-only (get-contribution (user principal) (pool-id (string-ascii 32)))
  (ok (default-to u0 (map-get? contributions { user: user, pool-id: pool-id })))
)

;; Read-only: get payout
(define-read-only (get-payout (user principal) (event-id (string-ascii 32)))
  (ok (default-to { amount: u0, timestamp: u0 } (map-get? payouts { user: user, event-id: event-id })))
)

;; Read-only: get total payouts
(define-read-only (get-total-payouts)
  (ok (var-get total-payouts))
)