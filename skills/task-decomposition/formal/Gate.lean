import Std

namespace Gate

-- All IDs and observables are encoded as naturals by the front end.
structure Atom where
  id : Nat
  deps : List Nat
  checks : List Nat
  choices : Nat
  modules : List Nat
  cases : Nat
  context : Nat
  risk : Nat
  unresolved : Nat
  deriving DecidableEq

structure Card where
  low : Bool
  items : List Atom

def weight (a : Atom) : Nat :=
  3 * a.choices + a.cases + (a.context + 999) / 1000

def score (xs : List Atom) : Nat :=
  ((xs.map weight).sum + 2 * ((xs.flatMap Atom.modules).eraseDups.length - 1))

def eligible (xs : List Atom) (cap : Nat) : Bool :=
  decide (score xs ≤ cap) && xs.all (fun a => decide (a.risk ≤ 1))

def validCard (cap : Nat) (c : Card) : Bool :=
  !c.items.isEmpty && (!c.low || eligible c.items cap)

def ordered (seen : List Nat) : List Atom → Bool
  | [] => true
  | a :: rest => !(seen.contains a.id) &&
      a.deps.all (fun d => seen.contains d) && ordered (a.id :: seen) rest

def valid (src : List Atom) (acs : List Nat) (cap : Nat) (plan : List Card) : Bool :=
  ((!src.isEmpty && !acs.isEmpty && ordered [] src &&
  src.all (fun a => decide (a.unresolved = 0) && !a.checks.isEmpty &&
    a.checks.all (fun k => acs.contains k)) &&
  acs.all (fun k => (src.flatMap Atom.checks).contains k)) &&
  decide (plan.flatMap Card.items = src)) &&
  plan.all (validCard cap)

theorem lowBound (cap : Nat) (xs : List Atom)
    (h : validCard cap ⟨true, xs⟩ = true) :
    score xs ≤ cap ∧ ∀ a ∈ xs, a.risk ≤ 1 := by
  unfold validCard at h
  simp only [Bool.and_eq_true] at h
  have e : eligible xs cap = true := by simpa using h.2
  simpa [eligible, List.all_eq_true] using e

theorem preserves (src : List Atom) (acs : List Nat) (cap : Nat) (plan : List Card)
    (h : valid src acs cap plan = true) : plan.flatMap Card.items = src := by
  unfold valid at h
  simp only [Bool.and_eq_true, decide_eq_true_eq] at h
  exact h.1.2

end Gate
